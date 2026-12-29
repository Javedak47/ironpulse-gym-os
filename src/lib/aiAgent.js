// IronPulse OS — AI Client Agent, Gym-Visit Funnel & Duplicate Shield Engine
// Works 100% locally with live gym data (zero paid API keys required).
// Optional live Gemini Helium upgrade is wired on /api/ai-agent/chat when GEMINI_API_KEY is configured.

import {
  addDaysISO,
  buildWhatsAppUrl,
  daysBetween,
  deriveMemberStatus,
  evaluateAutomations,
  formatDateShort,
  formatINR,
  toISTDateKey,
  todayISO
} from './automation.js';

/**
 * Normalize phone numbers into a canonical deduplication key.
 * Indian variants like "+91 98110-02233", "09811002233", "919811002233" all resolve to "9811002233".
 */
export function phoneKey10(phone) {
  const digits = String(phone || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.length === 12 && digits.startsWith('91')) return digits.slice(2);
  if (digits.length === 11 && digits.startsWith('0')) return digits.slice(1);
  if (digits.length > 10 && digits.startsWith('91')) return digits.slice(-10);
  return digits;
}

export function extractPhoneFromText(text) {
  const s = String(text || '');
  const match = s.match(
    /(?:\+?91[\s-]*)?0?[6-9]\d{2}[\s-]?\d{3}[\s-]?\d{4}\b|(?:\+?91[\s-]*)?0?[6-9]\d{4}[\s-]?\d{5}\b|\b\d{10,12}\b/
  );
  if (!match) return '';
  return phoneKey10(match[0]);
}

