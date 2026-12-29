// IronPulse OS — Gym Automation Engine & Analytics Utilities

export function todayISO(date = new Date()) {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Kolkata',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit'
    }).format(date);
  } catch {
    return date.toISOString().slice(0, 10);
  }
}

export function toISTDateKey(value) {
  if (!value) return '';
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? '' : todayISO(value);
  }
  const str = String(value).trim();
  if (!str) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(str)) return str;
  const parsed = new Date(str);
  if (Number.isNaN(parsed.getTime())) return str.slice(0, 10);
  return todayISO(parsed);
}

export function addDaysISO(baseDateStr, days) {
  const isoDate = baseDateStr ? String(baseDateStr).slice(0, 10) : todayISO();
  const base = new Date(`${isoDate}T00:00:00.000Z`);
  base.setUTCDate(base.getUTCDate() + Number(days || 0));
  return base.toISOString().slice(0, 10);
}

export function daysBetween(dateA, dateB) {
  if (!dateA || !dateB) return 0;
  const a = new Date(`${String(dateA).slice(0, 10)}T00:00:00.000Z`).getTime();
  const b = new Date(`${String(dateB).slice(0, 10)}T00:00:00.000Z`).getTime();
  if (!Number.isFinite(a) || !Number.isFinite(b)) return 0;
  return Math.round((b - a) / 86400000);
}

export function isCountablePayment(payment) {
  return Boolean(payment) && payment.status !== 'refunded';
}

export function isCollectedPayment(payment) {
  return Boolean(payment) && (payment.status === 'paid' || payment.status === 'partial');
}

export const STARTER_AUTOMATION_RULES = [
  {
    name: 'Expiry se 3 din pehle Reminder',
    triggerType: 'expiry_before',
    daysThreshold: 3,
    channel: 'whatsapp',
    enabled: true,
    template: 'Namaste {{name}} ji! {{gym}} ka aapka {{plan}} {{expiry}} ko expire ho raha hai ({{days}} din bache hain). Timely renew karke streak continue rakhein!'
  },
  {
    name: 'Overdue Fees Follow-Up',
    triggerType: 'overdue_after',
    daysThreshold: 1,
    channel: 'whatsapp',
    enabled: true,
    template: 'Hi {{name}} ji! {{gym}} membership {{expiry}} ko expire ho gayi hai. Pending fee {{amount}} clear karke workout wapas start karein!'
  },
  {
    name: 'Absent Member Win-Back (7 Days)',
    triggerType: 'inactive_days',
    daysThreshold: 7,
    channel: 'whatsapp',
    enabled: true,
    template: 'Hi {{name}} ji! {{days}} din se gym mein dikhe nahi — sab theek hai na? Kal ka session miss mat karna, coach aapka wait kar rahe hain!'
  },
  {
    name: 'Birthday Wish + Offer',
    triggerType: 'birthday',
    daysThreshold: 0,
    channel: 'whatsapp',
    enabled: true,
    template: 'Happy Birthday {{name}} ji! {{gym}} team ki taraf se dher saari shubhkamnayein. Aaj reception par special birthday reward collect karein!'
  }
];

export function nextInvoiceNo(payments = [], year = Number(todayISO().slice(0, 4))) {
  const prefix = `IP-${year}-`;
  let maxSeq = 100;
  for (const p of payments) {
    const inv = String(p?.invoiceNo || '');
    if (!inv.startsWith(prefix)) continue;
    const seq = Number.parseInt(inv.slice(prefix.length), 10);
    if (Number.isFinite(seq) && seq > maxSeq) maxSeq = seq;
  }
  return `${prefix}${maxSeq + 1}`;
}

export function nextMemberCode(members = []) {
  let maxNum = 1000;
  for (const m of members) {
    const match = /^IP-(\d+)$/i.exec(String(m?.code || '').trim());
    if (!match) continue;
    const n = Number.parseInt(match[1], 10);
    if (Number.isFinite(n) && n > maxNum) maxNum = n;
  }
  return `IP-${maxNum + 1}`;
}

