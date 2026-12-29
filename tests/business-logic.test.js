import test from 'node:test';
import assert from 'node:assert/strict';
import {
  STARTER_AUTOMATION_RULES,
  addDaysISO,
  buildCampaignLogs,
  buildCsvString,
  buildRotatingQrPayload,
  buildUpiUri,
  buildWhatsAppUrl,
  calculateMetrics,
  calculateTrainerPayout,
  daysBetween,
  decodePortalPayload,
  deriveMemberStatus,
  evaluateAutomations,
  formatINR,
  isCollectedPayment,
  isCountablePayment,
  nextInvoiceNo,
  nextMemberCode,
  normalizeIndianPhone,
  parseAttendanceQr,
  qrSecondsRemaining,
  resolvePortalMode,
  toISTDateKey,
  todayISO
} from '../src/lib/automation.js';
import { buildSeedData } from '../src/lib/seedData.js';

test('addDaysISO and daysBetween are timezone-safe across months and years', () => {
  assert.equal(addDaysISO('2026-12-23', 0), '2026-12-23');
  assert.equal(addDaysISO('2026-12-23', 30), '2027-01-22');
  assert.equal(addDaysISO('2026-12-31', 1), '2027-01-01');
  assert.equal(addDaysISO('2024-02-28', 1), '2024-02-29');
  assert.equal(addDaysISO('2026-03-01', -1), '2026-02-28');
  assert.equal(daysBetween('2026-12-23', '2027-01-22'), 30);
  assert.equal(daysBetween('2027-01-22', '2026-12-23'), -30);
  assert.equal(daysBetween('', '2026-12-23'), 0);
});

test('nextInvoiceNo avoids length collisions and isolates by year', () => {
  assert.equal(nextInvoiceNo([], 2026), 'IP-2026-101');
  assert.equal(
    nextInvoiceNo([
      { invoiceNo: 'IP-2026-101' },
      { invoiceNo: 'IP-2026-105' },
      { invoiceNo: 'IP-2025-999' }
    ], 2026),
    'IP-2026-106'
  );
  assert.equal(
    nextInvoiceNo([{ invoiceNo: 'IP-2026-109' }, { invoiceNo: 'IP-2026-112' }], 2027),
    'IP-2027-101'
  );
});

test('nextMemberCode generates deterministic monotonic codes', () => {
  assert.equal(nextMemberCode([]), 'IP-1001');
  assert.equal(
    nextMemberCode([{ code: 'IP-1001' }, { code: 'IP-1025' }, { code: 'CUSTOM-7' }]),
    'IP-1026'
  );
  assert.equal(nextMemberCode([{ code: 'ip-1099' }]), 'IP-1100');
});

test('isCountablePayment excludes refunded payments', () => {
  assert.equal(isCountablePayment({ status: 'paid' }), true);
  assert.equal(isCountablePayment({ status: 'partial' }), true);
  assert.equal(isCountablePayment({ status: 'pending' }), true);
  assert.equal(isCountablePayment({ status: 'refunded' }), false);
  assert.equal(isCountablePayment(null), false);
});

test('calculateTrainerPayout uses commissionPct on actual PT revenue and falls back to plan rate', () => {
  const trainer = { id: 'tr-1', name: 'Arjun', salary: 30000, commissionPct: 20, ptClients: 4 };
  const plans = [{ id: 'plan-pt', category: 'pt', price: 10000 }];
  const members = [{ id: 'm1', trainerId: 'tr-1', trainerName: 'Arjun' }];

  const est = calculateTrainerPayout(trainer, { plans, members, payments: [] });
  assert.equal(est.source, 'estimated');
  assert.equal(est.commission, 8000); // 4 * 10000 * 20%
  assert.equal(est.total, 38000);

  const actual = calculateTrainerPayout(trainer, {
    plans,
    members,
    payments: [
      { memberId: 'm1', planId: 'plan-pt', planName: 'PT 12', baseAmount: 10000, discount: 1000, status: 'paid' },
      { memberId: 'm1', planId: 'plan-pt', planName: 'PT 12', baseAmount: 10000, discount: 0, status: 'refunded' }
    ]
  });
  assert.equal(actual.source, 'actual');
  assert.equal(actual.ptRevenue, 9000); // ignores refunded payment
  assert.equal(actual.commission, 1800); // 20% of 9000 taxable
  assert.equal(actual.total, 31800);
});

