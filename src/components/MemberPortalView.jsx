import { ArrowLeft, CalendarCheck2, Copy, Dumbbell, Flame, LogOut, Printer, Smartphone, Utensils } from 'lucide-react';
import { buildUpiAppLinks, buildUpiUri, formatDateShort, formatINR, formatTimeShort } from '../lib/automation.js';
import QrCodeImg from './QrCode.jsx';

export default function MemberPortalView({ snapshot, memberMode = false, onExit, onToast }) {
  if (!snapshot) return null;

  const upiPayload =
    snapshot.upiId && Number(snapshot.dueAmount || 0) > 0
      ? {
          upiId: snapshot.upiId,
          payeeName: snapshot.gymName || 'Gym',
          amount: snapshot.dueAmount,
          note: `${snapshot.code || ''} Fee Renewal`,
          tr: snapshot.code || 'RENEW'
        }
      : null;
  const upiUri = upiPayload ? buildUpiUri(upiPayload) : '';
  const upiApps = upiPayload ? buildUpiAppLinks(upiPayload) : [];
  const recentCheckIns = Array.isArray(snapshot.recentAttendance) ? snapshot.recentAttendance.slice(0, 5) : [];

  return (
    <div className="portal-shell">
      <div className="no-print" style={{ inlineSize: 'min(500px, 100%)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
        {onExit ? (
          <button type="button" className="btn btn-sm" onClick={onExit}>
            {memberMode ? (
              <>
                <LogOut size={14} aria-hidden="true" /> Member Logout
              </>
            ) : (
              <>
                <ArrowLeft size={14} aria-hidden="true" /> Admin App par Jayein
              </>
            )}
          </button>
        ) : (
          <span className="field-hint">Digital Member Pass</span>
        )}
        <button type="button" className="btn btn-sm" onClick={() => window.print()}>
          <Printer size={14} aria-hidden="true" /> Print / Save
        </button>
      </div>

      <article className="portal-card">
        <header className="portal-head">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <img src="/images/ironpulse-logo.jpg" alt="" width={38} height={38} style={{ borderRadius: 9 }} />
              <div>
                <div style={{ fontFamily: 'var(--font-display)', fontSize: '1.3rem', fontWeight: 800, letterSpacing: '0.03em' }}>
                  {snapshot.gymName || 'IronPulse Fitness Studio'}
                </div>
                <div style={{ fontSize: '0.72rem', opacity: 0.72 }}>
                  {memberMode ? 'SIGNED-IN MEMBER PORTAL' : 'MEMBER SELF-SERVICE PORTAL'}
                </div>
              </div>
            </div>
            <span className={`badge ${snapshot.status === 'frozen' ? 'badge-neutral' : snapshot.status === 'overdue' ? 'badge-danger' : 'badge-ok'}`}>
              {snapshot.status || 'active'}
            </span>
          </div>

          <div className="id-card-qr">
            <QrCodeImg value={`IRONPULSE:${snapshot.code}:${snapshot.memberId || 'PASS'}`} size={168} alt={`${snapshot.name} entry pass QR`} />
          </div>

          <div style={{ textAlign: 'center' }}>
            <h1 style={{ margin: 0, fontSize: '1.45rem', fontWeight: 800 }}>{snapshot.name}</h1>
            <div style={{ fontSize: '0.86rem', opacity: 0.8 }}>{snapshot.code} • {snapshot.planName}</div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8, padding: 12, borderRadius: 12, background: 'rgba(255,255,255,0.08)', textAlign: 'center', fontSize: '0.8rem' }}>
            <div>
              <div style={{ opacity: 0.65 }}>Valid Till</div>
              <strong className="tabular">{formatDateShort(snapshot.expiryDate)}</strong>
            </div>
            <div>
              <div style={{ opacity: 0.65 }}>Streak</div>
              <strong className="tabular"><Flame size={12} style={{ display: 'inline', verticalAlign: 'middle' }} aria-hidden="true" /> {snapshot.streak || 0}d</strong>
            </div>
            <div>
              <div style={{ opacity: 0.65 }}>Coach</div>
              <strong>{snapshot.trainerName || 'Floor'}</strong>
            </div>
          </div>
        </header>

        <div className="portal-body">
          {upiUri ? (
            <section className="portal-section">
              <h3><Smartphone size={16} color="var(--brand)" aria-hidden="true" /> Pending Fee: {formatINR(snapshot.dueAmount)}</h3>
              <div className="upi-pay-box" style={{ marginBlockStart: 8, padding: 10 }}>
                <div className="upi-qr-frame">
                  <QrCodeImg value={upiUri} size={108} alt="Scan to pay gym fees with UPI" />
                </div>
                <div style={{ flex: 1, minInlineSize: 160 }}>
                  <p className="field-hint" style={{ margin: '0 0 8px' }}>
                    Sabhi UPI apps se scan/tap karke seedha pay karein ({snapshot.upiId}).
                  </p>
                  <div className="upi-apps-row no-print" style={{ marginBlockEnd: 8 }}>
                    {upiApps.map((app) => (
                      <a key={app.id} href={app.href} className="upi-app-btn">
                        {app.label}
                      </a>
                    ))}
                  </div>
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={() => {
                        navigator.clipboard?.writeText(snapshot.upiId);
                        onToast?.('UPI ID copy ho gaya!', 'ok');
                      }}
                    >
                      <Copy size={13} aria-hidden="true" /> Copy UPI ID
                    </button>
                  </div>
                </div>
              </div>
            </section>
          ) : null}

          {recentCheckIns.length ? (
            <section className="portal-section">
              <h3><CalendarCheck2 size={16} color="var(--info)" aria-hidden="true" /> Recent Check-Ins</h3>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: '0.82rem' }}>
                {recentCheckIns.map((a, idx) => (
                  <div key={`${a.checkInAt}-${idx}`} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span className="tabular">{formatDateShort(a.dateKey || a.checkInAt)} • {formatTimeShort(a.checkInAt)}</span>
                    <span className={`badge ${a.gateResult === 'allowed' ? 'badge-ok' : 'badge-danger'}`}>
                      {a.gateResult === 'allowed' ? 'Allowed' : 'Blocked'}
                    </span>
                  </div>
                ))}
              </div>
            </section>
          ) : null}

          {snapshot.workout ? (
            <section className="portal-section">
              <h3><Dumbbell size={16} color="var(--brand)" aria-hidden="true" /> Mera Workout: {snapshot.workout.name}</h3>
              <pre style={{ margin: 0, fontFamily: 'var(--font-sans)', fontSize: '0.82rem', whiteSpace: 'pre-wrap' }}>
                {snapshot.workout.scheduleText}
              </pre>
            </section>
          ) : null}

          {snapshot.diet ? (
            <section className="portal-section">
              <h3><Utensils size={16} color="var(--ok)" aria-hidden="true" /> Mera Diet Plan: {snapshot.diet.name}</h3>
              <div className="chip-row" style={{ marginBlockEnd: 8 }}>
                <span className="badge badge-info">{snapshot.diet.calories} kcal</span>
                <span className="badge badge-ok">P: {snapshot.diet.proteinG}g</span>
                <span className="badge badge-warn">C: {snapshot.diet.carbsG}g</span>
              </div>
              <pre style={{ margin: 0, fontFamily: 'var(--font-sans)', fontSize: '0.82rem', whiteSpace: 'pre-wrap' }}>
                {snapshot.diet.mealsText}
              </pre>
            </section>
          ) : null}

          <p className="field-hint" style={{ margin: 0, textAlign: 'center' }}>
            {snapshot.gymPhone ? `Reception: ${snapshot.gymPhone} • ` : ''}{snapshot.gymName}
          </p>
        </div>
      </article>
    </div>
  );
}
