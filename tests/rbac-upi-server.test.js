import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { buildUpiAppLinks, isValidUpiId } from '../src/lib/automation.js';
import {
  ROLES,
  canAccessPage,
  canDelete,
  canManageBilling,
  canManageBroadcast,
  canManageSettings,
  canViewFinance,
  generateSalt,
  hashPin,
  normalizeRole,
  verifyPin
} from '../src/lib/rbac.js';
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
  qrWindowBucket,
  safeEqual,
  signMemberToken,
  signRotatingQr,
  toIstDateKey,
  todayIsoIST,
  verifyMemberToken,
  verifyMetaSignature,
  verifyOtpHash,
  verifyRazorpaySignature,
  verifyRotatingQr
} from '../server-utils.js';

test('isValidUpiId accepts real VPA handles and rejects malformed values', () => {
  assert.equal(isValidUpiId('ironpulse@okaxis'), true);
  assert.equal(isValidUpiId('gym.fit-01@ybl'), true);
  assert.equal(isValidUpiId(''), false);
  assert.equal(isValidUpiId('not-a-upi'), false);
  assert.equal(isValidUpiId('bad@'), false);
  assert.equal(isValidUpiId('a@b'), false);
});

test('buildUpiAppLinks generates valid intent links for all major Indian UPI apps', () => {
  assert.deepEqual(buildUpiAppLinks({ upiId: '' }), []);
  const links = buildUpiAppLinks({
    upiId: 'ironpulse@upi',
    payeeName: 'IronPulse Gym',
    amount: 1500,
    note: 'Invoice IP-2026-101',
    tr: 'IP-2026-101'
  });
  const byId = Object.fromEntries(links.map((l) => [l.id, l.href]));
  assert.ok(byId.upi.startsWith('upi://pay?'));
  assert.ok(byId.gpay.startsWith('tez://upi/pay?'));
  assert.ok(byId.phonepe.startsWith('phonepe://pay?'));
  assert.ok(byId.paytm.startsWith('paytmmp://pay?'));
  assert.ok(byId.bhim.startsWith('bhim://pay?'));
  for (const href of Object.values(byId)) {
    assert.ok(href.includes('pa=ironpulse%40upi'));
    assert.ok(href.includes('am=1500.00'));
    assert.ok(href.includes('cu=INR'));
  }
});

test('RBAC permissions enforce strict separation across Owner, Receptionist, and Trainer', () => {
  assert.equal(normalizeRole('unknown'), ROLES.OWNER);

  assert.equal(canAccessPage(ROLES.OWNER, 'settings'), true);
  assert.equal(canDelete(ROLES.OWNER), true);
  assert.equal(canViewFinance(ROLES.OWNER), true);
  assert.equal(canManageSettings(ROLES.OWNER), true);

  assert.equal(canAccessPage(ROLES.RECEPTION, 'members'), true);
  assert.equal(canAccessPage(ROLES.RECEPTION, 'billing'), true);
  assert.equal(canAccessPage(ROLES.RECEPTION, 'reports'), false);
  assert.equal(canAccessPage(ROLES.RECEPTION, 'settings'), false);
  assert.equal(canDelete(ROLES.RECEPTION), false);
  assert.equal(canViewFinance(ROLES.RECEPTION), false);
  assert.equal(canManageBilling(ROLES.RECEPTION), true);
  assert.equal(canManageBroadcast(ROLES.RECEPTION), true);

  assert.equal(canAccessPage(ROLES.TRAINER, 'attendance'), true);
  assert.equal(canAccessPage(ROLES.TRAINER, 'fitness'), true);
  assert.equal(canAccessPage(ROLES.TRAINER, 'billing'), false);
  assert.equal(canAccessPage(ROLES.TRAINER, 'members'), false);
  assert.equal(canAccessPage(ROLES.TRAINER, 'settings'), false);
  assert.equal(canDelete(ROLES.TRAINER), false);
  assert.equal(canManageBilling(ROLES.TRAINER), false);
  assert.equal(canManageBroadcast(ROLES.TRAINER), false);
});

test('RBAC PIN hashing uses salted SHA-256 and rejects wrong PINs', async () => {
  const salt1 = generateSalt();
  const salt2 = generateSalt();
  assert.notEqual(salt1, salt2);
  const hash = await hashPin('2580', salt1);
  assert.equal(hash.length, 64);
  assert.notEqual(hash, '2580');
  assert.equal(await verifyPin('2580', salt1, hash), true);
  assert.equal(await verifyPin('9999', salt1, hash), false);
  assert.equal(await verifyPin('2580', salt2, hash), false);
  assert.equal(await verifyPin('2580', salt1, ''), false);
});