export function formatINR(value) {
  const num = Number(value || 0);
  return '₹' + Math.round(num).toLocaleString('en-IN');
}

export function formatDateShort(dateStr) {
  if (!dateStr) return '—';
  const d = new Date(String(dateStr).length <= 10 ? `${dateStr}T00:00:00` : dateStr);
  if (Number.isNaN(d.getTime())) return String(dateStr);
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

export function formatTimeShort(isoStr) {
  if (!isoStr) return '—';
  const d = new Date(isoStr);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true });
}

export function normalizeIndianPhone(phone) {
  const digits = String(phone || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.length === 10) return '91' + digits;
  if (digits.length === 11 && digits.startsWith('0')) return '91' + digits.slice(1);
  if (digits.startsWith('91') && digits.length === 12) return digits;
  return digits;
}

export function buildWhatsAppUrl(phone, message) {
  const normalized = normalizeIndianPhone(phone);
  const text = encodeURIComponent(message || '');
  return normalized ? `https://wa.me/${normalized}?text=${text}` : `https://wa.me/?text=${text}`;
}

export function deriveMemberStatus(member, today = todayISO()) {
  if (!member) return 'active';
  if (member.status === 'frozen') return 'frozen';
  if (!member.expiryDate) return member.status || 'active';
  const daysLeft = daysBetween(today, member.expiryDate);
  if (daysLeft < 0) return 'overdue';
  if (daysLeft <= 7) return 'expiring';
  return 'active';
}

export function renderTemplate(template, vars = {}) {
  return String(template || '').replace(/\{\{\s*(\w+)\s*\}\}/g, (_match, key) => {
    const val = vars[key];
    return val !== undefined && val !== null && val !== '' ? String(val) : '';
  });
}

export const TRIGGER_LABELS = {
  expiry_before: 'Expiry se pehle Reminder',
  overdue_after: 'Overdue Fees / Auto-Freeze',
  inactive_days: 'Absent Member Win-Back',
  birthday: 'Birthday Wish + Offer',
  welcome: 'Naya Member Welcome',
  lead_followup: 'Trial Lead Follow-Up',
  low_stock: 'Low Supplement Stock Alert',
  equipment_service: 'Machine Service Alert',
  trainer_payout: 'Trainer Payout Reminder'
};

export function calculateTrainerPayout(trainer, { plans = [], members = [], payments = [] } = {}) {
  const salary = Number(trainer?.salary || 0);
  const commissionPct = Math.max(0, Number(trainer?.commissionPct || 0));
  const ptClients = Math.max(0, Number(trainer?.ptClients || 0));
  if (!trainer) {
    return { salary: 0, ptClients: 0, commissionPct: 0, ptRevenue: 0, commission: 0, total: 0, source: 'estimated' };
  }

  const ptPlanIds = new Set(plans.filter((pl) => pl.category === 'pt').map((pl) => pl.id));
  const ptPlanPrice = Number(plans.find((pl) => pl.category === 'pt')?.price || 8500);
  const assignedMemberIds = new Set(
    members
      .filter((m) => m.trainerId === trainer.id || (m.trainerName && trainer.name && m.trainerName === trainer.name))
      .map((m) => m.id)
  );

  let actualPtRevenue = 0;
  for (const p of payments) {
    if (!isCountablePayment(p)) continue;
    const isPtPayment = ptPlanIds.has(p.planId) || /personal training|\bpt\b/i.test(String(p.planName || ''));
    if (!isPtPayment) continue;
    if (p.memberId && assignedMemberIds.has(p.memberId)) {
      actualPtRevenue += Math.max(0, Number(p.baseAmount || 0) - Number(p.discount || 0));
    }
  }

  if (actualPtRevenue > 0) {
    const commission = Math.round((actualPtRevenue * commissionPct) / 100);
    return { salary, ptClients, commissionPct, ptRevenue: actualPtRevenue, commission, total: salary + commission, source: 'actual' };
  }

  const estPtRevenue = ptClients * ptPlanPrice;
  const commission = Math.round((estPtRevenue * commissionPct) / 100);
  return { salary, ptClients, commissionPct, ptRevenue: estPtRevenue, commission, total: salary + commission, source: 'estimated' };
}

