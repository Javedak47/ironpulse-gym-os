import test from 'node:test';
import assert from 'node:assert/strict';
import {
  auditDuplicates,
  buildAiAlertOutreachPlan,
  buildPublicConciergeSnapshot,
  buildSmartAgentReply,
  decodeConciergePayload,
  encodeConciergePayload,
  extractGoalFromText,
  extractNameFromText,
  extractPhoneFromText,
  findDuplicateMatch,
  nextTrialDateISO,
  phoneKey10
} from '../src/lib/aiAgent.js';
import { addDaysISO, todayISO } from '../src/lib/automation.js';

test('phoneKey10 normalizes Indian phone variants identically', () => {
  assert.equal(phoneKey10('+91 98110-02233'), '9811002233');
  assert.equal(phoneKey10('919811002233'), '9811002233');
  assert.equal(phoneKey10('09811002233'), '9811002233');
  assert.equal(phoneKey10('98110 02233'), '9811002233');
  assert.equal(phoneKey10(''), '');
});

test('extractors parse name, phone, and goal from Hinglish client messages', () => {
  assert.equal(extractPhoneFromText('Mera number +91 98765-43210 hai'), '9876543210');
  assert.equal(extractNameFromText('Mera naam Amit Verma hai, phone 9876543210'), 'Amit Verma');
  assert.equal(extractNameFromText('I am Priya Sharma, looking for fat loss'), 'Priya Sharma');
  assert.equal(extractGoalFromText('mujhe wajan kam karna hai fat loss ke liye'), 'Fat Loss');
  assert.equal(extractGoalFromText('muscle gain aur strength chahiye'), 'Muscle Gain');
});

test('findDuplicateMatch catches existing members and formatted duplicate leads', () => {
  const members = [{ id: 'm1', code: 'IP-1001', name: 'Aarav Sharma', phone: '9810011223' }];
  const leads = [{ id: 'l1', name: 'Karan Kapoor', phone: '+91 99110-02233', stage: 'new' }];

  const memHit = findDuplicateMatch({ phone: '09810011223', members, leads });
  assert.equal(memHit.isDuplicate, true);
  assert.equal(memHit.kind, 'member');
  assert.equal(memHit.record.id, 'm1');

  const leadHit = findDuplicateMatch({ phone: '919911002233', members, leads });
  assert.equal(leadHit.isDuplicate, true);
  assert.equal(leadHit.kind, 'lead');
  assert.equal(leadHit.record.id, 'l1');

  const clean = findDuplicateMatch({ phone: '9777766666', name: 'New Visitor', members, leads });
  assert.equal(clean.isDuplicate, false);
});

test('auditDuplicates finds lead phone duplicates, lead=member overlaps, and same-day log duplicates', () => {
  const today = todayISO();
  const audit = auditDuplicates({
    members: [{ id: 'm1', code: 'IP-1001', name: 'Aarav', phone: '9810011223' }],
    leads: [
      { id: 'l1', name: 'Riya', phone: '9911002233', stage: 'new' },
      { id: 'l2', name: 'Riya Dup', phone: '+91 99110-02233', stage: 'followed_up' },
      { id: 'l3', name: 'Aarav Old Lead', phone: '09810011223', stage: 'new' }
    ],
    automationLogs: [
      { id: 'log1', ruleId: 'auto-1', targetId: 'm1', phone: '9810011223', triggeredAt: `${today}T07:00:00.000Z` },
      { id: 'log2', ruleId: 'auto-1', targetId: 'm1', phone: '+91 9810011223', triggeredAt: `${today}T08:00:00.000Z` }
    ],
    today
  });
  assert.equal(audit.leadDuplicates.length, 1);
  assert.equal(audit.leadMatchesMember.length, 1);
  assert.equal(audit.logDuplicates.length, 1);
  assert.equal(audit.totalIssues, 3);
});

