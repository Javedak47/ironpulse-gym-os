import { useMemo, useState } from 'react';
import {
  Bot,
  Check,
  Copy,
  Edit2,
  Megaphone,
  MessageCircle,
  Plus,
  Send,
  Trash2,
  Zap
} from 'lucide-react';
import {
  CAMPAIGN_PRESETS,
  STARTER_AUTOMATION_RULES,
  TRIGGER_LABELS,
  buildCampaignLogs,
  buildWhatsAppUrl,
  deriveMemberStatus,
  formatTimeShort,
  renderTemplate,
  todayISO
} from '../lib/automation.js';
import Modal from './Modal.jsx';

const TOKENS = ['{{name}}', '{{code}}', '{{plan}}', '{{expiry}}', '{{days}}', '{{amount}}', '{{gym}}', '{{item}}'];

export default function AutomationsView({
  gym,
  members = [],
  leads = [],
  automations,
  automationLogs,
  whatsappAutoSend = false,
  onSendViaApi,
  onRunAutomations,
  onAddStarterRules,
  onToggleRule,
  onSaveRule,
  onDeleteRule,
  onUpdateLogStatus,
  onBulkUpdateLogs,
  onQueueCampaign,
  onToast
}) {
  const [subTab, setSubTab] = useState('rules');
  const [sendingId, setSendingId] = useState('');
  const [openedLogIds, setOpenedLogIds] = useState({});
  const [modalOpen, setModalOpen] = useState(false);
  const [editingRule, setEditingRule] = useState(null);
  const [form, setForm] = useState({
    name: '',
    triggerType: 'expiry_before',
    daysThreshold: 5,
    channel: 'whatsapp',
    enabled: true,
    template: ''
  });

  // Bulk WhatsApp Campaign Broadcast state
  const [campName, setCampName] = useState('Diwali Fitness Offer');
  const [audience, setAudience] = useState('all_members');
  const [campTemplate, setCampTemplate] = useState(CAMPAIGN_PRESETS[0].template);
  const [outboxFilter, setOutboxFilter] = useState('all');

  const today = todayISO();

  const recipients = useMemo(() => {
    if (audience === 'leads') {
      return leads.filter((l) => l.stage !== 'converted' && l.stage !== 'lost').map((l) => ({ ...l, _targetType: 'lead' }));
    }
    return members
      .filter((m) => {
        const st = deriveMemberStatus(m, today);
        if (audience === 'all_members') return true;
        if (audience === 'active') return st === 'active' || st === 'expiring';
        if (audience === 'expiring') return st === 'expiring';
        if (audience === 'overdue') return st === 'overdue' || Number(m.dueAmount) > 0;
        if (audience === 'frozen') return st === 'frozen';
        if (audience === 'fat_loss') return String(m.goal || '').toLowerCase().includes('fat');
        if (audience === 'muscle') return String(m.goal || '').toLowerCase().includes('muscle');
        return true;
      })
      .map((m) => ({ ...m, _targetType: 'member' }));
  }, [audience, members, leads, today]);

  const campPreview = renderTemplate(campTemplate, {
    name: recipients[0]?.name || 'Aarav Sharma',
    gym: gym?.name || 'IronPulse Fitness Studio',
    plan: recipients[0]?.planName || 'Quarterly Transformation',
    expiry: recipients[0]?.expiryDate || '30 Dec 2026',
    amount: recipients[0]?.dueAmount || '5,800',
    code: recipients[0]?.code || 'IP-1001'
  });

  const handleQueueCampaign = async (e) => {
    e.preventDefault();
    if (!recipients.length) {
      onToast?.('Is audience group mein koi recipient nahi hai.', 'err');
      return;
    }
    const logs = buildCampaignLogs({
      campaignName: campName,
      recipients,
      template: campTemplate,
      gymName: gym?.name
    });
    const ok = await onQueueCampaign(logs);
    if (ok) setSubTab('outbox');
  };

  const openNew = () => {
    setEditingRule(null);
    setForm({
      name: '',
      triggerType: 'expiry_before',
      daysThreshold: 3,
      channel: 'whatsapp',
      enabled: true,
      template: 'Namaste {{name}} ji! Aapka {{gym}} {{plan}} {{expiry}} ko expire ho raha hai. Fees: {{amount}}.'
    });
    setModalOpen(true);
  };

  const openEdit = (rule) => {
    setEditingRule(rule);
    setForm({
      name: rule.name || '',
      triggerType: rule.triggerType || 'expiry_before',
      daysThreshold: rule.daysThreshold ?? 3,
      channel: rule.channel || 'whatsapp',
      enabled: rule.enabled !== false,
      template: rule.template || ''
    });
    setModalOpen(true);
  };

  const submitRule = async (e) => {
    e.preventDefault();
    const payload = {
      ...form,
      daysThreshold: Number(form.daysThreshold || 0),
      runCount: editingRule?.runCount || 0,
      lastRunAt: editingRule?.lastRunAt || ''
    };
    if (!editingRule) {
      payload.createdAt = new Date().toISOString();
    } else if (editingRule.createdAt) {
      payload.createdAt = editingRule.createdAt;
    }
    const ok = await onSaveRule(payload, editingRule?.id);
    if (ok) setModalOpen(false);
  };

  const previewMsg = renderTemplate(form.template, {
    name: 'Aarav Sharma',
    code: 'IP-1001',
    plan: 'Quarterly Transformation',
    expiry: '26 Dec 2026',
    days: form.daysThreshold || 3,
    amount: '₹5,800',
    gym: gym?.name || 'IronPulse Fitness',
    item: 'Creatine Monohydrate'
  });

  const queuedCount = automationLogs.filter((l) => l.status === 'queued').length;

  return (
    <>
      <div className="panel" style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 14 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <div className="avatar-circle" style={{ borderRadius: 12, background: 'var(--brand-soft)', color: 'var(--brand)' }}>
            <Bot size={22} aria-hidden="true" />
          </div>
          <div>
            <h2 className="panel-title">Smart Automation Engine &amp; Broadcasts</h2>
            <p className="panel-sub">Fees reminder, auto-freeze, festive WhatsApp campaign aur outbox ek hi jagah.</p>
          </div>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button type="button" className="btn" onClick={openNew}>
            <Plus size={15} aria-hidden="true" /> Naya Rule
          </button>
          <button type="button" className="btn btn-primary" onClick={onRunAutomations}>
            <Zap size={16} aria-hidden="true" /> Scan &amp; Queue Now
          </button>
        </div>
      </div>

      <div className="panel" style={{ paddingBlock: 8 }}>
        <div className="tablist" role="tablist" aria-label="Automation views">
          <button type="button" role="tab" className="tab-btn" aria-selected={subTab === 'rules'} onClick={() => setSubTab('rules')}>
            Automation Rules ({automations.length})
          </button>
          <button type="button" role="tab" className="tab-btn" aria-selected={subTab === 'campaign'} onClick={() => setSubTab('campaign')}>
            Campaign Broadcast
          </button>
          <button type="button" role="tab" className="tab-btn" aria-selected={subTab === 'outbox'} onClick={() => setSubTab('outbox')}>
            WhatsApp Outbox ({queuedCount} pending)
          </button>
        </div>
      </div>

      {subTab === 'rules' ? (
        automations.length ? (
        <div className="grid-2">
          {automations.map((rule) => (
            <div key={rule.id} className="panel" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 }}>
                <div>
                  <span className="badge badge-info" style={{ marginBlockEnd: 6 }}>
                    {TRIGGER_LABELS[rule.triggerType] || rule.triggerType}
                  </span>
                  <h3 style={{ margin: 0, fontSize: '1rem' }}>{rule.name}</h3>
                </div>
                <button
                  type="button"
                  className="switch-btn"
                  aria-pressed={Boolean(rule.enabled)}
                  aria-label={`${rule.name} ${rule.enabled ? 'band' : 'chalu'} karein`}
                  onClick={() => onToggleRule(rule)}
                >
                  <span className="switch-track"><span className="switch-thumb" /></span>
                </button>
              </div>

              <div style={{ padding: '10px 12px', borderRadius: 8, background: 'var(--surface-2)', fontSize: '0.84rem', color: 'var(--ink)' }}>
                {rule.template}
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                <span className="field-hint">
                  Channel: <strong>{rule.channel}</strong> • Trigger: {rule.daysThreshold}d • Runs: {rule.runCount || 0}
                </span>
                <div className="row-actions">
                  <button type="button" className="btn btn-sm" onClick={() => openEdit(rule)}>
                    <Edit2 size={13} aria-hidden="true" /> Edit
                  </button>
                  {onDeleteRule ? (
                    <button type="button" className="icon-btn" onClick={() => onDeleteRule(rule)} aria-label="Rule delete" style={{ color: 'var(--danger)' }}>
                      <Trash2 size={14} aria-hidden="true" />
                    </button>
                  ) : null}
                </div>
              </div>
            </div>
          ))}
        </div>
        ) : (
          <div className="panel empty-state" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10 }}>
            <strong>Abhi koi automation rule nahi bana hai</strong>
            <span>Expiry reminder, overdue fees, absent win-back aur birthday wish rules ek click mein add karein.</span>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              {onAddStarterRules ? (
                <button type="button" className="btn btn-primary btn-sm" onClick={() => onAddStarterRules(STARTER_AUTOMATION_RULES)}>
                  <Zap size={14} aria-hidden="true" /> Recommended Rules Add Karein ({STARTER_AUTOMATION_RULES.length})
                </button>
              ) : null}
              <button type="button" className="btn btn-sm" onClick={openNew}>
                <Plus size={14} aria-hidden="true" /> Custom Rule Banayein
              </button>
            </div>
          </div>
        )
      ) : null}

      {subTab === 'campaign' ? (
        <div className="grid-aside">
          <form className="panel" onSubmit={handleQueueCampaign}>
            <div className="panel-header">
              <div>
                <h2 className="panel-title" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <Megaphone size={18} color="var(--brand)" aria-hidden="true" /> Bulk WhatsApp Campaign Builder
                </h2>
                <p className="panel-sub">Festival offer ya batch announcement sab targeted members ke liye queue karein</p>
              </div>
            </div>

            <div className="chip-row" style={{ marginBlockEnd: 14 }}>
              {CAMPAIGN_PRESETS.map((pr) => (
                <button
                  key={pr.id}
                  type="button"
                  className="chip"
                  aria-pressed={campName === pr.title}
                  onClick={() => {
                    setCampName(pr.title);
                    setCampTemplate(pr.template);
                  }}
                >
                  {pr.title}
                </button>
              ))}
            </div>

            <div className="form-grid">
              <div className="field">
                <label htmlFor="cmp-name">Campaign Name *</label>
                <input id="cmp-name" type="text" required maxLength={100} value={campName} onChange={(e) => setCampName(e.target.value)} />
              </div>
              <div className="field">
                <label htmlFor="cmp-aud">Target Audience</label>
                <select id="cmp-aud" value={audience} onChange={(e) => setAudience(e.target.value)}>
                  <option value="all_members">Sabhi Members ({members.length})</option>
                  <option value="active">Active &amp; Expiring</option>
                  <option value="expiring">Expiring ≤7 Days</option>
                  <option value="overdue">Overdue / Fees Due</option>
                  <option value="frozen">Frozen / Paused</option>
                  <option value="fat_loss">Goal: Fat Loss</option>
                  <option value="muscle">Goal: Muscle Gain</option>
                  <option value="leads">Pending Trial Leads ({leads.filter((l) => l.stage !== 'converted' && l.stage !== 'lost').length})</option>
                </select>
              </div>
              <div className="field span-2">
                <label htmlFor="cmp-tpl">Offer Message Template *</label>
                <textarea id="cmp-tpl" required maxLength={1000} rows={4} value={campTemplate} onChange={(e) => setCampTemplate(e.target.value)} />
                <div className="template-chips">
                  {TOKENS.map((tok) => (
                    <button key={tok} type="button" className="token-chip" onClick={() => setCampTemplate((prev) => `${prev} ${tok}`.slice(0, 1000))}>
                      {tok}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBlockStart: 16, flexWrap: 'wrap', gap: 10 }}>
              <span className="badge badge-info">{recipients.length} recipients selected</span>
              <button type="submit" className="btn btn-primary" disabled={!recipients.length}>
                <Send size={15} aria-hidden="true" /> Outbox mein Queue Karo ({recipients.length})
              </button>
            </div>
          </form>

          <div className="panel">
            <h2 className="panel-title" style={{ marginBlockEnd: 8 }}>Live Sample Preview</h2>
            <div style={{ padding: 14, borderRadius: 12, background: 'var(--ok-soft)', border: '1px solid color-mix(in oklab, var(--ok) 32%, var(--border))', fontSize: '0.88rem' }}>
              {campPreview}
            </div>
            <hr className="divider" />
            <h3 style={{ margin: '0 0 8px', fontSize: '0.9rem' }}>Matched Recipients ({recipients.length})</h3>
            <ul className="alert-list">
              {recipients.slice(0, 6).map((r) => (
                <li key={r.id} className="alert-item" style={{ padding: '8px 10px' }}>
                  <strong>{r.name}</strong>
                  <span className="tabular">{r.phone}</span>
                </li>
              ))}
              {recipients.length > 6 ? <li className="field-hint">+ {recipients.length - 6} aur log...</li> : null}
            </ul>
          </div>
        </div>
      ) : null}

      {subTab === 'outbox' ? (() => {
        const sortedLogs = [...automationLogs]
          .sort((a, b) => String(b.triggeredAt || '').localeCompare(String(a.triggeredAt || '')))
          .filter((l) => outboxFilter === 'all' || l.status === outboxFilter);
        return (
          <>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBlockEnd: 10 }}>
              <div className="chip-row" role="group" aria-label="Outbox status filter">
                {[
                  ['all', `Sabhi (${automationLogs.length})`],
                  ['queued', `Queued (${queuedCount})`],
                  ['sent', `Sent (${automationLogs.filter((l) => l.status === 'sent').length})`],
                  ['dismissed', `Dismissed (${automationLogs.filter((l) => l.status === 'dismissed').length})`]
                ].map(([val, label]) => (
                  <button key={val} type="button" className="chip" aria-pressed={outboxFilter === val} onClick={() => setOutboxFilter(val)}>
                    {label}
                  </button>
                ))}
              </div>
              {queuedCount > 0 && onBulkUpdateLogs ? (
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() => onBulkUpdateLogs(automationLogs.filter((l) => l.status === 'queued'), 'sent')}
                  >
                    <Check size={13} aria-hidden="true" /> Mark All Sent
                  </button>
                  <button
                    type="button"
                    className="btn btn-sm btn-ghost"
                    onClick={() => onBulkUpdateLogs(automationLogs.filter((l) => l.status === 'queued'), 'dismissed')}
                  >
                    Skip All ({queuedCount})
                  </button>
                </div>
              ) : null}
            </div>
            <div tabIndex={0} role="region" aria-label="Automation message outbox" className="table-wrapper">
              <table className="data-table">
                <thead>
                  <tr>
                    <th scope="col">Target</th>
                    <th scope="col">Rule / Campaign</th>
                    <th scope="col">Message</th>
                    <th scope="col">Time</th>
                    <th scope="col">Status</th>
                    <th scope="col">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {sortedLogs.map((log) => {
                    const isOpened = Boolean(openedLogIds[log.id]);
                    return (
                    <tr key={log.id}>
                      <th scope="row">
                        <div>{log.targetName}</div>
                        <span className="field-hint">{log.phone || log.targetType}</span>
                      </th>
                      <td data-label="Rule / Campaign">{log.ruleName}</td>
                      <td data-label="Message" style={{ maxInlineSize: 320 }}>
                        <span style={{ fontSize: '0.82rem' }}>{log.message}</span>
                      </td>
                      <td data-label="Time" className="tabular">{formatTimeShort(log.triggeredAt)}</td>
                      <td data-label="Status">
                        <span className={`badge ${log.status === 'sent' ? 'badge-ok' : log.status === 'dismissed' ? 'badge-neutral' : isOpened ? 'badge-info' : 'badge-warn'}`}>
                          {log.status === 'queued' && isOpened ? 'opened' : log.status}
                        </span>
                      </td>
                      <td data-label="Actions">
                        <div className="row-actions">
                          {log.phone && whatsappAutoSend && log.status === 'queued' && onSendViaApi ? (
                            <button
                              type="button"
                              className="btn btn-primary btn-sm"
                              disabled={sendingId === log.id}
                              onClick={async () => {
                                setSendingId(log.id);
                                try {
                                  await onSendViaApi(log);
                                } finally {
                                  setSendingId('');
                                }
                              }}
                            >
                              <Zap size={13} aria-hidden="true" /> {sendingId === log.id ? 'Sending...' : 'API Send'}
                            </button>
                          ) : null}
                          {log.phone ? (
                            <a
                              className="btn btn-whatsapp btn-sm"
                              href={buildWhatsAppUrl(log.phone, log.message)}
                              target="_blank"
                              rel="noopener noreferrer"
                              onClick={() => {
                                if (log.status === 'queued') {
                                  setOpenedLogIds((prev) => ({ ...prev, [log.id]: true }));
                                  onToast?.('WhatsApp khul gaya — send karne ke baad ✓ dabakar Sent mark karein.', 'ok');
                                }
                              }}
                            >
                              <MessageCircle size={13} aria-hidden="true" /> {isOpened && log.status === 'queued' ? 'Open Again' : 'Send'}
                            </a>
                          ) : null}
                          <button
                            type="button"
                            className="icon-btn"
                            aria-label="Message copy karein"
                            onClick={() => {
                              navigator.clipboard?.writeText(log.message);
                              onToast?.('Message clipboard mein copy ho gaya!', 'ok');
                            }}
                          >
                            <Copy size={14} aria-hidden="true" />
                          </button>
                          {log.status === 'queued' ? (
                            <>
                              <button
                                type="button"
                                className={isOpened ? 'btn btn-primary btn-sm' : 'icon-btn'}
                                aria-label="Mark as sent"
                                onClick={() => onUpdateLogStatus(log, 'sent')}
                                style={isOpened ? undefined : { color: 'var(--ok)' }}
                              >
                                <Check size={14} aria-hidden="true" />{isOpened ? ' Sent' : ''}
                              </button>
                              <button type="button" className="btn btn-sm btn-ghost" onClick={() => onUpdateLogStatus(log, 'dismissed')}>
                                Skip
                              </button>
                            </>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                    );
                  })}
                  {!sortedLogs.length ? (
                    <tr>
                      <td colSpan={6} className="empty-state">
                        <strong>Is filter mein koi message nahi hai</strong>
                        &ldquo;Scan &amp; Queue Now&rdquo; ya &ldquo;AI Client Agent&rdquo; se messages queue karein.
                      </td>
                    </tr>
                  ) : null}
                </tbody>
              </table>
            </div>
          </>
        );
      })() : null}

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editingRule ? 'Automation Rule Edit' : 'Naya Automation Rule'} wide>
        <form onSubmit={submitRule}>
          <div className="form-grid">
            <div className="field span-2">
              <label htmlFor="ar-name">Rule Name *</label>
              <input id="ar-name" type="text" required maxLength={140} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Jaise: Expiry se 3 din pehle Reminder" />
            </div>
            <div className="field">
              <label htmlFor="ar-trigger">Kab Trigger Ho? (IF)</label>
              <select id="ar-trigger" value={form.triggerType} onChange={(e) => setForm({ ...form, triggerType: e.target.value })}>
                {Object.entries(TRIGGER_LABELS).map(([k, label]) => (
                  <option key={k} value={k}>{label}</option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="ar-days">Days / Stock Threshold</label>
              <input id="ar-days" type="number" min="0" max="365" step="1" value={form.daysThreshold} onChange={(e) => setForm({ ...form, daysThreshold: e.target.value })} />
            </div>
            <div className="field">
              <label htmlFor="ar-channel">Action Channel (THEN)</label>
              <select id="ar-channel" value={form.channel} onChange={(e) => setForm({ ...form, channel: e.target.value })}>
                <option value="whatsapp">WhatsApp Message</option>
                <option value="sms">SMS Reminder</option>
                <option value="app">Internal App Alert</option>
                <option value="freeze">WhatsApp + Auto-Freeze Member</option>
              </select>
            </div>
            <div className="field" style={{ justifyContent: 'flex-end' }}>
              <label className="checkbox-row">
                <input type="checkbox" checked={form.enabled} onChange={(e) => setForm({ ...form, enabled: e.target.checked })} />
                <span>Rule Active (ON) rakhein</span>
              </label>
            </div>
            <div className="field span-2">
              <label htmlFor="ar-tpl">Message Template (Hinglish / English) *</label>
              <textarea id="ar-tpl" required maxLength={1000} value={form.template} onChange={(e) => setForm({ ...form, template: e.target.value })} />
              <div className="template-chips">
                {TOKENS.map((tok) => (
                  <button
                    key={tok}
                    type="button"
                    className="token-chip"
                    onClick={() => setForm((prev) => ({ ...prev, template: (prev.template + ' ' + tok).slice(0, 1000) }))}
                  >
                    {tok}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="panel" style={{ marginBlockStart: 14, background: 'var(--surface-2)', padding: 12 }}>
            <span className="field-hint">Live WhatsApp Preview:</span>
            <p style={{ margin: '4px 0 0', fontSize: '0.86rem' }}>{previewMsg}</p>
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginBlockStart: 16 }}>
            <button type="button" className="btn" onClick={() => setModalOpen(false)}>Cancel</button>
            <button type="submit" className="btn btn-primary">Rule Save Karein</button>
          </div>
        </form>
      </Modal>
    </>
  );
}
