import {
  AlertTriangle,
  ArrowRight,
  Bot,
  CalendarClock,
  CheckCircle2,
  IndianRupee,
  MessageCircle,
  QrCode,
  ShieldAlert,
  TrendingUp,
  UserPlus,
  Users,
  Zap
} from 'lucide-react';
import {
  buildWhatsAppUrl,
  deriveMemberStatus,
  formatINR,
  formatTimeShort,
  isCollectedPayment,
  todayISO
} from '../lib/automation.js';
import { FinanceBarsChart, PeakHoursChart } from './Charts.jsx';

export default function DashboardView({
  gym,
  members,
  attendance,
  payments,
  expenses,
  leads,
  products,
  equipment,
  automations,
  automationLogs,
  onNavigate,
  onRunAutomations,
  onQuickCheckIn,
  onFetchServerDigest,
  serverDigest,
  memberRequests = [],
  onDecideMemberRequest,
  onRefreshMemberRequests,
  isSignedIn
}) {
  const today = todayISO();
  const statusCounts = members.reduce(
    (acc, m) => {
      const st = deriveMemberStatus(m, today);
      acc[st] = (acc[st] || 0) + 1;
      return acc;
    },
    { active: 0, expiring: 0, overdue: 0, frozen: 0 }
  );

  const todayCheckIns = attendance.filter((a) => a.dateKey === today && a.gateResult === 'allowed');
  const todayBlocked = attendance.filter((a) => a.dateKey === today && a.gateResult !== 'allowed');
  const totalRevenue = payments
    .filter(isCollectedPayment)
    .reduce((sum, p) => sum + Number(p.totalAmount || 0), 0);
  const pendingBillsTotal = payments
    .filter((p) => p.status === 'pending')
    .reduce((sum, p) => sum + Number(p.totalAmount || 0), 0);
  const totalExpenses = expenses.reduce((sum, e) => sum + Number(e.amount || 0), 0);
  const totalDue = members.reduce((sum, m) => sum + Number(m.dueAmount || 0), 0);
  const activeRules = automations.filter((r) => r.enabled).length;
  const queuedAlerts = automationLogs.filter((l) => l.status === 'queued');
  const lowStock = products.filter((p) => Number(p.stock) <= Number(p.minStock ?? 3));
  const serviceDue = equipment.filter((e) => e.condition !== 'good' || (e.nextServiceDate && e.nextServiceDate <= today));
  const pendingLeads = leads.filter((l) => l.stage !== 'converted' && l.stage !== 'lost');

  return (
    <>
      <section className="hero-banner">
        <img src="/images/gym-hero.jpg" alt="Modern IronPulse gym floor with dumbbells and squat racks" />
        <div className="hero-scrim" aria-hidden="true" />
        <div className="hero-inner">
          <div>
            <h2>{gym?.name || 'IronPulse Fitness Studio'}</h2>
            <p>
              {gym?.tagline || 'Taqat • Discipline • Smart Automation'} — Smart QR gate access, auto fee reminders,
              WhatsApp outbox, GST billing aur complete gym operations ek hi jagah.
            </p>
          </div>
          <div className="hero-cta-row">
            <button type="button" className="btn btn-primary" onClick={onRunAutomations}>
              <Zap size={16} aria-hidden="true" />
              Abhi Automation Chalao
            </button>
            <button type="button" className="btn btn-hero-secondary" onClick={() => onNavigate('attendance')}>
              <QrCode size={16} aria-hidden="true" />
              QR Check-In Kiosk
            </button>
          </div>
        </div>
      </section>

      <div className="kpi-grid">
        <div className="kpi-card">
          <div className="kpi-top">
            <span>Active Members</span>
            <Users size={18} color="var(--brand)" aria-hidden="true" />
          </div>
          <div className="kpi-value">{statusCounts.active + statusCounts.expiring}</div>
          <div className="kpi-meta">
            <span className="badge badge-warn">{statusCounts.expiring} expiring</span>
            <span className="badge badge-danger">{statusCounts.overdue} overdue</span>
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-top">
            <span>Aaj ka Check-In</span>
            <CheckCircle2 size={18} color="var(--ok)" aria-hidden="true" />
          </div>
          <div className="kpi-value">{todayCheckIns.length}</div>
          <div className="kpi-meta">
            {todayBlocked.length > 0 ? (
              <span className="badge badge-danger">{todayBlocked.length} gate blocked</span>
            ) : (
              <span className="text-ok">Sab entry clear hain</span>
            )}
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-top">
            <span>Collected Kamai</span>
            <IndianRupee size={18} color="var(--ok)" aria-hidden="true" />
          </div>
          <div className="kpi-value">{formatINR(totalRevenue)}</div>
          <div className="kpi-meta">
            <span>Net: <strong>{formatINR(totalRevenue - totalExpenses)}</strong></span>
            {pendingBillsTotal > 0 ? <span className="badge badge-warn">{formatINR(pendingBillsTotal)} pending</span> : null}
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-top">
            <span>Baki Fees (Due)</span>
            <AlertTriangle size={18} color="var(--danger)" aria-hidden="true" />
          </div>
          <div className="kpi-value">{formatINR(totalDue)}</div>
          <div className="kpi-meta">
            <span>{members.filter((m) => Number(m.dueAmount) > 0).length} members se payment baki</span>
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-top">
            <span>Active Automations</span>
            <Bot size={18} color="var(--info)" aria-hidden="true" />
          </div>
          <div className="kpi-value">{activeRules}/{automations.length}</div>
          <div className="kpi-meta">
            <span className="badge badge-info">{queuedAlerts.length} messages queue</span>
          </div>
        </div>
      </div>

      {memberRequests.filter((r) => r.status === 'pending').length > 0 ? (
        <section className="panel" aria-label="Pending member freeze requests">
          <div className="panel-header">
            <div>
              <h2 className="panel-title">Pending Member Freeze Requests ({memberRequests.filter((r) => r.status === 'pending').length})</h2>
              <p className="panel-sub">Member App se bheji gayi freeze requests — Approve karte hi member freeze ho jayega</p>
            </div>
            {onRefreshMemberRequests ? (
              <button type="button" className="btn btn-sm" onClick={onRefreshMemberRequests}>
                Refresh
              </button>
            ) : null}
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {memberRequests
              .filter((r) => r.status === 'pending')
              .map((r) => (
                <div
                  key={r.id}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 10,
                    padding: '10px 12px',
                    borderRadius: 12,
                    background: 'var(--surface-2)',
                    flexWrap: 'wrap'
                  }}
                >
                  <div>
                    <strong>{r.memberName} ({r.memberCode}) — {r.days} days freeze</strong>
                    <div className="field-hint">{r.reason}</div>
                  </div>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      onClick={() => onDecideMemberRequest?.(r, 'approved')}
                    >
                      Approve &amp; Freeze
                    </button>
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={() => onDecideMemberRequest?.(r, 'rejected')}
                    >
                      Reject
                    </button>
                  </div>
                </div>
              ))}
          </div>
        </section>
      ) : null}

      <div className="grid-aside">
        <div className="panel">
          <div className="panel-header">
            <div>
              <h2 className="panel-title">Smart Action Queue (Auto-Detected)</h2>
              <p className="panel-sub">Expiring fees, queued WhatsApp messages, low stock aur service alerts</p>
            </div>
            <button type="button" className="btn btn-sm" onClick={() => onNavigate('automations')}>
              Outbox Dekho <ArrowRight size={14} aria-hidden="true" />
            </button>
          </div>

          <ul className="alert-list">
            {queuedAlerts.slice(0, 4).map((log) => (
              <li key={log.id} className="alert-item">
                <div>
                  <strong>{log.targetName} — {log.ruleName}</strong>
                  <span>{log.message.slice(0, 115)}{log.message.length > 115 ? '…' : ''}</span>
                </div>
                {log.phone ? (
                  <a
                    className="btn btn-whatsapp btn-sm"
                    href={buildWhatsAppUrl(log.phone, log.message)}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <MessageCircle size={14} aria-hidden="true" />
                    WhatsApp
                  </a>
                ) : (
                  <span className="badge badge-warn">App Alert</span>
                )}
              </li>
            ))}

            {lowStock.slice(0, 2).map((p) => (
              <li key={p.id} className="alert-item">
                <div>
                  <strong>Low Stock: {p.name}</strong>
                  <span>Sirf {p.stock} {p.unit} bacha hai (min {p.minStock ?? 3}). Reorder karne ka time.</span>
                </div>
                <button type="button" className="btn btn-sm" onClick={() => onNavigate('operations')}>
                  Stock
                </button>
              </li>
            ))}

            {serviceDue.slice(0, 2).map((eq) => (
              <li key={eq.id} className="alert-item">
                <div>
                  <strong>Machine Alert: {eq.name}</strong>
                  <span>{eq.zone} • Status: {String(eq.condition || 'good').replace(/_/g, ' ')} • Vendor: {eq.vendor || '—'}</span>
                </div>
                <button type="button" className="btn btn-sm" onClick={() => onNavigate('operations')}>
                  Check
                </button>
              </li>
            ))}

            {!queuedAlerts.length && !lowStock.length && !serviceDue.length ? (
              <li className="empty-state">
                <strong>Sab smooth chal raha hai!</strong>
                Abhi koi urgent automation alert pending nahi hai.
              </li>
            ) : null}
          </ul>
        </div>

        <div className="panel">
          <div className="panel-header">
            <div>
              <h2 className="panel-title">Quick Desk Actions</h2>
              <p className="panel-sub">Front desk ke liye 1-click shortcuts</p>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            <button type="button" className="btn" onClick={() => onNavigate('members')}>
              <UserPlus size={16} aria-hidden="true" /> Naya Member
            </button>
            <button type="button" className="btn" onClick={() => onNavigate('billing')}>
              <IndianRupee size={16} aria-hidden="true" /> Fee Invoice
            </button>
            <button type="button" className="btn" onClick={() => onNavigate('ai_agent')}>
              <Bot size={16} aria-hidden="true" /> AI Client Agent
            </button>
            <button type="button" className="btn" onClick={() => onNavigate('operations')}>
              <CalendarClock size={16} aria-hidden="true" /> Class Booking
            </button>
          </div>

          <hr className="divider" />

          <h3 style={{ margin: '0 0 10px', fontSize: '0.9rem' }}>Aaj ki Recent Entry</h3>
          <ul className="alert-list">
            {[...attendance]
              .sort((a, b) => String(b.checkInAt || '').localeCompare(String(a.checkInAt || '')))
              .slice(0, 3)
              .map((att) => (
              <li key={att.id} className="alert-item" style={{ padding: '9px 11px' }}>
                <div>
                  <strong>{att.memberName} ({att.memberCode})</strong>
                  <span>{formatTimeShort(att.checkInAt)} • {String(att.method || 'qr').toUpperCase()}</span>
                </div>
                {att.gateResult === 'allowed' ? (
                  <span className="badge badge-ok">Allowed</span>
                ) : (
                  <span className="badge badge-danger"><ShieldAlert size={12} aria-hidden="true" /> Blocked</span>
                )}
              </li>
            ))}
          </ul>

          <div style={{ marginBlockStart: 12, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
            <span className="field-hint">
              {pendingLeads.length} active trial leads pipeline mein hain.
            </span>
            <button
              type="button"
              className="btn btn-sm btn-ghost"
              onClick={() => onQuickCheckIn(members[0]?.code || 'IP-1001')}
            >
              Quick Check-In
            </button>
          </div>
        </div>
      </div>

      <div className="grid-2">
        <div className="panel">
          <div className="panel-header">
            <div>
              <h2 className="panel-title">Hisab-Kitab Overview</h2>
              <p className="panel-sub">Revenue, kharch aur pending dues ka snapshot</p>
            </div>
            <TrendingUp size={18} color="var(--brand)" aria-hidden="true" />
          </div>
          <FinanceBarsChart revenue={totalRevenue} expenses={totalExpenses} dueAmount={totalDue} />
        </div>

        <div className="panel">
          <div className="panel-header">
            <div>
              <h2 className="panel-title">Peak Hour Rush</h2>
              <p className="panel-sub">Subah aur shaam ka crowd pattern</p>
            </div>
            <button type="button" className="btn btn-sm" onClick={onFetchServerDigest} disabled={!isSignedIn}>
              Cloud Digest Refresh
            </button>
          </div>
          <PeakHoursChart attendance={attendance} />
          {serverDigest ? (
            <p className="field-hint" style={{ marginBlockStart: 10 }}>
              Server Digest ({formatTimeShort(serverDigest.generatedAt)}): {serverDigest.summary.activeMembers} active,{' '}
              {serverDigest.summary.expiringSoon} expiring, Net Profit {formatINR(serverDigest.summary.netProfit)}.
            </p>
          ) : null}
        </div>
      </div>
    </>
  );
}
