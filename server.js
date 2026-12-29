import express from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { initializeApp, getApps, applicationDefault } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
import {
  addDaysIsoServer,
  buildAssetLinksJson,
  deriveMemberQrKey,
  deriveMemberStatusServer,
  generateNumericOtp,
  hashOtpCode,
  maskIndianPhone,
  normalizeE164India,
  normalizeWaRecipient,
  phoneKey10Server,
  pickAssignedPlan,
  safeEqual,
  signMemberToken,
  toIstDateKey,
  todayIsoIST,
  verifyMemberToken,
  verifyMetaSignature,
  verifyOtpHash,
  verifyRazorpaySignature,
  verifyRotatingQr
} from './server-utils.js';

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
// Preserve rawBody bytes for HMAC webhook signature verification (WhatsApp & Razorpay)
app.use(
  express.json({
    limit: '1mb',
    verify: (req, _res, buf) => {
      req.rawBody = buf;
    }
  })
);

// Security headers
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  next();
});

// Shared helper to verify Firebase ID token on authenticated endpoints
async function requireFirebaseUser(req, res) {
  if (!adminAuth) {
    res.status(503).json({ error: 'Authentication service unavailable: Firebase Admin is not initialized.' });
    return null;
  }
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Missing Bearer token.' });
    return null;
  }
  const idToken = authHeader.slice(7).trim();
  if (!idToken) {
    res.status(401).json({ error: 'Empty Bearer token.' });
    return null;
  }
  try {
    return await adminAuth.verifyIdToken(idToken);
  } catch {
    res.status(401).json({ error: 'Invalid or expired ID token.' });
    return null;
  }
}

app.get('/api/health', (_req, res) => {
  const assetLinks = buildAssetLinksJson(
    process.env.ANDROID_PACKAGE_NAME,
    process.env.ANDROID_SHA256_FINGERPRINTS
  );
  res.json({
    status: 'ok',
    service: 'ironpulse-gym-os',
    cloudConfigured: Boolean(firebaseConfig?.firestoreDatabaseId),
    aiConfigured: Boolean(process.env.GEMINI_API_KEY),
    whatsappAutoSend: Boolean(process.env.WHATSAPP_TOKEN && process.env.WHATSAPP_PHONE_ID),
    whatsappOtpConfigured: Boolean(process.env.WHATSAPP_TOKEN && process.env.WHATSAPP_PHONE_ID),
    whatsappTemplateConfigured: Boolean(process.env.WHATSAPP_TEMPLATE_NAME || process.env.WHATSAPP_OTP_TEMPLATE_NAME),
    whatsappWebhookConfigured: Boolean(process.env.WHATSAPP_VERIFY_TOKEN),
    razorpayConfigured: Boolean(process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET),
    cronConfigured: Boolean(process.env.CRON_SECRET),
    assetLinksConfigured: assetLinks.length > 0,
    time: new Date().toISOString()
  });
});

// Simple per-IP rate limit buckets
function createRateLimiter(maxReqs = 20, windowMs = 60000) {
  const buckets = new Map();
  return (ip) => {
    const now = Date.now();
    const recent = (buckets.get(ip) || []).filter((ts) => now - ts < windowMs);
    if (recent.length >= maxReqs) return false;
    recent.push(now);
    buckets.set(ip, recent);
    if (buckets.size > 500) {
      for (const [k, v] of buckets.entries()) {
        if (!v.length || now - v[v.length - 1] > windowMs) buckets.delete(k);
      }
    }
    return true;
  };
}

const allowAiRequest = createRateLimiter(20, 60000);
const allowWaRequest = createRateLimiter(30, 60000);

function getClientIp(req) {
  return req.headers['x-forwarded-for']?.toString().split(',')[0]?.trim() || req.socket.remoteAddress || 'unknown';
}

// Helper: call Gemini Helium Interactions API with concise Hinglish sales prompt
async function callGeminiChat({ message, history = [], publicSnapshot = {}, clientState = {} }) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return null;

  const snap = publicSnapshot && typeof publicSnapshot === 'object' ? publicSnapshot : {};
  const plansText = Array.isArray(snap.plans)
    ? snap.plans
        .slice(0, 8)
        .map((p) => `${String(p.name || 'Plan').slice(0, 60)}: Rs ${Number(p.price || 0)}/${Number(p.durationDays || 30)}d`)
        .join('; ')
    : '';
  const classesText = Array.isArray(snap.classes)
    ? snap.classes
        .slice(0, 6)
        .map((c) => {
          const sched = [c.daySchedule, c.timeSlot || c.time].filter(Boolean).join(' ');
          return `${String(c.name || 'Class').slice(0, 40)}${sched ? ` (${sched})` : ''}`;
        })
        .join('; ')
    : '';
  const trainersText = Array.isArray(snap.trainers)
    ? snap.trainers
        .slice(0, 4)
        .map((t) => `${String(t.name || 'Coach').slice(0, 40)} - ${String(t.specialty || 'Fitness').slice(0, 40)}`)
        .join('; ')
    : '';
  const dietsText = Array.isArray(snap.diets)
    ? snap.diets
        .slice(0, 2)
        .map((d) => `${String(d.name || 'Diet').slice(0, 40)} (${Number(d.calories || 0)} kcal, P:${Number(d.proteinG || 0)}g)`)
        .join('; ')
    : '';
  const known = clientState && typeof clientState === 'object' ? clientState : {};
  const knownParts = [
    known.name ? `Name=${String(known.name).slice(0, 50)}` : '',
    known.phone ? `Phone=${String(known.phone).slice(0, 15)}` : '',
    known.goal ? `Goal=${String(known.goal).slice(0, 40)}` : '',
    known.slot ? `Slot=${String(known.slot).slice(0, 40)}` : ''
  ].filter(Boolean);

  const systemInstruction =
    `You are Riya, the warm, smart front-desk counselor for ${String(snap.gymName || 'our gym').slice(0, 80)}, chatting directly with members and visitors on WhatsApp. ` +
    `Timings: ${String(snap.openTime || '05:30')}-${String(snap.closeTime || '22:30')}. ` +
    (snap.phone ? `Desk Phone/WhatsApp: ${String(snap.phone).slice(0, 20)}. ` : '') +
    `Location: ${String(snap.address || '')} ${String(snap.city || '')}. ` +
    (snap.gstEnabled ? `GST: ${Number(snap.gstRate ?? 18)}% extra on invoice. ` : '') +
    (plansText ? `Membership Plans: ${plansText}. ` : '') +
    (classesText ? `Classes: ${classesText}. ` : '') +
    (trainersText ? `Coaches: ${trainersText}. ` : '') +
    (dietsText ? `Sample Indian Diets: ${dietsText}. ` : '') +
    (knownParts.length ? `Already known about this visitor (DO NOT ask again): ${knownParts.join(', ')}. ` : '') +
    `Voice & Style (VERY IMPORTANT): ` +
    `(1) Sound like a real, friendly Indian gym team member typing on WhatsApp — short, casual, confident, and helpful (2-3 natural lines max). Mirror the visitor's language (Hinglish, English, or Hindi). ` +
    `(2) NEVER use robotic phrases like "Certainly!", "I'd be happy to assist", "kindly provide your 10-digit mobile number", "AI", "assistant", or "bot". Don't dump bullet lists or heavy **bold** markdown. Use at most 0-1 natural emoji. ` +
    `(3) Say simple human things like "naam aur number bhej do" or "kal subah ya shaam kab free ho?" — vary your wording every turn and acknowledge what they just said first. ` +
    `(4) If someone directly asks whether this is automated/AI, answer warmly and honestly: say you're handling the gym's quick front-desk messages and offer to connect them directly with the manager/coach on call. ` +
    `(5) Never invent fake prices, facilities, medical advice, or unauthorized discounts. Gently invite prospects for a free trial visit and body checkup by asking only for missing details (name, phone, goal, or morning/evening slot). ` +
    `(6) If they already shared their phone, warmly confirm the team has noted it and won't spam them.`;

  const safeHistory = Array.isArray(history)
    ? history
        .slice(-6)
        .map((m) => `${m?.role === 'assistant' || m?.role === 'bot' ? 'Assistant' : 'Visitor'}: ${String(m?.text || '').trim().slice(0, 300)}`)
        .filter((line) => line.length > 10)
        .join('\n')
    : '';

  const promptInput = safeHistory ? `${safeHistory}\nVisitor: ${message}` : message;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);
  try {
    const resp = await fetch('https://generativelanguage.googleapis.com/v1/interactions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey
      },
      body: JSON.stringify({
        model: 'gemini-helium',
        system_instruction: systemInstruction,
        input: promptInput
      }),
      signal: controller.signal
    });
    if (!resp.ok) return null;
    const data = await resp.json();
    let replyText = '';
    if (typeof data?.output_text === 'string' && data.output_text.trim()) {
      replyText = data.output_text.trim();
    } else if (Array.isArray(data?.steps)) {
      const modelSteps = data.steps.filter((s) => s.type === 'model_output');
      const last = modelSteps[modelSteps.length - 1];
      if (Array.isArray(last?.content)) {
        replyText = last.content
          .filter((c) => c.type === 'text' && typeof c.text === 'string')
          .map((c) => c.text)
          .join('')
          .trim();
      }
    }
    return replyText ? replyText.slice(0, 1200) : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