export function evaluateAutomations({
  gym,
  members = [],
  leads = [],
  products = [],
  equipment = [],
  trainers = [],
  plans = [],
  payments = [],
  rules = [],
  existingLogs = []
}) {
  const today = todayISO();
  const gymName = gym?.name || 'IronPulse Fitness';
  const mmdd = today.slice(5, 10);

  const alreadyQueued = new Set(
    existingLogs
      .filter((l) => toISTDateKey(l.triggeredAt) === today)
      .map((l) => `${l.ruleId}:${l.targetId}`)
  );

  const generatedLogs = [];
  const membersToFreeze = [];
  const nowIso = new Date().toISOString();

  for (const rule of rules) {
    if (!rule.enabled) continue;
    const threshold = Number(rule.daysThreshold ?? 3);

    const pushLog = (targetType, targetId, targetName, phone, vars, overrideChannel) => {
      const key = `${rule.id}:${targetId}`;
      if (alreadyQueued.has(key)) return;
      alreadyQueued.add(key);
      generatedLogs.push({
        ruleId: rule.id,
        ruleName: rule.name,
        targetType,
        targetId,
        targetName,
        phone: phone || '',
        channel: overrideChannel || rule.channel || 'whatsapp',
        message: renderTemplate(rule.template, { gym: gymName, ...vars }).slice(0, 1200),
        status: 'queued',
        triggeredAt: nowIso,
        sentAt: ''
      });
    };

    if (rule.triggerType === 'expiry_before') {
      for (const m of members) {
        if (m.status === 'frozen' || !m.expiryDate) continue;
        const left = daysBetween(today, m.expiryDate);
        if (left >= 0 && left <= threshold) {
          pushLog('member', m.id, m.name, m.phone, {
            name: m.name,
            code: m.code,
            plan: m.planName || 'Membership',
            expiry: formatDateShort(m.expiryDate),
            days: left,
            amount: formatINR(m.dueAmount || m.feeAmount || 0)
          });
        }
      }
    } else if (rule.triggerType === 'overdue_after') {
      for (const m of members) {
        if (!m.expiryDate) continue;
        const overdueDays = daysBetween(m.expiryDate, today);
        if (overdueDays >= threshold && m.status !== 'frozen') {
          pushLog('member', m.id, m.name, m.phone, {
            name: m.name,
            code: m.code,
            plan: m.planName || 'Membership',
            expiry: formatDateShort(m.expiryDate),
            days: overdueDays,
            amount: formatINR(m.dueAmount || m.feeAmount || 0)
          });
          if (rule.channel === 'freeze') {
            membersToFreeze.push(m.id);
          }
        }
      }
    } else if (rule.triggerType === 'inactive_days') {
      for (const m of members) {
        if (m.status === 'frozen' || !m.lastCheckIn) continue;
        const absentDays = daysBetween(m.lastCheckIn, today);
        if (absentDays >= threshold) {
          pushLog('member', m.id, m.name, m.phone, {
            name: m.name,
            code: m.code,
            days: absentDays,
            plan: m.planName || 'Membership'
          });
        }
      }
    } else if (rule.triggerType === 'birthday') {
      for (const m of members) {
        if (m.dob && String(m.dob).slice(5, 10) === mmdd) {
          pushLog('member', m.id, m.name, m.phone, {
            name: m.name,
            code: m.code
          });
        }
      }
    } else if (rule.triggerType === 'welcome') {
      for (const m of members) {
        if (m.startDate && daysBetween(m.startDate, today) <= Math.max(threshold, 2) && daysBetween(m.startDate, today) >= 0) {
          pushLog('member', m.id, m.name, m.phone, {
            name: m.name,
            code: m.code,
            plan: m.planName || 'Membership',
            expiry: formatDateShort(m.expiryDate)
          });
        }
      }
    } else if (rule.triggerType === 'lead_followup') {
      for (const l of leads) {
        if (l.stage === 'converted' || l.stage === 'lost') continue;
        if (l.followUpDate && l.followUpDate <= today) {
          pushLog('lead', l.id, l.name, l.phone, {
            name: l.name,
            plan: l.interest || 'Free Trial'
          });
        }
      }
    } else if (rule.triggerType === 'low_stock') {
      for (const p of products) {
        if (Number(p.stock) <= Number(p.minStock ?? threshold)) {
          pushLog('product', p.id, p.name, gym?.phone || '', {
            item: p.name,
            days: p.stock,
            amount: formatINR(p.price)
          });
        }
      }
    } else if (rule.triggerType === 'equipment_service') {
      for (const eq of equipment) {
        const dueDays = eq.nextServiceDate ? daysBetween(today, eq.nextServiceDate) : 999;
        if (eq.condition !== 'good' || dueDays <= threshold) {
          pushLog('equipment', eq.id, eq.name, gym?.phone || '', {
            item: eq.name,
            days: Math.max(0, dueDays),
            plan: eq.vendor || 'Service Vendor'
          });
        }
      }
    } else if (rule.triggerType === 'trainer_payout') {
      for (const t of trainers) {
        if (t.status === 'active') {
          const payout = calculateTrainerPayout(t, { plans, members, payments });
          pushLog('trainer', t.id, t.name, t.phone, {
            name: t.name,
            amount: formatINR(payout.total)
          });
        }
      }
    }
  }

  return { generatedLogs, membersToFreeze };
}

