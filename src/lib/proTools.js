// IronPulse OS — Pro & High-Tech Analytics, Import/Backup, GSTR-1, Locker & Voice Command Engine
// Zero external dependencies; 100% deterministic & unit-testable.

import { addDaysISO, daysBetween, deriveMemberStatus, isCountablePayment, toISTDateKey, todayISO } from './automation.js';
import { phoneKey10 } from './aiAgent.js';

// ==================== 1. CSV PARSER & BULK MEMBER IMPORT ====================

export function parseCsvLine(line) {
  const cells = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"' && line[i + 1] === '"') {
        cur += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cur += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      cells.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  cells.push(cur.trim());
  return cells;
}

const HEADER_ALIASES = {
  name: ['name', 'full name', 'fullname', 'member name', 'member', 'naam'],
  phone: ['phone', 'mobile', 'mob', 'whatsapp', 'contact', 'number', 'phone number'],
  email: ['email', 'mail', 'e-mail'],
  gender: ['gender', 'sex'],
  goal: ['goal', 'fitness goal', 'objective'],
  plan: ['plan', 'planname', 'plan name', 'membership', 'package'],
  locker: ['locker', 'locker no', 'locker number'],
  startDate: ['startdate', 'start date', 'joining date', 'join date', 'joined'],
  expiryDate: ['expirydate', 'expiry date', 'expiry', 'end date', 'valid till'],
  feeAmount: ['fee', 'feeamount', 'fee amount', 'amount', 'price'],
  paidAmount: ['paid', 'paidamount', 'paid amount', 'received'],
  emergencyContact: ['emergency', 'emergencycontact', 'emergency contact']
};

function mapCsvHeaders(rawHeaders) {
  const normalized = rawHeaders.map((h) => String(h || '').trim().toLowerCase().replace(/[_-]+/g, ' '));
  const indexMap = {};
  for (const [field, aliases] of Object.entries(HEADER_ALIASES)) {
    const idx = normalized.findIndex((h) => aliases.includes(h));
    if (idx !== -1) indexMap[field] = idx;
  }
  return indexMap;
}

function normalizeIsoDate(raw, fallback) {
  const s = String(raw || '').trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const dmy = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/.exec(s);
  if (dmy) {
    return `${dmy[3]}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}`;
  }
  return fallback;
}

