import { useCallback, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  query,
  setDoc,
  updateDoc,
  where,
  writeBatch
} from 'firebase/firestore';
import {
  BarChart3,
  Bot,
  Briefcase,
  Download,
  Dumbbell,
  ExternalLink,
  LayoutDashboard,
  Lock,
  LogIn,
  Menu,
  Mic,
  Moon,
  QrCode,
  ReceiptIndianRupee,
  Search,
  Settings,
  Sparkles,
  Sun,
  Users,
  WifiOff,
  X
} from 'lucide-react';
import {
  OperationType,
  auth,
  confirmPhoneOtp,
  db,
  getAuthHeaderToken,
  getStandaloneUrl,
  handleFirestoreError,
  isEmbeddedPreview,
  sendPhoneOtp,
  signInWithGoogle,
  signOutMemberOtpAuth,
  signOutUser
} from './firebase.js';
import {
  addDaysISO,
  decodePortalPayload,
  deriveMemberStatus,
  evaluateAutomations,
  nextInvoiceNo,
  nextMemberCode,
  resolvePortalMode,
  toISTDateKey,
  todayISO
} from './lib/automation.js';
import {
  auditDuplicates,
  decodeConciergePayload,
  findDuplicateMatch,
  phoneKey10
} from './lib/aiAgent.js';
import {
  canAccessPage,
  canDelete as rbacCanDelete,
  canViewFinance as rbacCanViewFinance,
  generateSalt,
  getRoleMeta,
  hashPin,
  loadRbacState,
  normalizeRole,
  saveRbacState,
  verifyPin
} from './lib/rbac.js';
import {
  buildGymBackupJson,
  loadFreezeMeta,
  parseGymBackupJson,
  parseVoiceCommand,
  saveFreezeMeta
} from './lib/proTools.js';
import DashboardView from './components/DashboardView.jsx';
import MembersView from './components/MembersView.jsx';
import AttendanceView from './components/AttendanceView.jsx';
import BillingView from './components/BillingView.jsx';
import AutomationsView from './components/AutomationsView.jsx';
import AiAgentView from './components/AiAgentView.jsx';
import FitnessView from './components/FitnessView.jsx';
import OperationsView from './components/OperationsView.jsx';
import ReportsView from './components/ReportsView.jsx';
import MemberPortalView from './components/MemberPortalView.jsx';
import PublicAgentView from './components/PublicAgentView.jsx';
import SettingsView from './components/SettingsView.jsx';
import Modal, { ConfirmModal } from './components/Modal.jsx';
import AuthGateView from './components/AuthGateView.jsx';

const DEFAULT_GYM = {
  name: 'My Gym',
  tagline: '',
  phone: '',
  whatsapp: '',
  address: '',
  city: '',
  gstin: '',
  upiId: '',
  upiPayeeName: '',
  gstEnabled: false,
  gstRate: 18,
  openTime: '05:30',
  closeTime: '22:30',
  graceDays: 3,
  autoFreezeDays: 7,
  currency: 'INR'
};

const NAV_GROUPS = [
  {
    label: 'Rozmarra Ops',
    items: [
      { id: 'dashboard', label: 'Dashboard', sub: 'Overview, alerts aur quick actions', icon: LayoutDashboard },
      { id: 'members', label: 'Members & Leads', sub: 'Directory, CRM aur digital QR pass', icon: Users },
      { id: 'attendance', label: 'QR Attendance', sub: 'Smart camera/gate check-in aur streaks', icon: QrCode }
    ]
  },
  {
    label: 'Growth & Automation',
    items: [
      { id: 'ai_agent', label: 'AI Client Agent', sub: 'Client chat, alerts, onboarding & duplicate shield', icon: Sparkles },
      { id: 'automations', label: 'Automation & Broadcast', sub: 'WhatsApp rules, campaigns & outbox', icon: Bot },
      { id: 'billing', label: 'Plans & GST Billing', sub: 'UPI QR invoices, payments aur kharch', icon: ReceiptIndianRupee },
      { id: 'reports', label: 'Reports & Analytics', sub: '6-month P&L, churn & trainer payout', icon: BarChart3 },
      { id: 'fitness', label: 'Workouts & Diet', sub: 'Plans, progress, BMI & timer', icon: Dumbbell },
      { id: 'operations', label: 'Trainers & Store', sub: 'Staff, classes, machines & POS', icon: Briefcase }
    ]
  },
  {
    label: 'System',
    items: [{ id: 'settings', label: 'Settings', sub: 'Gym profile, UPI, GST aur theme', icon: Settings }]
  }
];

const FLAT_NAV = NAV_GROUPS.flatMap((g) => g.items);

const COLLECTION_NAMES = [
  'plans',
  'members',
  'attendance',
  'payments',
  'expenses',
  'leads',
  'trainers',
  'classes',
  'equipment',
  'products',
  'workouts',
  'diets',
  'progress',
  'automations',
  'automationLogs'
];

