import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { initializeApp, getApps, applicationDefault } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const configPath = path.join(__dirname, 'firebase-applet-config.json');
let firebaseConfig = null;
if (fs.existsSync(configPath)) {
  try {
    firebaseConfig = JSON.parse(fs.readFileSync(configPath, 'utf8'));
  } catch (err) {
    console.error('Could not parse firebase-applet-config.json:', err.message);
  }
}

let adminAuth = null;
let adminDb = null;

if (firebaseConfig?.projectId && firebaseConfig?.firestoreDatabaseId) {
  try {
    const adminApp = getApps().length
      ? getApps()[0]
      : initializeApp({
          credential: applicationDefault(),
          projectId: firebaseConfig.projectId
        });
    adminAuth = getAuth(adminApp);
    adminDb = getFirestore(adminApp, firebaseConfig.firestoreDatabaseId);
  } catch (err) {
    console.warn('Firebase Admin init deferred (credentials unavailable in this environment):', err.message);
  }
}

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '1mb' }));

// Security headers
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  next();
});

app.get('/api/health', (_req, res) => {
  res.json({
    status: 'ok',
    service: 'ironpulse-gym-os',
    cloudConfigured: Boolean(firebaseConfig?.firestoreDatabaseId),
    time: new Date().toISOString()
  });
});

// Authenticated automation digest endpoint using Firebase Admin SDK
app.get('/api/automation/digest', async (req, res) => {
  if (!adminAuth || !adminDb) {
    return res.status(503).json({
      error: 'Cloud digest unavailable: Firebase Admin is not initialized.'
    });
  }

  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Missing Bearer token.' });
  }

  const idToken = authHeader.slice(7).trim();
  if (!idToken) {
    return res.status(401).json({ error: 'Empty Bearer token.' });
  }

  let decoded;
  try {
    decoded = await adminAuth.verifyIdToken(idToken);
  } catch (err) {
    return res.status(401).json({ error: 'Invalid or expired ID token.' });
  }

  const uid = decoded.uid;
  try {
    const [membersSnap, leadsSnap, productsSnap, equipmentSnap, paymentsSnap, expensesSnap] =
      await Promise.all([
        adminDb.collection('members').where('ownerId', '==', uid).get(),
        adminDb.collection('leads').where('ownerId', '==', uid).get(),
        adminDb.collection('products').where('ownerId', '==', uid).get(),
        adminDb.collection('equipment').where('ownerId', '==', uid).get(),
        adminDb.collection('payments').where('ownerId', '==', uid).get(),
        adminDb.collection('expenses').where('ownerId', '==', uid).get()
      ]);

    const today = new Date().toISOString().slice(0, 10);
    const todayMs = new Date(today).getTime();

    let activeMembers = 0;
    let expiringSoon = 0;
    let overdueMembers = 0;
    let inactiveMembers = 0;
    let totalDue = 0;

    membersSnap.forEach((doc) => {
      const m = doc.data();
      if (typeof m.dueAmount === 'number' && m.dueAmount > 0) totalDue += m.dueAmount;
      if (m.status === 'frozen') return;
      const expMs = m.expiryDate ? new Date(`${String(m.expiryDate).slice(0, 10)}T00:00:00.000Z`).getTime() : NaN;
      const diffDays = Number.isFinite(expMs) ? Math.round((expMs - todayMs) / 86400000) : 999;
      if (diffDays < 0 || m.status === 'overdue') overdueMembers += 1;
      else if (diffDays <= 7) expiringSoon += 1;
      else activeMembers += 1;

      if (m.lastCheckIn) {
        const lastMs = new Date(m.lastCheckIn).getTime();
        if (Number.isFinite(lastMs) && Math.floor((Date.now() - lastMs) / 86400000) >= 5) {
          inactiveMembers += 1;
        }
      }
    });

    let pendingLeads = 0;
    leadsSnap.forEach((doc) => {
      const l = doc.data();
      if (l.stage !== 'converted' && l.stage !== 'lost') pendingLeads += 1;
    });

    let lowStockItems = 0;
    productsSnap.forEach((doc) => {
      const p = doc.data();
      if (Number(p.stock) <= Number(p.minStock ?? 3)) lowStockItems += 1;
    });

    let serviceDueEquipment = 0;
    equipmentSnap.forEach((doc) => {
      const eq = doc.data();
      if (eq.condition !== 'good' || (eq.nextServiceDate && eq.nextServiceDate <= today)) {
        serviceDueEquipment += 1;
      }
    });

    let totalRevenue = 0;
    paymentsSnap.forEach((doc) => {
      const p = doc.data();
      if (p.status !== 'refunded') totalRevenue += Number(p.totalAmount || 0);
    });

    let totalExpenses = 0;
    expensesSnap.forEach((doc) => {
      totalExpenses += Number(doc.data().amount || 0);
    });

    res.json({
      generatedAt: new Date().toISOString(),
      ownerId: uid,
      summary: {
        totalMembers: membersSnap.size,
        activeMembers,
        expiringSoon,
        overdueMembers,
        inactiveMembers,
        pendingLeads,
        lowStockItems,
        serviceDueEquipment,
        totalDue,
        totalRevenue,
        totalExpenses,
        netProfit: totalRevenue - totalExpenses
      }
    });
  } catch (err) {
    console.error('Digest query failed:', err);
    res.status(500).json({ error: 'Could not compute automation digest.' });
  }
});

// Return 404 JSON for unknown API endpoints instead of SPA index.html
app.all('/api/{*splat}', (_req, res) => {
  res.status(404).json({ error: 'API route not found.' });
});

// Serve static built frontend
const distDir = path.join(__dirname, 'dist');
if (fs.existsSync(distDir)) {
  app.use(express.static(distDir, { maxAge: '1h', index: false }));
  app.get('/{*splat}', (_req, res) => {
    res.sendFile(path.join(distDir, 'index.html'));
  });
} else {
  app.get('/{*splat}', (_req, res) => {
    res.status(200).send('IronPulse Gym OS server is running. Run `npm run build` to compile the frontend.');
  });
}

const port = Number(process.env.PORT) || 8080;
const host = process.env.K_SERVICE ? '0.0.0.0' : '127.0.0.1';

app.listen(port, host, () => {
  console.log(`IronPulse Gym OS listening on http://localhost:${port}`);
});
