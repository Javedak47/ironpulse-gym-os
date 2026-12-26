import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildGstr1Summary,
  buildGymBackupJson,
  computeLockerGrid,
  normalizeLockerCode,
  parseCsvLine,
  parseGymBackupJson,
  parseMembersCsv,
  parseVoiceCommand,
  predictChurnRisk
} from '../src/lib/proTools.js';

test('parseCsvLine and parseMembersCsv enforce duplicate phone shield and aliases', () => {
  assert.deepEqual(parseCsvLine('"Aarti, Pro",9811100001,"Monthly"'), ['Aarti, Pro', '9811100001', 'Monthly']);

  const csv = [
    'Full Name,Mobile,Package,Locker,Fee,Paid',
    'New Member,9810011223,Monthly,12,2200,1500',
    'Dup Existing,+91 98000-00001,Monthly,,2200,2200',
    'Dup In File,09810011223,Monthly,,2200,2200',
    'Bad Row,,Monthly,,2200,2200'
  ].join('\n');

  const res = parseMembersCsv(csv, {
    existingMembers: [{ id: 'm1', phone: '9800000001' }],
    plans: [{ id: 'p1', name: 'Monthly Strength', durationDays: 30, price: 2200 }],
    today: '2026-12-26'
  });

  assert.equal(res.error, '');
  assert.equal(res.valid.length, 1);
  assert.equal(res.valid[0].name, 'New Member');
  assert.equal(res.valid[0].paidAmount, 1500);
  assert.equal(res.valid[0].dueAmount, 700);
  assert.equal(res.valid[0].planId, 'p1');
  assert.equal(res.skippedDuplicates.length, 2);
  assert.equal(res.invalidRows.length, 1);
});

test('buildGymBackupJson and parseGymBackupJson round-trip and reject bad schemas', () => {
  const json = buildGymBackupJson({
    gym: { name: 'IronPulse Studio' },
    data: { members: [{ id: 'm1' }], plans: [{ id: 'p1' }, { id: 'p2' }] }
  });
  const ok = parseGymBackupJson(json);
  assert.equal(ok.ok, true);
  assert.deepEqual(ok.counts, { members: 1, plans: 2 });

  const bad = parseGymBackupJson(JSON.stringify({ schema: 'wrong' }));
  assert.equal(bad.ok, false);
  assert.equal(parseGymBackupJson('{broken').ok, false);
});

test('buildGstr1Summary computes Indian FY quarters and excludes refunded invoices', () => {
  const summary = buildGstr1Summary([
    { status: 'paid', paidDate: '2026-04-10', baseAmount: 1000, discount: 0, gstAmount: 180, totalAmount: 1180 },
    { status: 'partial', paidDate: '2026-12-20', baseAmount: 2000, discount: 200, gstAmount: 324, totalAmount: 2124 },
    { status: 'refunded', paidDate: '2026-12-21', baseAmount: 5000, discount: 0, gstAmount: 900, totalAmount: 5900 }
  ]);
  assert.equal(summary.totals.invoiceCount, 2);
  assert.equal(summary.totals.refundedCount, 1);
  assert.equal(summary.totals.taxable, 2800);
  assert.equal(summary.totals.gst, 504);
  assert.equal(summary.totals.cgst, 252);
  assert.equal(summary.totals.sgst, 252);
  assert.equal(summary.quarterly.length, 2);
  assert.ok(summary.quarterly.some((q) => q.period.includes('Q1 (Apr-Jun)')));
  assert.ok(summary.quarterly.some((q) => q.period.includes('Q3 (Oct-Dec)')));
});

test('normalizeLockerCode and computeLockerGrid detect occupied, free, and duplicate conflicts', () => {
  assert.equal(normalizeLockerCode('5'), 'L-05');
  assert.equal(normalizeLockerCode('locker 12'), 'L-12');
  const grid = computeLockerGrid({
    members: [
      { id: '1', name: 'Aarav', locker: 'L-01', status: 'active', expiryDate: '2027-02-01' },
      { id: '2', name: 'Priya', locker: '1', status: 'active', expiryDate: '2027-02-01' },
      { id: '3', name: 'Kabir', locker: 'L-05', status: 'frozen', expiryDate: '2027-02-01' }
    ],
    totalLockers: 10,
    today: '2026-12-26'
  });
  assert.equal(grid.occupiedCount, 2);
  assert.equal(grid.freeCount, 8);
  assert.equal(grid.conflicts.length, 1);
  assert.equal(grid.conflicts[0].code, 'L-01');
  assert.equal(grid.slots[0].state, 'conflict');
  assert.equal(grid.slots[4].state, 'frozen');
});

test('predictChurnRisk scores healthy vs overdue/absent members accurately', () => {
  const today = '2026-12-26';
  const healthy = predictChurnRisk(
    { id: 'm1', status: 'active', expiryDate: '2027-03-01', lastCheckIn: today, dueAmount: 0 },
    [{ memberId: 'm1', gateResult: 'allowed', dateKey: today }],
    today
  );
  assert.equal(healthy.level, 'low');
  assert.ok(healthy.score < 25);

  const critical = predictChurnRisk(
    { id: 'm2', status: 'overdue', expiryDate: '2026-12-10', lastCheckIn: '2026-12-01', dueAmount: 2000 },
    [],
    today
  );
  assert.equal(critical.level, 'critical');
  assert.ok(critical.score >= 70);
});

test('parseVoiceCommand handles check-in, search, and Hinglish navigation', () => {
  assert.deepEqual(parseVoiceCommand('Rahul check in'), { type: 'checkin', query: 'rahul', page: 'attendance' });
  assert.deepEqual(parseVoiceCommand('search Amit'), { type: 'search_member', query: 'amit', page: 'members' });
  assert.deepEqual(parseVoiceCommand('open billing'), { type: 'navigate', query: '', page: 'billing' });
  assert.deepEqual(parseVoiceCommand('show gstr report'), { type: 'navigate', query: '', page: 'reports' });
  assert.equal(parseVoiceCommand('blah random xyz').type, 'unknown');
});