// Helper: send a single text or approved Meta template message via WhatsApp Cloud API
async function sendWhatsAppCloudMessage(toPhone, text, options = {}) {
  const token = process.env.WHATSAPP_TOKEN;
  const phoneId = process.env.WHATSAPP_PHONE_ID;
  if (!token || !phoneId) {
    return { sent: false, reason: 'not_configured' };
  }
  const to = normalizeWaRecipient(toPhone);
  const body = String(text || '').trim().slice(0, 1200);
  const templateName = String(options.templateName || process.env.WHATSAPP_TEMPLATE_NAME || '').trim();
  const templateLang = String(options.templateLang || process.env.WHATSAPP_TEMPLATE_LANG || 'en').trim();
  const templateParams = Array.isArray(options.templateParams) ? options.templateParams.map((p) => String(p ?? '').slice(0, 300)) : null;

  if (!to || (!body && !templateName)) {
    return { sent: false, reason: 'invalid_payload' };
  }

  const messagePayload = templateName
    ? {
        messaging_product: 'whatsapp',
        recipient_type: 'individual',
        to,
        type: 'template',
        template: {
          name: templateName,
          language: { code: templateLang },
          components: templateParams?.length
            ? [
                {
                  type: 'body',
                  parameters: templateParams.map((textVal) => ({ type: 'text', text: textVal }))
                }
              ]
            : []
        }
      }
    : {
        messaging_product: 'whatsapp',
        recipient_type: 'individual',
        to,
        type: 'text',
        text: { preview_url: false, body }
      };

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10000);
  try {
    const resp = await fetch(`https://graph.facebook.com/v21.0/${encodeURIComponent(phoneId)}/messages`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(messagePayload),
      signal: controller.signal
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok) {
      return { sent: false, reason: data?.error?.message || `Meta API HTTP ${resp.status}` };
    }
    return { sent: true, messageId: data?.messages?.[0]?.id || '', to, mode: templateName ? 'template' : 'text' };
  } catch (err) {
    return { sent: false, reason: err?.message || 'network_error' };
  } finally {
    clearTimeout(timer);
  }
}

// Optional live Gemini Helium endpoint (falls back cleanly to built-in Hinglish Sales AI when key is unset)
app.post('/api/ai-agent/chat', async (req, res) => {
  if (!allowAiRequest(getClientIp(req))) {
    return res.status(429).json({ error: 'Too many chat requests. Please wait a minute.' });
  }
  const message = String(req.body?.message || '').trim().slice(0, 800);
  if (!message) {
    return res.status(400).json({ error: 'Message is required.' });
  }
  const reply = await callGeminiChat({
    message,
    history: req.body?.history,
    publicSnapshot: req.body?.publicSnapshot,
    clientState: req.body?.clientState
  });
  if (!reply) {
    return res.json({ mode: 'local_fallback', reply: null });
  }
  return res.json({ mode: 'gemini', reply });
});

// Authenticated WhatsApp Cloud API auto-send endpoint (returns ready wa.me fallback when unconfigured)
app.post('/api/whatsapp/send', async (req, res) => {
  if (!allowWaRequest(getClientIp(req))) {
    return res.status(429).json({ error: 'Too many WhatsApp requests. Please wait a minute.' });
  }
  const decoded = await requireFirebaseUser(req, res);
  if (!decoded) return;

  const phone = String(req.body?.phone || '').trim();
  const message = String(req.body?.message || '').trim().slice(0, 1200);
  const logId = String(req.body?.logId || '').trim().slice(0, 128);
  const recipient = normalizeWaRecipient(phone);
  if (!recipient || !message) {
    return res.status(400).json({ error: 'Valid phone number and message are required.' });
  }
  const waUrl = `https://wa.me/${recipient}?text=${encodeURIComponent(message)}`;

  if (!process.env.WHATSAPP_TOKEN || !process.env.WHATSAPP_PHONE_ID) {
    return res.status(503).json({
      sent: false,
      fallback: 'wa_me',
      waUrl,
      error: 'WhatsApp Cloud API credentials are not configured. Use the 1-click wa.me link.'
    });
  }

  const result = await sendWhatsAppCloudMessage(recipient, message);
  if (!result.sent) {
    return res.status(502).json({
      sent: false,
      fallback: 'wa_me',
      waUrl,
      error: result.reason || 'WhatsApp API dispatch failed.'
    });
  }

  if (adminDb && logId) {
    try {
      const ref = adminDb.collection('automationLogs').doc(logId);
      const snap = await ref.get();
      if (snap.exists && snap.data()?.ownerId === decoded.uid) {
        await ref.update({ status: 'sent', sentAt: new Date().toISOString() });
      }
    } catch {
      // Non-fatal: message already delivered
    }
  }
  return res.json({ sent: true, messageId: result.messageId, to: result.to });
});

// Meta WhatsApp Webhook Verification (GET)
app.get('/api/whatsapp/webhook', (req, res) => {
  const verifyToken = process.env.WHATSAPP_VERIFY_TOKEN;
  if (!verifyToken) {
    return res.status(503).json({ error: 'WHATSAPP_VERIFY_TOKEN is not configured.' });
  }
  const mode = String(req.query['hub.mode'] || '');
  const token = String(req.query['hub.verify_token'] || '');
  const challenge = String(req.query['hub.challenge'] || '');
  if (mode === 'subscribe' && safeEqual(token, verifyToken) && challenge) {
    return res.status(200).type('text/plain').send(challenge);
  }
  return res.status(403).json({ error: 'Webhook verification failed.' });
});

// Bounded idempotency cache so Meta webhook retries never send duplicate AI replies
const seenInboundWaIds = new Set();
function markInboundWaProcessed(id) {
  if (!id) return true;
  if (seenInboundWaIds.has(id)) return false;
  if (seenInboundWaIds.size >= 1000) {
    const oldest = seenInboundWaIds.values().next().value;
    if (oldest) seenInboundWaIds.delete(oldest);
  }
  seenInboundWaIds.add(id);
  return true;
}

async function loadPublicSnapshotForWebhook() {
  if (!adminDb) return {};
  try {
    const configuredOwner = String(process.env.WHATSAPP_OWNER_ID || '').trim();
    const gymDoc = configuredOwner
      ? await adminDb.collection('gyms').doc(configuredOwner).get()
      : (await adminDb.collection('gyms').limit(1).get()).docs[0];
    if (!gymDoc || !gymDoc.exists) return {};
    const uid = gymDoc.id;
    const gym = gymDoc.data() || {};
    const [plansSnap, classesSnap, trainersSnap, dietsSnap] = await Promise.all([
      adminDb.collection('plans').where('ownerId', '==', uid).limit(8).get(),
      adminDb.collection('classes').where('ownerId', '==', uid).limit(6).get(),
      adminDb.collection('trainers').where('ownerId', '==', uid).limit(4).get(),
      adminDb.collection('diets').where('ownerId', '==', uid).limit(2).get()
    ]);
    return {
      gymName: String(gym.name || 'our gym').slice(0, 80),
      phone: String(gym.whatsapp || gym.phone || '').slice(0, 20),
      address: String(gym.address || '').slice(0, 160),
      city: String(gym.city || '').slice(0, 80),
      openTime: String(gym.openTime || '05:30').slice(0, 10),
      closeTime: String(gym.closeTime || '22:30').slice(0, 10),
      gstEnabled: Boolean(gym.gstEnabled),
      gstRate: Number(gym.gstRate ?? 18),
      plans: plansSnap.docs.map((d) => d.data()),
      classes: classesSnap.docs.map((d) => d.data()),
      trainers: trainersSnap.docs.map((d) => d.data()),
      diets: dietsSnap.docs.map((d) => d.data())
    };
  } catch {
    return {};
  }
}

