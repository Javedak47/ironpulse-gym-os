import { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Bot,
  CheckCircle2,
  Copy,
  ExternalLink,
  MessageCircle,
  RefreshCw,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
  UserCheck,
  UserPlus
} from 'lucide-react';
import {
  auditDuplicates,
  buildAiAlertOutreachPlan,
  buildPublicConciergeSnapshot,
  buildSmartAgentReply,
  encodeConciergePayload,
  findDuplicateMatch
} from '../lib/aiAgent.js';
import { buildWhatsAppUrl, formatTimeShort, todayISO } from '../lib/automation.js';
import QrCodeImg from './QrCode.jsx';

function renderSafeRichText(text) {
  const parts = String(text || '').split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, idx) =>
    part.startsWith('**') && part.endsWith('**') ? (
      <strong key={idx}>{part.slice(2, -2)}</strong>
    ) : (
      <span key={idx}>{part}</span>
    )
  );
}

const ADMIN_QUICK_PROMPTS = [
  'Plans & Fees kitne hain?',
  'Fat loss ke liye free trial book karna hai',
  'Gym timing aur address kya hai?',
  'Indian veg diet chart milta hai?',
  'Aaj ke sabhi alerts batao',
  'Mera naam Amit Verma, phone 9876543210, Fat Loss kal 7 AM'
];

