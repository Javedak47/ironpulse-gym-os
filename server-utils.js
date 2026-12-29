import crypto from 'node:crypto';

export function safeEqual(a, b) {
  const bufA = Buffer.from(String(a || ''), 'utf8');
  const bufB = Buffer.from(String(b || ''), 'utf8');
  if (bufA.length === 0 || bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

/**
 * Verifies Meta WhatsApp Cloud API `X-Hub-Signature-256` header (`sha256=<hex>`).
 */
export function verifyMetaSignature(rawBody, signatureHeader, appSecret) {
  if (!appSecret || !signatureHeader || !rawBody) return false;
  const sig = String(signatureHeader).trim();
  if (!sig.startsWith('sha256=')) return false;
  const expected = `sha256=${crypto.createHmac('sha256', appSecret).update(rawBody).digest('hex')}`;
  return safeEqual(sig, expected);
}

/**
 * Verifies Razorpay Webhook `X-Razorpay-Signature` header (`<hex>`).
 */
export function verifyRazorpaySignature(rawBody, signatureHeader, webhookSecret) {
  if (!webhookSecret || !signatureHeader || !rawBody) return false;
  const sig = String(signatureHeader).trim();
  const expected = crypto.createHmac('sha256', webhookSecret).update(rawBody).digest('hex');
  return safeEqual(sig, expected);
}

/**
 * Builds Android Digital Asset Links JSON for TWA `.apk` full-screen verification.
 */
export function buildAssetLinksJson(packageName, sha256List) {
  const pkg = String(packageName || '').trim();
  const fps = Array.isArray(sha256List)
    ? sha256List.map((s) => String(s || '').trim().toUpperCase()).filter(Boolean)
    : String(sha256List || '')
        .split(',')
        .map((s) => s.trim().toUpperCase())
        .filter(Boolean);
  if (!pkg || !fps.length) return [];
  return [
    {
      relation: ['delegate_permission/common.handle_all_urls'],
      target: {
        namespace: 'android_app',
        package_name: pkg,
        sha256_cert_fingerprints: fps
      }
    }
  ];
}

export function normalizeWaRecipient(phone) {
  const digits = String(phone || '').replace(/\D/g, '');
  if (digits.length === 10) return `91${digits}`;
  if (digits.length === 11 && digits.startsWith('0')) return `91${digits.slice(1)}`;
  if (digits.length >= 11 && digits.length <= 15) return digits;
  return '';
}

export function addDaysIsoServer(isoDate, days) {
  const base = /^\d{4}-\d{2}-\d{2}$/.test(String(isoDate || ''))
    ? String(isoDate)
    : todayIsoIST();
  const dt = new Date(`${base}T00:00:00.000Z`);
  dt.setUTCDate(dt.getUTCDate() + Math.max(0, Number(days) || 0));
  return dt.toISOString().slice(0, 10);
}

export function phoneKey10Server(phone) {
  const digits = String(phone || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.length === 12 && digits.startsWith('91')) return digits.slice(2);
  if (digits.length === 11 && digits.startsWith('0')) return digits.slice(1);
  if (digits.length > 10 && digits.startsWith('91')) return digits.slice(-10);
  return digits;
}

/**
 * Creates an HMAC-SHA256 signed stateless session token for authenticated gym members.
 */
export function signMemberToken(payload, secret, ttlSec = 86400) {
  if (!secret || !payload?.memberId || !payload?.ownerId) return '';
  const body = {
    memberId: String(payload.memberId),
    ownerId: String(payload.ownerId),
    code: String(payload.code || ''),
    exp: Math.floor(Date.now() / 1000) + Math.max(60, Number(ttlSec) || 86400)
  };
  const encoded = Buffer.from(JSON.stringify(body), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', secret).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifyMemberToken(token, secret) {
  if (!token || !secret) return null;
  const parts = String(token).split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  if (!encoded || !sig) return null;
  const expected = crypto.createHmac('sha256', secret).update(encoded).digest('base64url');
  if (!safeEqual(sig, expected)) return null;
  try {
    const data = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8'));
    if (!data?.memberId || !data?.ownerId || !data?.exp) return null;
    if (Math.floor(Date.now() / 1000) > Number(data.exp)) return null;
    return data;
  } catch {
    return null;
  }
}

export function todayIsoIST(date = new Date()) {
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

export function toIstDateKey(value) {
  if (!value) return '';
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? '' : todayIsoIST(value);
  }
  const str = String(value).trim();
  if (!str) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(str)) return str;
  const parsed = new Date(str);
  if (Number.isNaN(parsed.getTime())) return str.slice(0, 10);
  return todayIsoIST(parsed);
}

export function deriveMemberStatusServer(member, today = todayIsoIST()) {
  if (!member) return 'active';
  if (member.status === 'frozen') return 'frozen';
  if (!member.expiryDate) return member.status || 'active';
  const a = new Date(`${String(today).slice(0, 10)}T00:00:00.000Z`).getTime();
  const b = new Date(`${String(member.expiryDate).slice(0, 10)}T00:00:00.000Z`).getTime();
  if (!Number.isFinite(a) || !Number.isFinite(b)) return member.status || 'active';
  const daysLeft = Math.round((b - a) / 86400000);
  if (daysLeft < 0) return 'overdue';
  if (daysLeft <= 7) return 'expiring';
  return 'active';
}

/**
 * Picks a member's own assigned workout/diet plan first, then an unassigned general template.
 * Never returns another named member's personal plan.
 */
export function pickAssignedPlan(plans = [], memberName = '', memberCode = '') {
  const nameLower = String(memberName || '').trim().toLowerCase();
  const firstLower = nameLower.split(' ')[0] || '';
  const codeLower = String(memberCode || '').trim().toLowerCase();
  const list = Array.isArray(plans) ? plans.filter(Boolean) : [];

  const exact = list.find((p) => {
    const target = String(p.assignedTo || '').trim().toLowerCase();
    if (!target) return false;
    return (
      (codeLower && target.includes(codeLower)) ||
      (nameLower && target.includes(nameLower)) ||
      (firstLower.length >= 3 && target.split(/[\s,;/|]+/).includes(firstLower))
    );
  });
  if (exact) return exact;

  // Safe fallback: only unassigned/general templates
  return list.find((p) => !String(p.assignedTo || '').trim()) || null;
}

/**
 * Normalizes an Indian mobile number (10 digits, 0-prefixed, 91-prefixed, or +91) to E.164 (+91XXXXXXXXXX).
 */
export function normalizeE164India(rawPhone) {
  const digits = String(rawPhone || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.length === 10) return `+91${digits}`;
  if (digits.length === 11 && digits.startsWith('0')) return `+91${digits.slice(1)}`;
  if (digits.length === 12 && digits.startsWith('91')) return `+${digits}`;
  if (digits.length >= 11 && digits.length <= 15 && String(rawPhone || '').trim().startsWith('+')) {
    return `+${digits}`;
  }
  return '';
}

export function maskIndianPhone(rawPhone) {
  const key = phoneKey10Server(rawPhone);
  if (key.length < 4) return 'your phone';
  return `+91 ••••••${key.slice(-4)}`;
}

export function generateNumericOtp(digits = 6) {
  const len = Math.max(4, Math.min(8, Math.floor(Number(digits) || 6)));
  const max = 10 ** len;
  return String(crypto.randomInt(0, max)).padStart(len, '0');
}

export function hashOtpCode(code, salt, secret) {
  if (!code || !salt || !secret) return '';
  return crypto.createHmac('sha256', String(secret)).update(`${salt}:${String(code).trim()}`).digest('hex');
}

export function verifyOtpHash(code, salt, expectedHash, secret) {
  const actual = hashOtpCode(code, salt, secret);
  if (!actual || !expectedHash) return false;
  return safeEqual(actual, expectedHash);
}

/**
 * Generates and verifies 60-second rotating anti-screenshot Entry QR payloads.
 * Format: IRONPULSE:<CODE>:<MEMBER_ID>:T<bucket>:<sig10>
 */
export function qrWindowBucket(nowMs = Date.now(), stepSec = 60) {
  return Math.floor(nowMs / (Math.max(15, Number(stepSec) || 60) * 1000));
}

export function deriveMemberQrKey(memberId, secret) {
  if (!memberId || !secret) return '';
  return crypto.createHmac('sha256', String(secret)).update(`qr:${memberId}`).digest('hex');
}

export function signRotatingQr(code, memberId, secret, nowMs = Date.now(), stepSec = 60) {
  const cleanCode = String(code || '').trim().toUpperCase();
  const cleanId = String(memberId || '').trim();
  const bucket = qrWindowBucket(nowMs, stepSec);
  const key = deriveMemberQrKey(cleanId, secret);
  const sig = crypto
    .createHmac('sha256', key || String(secret || 'ip'))
    .update(`${cleanCode}:${cleanId}:${bucket}`)
    .digest('hex')
    .slice(0, 10)
    .toUpperCase();
  return {
    token: `IRONPULSE:${cleanCode}:${cleanId}:T${bucket}:${sig}`,
    bucket,
    expiresInSec: stepSec - Math.floor((nowMs / 1000) % stepSec)
  };
}

export function verifyRotatingQr(rawQr, secret, nowMs = Date.now(), stepSec = 60) {
  const m = /^IRONPULSE:([^:]+):([^:]+):T(\d+):([A-F0-9]{8,16})$/i.exec(String(rawQr || '').trim());
  if (!m) return { ok: false, dynamic: false, reason: 'not_dynamic' };
  const [, code, memberId, bucketStr, sig] = m;
  const bucket = Number(bucketStr);
  const nowBucket = qrWindowBucket(nowMs, stepSec);
  if (!Number.isFinite(bucket) || Math.abs(nowBucket - bucket) > 1) {
    return { ok: false, dynamic: true, expired: true, code: code.toUpperCase(), memberId, reason: 'expired' };
  }
  const key = deriveMemberQrKey(memberId, secret);
  const expected = crypto
    .createHmac('sha256', key || String(secret || 'ip'))
    .update(`${code.toUpperCase()}:${memberId}:${bucket}`)
    .digest('hex')
    .slice(0, 10)
    .toUpperCase();
  if (!safeEqual(sig.toUpperCase(), expected)) {
    return { ok: false, dynamic: true, expired: false, code: code.toUpperCase(), memberId, reason: 'invalid_sig' };
  }
  return { ok: true, dynamic: true, code: code.toUpperCase(), memberId, bucket };
}