// Meta WhatsApp Inbound Messages Webhook (POST) — HMAC-SHA256 verified
app.post('/api/whatsapp/webhook', async (req, res) => {
  const appSecret = process.env.WHATSAPP_APP_SECRET;
  if (!appSecret) {
    return res.status(503).json({ error: 'WHATSAPP_APP_SECRET is not configured.' });
  }
  const sig = req.headers['x-hub-signature-256'];
  if (!verifyMetaSignature(req.rawBody, sig, appSecret)) {
    return res.status(403).json({ error: 'Invalid webhook signature.' });
  }

  const entries = Array.isArray(req.body?.entry) ? req.body.entry : [];
  let inboundCount = 0;
  let repliedCount = 0;
  let skippedDuplicates = 0;
  const publicSnapshot =
    process.env.WHATSAPP_TOKEN && process.env.WHATSAPP_PHONE_ID
      ? await loadPublicSnapshotForWebhook()
      : {};

  for (const entry of entries) {
    const changes = Array.isArray(entry?.changes) ? entry.changes : [];
    for (const change of changes) {
      const messages = Array.isArray(change?.value?.messages) ? change.value.messages : [];
      for (const msg of messages) {
        if (msg?.type === 'text' && msg?.from && msg?.text?.body) {
          if (!markInboundWaProcessed(String(msg.id || ''))) {
            skippedDuplicates += 1;
            continue;
          }
          inboundCount += 1;
          if (process.env.WHATSAPP_TOKEN && process.env.WHATSAPP_PHONE_ID) {
            const text = String(msg.text.body).slice(0, 600);
            const gymLabel = publicSnapshot.gymName || 'our gym';
            const aiReply =
              (await callGeminiChat({ message: text, publicSnapshot })) ||
              `Hi! ${gymLabel} desk se Riya 😊 Free trial ya fees ke baare mein batane ke liye apna naam, goal (fat loss / muscle gain) aur morning/evening time reply kar do.`;
            const sendRes = await sendWhatsAppCloudMessage(msg.from, aiReply);
            if (sendRes.sent) repliedCount += 1;
          }
        }
      }
    }
  }
  return res.status(200).json({ ok: true, inboundCount, repliedCount, skippedDuplicates });
});

// Scheduled Daily Automation Cron endpoint (Cloud Scheduler / external cron with Bearer CRON_SECRET)
app.post('/api/automation/cron', async (req, res) => {
  const cronSecret = process.env.CRON_SECRET;
  if (!cronSecret) {
    return res.status(503).json({ error: 'CRON_SECRET is not configured.' });
  }
  const authHeader = String(req.headers.authorization || '');
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!safeEqual(token, cronSecret)) {
    return res.status(401).json({ error: 'Unauthorized cron request.' });
  }
  if (!adminDb) {
    return res.status(503).json({ error: 'Firebase Admin is not initialized.' });
  }

  const dryRun = req.body?.dryRun !== false;
  const targetOwnerId = String(req.body?.ownerId || '').trim();
  const today = todayIsoIST();
  const todayMs = new Date(`${today}T00:00:00.000Z`).getTime();

  const renderServerTpl = (tpl, vars) =>
    String(tpl || '').replace(/\{\{\s*(\w+)\s*\}\}/g, (_m, k) => (vars[k] !== undefined && vars[k] !== null ? String(vars[k]) : ''));

  try {
    const gymsSnap = targetOwnerId
      ? [await adminDb.collection('gyms').doc(targetOwnerId).get()].filter((d) => d.exists)
      : (await adminDb.collection('gyms').limit(50).get()).docs;

    const results = [];
    for (const gymDoc of gymsSnap) {
      const uid = gymDoc.id;
      const gym = gymDoc.data() || {};
      const gymName = gym.name || 'your gym';
      const [membersSnap, leadsSnap, rulesSnap] = await Promise.all([
        adminDb.collection('members').where('ownerId', '==', uid).get(),
        adminDb.collection('leads').where('ownerId', '==', uid).get(),
        adminDb.collection('automations').where('ownerId', '==', uid).get()
      ]);
      const rules = rulesSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
      const expiryRule = rules.find((r) => r.enabled && r.triggerType === 'expiry_before');
      const overdueRule = rules.find((r) => r.enabled && r.triggerType === 'overdue_after');
      const expiryThreshold = expiryRule ? Math.max(0, Number(expiryRule.daysThreshold ?? 3)) : Number(gym.graceDays ?? 3);
      const overdueThreshold = overdueRule ? Math.max(0, Number(overdueRule.daysThreshold ?? 1)) : 1;

      const expiring = [];
      const overdue = [];
      membersSnap.forEach((docSnap) => {
        const m = docSnap.data();
        if (m.status === 'frozen' || !m.expiryDate) return;
        const expMs = new Date(`${String(m.expiryDate).slice(0, 10)}T00:00:00.000Z`).getTime();
        if (!Number.isFinite(expMs)) return;
        const diff = Math.round((expMs - todayMs) / 86400000);
        if (diff >= 0 && diff <= expiryThreshold) {
          expiring.push({ id: docSnap.id, ...m, diff });
        } else if (diff < 0 && Math.abs(diff) >= overdueThreshold) {
          overdue.push({ id: docSnap.id, ...m, diff: Math.abs(diff) });
        }
      });

      let queuedCount = 0;
      let dispatchedCount = 0;
      if (!dryRun && (expiring.length || overdue.length)) {
        const existingSnap = await adminDb
          .collection('automationLogs')
          .where('ownerId', '==', uid)
          .get();
        const sentToday = new Set();
        existingSnap.forEach((d) => {
          const l = d.data();
          if (toIstDateKey(l.triggeredAt) === today) {
            sentToday.add(`${l.ruleId || ''}:${l.targetId || ''}`);
          }
        });
        const nowIso = new Date().toISOString();
        const candidates = [
          ...expiring.map((m) => ({
            ruleId: expiryRule?.id || 'cron-expiry',
            ruleName: expiryRule?.name || 'Daily Cron: Expiry Reminder',
            targetId: m.id,
            targetName: m.name,
            phone: m.phone,
            message: expiryRule?.template
              ? renderServerTpl(expiryRule.template, {
                  name: m.name,
                  code: m.code || '',
                  plan: m.planName || 'Membership',
                  expiry: m.expiryDate || '',
                  days: m.diff,
                  amount: `₹${Number(m.dueAmount || 0).toLocaleString('en-IN')}`,
                  gym: gymName
                })
              : `Namaste ${m.name} ji! ${gymName} membership ${m.diff} din mein expire ho rahi hai. Timely renew karke workout streak continue rakhein!`
          })),
          ...overdue.map((m) => ({
            ruleId: overdueRule?.id || 'cron-overdue',
            ruleName: overdueRule?.name || 'Daily Cron: Overdue Follow-up',
            targetId: m.id,
            targetName: m.name,
            phone: m.phone,
            message: overdueRule?.template
              ? renderServerTpl(overdueRule.template, {
                  name: m.name,
                  code: m.code || '',
                  plan: m.planName || 'Membership',
                  expiry: m.expiryDate || '',
                  days: m.diff,
                  amount: `₹${Number(m.dueAmount || 0).toLocaleString('en-IN')}`,
                  gym: gymName
                })
              : `Hi ${m.name} ji! ${gymName} membership ${m.diff} din se overdue hai. Aaj renew karein aur apna fitness routine wapas start karein!`
          }))
        ];
        for (const c of candidates.slice(0, 50)) {
          const key = `${c.ruleId}:${c.targetId}`;
          if (sentToday.has(key)) continue;
          sentToday.add(key);
          let status = 'queued';
          let sentAt = '';
          if (c.phone && process.env.WHATSAPP_TOKEN && process.env.WHATSAPP_PHONE_ID) {
            const sendRes = await sendWhatsAppCloudMessage(c.phone, c.message);
            if (sendRes.sent) {
              status = 'sent';
              sentAt = new Date().toISOString();
              dispatchedCount += 1;
            }
          }
          await adminDb.collection('automationLogs').add({
            ownerId: uid,
            ruleId: c.ruleId,
            ruleName: c.ruleName,
            targetType: 'member',
            targetId: c.targetId,
            targetName: c.targetName,
            phone: c.phone || '',
            channel: 'whatsapp',
            message: c.message.slice(0, 1200),
            status,
            triggeredAt: nowIso,
            sentAt
          });
          queuedCount += 1;
        }
      }

      results.push({
        ownerId: uid,
        expiringCount: expiring.length,
        overdueCount: overdue.length,
        pendingLeadsCount: leadsSnap.docs.filter((d) => !['converted', 'lost'].includes(d.data().stage)).length,
        queuedCount,
        dispatchedCount
      });
    }

    return res.json({ ok: true, date: today, dryRun, gymsProcessed: results.length, results });
  } catch (err) {
    console.error('Cron execution failed:', err.message);
    return res.status(500).json({ error: 'Cron automation execution failed.' });
  }
});