test('formatINR and phone/WhatsApp helpers format Indian values correctly', () => {
  assert.equal(formatINR(125000), '₹1,25,000');
  assert.equal(formatINR(0), '₹0');
  assert.equal(normalizeIndianPhone('98765 43210'), '919876543210');
  assert.equal(normalizeIndianPhone('09876543210'), '919876543210');
  assert.equal(normalizeIndianPhone('+91-9876543210'), '919876543210');
  assert.equal(normalizeIndianPhone(''), '');
  assert.equal(buildWhatsAppUrl('9876543210', 'Hi Rahul!'), 'https://wa.me/919876543210?text=Hi%20Rahul!');
  assert.equal(buildWhatsAppUrl('', 'Hi!'), 'https://wa.me/?text=Hi!');
  // 20:00 UTC is 01:30 AM next day in India (IST = UTC+05:30)
  assert.equal(todayISO(new Date('2026-12-26T20:00:00.000Z')), '2026-12-27');
  assert.equal(todayISO(new Date('2026-12-26T18:00:00.000Z')), '2026-12-26');
});

test('deriveMemberStatus handles frozen, overdue, expiring, and active states', () => {
  const today = '2026-12-25';
  assert.equal(deriveMemberStatus({ status: 'frozen', expiryDate: '2026-01-01' }, today), 'frozen');
  assert.equal(deriveMemberStatus({ status: 'active', expiryDate: '2026-12-24' }, today), 'overdue');
  assert.equal(deriveMemberStatus({ status: 'active', expiryDate: '2026-12-25' }, today), 'expiring');
  assert.equal(deriveMemberStatus({ status: 'active', expiryDate: '2027-01-01' }, today), 'expiring');
  assert.equal(deriveMemberStatus({ status: 'active', expiryDate: '2027-01-02' }, today), 'active');
});

test('calculateMetrics computes BMI, BMR, TDEE, and macros accurately', () => {
  const cut = calculateMetrics({ weightKg: 80, heightCm: 180, age: 30, gender: 'male', activity: 'moderate', goal: 'cut' });
  assert.equal(cut.bmi, 24.7);
  assert.equal(cut.bmiLabel, 'Normal');
  assert.equal(cut.bmr, 1780);
  assert.equal(cut.tdee, 2759);
  assert.equal(cut.targetCalories, 2309);
  assert.equal(cut.proteinG, 160);
  assert.ok(cut.carbsG >= 80);
});

test('buildUpiUri and portal token round-trip UTF-8 safely and reject invalid tokens', () => {
  const uri = buildUpiUri({ upiId: 'ironpulse@upi', payeeName: 'IronPulse Gym', amount: 2596, note: 'Fee', tr: 'IP-2026-101' });
  assert.ok(uri.startsWith('upi://pay?'));
  assert.ok(uri.includes('pa=ironpulse%40upi'));
  assert.ok(uri.includes('am=2596.00'));
  assert.ok(uri.includes('cu=INR'));
  assert.equal(buildUpiUri({ upiId: '' }), '');

  const payload = { gymName: 'IronPulse 💪', name: 'आरोही शर्मा', code: 'IP-1001', dueAmount: 1200 };
  const token = btoa(
    Array.from(new TextEncoder().encode(JSON.stringify(payload)), (b) => String.fromCharCode(b)).join('')
  )
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
  assert.deepEqual(decodePortalPayload(token), payload);
  assert.equal(decodePortalPayload('not-valid-base64!!!'), null);
  assert.equal(decodePortalPayload('a'.repeat(16001)), null);
});

test('evaluateAutomations enforces eligibility, auto-freeze, dedup, and minStock=0', () => {
  const today = todayISO();
  const rules = [
    { id: 'r-exp', name: 'Expiry', triggerType: 'expiry_before', daysThreshold: 3, channel: 'whatsapp', enabled: true, template: 'Hi {{name}} {{days}}d' },
    { id: 'r-ovd', name: 'AutoFreeze', triggerType: 'overdue_after', daysThreshold: 7, channel: 'freeze', enabled: true, template: 'Frozen {{name}}' },
    { id: 'r-stk', name: 'LowStock', triggerType: 'low_stock', daysThreshold: 5, channel: 'app', enabled: true, template: '{{item}}={{days}}' },
    { id: 'r-off', name: 'Disabled', triggerType: 'expiry_before', daysThreshold: 30, channel: 'whatsapp', enabled: false, template: 'Skip' }
  ];
  const members = [
    { id: 'm1', name: 'Expiring', code: 'IP-1', phone: '9800000001', expiryDate: addDaysISO(today, 2), status: 'active' },
    { id: 'm2', name: 'AlreadyFrozen', code: 'IP-2', phone: '9800000002', expiryDate: addDaysISO(today, -15), status: 'frozen' },
    { id: 'm3', name: 'Overdue', code: 'IP-3', phone: '9800000003', expiryDate: addDaysISO(today, -10), status: 'active' },
    { id: 'm4', name: 'Active', code: 'IP-4', phone: '9800000004', expiryDate: addDaysISO(today, 20), status: 'active' }
  ];
  const products = [
    { id: 'p1', name: 'AlertOff', stock: 2, minStock: 0, price: 100 },
    { id: 'p2', name: 'ZeroOut', stock: 0, minStock: 0, price: 100 }
  ];

  const firstRun = evaluateAutomations({ gym: { name: 'Gym', phone: '9999999999' }, members, products, rules, existingLogs: [] });
  assert.deepEqual(firstRun.membersToFreeze, ['m3']);
  assert.equal(firstRun.generatedLogs.filter((l) => l.ruleId === 'r-exp').length, 1);
  assert.equal(firstRun.generatedLogs.filter((l) => l.ruleId === 'r-ovd').length, 1);
  assert.equal(firstRun.generatedLogs.filter((l) => l.ruleId === 'r-off').length, 0);
  // minStock === 0 must be respected via nullish coalescing (stock 2 should NOT alert, stock 0 SHOULD alert)
  const stockLogs = firstRun.generatedLogs.filter((l) => l.ruleId === 'r-stk');
  assert.equal(stockLogs.length, 1);
  assert.equal(stockLogs[0].targetId, 'p2');

  // Same-day deduplication
  const secondRun = evaluateAutomations({ gym: { name: 'Gym', phone: '9999999999' }, members, products, rules, existingLogs: firstRun.generatedLogs });
  assert.equal(secondRun.generatedLogs.length, 0);
});