export function extractNameFromText(text) {
  const s = String(text || '').trim();
  const patterns = [
    /(?:mera\s+naam|my\s+name\s+is|i\s+am|i'm|naam\s*:?|name\s*:?)\s+((?:[\p{L}\p{M}]|[ .]){2,40}?)(?:\s+(?:hai|hu|hoon|from|and|aur|phone|no|number|mob|call|looking|want)\b|[,.!]|$)/iu,
    /(?:^|\b)(?:this\s+is|main)\s+((?:[\p{L}\p{M}]|[ .]){2,32}?)(?:\s+(?:bol|hai|hu|hoon)\b|[,.!]|$)/iu
  ];
  for (const re of patterns) {
    const m = re.exec(s);
    if (m?.[1]) {
      const cleaned = m[1].trim().replace(/\s+/g, ' ');
      if (cleaned.length >= 2 && !/^(hi|hello|hey|sir|madam|gym|trial|plan|fee|fees)$/i.test(cleaned)) {
        return cleaned
          .split(' ')
          .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
          .join(' ')
          .slice(0, 80);
      }
    }
  }
  return '';
}

export function extractGoalFromText(text) {
  const lower = String(text || '').toLowerCase();
  if (/fat\s*loss|weight\s*loss|wajan|patla|slim|belly|cut\b|lose\s+weight/.test(lower)) return 'Fat Loss';
  if (/muscle|bulk|gain|body\s*build|hypertrophy|size|mass/.test(lower)) return 'Muscle Gain';
  if (/pt\b|personal\s+train|1-on-1|coach|trainer/.test(lower)) return 'Personal Training';
  if (/yoga|zumba|flex|stretch|mobility|rehab|back\s*pain|knee/.test(lower)) return 'Yoga & Mobility';
  if (/strength|powerlift|stamina|fitness|cardio|toning/.test(lower)) return 'Strength & Fitness';
  return '';
}

export function extractSlotFromText(text) {
  const lower = String(text || '').toLowerCase();
  const timeMatch = lower.match(/\b(\d{1,2}(?::\d{2})?\s*(?:am|pm))\b/);
  const dayLabel = /kal|tomorrow/.test(lower)
    ? 'Tomorrow'
    : /aaj|today/.test(lower)
      ? 'Today'
      : /monday|mon\b/.test(lower)
        ? 'Monday'
        : /weekend|saturday|sunday|sat|sun/.test(lower)
          ? 'Weekend'
          : '';
  const todLabel = /morning|subah/.test(lower)
    ? 'Morning'
    : /evening|shaam/.test(lower)
      ? 'Evening'
      : /afternoon|dopahar/.test(lower)
        ? 'Afternoon'
        : '';
  const parts = [dayLabel, timeMatch ? timeMatch[1].toUpperCase() : todLabel].filter(Boolean);
  return parts.join(' ');
}

export function nextTrialDateISO(slot = '', today = todayISO()) {
  const lower = String(slot || '').toLowerCase();
  if (/tomorrow|kal/.test(lower)) return addDaysISO(today, 1);
  if (/today|aaj/.test(lower)) return today;
  const baseDow = new Date(`${today}T00:00:00.000Z`).getUTCDay();
  if (/monday|mon\b/.test(lower)) {
    const offset = ((1 - baseDow + 7) % 7) || 7;
    return addDaysISO(today, offset);
  }
  if (/weekend|saturday|sunday|sat\b|sun\b/.test(lower)) {
    const target = /sunday|sun\b/.test(lower) ? 0 : 6;
    const offset = (target - baseDow + 7) % 7;
    return addDaysISO(today, offset === 0 ? 0 : offset);
  }
  return today;
}

export function findDuplicateMatch({ phone = '', name = '', excludeLeadId = '', members = [], leads = [] } = {}) {
  const key = phoneKey10(phone);
  if (key) {
    const memberHit = members.find((m) => phoneKey10(m?.phone) === key);
    if (memberHit) {
      return {
        isDuplicate: true,
        kind: 'member',
        key,
        record: memberHit,
        reason: `Phone ${key} pehle se Member "${memberHit.name}" (${memberHit.code || 'Member'}) se juda hai.`
      };
    }
    const leadHit = leads.find((l) => l.id !== excludeLeadId && phoneKey10(l?.phone) === key);
    if (leadHit) {
      return {
        isDuplicate: true,
        kind: 'lead',
        key,
        record: leadHit,
        reason: `Phone ${key} pehle se Lead "${leadHit.name}" (${leadHit.stage || 'new'}) mein saved hai.`
      };
    }
  }

  const normName = String(name || '').trim().toLowerCase().replace(/\s+/g, ' ');
  if (normName && normName.length >= 4 && !key) {
    const memberNameHit = members.find((m) => String(m?.name || '').trim().toLowerCase().replace(/\s+/g, ' ') === normName);
    if (memberNameHit) {
      return {
        isDuplicate: true,
        kind: 'member_name',
        key: normName,
        record: memberNameHit,
        reason: `Same naam "${memberNameHit.name}" pehle se Member directory mein hai.`
      };
    }
    const leadNameHit = leads.find(
      (l) => l.id !== excludeLeadId && String(l?.name || '').trim().toLowerCase().replace(/\s+/g, ' ') === normName
    );
    if (leadNameHit) {
      return {
        isDuplicate: true,
        kind: 'lead_name',
        key: normName,
        record: leadNameHit,
        reason: `Same naam "${leadNameHit.name}" pehle se Trial Leads mein hai.`
      };
    }
  }

  return { isDuplicate: false, kind: 'none', key, record: null, reason: '' };
}

export function auditDuplicates({ members = [], leads = [], automationLogs = [], today = todayISO() } = {}) {
  // 1. Duplicate phones among leads
  const leadsByPhone = new Map();
  for (const l of leads) {
    const k = phoneKey10(l?.phone);
    if (!k) continue;
    if (!leadsByPhone.has(k)) leadsByPhone.set(k, []);
    leadsByPhone.get(k).push(l);
  }
  const leadDuplicates = [];
  for (const [phoneKey, items] of leadsByPhone.entries()) {
    if (items.length > 1) {
      leadDuplicates.push({ phoneKey, items });
    }
  }

  // 1b. Duplicate phones among members (safety net for imports/legacy records)
  const membersByPhone = new Map();
  for (const m of members) {
    const k = phoneKey10(m?.phone);
    if (!k) continue;
    if (!membersByPhone.has(k)) membersByPhone.set(k, []);
    membersByPhone.get(k).push(m);
  }
  const memberDuplicates = [];
  for (const [phoneKey, items] of membersByPhone.entries()) {
    if (items.length > 1) {
      memberDuplicates.push({ phoneKey, items });
    }
  }

  // 2. Active/existing leads whose phone already exists in members
  const memberByPhone = new Map();
  for (const m of members) {
    const k = phoneKey10(m?.phone);
    if (k && !memberByPhone.has(k)) memberByPhone.set(k, m);
  }
  const leadMatchesMember = [];
  for (const l of leads) {
    if (l.stage === 'converted') continue;
    const k = phoneKey10(l?.phone);
    if (k && memberByPhone.has(k)) {
      leadMatchesMember.push({ phoneKey: k, lead: l, member: memberByPhone.get(k) });
    }
  }

  // 3. Duplicate automation logs sent/queued on the same day for same rule & target/phone
  const logsByKey = new Map();
  for (const log of automationLogs) {
    const dateKey = toISTDateKey(log?.triggeredAt) || today;
    const contactKey = phoneKey10(log?.phone) || String(log?.targetId || '').trim();
    if (!contactKey) continue;
    const k = `${dateKey}:${log.ruleId || 'rule'}:${contactKey}`;
    if (!logsByKey.has(k)) logsByKey.set(k, []);
    logsByKey.get(k).push(log);
  }
  const logDuplicates = [];
  for (const [key, items] of logsByKey.entries()) {
    if (items.length > 1) logDuplicates.push({ key, items });
  }

  return {
    leadDuplicates,
    memberDuplicates,
    leadMatchesMember,
    logDuplicates,
    totalIssues: leadDuplicates.length + memberDuplicates.length + leadMatchesMember.length + logDuplicates.length
  };
}

function alertCategoryForRule(rule) {
  const t = String(rule?.triggerType || rule?.ruleId || '').toLowerCase();
  if (t.includes('welcome') || t.includes('onboarding')) return 'welcome';
  if (t.includes('lead') || t.includes('trial')) return 'trial';
  if (t.includes('expiry')) return 'expiry';
  if (t.includes('overdue') || t.includes('freeze')) return 'overdue';
  if (t.includes('inactive')) return 'inactive';
  if (t.includes('birthday')) return 'birthday';
  if (t.includes('low_stock') || t.includes('stock')) return 'stock';
  if (t.includes('equipment') || t.includes('service')) return 'service';
  if (t.includes('trainer') || t.includes('payout')) return 'payout';
  return t || 'general';
}

/**
 * Generates deduplicated AI outreach logs covering:
 *  - All enabled alert rules (`evaluateAutomations`)
 *  - New member Day 0-7 onboarding check-in ("gym habit & plan collection")
 *  - Pending leads "Gym Tak Lao" trial invite (skipping any phone already belonging to a member!)
 * Strictly prevents duplicate messages per (category, phoneKey10/targetId, today) both against existingLogs and within the batch.
 */
export function buildAiAlertOutreachPlan({
  gym,
  members = [],
  leads = [],
  products = [],
  equipment = [],
  trainers = [],
  plans = [],
  payments = [],
  rules = [],
  existingLogs = [],
  today = todayISO()
}) {
  const gymName = gym?.name || 'IronPulse Fitness Studio';
  const nowIso = new Date().toISOString();
  const baseEval = evaluateAutomations({
    gym,
    members,
    leads,
    products,
    equipment,
    trainers,
    plans,
    payments,
    rules,
    existingLogs
  });

  const ruleMap = new Map(rules.map((r) => [r.id, r]));
  const memberPhones = new Set(members.map((m) => phoneKey10(m?.phone)).filter(Boolean));
  const seenToday = new Set();

  for (const l of existingLogs) {
    if (toISTDateKey(l?.triggeredAt) !== today) continue;
    const cat = alertCategoryForRule({ triggerType: ruleMap.get(l.ruleId)?.triggerType || l.ruleId, ruleId: l.ruleId });
    const contact = phoneKey10(l.phone) || String(l.targetId || '');
    if (contact) seenToday.add(`${cat}:${contact}`);
    if (l.ruleId && l.targetId) seenToday.add(`rule:${l.ruleId}:${l.targetId}`);
  }

  const outreachLogs = [];
  const skippedDuplicates = [];

  const tryPush = (log, category) => {
    const contact = phoneKey10(log.phone) || String(log.targetId || '');
    const catKey = contact ? `${category}:${contact}` : '';
    const ruleKey = log.ruleId && log.targetId ? `rule:${log.ruleId}:${log.targetId}` : '';

    if ((catKey && seenToday.has(catKey)) || (ruleKey && seenToday.has(ruleKey))) {
      skippedDuplicates.push({
        targetName: log.targetName,
        phone: log.phone,
        category,
        reason: 'Aaj same alert/category ka message pehle hi queued/sent hai.'
      });
      return false;
    }

    const cleanMsg = String(log.message || '').trim().slice(0, 1200);
    if (!cleanMsg) return false;

    if (catKey) seenToday.add(catKey);
    if (ruleKey) seenToday.add(ruleKey);

    outreachLogs.push({
      ...log,
      message: cleanMsg,
      status: 'queued',
      triggeredAt: nowIso,
      sentAt: ''
    });
    return true;
  };

  // 1. All rule-based alerts
  for (const log of baseEval.generatedLogs) {
    const cat = alertCategoryForRule({
      triggerType: ruleMap.get(log.ruleId)?.triggerType || log.ruleId,
      ruleId: log.ruleId
    });
    tryPush(log, cat);
  }

  // 2. Proactive AI New Member Onboarding (joined <= 7 days ago)
  for (const m of members) {
    if (!m.startDate || m.status === 'frozen') continue;
    const ageDays = daysBetween(m.startDate, today);
    if (ageDays < 0 || ageDays > 7) continue;
    const visitLine =
      Number(m.totalVisits || 0) === 0
        ? `Aaj aapka pehla session wait kar raha hai (${gym?.openTime || '05:30'}–${gym?.closeTime || '22:30'}).`
        : `Shandar shuruat — aap ${m.totalVisits} session complete kar chuke hain!`;
    tryPush(
      {
        ruleId: 'ai-agent-onboarding',
        ruleName: 'AI Agent: New Member Onboarding',
        targetType: 'member',
        targetId: String(m.id || 'mem').slice(0, 128),
        targetName: String(m.name || 'Member').slice(0, 120),
        phone: String(m.phone || '').slice(0, 30),
        channel: 'whatsapp',
        message: `Namaste ${m.name} ji! ${gymName} mein swagat hai. ${visitLine} Apna free ${m.goal || 'fitness'} workout split aur Indian diet chart collect karne reception par milein. Koi bhi sawal ho to reply karein!`
      },
      'welcome'
    );
  }

  // 3. Proactive AI Lead "Gym Tak Lao" Trial Invitation (skip phones already in members!)
  const bestPlan = plans.find((p) => /month|strength|student/i.test(p.name)) || plans[0];
  for (const l of leads) {
    if (l.stage === 'converted' || l.stage === 'lost') continue;
    const lPhone = phoneKey10(l.phone);
    if (lPhone && memberPhones.has(lPhone)) {
      skippedDuplicates.push({
        targetName: l.name,
        phone: l.phone,
        category: 'trial',
        reason: 'Yeh phone pehle se active Member se match karta hai — duplicate invite blocked.'
      });
      continue;
    }
    const slotText = l.trialDate
      ? `aapka trial date ${formatDateShort(l.trialDate)}`
      : `kal ya aaj ka Free Trial slot`;
    const planText = bestPlan ? ` Plans ${formatINR(bestPlan.price)} se start hote hain.` : '';
    tryPush(
      {
        ruleId: 'ai-agent-trial-invite',
        ruleName: 'AI Agent: Lead Gym Visit Invite',
        targetType: 'lead',
        targetId: String(l.id || 'lead').slice(0, 128),
        targetName: String(l.name || 'Lead').slice(0, 120),
        phone: String(l.phone || '').slice(0, 30),
        channel: 'whatsapp',
        message: `Hi ${l.name} ji, ${gymName} desk se Riya baat kar rahi hoon 😊 Aapne ${l.interest || 'fitness'} ke baare mein poocha tha — ${slotText} rakh lein kya free trial ke liye?${planText} Hum ${gym?.openTime || '05:30'}–${gym?.closeTime || '22:30'} open hain, ek baar aakar dekh lijiye!`
      },
      'trial'
    );
  }

  const counts = {
    onboarding: outreachLogs.filter((l) => l.ruleId === 'ai-agent-onboarding').length,
    leadInvites: outreachLogs.filter((l) => l.ruleId === 'ai-agent-trial-invite').length,
    ruleAlerts: outreachLogs.filter(
      (l) => l.ruleId !== 'ai-agent-onboarding' && l.ruleId !== 'ai-agent-trial-invite'
    ).length
  };

  return {
    outreachLogs,
    membersToFreeze: [...new Set(baseEval.membersToFreeze)],
    skippedDuplicates,
    counts
  };
}

function pickVariant(seedStr, variants) {
  let h = 0;
  const s = String(seedStr || '');
  for (let i = 0; i < s.length; i += 1) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return variants[h % variants.length];
}

function extractBareName(text) {
  const s = String(text || '').trim();
  if (!s || /\d/.test(s)) return '';
  const words = s.replace(/[.,!?]+$/g, '').trim().split(/\s+/);
  if (words.length < 1 || words.length > 3) return '';
  if (!words.every((w) => /^[\p{L}\p{M}]{2,20}$/u.test(w))) return '';
  const stopRe = /^(hi|hello|hey|namaste|salam|hlo|hy|ok|okay|yes|no|haan|han|nahi|nhi|thanks|thank|shukriya|thnx|thik|theek|achha|accha|done|bye|good|morning|evening|afternoon|kal|aaj|tomorrow|today|monday|weekend|saturday|sunday|veg|nonveg|fat|loss|weight|muscle|gain|gym|trial|plan|fee|fees|price|cost|diet|workout|yoga|zumba|crossfit|hiit|timing|location|address|ladies|female|girls|parking|locker|steam|shower|student|couple|emi|discount|offer|human|owner|manager|bot|robot|sir|madam|bro|bhai|ji|please|plz)$/i;
  if (words.some((w) => stopRe.test(w))) return '';
  return words.map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()).join(' ');
}