// Authenticated Razorpay Payment Link creator (falls back gracefully to NPCI UPI deep link)
app.post('/api/payments/razorpay/create-link', async (req, res) => {
  const decoded = await requireFirebaseUser(req, res);
  if (!decoded) return;

  const amountInr = Number(req.body?.amount || 0);
  const invoiceNo = String(req.body?.invoiceNo || 'IP-INV').slice(0, 40);
  const memberName = String(req.body?.memberName || 'Member').slice(0, 80);
  const memberPhone = String(req.body?.memberPhone || '').slice(0, 20);
  const upiId = String(req.body?.upiId || '').trim();
  const payeeName = String(req.body?.payeeName || 'IronPulse Gym').trim();
  const paymentDocId = String(req.body?.paymentId || '').trim().slice(0, 128);
  const memberId = String(req.body?.memberId || '').trim().slice(0, 128);
  const durationDays = Math.max(0, Math.min(3650, Number(req.body?.durationDays || 0)));

  if (!Number.isFinite(amountInr) || amountInr <= 0) {
    return res.status(400).json({ error: 'Amount must be greater than 0.' });
  }

  const upiFallback = upiId
    ? `upi://pay?${new URLSearchParams({
        pa: upiId,
        pn: payeeName.slice(0, 60),
        am: amountInr.toFixed(2),
        cu: 'INR',
        tn: `Invoice ${invoiceNo}`,
        tr: invoiceNo.replace(/[^a-zA-Z0-9-]/g, '').slice(0, 35)
      }).toString()}`
    : '';

  const keyId = process.env.RAZORPAY_KEY_ID;
  const keySecret = process.env.RAZORPAY_KEY_SECRET;
  if (!keyId || !keySecret) {
    return res.status(503).json({
      created: false,
      fallback: 'upi_uri',
      upiUri: upiFallback,
      error: 'Razorpay API keys are not configured. Use the All-UPI payment link instead.'
    });
  }

  try {
    const authToken = Buffer.from(`${keyId}:${keySecret}`).toString('base64');
    const resp = await fetch('https://api.razorpay.com/v1/payment_links', {
      method: 'POST',
      headers: {
        Authorization: `Basic ${authToken}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        amount: Math.round(amountInr * 100),
        currency: 'INR',
        reference_id: invoiceNo.replace(/[^a-zA-Z0-9-_]/g, '').slice(0, 40),
        description: `Gym Invoice ${invoiceNo} — ${memberName}`,
        customer: {
          name: memberName,
          contact: normalizeWaRecipient(memberPhone) || undefined
        },
        notify: { sms: false, email: false },
        notes: {
          ownerId: decoded.uid,
          invoiceNo,
          paymentId: paymentDocId,
          memberId,
          durationDays: String(durationDays)
        }
      })
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok) {
      return res.status(502).json({
        created: false,
        fallback: 'upi_uri',
        upiUri: upiFallback,
        error: data?.error?.description || 'Razorpay payment link creation failed.'
      });
    }
    return res.json({
      created: true,
      id: data.id,
      shortUrl: data.short_url,
      status: data.status
    });
  } catch (err) {
    return res.status(502).json({
      created: false,
      fallback: 'upi_uri',
      upiUri: upiFallback,
      error: err?.message || 'Razorpay request failed.'
    });
  }
});

// Razorpay Webhook (HMAC-SHA256 verified) — idempotently marks invoice paid & extends expiry
app.post('/api/payments/razorpay/webhook', async (req, res) => {
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET;
  if (!secret) {
    return res.status(503).json({ error: 'RAZORPAY_WEBHOOK_SECRET is not configured.' });
  }
  const sig = req.headers['x-razorpay-signature'];
  if (!verifyRazorpaySignature(req.rawBody, sig, secret)) {
    return res.status(401).json({ error: 'Invalid Razorpay webhook signature.' });
  }

  const event = String(req.body?.event || '');
  if (!['payment.captured', 'payment_link.paid'].includes(event)) {
    return res.json({ ok: true, ignored: true, event });
  }

  const entity =
    req.body?.payload?.payment?.entity || req.body?.payload?.payment_link?.entity || {};
  const notes = entity?.notes || {};
  const ownerId = String(notes.ownerId || '').trim();
  const paymentId = String(notes.paymentId || '').trim();
  const memberId = String(notes.memberId || '').trim();
  const durationDays = Math.max(0, Math.min(3650, Number(notes.durationDays || 0)));
  const payRef = String(entity.id || req.body?.payload?.payment?.entity?.id || '').slice(0, 100);

  if (!adminDb || !ownerId || !paymentId) {
    return res.json({ ok: true, reconciled: false, reason: 'missing_metadata_or_db' });
  }

  try {
    const today = todayIsoIST();
    const outcome = await adminDb.runTransaction(async (tx) => {
      const payRefDoc = adminDb.collection('payments').doc(paymentId);
      const paySnap = await tx.get(payRefDoc);
      if (!paySnap.exists) return 'payment_not_found';
      const payData = paySnap.data() || {};
      if (payData.ownerId !== ownerId) return 'owner_mismatch';
      if (payData.status === 'paid') return 'already_paid';
      if (payData.status === 'refunded') return 'already_refunded';

      // Firestore transactions require ALL reads before ANY writes
      let memRef = null;
      let memSnap = null;
      if (memberId && durationDays > 0) {
        memRef = adminDb.collection('members').doc(memberId);
        memSnap = await tx.get(memRef);
      }

      tx.update(payRefDoc, {
        status: 'paid',
        paidDate: payData.paidDate || today,
        method: entity.method === 'card' ? 'card' : entity.method === 'netbanking' ? 'bank' : 'upi',
        reference: payRef || payData.reference || 'RAZORPAY'
      });

      if (memRef && memSnap?.exists && memSnap.data()?.ownerId === ownerId) {
        const curExp = String(memSnap.data()?.expiryDate || '');
        const baseDate = curExp > today ? curExp : today;
        tx.update(memRef, {
          expiryDate: addDaysIsoServer(baseDate, durationDays),
          dueAmount: 0,
          status: 'active',
          updatedAt: new Date().toISOString()
        });
      }
      return 'reconciled';
    });

    return res.json({ ok: true, event, outcome });
  } catch (err) {
    console.error('Razorpay webhook reconciliation error:', err.message);
    return res.status(500).json({ error: 'Webhook reconciliation failed.' });
  }
});

// Authenticated automation digest endpoint using Firebase Admin SDK
app.get('/api/automation/digest', async (req, res) => {
  if (!adminDb) {
    return res.status(503).json({
      error: 'Cloud digest unavailable: Firebase Admin is not initialized.'
    });
  }
  const decoded = await requireFirebaseUser(req, res);
  if (!decoded) return;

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

    const today = todayIsoIST();
    const todayMs = new Date(`${today}T00:00:00.000Z`).getTime();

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
    let collectedRevenue = 0;
    let pendingAmount = 0;
    paymentsSnap.forEach((doc) => {
      const p = doc.data();
      if (p.status !== 'refunded') totalRevenue += Number(p.totalAmount || 0);
      if (p.status === 'paid' || p.status === 'partial') collectedRevenue += Number(p.totalAmount || 0);
      if (p.status === 'pending') pendingAmount += Number(p.totalAmount || 0);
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
        collectedRevenue,
        pendingAmount,
        totalExpenses,
        netProfit: collectedRevenue - totalExpenses
      }
    });
  } catch (err) {
    console.error('Digest query failed:', err);
    res.status(500).json({ error: 'Could not compute automation digest.' });
  }
});

// Separate Member Portal Authentication (Member ID + exact 10-digit registered phone)
if (process.env.K_SERVICE && !process.env.MEMBER_SESSION_SECRET) {
  console.warn('WARNING: MEMBER_SESSION_SECRET is not set; member sessions will reset on restart/deploy.');
}
const memberSessionSecret = process.env.MEMBER_SESSION_SECRET || crypto.randomBytes(32).toString('hex');
const allowMemberLogin = createRateLimiter(15, 60000);

async function buildMemberPortalSnapshot(memberDoc) {
  const m = memberDoc.data() || {};
  const ownerId = m.ownerId;
  const [gymSnap, woSnap, dietSnap, attSnap, paySnap, classSnap, progSnap, reqSnap, bookSnap] = await Promise.all([
    adminDb.collection('gyms').doc(ownerId).get(),
    adminDb.collection('workouts').where('ownerId', '==', ownerId).limit(50).get(),
    adminDb.collection('diets').where('ownerId', '==', ownerId).limit(50).get(),
    adminDb.collection('attendance').where('ownerId', '==', ownerId).where('memberId', '==', memberDoc.id).limit(500).get(),
    adminDb.collection('payments').where('ownerId', '==', ownerId).where('memberId', '==', memberDoc.id).limit(200).get(),
    adminDb.collection('classes').where('ownerId', '==', ownerId).limit(30).get(),
    adminDb.collection('progress').where('ownerId', '==', ownerId).where('memberId', '==', memberDoc.id).limit(100).get(),
    adminDb.collection('memberRequests').where('ownerId', '==', ownerId).where('memberId', '==', memberDoc.id).limit(20).get(),
    adminDb.collection('classBookings').where('ownerId', '==', ownerId).where('memberId', '==', memberDoc.id).limit(50).get()
  ]);
  const gym = gymSnap.exists ? gymSnap.data() || {} : {};
  const bookedClassIds = new Set(bookSnap.docs.filter((d) => d.data()?.status === 'booked').map((d) => d.data().classId));
  const workoutDoc = pickAssignedPlan(
    woSnap.docs.map((d) => d.data()),
    m.name,
    m.code
  );
  const dietDoc = pickAssignedPlan(
    dietSnap.docs.map((d) => d.data()),
    m.name,
    m.code
  );
  const recentAttendance = attSnap.docs
    .map((d) => d.data())
    .sort((a, b) => String(b.checkInAt || '').localeCompare(String(a.checkInAt || '')))
    .slice(0, 14)
    .map((a) => ({
      dateKey: a.dateKey || '',
      checkInAt: a.checkInAt || '',
      checkOutAt: a.checkOutAt || '',
      gateResult: a.gateResult || 'allowed'
    }));
  const recentPayments = paySnap.docs
    .map((d) => d.data())
    .sort((a, b) => String(b.paidDate || b.createdAt || '').localeCompare(String(a.paidDate || a.createdAt || '')))
    .slice(0, 12)
    .map((p) => ({
      invoiceNo: p.invoiceNo || '',
      planName: p.planName || '',
      baseAmount: Number(p.baseAmount || 0),
      discount: Number(p.discount || 0),
      gstRate: Number(p.gstRate || 0),
      gstAmount: Number(p.gstAmount || 0),
      totalAmount: Number(p.totalAmount || 0),
      paidDate: p.paidDate || '',
      reference: p.reference || '',
      method: p.method || 'upi',
      status: p.status || 'paid'
    }));
  const classes = classSnap.docs
    .map((d) => ({ id: d.id, ...(d.data() || {}) }))
    .filter((c) => c.status !== 'cancelled')
    .slice(0, 10)
    .map((c) => ({
      id: c.id,
      name: c.name || 'Class',
      trainerName: c.trainerName || '',
      daySchedule: c.daySchedule || '',
      timeSlot: c.timeSlot || '',
      room: c.room || '',
      capacity: Number(c.capacity || 15),
      bookedCount: Number(c.bookedCount || 0),
      isBookedByMe: bookedClassIds.has(c.id),
      status: c.status || 'open'
    }));
  const progressLogs = progSnap.docs
    .map((d) => d.data())
    .filter((pr) => Number(pr.weightKg) > 0)
    .sort((a, b) => String(a.date || '').localeCompare(String(b.date || '')))
    .slice(-20)
    .map((pr) => ({
      date: pr.date || '',
      weightKg: Number(pr.weightKg || 0),
      bodyFatPct: pr.bodyFatPct !== undefined && pr.bodyFatPct !== '' ? Number(pr.bodyFatPct) : null,
      notes: String(pr.notes || '').slice(0, 120)
    }));
  const recentRequests = reqSnap.docs
    .map((d) => ({ id: d.id, ...(d.data() || {}) }))
    .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')))
    .slice(0, 5)
    .map((r) => ({
      id: r.id,
      type: r.type || 'freeze',
      days: Number(r.days || 0),
      reason: String(r.reason || '').slice(0, 160),
      status: r.status || 'pending',
      decisionNote: String(r.decisionNote || '').slice(0, 160),
      createdAt: r.createdAt || ''
    }));

  const today = todayIsoIST();
  const status = deriveMemberStatusServer(m, today);

  return {
    memberId: memberDoc.id,
    code: m.code || '',
    name: m.name || 'Member',
    goal: m.goal || 'Fitness',
    locker: m.locker || '',
    planName: m.planName || 'Membership',
    startDate: m.startDate || '',
    expiryDate: m.expiryDate || '',
    status,
    streak: Number(m.streak || 0),
    totalVisits: Number(m.totalVisits || 0),
    trainerName: m.trainerName || '',
    dueAmount: Number(m.dueAmount || 0),
    gymName: gym.name || 'IronPulse Fitness Studio',
    gymPhone: gym.phone || gym.whatsapp || '',
    gymWhatsapp: gym.whatsapp || gym.phone || '',
    gymGstin: gym.gstin || '',
    gymAddress: gym.address || '',
    gymCity: gym.city || '',
    openTime: gym.openTime || '05:30',
    closeTime: gym.closeTime || '22:30',
    upiId: gym.upiId || '',
    upiPayeeName: gym.upiPayeeName || gym.name || 'IronPulse Fitness Studio',
    qrKey: deriveMemberQrKey(memberDoc.id, memberSessionSecret),
    workout: workoutDoc
      ? {
          name: workoutDoc.name || 'Workout Plan',
          goal: workoutDoc.goal || '',
          level: workoutDoc.level || '',
          daysPerWeek: Number(workoutDoc.daysPerWeek || 0),
          scheduleText: workoutDoc.scheduleText || ''
        }
      : null,
    diet: dietDoc
      ? {
          name: dietDoc.name || 'Diet Plan',
          type: dietDoc.type || '',
          goal: dietDoc.goal || '',
          calories: Number(dietDoc.calories || 0),
          proteinG: Number(dietDoc.proteinG || 0),
          carbsG: Number(dietDoc.carbsG || 0),
          fatsG: Number(dietDoc.fatsG || 0),
          mealsText: dietDoc.mealsText || ''
        }
      : null,
    recentAttendance,
    recentPayments,
    classes,
    progressLogs,
    recentRequests
  };
}

app.post('/api/member/login', async (req, res) => {
  if (!allowMemberLogin(getClientIp(req))) {
    return res.status(429).json({ error: 'Bahut zyada login attempts. 1 minute baad try karein.' });
  }
  if (!adminDb) {
    return res.status(503).json({
      error: 'Member cloud login abhi unavailable hai. Kripya thodi der baad dobara try karein.'
    });
  }
  const code = String(req.body?.memberCode || '').trim().toUpperCase().slice(0, 32);
  const phoneKey = phoneKey10Server(req.body?.phone);
  if (!code || phoneKey.length < 10) {
    return res.status(400).json({ error: 'Valid Member ID (e.g. IP-1001) aur 10-digit Mobile Number daalein.' });
  }
  try {
    const snap = await adminDb.collection('members').where('code', '==', code).limit(10).get();
    const matched = snap.docs.find((d) => safeEqual(phoneKey10Server(d.data()?.phone), phoneKey));
    if (!matched) {
      return res.status(401).json({ error: 'Member ID ya registered mobile number match nahi hua.' });
    }
    const snapshot = await buildMemberPortalSnapshot(matched);
    const token = signMemberToken({ memberId: matched.id, ownerId: matched.data().ownerId, code }, memberSessionSecret, 86400);
    return res.json({ ok: true, token, snapshot });
  } catch (err) {
    console.error('Member login error:', err.message);
    return res.status(500).json({ error: 'Member login check fail hua. Dubara koshish karein.' });
  }
});

const allowMemberOtpRequest = createRateLimiter(8, 60000);
const allowMemberOtpVerify = createRateLimiter(15, 60000);

function otpChallengeDocId(phoneKey, optionalCode = '') {
  return crypto
    .createHash('sha256')
    .update(`${phoneKey}:${String(optionalCode || '').trim().toUpperCase()}`)
    .digest('hex')
    .slice(0, 40);
}

async function findMemberDocByPhone(phoneKey, optionalCode = '') {
  if (!adminDb || !phoneKey) return { doc: null, ambiguous: false };
  const cleanCode = String(optionalCode || '').trim().toUpperCase().slice(0, 32);
  if (cleanCode) {
    const snap = await adminDb.collection('members').where('code', '==', cleanCode).limit(10).get();
    const matched = snap.docs.find((d) => safeEqual(phoneKey10Server(d.data()?.phone), phoneKey));
    return { doc: matched || null, ambiguous: false };
  }

  const variants = [...new Set([phoneKey, `+91${phoneKey}`, `91${phoneKey}`, `0${phoneKey}`])];
  const exactSnap = await adminDb.collection('members').where('phone', 'in', variants).limit(5).get();
  let matches = exactSnap.docs;
  if (!matches.length) {
    const scanSnap = await adminDb.collection('members').limit(1000).get();
    matches = scanSnap.docs.filter((d) => phoneKey10Server(d.data()?.phone) === phoneKey);
  }
  if (!matches.length) return { doc: null, ambiguous: false };
  if (matches.length > 1) return { doc: null, ambiguous: true };
  return { doc: matches[0], ambiguous: false };
}

app.post('/api/member/otp/request', async (req, res) => {
  if (!allowMemberOtpRequest(getClientIp(req))) {
    return res.status(429).json({ error: 'Bahut zyada OTP requests. 1 minute baad try karein.' });
  }
  if (!adminDb) {
    return res.status(503).json({ error: 'Cloud service abhi unavailable hai.' });
  }
  if (!process.env.WHATSAPP_TOKEN || !process.env.WHATSAPP_PHONE_ID) {
    return res.status(503).json({
      channelAvailable: false,
      error: 'WhatsApp OTP abhi server par configured nahi hai (WHATSAPP_TOKEN / WHATSAPP_PHONE_ID zaroori hai). SMS OTP ya Member ID + Phone se login karein.'
    });
  }
  const optionalCode = String(req.body?.memberCode || '').trim().toUpperCase().slice(0, 32);
  const phoneKey = phoneKey10Server(req.body?.phone);
  const e164 = normalizeE164India(req.body?.phone);
  if (phoneKey.length < 10 || !e164) {
    return res.status(400).json({ error: 'Valid 10-digit registered mobile number daalein.' });
  }
  try {
    const { doc: memberDoc, ambiguous } = await findMemberDocByPhone(phoneKey, optionalCode);
    if (ambiguous) {
      return res.status(409).json({
        error: 'Is mobile number se multiple members mile hain — kripya optional Member ID (e.g. IP-1001) bhi daalein.'
      });
    }
    if (!memberDoc) {
      return res.status(404).json({
        error: 'Is mobile number se koi registered member nahi mila. Reception se apna number verify karwayein.'
      });
    }

    const docRef = adminDb.collection('otpChallenges').doc(otpChallengeDocId(phoneKey, optionalCode));
    const existing = await docRef.get();
    const now = Date.now();
    if (existing.exists && Number(existing.data()?.cooldownUntil || 0) > now) {
      const waitSec = Math.ceil((Number(existing.data().cooldownUntil) - now) / 1000);
      return res.status(429).json({ error: `Naya OTP bhejne ke liye ${waitSec}s wait karein.` });
    }

    const otp = generateNumericOtp(6);
    const salt = crypto.randomBytes(16).toString('hex');
    const otpHash = hashOtpCode(otp, salt, memberSessionSecret);
    const gymSnap = await adminDb.collection('gyms').doc(memberDoc.data().ownerId).get();
    const gymName = gymSnap.exists ? gymSnap.data()?.name || 'IronPulse Gym' : 'IronPulse Gym';

    await docRef.set({
      memberId: memberDoc.id,
      ownerId: memberDoc.data().ownerId,
      code: memberDoc.data().code || '',
      salt,
      otpHash,
      attempts: 0,
      used: false,
      createdAt: new Date(now).toISOString(),
      cooldownUntil: now + 45 * 1000,
      expiresAt: now + 5 * 60 * 1000
    });

    const sendRes = await sendWhatsAppCloudMessage(
      e164,
      `Your ${gymName} login OTP is ${otp}. Valid for 5 minutes. Kisi ke saath share na karein.`,
      process.env.WHATSAPP_OTP_TEMPLATE_NAME
        ? {
            templateName: process.env.WHATSAPP_OTP_TEMPLATE_NAME,
            templateLang: process.env.WHATSAPP_TEMPLATE_LANG || 'en',
            templateParams: [otp, gymName]
          }
        : {}
    );
    if (!sendRes?.sent) {
      await docRef.delete().catch(() => {});
      return res.status(502).json({
        error: 'WhatsApp par OTP deliver nahi ho saka. Kripya SMS OTP ya Member ID + Phone try karein.'
      });
    }

    return res.json({
      ok: true,
      channel: 'whatsapp',
      maskedPhone: maskIndianPhone(phoneKey),
      expiresInSec: 300,
      cooldownSec: 45
    });
  } catch (err) {
    console.error('Member OTP request error:', err.message);
    return res.status(500).json({ error: 'OTP send karne mein error aaya. Dubara try karein.' });
  }
});

app.post('/api/member/otp/verify', async (req, res) => {
  if (!allowMemberOtpVerify(getClientIp(req))) {
    return res.status(429).json({ error: 'Bahut zyada verification attempts. 1 minute baad try karein.' });
  }
  if (!adminDb) {
    return res.status(503).json({ error: 'Cloud service abhi unavailable hai.' });
  }
  const optionalCode = String(req.body?.memberCode || '').trim().toUpperCase().slice(0, 32);
  const phoneKey = phoneKey10Server(req.body?.phone);
  const otp = String(req.body?.otp || '').replace(/\D/g, '');
  if (phoneKey.length < 10 || otp.length !== 6) {
    return res.status(400).json({ error: 'Valid 10-digit mobile number aur 6-digit OTP daalein.' });
  }
  const docRef = adminDb.collection('otpChallenges').doc(otpChallengeDocId(phoneKey, optionalCode));
  try {
    const outcome = await adminDb.runTransaction(async (tx) => {
      const snap = await tx.get(docRef);
      if (!snap.exists) {
        return { ok: false, status: 400, error: 'Koi active OTP request nahi mili. Pehle OTP bhejein.' };
      }
      const data = snap.data() || {};
      if (data.used) {
        return { ok: false, status: 400, error: 'Yeh OTP pehle use ho chuka hai. Naya OTP mangwayein.' };
      }
      if (Date.now() > Number(data.expiresAt || 0)) {
        tx.delete(docRef);
        return { ok: false, status: 400, error: 'OTP expire ho gaya hai. Naya OTP mangwayein.' };
      }
      const attempts = Number(data.attempts || 0);
      if (attempts >= 5) {
        tx.delete(docRef);
        return { ok: false, status: 429, error: '5 galat attempts — security ke liye OTP invalidate ho gaya. Naya OTP bhejein.' };
      }
      const valid = verifyOtpHash(otp, data.salt, data.otpHash, memberSessionSecret);
      if (!valid) {
        tx.update(docRef, { attempts: attempts + 1 });
        return { ok: false, status: 401, error: `Galat OTP (${Math.max(0, 4 - attempts)} attempts bache hain).` };
      }
      tx.update(docRef, { used: true, usedAt: new Date().toISOString() });
      return { ok: true, memberId: data.memberId, ownerId: data.ownerId, code: data.code || '' };
    });
    if (!outcome.ok) {
      return res.status(outcome.status).json({ error: outcome.error });
    }

    const memberDoc = await adminDb.collection('members').doc(outcome.memberId).get();
    if (!memberDoc.exists || memberDoc.data()?.ownerId !== outcome.ownerId) {
      return res.status(401).json({ error: 'Member record nahi mila.' });
    }
    const snapshot = await buildMemberPortalSnapshot(memberDoc);
    const token = signMemberToken(
      { memberId: memberDoc.id, ownerId: outcome.ownerId, code: memberDoc.data()?.code || outcome.code },
      memberSessionSecret,
      86400
    );
    return res.json({ ok: true, token, snapshot });
  } catch (err) {
    console.error('Member OTP verify error:', err.message);
    return res.status(500).json({ error: 'OTP verify karne mein error aaya. Dubara try karein.' });
  }
});

app.post('/api/member/login-firebase', async (req, res) => {
  if (!allowMemberLogin(getClientIp(req))) {
    return res.status(429).json({ error: 'Bahut zyada login attempts. 1 minute baad try karein.' });
  }
  if (!adminAuth || !adminDb) {
    return res.status(503).json({ error: 'Member cloud login abhi unavailable hai.' });
  }
  const idToken = String(req.body?.idToken || '').trim();
  const optionalCode = String(req.body?.memberCode || '').trim().toUpperCase().slice(0, 32);
  if (!idToken) {
    return res.status(400).json({ error: 'Firebase phone verification token missing hai.' });
  }
  try {
    const decoded = await adminAuth.verifyIdToken(idToken);
    const phoneKey = phoneKey10Server(decoded.phone_number || '');
    if (phoneKey.length < 10) {
      return res.status(401).json({ error: 'Verified mobile number token mein nahi mila.' });
    }
    const { doc: memberDoc, ambiguous } = await findMemberDocByPhone(phoneKey, optionalCode);
    if (ambiguous) {
      return res.status(409).json({
        error: 'Is mobile number se multiple members mile hain — kripya optional Member ID (e.g. IP-1001) bhi daalein.'
      });
    }
    if (!memberDoc) {
      return res.status(404).json({
        error: `Verified number (${maskIndianPhone(phoneKey)}) se koi registered member nahi mila. Reception se number update karwayein.`
      });
    }
    const snapshot = await buildMemberPortalSnapshot(memberDoc);
    const token = signMemberToken(
      { memberId: memberDoc.id, ownerId: memberDoc.data().ownerId, code: memberDoc.data().code || optionalCode },
      memberSessionSecret,
      86400
    );
    return res.json({ ok: true, token, snapshot });
  } catch (err) {
    console.error('Member Firebase phone login error:', err.message);
    return res.status(401).json({ error: 'SMS verification expire ya invalid ho gayi. Dobara OTP bhejein.' });
  }
});

app.get('/api/member/me', async (req, res) => {
  if (!adminDb) {
    return res.status(503).json({ error: 'Cloud service unavailable.' });
  }
  const authHeader = String(req.headers.authorization || '');
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  const payload = verifyMemberToken(token, memberSessionSecret);
  if (!payload) {
    return res.status(401).json({ error: 'Member session expire ho gaya hai. Dubara login karein.' });
  }
  try {
    const memberDoc = await adminDb.collection('members').doc(payload.memberId).get();
    if (!memberDoc.exists || memberDoc.data()?.ownerId !== payload.ownerId) {
      return res.status(401).json({ error: 'Member record nahi mila.' });
    }
    const snapshot = await buildMemberPortalSnapshot(memberDoc);
    return res.json({ ok: true, snapshot });
  } catch (err) {
    console.error('Member session refresh error:', err.message);
    return res.status(500).json({ error: 'Member pass refresh nahi ho saka.' });
  }
});

async function requireMemberSession(req, res) {
  if (!adminDb) {
    res.status(503).json({ error: 'Cloud service unavailable.' });
    return null;
  }
  const authHeader = String(req.headers.authorization || '');
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  const payload = verifyMemberToken(token, memberSessionSecret);
  if (!payload) {
    res.status(401).json({ error: 'Member session expire ho gaya hai. Dubara login karein.' });
    return null;
  }
  const memberDoc = await adminDb.collection('members').doc(payload.memberId).get();
  if (!memberDoc.exists || memberDoc.data()?.ownerId !== payload.ownerId) {
    res.status(401).json({ error: 'Member record nahi mila.' });
    return null;
  }
  return { payload, memberDoc };
}

// Cryptographic verification for 60s rotating anti-screenshot Entry QR
app.post('/api/attendance/verify-qr', async (req, res) => {
  const user = await requireFirebaseUser(req, res);
  if (!user) return;
  if (!adminDb) {
    return res.status(503).json({ error: 'Cloud database unavailable.' });
  }
  const rawQr = String(req.body?.qrValue || '').trim();
  const result = verifyRotatingQr(rawQr, memberSessionSecret);
  if (!result.dynamic) {
    return res.json({ ok: true, dynamic: false });
  }
  if (!result.ok) {
    return res.status(403).json({
      ok: false,
      dynamic: true,
      expired: Boolean(result.expired),
      error: result.expired
        ? 'Screenshot / Expired QR blocked! Member app mein fresh QR dikhayein.'
        : 'Invalid QR signature — fake ya altered QR block kiya gaya.'
    });
  }
  try {
    const memberDoc = await adminDb.collection('members').doc(result.memberId).get();
    if (!memberDoc.exists || memberDoc.data()?.ownerId !== user.uid) {
      return res.status(403).json({ ok: false, dynamic: true, error: 'Yeh QR is gym account se belong nahi karta.' });
    }
    return res.json({ ok: true, dynamic: true, memberId: memberDoc.id, code: result.code });
  } catch (err) {
    console.error('QR verify error:', err.message);
    return res.status(500).json({ error: 'QR verification fail hui.' });
  }
});

// Member Portal: submit Freeze Membership request (goes directly to Owner Approval Queue)
app.post('/api/member/freeze-request', async (req, res) => {
  const session = await requireMemberSession(req, res);
  if (!session) return;
  const { payload, memberDoc } = session;
  const m = memberDoc.data() || {};
  const days = Math.max(1, Math.min(90, Math.round(Number(req.body?.days) || 7)));
  const reason = String(req.body?.reason || '').trim().slice(0, 240);
  if (!reason) {
    return res.status(400).json({ error: 'Freeze ka short reason likhein (e.g. Travel / Medical).' });
  }
  try {
    const existingSnap = await adminDb
      .collection('memberRequests')
      .where('ownerId', '==', payload.ownerId)
      .where('memberId', '==', memberDoc.id)
      .where('status', '==', 'pending')
      .limit(3)
      .get();
    if (!existingSnap.empty) {
      return res.status(409).json({ error: 'Aapki ek freeze request pehle se Pending approval mein hai.' });
    }
    await adminDb.collection('memberRequests').add({
      ownerId: payload.ownerId,
      memberId: memberDoc.id,
      memberCode: m.code || '',
      memberName: m.name || 'Member',
      memberPhone: m.phone || '',
      type: 'freeze',
      days,
      reason,
      status: 'pending',
      decisionNote: '',
      createdAt: new Date().toISOString(),
      decidedAt: ''
    });
    const snapshot = await buildMemberPortalSnapshot(memberDoc);
    return res.json({ ok: true, snapshot });
  } catch (err) {
    console.error('Freeze request error:', err.message);
    return res.status(500).json({ error: 'Freeze request save nahi ho saki.' });
  }
});

// Member Portal: atomic Group Class Book / Cancel toggle
app.post('/api/member/class-booking', async (req, res) => {
  const session = await requireMemberSession(req, res);
  if (!session) return;
  const { payload, memberDoc } = session;
  const classId = String(req.body?.classId || '').trim().slice(0, 128);
  const action = req.body?.action === 'cancel' ? 'cancel' : 'book';
  if (!classId) {
    return res.status(400).json({ error: 'Valid classId required.' });
  }
  const classRef = adminDb.collection('classes').doc(classId);
  const bookingRef = adminDb.collection('classBookings').doc(`${classId}_${memberDoc.id}`);
  try {
    const outcome = await adminDb.runTransaction(async (tx) => {
      const [classSnap, bookSnap] = await Promise.all([tx.get(classRef), tx.get(bookingRef)]);
      if (!classSnap.exists || classSnap.data()?.ownerId !== payload.ownerId) {
        return { ok: false, status: 404, error: 'Class nahi mili.' };
      }
      const cls = classSnap.data() || {};
      if (cls.status === 'cancelled') {
        return { ok: false, status: 400, error: 'Yeh class cancelled hai.' };
      }
      const capacity = Math.max(1, Number(cls.capacity || 15));
      const bookedCount = Math.max(0, Number(cls.bookedCount || 0));
      const alreadyBooked = bookSnap.exists && bookSnap.data()?.status === 'booked';

      if (action === 'book') {
        if (alreadyBooked) return { ok: true, changed: false };
        if (bookedCount >= capacity) {
          return { ok: false, status: 409, error: 'Yeh class full ho chuki hai.' };
        }
        const nextCount = bookedCount + 1;
        tx.set(bookingRef, {
          ownerId: payload.ownerId,
          classId,
          memberId: memberDoc.id,
          memberName: memberDoc.data()?.name || 'Member',
          memberCode: memberDoc.data()?.code || '',
          status: 'booked',
          updatedAt: new Date().toISOString()
        });
        tx.update(classRef, {
          bookedCount: nextCount,
          status: nextCount >= capacity ? 'full' : 'open'
        });
        return { ok: true, changed: true };
      }

      if (!alreadyBooked) return { ok: true, changed: false };
      const nextCount = Math.max(0, bookedCount - 1);
      tx.set(bookingRef, {
        ownerId: payload.ownerId,
        classId,
        memberId: memberDoc.id,
        status: 'cancelled',
        updatedAt: new Date().toISOString()
      }, { merge: true });
      tx.update(classRef, {
        bookedCount: nextCount,
        status: 'open'
      });
      return { ok: true, changed: true };
    });

    if (!outcome.ok) {
      return res.status(outcome.status).json({ error: outcome.error });
    }
    const snapshot = await buildMemberPortalSnapshot(memberDoc);
    return res.json({ ok: true, snapshot });
  } catch (err) {
    console.error('Class booking error:', err.message);
    return res.status(500).json({ error: 'Class booking update nahi ho saki.' });
  }
});

// Owner Portal: fetch Member Requests queue strictly isolated by ownerId
app.get('/api/owner/member-requests', async (req, res) => {
  const user = await requireFirebaseUser(req, res);
  if (!user) return;
  if (!adminDb) {
    return res.status(503).json({ error: 'Cloud database unavailable.' });
  }
  try {
    const snap = await adminDb
      .collection('memberRequests')
      .where('ownerId', '==', user.uid)
      .limit(50)
      .get();
    const requests = snap.docs
      .map((d) => ({ id: d.id, ...(d.data() || {}) }))
      .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
    return res.json({ ok: true, requests });
  } catch (err) {
    console.error('Fetch member requests error:', err.message);
    return res.status(500).json({ error: 'Member requests load nahi ho sakin.' });
  }
});

// Owner Portal: approve or reject a member freeze request atomically
app.post('/api/owner/member-requests/:id/decide', async (req, res) => {
  const user = await requireFirebaseUser(req, res);
  if (!user) return;
  if (!adminDb) {
    return res.status(503).json({ error: 'Cloud database unavailable.' });
  }
  const reqId = String(req.params.id || '').trim();
  const decision = req.body?.decision === 'approved' ? 'approved' : req.body?.decision === 'rejected' ? 'rejected' : '';
  const decisionNote = String(req.body?.note || '').trim().slice(0, 200);
  if (!reqId || !decision) {
    return res.status(400).json({ error: 'Valid request ID aur decision (approved/rejected) zaroori hai.' });
  }
  const reqRef = adminDb.collection('memberRequests').doc(reqId);
  try {
    const result = await adminDb.runTransaction(async (tx) => {
      const snap = await tx.get(reqRef);
      if (!snap.exists || snap.data()?.ownerId !== user.uid) {
        return { ok: false, status: 404, error: 'Request nahi mili.' };
      }
      const data = snap.data() || {};
      if (data.status !== 'pending') {
        return { ok: false, status: 409, error: 'Yeh request pehle hi process ho chuki hai.' };
      }
      const nowIso = new Date().toISOString();
      if (decision === 'approved' && data.type === 'freeze' && data.memberId) {
        const memRef = adminDb.collection('members').doc(data.memberId);
        const memSnap = await tx.get(memRef);
        if (memSnap.exists && memSnap.data()?.ownerId === user.uid) {
          tx.update(memRef, { status: 'frozen', updatedAt: nowIso });
        }
      }
      tx.update(reqRef, { status: decision, decisionNote, decidedAt: nowIso });
      return { ok: true, decision, memberId: data.memberId || '', memberName: data.memberName || '' };
    });
    if (!result.ok) {
      return res.status(result.status).json({ error: result.error });
    }
    return res.json(result);
  } catch (err) {
    console.error('Decide member request error:', err.message);
    return res.status(500).json({ error: 'Request decision save nahi hua.' });
  }
});

// Return 404 JSON for unknown API endpoints instead of SPA index.html
app.all('/api/{*splat}', (_req, res) => {
  res.status(404).json({ error: 'API route not found.' });
});

// Android Digital Asset Links for Trusted Web Activity (.apk) verification
app.get('/.well-known/assetlinks.json', (_req, res) => {
  const dynamicLinks = buildAssetLinksJson(
    process.env.ANDROID_PACKAGE_NAME,
    process.env.ANDROID_SHA256_FINGERPRINTS
  );
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Cache-Control', 'no-cache');
  return res.json(dynamicLinks);
});

// Serve static built frontend
const distDir = path.join(__dirname, 'dist');
if (fs.existsSync(distDir)) {
  app.use(
    '/assets',
    express.static(path.join(distDir, 'assets'), {
      maxAge: '1y',
      immutable: true
    })
  );
  app.get('/sw.js', (_req, res) => {
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    res.setHeader('Service-Worker-Allowed', '/');
    res.sendFile(path.join(distDir, 'sw.js'));
  });
  app.get('/manifest.webmanifest', (_req, res) => {
    res.setHeader('Content-Type', 'application/manifest+json');
    res.setHeader('Cache-Control', 'no-cache');
    res.sendFile(path.join(distDir, 'manifest.webmanifest'));
  });
  app.use(express.static(distDir, { maxAge: '1h', index: false }));
  app.get('/{*splat}', (_req, res) => {
    res.setHeader('Cache-Control', 'no-cache');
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