test('buildSmartAgentReply handles pricing, returning members, trial booking, and admin alerts', () => {
  const context = {
    gym: { name: 'IronPulse', openTime: '05:30', closeTime: '22:30', city: 'Delhi', phone: '9876543210', gstEnabled: true, gstRate: 18 },
    plans: [{ id: 'p1', name: 'Monthly Strength', price: 2200, durationDays: 30, perks: 'Full access' }],
    members: [{ id: 'm1', code: 'IP-1001', name: 'Aarav Sharma', phone: '9810011223', planName: 'Monthly Strength', expiryDate: addDaysISO(todayISO(), 5), dueAmount: 0, status: 'active' }],
    leads: [{ id: 'l1', name: 'Karan', phone: '9911002233', stage: 'new', interest: 'Fat Loss' }],
    products: [],
    equipment: [],
    automationLogs: []
  };

  const priceReply = buildSmartAgentReply({ message: 'plan fees kitni hai?', context, mode: 'public' });
  assert.ok(priceReply.reply.includes('₹2,200'));
  assert.ok(priceReply.reply.includes('FREE Trial'));

  const memberReply = buildSmartAgentReply({ message: 'mera number 09810011223 hai', context, mode: 'admin' });
  assert.equal(memberReply.action.type, 'already_member');
  assert.equal(memberReply.duplicate.kind, 'member');

  const trialAdmin = buildSmartAgentReply({
    message: 'mera naam Amit Verma, phone 9700012345, Fat Loss kal 7 AM trial',
    context,
    mode: 'admin'
  });
  assert.equal(trialAdmin.action.type, 'save_lead');
  assert.equal(trialAdmin.action.leadPayload.phone, '9700012345');
  assert.equal(trialAdmin.action.leadPayload.interest, 'Fat Loss');

  const trialDupLead = buildSmartAgentReply({
    message: 'naam Karan phone 919911002233 tomorrow trial',
    context,
    mode: 'admin'
  });
  assert.equal(trialDupLead.action.type, 'update_lead');

  const alertReply = buildSmartAgentReply({ message: 'aaj ke alerts batao', context, mode: 'admin' });
  assert.equal(alertReply.action.type, 'open_alerts');
  assert.ok(alertReply.reply.includes('Pending Leads'));
});

test('buildAiAlertOutreachPlan covers onboarding + leads + rules with strict zero-duplicate guarantee', () => {
  const today = todayISO();
  const utcRe = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;
  const plan = buildAiAlertOutreachPlan({
    gym: { name: 'IronPulse', openTime: '05:30', closeTime: '22:30', phone: '9876543210' },
    members: [
      { id: 'm-new', name: 'Ananya', phone: '9860066778', startDate: addDaysISO(today, -1), expiryDate: addDaysISO(today, 29), status: 'active', totalVisits: 0 },
      { id: 'm-old', name: 'Aarav', phone: '9810011223', startDate: addDaysISO(today, -60), expiryDate: addDaysISO(today, 2), status: 'active', totalVisits: 20 }
    ],
    leads: [
      { id: 'l-new', name: 'Karan', phone: '9911002233', interest: 'Fat Loss', stage: 'new' },
      { id: 'l-mem', name: 'Aarav Dup Lead', phone: '+91 98100-11223', interest: 'Strength', stage: 'new' }
    ],
    plans: [{ id: 'p1', name: 'Monthly Strength', price: 2200 }],
    rules: [
      { id: 'auto-1', name: 'Expiry Alert', triggerType: 'expiry_before', daysThreshold: 5, channel: 'whatsapp', enabled: true, template: 'Hi {{name}} expire {{days}}d' }
    ],
    existingLogs: [
      // Already sent onboarding to Ananya today -> must block duplicate!
      { id: 'ex-1', ruleId: 'ai-agent-onboarding', targetId: 'm-new', phone: '+91 98600-66778', triggeredAt: `${today}T06:00:00.000Z` }
    ],
    today
  });

  // Aarav expiry rule + Karan trial invite should be queued; Ananya onboarding & Aarav dup lead must be blocked!
  assert.equal(plan.outreachLogs.filter((l) => l.targetId === 'm-old').length, 1);
  assert.equal(plan.outreachLogs.filter((l) => l.targetId === 'l-new').length, 1);
  assert.equal(plan.outreachLogs.filter((l) => l.targetId === 'm-new').length, 0);
  assert.equal(plan.outreachLogs.filter((l) => l.targetId === 'l-mem').length, 0);
  assert.ok(plan.skippedDuplicates.length >= 2);
  for (const log of plan.outreachLogs) {
    assert.equal(log.status, 'queued');
    assert.equal(log.sentAt, '');
    assert.match(log.triggeredAt, utcRe);
    assert.ok(log.message.length > 0 && log.message.length <= 1200);
  }
});