function askMissingNatural({ name, phone, goal, slot }) {
  const prefix = name ? `${name} ji, ` : '';
  if (!name && !phone) {
    return `${prefix}bas apna naam aur number bhej do, main slot note kar lungi.`;
  }
  if (!phone) {
    return `${prefix}apna WhatsApp number share kar dena taaki time confirm bhej saku.`;
  }
  if (!name) {
    return `Waise aapka shubh naam? Main note kar lu desk par.`;
  }
  if (!slot) {
    return `${prefix}kal subah ya shaam — kaun sa time sahi rahega?`;
  }
  if (!goal) {
    return `${prefix}waise main focus kya hai — fat loss, muscle gain ya general fitness?`;
  }
  return '';
}

export function detectIntent(text) {
  const lower = String(text || '').toLowerCase();
  if (/(aaj ke alert|all alert|alerts?|pending alert|overdue list|stock alert|summary|digest|report)/.test(lower)) {
    return 'alerts';
  }
  if (/(\bbot\b|\brobot\b|\bai\s*ho\b|real\s+person|insaan|machine\s+ho|automated)/.test(lower)) {
    return 'bot_check';
  }
  if (/(ladies|female|girls?|women|mahila|lady\s+trainer|\bsafe\b)/.test(lower)) {
    return 'ladies_safety';
  }
  if (/(\bac\b|air\s*condition|shower|steam|locker|parking|cardio|treadmill|washroom|changing\s+room|equip|machine)/.test(lower)) {
    return 'facilities';
  }
  if (/(student|college|couple|husband|wife|dost|friend|\bemi\b|installment|part\s+payment)/.test(lower)) {
    return 'student_couple';
  }
  if (/(mehnga|expensive|zyada|discount|offer|kam karo|budget|sasta)/.test(lower)) return 'objection_price';
  if (/(time nahi|busy|office|shift|morning|evening|kab khulta|timing|open|close|hours)/.test(lower)) {
    return /time nahi|busy/.test(lower) ? 'objection_time' : 'timing';
  }
  if (/(fee|fees|price|plan|cost|charge|kitna|rate|package|membership|monthly|annual|quarterly)/.test(lower)) {
    return 'pricing';
  }
  if (/(trial|visit|demo|join|admission|start karna|aana hai|book|slot|enroll|aaunga|aaungi)/.test(lower)) return 'trial';
  if (/(address|location|kahan|where|map|branch|city|direction)/.test(lower)) return 'location';
  if (/(diet|khana|protein|veg|paneer|chicken|meal|weight loss diet)/.test(lower)) return 'diet';
  if (/(workout|exercise|split|beginner|pehle din|first day|muscle|fat loss|belly|weight)/.test(lower)) return 'workout';
  if (/(class|yoga|zumba|crossfit|hiit|batch|group)/.test(lower)) return 'classes';
  if (/(pt\b|personal train|coach|trainer)/.test(lower)) return 'pt';
  if (/(freeze|pause|renew|expire|expiry|due|pending fee|bill|receipt)/.test(lower)) return 'membership_help';
  if (/(human|owner|call|baat karwao|reception|manager)/.test(lower)) return 'human';
  if (/^(thanks|thank\s*you|shukriya|thnx|ty|ok|okay|thik\s*hai|theek\s*hai|achha|accha|done|bye|alvida|good\s*night|gn|take\s*care|hmm+)\b/.test(lower.trim()) || /(shukriya|thank\s*you|thanks\s+a\s+lot|ok\s+bhai|ok\s+ji|thik\s+hai\s+ji)/.test(lower)) {
    return 'ack';
  }
  if (/(hi|hello|hey|namaste|salam|hlo|hy)\b/.test(lower)) return 'greeting';
  return 'general';
}