export function parseMembersCsv(csvText, { existingMembers = [], plans = [], today = todayISO() } = {}) {
  const cleanText = String(csvText || '').replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').replace(/\r/g, '\n').trim();
  if (!cleanText) {
    return { valid: [], skippedDuplicates: [], invalidRows: [], error: 'CSV khali hai.' };
  }
  const lines = cleanText.split('\n').filter((l) => l.trim().length > 0);
  if (lines.length < 2) {
    return { valid: [], skippedDuplicates: [], invalidRows: [], error: 'CSV mein header row aur kam se kam 1 member row honi chahiye.' };
  }

  const headers = parseCsvLine(lines[0]);
  const col = mapCsvHeaders(headers);
  if (col.name === undefined || col.phone === undefined) {
    return {
      valid: [],
      skippedDuplicates: [],
      invalidRows: [],
      error: 'CSV header mein "name" aur "phone" columns zaroori hain.'
    };
  }

  const seenPhones = new Set(existingMembers.map((m) => phoneKey10(m?.phone)).filter(Boolean));
  const valid = [];
  const skippedDuplicates = [];
  const invalidRows = [];

  for (let i = 1; i < lines.length; i += 1) {
    const cells = parseCsvLine(lines[i]);
    const rowNum = i + 1;
    const rawName = String(cells[col.name] || '').replace(/^'/, '').trim();
    const rawPhone = String(cells[col.phone] || '').replace(/^'/, '').trim();
    const pKey = phoneKey10(rawPhone);

    if (!rawName || pKey.length < 7) {
      invalidRows.push({ row: rowNum, name: rawName || '—', phone: rawPhone || '—', reason: 'Name ya valid phone missing' });
      continue;
    }

    if (seenPhones.has(pKey)) {
      skippedDuplicates.push({ row: rowNum, name: rawName, phone: rawPhone, reason: `Duplicate phone (${pKey})` });
      continue;
    }
    seenPhones.add(pKey);

    const planQuery = col.plan !== undefined ? String(cells[col.plan] || '').trim().toLowerCase() : '';
    const matchedPlan = planQuery
      ? plans.find((p) => String(p.name || '').toLowerCase().includes(planQuery)) || plans[0]
      : plans[0];

    const startDate = col.startDate !== undefined ? normalizeIsoDate(cells[col.startDate], today) : today;
    const rawExp = col.expiryDate !== undefined ? normalizeIsoDate(cells[col.expiryDate], '') : '';
    const expiryDate = rawExp && rawExp >= startDate ? rawExp : addDaysISO(startDate, Number(matchedPlan?.durationDays || 30));
    const feeAmount = Math.max(0, Number(col.feeAmount !== undefined ? cells[col.feeAmount] : matchedPlan?.price || 0) || 0);
    const paidAmount = Math.max(0, Number(col.paidAmount !== undefined ? cells[col.paidAmount] : feeAmount) || 0);
    const dueAmount = Math.max(0, feeAmount - paidAmount);
    const rawGender = col.gender !== undefined ? String(cells[col.gender] || '').trim().toLowerCase() : '';
    const gender = ['male', 'female', 'other'].includes(rawGender) ? rawGender : '';

    valid.push({
      name: rawName.slice(0, 120),
      phone: rawPhone.slice(0, 30),
      email: col.email !== undefined ? String(cells[col.email] || '').trim().slice(0, 160) : '',
      gender,
      dob: '',
      goal: col.goal !== undefined ? String(cells[col.goal] || 'Fitness').trim().slice(0, 120) : 'Fitness',
      planId: matchedPlan?.id || '',
      planName: matchedPlan?.name || (col.plan !== undefined ? String(cells[col.plan] || 'Membership').trim().slice(0, 100) : 'Membership'),
      trainerId: '',
      trainerName: '',
      locker: col.locker !== undefined ? String(cells[col.locker] || '').trim().slice(0, 30) : '',
      startDate,
      expiryDate,
      feeAmount,
      paidAmount,
      dueAmount,
      status: deriveMemberStatus({ status: 'active', expiryDate }, today),
      emergencyContact: col.emergencyContact !== undefined ? String(cells[col.emergencyContact] || '').trim().slice(0, 120) : '',
      medicalNotes: 'Imported via CSV',
      lastCheckIn: '',
      streak: 0,
      totalVisits: 0
    });
  }

  return { valid, skippedDuplicates, invalidRows, error: '' };
}

export const SAMPLE_MEMBER_CSV =
  'name,phone,plan,locker,startDate,expiryDate,feeAmount,paidAmount,goal,gender\n' +
  'Rohan Verma,9810011223,Monthly Strength,L-12,2026-12-26,2027-01-25,2200,2200,Muscle Gain,male\n' +
  'Sneha Kapoor,9820033445,Quarterly Transformation,,2026-12-26,2027-03-26,5800,3000,Fat Loss,female';

// ==================== 2. FULL GYM JSON BACKUP ====================

export function buildGymBackupJson({ gym, data = {} }) {
  const counts = {};
  const collections = {};
  for (const [key, list] of Object.entries(data)) {
    if (Array.isArray(list)) {
      collections[key] = list;
      counts[key] = list.length;
    }
  }
  return JSON.stringify(
    {
      schema: 'ironpulse-os-backup-v1',
      exportedAt: new Date().toISOString(),
      gymName: gym?.name || 'IronPulse Gym OS',
      gym: gym || {},
      counts,
      collections
    },
    null,
    2
  );
}

export function parseGymBackupJson(rawText) {
  try {
    if (!rawText || rawText.length > 10_000_000) {
      return { ok: false, error: 'Backup file empty ya 10MB limit se badi hai.' };
    }
    const parsed = JSON.parse(rawText);
    if (parsed?.schema !== 'ironpulse-os-backup-v1' || typeof parsed?.collections !== 'object') {
      return { ok: false, error: 'Invalid IronPulse backup format (schema mismatch).' };
    }
    const counts = {};
    for (const [k, v] of Object.entries(parsed.collections)) {
      if (Array.isArray(v)) counts[k] = v.length;
    }
    return { ok: true, backup: parsed, counts, error: '' };
  } catch {
    return { ok: false, error: 'JSON file parse nahi ho saki.' };
  }
}

// ==================== 3. GSTR-1 / CA TAX SUMMARY ====================

function indianFyQuarter(ym) {
  const year = Number(ym.slice(0, 4));
  const month = Number(ym.slice(5, 7));
  if (!year || !month) return 'Unknown';
  if (month >= 4 && month <= 6) return `FY${String(year).slice(2)}-${String(year + 1).slice(2)} Q1 (Apr-Jun)`;
  if (month >= 7 && month <= 9) return `FY${String(year).slice(2)}-${String(year + 1).slice(2)} Q2 (Jul-Sep)`;
  if (month >= 10 && month <= 12) return `FY${String(year).slice(2)}-${String(year + 1).slice(2)} Q3 (Oct-Dec)`;
  return `FY${String(year - 1).slice(2)}-${String(year).slice(2)} Q4 (Jan-Mar)`;
}

export function buildGstr1Summary(payments = []) {
  const byMonth = new Map();
  const byQuarter = new Map();
  let totalTaxable = 0;
  let totalGst = 0;
  let grandTotal = 0;
  let invoiceCount = 0;
  let refundedCount = 0;

  for (const p of payments) {
    if (!p) continue;
    if (p.status === 'refunded') {
      refundedCount += 1;
      continue;
    }
    if (!isCountablePayment(p)) continue;
    const ym = String(p.paidDate || p.createdAt || '').slice(0, 7) || 'Unknown';
    const qtr = ym === 'Unknown' ? 'Unknown' : indianFyQuarter(ym);
    const taxable = Math.max(0, Number(p.baseAmount || 0) - Number(p.discount || 0));
    const gst = Math.max(0, Number(p.gstAmount || 0));
    const total = Number(p.totalAmount || taxable + gst);
    const cgst = gst / 2;
    const sgst = gst / 2;

    totalTaxable += taxable;
    totalGst += gst;
    grandTotal += total;
    invoiceCount += 1;

    const addBucket = (map, key) => {
      if (!map.has(key)) {
        map.set(key, { period: key, invoices: 0, taxable: 0, cgst: 0, sgst: 0, gst: 0, total: 0 });
      }
      const b = map.get(key);
      b.invoices += 1;
      b.taxable += taxable;
      b.cgst += cgst;
      b.sgst += sgst;
      b.gst += gst;
      b.total += total;
    };
    addBucket(byMonth, ym);
    addBucket(byQuarter, qtr);
  }

  const roundRow = (r) => ({
    ...r,
    taxable: +r.taxable.toFixed(2),
    cgst: +r.cgst.toFixed(2),
    sgst: +r.sgst.toFixed(2),
    gst: +r.gst.toFixed(2),
    total: +r.total.toFixed(2)
  });

  return {
    monthly: [...byMonth.values()].sort((a, b) => b.period.localeCompare(a.period)).map(roundRow),
    quarterly: [...byQuarter.values()].sort((a, b) => b.period.localeCompare(a.period)).map(roundRow),
    totals: {
      invoiceCount,
      refundedCount,
      taxable: +totalTaxable.toFixed(2),
      cgst: +(totalGst / 2).toFixed(2),
      sgst: +(totalGst / 2).toFixed(2),
      gst: +totalGst.toFixed(2),
      grandTotal: +grandTotal.toFixed(2)
    }
  };
}

// ==================== 4. LOCKER GRID & CONFLICT DETECTOR ====================

export function normalizeLockerCode(raw) {
  const s = String(raw || '').trim().toUpperCase();
  if (!s) return '';
  const numMatch = s.match(/(\d{1,3})$/);
  if (numMatch) {
    return `L-${numMatch[1].padStart(2, '0')}`;
  }
  return s;
}

export function computeLockerGrid({ members = [], totalLockers = 36, today = todayISO() } = {}) {
  const assignedMap = new Map();
  const conflicts = [];

  for (const m of members) {
    const code = normalizeLockerCode(m?.locker);
    if (!code) continue;
    if (!assignedMap.has(code)) assignedMap.set(code, []);
    assignedMap.get(code).push({ ...m, computedStatus: deriveMemberStatus(m, today) });
  }

  for (const [code, occupants] of assignedMap.entries()) {
    if (occupants.length > 1) {
      conflicts.push({ code, occupants });
    }
  }

  const slots = [];
  for (let i = 1; i <= totalLockers; i += 1) {
    const code = `L-${String(i).padStart(2, '0')}`;
    const occupants = assignedMap.get(code) || [];
    slots.push({
      code,
      occupants,
      state: occupants.length > 1 ? 'conflict' : occupants.length === 1 ? occupants[0].computedStatus : 'free'
    });
  }

  return {
    slots,
    conflicts,
    occupiedCount: slots.filter((s) => s.occupants.length > 0).length,
    freeCount: slots.filter((s) => s.occupants.length === 0).length
  };
}

// ==================== 5. AI CHURN RISK RADAR ====================

export function predictChurnRisk(member, attendance = [], today = todayISO()) {
  if (!member) return { score: 0, level: 'low', reasons: [], action: 'Keep active' };
  const status = deriveMemberStatus(member, today);
  let score = 0;
  const reasons = [];

  if (status === 'frozen') {
    return { score: 35, level: 'medium', reasons: ['Membership currently frozen'], action: 'Freeze resume reminder bhejein' };
  }

  if (status === 'overdue') {
    const overdueDays = Math.max(1, daysBetween(member.expiryDate, today));
    score += Math.min(55, 35 + overdueDays * 2);
    reasons.push(`${overdueDays} din overdue`);
  } else if (status === 'expiring') {
    const left = Math.max(0, daysBetween(today, member.expiryDate));
    score += 28 - left * 2;
    reasons.push(`${left} din mein expiry`);
  }

  const due = Number(member.dueAmount || 0);
  if (due > 0) {
    score += 18;
    reasons.push(`₹${due} due pending`);
  }

  if (member.lastCheckIn) {
    const absentDays = Math.max(0, daysBetween(toISTDateKey(member.lastCheckIn), today));
    if (absentDays >= 14) {
      score += 32;
      reasons.push(`${absentDays} din se absent`);
    } else if (absentDays >= 7) {
      score += 20;
      reasons.push(`${absentDays} din se gym nahi aaye`);
    } else if (absentDays >= 4) {
      score += 8;
      reasons.push(`${absentDays} din gap`);
    }
  } else if (member.startDate && daysBetween(member.startDate, today) >= 5) {
    score += 22;
    reasons.push('Abhi tak 1st check-in nahi hua');
  }

  const cutoff14 = addDaysISO(today, -14);
  const recentVisits = attendance.filter(
    (a) => a.memberId === member.id && a.gateResult === 'allowed' && String(a.dateKey || '').slice(0, 10) >= cutoff14
  ).length;
  if (recentVisits === 0 && status !== 'overdue') {
    score += 14;
    reasons.push('Last 14 din mein 0 visits');
  }

  const clamped = Math.max(0, Math.min(100, Math.round(score)));
  const level = clamped >= 70 ? 'critical' : clamped >= 45 ? 'high' : clamped >= 25 ? 'medium' : 'low';
  const action =
    status === 'overdue' || due > 0
      ? 'Personal renewal offer + UPI link bhejein'
      : level === 'high' || level === 'critical'
        ? 'Win-back WhatsApp call / free PT check-in'
        : level === 'medium'
          ? 'Friendly streak check-in message'
          : 'Healthy engagement';

  return { score: clamped, level, reasons: reasons.length ? reasons : ['Regular visits & active plan'], action };
}

// ==================== 6. HANDS-FREE VOICE COMMAND PARSER ====================

export function parseVoiceCommand(rawTranscript) {
  const raw = String(rawTranscript || '').trim();
  const lower = raw.toLowerCase();
  if (!lower) return { type: 'unknown', query: '', page: '' };

  // Check-in commands: "Rahul check in", "IP-1001 check-in", "attendance Rahul"
  const checkInMatch = lower.match(/^(.+?)\s+(?:check[\s-]*in|entry|punch[\s-]*in|aaya|haziri)$/i);
  if (checkInMatch?.[1]) {
    return { type: 'checkin', query: checkInMatch[1].trim(), page: 'attendance' };
  }

  // Search member commands: "search Amit", "find Rahul", "member Amit"
  const searchMatch = lower.match(/^(?:search|find|dhundho|lookup|member)\s+(.+)$/i);
  if (searchMatch?.[1]) {
    return { type: 'search_member', query: searchMatch[1].trim(), page: 'members' };
  }

  // Navigation commands (English + Hinglish)
  const navRules = [
    ['dashboard', /(dashboard|home|command|overview)/],
    ['members', /(member|lead|crm|locker|directory)/],
    ['attendance', /(attendance|qr|scan|gate|check[\s-]*in|nfc)/],
    ['ai_agent', /(ai\s*agent|bot|concierge|duplicate|client\s*chat)/],
    ['automations', /(automation|whatsapp|broadcast|outbox|reminder|campaign)/],
    ['reports', /(report|analytics|profit|churn|gstr|tax)/],
    ['billing', /(billing|fee|invoice|\bgst\b|upi|payment|kharch|expense|plan)/],
    ['fitness', /(workout|diet|bmi|timer|progress|macro)/],
    ['operations', /(trainer|class|equipment|machine|store|supplement|pos)/],
    ['settings', /(setting|theme|backup|pin|role|dark|light|install)/]
  ];
  for (const [page, re] of navRules) {
    if (re.test(lower)) return { type: 'navigate', query: '', page };
  }

  return { type: 'unknown', query: raw, page: '' };
}

// ==================== 7. SMART FREEZE META (localStorage) ====================

const FREEZE_META_KEY = 'ironpulse_freeze_meta_v1';

export function loadFreezeMeta() {
  try {
    return JSON.parse(localStorage.getItem(FREEZE_META_KEY) || '{}') || {};
  } catch {
    return {};
  }
}

export function saveFreezeMeta(meta) {
  try {
    localStorage.setItem(FREEZE_META_KEY, JSON.stringify(meta || {}));
  } catch {
    // Ignore storage errors
  }
}