test('concierge snapshot strips PII and round-trips UTF-8 safely', () => {
  const snap = buildPublicConciergeSnapshot({
    gym: { name: 'IronPulse 💪', city: 'New Delhi', phone: '9876543210', upiId: 'ironpulse@upi', gstin: '07AABCI1234F1Z5' },
    plans: [{ id: 'p1', name: 'Monthly', durationDays: 30, price: 2200, perks: 'Full gym' }],
    members: [{ name: 'Secret Member', phone: '9999999999' }]
  });
  assert.equal('members' in snap, false);
  assert.equal('gstin' in snap, false);
  assert.equal('upiId' in snap, false);
  const encoded = encodeConciergePayload(snap);
  assert.deepEqual(decodeConciergePayload(encoded), snap);
  assert.equal(decodeConciergePayload('bad-token!!!'), null);
});

test('extractPhoneFromText supports 3-3-4 spacing and nextTrialDateISO resolves weekday slots', () => {
  assert.equal(extractPhoneFromText('Call me on +91 987 654 3210'), '9876543210');
  assert.equal(extractPhoneFromText('number 098765 43210'), '9876543210');
  // 2026-12-26 is Saturday
  assert.equal(nextTrialDateISO('Today Morning', '2026-12-26'), '2026-12-26');
  assert.equal(nextTrialDateISO('Tomorrow Evening', '2026-12-26'), '2026-12-27');
  assert.equal(nextTrialDateISO('Monday Morning', '2026-12-26'), '2026-12-28');
  assert.equal(nextTrialDateISO('Weekend Morning', '2026-12-23'), '2026-12-26');
  assert.equal(nextTrialDateISO('Sunday Morning', '2026-12-23'), '2026-12-27');
});

test('turn-2 booking with existing member phone still triggers already_member shield and auditDuplicates flags memberDuplicates', () => {
  const members = [
    { id: 'm1', code: 'IP-1001', name: 'Aarav Sharma', phone: '9810011223', planName: 'Monthly', expiryDate: addDaysISO(todayISO(), 10), status: 'active' },
    { id: 'm2', code: 'IP-1002', name: 'Aarav Duplicate', phone: '+91 98100-11223', planName: 'Monthly', expiryDate: addDaysISO(todayISO(), 10), status: 'active' }
  ];
  const turn2 = buildSmartAgentReply({
    message: 'trial book karo kal 7 AM',
    context: { gym: { name: 'Test Gym' }, members, leads: [] },
    clientState: { name: 'Aarav Sharma', phone: '9810011223', goal: 'Fat Loss', slot: '' },
    mode: 'admin'
  });
  assert.equal(turn2.action.type, 'already_member');
  assert.equal(turn2.duplicate.kind, 'member');

  const pricingTurn2 = buildSmartAgentReply({
    message: 'plan fees kitni hai?',
    context: { gym: { name: 'Test Gym' }, plans: [{ name: 'Monthly', price: 2000, durationDays: 30 }], members, leads: [] },
    clientState: { name: 'Aarav Sharma', phone: '9810011223', goal: '', slot: '' },
    mode: 'admin'
  });
  assert.ok(pricingTurn2.reply.includes('₹2,000'));

  const audit = auditDuplicates({ members, leads: [], automationLogs: [] });
  assert.equal(audit.memberDuplicates.length, 1);
  assert.equal(audit.totalIssues, 1);
});

test('public replies avoid robotic AI/bot labels and handle natural Hinglish intents + bare names', () => {
  const ctx = {
    gym: { name: 'Shakti Fitness', openTime: '06:00', closeTime: '22:00', city: 'Jaipur', phone: '9876543210' },
    plans: [{ name: 'Monthly', price: 1800, durationDays: 30 }],
    classes: [],
    trainers: [],
    diets: []
  };

  for (const msg of ['hi', 'fees kya hai?', 'ladies timing safe hai?', 'parking aur locker hai?', 'student discount milega?', 'thanks bhai']) {
    const res = buildSmartAgentReply({ message: msg, context: ctx, mode: 'public' });
    assert.ok(!/\b(ai|bot|robot|duplicate shield|10-digit)\b/i.test(res.reply), `Robotic phrase leaked for "${msg}": ${res.reply}`);
  }

  const botCheck = buildSmartAgentReply({ message: 'kya ye bot hai?', context: ctx, mode: 'public' });
  assert.ok(botCheck.reply.toLowerCase().includes('call back'));

  const bareName = buildSmartAgentReply({
    message: 'Priya Verma',
    context: ctx,
    clientState: { name: '', phone: '', goal: 'Fat Loss', slot: '' },
    mode: 'public'
  });
  assert.equal(bareName.clientState.name, 'Priya Verma');
  assert.ok(bareName.reply.includes('Priya'));
  assert.ok(!bareName.reply.toLowerCase().includes('shubh naam'));
});


