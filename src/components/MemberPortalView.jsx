import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Award,
  Calculator,
  CalendarCheck2,
  CheckCircle2,
  Clock,
  Copy,
  CreditCard,
  Download,
  Dumbbell,
  Flame,
  Home,
  LogOut,
  MapPin,
  MessageCircle,
  Moon,
  Pause,
  Phone,
  Play,
  Printer,
  QrCode,
  RotateCcw,
  Sun,
  Timer,
  Utensils
} from 'lucide-react';
import {
  addDaysISO,
  buildUpiAppLinks,
  buildUpiUri,
  buildWhatsAppUrl,
  calculateMetrics,
  daysBetween,
  formatDateShort,
  formatINR,
  formatTimeShort,
  toISTDateKey,
  todayISO
} from '../lib/automation.js';
import QrCodeImg from './QrCode.jsx';

function milestoneForStreak(streak = 0, visits = 0) {
  if (streak >= 30 || visits >= 120) return { label: 'Iron Legend', color: '#f59e0b' };
  if (streak >= 14 || visits >= 50) return { label: 'Iron Athlete', color: '#10b981' };
  if (streak >= 5 || visits >= 15) return { label: 'Consistent Pro', color: '#38bdf8' };
  return { label: 'Rising Starter', color: '#fb923c' };
}

let sharedTimerCtx = null;
function playTimerBeep() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    if (!sharedTimerCtx || sharedTimerCtx.state === 'closed') sharedTimerCtx = new AudioCtx();
    if (sharedTimerCtx.state === 'suspended') sharedTimerCtx.resume().catch(() => {});
    const osc = sharedTimerCtx.createOscillator();
    const gain = sharedTimerCtx.createGain();
    osc.frequency.value = 880;
    gain.gain.value = 0.08;
    osc.connect(gain);
    gain.connect(sharedTimerCtx.destination);
    osc.start();
    osc.stop(sharedTimerCtx.currentTime + 0.25);
  } catch {
    // Ignore audio errors
  }
}