export default function AiAgentView({
  gym,
  members = [],
  leads = [],
  plans = [],
  classes = [],
  trainers = [],
  diets = [],
  products = [],
  equipment = [],
  payments = [],
  automations = [],
  automationLogs = [],
  serverCapabilities = {},
  onUpsertLead,
  onDeleteLead,
  onMarkLeadConverted,
  onQueueOutreach,
  onOpenPublicAgent,
  onToast
}) {
  const [subTab, setSubTab] = useState('chat');
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [savedMsgIds, setSavedMsgIds] = useState({});
  const [clientState, setClientState] = useState({ name: '', phone: '', goal: '', slot: '' });
  const [messages, setMessages] = useState(() => [
    {
      id: 'welcome',
      isWelcome: true,
      role: 'bot',
      at: new Date().toISOString(),
      text: '',
      source: 'Riya • Front Desk'
    }
  ]);
  const [scanResult, setScanResult] = useState(null);
  const msgEndRef = useRef(null);

  const today = todayISO();

  const dupAudit = useMemo(
    () => auditDuplicates({ members, leads, automationLogs, today }),
    [members, leads, automationLogs, today]
  );

  const liveDup = useMemo(
    () =>
      findDuplicateMatch({
        phone: clientState.phone,
        name: clientState.name,
        members,
        leads
      }),
    [clientState.phone, clientState.name, members, leads]
  );

  const publicSnapshot = useMemo(
    () => buildPublicConciergeSnapshot({ gym, plans, classes, diets, trainers }),
    [gym, plans, classes, diets, trainers]
  );
  const publicAgentUrl = useMemo(() => {
    const token = encodeConciergePayload(publicSnapshot);
    return token ? `${window.location.origin}/?agent=${token}` : '';
  }, [publicSnapshot]);

  const sendMessage = async (rawText) => {
    const text = String(rawText ?? input).trim();
    if (!text || busy) return;
    setInput('');
    const userMsg = { id: `u-${Date.now()}`, role: 'user', at: new Date().toISOString(), text };
    const history = messages
      .filter((m) => !m.isWelcome)
      .slice(-6)
      .map((m) => ({ role: m.role, text: m.text }));
    setMessages((prev) => [...prev, userMsg]);
    setBusy(true);

    try {
      const localRes = buildSmartAgentReply({
        message: text,
        context: { gym, plans, classes, trainers, diets, members, leads, products, equipment, automationLogs },
        clientState,
        mode: 'admin'
      });

      let finalReply = localRes.reply;
      let sourceLabel = 'Riya • Front Desk';

      // Optionally enhance phrasing with Gemini Helium if server GEMINI_API_KEY is configured
      try {
        const res = await fetch('/api/ai-agent/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            message: text,
            history,
            publicSnapshot,
            clientState: localRes.clientState
          })
        });
        if (res.ok) {
          const data = await res.json();
          if (data?.mode === 'gemini' && data?.reply) {
            finalReply = data.reply;
            sourceLabel = 'Riya • Gemini Live';
          }
        }
      } catch {
        // Fallback smoothly to natural local response
      }

      setClientState(localRes.clientState);
      setMessages((prev) => [
        ...prev,
        {
          id: `b-${Date.now() + 1}`,
          role: 'bot',
          at: new Date().toISOString(),
          text: finalReply,
          action: localRes.action,
          whatsappUrl: localRes.whatsappUrl,
          duplicate: localRes.duplicate,
          source: sourceLabel
        }
      ]);
      setTimeout(() => msgEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' }), 40);
    } finally {
      setBusy(false);
    }
  };

  const handleRunAiScan = () => {
    const plan = buildAiAlertOutreachPlan({
      gym,
      members,
      leads,
      products,
      equipment,
      trainers,
      plans,
      payments,
      rules: automations,
      existingLogs: automationLogs,
      today
    });
    setScanResult(plan);
    onToast?.(
      `AI Scan complete: ${plan.outreachLogs.length} unique messages ready (${plan.skippedDuplicates.length} duplicates blocked).`,
      'ok'
    );
  };

  const handleQueueScan = async () => {
    if (!scanResult?.outreachLogs?.length) return;
    const ok = await onQueueOutreach?.(scanResult.outreachLogs, scanResult.membersToFreeze);
    if (ok) setScanResult(null);
  };

  const resetChat = () => {
    setClientState({ name: '', phone: '', goal: '', slot: '' });
    setMessages([
      {
        id: `reset-${Date.now()}`,
        role: 'bot',
        at: new Date().toISOString(),
        text: 'Nayi client conversation start ho gayi! Client ka message type karke Riya ka natural reply test karein.',
        source: 'Riya • Front Desk'
      }
    ]);
  };

  return (
    <>
      <div className="panel" style={{ paddingBlock: 12 }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
          <div className="tablist" role="tablist" aria-label="AI Agent sections">
            <button type="button" role="tab" className="tab-btn" aria-selected={subTab === 'chat'} onClick={() => setSubTab('chat')}>
              <Sparkles size={14} style={{ display: 'inline', verticalAlign: 'middle', marginInlineEnd: 5 }} aria-hidden="true" />
              Live Client Chat
            </button>
            <button type="button" role="tab" className="tab-btn" aria-selected={subTab === 'alerts'} onClick={() => setSubTab('alerts')}>
              Sabhi Alerts &amp; New Member AI
            </button>
            <button type="button" role="tab" className="tab-btn" aria-selected={subTab === 'dups'} onClick={() => setSubTab('dups')}>
              Duplicate Shield {dupAudit.totalIssues > 0 ? `(${dupAudit.totalIssues})` : ''}
            </button>
            <button type="button" role="tab" className="tab-btn" aria-selected={subTab === 'share'} onClick={() => setSubTab('share')}>
              Public Bot Link
            </button>
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button type="button" className="btn btn-sm" onClick={() => onOpenPublicAgent?.(publicSnapshot)}>
              <ExternalLink size={14} aria-hidden="true" /> Client View Preview
            </button>
            <button type="button" className="btn btn-primary btn-sm" onClick={() => { setSubTab('alerts'); handleRunAiScan(); }}>
              <RefreshCw size={14} aria-hidden="true" /> Smart AI Scan
            </button>
          </div>
        </div>
      </div>

      {subTab === 'chat' ? (
        <div className="grid-aside">
          <div className="panel">
            <div className="panel-header">
              <div>
                <h2 className="panel-title">AI Receptionist &amp; Gym-Visit Closer</h2>
                <p className="panel-sub">Client ke sawal poochein, free trial book karein — duplicate auto-block hota hai</p>
              </div>
              <button type="button" className="btn btn-sm" onClick={resetChat}>
                Nayi Chat
              </button>
            </div>

            <div className="chip-row" style={{ marginBlockEnd: 10 }}>
              {ADMIN_QUICK_PROMPTS.map((q) => (
                <button key={q} type="button" className="chip" onClick={() => sendMessage(q)}>
                  {q}
                </button>
              ))}
            </div>

            <div className="agent-chat-shell">
              <div className="agent-messages" aria-live="polite" aria-label="AI Agent conversation">
                {messages.map((m) => {
                  const displayText = m.isWelcome
                    ? `Hey! Main **${gym?.name || 'My Gym'}** desk se Riya baat kar rahi hoon 😊\n` +
                      `• Client chats natural WhatsApp tone mein test karein (no robotic AI feel).\n` +
                      `• **New Member onboarding** aur **sabhi alerts** duplicate-free handle hote hain.\n` +
                      `• Phone match hone par existing member/lead duplicate automatically rukta hai.`
                    : m.text;
                  const isSaved = Boolean(savedMsgIds[m.id]);
                  return (
                  <div key={m.id} className={`agent-bubble ${m.role}`}>
                    <div>{renderSafeRichText(displayText)}</div>
                    {m.role === 'bot' && (m.action || m.whatsappUrl) ? (
                      <div className="agent-actions-bar">
                        {m.action?.type === 'save_lead' || m.action?.type === 'update_lead' ? (
                          <button
                            type="button"
                            className={`btn btn-sm ${isSaved ? '' : 'btn-primary'}`}
                            disabled={isSaved}
                            onClick={async () => {
                              const ok = await onUpsertLead?.(m.action.leadPayload);
                              if (ok) setSavedMsgIds((prev) => ({ ...prev, [m.id]: true }));
                            }}
                          >
                            {isSaved ? <CheckCircle2 size={14} aria-hidden="true" /> : <UserPlus size={14} aria-hidden="true" />}
                            {isSaved
                              ? 'Saved ✓'
                              : m.action.type === 'update_lead'
                                ? 'Existing Lead Update'
                                : 'CRM mein Save Karein'}
                          </button>
                        ) : null}
                        {m.action?.type === 'open_alerts' ? (
                          <button type="button" className="btn btn-primary btn-sm" onClick={() => { setSubTab('alerts'); handleRunAiScan(); }}>
                            <Bot size={14} aria-hidden="true" /> Alerts Scan Karein
                          </button>
                        ) : null}
                        {m.whatsappUrl ? (
                          <a className="btn btn-whatsapp btn-sm" href={m.whatsappUrl} target="_blank" rel="noopener noreferrer">
                            <MessageCircle size={14} aria-hidden="true" /> WhatsApp Bhejein
                          </a>
                        ) : null}
                      </div>
                    ) : null}
                    <span className="agent-bubble-meta">
                      {m.source ? `${m.source}${m.at ? ` • ${formatTimeShort(m.at)}` : ''}` : m.at ? formatTimeShort(m.at) : ''}
                    </span>
                  </div>
                  );
                })}
                {busy ? (
                  <div className="agent-bubble bot" aria-label="Typing">
                    <div className="typing-dots">
                      <span />
                      <span />
                      <span />
                    </div>
                  </div>
                ) : null}
                <div ref={msgEndRef} />
              </div>

              <form
                className="agent-composer"
                onSubmit={(e) => {
                  e.preventDefault();
                  sendMessage(input);
                }}
              >
                <label htmlFor="ai-chat-input" className="visually-hidden">Client message</label>
                <input
                  id="ai-chat-input"
                  type="text"
                  maxLength={800}
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  placeholder="Jaise: mera naam Rohit, phone 9876543210, Fat Loss kal subah 7 AM trial"
                />
                <button type="submit" className="btn btn-primary" disabled={busy || !input.trim()} aria-label="Send message">
                  <Send size={16} aria-hidden="true" />
                </button>
              </form>
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div className="panel">
              <h2 className="panel-title" style={{ marginBlockEnd: 10 }}>Detected Lead Profile</h2>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8, fontSize: '0.88rem' }}>
                <div><span className="field-hint">Naam:</span> <strong>{clientState.name || '—'}</strong></div>
                <div><span className="field-hint">Phone:</span> <strong className="tabular">{clientState.phone || '—'}</strong></div>
                <div><span className="field-hint">Goal:</span> <strong>{clientState.goal || '—'}</strong></div>
                <div><span className="field-hint">Preferred Slot:</span> <strong>{clientState.slot || '—'}</strong></div>
              </div>
              <hr className="divider" />
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                {liveDup.isDuplicate ? (
                  <span className="badge badge-warn">
                    <AlertTriangle size={13} style={{ display: 'inline', verticalAlign: 'middle', marginInlineEnd: 4 }} aria-hidden="true" />
                    {liveDup.kind === 'member' ? 'Already Member' : 'Duplicate Prevented'}
                  </span>
                ) : clientState.phone ? (
                  <span className="badge badge-ok">
                    <ShieldCheck size={13} style={{ display: 'inline', verticalAlign: 'middle', marginInlineEnd: 4 }} aria-hidden="true" />
                    Clean New Lead
                  </span>
                ) : (
                  <span className="badge badge-neutral">Waiting for phone</span>
                )}
              </div>
              {liveDup.reason ? <p className="field-hint" style={{ marginBlockStart: 8 }}>{liveDup.reason}</p> : null}
            </div>

            <div className="panel">
              <h2 className="panel-title" style={{ marginBlockEnd: 8 }}>Duplicate Shield Status</h2>
              <div className="kpi-grid" style={{ gridTemplateColumns: 'repeat(2, 1fr)' }}>
                <div>
                  <span className="field-hint">Dup Issues</span>
                  <div style={{ fontSize: '1.6rem', fontWeight: 800 }} className={dupAudit.totalIssues ? 'text-warn tabular' : 'text-ok tabular'}>
                    {dupAudit.totalIssues}
                  </div>
                </div>
                <div>
                  <span className="field-hint">Active Leads</span>
                  <div style={{ fontSize: '1.6rem', fontWeight: 800 }} className="tabular">
                    {leads.filter((l) => l.stage !== 'converted' && l.stage !== 'lost').length}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {subTab === 'alerts' ? (
        <div className="panel">
          <div className="panel-header">
            <div>
              <h2 className="panel-title">All Alerts, New Member Onboarding &amp; Lead Trial AI</h2>
              <p className="panel-sub">Ek scan mein saare reminders, naye members ka welcome, aur leads ko gym bulane ke messages — zero duplicate guarantee</p>
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button type="button" className="btn btn-sm" onClick={handleRunAiScan}>
                <RefreshCw size={14} aria-hidden="true" /> Scan Karein
              </button>
              {scanResult?.outreachLogs?.length ? (
                <button type="button" className="btn btn-primary btn-sm" onClick={handleQueueScan}>
                  <CheckCircle2 size={14} aria-hidden="true" /> Queue {scanResult.outreachLogs.length} Unique Messages
                </button>
              ) : null}
            </div>
          </div>

          {!scanResult ? (
            <div className="empty-state">
              <strong>AI Outreach Scan Ready Hai</strong>
              "Scan Karein" dabayein to agent saare active alerts, Day 0–7 new members, aur pending leads check karke duplicate-free WhatsApp drafts bana dega.
            </div>
          ) : (
            <>
              <div className="kpi-grid" style={{ marginBlockEnd: 16 }}>
                <div className="kpi-card">
                  <div className="kpi-top"><span>New Member Onboarding</span><UserCheck size={16} color="var(--ok)" aria-hidden="true" /></div>
                  <div className="kpi-value">{scanResult.counts.onboarding}</div>
                </div>
                <div className="kpi-card">
                  <div className="kpi-top"><span>Lead Gym Invites</span><UserPlus size={16} color="var(--brand)" aria-hidden="true" /></div>
                  <div className="kpi-value">{scanResult.counts.leadInvites}</div>
                </div>
                <div className="kpi-card">
                  <div className="kpi-top"><span>Rule / Ops Alerts</span><Bot size={16} color="var(--info)" aria-hidden="true" /></div>
                  <div className="kpi-value">{scanResult.counts.ruleAlerts}</div>
                </div>
                <div className="kpi-card">
                  <div className="kpi-top"><span>Duplicates Blocked</span><ShieldCheck size={16} color="var(--warn)" aria-hidden="true" /></div>
                  <div className="kpi-value text-warn">{scanResult.skippedDuplicates.length}</div>
                </div>
              </div>

              {scanResult.outreachLogs.length ? (
                <div tabIndex={0} role="region" aria-label="AI generated outreach queue" className="table-wrapper">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th scope="col">Target</th>
                        <th scope="col">Type</th>
                        <th scope="col">AI Message Draft</th>
                        <th scope="col">Send</th>
                      </tr>
                    </thead>
                    <tbody>
                      {scanResult.outreachLogs.map((log, idx) => (
                        <tr key={`${log.ruleId}-${log.targetId}-${idx}`}>
                          <th scope="row">
                            <div>{log.targetName}</div>
                            <span className="field-hint tabular">{log.phone || 'Internal Alert'}</span>
                          </th>
                          <td data-label="Type"><span className="badge badge-info">{log.ruleName.replace('AI Agent: ', '')}</span></td>
                          <td data-label="Message" style={{ maxInlineSize: 420 }}>{log.message}</td>
                          <td data-label="Send">
                            {log.phone ? (
                              <a
                                className="btn btn-whatsapp btn-sm"
                                href={buildWhatsAppUrl(log.phone, log.message)}
                                target="_blank"
                                rel="noopener noreferrer"
                              >
                                <MessageCircle size={13} aria-hidden="true" /> WhatsApp
                              </a>
                            ) : (
                              <span className="badge badge-neutral">App Alert</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="empty-state">
                  <strong>Zero Pending Unique Messages</strong>
                  Aaj ke saare eligible clients ko pehle hi queue/send kiya ja chuka hai (ya koi naya trigger nahi mila).
                </div>
              )}

              {scanResult.skippedDuplicates.length ? (
                <div style={{ marginBlockStart: 16 }}>
                  <h3 style={{ margin: '0 0 8px', fontSize: '0.94rem' }}>Blocked Duplicates (Spam Rok diya gaya)</h3>
                  <ul className="alert-list">
                    {scanResult.skippedDuplicates.slice(0, 10).map((s, i) => (
                      <li key={i} className="alert-item">
                        <div>
                          <strong>{s.targetName} ({s.phone || s.category})</strong>
                          <span>{s.reason}</span>
                        </div>
                        <span className="badge badge-warn">Blocked</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </>
          )}
        </div>
      ) : null}

      {subTab === 'dups' ? (
        <div className="grid-2">
          <div className="panel">
            <h2 className="panel-title" style={{ marginBlockEnd: 8 }}>Duplicate Leads (Same 10-Digit Phone)</h2>
            {!dupAudit.leadDuplicates.length ? (
              <p className="field-hint">
                <ShieldCheck size={15} color="var(--ok)" style={{ display: 'inline', verticalAlign: 'middle', marginInlineEnd: 4 }} aria-hidden="true" />
                Koi duplicate lead phone nahi mila! (+91 / 0 / spaces normalized check)
              </p>
            ) : (
              <ul className="alert-list">
                {dupAudit.leadDuplicates.map((g) => (
                  <li key={g.phoneKey} className="alert-item" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 8 }}>
                    <strong>Phone Key: {g.phoneKey} ({g.items.length} records)</strong>
                    {g.items.map((l, idx) => (
                      <div key={l.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                        <span>{l.name} — {l.stage} ({l.phone})</span>
                        {idx > 0 ? (
                          onDeleteLead ? (
                            <button type="button" className="btn btn-danger btn-sm" onClick={() => onDeleteLead(l)}>
                              <Trash2 size={13} aria-hidden="true" /> Duplicate Hatayein
                            </button>
                          ) : (
                            <span className="badge badge-warn">Duplicate (Owner only)</span>
                          )
                        ) : (
                          <span className="badge badge-ok">Keep</span>
                        )}
                      </div>
                    ))}
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="panel">
            <h2 className="panel-title" style={{ marginBlockEnd: 8 }}>Leads jo Pehle se Member Hain</h2>
            {!dupAudit.leadMatchesMember.length ? (
              <p className="field-hint">
                <ShieldCheck size={15} color="var(--ok)" style={{ display: 'inline', verticalAlign: 'middle', marginInlineEnd: 4 }} aria-hidden="true" />
                Koi active lead existing member se duplicate nahi ho rahi!
              </p>
            ) : (
              <ul className="alert-list">
                {dupAudit.leadMatchesMember.map((hit) => (
                  <li key={hit.lead.id} className="alert-item">
                    <div>
                      <strong>Lead: {hit.lead.name} = Member: {hit.member.name} ({hit.member.code})</strong>
                      <span>Phone {hit.phoneKey} already member directory mein hai.</span>
                    </div>
                    <button type="button" className="btn btn-primary btn-sm" onClick={() => onMarkLeadConverted?.(hit.lead)}>
                      <UserCheck size={13} aria-hidden="true" /> Mark Converted
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="panel" style={{ gridColumn: '1 / -1' }}>
            <h2 className="panel-title" style={{ marginBlockEnd: 8 }}>Same-Day Duplicate Automation Logs</h2>
            {!dupAudit.logDuplicates.length ? (
              <p className="field-hint">
                <ShieldCheck size={15} color="var(--ok)" style={{ display: 'inline', verticalAlign: 'middle', marginInlineEnd: 4 }} aria-hidden="true" />
                Aaj ke outbox mein koi duplicate message nahi hai!
              </p>
            ) : (
              <ul className="alert-list">
                {dupAudit.logDuplicates.map((d) => (
                  <li key={d.key} className="alert-item">
                    <div>
                      <strong>{d.items[0].targetName} — {d.items[0].ruleName}</strong>
                      <span>{d.items.length} entries same day ({d.key}). Audit history lock hai, naye duplicates AI Scan rok raha hai.</span>
                    </div>
                    <span className="badge badge-warn">{d.items.length}x</span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {dupAudit.memberDuplicates?.length ? (
            <div className="panel" style={{ gridColumn: '1 / -1' }}>
              <h2 className="panel-title" style={{ marginBlockEnd: 8 }}>Duplicate Members (Same 10-Digit Phone)</h2>
              <ul className="alert-list">
                {dupAudit.memberDuplicates.map((g) => (
                  <li key={g.phoneKey} className="alert-item" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 6 }}>
                    <strong>Phone Key: {g.phoneKey} ({g.items.length} members)</strong>
                    {g.items.map((m) => (
                      <div key={m.id} className="field-hint">
                        {m.name} ({m.code || 'Member'}) — {m.planName || 'Plan'} ({m.phone})
                      </div>
                    ))}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>
      ) : null}

      {subTab === 'share' ? (
        <div className="grid-aside">
          <div className="panel">
            <h2 className="panel-title" style={{ marginBlockEnd: 6 }}>Public AI Receptionist Link (Instagram Bio / WhatsApp)</h2>
            <p className="field-hint" style={{ marginBlockEnd: 12 }}>
              Naye clients is link par click karke AI Agent se plans, timing, diet aur free trial booking par baat kar sakte hain. Is link mein <strong>koi member/payment PII nahi</strong> hota — sirf public gym info hoti hai.
            </p>
            {!publicSnapshot.phone ? (
              <div className="auth-banner" role="alert" style={{ marginBlockEnd: 12 }}>
                <span>Gym WhatsApp / Phone number abhi set nahi hai. Link share karne se pehle <strong>Settings</strong> mein WhatsApp number save karein taaki trial booking confirm ho sake.</span>
              </div>
            ) : null}
            <div className="upi-pay-box">
              <div className="upi-qr-frame">
                <QrCodeImg value={publicAgentUrl} size={136} alt="Public AI Receptionist QR Code" />
              </div>
              <div style={{ flex: 1, minInlineSize: 180, display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div className="field-hint" style={{ wordBreak: 'break-all' }}>
                  {publicAgentUrl.slice(0, 110)}...
                </div>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={() => {
                      navigator.clipboard?.writeText(publicAgentUrl);
                      onToast?.('Public AI Receptionist link copy ho gaya!', 'ok');
                    }}
                  >
                    <Copy size={14} aria-hidden="true" /> Copy Bot Link
                  </button>
                  <button type="button" className="btn btn-sm" onClick={() => onOpenPublicAgent?.(publicSnapshot)}>
                    <ExternalLink size={14} aria-hidden="true" /> Open Client Bot
                  </button>
                  <a
                    className="btn btn-whatsapp btn-sm"
                    href={buildWhatsAppUrl('', `Namaste! ${gym?.name || 'Our gym'} ke plans, diet aur FREE Trial slot ke liye hamare AI Assistant se baat karein: ${publicAgentUrl}`)}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <MessageCircle size={14} aria-hidden="true" /> Share Status
                  </a>
                </div>
              </div>
            </div>
          </div>

          <div className="panel">
            <h2 className="panel-title" style={{ marginBlockEnd: 10 }}>AI &amp; WhatsApp Engine Status</h2>
            <ul className="alert-list">
              <li className="alert-item">
                <div>
                  <strong>Smart Hinglish Sales AI</strong>
                  <span>Plans, timing, objections, trial booking &amp; duplicate check (built-in)</span>
                </div>
                <span className="badge badge-ok">Active</span>
              </li>
              <li className="alert-item">
                <div>
                  <strong>Gemini Helium LLM Upgrade</strong>
                  <span>
                    {serverCapabilities?.aiConfigured
                      ? 'Server par GEMINI_API_KEY active hai — multi-turn Hinglish AI live chal raha hai'
                      : 'Server par GEMINI_API_KEY set hone par natural AI auto-ON hota hai'}
                  </span>
                </div>
                <span className={`badge ${serverCapabilities?.aiConfigured ? 'badge-ok' : 'badge-neutral'}`}>
                  {serverCapabilities?.aiConfigured ? 'Live' : 'Optional'}
                </span>
              </li>
              <li className="alert-item">
                <div>
                  <strong>WhatsApp Delivery Mode</strong>
                  <span>
                    {serverCapabilities?.whatsappAutoSend
                      ? 'Meta WhatsApp Cloud API connected — 24×7 auto-reply & direct send active'
                      : 'Abhi 1-click wa.me outbox active hai (24×7 auto-reply ke liye Meta Cloud API keys chahiye)'}
                  </span>
                </div>
                <span className={`badge ${serverCapabilities?.whatsappAutoSend ? 'badge-ok' : 'badge-warn'}`}>
                  {serverCapabilities?.whatsappAutoSend ? 'Cloud API Live' : '1-Click'}
                </span>
              </li>
            </ul>
          </div>
        </div>
      ) : null}
    </>
  );
}
