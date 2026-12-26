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
    : new Date().toISOString().slice(0, 10);
  const dt = new Date(`${base}T00:00:00.000Z`);
  dt.setUTCDate(dt.getUTCDate() + Math.max(0, Number(days) || 0));
  return dt.toISOString().slice(0, 10);
}