export function buildCsvString(rows) {
  if (!rows?.length) return '';
  const headerSet = new Set();
  for (const r of rows) {
    if (r && typeof r === 'object') {
      for (const k of Object.keys(r)) headerSet.add(k);
    }
  }
  const headers = [...headerSet];
  const esc = (v) => {
    let s = String(v ?? '');
    // Neutralize Excel/Sheets formula injection (=, +, -, @, tab, CR)
    if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
    s = s.replace(/"/g, '""');
    return /[",\n\r]/.test(s) ? `"${s}"` : s;
  };
  return [headers.join(','), ...rows.map((r) => headers.map((h) => esc(r?.[h])).join(','))].join('\n');
}

export function exportToCsv(filename, rows) {
  const csv = buildCsvString(rows);
  if (!csv) return;
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function calculateMetrics({ weightKg, heightCm, age, gender, activity, goal }) {
  const w = Number(weightKg) || 70;
  const h = Number(heightCm) || 170;
  const a = Number(age) || 26;
  const hm = h / 100;
  const bmi = hm > 0 ? +(w / (hm * hm)).toFixed(1) : 0;
  const bmr = Math.round(10 * w + 6.25 * h - 5 * a + (gender === 'female' ? -161 : 5));
  const factors = { sedentary: 1.2, light: 1.375, moderate: 1.55, high: 1.725, athlete: 1.9 };
  const tdee = Math.round(bmr * (factors[activity] || 1.55));
  const targetCalories = goal === 'cut' ? tdee - 450 : goal === 'bulk' ? tdee + 350 : tdee;
  const proteinG = Math.round(w * (goal === 'cut' ? 2.0 : 1.8));
  const fatsG = Math.round((targetCalories * 0.25) / 9);
  const carbsG = Math.max(80, Math.round((targetCalories - proteinG * 4 - fatsG * 9) / 4));
  let bmiLabel = 'Normal';
  if (bmi < 18.5) bmiLabel = 'Underweight';
  else if (bmi >= 30) bmiLabel = 'Obese';
  else if (bmi >= 25) bmiLabel = 'Overweight';
  return { bmi, bmiLabel, bmr, tdee, targetCalories, proteinG, carbsG, fatsG };
}

export function buildUpiUri({ upiId, payeeName, amount, note, tr }) {
  const pa = String(upiId || '').trim();
  if (!pa) return '';
  const params = new URLSearchParams();
  params.set('pa', pa);
  params.set('pn', String(payeeName || 'Gym').trim().slice(0, 60));
  const num = Number(amount || 0);
  if (num > 0) params.set('am', num.toFixed(2));
  params.set('cu', 'INR');
  if (note) params.set('tn', String(note).slice(0, 80));
  if (tr) params.set('tr', String(tr).replace(/[^a-zA-Z0-9-]/g, '').slice(0, 35));
  return `upi://pay?${params.toString()}`;
}

export function isValidUpiId(upiId) {
  return /^[a-zA-Z0-9._-]{2,64}@[a-zA-Z0-9]{2,32}$/.test(String(upiId || '').trim());
}

/**
 * Generates direct intent links for all major Indian UPI apps from a single invoice payload.
 */
export function buildUpiAppLinks(payload) {
  const generic = buildUpiUri(payload);
  if (!generic) return [];
  const query = generic.slice('upi://pay?'.length);
  return [
    { id: 'upi', label: 'Any UPI App', href: generic, brand: 'NPCI UPI' },
    { id: 'gpay', label: 'GPay', href: `tez://upi/pay?${query}`, brand: 'Google Pay' },
    { id: 'phonepe', label: 'PhonePe', href: `phonepe://pay?${query}`, brand: 'PhonePe' },
    { id: 'paytm', label: 'Paytm', href: `paytmmp://pay?${query}`, brand: 'Paytm' },
    { id: 'bhim', label: 'BHIM', href: `bhim://pay?${query}`, brand: 'BHIM UPI' }
  ];
}

export function encodePortalPayload(obj) {
  try {
    const json = JSON.stringify(obj);
    const bytes = new TextEncoder().encode(json);
    let bin = '';
    for (let i = 0; i < bytes.length; i += 1) bin += String.fromCharCode(bytes[i]);
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  } catch {
    return '';
  }
}

export function decodePortalPayload(token) {
  try {
    if (!token || token.length > 16000) return null;
    const b64 = String(token).replace(/-/g, '+').replace(/_/g, '/');
    const pad = b64 + '='.repeat((4 - (b64.length % 4)) % 4);
    const bin = atob(pad);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
    const parsed = JSON.parse(new TextDecoder().decode(bytes));
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
}

export const CAMPAIGN_PRESETS = [
  {
    id: 'diwali',
    title: 'Diwali Fitness Offer',
    template: 'Shubh Deepawali {{name}} ji! {{gym}} ka festive offer: Quarterly ya Annual plan par flat 20% OFF + Free Diet Chart. Aaj hi offer lock karein!'
  },
  {
    id: 'newyear',
    title: 'New Year Resolution',
    template: 'Hi {{name}}! Naye saal mein naya fitness goal set karein {{gym}} ke saath. Early-bird renewal par 1 month FREE + Body Scan bilkul free!'
  },
  {
    id: 'summer',
    title: 'Summer Fat Loss Batch',
    template: 'Namaste {{name}}! {{gym}} ka 60-Day Fat Loss HIIT Batch shuru ho raha hai. Limited 15 seats — apna slot book karein!'
  },
  {
    id: 'referral',
    title: 'Refer-a-Friend ₹500 Off',
    template: 'Hey {{name}}! Apne dost ko {{gym}} mein layein aur aap dono ko milega ₹500 flat discount agle renewal ya Personal Training par!'
  },
  {
    id: 'winback',
    title: 'Comeback Pass (Overdue / Absent)',
    template: 'We miss you {{name}}! {{gym}} aapke liye laya hai special comeback offer — zero re-joining fee + ₹300 off. Chalo wapas start karein!'
  }
];

export function buildCampaignLogs({ campaignName, recipients = [], template, gymName }) {
  const nowIso = new Date().toISOString();
  const safeRule = `Campaign: ${String(campaignName || 'Broadcast').trim()}`.slice(0, 140);
  return recipients
    .filter((r) => r && r.phone)
    .map((r) => ({
      ruleId: 'campaign-manual',
      ruleName: safeRule,
      targetType: r._targetType || 'member',
      targetId: String(r.id || 'target').slice(0, 128),
      targetName: String(r.name || 'Member').slice(0, 120),
      phone: String(r.phone || '').slice(0, 30),
      channel: 'whatsapp',
      message: renderTemplate(template, {
        gym: gymName || 'IronPulse Fitness Studio',
        name: r.name || 'Member',
        code: r.code || '',
        plan: r.planName || r.interest || 'Membership',
        expiry: r.expiryDate ? formatDateShort(r.expiryDate) : '',
        amount: formatINR(r.dueAmount || r.feeAmount || 0),
        days: ''
      }).trim().slice(0, 1200),
      status: 'queued',
      triggeredAt: nowIso,
      sentAt: ''
    }))
    .filter((log) => log.message.length > 0);
}

/**
 * Parses both static ID cards (IRONPULSE:CODE:ID) and 60s rotating Member App QRs
 * (IRONPULSE:CODE:ID:T<bucket>:<sig>). Rejects stale rotating QR screenshots (> ±1 bucket).
 */
export function parseAttendanceQr(rawValue, nowMs = Date.now(), stepSec = 60) {
  const raw = String(rawValue || '').trim();
  if (!raw) return { cleaned: '', dynamic: false, expired: false, sig: '' };
  const dynMatch = /^IRONPULSE:([^:]+):([^:]+):T(\d+):([A-Z0-9]{8,16})$/i.exec(raw);
  if (dynMatch) {
    const [, code, memberId, bucketStr, sig] = dynMatch;
    const bucket = Number(bucketStr);
    const nowBucket = Math.floor(nowMs / (Math.max(15, Number(stepSec) || 60) * 1000));
    const expired = !Number.isFinite(bucket) || Math.abs(nowBucket - bucket) > 1;
    return {
      raw,
      cleaned: code.trim(),
      memberId: memberId.trim(),
      bucket,
      sig: sig.toUpperCase(),
      dynamic: true,
      expired
    };
  }
  const staticMatch = /^IRONPULSE:([^:]+)/i.exec(raw);
  return {
    raw,
    cleaned: (staticMatch ? staticMatch[1] : raw).trim(),
    dynamic: false,
    expired: false,
    sig: ''
  };
}

export function qrSecondsRemaining(nowMs = Date.now(), stepSec = 60) {
  const s = Math.max(15, Number(stepSec) || 60);
  return s - Math.floor((nowMs / 1000) % s);
}

export async function buildRotatingQrPayload(code, memberId, qrKey, nowMs = Date.now(), stepSec = 60) {
  const cleanCode = String(code || '').trim().toUpperCase();
  const cleanId = String(memberId || '').trim() || 'PASS';
  const bucket = Math.floor(nowMs / (Math.max(15, Number(stepSec) || 60) * 1000));
  if (!qrKey || typeof globalThis.crypto?.subtle === 'undefined') {
    return `IRONPULSE:${cleanCode}:${cleanId}`;
  }
  const enc = new TextEncoder();
  const key = await globalThis.crypto.subtle.importKey(
    'raw',
    enc.encode(qrKey),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sigBuf = await globalThis.crypto.subtle.sign('HMAC', key, enc.encode(`${cleanCode}:${cleanId}:${bucket}`));
  const hex = Array.from(new Uint8Array(sigBuf), (b) => b.toString(16).padStart(2, '0')).join('').slice(0, 10).toUpperCase();
  return `IRONPULSE:${cleanCode}:${cleanId}:T${bucket}:${hex}`;
}

/**
 * Resolves whether the app must render the Owner portal or the Member portal.
 * Explicit ?mode=member or ?mode=owner always wins so Owner and Member sessions
 * never bleed into each other on the same browser.
 */
export function resolvePortalMode({ search = '', gateMode = '', hasOwner = false, hasMember = false } = {}) {
  try {
    const params = new URLSearchParams(String(search || '').startsWith('?') ? search : `?${search}`);
    const m = String(params.get('mode') || '').trim().toLowerCase();
    if (m === 'member') return 'member';
    if (m === 'owner') return 'owner';
    if (params.get('tab')) return 'owner';
  } catch {
    // Ignore malformed query strings
  }
  if (gateMode === 'member') return 'member';
  if (gateMode === 'owner') return 'owner';
  if (hasOwner) return 'owner';
  if (hasMember) return 'member';
  return 'owner';
}