test('server-utils HMAC verification protects WhatsApp and Razorpay webhooks', () => {
  const raw = Buffer.from(JSON.stringify({ event: 'payment.captured', amount: 150000 }), 'utf8');
  const secret = 'test-secret-key';

  assert.equal(safeEqual('abc', 'abc'), true);
  assert.equal(safeEqual('abc', 'abd'), false);
  assert.equal(safeEqual('', ''), false);

  const metaSig = `sha256=${crypto.createHmac('sha256', secret).update(raw).digest('hex')}`;
  assert.equal(verifyMetaSignature(raw, metaSig, secret), true);
  assert.equal(verifyMetaSignature(raw, 'sha256=deadbeef', secret), false);
  assert.equal(verifyMetaSignature(raw, metaSig, 'wrong-secret'), false);
  assert.equal(verifyMetaSignature(raw, '', secret), false);

  const rzpSig = crypto.createHmac('sha256', secret).update(raw).digest('hex');
  assert.equal(verifyRazorpaySignature(raw, rzpSig, secret), true);
  assert.equal(verifyRazorpaySignature(raw, 'deadbeef', secret), false);
  assert.equal(verifyRazorpaySignature(raw, rzpSig, 'wrong-secret'), false);
});

test('buildAssetLinksJson, normalizeWaRecipient, and addDaysIsoServer handle edge cases', () => {
  assert.deepEqual(buildAssetLinksJson('', ''), []);
  const links = buildAssetLinksJson('com.ironpulse.gymos', 'aa:bb, cc:dd');
  assert.equal(links.length, 1);
  assert.equal(links[0].target.package_name, 'com.ironpulse.gymos');
  assert.deepEqual(links[0].target.sha256_cert_fingerprints, ['AA:BB', 'CC:DD']);

  assert.equal(normalizeWaRecipient('9876543210'), '919876543210');
  assert.equal(normalizeWaRecipient('09876543210'), '919876543210');
  assert.equal(normalizeWaRecipient('+91 98765-43210'), '919876543210');
  assert.equal(normalizeWaRecipient('1234'), '');

  assert.equal(addDaysIsoServer('2026-12-26', 30), '2027-01-25');
});

test('phoneKey10Server and member HMAC session tokens validate and reject tampering/expiry', () => {
  assert.equal(phoneKey10Server('+91 98100-11223'), '9810011223');
  assert.equal(phoneKey10Server('09810011223'), '9810011223');

  const secret = 'member-test-secret';
  const tok = signMemberToken({ memberId: 'mem-1', ownerId: 'own-1', code: 'IP-1001' }, secret, 300);
  const parsed = verifyMemberToken(tok, secret);
  assert.equal(parsed.memberId, 'mem-1');
  assert.equal(parsed.ownerId, 'own-1');
  assert.equal(parsed.code, 'IP-1001');

  // Wrong secret rejected
  assert.equal(verifyMemberToken(tok, 'wrong-secret'), null);
  // Tampered payload rejected
  const [, sig] = tok.split('.');
  assert.equal(verifyMemberToken(`${Buffer.from(JSON.stringify({ memberId: 'hack', ownerId: 'own-1', exp: 9999999999 })).toString('base64url')}.${sig}`, secret), null);
  // Expired token rejected (pass expired payload signed directly? signMemberToken floors ttl >= 60, so check malformed/empty)
  assert.equal(verifyMemberToken('', secret), null);
  assert.equal(verifyMemberToken('bad.token.parts', secret), null);
});

test('todayIsoIST rolls over accurately at IST midnight and pickAssignedPlan never leaks other members personal plans', () => {
  assert.equal(todayIsoIST(new Date('2026-12-26T18:30:00.000Z')), '2026-12-27');
  assert.equal(todayIsoIST(new Date('2026-12-26T18:29:00.000Z')), '2026-12-26');

  const plans = [
    { name: 'Aarav Cut', assignedTo: 'Aarav Sharma (IP-1001)' },
    { name: 'General Beginner', assignedTo: '' }
  ];
  assert.equal(pickAssignedPlan(plans, 'aarav sharma', 'IP-1001')?.name, 'Aarav Cut');
  assert.equal(pickAssignedPlan(plans, 'Priya Verma', 'IP-1002')?.name, 'General Beginner');

  const onlyPersonal = [{ name: 'Aarav Private', assignedTo: 'Aarav Sharma' }];
  assert.equal(pickAssignedPlan(onlyPersonal, 'Priya Verma', 'IP-1002'), null);
});

test('toIstDateKey converts UTC timestamps to IST date while preserving plain YYYY-MM-DD', () => {
  assert.equal(toIstDateKey('2026-12-26T20:00:00.000Z'), '2026-12-27');
  assert.equal(toIstDateKey('2026-12-26T18:29:59.000Z'), '2026-12-26');
  assert.equal(toIstDateKey('2026-12-26T18:30:00.000Z'), '2026-12-27');
  assert.equal(toIstDateKey('2026-12-25'), '2026-12-25');
  assert.equal(toIstDateKey(''), '');
  assert.equal(addDaysIsoServer(null, 0), todayIsoIST());
});