test('buildCampaignLogs skips phoneless recipients and caps message length at 1200', () => {
  const logs = buildCampaignLogs({
    campaignName: 'Diwali Offer',
    gymName: 'IronPulse',
    template: 'X'.repeat(1500),
    recipients: [
      { id: '1', name: 'With Phone', phone: '9811111111' },
      { id: '2', name: 'No Phone', phone: '' }
    ]
  });
  assert.equal(logs.length, 1);
  assert.equal(logs[0].message.length, 1200);
  assert.equal(logs[0].status, 'queued');
  assert.equal(logs[0].sentAt, '');

  const blankLogs = buildCampaignLogs({
    campaignName: 'Empty',
    gymName: 'IronPulse',
    template: '   {{days}}   ',
    recipients: [{ id: '1', name: 'Test', phone: '9811111111' }]
  });
  assert.equal(blankLogs.length, 0);
});

test('buildSeedData maintains valid GST math, GSTIN/currency formats, and non-future UTC timestamps', () => {
  const seed = buildSeedData();
  const utcRe = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;
  const nowMs = Date.now() + 2000;
  assert.match(seed.gym.gstin, /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/);
  assert.match(seed.gym.currency, /^[A-Z]{3}$/);
  for (const p of seed.payments) {
    const taxable = Math.max(0, Number(p.baseAmount || 0) - Number(p.discount || 0));
    const expectedGst = (taxable * Number(p.gstRate || 0)) / 100;
    assert.ok(Math.abs(Number(p.gstAmount || 0) - expectedGst) <= 0.51, `GST mismatch on ${p.invoiceNo}`);
    assert.ok(Math.abs(Number(p.totalAmount || 0) - (taxable + Number(p.gstAmount || 0))) <= 0.01, `Total mismatch on ${p.invoiceNo}`);
  }
  for (const a of seed.attendance) {
    assert.match(a.checkInAt, utcRe);
    assert.ok(Date.parse(a.checkInAt) <= nowMs, `Future checkInAt on ${a.id}`);
    if (a.checkOutAt) {
      assert.match(a.checkOutAt, utcRe);
      assert.ok(Date.parse(a.checkOutAt) <= nowMs, `Future checkOutAt on ${a.id}`);
      assert.ok(a.checkOutAt >= a.checkInAt);
      assert.equal(a.gateResult, 'allowed');
    }
  }
  for (const l of seed.automationLogs) {
    assert.match(l.triggeredAt, utcRe);
    assert.ok(Date.parse(l.triggeredAt) <= nowMs, `Future triggeredAt on ${l.id}`);
  }
});

test('buildCsvString neutralizes formula injection and preserves union of row headers', () => {
  assert.equal(buildCsvString([]), '');
  assert.equal(buildCsvString(null), '');

  const csv = buildCsvString([
    { name: 'Rahul', note: '=CMD("calc")' },
    { name: '+919876543210', note: '-200', extra: '@admin' },
    { name: 'Aarti, "Pro"', note: '\tSUM(A1)' }
  ]);
  const lines = csv.split('\n');
  assert.equal(lines[0], 'name,note,extra');
  assert.equal(lines[1], 'Rahul,"\'=CMD(""calc"")",');
  assert.equal(lines[2], "'+919876543210,'-200,'@admin");
  assert.equal(lines[3], '"Aarti, ""Pro""",\'\tSUM(A1),');
});