/**
 * Generates a warm, natural human-sounding Hinglish front-desk reply + optional CRM action.
 */
export function buildSmartAgentReply({
  message,
  context = {},
  clientState = {},
  mode = 'admin' // 'admin' | 'public'
}) {
  const {
    gym = {},
    plans = [],
    classes = [],
    trainers = [],
    diets = [],
    members = [],
    leads = [],
    products = [],
    equipment = []
  } = context;

  const today = todayISO();
  const gymName = gym?.name || 'IronPulse Fitness Studio';
  const openTime = gym?.openTime || '05:30';
  const closeTime = gym?.closeTime || '22:30';
  const address = [gym?.address, gym?.city].filter(Boolean).join(', ') || 'Gym branch';
  const gymPhone = gym?.whatsapp || gym?.phone || '';

  const intent = detectIntent(message);
  const foundPhone = extractPhoneFromText(message);
  const explicitName = extractNameFromText(message);
  const bareName = !explicitName && !clientState.name && (intent === 'general' || intent === 'greeting')
    ? extractBareName(message)
    : '';
  const foundName = explicitName || bareName;
  const foundGoal = extractGoalFromText(message);
  const foundSlot = extractSlotFromText(message);

  const nextClient = {
    name: foundName || clientState.name || '',
    phone: foundPhone || clientState.phone || '',
    goal: foundGoal || clientState.goal || '',
    slot: foundSlot || clientState.slot || ''
  };

  const hasPublicOnly = mode === 'public';
  const hiName = nextClient.name ? `${nextClient.name.split(' ')[0]} ji` : '';

  // Check duplicates right away when phone/name is known (admin mode checks full CRM; public mode never exposes member PII!)
  const dup = hasPublicOnly
    ? { isDuplicate: false, kind: 'none', record: null, reason: '' }
    : findDuplicateMatch({
        phone: nextClient.phone,
        name: nextClient.name,
        members,
        leads
      });

  // 1. Admin live alert briefing
  if (!hasPublicOnly && intent === 'alerts') {
    const overdue = members.filter((m) => deriveMemberStatus(m, today) === 'overdue').length;
    const expiring = members.filter((m) => deriveMemberStatus(m, today) === 'expiring').length;
    const frozen = members.filter((m) => m.status === 'frozen').length;
    const pendingLeads = leads.filter((l) => l.stage !== 'converted' && l.stage !== 'lost').length;
    const lowStock = products.filter((p) => Number(p.stock) <= Number(p.minStock ?? 3)).length;
    const serviceDue = equipment.filter(
      (eq) => eq.condition !== 'good' || (eq.nextServiceDate && eq.nextServiceDate <= today)
    ).length;
    const dupAudit = auditDuplicates({ members, leads, automationLogs: context.automationLogs || [], today });

    return {
      reply:
        `Aaj ka **${gymName} Alert Briefing**:\n` +
        `• Overdue Members: **${overdue}** | Expiring (≤7d): **${expiring}** | Frozen: **${frozen}**\n` +
        `• Pending Leads (Gym visit pending): **${pendingLeads}**\n` +
        `• Low Supplement Stock: **${lowStock}** | Service Due Machines: **${serviceDue}**\n` +
        `• Duplicate Shield Issues: **${dupAudit.totalIssues}** (${dupAudit.leadDuplicates.length} dup leads, ${dupAudit.memberDuplicates.length} dup members, ${dupAudit.leadMatchesMember.length} lead=member, ${dupAudit.logDuplicates.length} dup logs)\n\n` +
        `"Sabhi Alerts & New Member AI" tab mein jaakar ek click mein duplicate-free WhatsApp reminders queue kar sakte hain!`,
      clientState: nextClient,
      duplicate: dup,
      action: { type: 'open_alerts' },
      whatsappUrl: ''
    };
  }

  // 2. If phone matches an existing ACTIVE/KNOWN member (Admin mode)
  const wantsMemberOrBooking =
    Boolean(foundPhone) || intent === 'trial' || intent === 'membership_help' || Boolean(foundSlot);
  if (!hasPublicOnly && dup.isDuplicate && dup.kind === 'member' && wantsMemberOrBooking) {
    const m = dup.record;
    const st = deriveMemberStatus(m, today);
    const dueTxt = Number(m.dueAmount) > 0 ? ` Pending due: ${formatINR(m.dueAmount)}.` : '';
    const waText = `Namaste ${m.name} ji, ${gymName} se Riya baat kar rahi hoon 😊 Aapka ${m.planName} abhi ${st} hai (${formatDateShort(m.expiryDate)} tak valid).${dueTxt} Kuch help chahiye to batayiyega!`;
    return {
      reply:
        `Duplicate Shield Triggered!\n` +
        `**${m.name}** (${m.code}) pehle se Member hain — naya duplicate lead nahi banaya jayega.\n` +
        `• Status: **${st.toUpperCase()}** | Valid till: **${formatDateShort(m.expiryDate)}** | Streak: **${m.streak || 0}d**${dueTxt}\n\n` +
        `Neeche button se seedha personal WhatsApp message bhej sakte hain.`,
      clientState: { ...nextClient, name: m.name },
      duplicate: dup,
      action: { type: 'already_member', memberId: m.id },
      whatsappUrl: buildWhatsAppUrl(m.phone, waText)
    };
  }

  // 3. Lead capture / trial confirmation when Name + Phone are ready!
  if (nextClient.phone && (foundPhone || foundName || intent === 'trial' || foundSlot)) {
    const displayName = nextClient.name || 'Friend';
    const goal = nextClient.goal || 'Fitness & Strength';
    const slot = nextClient.slot || 'Tomorrow Evening';

    const leadPayload = {
      name: displayName,
      phone: nextClient.phone,
      source: hasPublicOnly ? 'whatsapp' : 'walk-in',
      interest: goal,
      trialDate: nextTrialDateISO(slot, today),
      followUpDate: today,
      stage: 'trial_booked',
      notes: `Desk booking: ${slot}`
    };

    if (hasPublicOnly) {
      const bookingText = `Hi ${gymName}! Main ${displayName} (${nextClient.phone}). ${goal} ke liye Free Trial aana tha — ${slot} sahi rahega.`;
      return {
        reply: pickVariant(message + displayName, [
          `Badhiya ${displayName} ji, note kar liya! ${slot} ke liye aapka ${goal} trial slot ready rakhungi (${address}, ${openTime}–${closeTime}).\nNeeche WhatsApp button se ek baar confirm bhej do taaki coach aapke liye free body checkup ready rakhein 😊`,
          `Done ${displayName} ji! ${slot} badhiya timing hai — ${gymName} mein aapka free trial note ho gaya.\nBas neeche WhatsApp par ek hi message daal do, main gate par welcome kara dungi 🙌`
        ]),
        clientState: nextClient,
        duplicate: { isDuplicate: false, kind: 'none', record: null, reason: '' },
        action: { type: 'public_whatsapp_confirm', leadPayload },
        whatsappUrl: buildWhatsAppUrl(gymPhone, bookingText)
      };
    }

    const isExistingLead = dup.isDuplicate && dup.kind === 'lead';
    const waText = `Hi ${displayName} ji! ${gymName} se Riya. Aapka ${goal} free trial (${slot}) note kar liya hai 😊 Address: ${address}. Shoes & water bottle le aana, coach aapka intezaar kar rahe hain!`;
    return {
      reply: isExistingLead
        ? `Yeh number (${nextClient.phone}) pehle se **${dup.record.name}** ke naam se saved hai — duplicate nahi banega, existing lead ko **${goal} • ${slot}** par update kar denge.`
        : `Perfect! **${displayName}** (${nextClient.phone}) ka **${goal}** Free Trial (**${slot}**) ready hai.\nNeeche button se CRM mein save karke seedha friendly WhatsApp bhej dein.`,
      clientState: nextClient,
      duplicate: dup,
      action: { type: isExistingLead ? 'update_lead' : 'save_lead', leadPayload, existingLeadId: dup.record?.id || '' },
      whatsappUrl: buildWhatsAppUrl(nextClient.phone, waText)
    };
  }

  // 4. Plan & Pricing questions
  if (intent === 'pricing') {
    const planSummary = plans
      .slice(0, 4)
      .map((p) => `${p.name}: ${formatINR(p.price)} (${p.durationDays} din)`)
      .join(', ');
    const gstNote = gym?.gstEnabled ? ` Is par ${gym.gstRate ?? 18}% GST lagta hai.` : '';
    const ask = askMissingNatural(nextClient);
    return {
      reply: planSummary
        ? `Abhi ke plans kuch aise hain — ${planSummary}.${gstNote}\nPehle aakar ek FREE Trial le lo, vibe pasand aaye tabhi join karna. ${ask}`
        : `Monthly, quarterly aur personal training options mil jayenge — gym aakar dekhenge to best offer bhi bata dungi.\nPehle ek FREE Trial try kar lo? ${ask}`,
      clientState: nextClient,
      duplicate: dup,
      action: null,
      whatsappUrl: ''
    };
  }

  // 5. Friendly transparent reply if directly asked "bot/AI ho kya?"
  if (intent === 'bot_check') {
    return {
      reply:
        `Haha seedha bolu to ${gymName} ke quick front-desk messages main handle karti hoon taaki aapko wait na karna pade 😊\n` +
        `Agar aap direct manager ya coach se call par baat karna chahte ho to bas apna number bhej do, turant call back karwa deti hoon!`,
      clientState: nextClient,
      duplicate: dup,
      action: null,
      whatsappUrl: gymPhone ? buildWhatsAppUrl(gymPhone, `Hi ${gymName}, mujhe desk team se direct baat karni hai.`) : ''
    };
  }

  // 6. Real-world Indian gym questions
  if (intent === 'ladies_safety') {
    return {
      reply:
        `Bilkul comfortable atmosphere hai ${hiName ? `${hiName}, ` : ''}— kafi saari female members regular morning & evening batches mein aati hain, aur coaches poori guidance dete hain.\n` +
        `Ek baar khud visit karke vibe dekh lo. ${askMissingNatural(nextClient)}`,
      clientState: nextClient,
      duplicate: dup,
      action: null,
      whatsappUrl: ''
    };
  }

  if (intent === 'facilities') {
    return {
      reply:
        `Proper strength & cardio section, clean floor aur trainer guidance sab mil jayega${hiName ? ` ${hiName}` : ''}. Exact setup (locker, steam, parking wagerah) ek quick gym walk-through mein dikha dungi!\n` +
        `Kab aana easy rahega — morning ya evening? ${askMissingNatural({ ...nextClient, slot: nextClient.slot || 'asked' })}`,
      clientState: nextClient,
      duplicate: dup,
      action: null,
      whatsappUrl: ''
    };
  }

  if (intent === 'student_couple') {
    return {
      reply:
        `Student / couple combo ya flexible payment ke liye front desk par best current offer mil jata hai 😊\n` +
        `Ek baar visit fix kar lete hain, exact best price wahan bata dungi. ${askMissingNatural(nextClient)}`,
      clientState: nextClient,
      duplicate: dup,
      action: null,
      whatsappUrl: ''
    };
  }

  // 7. Timing & Objections
  if (intent === 'timing' || intent === 'objection_time') {
    const busyLead = intent === 'objection_time'
      ? `Arre tension mat lo, kaafi log office se pehle ya baad sirf 45 min nikaal lete hain! `
      : '';
    return {
      reply:
        `${busyLead}Hum subah ${openTime} se raat ${closeTime} tak open rehte hain.\n` +
        `${nextClient.slot ? `${nextClient.slot} badhiya timing hai — bheed bhi manageable rehti hai. ` : 'Aapko morning suit karta hai ya evening? '}` +
        `${askMissingNatural(nextClient)}`,
      clientState: nextClient,
      duplicate: dup,
      action: null,
      whatsappUrl: ''
    };
  }

  if (intent === 'objection_price') {
    const lowest = [...plans].sort((a, b) => Number(a.price) - Number(b.price))[0];
    const perDay = lowest ? ` (lagbhag ₹${Math.round(lowest.price / Math.max(1, lowest.durationDays))}/din hi padta hai)` : '';
    return {
      reply:
        `Samajh sakti hoon! Budget tight ho to ${lowest ? `${lowest.name} sirf ${formatINR(lowest.price)}${perDay}` : 'starter monthly plan'} se start kar sakte ho.\n` +
        `Pehle ek free trial kar lo, jab comfortable lage tabhi decide karna. ${askMissingNatural(nextClient)}`,
      clientState: nextClient,
      duplicate: dup,
      action: null,
      whatsappUrl: ''
    };
  }

  if (intent === 'location') {
    return {
      reply:
        `Humara address hai: ${address} (${openTime}–${closeTime} open).\n` +
        `Ek free tour & trial ke liye aaoge? ${askMissingNatural(nextClient)}`,
      clientState: nextClient,
      duplicate: dup,
      action: null,
      whatsappUrl: ''
    };
  }

  if (intent === 'diet') {
    const sample = diets[0];
    return {
      reply:
        `Haan bilkul! Ghar ke simple khane (dal, paneer, soya, oats, eggs, chicken) se practical Indian diet chart banwa dete hain${sample ? ` — jaise ${sample.name} (${sample.calories} kcal, ${sample.proteinG}g protein)` : ''}.\n` +
        `Free body checkup ke saath personalized diet tips bhi milengi. ${askMissingNatural(nextClient)}`,
      clientState: nextClient,
      duplicate: dup,
      action: null,
      whatsappUrl: ''
    };
  }

  if (intent === 'classes') {
    const list = classes
      .slice(0, 3)
      .map((c) => `${c.name} (${c.daySchedule} ${c.timeSlot})`)
      .join(', ');
    return {
      reply:
        `${list ? `Group classes mein abhi ${list} chal rahi hain.` : 'Yoga, Zumba, CrossFit aur HIIT batches regular chalte hain.'}\n` +
        `Ek session free try kar lo — mazaa aayega! ${askMissingNatural(nextClient)}`,
      clientState: nextClient,
      duplicate: dup,
      action: null,
      whatsappUrl: ''
    };
  }

  if (intent === 'pt') {
    const trList = trainers
      .slice(0, 3)
      .map((t) => `${t.name} (${t.specialty})`)
      .join(', ');
    return {
      reply:
        `Personal training se form sahi rehta hai aur result fast aata hai${trList ? ` — coaches: ${trList}` : ''}.\n` +
        `Ek 20-min free coach session rakh du kya? ${askMissingNatural(nextClient)}`,
      clientState: nextClient,
      duplicate: dup,
      action: null,
      whatsappUrl: ''
    };
  }

  if (intent === 'workout') {
    return {
      reply:
        `Chinta mat karo, chahe beginner ho ya pehle se gym karte ho — pehle din body checkup karke ${nextClient.goal || 'aapke goal'} ke hisaab se simple workout split de dete hain.\n` +
        `${askMissingNatural(nextClient)}`,
      clientState: nextClient,
      duplicate: dup,
      action: null,
      whatsappUrl: ''
    };
  }

  if (intent === 'membership_help') {
    return {
      reply: `Sure${hiName ? ` ${hiName}` : ''}! Renewal, freeze ya receipt check karne ke liye apna registered mobile number bhej do, abhi dekh ke bata deti hoon.`,
      clientState: nextClient,
      duplicate: dup,
      action: null,
      whatsappUrl: ''
    };
  }

  if (intent === 'human') {
    return {
      reply: `Zaroor! Direct baat karne ke liye ${gymPhone || 'front desk'} par call/WhatsApp kar lo — ya apna number yahan daal do, hum khud callback kar lenge 😊`,
      clientState: nextClient,
      duplicate: dup,
      action: null,
      whatsappUrl: gymPhone ? buildWhatsAppUrl(gymPhone, `Hi ${gymName}, mujhe reception team se baat karni hai.`) : ''
    };
  }

  if (intent === 'ack') {
    return {
      reply: nextClient.phone
        ? `See you at the gym${hiName ? ` ${hiName}` : ''}! Sports shoes aur paani ki bottle le aana 🙌`
        : pickVariant(message, [
            `Welcome ji! Jab bhi gym dekhne ka mann ho, bas message drop kar dena 😊`,
            `Thik hai ji, koi bhi sawal ho to yahan pooch lena. Milte hain gym mein!`
          ]),
      clientState: nextClient,
      duplicate: dup,
      action: null,
      whatsappUrl: ''
    };
  }

  if (foundSlot && !nextClient.phone) {
    return {
      reply: `${foundSlot} badhiya slot hai — ${gymName} mein us waqt crowd bhi comfortable rehta hai!\n${askMissingNatural(nextClient)}`,
      clientState: nextClient,
      duplicate: dup,
      action: null,
      whatsappUrl: ''
    };
  }

  if (bareName && !nextClient.phone) {
    return {
      reply: `Nice to meet you ${nextClient.name} ji! ${nextClient.goal ? `${nextClient.goal} ke liye` : 'Free trial & gym tour ke liye'} bas apna WhatsApp number share kar do — time confirm kar deti hoon.`,
      clientState: nextClient,
      duplicate: dup,
      action: null,
      whatsappUrl: ''
    };
  }

  // Warm greeting / natural fallback
  const opener = pickVariant(message + (nextClient.name || ''), [
    `Hey${hiName ? ` ${hiName}` : ''}! Main Riya bol rahi hoon ${gymName} desk se 😊`,
    `Namaste${hiName ? ` ${hiName}` : ''}! ${gymName} mein welcome hai — Riya here.`
  ]);
  const body =
    intent === 'greeting'
      ? `Kaise help karoon? Fees, timing, diet ya free trial — jo poochna ho puch lo.`
      : `Aap fitness start karne ki soch rahe ho ya kuch specific poochna tha (fees, timing, diet)?`;

  return {
    reply: `${opener}\n${body} ${nextClient.goal || nextClient.slot ? askMissingNatural(nextClient) : ''}`.trim(),
    clientState: nextClient,
    duplicate: dup,
    action: null,
    whatsappUrl: ''
  };
}