export default function MemberPortalView({
  snapshot,
  memberMode = false,
  colorScheme = 'light dark',
  canInstallApp = false,
  isAppInstalled = false,
  onInstallApp,
  onToggleTheme,
  onExit,
  onToast
}) {
  const [tab, setTab] = useState('home');

  useEffect(() => {
    try {
      window.history.replaceState({ ...(window.history.state || {}), ipMemberTab: 'home' }, '');
    } catch {
      // Ignore history errors
    }
    const onPop = (e) => {
      const prevTab = e.state?.ipMemberTab;
      if (prevTab && ['home', 'pass', 'workout', 'diet', 'fees'].includes(prevTab)) {
        setTab(prevTab);
      } else {
        setTab('home');
      }
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const switchTab = (nextTab) => {
    if (nextTab === tab) return;
    setTab(nextTab);
    try {
      window.history.pushState({ ...(window.history.state || {}), ipMemberTab: nextTab }, '');
    } catch {
      // Ignore history errors
    }
  };
  const [timerPreset, setTimerPreset] = useState(60);
  const [secondsLeft, setSecondsLeft] = useState(60);
  const [timerRunning, setTimerRunning] = useState(false);

  const [bmiForm, setBmiForm] = useState({
    weightKg: 72,
    heightCm: 173,
    age: 25,
    gender: 'male',
    activity: 'moderate',
    goal: 'cut'
  });

  useEffect(() => {
    if (!timerRunning) return undefined;
    const id = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          setTimerRunning(false);
          playTimerBeep();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(id);
  }, [timerRunning]);

  const metrics = useMemo(() => calculateMetrics(bmiForm), [bmiForm]);

  const today = todayISO();
  const workoutChecklistKey = `ip_workout_done:${snapshot?.memberId || snapshot?.code || 'member'}:${today}`;
  const [workoutDone, setWorkoutDone] = useState({});

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(workoutChecklistKey);
      const parsed = raw ? JSON.parse(raw) : {};
      setWorkoutDone(parsed && typeof parsed === 'object' ? parsed : {});
    } catch {
      setWorkoutDone({});
    }
  }, [workoutChecklistKey]);

  const toggleWorkoutLine = (idx) => {
    setWorkoutDone((prev) => {
      const next = { ...prev, [idx]: !prev[idx] };
      try {
        window.localStorage.setItem(workoutChecklistKey, JSON.stringify(next));
      } catch {
        // Ignore storage quota errors
      }
      return next;
    });
  };

  const recentCheckIns = useMemo(
    () => (Array.isArray(snapshot?.recentAttendance) ? snapshot.recentAttendance : []),
    [snapshot?.recentAttendance]
  );

  const last7Days = useMemo(() => {
    const hitSet = new Set(
      recentCheckIns
        .filter((a) => a.gateResult === 'allowed')
        .map((a) => toISTDateKey(a.dateKey || a.checkInAt))
    );
    const out = [];
    for (let i = 6; i >= 0; i -= 1) {
      const iso = addDaysISO(today, -i);
      const dayLabel = new Date(`${iso}T00:00:00.000Z`).toLocaleDateString('en-IN', { weekday: 'short', timeZone: 'UTC' });
      out.push({ iso, label: dayLabel.slice(0, 3), hit: hitSet.has(iso) });
    }
    return out;
  }, [recentCheckIns, today]);

  const last14Attendance = useMemo(() => {
    const cutoff = addDaysISO(today, -13);
    return recentCheckIns.filter((a) => {
      const dk = toISTDateKey(a.dateKey || a.checkInAt);
      return dk && dk >= cutoff;
    });
  }, [recentCheckIns, today]);

  const workoutLines = useMemo(() => {
    const raw = String(snapshot?.workout?.scheduleText || '');
    return raw
      .split('\n')
      .map((l) => l.trim())
      .filter((l) => l.length > 0);
  }, [snapshot?.workout?.scheduleText]);

  if (!snapshot) return null;

  const daysLeft = snapshot.expiryDate ? daysBetween(today, snapshot.expiryDate) : 0;
  const totalSpan = snapshot.startDate && snapshot.expiryDate ? Math.max(1, daysBetween(snapshot.startDate, snapshot.expiryDate)) : 30;
  const progressPct = snapshot.status === 'overdue' ? 0 : Math.max(6, Math.min(100, Math.round((Math.max(0, daysLeft) / totalSpan) * 100)));
  const dueAmount = Number(snapshot.dueAmount || 0);
  const milestone = milestoneForStreak(Number(snapshot.streak || 0), Number(snapshot.totalVisits || 0));
  const recentPayments = Array.isArray(snapshot.recentPayments) ? snapshot.recentPayments : [];
  const classesList = Array.isArray(snapshot.classes) ? snapshot.classes : [];

  const upiPayload =
    snapshot.upiId && dueAmount > 0
      ? {
          upiId: snapshot.upiId,
          payeeName: snapshot.upiPayeeName || snapshot.gymName || 'Gym',
          amount: dueAmount,
          note: `${snapshot.code || ''} Fee Renewal`,
          tr: snapshot.code || 'RENEW'
        }
      : null;
  const upiUri = upiPayload ? buildUpiUri(upiPayload) : '';
  const upiApps = upiPayload ? buildUpiAppLinks(upiPayload) : [];

  const firstName = String(snapshot.name || 'Champion').split(' ')[0];
  const heroStatusClass =
    snapshot.status === 'overdue'
      ? 'status-overdue'
      : snapshot.status === 'frozen'
        ? 'status-frozen'
        : daysLeft <= 7 && snapshot.expiryDate
          ? 'status-expiring'
          : '';

  const gymWaTarget = snapshot.gymWhatsapp || snapshot.gymPhone || '';
  const gymWaUrl = gymWaTarget
    ? buildWhatsAppUrl(gymWaTarget, `Namaste ${snapshot.gymName || 'Gym'} team! Main ${snapshot.name} (${snapshot.code}) bol raha/rahi hoon.`)
    : '';
  const freezeWaUrl = gymWaTarget
    ? buildWhatsAppUrl(
        gymWaTarget,
        `Namaste ${snapshot.gymName || 'Gym'} team! Main ${snapshot.name} (${snapshot.code}). Mujhe apni membership kuch dinon ke liye freeze karwani hai — please confirm karein.`
      )
    : '';

  const gymTel = String(snapshot.gymPhone || snapshot.gymWhatsapp || '').replace(/[^\d+]/g, '');

  const fmtTimer = `${String(Math.floor(secondsLeft / 60)).padStart(2, '0')}:${String(secondsLeft % 60).padStart(2, '0')}`;

  return (
    <div className="member-app">
      <header className="member-app-header no-print">
        <div className="member-app-header-inner">
          <div className="member-app-brand">
            <img src="/images/ironpulse-logo.jpg" alt="Gym logo" />
            <div style={{ minInlineSize: 0 }}>
              <strong>{snapshot.gymName || 'IronPulse Fitness'}</strong>
              <span>{memberMode ? 'MY MEMBER APP' : 'MEMBER PORTAL PREVIEW'}</span>
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            {canInstallApp && !isAppInstalled && onInstallApp ? (
              <button type="button" className="btn btn-primary btn-sm" onClick={onInstallApp} aria-label="Install Member App">
                <Download size={14} aria-hidden="true" /> Install
              </button>
            ) : null}
            {onToggleTheme ? (
              <button type="button" className="icon-btn" onClick={onToggleTheme} aria-label="Theme toggle">
                {colorScheme === 'dark' ? <Sun size={16} aria-hidden="true" /> : <Moon size={16} aria-hidden="true" />}
              </button>
            ) : null}
            {onExit ? (
              <button type="button" className="btn btn-sm" onClick={onExit}>
                {memberMode ? (
                  <>
                    <LogOut size={14} aria-hidden="true" /> Logout
                  </>
                ) : (
                  <>
                    <ArrowLeft size={14} aria-hidden="true" /> Admin
                  </>
                )}
              </button>
            ) : null}
          </div>
        </div>
      </header>

      <main className="member-app-main">
        {tab === 'home' ? (
          <>
            <section className={`member-hero ${heroStatusClass}`}>
              <div className="member-hero-top">
                <div>
                  <div style={{ fontSize: '0.78rem', opacity: 0.78 }}>Namaste, {firstName} 👋</div>
                  <h1 className="member-hero-name">{snapshot.name}</h1>
                  <div style={{ fontSize: '0.82rem', opacity: 0.85, marginBlockStart: 3 }}>
                    {snapshot.code} • {snapshot.planName}
                  </div>
                </div>
                <span className={`badge ${snapshot.status === 'frozen' ? 'badge-neutral' : snapshot.status === 'overdue' ? 'badge-danger' : 'badge-ok'}`}>
                  {snapshot.status || 'active'}
                </span>
              </div>

              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.76rem', opacity: 0.88, marginBlockEnd: 6 }}>
                  <span>Valid till: <strong>{formatDateShort(snapshot.expiryDate)}</strong></span>
                  <strong className="tabular">{daysLeft < 0 ? `${Math.abs(daysLeft)}d overdue` : `${daysLeft}d left`}</strong>
                </div>
                <div className="member-progress-track">
                  <div className="member-progress-fill" style={{ inlineSize: `${progressPct}%` }} />
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.78rem', opacity: 0.9, flexWrap: 'wrap', gap: 6 }}>
                <span>
                  <Award size={14} style={{ display: 'inline', verticalAlign: 'middle', color: milestone.color, marginInlineEnd: 4 }} aria-hidden="true" />
                  <strong>{milestone.label}</strong>
                </span>
                <span>
                  {snapshot.locker ? `Locker ${snapshot.locker} • ` : ''}Coach: {snapshot.trainerName || 'Floor'}
                </span>
              </div>
            </section>

            {dueAmount > 0 || (snapshot.expiryDate && daysLeft <= 7) ? (
              <div className="auth-banner no-print" role="status">
                <span>
                  {dueAmount > 0
                    ? `Pending fee ${formatINR(dueAmount)} baki hai.`
                    : daysLeft < 0
                      ? `Membership ${Math.abs(daysLeft)} din overdue hai — renew karein!`
                      : `Membership ${daysLeft} din mein expire ho rahi hai.`}
                </span>
                <button type="button" className="btn btn-primary btn-sm" onClick={() => switchTab('fees')}>
                  {dueAmount > 0 ? 'Pay Now' : 'Renew'}
                </button>
              </div>
            ) : null}

            <section className="member-stats-row" aria-label="My fitness stats">
              <div className="member-stat-box">
                <strong className="tabular" style={{ color: 'var(--brand)' }}>{snapshot.streak || 0}d</strong>
                <span><Flame size={11} style={{ display: 'inline', verticalAlign: 'middle' }} aria-hidden="true" /> Streak</span>
              </div>
              <div className="member-stat-box">
                <strong className="tabular" style={{ color: 'var(--ok)' }}>{snapshot.totalVisits || recentCheckIns.length}</strong>
                <span>Visits</span>
              </div>
              <div className="member-stat-box">
                <strong className="tabular" style={{ color: daysLeft <= 7 ? 'var(--warn)' : 'var(--info)' }}>
                  {daysLeft < 0 ? 0 : daysLeft}d
                </strong>
                <span>Days Left</span>
              </div>
              <div className="member-stat-box">
                <strong className="tabular" style={{ color: dueAmount > 0 ? 'var(--danger)' : 'var(--ok)' }}>
                  {dueAmount > 0 ? formatINR(dueAmount) : 'Clear'}
                </strong>
                <span>Due</span>
              </div>
            </section>

            <section className="member-quick-grid" aria-label="Member quick actions">
              <button type="button" className="member-quick-btn" onClick={() => switchTab('pass')}>
                <QrCode size={20} color="var(--brand)" aria-hidden="true" /> Entry QR
              </button>
              <button type="button" className="member-quick-btn" onClick={() => switchTab('fees')}>
                <CreditCard size={20} color={dueAmount > 0 ? 'var(--danger)' : 'var(--ok)'} aria-hidden="true" /> {dueAmount > 0 ? 'Pay Fee' : 'Receipts'}
              </button>
              <button type="button" className="member-quick-btn" onClick={() => switchTab('workout')}>
                <Dumbbell size={20} color="var(--info)" aria-hidden="true" /> Workout
              </button>
              <button type="button" className="member-quick-btn" onClick={() => switchTab('diet')}>
                <Utensils size={20} color="var(--ok)" aria-hidden="true" /> Diet Plan
              </button>
              {gymTel ? (
                <a className="member-quick-btn" href={`tel:${gymTel}`}>
                  <Phone size={20} color="var(--info)" aria-hidden="true" /> Call Gym
                </a>
              ) : (
                <button type="button" className="member-quick-btn" onClick={() => switchTab('diet')}>
                  <Calculator size={20} color="var(--brand)" aria-hidden="true" /> BMI Calc
                </button>
              )}
              {gymWaUrl ? (
                <a className="member-quick-btn" href={gymWaUrl} target="_blank" rel="noopener noreferrer">
                  <MessageCircle size={20} color="var(--whatsapp)" aria-hidden="true" /> WhatsApp
                </a>
              ) : (
                <button type="button" className="member-quick-btn" onClick={() => switchTab('workout')}>
                  <Timer size={20} color="var(--brand)" aria-hidden="true" /> Rest Timer
                </button>
              )}
            </section>

            <section className="member-card">
              <h2><CalendarCheck2 size={17} color="var(--ok)" aria-hidden="true" /> Last 7 Days Consistency</h2>
              <div className="member-week-strip">
                {last7Days.map((d) => (
                  <div key={d.iso} className={`member-week-day ${d.hit ? 'hit' : ''}`}>
                    <div>{d.label}</div>
                    <strong>{d.hit ? '✓' : '·'}</strong>
                  </div>
                ))}
              </div>
            </section>

            {classesList.length ? (
              <section className="member-card">
                <h2><Clock size={17} color="var(--brand)" aria-hidden="true" /> Gym Group Classes</h2>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8, fontSize: '0.84rem' }}>
                  {classesList.slice(0, 4).map((cl, idx) => (
                    <div key={`${cl.name}-${idx}`} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, padding: '8px 10px', borderRadius: 10, background: 'var(--surface-2)' }}>
                      <div>
                        <strong>{cl.name}</strong>
                        <div className="field-hint">{cl.daySchedule} • {cl.timeSlot}</div>
                      </div>
                      <span className="badge badge-info">{cl.room || cl.trainerName || 'Open'}</span>
                    </div>
                  ))}
                </div>
              </section>
            ) : null}

            {recentCheckIns.length ? (
              <section className="member-card">
                <h2><CheckCircle2 size={17} color="var(--info)" aria-hidden="true" /> Recent Check-Ins</h2>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: '0.84rem' }}>
                  {recentCheckIns.slice(0, 5).map((a, idx) => (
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
          </>
        ) : null}

        {tab === 'pass' ? (
          <>
            <article className="member-pass-frame">
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <img src="/images/ironpulse-logo.jpg" alt="" width={36} height={36} style={{ borderRadius: 9 }} />
                <div style={{ textAlign: 'start' }}>
                  <div style={{ fontFamily: 'var(--font-display)', fontSize: '1.25rem', fontWeight: 800 }}>
                    {snapshot.gymName || 'IronPulse Fitness Studio'}
                  </div>
                  <div style={{ fontSize: '0.7rem', opacity: 0.72 }}>GATE ENTRY DIGITAL PASS</div>
                </div>
              </div>

              <div className="id-card-qr" style={{ marginBlock: 4 }}>
                <QrCodeImg value={`IRONPULSE:${snapshot.code}:${snapshot.memberId || 'PASS'}`} size={196} alt={`${snapshot.name} entry QR pass`} />
              </div>

              <div>
                <h1 style={{ margin: 0, fontSize: '1.5rem', fontWeight: 800 }}>{snapshot.name}</h1>
                <div style={{ opacity: 0.85, fontSize: '0.9rem' }}>{snapshot.code} • {snapshot.planName}</div>
              </div>

              <div style={{ inlineSize: '100%', display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8, padding: 12, borderRadius: 14, background: 'rgba(255,255,255,0.09)', fontSize: '0.8rem' }}>
                <div>
                  <div style={{ opacity: 0.65 }}>Valid Till</div>
                  <strong className="tabular">{formatDateShort(snapshot.expiryDate)}</strong>
                </div>
                <div>
                  <div style={{ opacity: 0.65 }}>Locker</div>
                  <strong>{snapshot.locker || '—'}</strong>
                </div>
                <div>
                  <div style={{ opacity: 0.65 }}>Status</div>
                  <strong style={{ textTransform: 'uppercase' }}>{snapshot.status || 'active'}</strong>
                </div>
              </div>
            </article>

            <div className="no-print" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              <button type="button" className="btn btn-primary" style={{ justifyContent: 'center' }} onClick={() => window.print()}>
                <Printer size={15} aria-hidden="true" /> Print / Save Pass
              </button>
              {gymWaUrl ? (
                <a className="btn btn-whatsapp" style={{ justifyContent: 'center' }} href={gymWaUrl} target="_blank" rel="noopener noreferrer">
                  <MessageCircle size={15} aria-hidden="true" /> Reception Help
                </a>
              ) : null}
            </div>
            <p className="field-hint" style={{ textAlign: 'center', margin: 0 }}>
              Reception scanner ke saamne yeh QR dikhayein — instant entry!
            </p>

            <section className="member-card no-print">
              <h2><CalendarCheck2 size={17} color="var(--info)" aria-hidden="true" /> Last 14 Days Attendance ({last14Attendance.length})</h2>
              {last14Attendance.length ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: '0.84rem' }}>
                  {last14Attendance.slice(0, 20).map((a, idx) => (
                    <div key={`${a.checkInAt}-${idx}`} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '7px 10px', borderRadius: 10, background: 'var(--surface-2)' }}>
                      <div>
                        <strong className="tabular">{formatDateShort(a.dateKey || a.checkInAt)}</strong>
                        <div className="field-hint tabular">
                          In: {formatTimeShort(a.checkInAt)}{a.checkOutAt ? ` • Out: ${formatTimeShort(a.checkOutAt)}` : ''}
                        </div>
                      </div>
                      <span className={`badge ${a.gateResult === 'allowed' ? 'badge-ok' : 'badge-danger'}`}>
                        {a.gateResult === 'allowed' ? 'Allowed' : 'Blocked'}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="field-hint" style={{ margin: 0 }}>
                  Pichle 14 din mein koi check-in log nahi hai. Aaj gym mein QR scan karein!
                </p>
              )}
            </section>
          </>
        ) : null}

        {tab === 'workout' ? (
          <>
            <section className="member-card">
              <h2><Timer size={18} color="var(--brand)" aria-hidden="true" /> Floor Rest / HIIT Timer</h2>
              <div className="member-timer-display tabular">{fmtTimer}</div>
              <div className="chip-row" style={{ justifyContent: 'center' }}>
                {[30, 60, 90, 120].map((sec) => (
                  <button
                    key={sec}
                    type="button"
                    className="chip"
                    aria-pressed={timerPreset === sec}
                    onClick={() => {
                      setTimerRunning(false);
                      setTimerPreset(sec);
                      setSecondsLeft(sec);
                    }}
                  >
                    {sec}s
                  </button>
                ))}
              </div>
              <div style={{ display: 'flex', justifyContent: 'center', gap: 10, marginBlockStart: 6 }}>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => {
                    if (secondsLeft === 0) setSecondsLeft(timerPreset);
                    setTimerRunning((r) => !r);
                  }}
                >
                  {timerRunning ? <><Pause size={15} aria-hidden="true" /> Pause</> : <><Play size={15} aria-hidden="true" /> Start</>}
                </button>
                <button
                  type="button"
                  className="btn"
                  onClick={() => {
                    setTimerRunning(false);
                    setSecondsLeft(timerPreset);
                  }}
                >
                  <RotateCcw size={15} aria-hidden="true" /> Reset
                </button>
              </div>
            </section>

            <section className="member-card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <h2 style={{ margin: 0 }}><Dumbbell size={18} color="var(--brand)" aria-hidden="true" /> {snapshot.workout?.name || 'Mera Workout Split'}</h2>
                {workoutLines.length ? (
                  <span className="badge badge-ok tabular">
                    {workoutLines.filter((_, idx) => Boolean(workoutDone[idx])).length}/{workoutLines.length} done today
                  </span>
                ) : null}
              </div>
              {snapshot.workout ? (
                <>
                  <div className="chip-row">
                    {snapshot.workout.goal ? <span className="badge badge-info">{snapshot.workout.goal}</span> : null}
                    {snapshot.workout.level ? <span className="badge badge-ok">{snapshot.workout.level}</span> : null}
                    {snapshot.workout.daysPerWeek ? <span className="badge badge-warn">{snapshot.workout.daysPerWeek} days/week</span> : null}
                  </div>
                  {workoutLines.length ? (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                      {workoutLines.map((line, idx) => {
                        const checked = Boolean(workoutDone[idx]);
                        return (
                          <label
                            key={`${idx}-${line.slice(0, 16)}`}
                            className="checkbox-row"
                            style={{
                              padding: '8px 10px',
                              borderRadius: 10,
                              background: checked ? 'rgba(16, 185, 129, 0.1)' : 'var(--surface-2)',
                              cursor: 'pointer',
                              fontSize: '0.86rem',
                              textDecoration: checked ? 'line-through' : 'none',
                              opacity: checked ? 0.72 : 1
                            }}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleWorkoutLine(idx)}
                            />
                            <span>{line}</span>
                          </label>
                        );
                      })}
                    </div>
                  ) : (
                    <pre style={{ margin: 0, fontFamily: 'var(--font-sans)', fontSize: '0.86rem', whiteSpace: 'pre-wrap', lineHeight: 1.55 }}>
                      {snapshot.workout.scheduleText}
                    </pre>
                  )}
                </>
              ) : (
                <p className="field-hint" style={{ margin: 0 }}>
                  Abhi koi personal workout split assign nahi hua hai. Reception/Coach se apna goal ({snapshot.goal || 'Fitness'}) batakar plan assign karwayein.
                </p>
              )}
            </section>
          </>
        ) : null}

        {tab === 'diet' ? (
          <>
            <section className="member-card">
              <h2><Utensils size={18} color="var(--ok)" aria-hidden="true" /> {snapshot.diet?.name || 'Mera Indian Diet Plan'}</h2>
              {snapshot.diet ? (
                <>
                  <div className="chip-row">
                    <span className="badge badge-info">{snapshot.diet.calories} kcal</span>
                    <span className="badge badge-ok">P: {snapshot.diet.proteinG}g</span>
                    <span className="badge badge-warn">C: {snapshot.diet.carbsG}g</span>
                    {snapshot.diet.fatsG ? <span className="badge badge-neutral">F: {snapshot.diet.fatsG}g</span> : null}
                    {snapshot.diet.type ? <span className="badge badge-neutral">{snapshot.diet.type}</span> : null}
                  </div>
                  <pre style={{ margin: 0, fontFamily: 'var(--font-sans)', fontSize: '0.86rem', whiteSpace: 'pre-wrap', lineHeight: 1.55 }}>
                    {snapshot.diet.mealsText}
                  </pre>
                </>
              ) : (
                <p className="field-hint" style={{ margin: 0 }}>
                  Abhi koi diet chart assign nahi hua hai. Neeche apna BMI &amp; daily macros calculate karein!
                </p>
              )}
            </section>

            <section className="member-card">
              <h2><Calculator size={18} color="var(--brand)" aria-hidden="true" /> Apna BMI &amp; Daily Macro Calculator</h2>
              <div className="form-grid">
                <div className="field">
                  <label htmlFor="mp-wt">Weight (kg)</label>
                  <input id="mp-wt" type="number" min="25" max="250" value={bmiForm.weightKg} onChange={(e) => setBmiForm({ ...bmiForm, weightKg: e.target.value })} />
                </div>
                <div className="field">
                  <label htmlFor="mp-ht">Height (cm)</label>
                  <input id="mp-ht" type="number" min="100" max="240" value={bmiForm.heightCm} onChange={(e) => setBmiForm({ ...bmiForm, heightCm: e.target.value })} />
                </div>
                <div className="field">
                  <label htmlFor="mp-age">Age</label>
                  <input id="mp-age" type="number" min="12" max="90" value={bmiForm.age} onChange={(e) => setBmiForm({ ...bmiForm, age: e.target.value })} />
                </div>
                <div className="field">
                  <label htmlFor="mp-goal">Goal</label>
                  <select id="mp-goal" value={bmiForm.goal} onChange={(e) => setBmiForm({ ...bmiForm, goal: e.target.value })}>
                    <option value="cut">Fat Loss</option>
                    <option value="maintain">Maintain</option>
                    <option value="bulk">Muscle Gain</option>
                  </select>
                </div>
              </div>
              <div className="member-stats-row" style={{ marginBlockStart: 4 }}>
                <div className="member-stat-box">
                  <strong className="tabular">{metrics.bmi}</strong>
                  <span>{metrics.bmiLabel}</span>
                </div>
                <div className="member-stat-box">
                  <strong className="tabular">{metrics.targetCalories}</strong>
                  <span>kcal/day</span>
                </div>
                <div className="member-stat-box">
                  <strong className="tabular" style={{ color: 'var(--ok)' }}>{metrics.proteinG}g</strong>
                  <span>Protein</span>
                </div>
                <div className="member-stat-box">
                  <strong className="tabular" style={{ color: 'var(--warn)' }}>{metrics.carbsG}g</strong>
                  <span>Carbs</span>
                </div>
              </div>
            </section>
          </>
        ) : null}

        {tab === 'fees' ? (
          <>
            {upiUri ? (
              <section className="member-card">
                <h2><CreditCard size={18} color="var(--danger)" aria-hidden="true" /> Pending Fee Pay Karein: {formatINR(dueAmount)}</h2>
                <div className="upi-pay-box" style={{ marginBlockStart: 4, padding: 12 }}>
                  <div className="upi-qr-frame">
                    <QrCodeImg value={upiUri} size={118} alt="Scan to pay gym fees with UPI" />
                  </div>
                  <div style={{ flex: 1, minInlineSize: 170 }}>
                    <p className="field-hint" style={{ margin: '0 0 8px' }}>
                      Sabhi UPI apps se instant scan ya tap karke pay karein ({snapshot.upiId}).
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
                      {gymWaTarget ? (
                        <a
                          className="btn btn-whatsapp btn-sm"
                          href={buildWhatsAppUrl(gymWaTarget, `Hi ${snapshot.gymName}! Maine (${snapshot.name}, ${snapshot.code}) ${formatINR(dueAmount)} UPI se pay kar diya hai. Screenshot bhej raha/rahi hoon.`)}
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          <MessageCircle size={13} aria-hidden="true" /> Paid Confirmation
                        </a>
                      ) : null}
                    </div>
                  </div>
                </div>
              </section>
            ) : (
              <section className="member-card" style={{ borderColor: 'rgba(16, 185, 129, 0.45)' }}>
                <h2 style={{ color: 'var(--ok)' }}><CheckCircle2 size={18} aria-hidden="true" /> Sabhi Dues Clear Hain!</h2>
                <p className="field-hint" style={{ margin: 0 }}>
                  Aapka <strong>{snapshot.planName}</strong> plan <strong>{formatDateShort(snapshot.expiryDate)}</strong> tak valid hai.
                </p>
              </section>
            )}

            <section className="member-card">
              <h2><CreditCard size={17} color="var(--info)" aria-hidden="true" /> Mere Payment Receipts</h2>
              {recentPayments.length ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8, fontSize: '0.84rem' }}>
                  {recentPayments.map((p, idx) => (
                    <div key={`${p.invoiceNo}-${idx}`} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 10px', borderRadius: 10, background: 'var(--surface-2)' }}>
                      <div>
                        <strong className="tabular">{p.invoiceNo}</strong>
                        <div className="field-hint">{p.planName} • {formatDateShort(p.paidDate)}</div>
                      </div>
                      <div style={{ textAlign: 'end' }}>
                        <strong className="tabular">{formatINR(p.totalAmount)}</strong>
                        <div>
                          <span className={`badge ${p.status === 'paid' ? 'badge-ok' : p.status === 'refunded' ? 'badge-danger' : 'badge-warn'}`}>
                            {p.status}
                          </span>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="field-hint" style={{ margin: 0 }}>Abhi koi payment receipt available nahi hai.</p>
              )}
            </section>

            <section className="member-card">
              <h2><MapPin size={17} color="var(--brand)" aria-hidden="true" /> Gym Details &amp; Timings</h2>
              <p className="field-hint" style={{ margin: 0 }}>
                <strong>{snapshot.gymName}</strong><br />
                {snapshot.gymAddress ? `${snapshot.gymAddress}${snapshot.gymCity ? `, ${snapshot.gymCity}` : ''}` : snapshot.gymCity || 'Reception desk par contact karein.'}<br />
                Timings: <strong>{snapshot.openTime || '05:30'} – {snapshot.closeTime || '22:30'}</strong>
                {snapshot.gymPhone ? <><br />Phone: <strong>{snapshot.gymPhone}</strong></> : null}
              </p>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                {gymTel ? (
                  <a className="btn btn-sm" href={`tel:${gymTel}`}>
                    <Phone size={14} aria-hidden="true" /> Call Gym
                  </a>
                ) : null}
                {gymWaUrl ? (
                  <a className="btn btn-whatsapp btn-sm" href={gymWaUrl} target="_blank" rel="noopener noreferrer">
                    <MessageCircle size={14} aria-hidden="true" /> WhatsApp Gym
                  </a>
                ) : null}
                {freezeWaUrl && snapshot.status !== 'frozen' ? (
                  <a className="btn btn-sm" href={freezeWaUrl} target="_blank" rel="noopener noreferrer">
                    <Pause size={14} aria-hidden="true" /> Request Freeze
                  </a>
                ) : null}
                {onExit ? (
                  <button type="button" className="btn btn-danger btn-sm" onClick={onExit}>
                    <LogOut size={14} aria-hidden="true" /> {memberMode ? 'Logout Member' : 'Back to Admin'}
                  </button>
                ) : null}
              </div>
            </section>
          </>
        ) : null}
      </main>

      <nav className="member-app-nav no-print" aria-label="Member portal navigation">
        <div className="member-app-nav-inner">
          {[
            { id: 'home', label: 'Home', icon: Home },
            { id: 'pass', label: 'Entry QR', icon: QrCode },
            { id: 'workout', label: 'Workout', icon: Dumbbell },
            { id: 'diet', label: 'Diet', icon: Utensils },
            { id: 'fees', label: 'Fees', icon: CreditCard }
          ].map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                className={`member-nav-btn ${tab === item.id ? 'active' : ''}`}
                aria-current={tab === item.id ? 'page' : undefined}
                onClick={() => switchTab(item.id)}
              >
                <Icon size={19} aria-hidden="true" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