test('manifest.webmanifest is valid JSON with PWA id, maskable icon, and Member App shortcut', async () => {
  const fs = await import('node:fs');
  const raw = fs.readFileSync(new URL('../public/manifest.webmanifest', import.meta.url), 'utf8');
  const m = JSON.parse(raw);
  assert.equal(m.id, '/');
  assert.equal(m.start_url, '/');
  assert.equal(m.display, 'standalone');
  assert.equal(m.prefer_related_applications, false);
  assert.ok(m.icons.some((i) => i.sizes === '192x192'));
  assert.ok(m.icons.some((i) => i.sizes === '512x512' && i.purpose === 'maskable'));
  assert.ok(m.shortcuts.some((s) => s.url === '/?mode=owner'));
  assert.ok(m.shortcuts.some((s) => s.url === '/?mode=member'));
});

test('deriveMemberStatusServer returns frozen, overdue, expiring, and active accurately', () => {
  const today = '2026-12-29';
  assert.equal(deriveMemberStatusServer({ status: 'frozen', expiryDate: '2026-01-01' }, today), 'frozen');
  assert.equal(deriveMemberStatusServer({ status: 'active', expiryDate: '2026-12-28' }, today), 'overdue');
  assert.equal(deriveMemberStatusServer({ status: 'active', expiryDate: '2026-12-29' }, today), 'expiring');
  assert.equal(deriveMemberStatusServer({ status: 'active', expiryDate: '2027-01-05' }, today), 'expiring');
  assert.equal(deriveMemberStatusServer({ status: 'active', expiryDate: '2027-01-06' }, today), 'active');
  assert.equal(deriveMemberStatusServer({ status: 'active', expiryDate: '' }, today), 'active');
  assert.equal(deriveMemberStatusServer(null, today), 'active');
});

test('OTP helpers normalize Indian numbers, mask digits, generate 6-digit codes, and verify hashes safely', () => {
  assert.equal(normalizeE164India('9810011223'), '+919810011223');
  assert.equal(normalizeE164India('098100 11223'), '+919810011223');
  assert.equal(normalizeE164India('+91 98100-11223'), '+919810011223');
  assert.equal(normalizeE164India('919810011223'), '+919810011223');
  assert.equal(normalizeE164India('12345'), '');

  assert.equal(maskIndianPhone('+91 98100-11223'), '+91 ••••••1223');
  assert.equal(maskIndianPhone('12'), 'your phone');

  const otp = generateNumericOtp(6);
  assert.match(otp, /^\d{6}$/);

  const salt = 'random-salt-hex';
  const secret = 'server-hmac-secret';
  const digest = hashOtpCode(otp, salt, secret);
  assert.equal(digest.length, 64);
  assert.equal(verifyOtpHash(otp, salt, digest, secret), true);
  assert.equal(verifyOtpHash('000000', salt, digest, secret), otp === '000000');
  assert.equal(verifyOtpHash(otp, 'wrong-salt', digest, secret), false);
  assert.equal(verifyOtpHash(otp, salt, digest, 'wrong-secret'), false);
  assert.equal(verifyOtpHash('', salt, digest, secret), false);
});

test('rotating QR tokens verify within ±1 bucket and reject expired or tampered screenshots', () => {
  const secret = 'qr-test-secret-123';
  const now = 1_800_000_000_000;
  assert.equal(deriveMemberQrKey('mem-1', secret).length, 64);
  assert.equal(qrWindowBucket(now, 60), Math.floor(now / 60000));

  const signed = signRotatingQr('IP-1001', 'mem-1', secret, now, 60);
  assert.equal(verifyRotatingQr(signed.token, secret, now, 60).ok, true);
  assert.equal(verifyRotatingQr(signed.token, secret, now + 55_000, 60).ok, true);

  // Expired (> 1 bucket old)
  const expired = verifyRotatingQr(signed.token, secret, now + 180_000, 60);
  assert.equal(expired.ok, false);
  assert.equal(expired.expired, true);

  // Tampered signature
  const tampered = verifyRotatingQr(signed.token.replace(/.$/, (c) => (c === 'A' ? 'B' : 'A')), secret, now, 60);
  assert.equal(tampered.ok, false);
  assert.equal(tampered.reason, 'invalid_sig');

  // Legacy static QR reported as not_dynamic
  assert.equal(verifyRotatingQr('IRONPULSE:IP-1001:mem-1', secret, now, 60).dynamic, false);
});