export default function App() {
  const [page, setPage] = useState(() => {
    try {
      const requested = new URLSearchParams(window.location.search).get('tab');
      if (requested && FLAT_NAV.some((n) => n.id === requested)) return requested;
    } catch {
      // Ignore URL parse errors
    }
    return 'dashboard';
  });
  const [isOnline, setIsOnline] = useState(() => (typeof navigator === 'undefined' ? true : navigator.onLine));
  const [installPrompt, setInstallPrompt] = useState(null);
  const [isAppInstalled, setIsAppInstalled] = useState(() => {
    try {
      return window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
    } catch {
      return false;
    }
  });
  const [portalState] = useState(() => {
    try {
      const token = new URLSearchParams(window.location.search).get('portal');
      if (!token) return { snapshot: null, error: '' };
      const decoded = decodePortalPayload(token);
      if (!decoded || Array.isArray(decoded)) {
        return { snapshot: null, error: 'Invalid ya corrupted Member Portal link hai. Admin se naya link maangein.' };
      }
      return { snapshot: decoded, error: '' };
    } catch {
      return { snapshot: null, error: 'Member Portal link read nahi ho saka.' };
    }
  });
  const [agentState] = useState(() => {
    try {
      const token = new URLSearchParams(window.location.search).get('agent');
      if (!token) return { snapshot: null, error: '' };
      const decoded = decodeConciergePayload(token);
      if (!decoded) {
        return { snapshot: null, error: 'Invalid ya corrupted AI Receptionist link hai. Gym se naya link maangein.' };
      }
      return { snapshot: decoded, error: '' };
    } catch {
      return { snapshot: null, error: 'AI Receptionist link read nahi ho saka.' };
    }
  });
  const [portalSnapshot, setPortalSnapshot] = useState(portalState.snapshot);
  const [portalError, setPortalError] = useState(portalState.error);
  const [publicAgentSnapshot, setPublicAgentSnapshot] = useState(agentState.snapshot);
  const [agentError, setAgentError] = useState(agentState.error);
  const [user, setUser] = useState(null);
  const [authReady, setAuthReady] = useState(false);
  const [authFallbackUrl, setAuthFallbackUrl] = useState('');
  const [authHint, setAuthHint] = useState('');
  const [serverDigest, setServerDigest] = useState(null);
  const [toasts, setToasts] = useState([]);
  const [rbacState, setRbacState] = useState(() => loadRbacState());
  const [serverCapabilities, setServerCapabilities] = useState({});
  const [unlockModalOpen, setUnlockModalOpen] = useState(false);
  const [unlockInput, setUnlockInput] = useState('');
  const [cmdOpen, setCmdOpen] = useState(false);
  const [cmdQuery, setCmdQuery] = useState('');
  const [voiceListening, setVoiceListening] = useState(false);
  const [memberInitialSearch, setMemberInitialSearch] = useState('');
  const [gateMode, setGateMode] = useState(() => {
    try {
      const m = new URLSearchParams(window.location.search).get('mode');
      if (m === 'member') return 'member';
      if (m === 'owner') return 'owner';
      return '';
    } catch {
      return '';
    }
  });
  const [memberSession, setMemberSession] = useState(() => {
    try {
      const raw = localStorage.getItem('ironpulse_member_session_v1');
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (parsed?.demo || !parsed?.token || !parsed?.snapshot) {
        localStorage.removeItem('ironpulse_member_session_v1');
        return null;
      }
      return parsed;
    } catch {
      return null;
    }
  });

  // Color scheme state mapped directly to <meta name="color-scheme">
  const [colorScheme, setColorScheme] = useState(() => {
    try {
      const saved = localStorage.getItem('color-scheme');
      if (saved === 'light' || saved === 'dark') return saved;
    } catch {
      // Ignore storage errors
    }
    return 'light dark';
  });

  // Cloud state (populated strictly from Firestore when signed in)
  const [cloudGym, setCloudGym] = useState(null);
  const [cloudCollections, setCloudCollections] = useState(() =>
    Object.fromEntries(COLLECTION_NAMES.map((name) => [name, []]))
  );

  const drawerRef = useRef(null);
  const ownerOtpConfirmRef = useRef(null);
  const memberOtpConfirmRef = useRef(null);
  const memberPhoneAuthInFlightRef = useRef(false);
  const confirmResolveRef = useRef(null);
  const [confirmState, setConfirmState] = useState(null);
  const [memberRequests, setMemberRequests] = useState([]);

  const askConfirm = useCallback(({ title = 'Confirm Karein', message = '', confirmLabel = 'Haan, Continue', cancelLabel = 'Cancel', tone = 'primary' }) => {
    return new Promise((resolve) => {
      if (confirmResolveRef.current) {
        confirmResolveRef.current(false);
      }
      confirmResolveRef.current = resolve;
      setConfirmState({ title, message, confirmLabel, cancelLabel, tone });
    });
  }, []);

  const resolveConfirm = useCallback((accepted) => {
    const fn = confirmResolveRef.current;
    confirmResolveRef.current = null;
    setConfirmState(null);
    fn?.(Boolean(accepted));
  }, []);

  const switchPortalMode = useCallback((nextMode) => {
    const target = nextMode === 'member' ? 'member' : 'owner';
    ownerOtpConfirmRef.current = null;
    memberOtpConfirmRef.current = null;
    setGateMode(target);
    try {
      const url = new URL(window.location.href);
      url.searchParams.set('mode', target);
      if (target === 'member') url.searchParams.delete('tab');
      window.history.replaceState({ ...(window.history.state || {}), ipPortalMode: target }, '', url.toString());
    } catch {
      // Ignore history errors
    }
  }, []);

  useEffect(() => {
    const onPopMode = () => {
      try {
        const m = new URLSearchParams(window.location.search).get('mode');
        setGateMode(m === 'member' ? 'member' : m === 'owner' ? 'owner' : '');
      } catch {
        // Ignore URL errors
      }
    };
    window.addEventListener('popstate', onPopMode);
    return () => window.removeEventListener('popstate', onPopMode);
  }, []);

  const toast = useCallback((text, type = 'ok') => {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev.slice(-3), { id, text, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3600);
  }, []);

  const applyColorScheme = useCallback((mode) => {
    setColorScheme(mode);
    const meta = document.querySelector('meta[name="color-scheme"]');
    if (meta) meta.content = mode;
    try {
      if (mode === 'light dark') localStorage.removeItem('color-scheme');
      else localStorage.setItem('color-scheme', mode);
    } catch {
      // Ignore storage errors
    }
  }, []);

  const toggleQuickTheme = () => {
    const sysDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
    const currentlyDark = colorScheme === 'dark' || (colorScheme === 'light dark' && sysDark);
    const target = currentlyDark ? 'light' : 'dark';
    const matchesSys = (target === 'dark') === sysDark;
    applyColorScheme(matchesSys ? 'light dark' : target);
  };

  // Auth listener + owner-scoped Firestore realtime subscriptions
  useEffect(() => {
    let unsubs = [];

    const clearSubs = () => {
      unsubs.forEach((u) => {
        try {
          u();
        } catch {
          // Ignore unsubscribe errors
        }
      });
      unsubs = [];
    };

    const stopAuth = onAuthStateChanged(auth, (currentUser) => {
      if (currentUser && memberPhoneAuthInFlightRef.current) {
        return;
      }
      clearSubs();
      setUser(currentUser);
      setAuthReady(true);
      setServerDigest(null);

      if (!currentUser) {
        setCloudGym(null);
        setCloudCollections(Object.fromEntries(COLLECTION_NAMES.map((name) => [name, []])));
        return;
      }

      setAuthHint('');
      setAuthFallbackUrl('');

      const gymUnsub = onSnapshot(
        doc(db, 'gyms', currentUser.uid),
        (snap) => {
          setCloudGym(snap.exists() ? { id: snap.id, ...snap.data() } : null);
        },
        (err) => {
          console.error('Gym profile snapshot error:', err);
          handleFirestoreError(err, OperationType.GET, `gyms/${currentUser.uid}`);
        }
      );
      unsubs.push(gymUnsub);

      for (const colName of COLLECTION_NAMES) {
        const q = query(collection(db, colName), where('ownerId', '==', currentUser.uid));
        const unsub = onSnapshot(
          q,
          (snap) => {
            const rows = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
            setCloudCollections((prev) => ({ ...prev, [colName]: rows }));
          },
          (err) => {
            console.error(`Snapshot error on ${colName}:`, err);
            handleFirestoreError(err, OperationType.LIST, colName);
          }
        );
        unsubs.push(unsub);
      }
    });

    return () => {
      stopAuth();
      clearSubs();
    };
  }, []);

  // Update document title on view switch
  useEffect(() => {
    const active = FLAT_NAV.find((n) => n.id === page);
    document.title = `${active?.label || 'Dashboard'} | IronPulse OS`;
  }, [page]);

  // Network status & PWA install prompt hooks
  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    const handleBeforeInstall = (e) => {
      e.preventDefault();
      setInstallPrompt(e);
    };
    const handleInstalled = () => {
      setIsAppInstalled(true);
      setInstallPrompt(null);
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    window.addEventListener('beforeinstallprompt', handleBeforeInstall);
    window.addEventListener('appinstalled', handleInstalled);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
      window.removeEventListener('appinstalled', handleInstalled);
    };
  }, []);

  const handleInstallApp = useCallback(async () => {
    if (!installPrompt) return;
    const promptEvent = installPrompt;
    setInstallPrompt(null);
    try {
      await promptEvent.prompt();
      const choice = await promptEvent.userChoice;
      if (choice?.outcome === 'accepted') {
        toast('IronPulse OS install ho raha hai!', 'ok');
      }
    } catch {
      // Ignore canceled or already-consumed prompt
    }
  }, [installPrompt, toast]);

  useEffect(() => {
    let active = true;
    fetch('/api/health')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (active && data) setServerCapabilities(data);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const activeRole = normalizeRole(rbacState.role);
  const roleMeta = getRoleMeta(activeRole);

  useEffect(() => {
    if (!canAccessPage(activeRole, page)) {
      setPage('dashboard');
    }
  }, [activeRole, page]);

  const handleSetOwnerPin = useCallback(
    async (rawPin) => {
      const clean = String(rawPin || '').trim();
      if (!/^\d{4,8}$/.test(clean)) {
        toast('PIN 4 se 8 digits ka hona chahiye.', 'err');
        return false;
      }
      const salt = generateSalt();
      const digest = await hashPin(clean, salt);
      const next = { ...rbacState, pinSalt: salt, pinHash: digest };
      setRbacState(next);
      saveRbacState(next);
      toast('Owner security PIN save ho gaya!', 'ok');
      return true;
    },
    [rbacState, toast]
  );

  const handleSwitchRole = useCallback(
    async (targetRole, staffName = '', pinAttempt = '') => {
      const nextRole = normalizeRole(targetRole);
      if (nextRole === 'owner' && rbacState.role !== 'owner' && rbacState.pinHash) {
        const ok = await verifyPin(pinAttempt, rbacState.pinSalt, rbacState.pinHash);
        if (!ok) {
          toast('Galat Owner PIN! Unlock nahi hua.', 'err');
          return false;
        }
      }
      if (nextRole !== 'owner' && !rbacState.pinHash) {
        toast('Pehle Owner PIN set karein, phir staff mode lock karein.', 'err');
        return false;
      }
      const next = {
        ...rbacState,
        role: nextRole,
        staffName: nextRole === 'owner' ? '' : String(staffName || rbacState.staffName || '').slice(0, 60)
      };
      setRbacState(next);
      saveRbacState(next);
      if (!canAccessPage(nextRole, page)) setPage('dashboard');
      toast(
        nextRole === 'owner'
          ? 'Owner mode unlock ho gaya!'
          : `${getRoleMeta(nextRole).label} desk mode active!`,
        'ok'
      );
      return true;
    },
    [rbacState, page, toast]
  );

  const activeGym = cloudGym || DEFAULT_GYM;
  const activeData = cloudCollections;
  const hasCloudData =
    Boolean(user) &&
    (Boolean(cloudGym) ||
      cloudCollections.members.length > 0 ||
      cloudCollections.plans.length > 0 ||
      cloudCollections.attendance.length > 0 ||
      cloudCollections.payments.length > 0 ||
      cloudCollections.automations.length > 0 ||
      cloudCollections.automationLogs.length > 0);

  const handleSignIn = useCallback(async () => {
    setAuthHint('');
    if (isEmbeddedPreview()) {
      setAuthFallbackUrl(getStandaloneUrl());
      setAuthHint('Embedded preview mein popup block ho sakta hai — sign-in ke liye naye tab mein kholein.');
    }
    try {
      const signedIn = await signInWithGoogle();
      if (signedIn) {
        switchPortalMode('owner');
        toast(`Swagat hai, ${signedIn.displayName || signedIn.email}!`, 'ok');
      }
      return signedIn;
    } catch (err) {
      const code = err?.code || '';
      if (
        code === 'auth/popup-blocked' ||
        code === 'auth/popup-closed-by-user' ||
        code === 'auth/cancelled-popup-request' ||
        code === 'auth/unauthorized-domain'
      ) {
        setAuthFallbackUrl(getStandaloneUrl());
        setAuthHint('Google Sign-In popup blocked ya cancel hua. Niche diye link se direct browser tab mein open karein.');
      } else {
        toast('Sign-In complete nahi hua. Kripya dubara koshish karein.', 'err');
      }
      return null;
    }
  }, [switchPortalMode, toast]);

  const requireAuth = useCallback(async () => {
    if (auth.currentUser) return auth.currentUser;
    toast('Save karne ke liye pehle Google se Sign In karein.', 'ok');
    return handleSignIn();
  }, [handleSignIn, toast]);

  // Generic Firestore CRUD helpers
  const saveDoc = useCallback(
    async (colName, payload, docId, successMsg) => {
      const u = await requireAuth();
      if (!u) return false;
      try {
        if (docId && !docId.startsWith('preview-')) {
          await updateDoc(doc(db, colName, docId), { ...payload, ownerId: u.uid });
        } else {
          await addDoc(collection(db, colName), { ...payload, ownerId: u.uid });
        }
        if (successMsg) toast(successMsg, 'ok');
        return true;
      } catch (err) {
        toast('Record save nahi ho saka. Dubara try karein.', 'err');
        handleFirestoreError(err, OperationType.WRITE, colName);
        return false;
      }
    },
    [requireAuth, toast]
  );

  const removeDoc = useCallback(
    async (colName, item, label) => {
      if (!rbacCanDelete(activeRole)) {
        toast('Is role mein delete permission band hai (Owner PIN se unlock karein).', 'err');
        return false;
      }
      const u = await requireAuth();
      if (!u) return false;
      const ok = await askConfirm({
        title: 'Delete Record',
        message: `Kya aap "${label}" delete karna chahte hain? Yeh action undo nahi hoga.`,
        confirmLabel: 'Haan, Delete Karein',
        tone: 'danger'
      });
      if (!ok) return false;
      try {
        await deleteDoc(doc(db, colName, item.id));
        toast(`${label} delete ho gaya.`, 'ok');
        return true;
      } catch (err) {
        toast('Delete nahi ho saka.', 'err');
        handleFirestoreError(err, OperationType.DELETE, `${colName}/${item.id}`);
        return false;
      }
    },
    [activeRole, askConfirm, requireAuth, toast]
  );

  const handleSendWhatsAppViaApi = useCallback(
    async (log) => {
      const token = await getAuthHeaderToken();
      if (!token) {
        toast('WhatsApp API send ke liye pehle Google se Sign In karein.', 'err');
        return false;
      }
      try {
        const resp = await fetch('/api/whatsapp/send', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`
          },
          body: JSON.stringify({
            phone: log.phone,
            message: log.message,
            logId: log.id
          })
        });
        const data = await resp.json().catch(() => ({}));
        if (resp.ok && data.sent) {
          toast(`WhatsApp API message ${log.targetName} ko bhej diya!`, 'ok');
          return true;
        }
        toast(data.error || 'API send fail — 1-click Send link use karein.', 'err');
        return false;
      } catch {
        toast('WhatsApp API server se connect nahi hua.', 'err');
        return false;
      }
    },
    [toast]
  );

  // Domain handlers
  const handleRecordCheckIn = async (member, method = 'qr') => {
    const u = await requireAuth();
    if (!u) return null;
    const today = todayISO();
    const status = deriveMemberStatus(member, today);
    let gateResult = 'allowed';
    let note = 'Check-in verified — gate open';
    if (status === 'frozen') {
      gateResult = 'blocked_frozen';
      note = 'Plan paused/frozen hai — front desk par resume karein.';
    } else if (status === 'overdue') {
      gateResult = 'blocked_expired';
      note = 'Membership expired hai. Renewal/Due clear karein.';
    }

    if (gateResult === 'allowed') {
      const existingOpen = activeData.attendance.find(
        (a) => a.memberId === member.id && a.dateKey === today && a.gateResult === 'allowed' && !a.checkOutAt
      );
      if (existingOpen) {
        const dupNote = 'Member pehle se gym mein checked-in hai. Pehle Check-Out karein.';
        toast(`${member.name} pehle se checked-in hain.`, 'err');
        return { ...existingOpen, duplicate: true, note: dupNote };
      }
    }

    const nowIso = new Date().toISOString();
    const isNfc = method === 'nfc';
    const isVoice = method === 'voice';
    const dbMethod = method === 'qr' || method === 'kiosk' || method === 'manual' ? method : 'kiosk';
    const finalNote = isNfc
      ? `NFC tap • ${note}`.slice(0, 200)
      : isVoice
        ? `Voice • ${note}`.slice(0, 200)
        : note;
    const attPayload = {
      ownerId: u.uid,
      memberId: member.id,
      memberCode: member.code || 'IP',
      memberName: member.name,
      checkInAt: nowIso,
      checkOutAt: '',
      dateKey: today,
      hour: new Date().getHours(),
      method: dbMethod,
      gateResult,
      note: finalNote
    };
    try {
      const batch = writeBatch(db);
      batch.set(doc(collection(db, 'attendance')), attPayload);
      if (gateResult === 'allowed') {
        const lastDate = toISTDateKey(member.lastCheckIn);
        const nextStreak = lastDate === today ? Number(member.streak || 0) : Number(member.streak || 0) + 1;
        batch.update(doc(db, 'members', member.id), {
          lastCheckIn: nowIso,
          streak: nextStreak,
          totalVisits: Number(member.totalVisits || 0) + 1,
          updatedAt: nowIso
        });
      }
      await batch.commit();
      toast(gateResult === 'allowed' ? `${member.name} check-in success!` : `${member.name} gate blocked!`, gateResult === 'allowed' ? 'ok' : 'err');
      return attPayload;
    } catch (err) {
      toast('Attendance record save nahi ho saka.', 'err');
      handleFirestoreError(err, OperationType.WRITE, 'attendance');
      return null;
    }
  };

  const handleRecordCheckOut = async (att) => {
    await saveDoc('attendance', { checkOutAt: new Date().toISOString() }, att.id, `${att.memberName} checked out.`);
  };

  const handleSavePayment = async (payPayload, member, plan, extendMembership, opts = {}) => {
    const u = await requireAuth();
    if (!u) return null;
    try {
      const batch = writeBatch(db);
      const payDocRef = doc(collection(db, 'payments'));
      batch.set(payDocRef, { ...payPayload, ownerId: u.uid });
      if (extendMembership && member && plan) {
        const baseDate = member.expiryDate && member.expiryDate > todayISO() ? member.expiryDate : todayISO();
        const nextExp = addDaysISO(baseDate, plan.durationDays || 30);
        const total = Math.max(0, Number(payPayload.totalAmount || 0));
        const collected =
          opts.paidNow !== undefined
            ? Math.max(0, Math.min(total, Number(opts.paidNow)))
            : payPayload.status === 'pending'
              ? 0
              : total;
        const dueDelta = payPayload.status === 'paid' ? 0 : Math.max(0, total - collected);
        batch.update(doc(db, 'members', member.id), {
          planId: plan.id,
          planName: plan.name,
          expiryDate: nextExp,
          feeAmount: Number(plan.price || 0),
          dueAmount: Math.min(10000000, dueDelta),
          paidAmount: Math.min(10000000, Number(member.paidAmount || 0) + collected),
          status: 'active',
          updatedAt: new Date().toISOString()
        });
      }
      await batch.commit();
      toast(`Invoice ${payPayload.invoiceNo} (${payPayload.status}) save ho gaya!`, 'ok');
      return { ...payPayload, id: payDocRef.id, ownerId: u.uid };
    } catch (err) {
      toast('Payment save nahi ho saka.', 'err');
      handleFirestoreError(err, OperationType.WRITE, 'payments');
      return null;
    }
  };

  const handleUpdatePaymentStatus = async (payment, nextStatus) => {
    if (nextStatus === 'refunded' && !rbacCanDelete(activeRole)) {
      toast('Refund sirf Owner PIN unlock ke baad allowed hai.', 'err');
      return false;
    }
    const label = nextStatus === 'refunded' ? `Invoice ${payment.invoiceNo} REFUND` : `Invoice ${payment.invoiceNo} PAID`;
    const ok = await askConfirm({
      title: 'Payment Status Update',
      message: `Kya aap ${label} mark karna chahte hain?`,
      confirmLabel: nextStatus === 'refunded' ? 'Haan, Refund Mark Karein' : 'Haan, Paid Mark Karein',
      tone: nextStatus === 'refunded' ? 'danger' : 'primary'
    });
    if (!ok) return false;
    const u = await requireAuth();
    if (!u) return false;
    try {
      const updateFields = { status: nextStatus };
      if (nextStatus === 'paid' && !payment.paidDate) {
        updateFields.paidDate = todayISO();
      }
      const batch = writeBatch(db);
      batch.update(doc(db, 'payments', payment.id), updateFields);
      if (nextStatus === 'paid' && payment.memberId) {
        const mem = activeData.members.find((m) => m.id === payment.memberId);
        if (mem) {
          batch.update(doc(db, 'members', mem.id), {
            dueAmount: 0,
            updatedAt: new Date().toISOString()
          });
        }
      }
      await batch.commit();
      toast(`${label} update ho gaya!`, 'ok');
      return true;
    } catch (err) {
      toast('Invoice status update nahi ho saka.', 'err');
      handleFirestoreError(err, OperationType.WRITE, 'payments');
      return false;
    }
  };

  const handleBulkImportMembers = async (rows = []) => {
    const u = await requireAuth();
    if (!u || !rows.length) return false;
    const existingPhones = new Set(activeData.members.map((m) => phoneKey10(m?.phone)).filter(Boolean));
    let nextNum = Number(String(nextMemberCode(activeData.members)).replace(/\D/g, '')) || 1001;
    const nowIso = new Date().toISOString();
    const toWrite = [];
    for (const r of rows) {
      const pKey = phoneKey10(r.phone);
      if (!pKey || existingPhones.has(pKey)) continue;
      existingPhones.add(pKey);
      toWrite.push({
        ...r,
        ownerId: u.uid,
        code: `IP-${nextNum++}`,
        createdAt: nowIso,
        updatedAt: nowIso
      });
    }
    if (!toWrite.length) {
      toast('Koi naya unique member import karne ke liye nahi mila.', 'err');
      return false;
    }
    try {
      for (let i = 0; i < toWrite.length; i += 400) {
        const batch = writeBatch(db);
        for (const item of toWrite.slice(i, i + 400)) {
          batch.set(doc(collection(db, 'members')), item);
        }
        await batch.commit();
      }
      toast(`${toWrite.length} members successfully import ho gaye!`, 'ok');
      return true;
    } catch (err) {
      toast('CSV import fail ho gaya.', 'err');
      handleFirestoreError(err, OperationType.WRITE, 'members');
      return false;
    }
  };

  const handleSmartToggleFreezeMember = async (m) => {
    const today = todayISO();
    const meta = loadFreezeMeta();
    if (m.status !== 'frozen') {
      const ok = await saveDoc(
        'members',
        { status: 'frozen', updatedAt: new Date().toISOString() },
        m.id,
        `${m.name} freeze ho gaye.`
      );
      if (ok) {
        meta[m.id] = { frozenOn: today };
        saveFreezeMeta(meta);
      }
      return ok;
    }
    const info = meta[m.id];
    let nextExpiry = m.expiryDate || today;
    let pausedDays = 0;
    if (info?.frozenOn && /^\d{4}-\d{2}-\d{2}$/.test(info.frozenOn)) {
      const diffMs = new Date(`${today}T00:00:00.000Z`).getTime() - new Date(`${info.frozenOn}T00:00:00.000Z`).getTime();
      pausedDays = Math.max(0, Math.round(diffMs / 86400000));
      if (pausedDays > 0) {
        const extendOk = await askConfirm({
          title: 'Expiry Date Extend Karein?',
          message: `${m.name} ${pausedDays} din frozen rahe. Kya expiry date +${pausedDays} din extend karein?`,
          confirmLabel: `Haan, +${pausedDays}d Extend`,
          cancelLabel: 'Nahi, Same Rakhein'
        });
        if (extendOk) {
          nextExpiry = addDaysISO(m.expiryDate && m.expiryDate > today ? m.expiryDate : today, pausedDays);
        }
      }
    }
    const ok = await saveDoc(
      'members',
      {
        status: deriveMemberStatus({ expiryDate: nextExpiry }, today),
        expiryDate: nextExpiry,
        updatedAt: new Date().toISOString()
      },
      m.id,
      pausedDays > 0 && nextExpiry !== m.expiryDate
        ? `${m.name} resume (+${pausedDays}d extended)!`
        : `${m.name} resume ho gaye!`
    );
    if (ok) {
      delete meta[m.id];
      saveFreezeMeta(meta);
    }
    return ok;
  };

  const handleExportBackup = () => {
    const json = buildGymBackupJson({ gym: activeGym, data: activeData });
    const blob = new Blob([json], { type: 'application/json;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ironpulse-backup-${todayISO()}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast('Full gym JSON backup download ho gaya!', 'ok');
  };

  const handleVerifyBackupFile = (rawText) => {
    const res = parseGymBackupJson(rawText);
    if (!res.ok) {
      toast(res.error, 'err');
      return;
    }
    const totalDocs = Object.values(res.counts).reduce((a, b) => a + b, 0);
    toast(`Valid Backup (${res.backup.gymName}): ${totalDocs} total records verified!`, 'ok');
  };

  const handleRestoreBackup = async (rawText) => {
    const u = await requireAuth();
    if (!u) return;
    const res = parseGymBackupJson(rawText);
    if (!res.ok) {
      toast(res.error, 'err');
      return;
    }
    const masterCols = [
      'members',
      'leads',
      'plans',
      'trainers',
      'classes',
      'equipment',
      'products',
      'workouts',
      'diets',
      'progress',
      'automations'
    ];
    const colSummary = masterCols
      .filter((k) => Array.isArray(res.backup.collections[k]) && res.backup.collections[k].length > 0)
      .map((k) => `${k}: ${res.backup.collections[k].length}`)
      .join(', ');
    const confirmed = await askConfirm({
      title: 'Restore Gym Backup',
      message: `Backup "${res.backup.gymName}" se missing records restore karein?\n\nExisting IDs aur audit collections (payments/attendance/logs) safe rahenge — unhe overwrite nahi kiya jayega.\n${colSummary || 'Sirf gym profile update hogi.'}`,
      confirmLabel: 'Haan, Restore Karein'
    });
    if (!confirmed) return;

    const ops = [];
    let restoredCount = 0;
    let skippedCount = 0;

    // 1. Safe Gym profile merge using only rules-allowed keys
    if (res.backup.gym && typeof res.backup.gym === 'object') {
      const allowedGymKeys = [
        'name', 'tagline', 'phone', 'whatsapp', 'address', 'city', 'gstin',
        'upiId', 'upiPayeeName', 'gstEnabled', 'gstRate', 'openTime',
        'closeTime', 'graceDays', 'autoFreezeDays', 'currency'
      ];
      const safeGym = { ownerId: u.uid, id: u.uid, updatedAt: new Date().toISOString() };
      for (const k of allowedGymKeys) {
        if (res.backup.gym[k] !== undefined) safeGym[k] = res.backup.gym[k];
      }
      if (safeGym.name) {
        ops.push((b) => b.set(doc(db, 'gyms', u.uid), safeGym, { merge: true }));
      }
    }

    // 2. Non-destructive restore for master collections (skip existing IDs & duplicate member phones)
    const existingPhones = new Set(activeData.members.map((m) => phoneKey10(m?.phone)).filter(Boolean));
    for (const colName of masterCols) {
      const items = res.backup.collections[colName];
      if (!Array.isArray(items) || !items.length) continue;
      const existingIds = new Set((activeData[colName] || []).map((d) => d.id).filter(Boolean));
      for (const raw of items) {
        if (!raw || typeof raw !== 'object') {
          skippedCount += 1;
          continue;
        }
        const origId = typeof raw.id === 'string' && raw.id.trim() ? raw.id.trim() : '';
        if (origId && existingIds.has(origId)) {
          skippedCount += 1;
          continue;
        }
        if (colName === 'members') {
          const pKey = phoneKey10(raw.phone);
          if (pKey && existingPhones.has(pKey)) {
            skippedCount += 1;
            continue;
          }
          if (pKey) existingPhones.add(pKey);
        }
        const payload = { ...raw };
        delete payload.id;
        payload.ownerId = u.uid;
        const targetRef = origId ? doc(db, colName, origId) : doc(collection(db, colName));
        ops.push((b) => b.set(targetRef, payload));
        restoredCount += 1;
      }
    }

    if (!ops.length) {
      toast(`Sabhi records pehle se maujood hain (${skippedCount} skipped).`, 'ok');
      return;
    }
    try {
      for (let i = 0; i < ops.length; i += 450) {
        const batch = writeBatch(db);
        for (const apply of ops.slice(i, i + 450)) apply(batch);
        await batch.commit();
      }
      toast(`Restore complete: ${restoredCount} records restore hue${skippedCount ? `, ${skippedCount} existing skip hue` : ''}.`, 'ok');
    } catch (err) {
      toast('Backup restore mein error aaya — file data check karein.', 'err');
      handleFirestoreError(err, OperationType.WRITE, 'restore-backup');
    }
  };

  const handleStartVoiceCommand = () => {
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRec) {
      toast('Voice commands is browser mein supported nahi hain (Chrome / Android use karein).', 'err');
      return;
    }
    try {
      const rec = new SpeechRec();
      rec.lang = 'en-IN';
      rec.interimResults = false;
      rec.maxAlternatives = 1;
      setVoiceListening(true);
      rec.onresult = async (ev) => {
        const transcript = ev.results?.[0]?.[0]?.transcript || '';
        const cmd = parseVoiceCommand(transcript);
        if (cmd.type === 'navigate' && canAccessPage(activeRole, cmd.page)) {
          navigate(cmd.page);
          toast(`Voice: "${transcript}" → ${cmd.page}`, 'ok');
        } else if (cmd.type === 'search_member' && canAccessPage(activeRole, 'members')) {
          setMemberInitialSearch(cmd.query);
          navigate('members');
          toast(`Voice search: "${cmd.query}"`, 'ok');
        } else if (cmd.type === 'checkin') {
          const q = cmd.query.toLowerCase();
          const hit = activeData.members.find(
            (m) => String(m.code || '').toLowerCase() === q || String(m.name || '').toLowerCase().includes(q)
          );
          if (hit) {
            await handleRecordCheckIn(hit, 'voice');
            navigate('attendance');
          } else {
            toast(`Voice check-in: "${cmd.query}" member nahi mila.`, 'err');
          }
        } else {
          toast(`Samajh nahi aaya: "${transcript}". Boliye: "Open billing", "Search Rahul", ya "Rahul check in".`, 'err');
        }
      };
      rec.onerror = () => setVoiceListening(false);
      rec.onend = () => setVoiceListening(false);
      rec.start();
    } catch {
      setVoiceListening(false);
    }
  };

  useEffect(() => {
    const onKey = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCmdQuery('');
        setCmdOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const handleSellProduct = async (p, { method = 'upi', memberId = '' } = {}) => {
    const u = await requireAuth();
    if (!u) return false;
    if (Number(p.stock) <= 0) {
      toast(`${p.name} out of stock hai! Pehle inventory refill karein.`, 'err');
      return false;
    }
    const safeMethod = ['upi', 'cash', 'card', 'bank'].includes(method) ? method : 'upi';
    const buyer = memberId ? activeData.members.find((m) => m.id === memberId) : null;
    const baseAmount = Math.max(0, Number(p.price || 0));
    const gstRate = activeGym?.gstEnabled ? Number(activeGym?.gstRate ?? 18) : 0;
    const gstAmount = gstRate === 0 ? 0 : Math.round((baseAmount * gstRate) / 100);
    const totalAmount = baseAmount + gstAmount;
    const invoiceNo = nextInvoiceNo(activeData.payments);
    const nowIso = new Date().toISOString();

    try {
      const batch = writeBatch(db);
      batch.update(doc(db, 'products', p.id), {
        stock: Math.max(0, Number(p.stock) - 1),
        soldCount: Number(p.soldCount || 0) + 1
      });
      batch.set(doc(collection(db, 'payments')), {
        ownerId: u.uid,
        invoiceNo,
        memberId: buyer?.id || '',
        memberName: buyer?.name || 'Walk-in Customer',
        memberPhone: buyer?.phone || activeGym?.phone || '',
        planId: p.id,
        planName: `POS: ${String(p.name || 'Product')}`.slice(0, 100),
        baseAmount,
        discount: 0,
        gstRate,
        gstAmount,
        totalAmount,
        method: safeMethod,
        status: 'paid',
        paidDate: todayISO(),
        reference: `POS-${invoiceNo}`,
        notes: 'Supplement POS sale',
        createdAt: nowIso
      });
      await batch.commit();
      toast(`${p.name} bik gaya! Invoice ${invoiceNo} (${safeMethod.toUpperCase()}) save ho gaya.`, 'ok');
      return true;
    } catch (err) {
      toast('POS sale save nahi ho saki.', 'err');
      handleFirestoreError(err, OperationType.WRITE, 'products');
      return false;
    }
  };

  const handleRunAutomations = async () => {
    const u = await requireAuth();
    if (!u) return;
    const { generatedLogs, membersToFreeze } = evaluateAutomations({
      gym: activeGym,
      members: activeData.members,
      leads: activeData.leads,
      products: activeData.products,
      equipment: activeData.equipment,
      trainers: activeData.trainers,
      plans: activeData.plans,
      payments: activeData.payments,
      rules: activeData.automations,
      existingLogs: activeData.automationLogs
    });

    if (!generatedLogs.length && !membersToFreeze.length) {
      toast('Scan complete: Aaj koi naya pending automation trigger nahi mila.', 'ok');
      return;
    }

    try {
      const ops = [];
      for (const log of generatedLogs) {
        ops.push((b) => b.set(doc(collection(db, 'automationLogs')), { ...log, ownerId: u.uid }));
      }
      for (const memberId of new Set(membersToFreeze)) {
        ops.push((b) => b.update(doc(db, 'members', memberId), { status: 'frozen', updatedAt: new Date().toISOString() }));
      }
      const touchedRules = new Set(generatedLogs.map((l) => l.ruleId));
      const nowIso = new Date().toISOString();
      for (const r of activeData.automations) {
        if (touchedRules.has(r.id)) {
          ops.push((b) =>
            b.update(doc(db, 'automations', r.id), {
              runCount: Number(r.runCount || 0) + 1,
              lastRunAt: nowIso
            })
          );
        }
      }
      for (let i = 0; i < ops.length; i += 450) {
        const batch = writeBatch(db);
        for (const apply of ops.slice(i, i + 450)) apply(batch);
        await batch.commit();
      }
      toast(`Automation run: ${generatedLogs.length} messages queue, ${membersToFreeze.length} auto-freeze.`, 'ok');
      navigate('automations');
    } catch (err) {
      toast('Automation run fail ho gaya.', 'err');
      handleFirestoreError(err, OperationType.WRITE, 'automationLogs');
    }
  };

  const handleAddStarterRules = async (rules = []) => {
    const u = await requireAuth();
    if (!u || !Array.isArray(rules) || !rules.length) return;
    const existingTypes = new Set(activeData.automations.map((r) => `${r.triggerType}:${Number(r.daysThreshold ?? 0)}`));
    const toAdd = rules.filter((r) => !existingTypes.has(`${r.triggerType}:${Number(r.daysThreshold ?? 0)}`));
    if (!toAdd.length) {
      toast('Recommended rules pehle se added hain.', 'ok');
      return;
    }
    const nowIso = new Date().toISOString();
    try {
      const batch = writeBatch(db);
      for (const r of toAdd) {
        batch.set(doc(collection(db, 'automations')), {
          ownerId: u.uid,
          name: r.name,
          triggerType: r.triggerType,
          daysThreshold: Number(r.daysThreshold ?? 0),
          channel: r.channel || 'whatsapp',
          enabled: r.enabled !== false,
          template: r.template,
          runCount: 0,
          lastRunAt: '',
          createdAt: nowIso
        });
      }
      await batch.commit();
      toast(`${toAdd.length} recommended automation rules add ho gaye!`, 'ok');
    } catch (err) {
      toast('Starter rules add nahi ho sake.', 'err');
      handleFirestoreError(err, OperationType.WRITE, 'automations');
    }
  };

  const handleBulkUpdateLogs = async (logs = [], status = 'sent') => {
    const u = await requireAuth();
    if (!u) return;
    const targets = logs.filter((l) => l && l.id && l.status === 'queued');
    if (!targets.length) {
      toast('Koi queued message nahi hai.', 'ok');
      return;
    }
    const safeStatus = status === 'dismissed' ? 'dismissed' : 'sent';
    const confirmed = await askConfirm({
      title: 'Bulk Outbox Update',
      message:
        safeStatus === 'sent'
          ? `${targets.length} queued messages ko "Sent" mark karein?`
          : `${targets.length} queued messages ko "Skipped/Dismissed" mark karein?`,
      confirmLabel: safeStatus === 'sent' ? 'Haan, Mark All Sent' : 'Haan, Skip All',
      tone: safeStatus === 'dismissed' ? 'danger' : 'primary'
    });
    if (!confirmed) return;
    const nowIso = new Date().toISOString();
    try {
      for (let i = 0; i < targets.length; i += 450) {
        const batch = writeBatch(db);
        for (const log of targets.slice(i, i + 450)) {
          batch.update(doc(db, 'automationLogs', log.id), {
            status: safeStatus,
            sentAt: safeStatus === 'sent' ? nowIso : ''
          });
        }
        await batch.commit();
      }
      toast(`${targets.length} messages "${safeStatus}" mark ho gaye.`, 'ok');
    } catch (err) {
      toast('Bulk status update fail ho gaya.', 'err');
      handleFirestoreError(err, OperationType.WRITE, 'automationLogs');
    }
  };

  const handleFetchServerDigest = async () => {
    try {
      const token = await getAuthHeaderToken();
      if (!token) {
        toast('Pehle Google se Sign In karein.', 'err');
        return;
      }
      const res = await fetch('/api/automation/digest', {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (!res.ok) throw new Error('Digest API error');
      const data = await res.json();
      setServerDigest(data);
      toast('Cloud automation digest refresh ho gaya!', 'ok');
    } catch {
      toast('Digest refresh abhi available nahi hai.', 'err');
    }
  };

  const handleConvertLead = async (lead) => {
    const u = await requireAuth();
    if (!u) return;
    if (lead.stage === 'converted') {
      toast('Yeh lead pehle hi member ban chuki hai.', 'ok');
      return;
    }
    const pKey = phoneKey10(lead.phone);
    if (pKey) {
      const dupMem = activeData.members.find((m) => phoneKey10(m?.phone) === pKey);
      if (dupMem) {
        toast(`Duplicate member roka gaya: ${lead.phone} pehle se "${dupMem.name}" (${dupMem.code}) mein saved hai. Lead ko "Converted" mark karein.`, 'err');
        return;
      }
    }
    const plan = activeData.plans[0];
    const today = todayISO();
    const nowIso = new Date().toISOString();
    try {
      const batch = writeBatch(db);
      batch.set(doc(collection(db, 'members')), {
        ownerId: u.uid,
        code: nextMemberCode(activeData.members),
        name: lead.name,
        phone: lead.phone,
        email: '',
        gender: 'male',
        dob: '',
        goal: lead.interest || 'Fitness',
        planId: plan?.id || '',
        planName: plan?.name || 'Monthly Strength',
        trainerId: '',
        trainerName: '',
        locker: '',
        startDate: today,
        expiryDate: addDaysISO(today, plan?.durationDays || 30),
        feeAmount: Number(plan?.price || 2200),
        paidAmount: Number(plan?.price || 2200),
        dueAmount: 0,
        status: 'active',
        emergencyContact: '',
        medicalNotes: `Converted from ${lead.source}`,
        lastCheckIn: '',
        streak: 0,
        totalVisits: 0,
        createdAt: nowIso,
        updatedAt: nowIso
      });
      batch.update(doc(db, 'leads', lead.id), { stage: 'converted' });
      await batch.commit();
      toast(`${lead.name} ab active Member ban gaye!`, 'ok');
    } catch (err) {
      toast('Lead convert nahi ho saka.', 'err');
      handleFirestoreError(err, OperationType.WRITE, 'members');
    }
  };

  const handleSmartSaveMember = useCallback(
    async (payload, existingId = null) => {
      const key = phoneKey10(payload?.phone);
      if (key) {
        const dupMem = activeData.members.find(
          (m) => m.id !== existingId && phoneKey10(m?.phone) === key
        );
        if (dupMem) {
          toast(`Duplicate member roka gaya: Phone ${key} pehle se "${dupMem.name}" (${dupMem.code}) mein saved hai.`, 'err');
          return false;
        }
      }
      return saveDoc('members', payload, existingId, existingId ? 'Member update ho gaya!' : 'Naya member add ho gaya!');
    },
    [activeData.members, saveDoc, toast]
  );

  const handleSmartUpsertLead = useCallback(
    async (leadPayload, existingId = null) => {
      const u = await requireAuth();
      if (!u) return false;
      const dup = findDuplicateMatch({
        phone: leadPayload.phone,
        name: leadPayload.name,
        excludeLeadId: existingId || '',
        members: activeData.members,
        leads: activeData.leads
      });
      if (dup.isDuplicate && dup.kind === 'member') {
        toast(`Duplicate roka gaya: ${dup.reason}`, 'err');
        return false;
      }
      if (dup.isDuplicate && dup.kind === 'lead' && !existingId) {
        const existing = dup.record;
        const nextStage = existing.stage === 'converted' ? 'converted' : leadPayload.stage || existing.stage || 'trial_booked';
        const merged = {
          ...leadPayload,
          stage: nextStage,
          notes: leadPayload.notes || existing.notes || ''
        };
        if (existing.createdAt) merged.createdAt = existing.createdAt;
        return saveDoc('leads', merged, existing.id, `Duplicate lead nahi banaya — "${existing.name}" update ho gayi!`);
      }
      const cleanPayload = { ...leadPayload };
      if (!existingId && !cleanPayload.createdAt) cleanPayload.createdAt = new Date().toISOString();
      return saveDoc('leads', cleanPayload, existingId, existingId ? 'Lead update ho gaya!' : 'Nayi lead save ho gayi!');
    },
    [requireAuth, activeData.members, activeData.leads, saveDoc, toast]
  );

  const handleQueueAiOutreach = async (logs = [], membersToFreeze = []) => {
    const u = await requireAuth();
    if (!u || (!logs.length && !membersToFreeze.length)) return false;
    const today = todayISO();
    const seen = new Set(
      activeData.automationLogs
        .filter((l) => toISTDateKey(l.triggeredAt) === today)
        .map((l) => `${l.ruleId || ''}:${phoneKey10(l.phone) || l.targetId || ''}`)
    );

    const ops = [];
    let skipped = 0;
    for (const log of logs) {
      const k = `${log.ruleId || ''}:${phoneKey10(log.phone) || log.targetId || ''}`;
      if (seen.has(k)) {
        skipped += 1;
        continue;
      }
      seen.add(k);
      ops.push((b) =>
        b.set(doc(collection(db, 'automationLogs')), {
          ...log,
          status: 'queued',
          sentAt: '',
          ownerId: u.uid
        })
      );
    }
    const nowIso = new Date().toISOString();
    for (const memberId of new Set(membersToFreeze)) {
      ops.push((b) => b.update(doc(db, 'members', memberId), { status: 'frozen', updatedAt: nowIso }));
    }
    if (!ops.length) {
      toast('Koi naya unique message nahi — duplicates block kar diye gaye!', 'ok');
      return true;
    }
    try {
      for (let i = 0; i < ops.length; i += 450) {
        const batch = writeBatch(db);
        for (const apply of ops.slice(i, i + 450)) apply(batch);
        await batch.commit();
      }
      toast(
        `${ops.length - new Set(membersToFreeze).size} unique AI messages queue ho gaye${skipped ? ` (${skipped} duplicates blocked)` : ''}!`,
        'ok'
      );
      return true;
    } catch (err) {
      toast('AI outreach queue save nahi ho saka.', 'err');
      handleFirestoreError(err, OperationType.WRITE, 'automationLogs');
      return false;
    }
  };

  const handleQueueCampaign = async (logs = []) => handleQueueAiOutreach(logs, []);

  useEffect(() => {
    try {
      window.history.replaceState({ ...(window.history.state || {}), ipPage: page }, '');
    } catch {
      // Ignore history errors
    }
    const onPop = (e) => {
      const target = e.state?.ipPage;
      if (target && FLAT_NAV.some((n) => n.id === target) && canAccessPage(activeRole, target)) {
        setPage(target);
      } else {
        setPage('dashboard');
      }
      if (drawerRef.current?.open) drawerRef.current.close();
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, [activeRole]); // eslint-disable-line react-hooks/exhaustive-deps

  const navigate = (nextPage) => {
    if (nextPage !== page) {
      setPage(nextPage);
      try {
        window.history.pushState({ ...(window.history.state || {}), ipPage: nextPage }, '');
      } catch {
        // Ignore history errors
      }
    }
    if (drawerRef.current?.open) drawerRef.current.close();
  };

  // Refresh persisted live member session from /api/member/me (clears cleanly if expired)
  useEffect(() => {
    const token = memberSession?.token;
    if (!token) return;
    let active = true;
    fetch('/api/member/me', {
      headers: { Authorization: `Bearer ${token}` }
    })
      .then(async (resp) => {
        if (resp.status === 401 && active) {
          try {
            localStorage.removeItem('ironpulse_member_session_v1');
          } catch {
            // Ignore storage errors
          }
          setMemberSession(null);
          return;
        }
        const data = await resp.json().catch(() => null);
        if (resp.ok && data?.snapshot && active) {
          const updated = { token, snapshot: data.snapshot };
          setMemberSession(updated);
          try {
            localStorage.setItem('ironpulse_member_session_v1', JSON.stringify(updated));
          } catch {
            // Ignore storage errors
          }
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [memberSession?.token]);

  const handleMemberLogin = async (memberCode, phone) => {
    try {
      const resp = await fetch('/api/member/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ memberCode, phone })
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok || !data?.snapshot || !data?.token) {
        return { ok: false, error: data?.error || 'Member ID ya registered mobile number match nahi hua.' };
      }
      const nextSession = { token: data.token, snapshot: data.snapshot };
      setMemberSession(nextSession);
      try {
        localStorage.setItem('ironpulse_member_session_v1', JSON.stringify(nextSession));
      } catch {
        // Ignore storage errors
      }
      switchPortalMode('member');
      toast(`Swagat hai, ${data.snapshot.name}!`, 'ok');
      return { ok: true };
    } catch {
      return { ok: false, error: 'Server se connect nahi hua. Internet check karke dobara try karein.' };
    }
  };

  const persistMemberSession = (token, snapshot) => {
    const nextSession = { token, snapshot };
    setMemberSession(nextSession);
    try {
      localStorage.setItem('ironpulse_member_session_v1', JSON.stringify(nextSession));
    } catch {
      // Ignore storage errors
    }
    switchPortalMode('member');
    toast(`Swagat hai, ${snapshot.name}!`, 'ok');
  };

  const handleOwnerSendOtp = async (phone, containerId) => {
    memberPhoneAuthInFlightRef.current = false;
    const res = await sendPhoneOtp(phone, containerId, { scope: 'owner' });
    if (res.ok) {
      ownerOtpConfirmRef.current = res.confirmationResult;
      return { ok: true, e164: res.e164 };
    }
    ownerOtpConfirmRef.current = null;
    return res;
  };

  const handleOwnerVerifyOtp = async (otp) => {
    memberPhoneAuthInFlightRef.current = false;
    const res = await confirmPhoneOtp(ownerOtpConfirmRef.current, otp);
    if (!res.ok) return res;
    ownerOtpConfirmRef.current = null;
    switchPortalMode('owner');
    toast('Mobile OTP login successful!', 'ok');
    return { ok: true };
  };

  const handleMemberSendSmsOtp = async (phone, containerId) => {
    const res = await sendPhoneOtp(phone, containerId, { scope: 'member' });
    if (res.ok) {
      memberOtpConfirmRef.current = res.confirmationResult;
      return { ok: true, e164: res.e164, cooldownSec: 45 };
    }
    memberOtpConfirmRef.current = null;
    return res;
  };

  const handleMemberVerifySmsOtp = async (otp, memberCode = '') => {
    memberPhoneAuthInFlightRef.current = true;
    try {
      const res = await confirmPhoneOtp(memberOtpConfirmRef.current, otp);
      if (!res.ok) return res;
      memberOtpConfirmRef.current = null;
      const resp = await fetch('/api/member/login-firebase', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken: res.idToken, memberCode })
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok || !data?.snapshot || !data?.token) {
        return { ok: false, error: data?.error || 'Is mobile number se member account nahi mila.' };
      }
      persistMemberSession(data.token, data.snapshot);
      return { ok: true };
    } catch {
      return { ok: false, error: 'Server se connect nahi hua. Internet check karke dobara try karein.' };
    } finally {
      // Only clear the isolated in-memory member OTP instance — never sign out an active Owner!
      await signOutMemberOtpAuth();
      memberPhoneAuthInFlightRef.current = false;
    }
  };

  const handleMemberSendWaOtp = async (phone, memberCode = '') => {
    try {
      const resp = await fetch('/api/member/otp/request', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone, memberCode })
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok || !data?.ok) {
        return { ok: false, error: data?.error || 'WhatsApp OTP send nahi ho saka.' };
      }
      return data;
    } catch {
      return { ok: false, error: 'Server se connect nahi hua. Internet check karke dobara try karein.' };
    }
  };

  const handleMemberVerifyWaOtp = async (phone, otp, memberCode = '') => {
    try {
      const resp = await fetch('/api/member/otp/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone, otp, memberCode })
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok || !data?.snapshot || !data?.token) {
        return { ok: false, error: data?.error || 'OTP verify nahi ho saka.' };
      }
      persistMemberSession(data.token, data.snapshot);
      return { ok: true };
    } catch {
      return { ok: false, error: 'Server se connect nahi hua. Internet check karke dobara try karein.' };
    }
  };

  const handleMemberLogout = () => {
    try {
      localStorage.removeItem('ironpulse_member_session_v1');
    } catch {
      // Ignore storage errors
    }
    setMemberSession(null);
    switchPortalMode('member');
    toast('Member logout ho gaya.', 'ok');
  };

  const fetchMemberRequests = useCallback(async () => {
    try {
      const token = await getAuthHeaderToken();
      if (!token) {
        setMemberRequests([]);
        return;
      }
      const resp = await fetch('/api/owner/member-requests', {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (!resp.ok) return;
      const data = await resp.json().catch(() => ({}));
      if (Array.isArray(data?.requests)) {
        setMemberRequests(data.requests);
      }
    } catch {
      // Ignore transient network errors
    }
  }, []);

  useEffect(() => {
    if (!user?.uid) {
      setMemberRequests([]);
      return undefined;
    }
    if (page === 'dashboard') {
      fetchMemberRequests();
    }
    const onFocus = () => fetchMemberRequests();
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, [user?.uid, page, fetchMemberRequests]);

  const handleDecideMemberRequest = async (reqItem, decision) => {
    const ok = await askConfirm({
      title: decision === 'approved' ? 'Freeze Request Approve Karein?' : 'Request Reject Karein?',
      message:
        decision === 'approved'
          ? `${reqItem.memberName} (${reqItem.memberCode}) ko ${reqItem.days} days freeze approve karein? Unka status turant FROZEN ho jayega.`
          : `${reqItem.memberName} ki freeze request reject karein?`,
      confirmLabel: decision === 'approved' ? 'Haan, Approve & Freeze' : 'Haan, Reject',
      tone: decision === 'rejected' ? 'danger' : 'primary'
    });
    if (!ok) return;
    try {
      const token = await getAuthHeaderToken();
      if (!token) return;
      const resp = await fetch(`/api/owner/member-requests/${encodeURIComponent(reqItem.id)}/decide`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({ decision })
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        toast(data?.error || 'Decision save nahi ho saka.', 'err');
        return;
      }
      setMemberRequests((prev) =>
        prev.map((r) => (r.id === reqItem.id ? { ...r, status: decision } : r))
      );
      if (decision === 'approved' && reqItem.memberId) {
        const meta = loadFreezeMeta();
        meta[reqItem.memberId] = { frozenOn: todayISO() };
        saveFreezeMeta(meta);
      }
      toast(
        decision === 'approved'
          ? `${reqItem.memberName} freeze approve ho gaya!`
          : `${reqItem.memberName} ki request reject ho gayi.`,
        'ok'
      );
    } catch {
      toast('Server se connect nahi hua.', 'err');
    }
  };

  const handleVerifyDynamicQr = async (qrValue) => {
    try {
      const token = await getAuthHeaderToken();
      if (!token) return { ok: true }; // Offline fallback already verified bucket window client-side
      const resp = await fetch('/api/attendance/verify-qr', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({ qrValue })
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        return { ok: false, error: data?.error || 'Invalid QR signature.' };
      }
      return { ok: true };
    } catch {
      return { ok: true }; // Offline grace: client bucket check already ran
    }
  };

  const handleMemberBookClass = async (classId, action) => {
    if (!memberSession?.token) return false;
    try {
      const resp = await fetch('/api/member/class-booking', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${memberSession.token}`
        },
        body: JSON.stringify({ classId, action })
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok || !data?.snapshot) {
        toast(data?.error || 'Class booking update nahi ho saki.', 'err');
        return false;
      }
      persistMemberSession(memberSession.token, data.snapshot);
      toast(action === 'cancel' ? 'Class booking cancel ho gayi.' : 'Class slot book ho gaya!', 'ok');
      return true;
    } catch {
      toast('Internet check karke dobara try karein.', 'err');
      return false;
    }
  };

  const handleMemberFreezeRequest = async (days, reason) => {
    if (!memberSession?.token) return false;
    try {
      const resp = await fetch('/api/member/freeze-request', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${memberSession.token}`
        },
        body: JSON.stringify({ days, reason })
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok || !data?.snapshot) {
        toast(data?.error || 'Freeze request send nahi ho saki.', 'err');
        return false;
      }
      const nextSession = { token: memberSession.token, snapshot: data.snapshot };
      setMemberSession(nextSession);
      try {
        localStorage.setItem('ironpulse_member_session_v1', JSON.stringify(nextSession));
      } catch {
        // Ignore storage errors
      }
      toast('Freeze request Gym Owner ko bhej di gayi hai!', 'ok');
      return true;
    } catch {
      toast('Internet check karke dobara try karein.', 'err');
      return false;
    }
  };

  if (publicAgentSnapshot) {
    return (
      <>
        <PublicAgentView
          snapshot={publicAgentSnapshot}
          onExit={() => {
            setPublicAgentSnapshot(null);
            if (window.location.search.includes('agent=')) {
              window.history.replaceState({}, '', window.location.pathname);
            }
          }}
        />
        <div className="toast-region" aria-live="polite" aria-atomic="true">
          {toasts.map((t) => (
            <div key={t.id} className={`toast ${t.type}`}>{t.text}</div>
          ))}
        </div>
      </>
    );
  }

  if (portalSnapshot) {
    return (
      <>
        <MemberPortalView
          snapshot={portalSnapshot}
          colorScheme={colorScheme}
          onToggleTheme={toggleQuickTheme}
          onToast={toast}
          onExit={() => {
            setPortalSnapshot(null);
            if (window.location.search.includes('portal=')) {
              const cleanUrl = window.location.pathname;
              window.history.replaceState({}, '', cleanUrl);
            }
          }}
        />
        <div className="toast-region" aria-live="polite" aria-atomic="true">
          {toasts.map((t) => (
            <div key={t.id} className={`toast ${t.type}`}>{t.text}</div>
          ))}
        </div>
      </>
    );
  }

  const activePortalMode = resolvePortalMode({
    search: typeof window === 'undefined' ? '' : window.location.search,
    gateMode,
    hasOwner: Boolean(user),
    hasMember: Boolean(memberSession?.snapshot)
  });

  if (activePortalMode === 'member') {
    if (memberSession?.snapshot) {
      return (
        <>
          <MemberPortalView
            snapshot={memberSession.snapshot}
            memberMode
            colorScheme={colorScheme}
            canInstallApp={Boolean(installPrompt)}
            isAppInstalled={isAppInstalled}
            onInstallApp={handleInstallApp}
            onToggleTheme={toggleQuickTheme}
            onBookClass={handleMemberBookClass}
            onSubmitFreezeRequest={handleMemberFreezeRequest}
            onToast={toast}
            onExit={handleMemberLogout}
          />
          <div className="toast-region" aria-live="polite" aria-atomic="true">
            {toasts.map((t) => (
              <div key={t.id} className={`toast ${t.type}`}>{t.text}</div>
            ))}
          </div>
        </>
      );
    }

    return (
      <>
        <AuthGateView
          initialMode="member"
          onModeChange={switchPortalMode}
          hasOwnerSession={Boolean(user)}
          hasMemberSession={Boolean(memberSession?.snapshot)}
          colorScheme={colorScheme}
          onToggleTheme={toggleQuickTheme}
          onOwnerSignIn={handleSignIn}
          onOwnerSendOtp={handleOwnerSendOtp}
          onOwnerVerifyOtp={handleOwnerVerifyOtp}
          onMemberLogin={handleMemberLogin}
          onMemberSendSmsOtp={handleMemberSendSmsOtp}
          onMemberVerifySmsOtp={handleMemberVerifySmsOtp}
          onMemberSendWaOtp={handleMemberSendWaOtp}
          onMemberVerifyWaOtp={handleMemberVerifyWaOtp}
          whatsappOtpConfigured={Boolean(serverCapabilities.whatsappOtpConfigured || serverCapabilities.whatsappAutoSend)}
          canInstallApp={Boolean(installPrompt)}
          isAppInstalled={isAppInstalled}
          onInstallApp={handleInstallApp}
          authHint={authHint}
          authFallbackUrl={authFallbackUrl}
        />
        <div className="toast-region" aria-live="polite" aria-atomic="true">
          {toasts.map((t) => (
            <div key={t.id} className={`toast ${t.type}`}>{t.text}</div>
          ))}
        </div>
      </>
    );
  }

  if (!authReady) {
    return (
      <div className="auth-gate mode-owner" style={{ justifyContent: 'center', alignItems: 'center' }}>
        <div className="auth-gate-brand">
          <img src="/images/ironpulse-logo.jpg" alt="IronPulse OS logo" />
          <div>
            <strong>IRONPULSE OS</strong>
            <span>Loading Admin Command Center...</span>
          </div>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <>
        <AuthGateView
          initialMode="owner"
          onModeChange={switchPortalMode}
          hasOwnerSession={Boolean(user)}
          hasMemberSession={Boolean(memberSession?.snapshot)}
          colorScheme={colorScheme}
          onToggleTheme={toggleQuickTheme}
          onOwnerSignIn={handleSignIn}
          onOwnerSendOtp={handleOwnerSendOtp}
          onOwnerVerifyOtp={handleOwnerVerifyOtp}
          onMemberLogin={handleMemberLogin}
          onMemberSendSmsOtp={handleMemberSendSmsOtp}
          onMemberVerifySmsOtp={handleMemberVerifySmsOtp}
          onMemberSendWaOtp={handleMemberSendWaOtp}
          onMemberVerifyWaOtp={handleMemberVerifyWaOtp}
          whatsappOtpConfigured={Boolean(serverCapabilities.whatsappOtpConfigured || serverCapabilities.whatsappAutoSend)}
          canInstallApp={Boolean(installPrompt)}
          isAppInstalled={isAppInstalled}
          onInstallApp={handleInstallApp}
          authHint={authHint}
          authFallbackUrl={authFallbackUrl}
        />
        <div className="toast-region" aria-live="polite" aria-atomic="true">
          {toasts.map((t) => (
            <div key={t.id} className={`toast ${t.type}`}>{t.text}</div>
          ))}
        </div>
      </>
    );
  }

  const queuedCount = activeData.automationLogs.filter((l) => l.status === 'queued').length;
  const dupIssuesCount = auditDuplicates({
    members: activeData.members,
    leads: activeData.leads,
    automationLogs: activeData.automationLogs
  }).totalIssues;
  const activeNav = FLAT_NAV.find((n) => n.id === page) || FLAT_NAV[0];

  const renderSidebarInner = (isDrawer = false) => (
    <>
      <div className="sidebar-brand">
        <img src="/images/ironpulse-logo.jpg" alt="IronPulse OS logo" />
        <div style={{ minInlineSize: 0, flex: 1 }}>
          <div className="brand-name">IRONPULSE</div>
          <div className="brand-sub">Gym Automation OS</div>
        </div>
        {isDrawer ? (
          <button type="button" className="icon-btn" onClick={() => drawerRef.current?.close()} aria-label="Menu band karein" style={{ background: 'transparent', borderColor: 'rgba(255,255,255,0.2)', color: '#fff' }}>
            <X size={18} aria-hidden="true" />
          </button>
        ) : null}
      </div>

      <nav className="nav-scroll" aria-label={isDrawer ? 'Mobile navigation' : 'Primary'}>
        {NAV_GROUPS.map((group) => {
          const allowedItems = group.items.filter((item) => canAccessPage(activeRole, item.id));
          if (!allowedItems.length) return null;
          return (
          <div key={group.label}>
            <p className="nav-group-title">{group.label}</p>
            <ul className="nav-list">
              {allowedItems.map((item) => {
                const Icon = item.icon;
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      className="nav-item-btn"
                      aria-current={page === item.id ? 'page' : undefined}
                      onClick={() => navigate(item.id)}
                    >
                      <Icon size={18} aria-hidden="true" />
                      <span>{item.label}</span>
                      {item.id === 'automations' && queuedCount > 0 ? (
                        <span className="nav-badge">{queuedCount}</span>
                      ) : null}
                      {item.id === 'ai_agent' && dupIssuesCount > 0 ? (
                        <span className="nav-badge">{dupIssuesCount}</span>
                      ) : null}
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
          );
        })}
      </nav>

      <div className="sidebar-footer">
        {user ? (
          <div className="sidebar-user">
            <div className="avatar-circle">
              {user.photoURL ? <img src={user.photoURL} alt={user.displayName || 'Owner'} /> : (user.displayName || 'O')[0]}
            </div>
            <div style={{ minInlineSize: 0 }}>
              <div style={{ color: '#fff', fontWeight: 700, fontSize: '0.82rem', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {rbacState.staffName || user.displayName || 'Gym Owner'}
              </div>
              <div style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {activeRole === 'owner' ? 'Cloud Sync Active' : `${roleMeta.shortLabel} Desk Mode`}
              </div>
            </div>
          </div>
        ) : (
          <button type="button" className="btn btn-primary" style={{ inlineSize: '100%' }} onClick={handleSignIn}>
            <LogIn size={15} aria-hidden="true" /> Sign in with Google
          </button>
        )}
      </div>
    </>
  );

  return (
    <div className="app-shell">
      <a href="#main-heading" className="skip-link visually-hidden">Seedha main content par jayein</a>

      <aside className="sidebar">{renderSidebarInner(false)}</aside>

      <dialog ref={drawerRef} className="nav-drawer" aria-label="Navigation menu" onClick={(e) => { if (e.target === drawerRef.current) drawerRef.current.close(); }}>
        <div className="drawer-sheet">{renderSidebarInner(true)}</div>
      </dialog>

      <div className="main-area">
        <header className="topbar">
          <button
            type="button"
            className="menu-trigger"
            onClick={() => drawerRef.current?.showModal()}
            aria-label="Menu kholein"
          >
            <Menu size={20} aria-hidden="true" />
          </button>
          <div className="topbar-title-wrap">
            <h1 id="main-heading" tabIndex={-1} className="topbar-title">{activeNav.label}</h1>
            <p className="topbar-sub">{activeNav.sub}</p>
          </div>
          <div className="topbar-actions">
            <button
              type="button"
              className="icon-btn"
              onClick={() => {
                setCmdQuery('');
                setCmdOpen(true);
              }}
              aria-label="Quick Command Palette (Ctrl+K)"
              title="Quick Jump (Ctrl+K)"
            >
              <Search size={16} aria-hidden="true" />
            </button>
            <button
              type="button"
              className={`icon-btn ${voiceListening ? 'btn-primary' : ''}`}
              onClick={handleStartVoiceCommand}
              aria-pressed={voiceListening}
              aria-label="Voice Command Mic"
              title='Voice Command (e.g. "Open billing", "Search Rahul", "Rahul check in")'
            >
              <Mic size={16} aria-hidden="true" />
            </button>
            {activeRole !== 'owner' ? (
              <button
                type="button"
                className="role-pill locked"
                onClick={() => {
                  setUnlockInput('');
                  setUnlockModalOpen(true);
                }}
                title="Owner PIN se unlock karein"
              >
                <Lock size={13} aria-hidden="true" />
                <span>{roleMeta.shortLabel}</span>
              </button>
            ) : null}
            {installPrompt && !isAppInstalled ? (
              <button type="button" className="btn btn-sm" onClick={handleInstallApp} title="Install App">
                <Download size={14} aria-hidden="true" />
                <span className="hide-mobile">Install</span>
              </button>
            ) : null}
            <button type="button" className="icon-btn" onClick={toggleQuickTheme} aria-label="Light ya Dark theme badlein" title="Theme Toggle">
              {colorScheme === 'dark' ? <Sun size={17} aria-hidden="true" /> : <Moon size={17} aria-hidden="true" />}
            </button>
            {user ? (
              <button type="button" className="btn btn-sm hide-mobile" onClick={() => navigate('settings')}>
                {user.displayName?.split(' ')[0] || 'Account'}
              </button>
            ) : (
              <button type="button" className="btn btn-primary btn-sm" onClick={handleSignIn}>
                <LogIn size={15} aria-hidden="true" />
                <span>Sign In</span>
              </button>
            )}
          </div>
        </header>

        <main className="page-content">
          {!isOnline ? (
            <div className="auth-banner no-print" role="status" aria-live="polite">
              <span>
                <WifiOff size={15} style={{ display: 'inline', verticalAlign: 'middle', marginInlineEnd: 6 }} aria-hidden="true" />
                <strong>Offline Mode:</strong> Internet band hai. App shell khula rahega, network aate hi data sync ho jayega.
              </span>
            </div>
          ) : null}

          {portalError ? (
            <div className="auth-banner no-print" role="alert">
              <span>{portalError}</span>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => {
                  setPortalError('');
                  if (window.location.search.includes('portal=')) {
                    window.history.replaceState({}, '', window.location.pathname);
                  }
                }}
              >
                Band Karein
              </button>
            </div>
          ) : null}

          {agentError ? (
            <div className="auth-banner no-print" role="alert">
              <span>{agentError}</span>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => {
                  setAgentError('');
                  if (window.location.search.includes('agent=')) {
                    window.history.replaceState({}, '', window.location.pathname);
                  }
                }}
              >
                Band Karein
              </button>
            </div>
          ) : null}

          {authReady && user && !hasCloudData ? (
            <div className="preview-banner no-print">
              <span>
                <strong>Naya Gym Account Ready!</strong> Shuru karne ke liye apni Gym Profile &amp; UPI Settings save karein, phir pehla member add karein.
              </span>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button type="button" className="btn btn-sm" onClick={() => navigate('members')}>
                  <Users size={14} aria-hidden="true" /> Add Member
                </button>
                <button type="button" className="btn btn-primary btn-sm" onClick={() => navigate('settings')}>
                  <Settings size={14} aria-hidden="true" /> Setup Gym Profile
                </button>
              </div>
            </div>
          ) : null}

          {authFallbackUrl ? (
            <div className="auth-banner no-print" role="alert">
              <span>{authHint}</span>
              <a className="btn btn-sm btn-primary" href={authFallbackUrl} target="_blank" rel="noopener noreferrer">
                <ExternalLink size={14} aria-hidden="true" /> Open in Browser to Sign In
              </a>
            </div>
          ) : null}

          {page === 'dashboard' ? (
            <DashboardView
              gym={activeGym}
              members={activeData.members}
              attendance={activeData.attendance}
              payments={activeData.payments}
              expenses={activeData.expenses}
              leads={activeData.leads}
              products={activeData.products}
              equipment={activeData.equipment}
              automations={activeData.automations}
              automationLogs={activeData.automationLogs}
              onNavigate={navigate}
              onRunAutomations={handleRunAutomations}
              onQuickCheckIn={async (code) => {
                const m = activeData.members.find((x) => x.code === code) || activeData.members[0];
                if (m) await handleRecordCheckIn(m, 'qr');
              }}
              onFetchServerDigest={handleFetchServerDigest}
              serverDigest={serverDigest}
              memberRequests={memberRequests}
              onDecideMemberRequest={handleDecideMemberRequest}
              onRefreshMemberRequests={fetchMemberRequests}
              isSignedIn={Boolean(user)}
            />
          ) : null}

          {page === 'members' ? (
            <MembersView
              gym={activeGym}
              members={activeData.members}
              plans={activeData.plans}
              trainers={activeData.trainers}
              leads={activeData.leads}
              attendance={activeData.attendance}
              workouts={activeData.workouts}
              diets={activeData.diets}
              canDelete={rbacCanDelete(activeRole)}
              initialSearch={memberInitialSearch}
              onSaveMember={(payload, id) => handleSmartSaveMember(payload, id)}
              onBulkImportMembers={handleBulkImportMembers}
              onDeleteMember={(m) => removeDoc('members', m, m.name)}
              onToggleFreezeMember={handleSmartToggleFreezeMember}
              onSaveLead={(payload, id) => handleSmartUpsertLead(payload, id)}
              onDeleteLead={(l) => removeDoc('leads', l, l.name)}
              onConvertLead={handleConvertLead}
              onOpenPortal={(snap) => setPortalSnapshot(snap)}
            />
          ) : null}

          {page === 'attendance' ? (
            <AttendanceView
              members={activeData.members}
              attendance={activeData.attendance}
              onRecordCheckIn={handleRecordCheckIn}
              onRecordCheckOut={handleRecordCheckOut}
              onVerifyDynamicQr={handleVerifyDynamicQr}
              onNavigate={navigate}
            />
          ) : null}

          {page === 'billing' ? (
            <BillingView
              gym={activeGym}
              members={activeData.members}
              plans={activeData.plans}
              payments={activeData.payments}
              expenses={activeData.expenses}
              canDelete={rbacCanDelete(activeRole)}
              canViewFinance={rbacCanViewFinance(activeRole)}
              razorpayConfigured={Boolean(serverCapabilities.razorpayConfigured)}
              onSavePayment={handleSavePayment}
              onUpdatePaymentStatus={handleUpdatePaymentStatus}
              onSavePlan={(p) => saveDoc('plans', p, null, 'Naya membership plan add ho gaya!')}
              onDeletePlan={(p) => removeDoc('plans', p, p.name)}
              onSaveExpense={(e) => saveDoc('expenses', e, null, 'Kharch save ho gaya!')}
              onDeleteExpense={(e) => removeDoc('expenses', e, e.title)}
              onToast={toast}
            />
          ) : null}

          {page === 'reports' ? (
            <ReportsView
              gym={activeGym}
              members={activeData.members}
              plans={activeData.plans}
              payments={activeData.payments}
              expenses={activeData.expenses}
              leads={activeData.leads}
              trainers={activeData.trainers}
              attendance={activeData.attendance}
            />
          ) : null}

          {page === 'ai_agent' ? (
            <AiAgentView
              gym={activeGym}
              members={activeData.members}
              leads={activeData.leads}
              plans={activeData.plans}
              classes={activeData.classes}
              trainers={activeData.trainers}
              diets={activeData.diets}
              products={activeData.products}
              equipment={activeData.equipment}
              payments={activeData.payments}
              automations={activeData.automations}
              automationLogs={activeData.automationLogs}
              serverCapabilities={serverCapabilities}
              onUpsertLead={(payload) => handleSmartUpsertLead(payload, null)}
              onDeleteLead={rbacCanDelete(activeRole) ? (l) => removeDoc('leads', l, l.name) : null}
              onMarkLeadConverted={(l) => saveDoc('leads', { stage: 'converted' }, l.id, `${l.name} converted mark ho gaya (duplicate cleared)!`)}
              onQueueOutreach={handleQueueAiOutreach}
              onOpenPublicAgent={(snap) => setPublicAgentSnapshot(snap)}
              onToast={toast}
            />
          ) : null}

          {page === 'automations' ? (
            <AutomationsView
              gym={activeGym}
              members={activeData.members}
              leads={activeData.leads}
              automations={activeData.automations}
              automationLogs={activeData.automationLogs}
              whatsappAutoSend={Boolean(serverCapabilities.whatsappAutoSend)}
              onSendViaApi={handleSendWhatsAppViaApi}
              onRunAutomations={handleRunAutomations}
              onAddStarterRules={handleAddStarterRules}
              onToggleRule={(rule) =>
                saveDoc('automations', { enabled: !rule.enabled }, rule.id, `${rule.name} ${rule.enabled ? 'band' : 'ON'} ho gaya!`)
              }
              onSaveRule={(payload, id) => saveDoc('automations', payload, id, id ? 'Rule update ho gaya!' : 'Naya automation rule save!')}
              onDeleteRule={rbacCanDelete(activeRole) ? (r) => removeDoc('automations', r, r.name) : null}
              onUpdateLogStatus={(log, status) =>
                saveDoc('automationLogs', { status, sentAt: status === 'sent' ? new Date().toISOString() : '' }, log.id, 'Status update ho gaya!')
              }
              onBulkUpdateLogs={handleBulkUpdateLogs}
              onQueueCampaign={handleQueueCampaign}
              onToast={toast}
            />
          ) : null}

          {page === 'fitness' ? (
            <FitnessView
              members={activeData.members}
              workouts={activeData.workouts}
              diets={activeData.diets}
              progress={activeData.progress}
              onSaveWorkout={(w, id) => saveDoc('workouts', w, id, id ? 'Workout split update ho gaya!' : 'Workout split save ho gaya!')}
              onDeleteWorkout={rbacCanDelete(activeRole) ? (w) => removeDoc('workouts', w, w.name) : null}
              onSaveDiet={(d, id) => saveDoc('diets', d, id, id ? 'Diet plan update ho gaya!' : 'Diet plan save ho gaya!')}
              onDeleteDiet={rbacCanDelete(activeRole) ? (d) => removeDoc('diets', d, d.name) : null}
              onSaveProgress={(pr, id) => saveDoc('progress', pr, id, id ? 'Measurement log update ho gaya!' : 'Measurement log save ho gaya!')}
              onDeleteProgress={rbacCanDelete(activeRole) ? (pr) => removeDoc('progress', pr, `${pr.memberName} (${pr.date})`) : null}
            />
          ) : null}

          {page === 'operations' ? (
            <OperationsView
              trainers={activeData.trainers}
              classes={activeData.classes}
              equipment={activeData.equipment}
              products={activeData.products}
              plans={activeData.plans}
              members={activeData.members}
              payments={activeData.payments}
              canDelete={rbacCanDelete(activeRole)}
              trainerOnly={activeRole === 'trainer'}
              onSaveTrainer={(t, id) => saveDoc('trainers', t, id, id ? 'Trainer update ho gaya!' : 'Trainer add ho gaya!')}
              onDeleteTrainer={rbacCanDelete(activeRole) ? (t) => removeDoc('trainers', t, t.name) : null}
              onSaveClass={(c, id) => saveDoc('classes', c, id, id ? 'Class update ho gayi!' : 'Group class schedule ho gayi!')}
              onDeleteClass={rbacCanDelete(activeRole) ? (c) => removeDoc('classes', c, c.name) : null}
              onUpdateClassBook={(c, delta) => {
                if (c.status === 'cancelled') {
                  toast(`${c.name} cancelled hai — booking change nahi ho sakti.`, 'err');
                  return false;
                }
                const next = Math.max(0, Math.min(Number(c.capacity || 15), Number(c.bookedCount || 0) + delta));
                return saveDoc('classes', { bookedCount: next, status: next >= Number(c.capacity || 15) ? 'full' : 'open' }, c.id, delta > 0 ? 'Slot book ho gaya!' : 'Booking cancel hui.');
              }}
              onSaveEquipment={(eq, id) => saveDoc('equipment', eq, id, id ? 'Equipment update ho gaya!' : 'Machine save ho gayi!')}
              onDeleteEquipment={rbacCanDelete(activeRole) ? (eq) => removeDoc('equipment', eq, eq.name) : null}
              onUpdateEquipmentCondition={(eq, condition) =>
                saveDoc('equipment', { condition }, eq.id, `${eq.name} status updated!`)
              }
              onSaveProduct={(p, id) => saveDoc('products', p, id, id ? 'Product update ho gaya!' : 'Product store mein add ho gaya!')}
              onDeleteProduct={rbacCanDelete(activeRole) ? (p) => removeDoc('products', p, p.name) : null}
              onSellProduct={handleSellProduct}
            />
          ) : null}

          {page === 'settings' ? (
            <SettingsView
              gym={activeGym}
              user={user}
              colorScheme={colorScheme}
              onChangeColorScheme={applyColorScheme}
              canInstallApp={Boolean(installPrompt)}
              isAppInstalled={isAppInstalled}
              onInstallApp={handleInstallApp}
              rbacState={rbacState}
              serverCapabilities={serverCapabilities}
              onSetOwnerPin={handleSetOwnerPin}
              onSwitchRole={handleSwitchRole}
              onExportBackup={handleExportBackup}
              onVerifyBackupFile={handleVerifyBackupFile}
              onRestoreBackupFile={handleRestoreBackup}
              onSaveGym={async (payload) => {
                const u = await requireAuth();
                if (!u) return;
                try {
                  await setDoc(doc(db, 'gyms', u.uid), { ...payload, ownerId: u.uid }, { merge: true });
                  toast('Gym profile save ho gayi!', 'ok');
                } catch (err) {
                  toast('Settings save nahi hui.', 'err');
                  handleFirestoreError(err, OperationType.WRITE, `gyms/${u.uid}`);
                }
              }}
              onSignIn={handleSignIn}
              onSignOut={async () => {
                await signOutUser();
                switchPortalMode('owner');
                toast('Sign out ho gaye.', 'ok');
              }}
              onToast={toast}
            />
          ) : null}
        </main>
      </div>

      <nav className="mobile-bottom-nav no-print" aria-label="Quick mobile navigation">
        {[
          { id: 'dashboard', label: 'Home', icon: LayoutDashboard },
          { id: 'members', label: 'Members', icon: Users },
          { id: 'attendance', label: 'QR Scan', icon: QrCode },
          { id: 'ai_agent', label: 'AI Agent', icon: Sparkles, badge: dupIssuesCount },
          { id: 'billing', label: 'Billing', icon: ReceiptIndianRupee },
          { id: 'fitness', label: 'Fitness', icon: Dumbbell }
        ]
          .filter((item) => canAccessPage(activeRole, item.id))
          .slice(0, 5)
          .map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              className="mobile-bottom-btn"
              aria-current={page === item.id ? 'page' : undefined}
              onClick={() => navigate(item.id)}
            >
              <Icon size={19} aria-hidden="true" />
              <span>{item.label}</span>
              {item.badge > 0 ? <span className="mobile-nav-dot">{item.badge}</span> : null}
            </button>
          );
        })}
      </nav>

      <Modal
        open={unlockModalOpen}
        onClose={() => setUnlockModalOpen(false)}
        title="Owner Mode Unlock Karein"
      >
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const ok = await handleSwitchRole('owner', '', unlockInput);
            if (ok) {
              setUnlockInput('');
              setUnlockModalOpen(false);
            }
          }}
        >
          <p className="field-hint" style={{ marginBlockStart: 0 }}>
            Abhi <strong>{roleMeta.label}</strong> desk mode active hai. Full access (Revenue, Delete, Settings) ke liye Owner PIN enter karein.
          </p>
          <div className="field" style={{ marginBlockStart: 10 }}>
            <label htmlFor="unlock-owner-pin">Owner PIN</label>
            <input
              id="unlock-owner-pin"
              type="password"
              inputMode="numeric"
              required
              autoFocus
              maxLength={8}
              value={unlockInput}
              onChange={(e) => setUnlockInput(e.target.value.replace(/\D/g, '').slice(0, 8))}
            />
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginBlockStart: 16 }}>
            <button type="button" className="btn" onClick={() => setUnlockModalOpen(false)}>Cancel</button>
            <button type="submit" className="btn btn-primary">Unlock Owner</button>
          </div>
        </form>
      </Modal>

      <Modal
        open={cmdOpen}
        onClose={() => setCmdOpen(false)}
        title="Quick Command Palette (Ctrl+K)"
      >
        <div className="field">
          <label htmlFor="cmd-search" className="visually-hidden">Search pages or members</label>
          <input
            id="cmd-search"
            type="search"
            autoFocus
            placeholder="Page ya member naam type karein... (e.g. Billing, Rahul, QR)"
            value={cmdQuery}
            onChange={(e) => setCmdQuery(e.target.value)}
          />
        </div>
        <div className="cmd-list" role="listbox" aria-label="Quick commands">
          {FLAT_NAV.filter(
            (item) =>
              canAccessPage(activeRole, item.id) &&
              (!cmdQuery.trim() ||
                item.label.toLowerCase().includes(cmdQuery.trim().toLowerCase()) ||
                item.sub.toLowerCase().includes(cmdQuery.trim().toLowerCase()))
          ).map((item) => (
            <button
              key={`nav-${item.id}`}
              type="button"
              className="cmd-item"
              onClick={() => {
                navigate(item.id);
                setCmdOpen(false);
              }}
            >
              <span><strong>{item.label}</strong><br /><span className="field-hint">{item.sub}</span></span>
              <span className="badge badge-info">Page</span>
            </button>
          ))}
          {cmdQuery.trim().length >= 2 && canAccessPage(activeRole, 'members')
            ? activeData.members
                .filter(
                  (m) =>
                    String(m.name || '').toLowerCase().includes(cmdQuery.trim().toLowerCase()) ||
                    String(m.code || '').toLowerCase().includes(cmdQuery.trim().toLowerCase())
                )
                .slice(0, 5)
                .map((m) => (
                  <button
                    key={`mem-${m.id}`}
                    type="button"
                    className="cmd-item"
                    onClick={() => {
                      setMemberInitialSearch(m.name);
                      navigate('members');
                      setCmdOpen(false);
                    }}
                  >
                    <span><strong>{m.name}</strong> ({m.code})</span>
                    <span className="badge badge-ok">Member</span>
                  </button>
                ))
            : null}
        </div>
      </Modal>

      <ConfirmModal
        open={Boolean(confirmState)}
        title={confirmState?.title}
        message={confirmState?.message}
        confirmLabel={confirmState?.confirmLabel}
        cancelLabel={confirmState?.cancelLabel}
        tone={confirmState?.tone}
        onConfirm={() => resolveConfirm(true)}
        onCancel={() => resolveConfirm(false)}
      />

      <div className="toast-region" aria-live="polite" aria-atomic="true">
        {toasts.map((t) => (
          <div key={t.id} className={`toast ${t.type}`}>
            {t.text}
          </div>
        ))}
      </div>
    </div>
  );
}
