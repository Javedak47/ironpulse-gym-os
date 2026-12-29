import { useMemo } from 'react';
import {
  AlertTriangle,
  BarChart3,
  Download,
  FileSpreadsheet,
  IndianRupee,
  MessageCircle,
  Printer,
  TrendingUp,
  Users
} from 'lucide-react';
import {
  buildWhatsAppUrl,
  calculateTrainerPayout,
  deriveMemberStatus,
  exportToCsv,
  formatINR,
  isCollectedPayment,
  todayISO
} from '../lib/automation.js';
import { buildGstr1Summary, predictChurnRisk } from '../lib/proTools.js';

function monthKey(dateStr) {
  return String(dateStr || '').slice(0, 7);
}

function lastSixMonths() {
  const arr = [];
  const now = new Date();
  for (let i = 5; i >= 0; i -= 1) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    const label = d.toLocaleDateString('en-IN', { month: 'short' });
    arr.push({ key, label });
  }
  return arr;
}

export default function ReportsView({
  gym,
  members,
  plans,
  payments,
  expenses,
  leads,
  trainers,
  attendance
}) {
  const today = todayISO();

  const monthlyTrend = useMemo(() => {
    const months = lastSixMonths();
    const collected = payments.filter(isCollectedPayment);
    return months.map((m) => {
      const rev = collected
        .filter((p) => monthKey(p.paidDate) === m.key)
        .reduce((s, p) => s + Number(p.totalAmount || 0), 0);
      const exp = expenses
        .filter((e) => monthKey(e.date) === m.key)
        .reduce((s, e) => s + Number(e.amount || 0), 0);
      return { ...m, revenue: rev, expenses: exp, profit: rev - exp };
    });
  }, [payments, expenses]);

  const maxTrend = Math.max(...monthlyTrend.flatMap((m) => [m.revenue, m.expenses]), 1000);

  const retention = useMemo(() => {
    const counts = { active: 0, expiring: 0, overdue: 0, frozen: 0 };
    for (const m of members) {
      const st = deriveMemberStatus(m, today);
      counts[st] = (counts[st] || 0) + 1;
    }
    const total = Math.max(members.length, 1);
    const retained = counts.active + counts.expiring + counts.frozen;
    const rate = Math.round((retained / total) * 100);
    const churn = Math.round((counts.overdue / total) * 100);
    return { counts, rate, churn };
  }, [members, today]);

  const methodBreakdown = useMemo(() => {
    const map = {};
    for (const p of payments) {
      if (!isCollectedPayment(p)) continue;
      const k = String(p.method || 'upi').toUpperCase();
      map[k] = (map[k] || 0) + Number(p.totalAmount || 0);
    }
    const total = Math.max(Object.values(map).reduce((a, b) => a + b, 0), 1);
    return Object.entries(map)
      .sort((a, b) => b[1] - a[1])
      .map(([method, amount]) => ({ method, amount, pct: Math.round((amount / total) * 100) }));
  }, [payments]);

  const planPopularity = useMemo(() => {
    const collected = payments.filter(isCollectedPayment);
    return plans
      .map((pl) => {
        const count = members.filter((m) => m.planId === pl.id || m.planName === pl.name).length;
        const revenue = collected
          .filter((p) => p.planId === pl.id || p.planName === pl.name)
          .reduce((s, p) => s + Number(p.totalAmount || 0), 0);
        return { ...pl, count, revenue };
      })
      .sort((a, b) => b.revenue - a.revenue);
  }, [plans, members, payments]);

  const leadSources = useMemo(() => {
    const map = {};
    for (const l of leads) {
      const k = String(l.source || 'walk-in');
      if (!map[k]) map[k] = { source: k, total: 0, converted: 0 };
      map[k].total += 1;
      if (l.stage === 'converted') map[k].converted += 1;
    }
    return Object.values(map).sort((a, b) => b.total - a.total);
  }, [leads]);

  const trainerPayouts = useMemo(
    () => trainers.map((t) => ({ trainer: t, ...calculateTrainerPayout(t, { plans, members, payments }) })),
    [trainers, plans, members, payments]
  );

  const totals = useMemo(() => {
    const collected = payments.filter(isCollectedPayment);
    const revenue = collected.reduce((s, p) => s + Number(p.totalAmount || 0), 0);
    const pending = payments.filter((p) => p.status === 'pending').reduce((s, p) => s + Number(p.totalAmount || 0), 0);
    const expense = expenses.reduce((s, e) => s + Number(e.amount || 0), 0);
    const gst = collected.reduce((s, p) => s + Number(p.gstAmount || 0), 0);
    const payroll = trainerPayouts.reduce((s, row) => s + row.total, 0);
    return { revenue, pending, expense, gst, payroll, profit: revenue - expense };
  }, [payments, expenses, trainerPayouts]);

  const gstr1 = useMemo(() => buildGstr1Summary(payments), [payments]);

  const churnRadar = useMemo(
    () =>
      members
        .map((m) => ({ member: m, risk: predictChurnRisk(m, attendance, today) }))
        .filter((row) => row.risk.score >= 25)
        .sort((a, b) => b.risk.score - a.risk.score)
        .slice(0, 10),
    [members, attendance, today]
  );

  const exportExecutiveCsv = () => {
    exportToCsv(
      'ironpulse-monthly-report.csv',
      monthlyTrend.map((m) => ({
        Month: m.label + ' ' + m.key.slice(0, 4),
        Revenue_INR: m.revenue,
        Expenses_INR: m.expenses,
        Profit_INR: m.profit
      }))
    );
  };

  const exportGstr1Csv = () => {
    exportToCsv(
      'ironpulse-gstr1-ca-summary.csv',
      gstr1.monthly.map((r) => ({
        Month: r.period,
        Invoices: r.invoices,
        Taxable_Value_INR: r.taxable,
        CGST_INR: r.cgst,
        SGST_INR: r.sgst,
        Total_GST_INR: r.gst,
        Grand_Total_INR: r.total
      }))
    );
  };

  return (
    <>
      <div className="panel no-print" style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <div className="avatar-circle" style={{ borderRadius: 12, background: 'var(--brand-soft)', color: 'var(--brand)' }}>
            <BarChart3 size={22} aria-hidden="true" />
          </div>
          <div>
            <h2 className="panel-title">Executive Reports &amp; Analytics</h2>
            <p className="panel-sub">{gym?.name || 'IronPulse'} — Monthly P&amp;L, GSTR-1 CA tax summary aur AI churn risk radar</p>
          </div>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button type="button" className="btn btn-sm" onClick={exportGstr1Csv}>
            <FileSpreadsheet size={14} aria-hidden="true" /> GSTR-1 CA CSV
          </button>
          <button type="button" className="btn btn-sm" onClick={exportExecutiveCsv}>
            <Download size={14} aria-hidden="true" /> Monthly CSV
          </button>
          <button type="button" className="btn btn-primary btn-sm" onClick={() => window.print()}>
            <Printer size={14} aria-hidden="true" /> Print PDF
          </button>
        </div>
      </div>

      <div className="kpi-grid">
        <div className="kpi-card">
          <div className="kpi-top"><span>Retention Rate</span><Users size={17} color="var(--ok)" aria-hidden="true" /></div>
          <div className="kpi-value text-ok">{retention.rate}%</div>
          <div className="kpi-meta">Churn / Overdue: <strong>{retention.churn}%</strong></div>
        </div>
        <div className="kpi-card">
          <div className="kpi-top"><span>Collected Revenue (GST)</span><IndianRupee size={17} color="var(--ok)" aria-hidden="true" /></div>
          <div className="kpi-value">{formatINR(totals.revenue)}</div>
          <div className="kpi-meta">
            GST: {formatINR(totals.gst)}{totals.pending > 0 ? <> • Pending: <strong className="text-warn">{formatINR(totals.pending)}</strong></> : null}
          </div>
        </div>
        <div className="kpi-card">
          <div className="kpi-top"><span>Net Profit</span><TrendingUp size={17} color="var(--brand)" aria-hidden="true" /></div>
          <div className={`kpi-value ${totals.profit >= 0 ? 'text-ok' : 'text-danger'}`}>{formatINR(totals.profit)}</div>
          <div className="kpi-meta">Expenses: {formatINR(totals.expense)}</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-top"><span>Trainer Payroll Est.</span><IndianRupee size={17} color="var(--info)" aria-hidden="true" /></div>
          <div className="kpi-value">{formatINR(totals.payroll)}</div>
          <div className="kpi-meta">{trainers.length} coaches • {attendance.length} visits logged</div>
        </div>
      </div>

      <div className="grid-aside">
        <div className="panel">
          <div className="panel-header">
            <div>
              <h2 className="panel-title">6-Month Revenue vs Expenses</h2>
              <p className="panel-sub">Green: Revenue • Amber: Expenses</p>
            </div>
          </div>
          <div className="trend-grid" role="img" aria-label="Six month revenue and expense comparison chart">
            {monthlyTrend.map((m) => {
              const revH = Math.max(m.revenue ? 12 : 4, Math.round((m.revenue / maxTrend) * 100));
              const expH = Math.max(m.expenses ? 12 : 4, Math.round((m.expenses / maxTrend) * 100));
              return (
                <div key={m.key} className="trend-col">
                  <div className="trend-pair">
                    <div className="trend-bar" title={`Revenue: ${formatINR(m.revenue)}`} style={{ blockSize: `${revH}%`, background: 'var(--ok)' }} />
                    <div className="trend-bar" title={`Expenses: ${formatINR(m.expenses)}`} style={{ blockSize: `${expH}%`, background: 'var(--warn)' }} />
                  </div>
                  <span style={{ fontSize: '0.78rem', fontWeight: 700 }}>{m.label}</span>
                  <span className="field-hint tabular">{formatINR(m.revenue)}</span>
                </div>
              );
            })}
          </div>
        </div>

        <div className="panel">
          <h2 className="panel-title" style={{ marginBlockEnd: 12 }}>Payment Mode Share</h2>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {methodBreakdown.map((item) => (
              <div key={item.method}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.86rem', marginBlockEnd: 4 }}>
                  <strong>{item.method}</strong>
                  <span className="tabular">{formatINR(item.amount)} ({item.pct}%)</span>
                </div>
                <div className="bar-meter ok">
                  <span style={{ inlineSize: `${item.pct}%` }} />
                </div>
              </div>
            ))}
          </div>

          <hr className="divider" />

          <h2 className="panel-title" style={{ marginBlockEnd: 10 }}>Lead Source Conversion</h2>
          <ul className="alert-list">
            {leadSources.map((s) => (
              <li key={s.source} className="alert-item" style={{ padding: '8px 10px' }}>
                <strong style={{ textTransform: 'capitalize' }}>{s.source}</strong>
                <span className="tabular">{s.converted}/{s.total} converted ({s.total ? Math.round((s.converted / s.total) * 100) : 0}%)</span>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <div className="grid-2">
        <div className="panel">
          <h2 className="panel-title" style={{ marginBlockEnd: 12 }}>Plan Popularity &amp; Revenue</h2>
          <div tabIndex={0} role="region" aria-label="Plan revenue table" className="table-wrapper">
            <table className="data-table">
              <thead>
                <tr>
                  <th scope="col">Plan</th>
                  <th scope="col">Members</th>
                  <th scope="col">Revenue</th>
                </tr>
              </thead>
              <tbody>
                {planPopularity.map((p) => (
                  <tr key={p.id}>
                    <th scope="row">{p.name}</th>
                    <td data-label="Members" className="tabular">{p.count}</td>
                    <td data-label="Revenue" className="tabular"><strong>{formatINR(p.revenue)}</strong></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="panel">
          <h2 className="panel-title" style={{ marginBlockEnd: 12 }}>Trainer Payout Report</h2>
          <div tabIndex={0} role="region" aria-label="Trainer payout report" className="table-wrapper">
            <table className="data-table">
              <thead>
                <tr>
                  <th scope="col">Trainer</th>
                  <th scope="col">Salary</th>
                  <th scope="col">PT Commission</th>
                  <th scope="col">Total Payout</th>
                </tr>
              </thead>
              <tbody>
                {trainerPayouts.map(({ trainer: t, salary, ptClients, commissionPct, commission, total, source }) => (
                  <tr key={t.id}>
                    <th scope="row">{t.name}</th>
                    <td data-label="Salary" className="tabular">{formatINR(salary)}</td>
                    <td data-label="PT Commission" className="tabular">
                      {formatINR(commission)}
                      <div className="field-hint">{ptClients} PT • {commissionPct}% ({source === 'actual' ? 'Actual' : 'Est.'})</div>
                    </td>
                    <td data-label="Total Payout" className="tabular text-ok"><strong>{formatINR(total)}</strong></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <div className="grid-2">
        <div className="panel">
          <div className="panel-header">
            <div>
              <h2 className="panel-title" style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                <FileSpreadsheet size={17} color="var(--info)" aria-hidden="true" /> GSTR-1 / CA Quarterly Tax Summary
              </h2>
              <p className="panel-sub">
                Refunded excluded ({gstr1.totals.refundedCount}) • Total GST: {formatINR(gstr1.totals.gst)}
              </p>
            </div>
          </div>
          <div tabIndex={0} role="region" aria-label="GSTR-1 quarterly summary" className="table-wrapper">
            <table className="data-table">
              <thead>
                <tr>
                  <th scope="col">Quarter</th>
                  <th scope="col">Bills</th>
                  <th scope="col">Taxable</th>
                  <th scope="col">CGST + SGST</th>
                  <th scope="col">Total</th>
                </tr>
              </thead>
              <tbody>
                {gstr1.quarterly.map((q) => (
                  <tr key={q.period}>
                    <th scope="row">{q.period}</th>
                    <td data-label="Bills" className="tabular">{q.invoices}</td>
                    <td data-label="Taxable" className="tabular">{formatINR(q.taxable)}</td>
                    <td data-label="CGST + SGST" className="tabular">{formatINR(q.cgst)} + {formatINR(q.sgst)}</td>
                    <td data-label="Total" className="tabular"><strong>{formatINR(q.total)}</strong></td>
                  </tr>
                ))}
                {!gstr1.quarterly.length ? (
                  <tr>
                    <td colSpan={5} className="empty-state">Abhi koi GST invoice data nahi hai.</td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
        </div>

        <div className="panel">
          <div className="panel-header">
            <div>
              <h2 className="panel-title" style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                <AlertTriangle size={17} color="var(--danger)" aria-hidden="true" /> AI Churn Risk Radar
              </h2>
              <p className="panel-sub">Absent days, expiry, due &amp; 14d visits se drop-out prediction</p>
            </div>
          </div>
          <div tabIndex={0} role="region" aria-label="Churn risk radar" className="table-wrapper">
            <table className="data-table">
              <thead>
                <tr>
                  <th scope="col">Member</th>
                  <th scope="col">Risk Score</th>
                  <th scope="col">Reasons</th>
                  <th scope="col">Action</th>
                </tr>
              </thead>
              <tbody>
                {churnRadar.map(({ member: m, risk }) => (
                  <tr key={m.id}>
                    <th scope="row">
                      <div>{m.name}</div>
                      <span className="field-hint">{m.code}</span>
                    </th>
                    <td data-label="Risk Score" className="tabular">
                      <span className={`badge ${risk.level === 'critical' ? 'badge-danger' : risk.level === 'high' ? 'badge-warn' : 'badge-info'}`}>
                        {risk.score}/100 ({risk.level})
                      </span>
                    </td>
                    <td data-label="Reasons" style={{ fontSize: '0.8rem' }}>{risk.reasons.join(' • ')}</td>
                    <td data-label="Action">
                      {m.phone ? (
                        <a
                          className="btn btn-whatsapp btn-sm"
                          href={buildWhatsAppUrl(m.phone, `Namaste ${m.name} ji! ${gym?.name || 'IronPulse'} team aapko miss kar rahi hai. ${risk.action} — is hafte gym zaroor aayein!`)}
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          <MessageCircle size={13} aria-hidden="true" /> Win-Back
                        </a>
                      ) : '—'}
                    </td>
                  </tr>
                ))}
                {!churnRadar.length ? (
                  <tr>
                    <td colSpan={4} className="empty-state">Sabhi members healthy &amp; regular hain!</td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </>
  );
}