test('toISTDateKey converts UTC timestamps to IST date while preserving plain YYYY-MM-DD', () => {
  assert.equal(toISTDateKey('2026-12-26T20:00:00.000Z'), '2026-12-27');
  assert.equal(toISTDateKey('2026-12-26T18:29:59.000Z'), '2026-12-26');
  assert.equal(toISTDateKey('2026-12-26T18:30:00.000Z'), '2026-12-27');
  assert.equal(toISTDateKey('2026-12-25'), '2026-12-25');
  assert.equal(toISTDateKey(''), '');
  assert.equal(toISTDateKey(null), '');
  assert.equal(toISTDateKey(new Date('2026-12-26T20:00:00.000Z')), '2026-12-27');
});

test('isCollectedPayment counts only paid/partial and STARTER_AUTOMATION_RULES are valid', () => {
  assert.equal(isCollectedPayment({ status: 'paid' }), true);
  assert.equal(isCollectedPayment({ status: 'partial' }), true);
  assert.equal(isCollectedPayment({ status: 'pending' }), false);
  assert.equal(isCollectedPayment({ status: 'refunded' }), false);
  assert.equal(isCollectedPayment(null), false);

  assert.ok(Array.isArray(STARTER_AUTOMATION_RULES) && STARTER_AUTOMATION_RULES.length >= 4);
  const allowedTriggers = new Set([
    'expiry_before', 'overdue_after', 'inactive_days', 'birthday',
    'welcome', 'lead_followup', 'low_stock', 'equipment_service', 'trainer_payout'
  ]);
  for (const r of STARTER_AUTOMATION_RULES) {
    assert.ok(r.name && r.name.length <= 140);
    assert.ok(allowedTriggers.has(r.triggerType));
    assert.equal(r.channel, 'whatsapp');
    assert.equal(r.enabled, true);
    assert.ok(r.template && r.template.length <= 1000);
  }
});

test('parseAttendanceQr handles static cards and rejects stale rotating QRs while buildRotatingQrPayload matches server HMAC', async () => {
  const { deriveMemberQrKey, verifyRotatingQr } = await import('../server-utils.js');
  const now = 1_800_000_000_000;
  const serverSecret = 'shared-qr-secret';
  const qrKey = deriveMemberQrKey('mem-42', serverSecret);

  const clientToken = await buildRotatingQrPayload('ip-1042', 'mem-42', qrKey, now, 60);
  const parsed = parseAttendanceQr(clientToken, now, 60);
  assert.equal(parsed.dynamic, true);
  assert.equal(parsed.expired, false);
  assert.equal(parsed.cleaned, 'IP-1042');

  // Exact cryptographic interop with server verification!
  assert.equal(verifyRotatingQr(clientToken, serverSecret, now, 60).ok, true);

  // Stale screenshot rejected
  const stale = parseAttendanceQr(clientToken, now + 180_000, 60);
  assert.equal(stale.dynamic, true);
  assert.equal(stale.expired, true);

  // Legacy printed ID card still parses cleanly
  const legacy = parseAttendanceQr('IRONPULSE:IP-1042:mem-42', now, 60);
  assert.equal(legacy.dynamic, false);
  assert.equal(legacy.expired, false);
  assert.equal(legacy.cleaned, 'IP-1042');

  const rem = qrSecondsRemaining(now, 60);
  assert.ok(rem >= 1 && rem <= 60);
});

test('resolvePortalMode keeps Owner and Member portals strictly isolated', () => {
  // Explicit ?mode=member wins even if Owner is already logged in
  assert.equal(resolvePortalMode({ search: '?mode=member', hasOwner: true, hasMember: false }), 'member');
  assert.equal(resolvePortalMode({ search: '?mode=member', gateMode: 'owner', hasOwner: true, hasMember: true }), 'member');

  // Explicit ?mode=owner wins even if Member session is saved
  assert.equal(resolvePortalMode({ search: '?mode=owner', hasOwner: false, hasMember: true }), 'owner');
  assert.equal(resolvePortalMode({ search: '?mode=owner', gateMode: 'member', hasOwner: true, hasMember: true }), 'owner');

  // Explicit ?tab= shortcut opens Owner Command Center
  assert.equal(resolvePortalMode({ search: '?tab=attendance', hasOwner: true, hasMember: true }), 'owner');

  // Bare / falls back to active session (Owner first, then Member, else Owner gate)
  assert.equal(resolvePortalMode({ search: '', hasOwner: true, hasMember: true }), 'owner');
  assert.equal(resolvePortalMode({ search: '', hasOwner: false, hasMember: true }), 'member');
  assert.equal(resolvePortalMode({ search: '', hasOwner: false, hasMember: false }), 'owner');
});