/**
 * Safe public-only snapshot for shareable ?agent= AI Receptionist link.
 * ZERO member, lead, payment, or owner PII is ever included.
 */
export function buildPublicConciergeSnapshot({ gym = {}, plans = [], classes = [], diets = [], trainers = [] }) {
  return {
    gymName: String(gym?.name || 'IronPulse Fitness Studio').slice(0, 120),
    tagline: String(gym?.tagline || 'Taqat • Discipline • Smart Automation').slice(0, 160),
    phone: String(gym?.whatsapp || gym?.phone || '').slice(0, 30),
    address: String(gym?.address || '').slice(0, 200),
    city: String(gym?.city || '').slice(0, 80),
    openTime: String(gym?.openTime || '05:30').slice(0, 10),
    closeTime: String(gym?.closeTime || '22:30').slice(0, 10),
    gstEnabled: Boolean(gym?.gstEnabled),
    gstRate: Number(gym?.gstRate ?? 18),
    plans: plans.slice(0, 6).map((p) => ({
      name: String(p.name || '').slice(0, 80),
      durationDays: Number(p.durationDays || 30),
      price: Number(p.price || 0),
      perks: String(p.perks || '').slice(0, 120)
    })),
    classes: classes.slice(0, 5).map((c) => ({
      name: String(c.name || '').slice(0, 80),
      daySchedule: String(c.daySchedule || '').slice(0, 60),
      timeSlot: String(c.timeSlot || '').slice(0, 40)
    })),
    trainers: trainers.slice(0, 4).map((t) => ({
      name: String(t.name || '').slice(0, 80),
      specialty: String(t.specialty || '').slice(0, 80)
    })),
    diets: diets.slice(0, 2).map((d) => ({
      name: String(d.name || '').slice(0, 80),
      calories: Number(d.calories || 0),
      proteinG: Number(d.proteinG || 0)
    }))
  };
}

export function encodeConciergePayload(obj) {
  try {
    const bytes = new TextEncoder().encode(JSON.stringify(obj));
    let bin = '';
    for (let i = 0; i < bytes.length; i += 1) bin += String.fromCharCode(bytes[i]);
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  } catch {
    return '';
  }
}

export function decodeConciergePayload(token) {
  try {
    if (!token || token.length > 16000) return null;
    const b64 = String(token).replace(/-/g, '+').replace(/_/g, '/');
    const pad = b64 + '='.repeat((4 - (b64.length % 4)) % 4);
    const bin = atob(pad);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
    const parsed = JSON.parse(new TextDecoder().decode(bytes));
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) && parsed.gymName ? parsed : null;
  } catch {
    return null;
  }
}
