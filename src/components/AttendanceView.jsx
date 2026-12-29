import { useEffect, useMemo, useRef, useState } from 'react';
import jsQR from 'jsqr';
import {
  Camera,
  CameraOff,
  CheckCircle2,
  Download,
  Flame,
  LogOut,
  Nfc,
  QrCode,
  ShieldAlert,
  UserCheck,
  Volume2,
  VolumeX
} from 'lucide-react';
import {
  deriveMemberStatus,
  exportToCsv,
  formatDateShort,
  formatINR,
  formatTimeShort,
  parseAttendanceQr,
  todayISO
} from '../lib/automation.js';

let sharedBeepCtx = null;
function playBeep(ok) {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    if (!sharedBeepCtx || sharedBeepCtx.state === 'closed') sharedBeepCtx = new AudioCtx();
    if (sharedBeepCtx.state === 'suspended') sharedBeepCtx.resume().catch(() => {});
    const osc = sharedBeepCtx.createOscillator();
    const gain = sharedBeepCtx.createGain();
    osc.type = ok ? 'sine' : 'square';
    osc.frequency.value = ok ? 820 : 240;
    gain.gain.value = 0.08;
    osc.connect(gain);
    gain.connect(sharedBeepCtx.destination);
    osc.start();
    osc.stop(sharedBeepCtx.currentTime + (ok ? 0.14 : 0.3));
  } catch {
    // Ignore audio errors when autoplay is blocked
  }
}

function speakGreeting(text, enabled) {
  if (!enabled || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  try {
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = 'en-IN';
    utter.rate = 1.05;
    window.speechSynthesis.speak(utter);
  } catch {
    // Ignore speech synthesis errors
  }
}

export default function AttendanceView({
  members,
  attendance,
  onRecordCheckIn,
  onRecordCheckOut,
  onVerifyDynamicQr,
  onNavigate
}) {
  const [scanInput, setScanInput] = useState('');
  const [lastResult, setLastResult] = useState(null);
  const [dateFilter, setDateFilter] = useState(todayISO());
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const [nfcActive, setNfcActive] = useState(false);
  const [nfcNote, setNfcNote] = useState('');

  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const streamRef = useRef(null);
  const rafRef = useRef(0);
  const nfcReaderRef = useRef(null);
  const lastCodeRef = useRef({ code: '', ts: 0 });
  const membersRef = useRef(members);

  useEffect(() => {
    membersRef.current = members;
  }, [members]);

  const today = todayISO();
  const insideNowCount = useMemo(
    () => attendance.filter((a) => a.dateKey === today && a.gateResult === 'allowed' && !a.checkOutAt).length,
    [attendance, today]
  );
  const capacityMax = 40;
  const capacityPct = Math.min(100, Math.round((insideNowCount / capacityMax) * 100));

  const startNfc = async () => {
    if (nfcReaderRef.current) {
      setNfcNote('NFC Scanner pehle se LIVE hai — NFC card phone ke peeche tap karein.');
      return;
    }
    setNfcNote('');
    if (!('NDEFReader' in window)) {
      setNfcNote('Web NFC sirf Android Chrome par supported hai (NFC card/sticker tap ke liye).');
      return;
    }
    try {
      const reader = new window.NDEFReader();
      await reader.scan();
      nfcReaderRef.current = reader;
      setNfcActive(true);
      setNfcNote('NFC Scanner LIVE — Member ka NFC card/tag phone ke peeche tap karein.');
      reader.addEventListener('reading', ({ message, serialNumber }) => {
        let code = '';
        for (const rec of message?.records || []) {
          if (rec.recordType === 'text') {
            try {
              const dec = new TextDecoder(rec.encoding || 'utf-8');
              code = dec.decode(rec.data).trim();
              if (code) break;
            } catch {
              // ignore decode issue
            }
          }
        }
        processQrCode(code || serialNumber || '', 'nfc');
      });
    } catch (err) {
      nfcReaderRef.current = null;
      setNfcActive(false);
      setNfcNote(err?.message || 'NFC permission denied ya disabled hai.');
    }
  };

  const processQrCode = async (rawValue, method = 'qr') => {
    const raw = String(rawValue || '').trim();
    if (!raw) return;
    const parsedQr = parseAttendanceQr(raw);
    if (parsedQr.dynamic && parsedQr.expired) {
      playBeep(false);
      speakGreeting('QR code expired. Please refresh member pass.', voiceEnabled);
      setLastResult({
        allowed: false,
        title: 'SCREENSHOT / EXPIRED QR BLOCKED',
        detail: 'Yeh rotating QR 60 seconds se purana hai — Member app mein fresh QR dikhayein.',
        member: null
      });
      return;
    }
    if (parsedQr.dynamic && onVerifyDynamicQr) {
      const check = await onVerifyDynamicQr(raw);
      if (check && !check.ok) {
        playBeep(false);
        speakGreeting('Invalid QR code.', voiceEnabled);
        setLastResult({
          allowed: false,
          title: 'DYNAMIC QR BLOCKED',
          detail: check.error || 'Fake ya invalid QR signature block kiya gaya.',
          member: null
        });
        return;
      }
    }
    const cleaned = parsedQr.cleaned;
    const q = cleaned.toLowerCase();
    const digitsOnly = cleaned.replace(/\D/g, '');
    const normDigits = digitsOnly.length === 12 && digitsOnly.startsWith('91') ? digitsOnly.slice(2) : digitsOnly;
    const match = membersRef.current.find((m) => {
      const mCode = String(m.code || '').trim().toLowerCase();
      const mPhoneDigits = String(m.phone || '').replace(/\D/g, '');
      const mNorm = mPhoneDigits.length === 12 && mPhoneDigits.startsWith('91') ? mPhoneDigits.slice(2) : mPhoneDigits;
      if (mCode && mCode === q) return true;
      if (normDigits.length >= 10 && mNorm === normDigits) return true;
      if (normDigits.length >= 4 && mNorm.endsWith(normDigits)) return true;
      return q.length >= 2 && String(m.name || '').toLowerCase().includes(q);
    });
    if (!match) {
      playBeep(false);
      speakGreeting('Member not found', voiceEnabled);
      setLastResult({
        ok: false,
        duplicate: false,
        title: 'Member Nahi Mila',
        detail: `"${raw}" ke liye koi valid Member ID, 4+ digit phone, ya naam match nahi hua.`
      });
      return;
    }
    const res = await onRecordCheckIn(match, method);
    if (res) {
      const isAllowed = res.gateResult === 'allowed';
      const isDup = Boolean(res.duplicate);
      playBeep(isAllowed && !isDup);
      speakGreeting(
        isDup
          ? `${match.name} already checked in`
          : isAllowed
            ? `Welcome ${match.name}`
            : res.gateResult === 'blocked_frozen'
              ? `Access blocked. ${match.name} plan is frozen`
              : `Access blocked. ${match.name} membership expired`,
        voiceEnabled
      );
      setLastResult({
        ok: isAllowed && !isDup,
        duplicate: isDup,
        member: match,
        gateResult: res.gateResult,
        title: isDup
          ? `Pehle se Check-In Hai (${match.name})`
          : isAllowed
            ? `Gate Open — Welcome ${match.name}!`
            : res.gateResult === 'blocked_frozen'
              ? `Gate Blocked — Plan Frozen (${match.name})`
              : `Gate Blocked — Membership Expired (${match.name})`,
        detail: res.note
      });
    }
  };

  const stopCamera = () => {
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    rafRef.current = 0;
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) videoRef.current.srcObject = null;
    setCameraActive(false);
  };

  useEffect(() => {
    return () => stopCamera();
  }, []);

  const startCamera = async () => {
    setCameraError('');
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError('Is browser mein camera access supported nahi hai. Neeche ID box se check-in karein.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' } },
        audio: false
      });
      streamRef.current = stream;
      setCameraActive(true);
      await new Promise((r) => setTimeout(r, 80));
      const video = videoRef.current;
      if (!video) return;
      video.srcObject = stream;
      await video.play();

      const detector =
        'BarcodeDetector' in window
          ? new window.BarcodeDetector({ formats: ['qr_code'] })
          : null;

      const scanFrame = async () => {
        if (!streamRef.current || !videoRef.current) return;
        const vid = videoRef.current;
        if (vid.readyState >= 2) {
          let found = '';
          if (detector) {
            try {
              const codes = await detector.detect(vid);
              if (codes?.[0]?.rawValue) found = codes[0].rawValue;
            } catch {
              // Fallback below if detector throws
            }
          }
          if (!found && canvasRef.current) {
            const canvas = canvasRef.current;
            const w = Math.min(480, vid.videoWidth || 480);
            const h = Math.round(((vid.videoHeight || 360) / Math.max(vid.videoWidth || 480, 1)) * w);
            canvas.width = w;
            canvas.height = h;
            const ctx = canvas.getContext('2d', { willReadFrequently: true });
            ctx.drawImage(vid, 0, 0, w, h);
            const imgData = ctx.getImageData(0, 0, w, h);
            const decoded = jsQR(imgData.data, w, h, { inversionAttempts: 'dontInvert' });
            if (decoded?.data) found = decoded.data;
          }

          if (found) {
            const now = Date.now();
            if (lastCodeRef.current.code !== found || now - lastCodeRef.current.ts > 4000) {
              lastCodeRef.current = { code: found, ts: now };
              await processQrCode(found, 'qr');
              stopCamera();
              return;
            }
          }
        }
        rafRef.current = requestAnimationFrame(scanFrame);
      };

      rafRef.current = requestAnimationFrame(scanFrame);
    } catch {
      setCameraError('Camera permission denied ya device camera busy hai. Browser settings check karein ya ID type karein.');
      stopCamera();
    }
  };

  const handleScanSubmit = async (e) => {
    e.preventDefault();
    if (!scanInput.trim()) return;
    await processQrCode(scanInput, 'qr');
    setScanInput('');
  };

  const dayRows = useMemo(
    () =>
      attendance
        .filter((a) => (!dateFilter ? true : a.dateKey === dateFilter))
        .sort((a, b) => String(b.checkInAt).localeCompare(String(a.checkInAt))),
    [attendance, dateFilter]
  );

  const streakLeaders = useMemo(
    () => [...members].sort((a, b) => Number(b.streak || 0) - Number(a.streak || 0)).slice(0, 5),
    [members]
  );

  return (
    <>
      <div className="kiosk-grid">
        <div className="panel">
          <div className="panel-header">
            <div>
              <h2 className="panel-title">Smart QR / NFC / Voice Check-In Kiosk</h2>
              <p className="panel-sub">Camera QR, Android NFC card tap ya ID type — expired plans auto-block!</p>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <button
                type="button"
                className="icon-btn"
                onClick={() => setVoiceEnabled((v) => !v)}
                aria-pressed={voiceEnabled}
                aria-label={voiceEnabled ? 'Voice greeting band karein' : 'Voice greeting chalu karein'}
                title={voiceEnabled ? 'Voice Greeting ON' : 'Voice Greeting OFF'}
              >
                {voiceEnabled ? <Volume2 size={16} color="var(--brand)" aria-hidden="true" /> : <VolumeX size={16} aria-hidden="true" />}
              </button>
              <QrCode size={22} color="var(--brand)" aria-hidden="true" />
            </div>
          </div>

          <div className="capacity-gauge" style={{ marginBlockEnd: 12 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8rem', marginBlockEnd: 4 }}>
              <span><strong>Live Floor Occupancy:</strong> {insideNowCount} / {capacityMax} inside</span>
              <span className="tabular">{capacityPct}%</span>
            </div>
            <div className="capacity-track">
              <div
                className="capacity-fill"
                style={{
                  inlineSize: `${capacityPct}%`,
                  background: capacityPct >= 85 ? 'var(--danger)' : capacityPct >= 60 ? 'var(--warn)' : 'var(--ok)'
                }}
              />
            </div>
          </div>

          <form onSubmit={handleScanSubmit} style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <div style={{ flex: '1 1 200px' }}>
              <label htmlFor="kiosk-input" className="visually-hidden">Member ID, Phone ya QR Code</label>
              <input
                id="kiosk-input"
                type="text"
                value={scanInput}
                onChange={(e) => setScanInput(e.target.value)}
                placeholder="ID scan/type (e.g. IP-1001, 9810011223, Rohan)"
                autoComplete="off"
              />
            </div>
            <button type="submit" className="btn btn-primary">
              <UserCheck size={16} aria-hidden="true" /> Check-In
            </button>
            <button
              type="button"
              className={`btn ${cameraActive ? 'btn-danger' : ''}`}
              onClick={cameraActive ? stopCamera : startCamera}
            >
              {cameraActive ? <><CameraOff size={16} aria-hidden="true" /> Band Karein</> : <><Camera size={16} aria-hidden="true" /> Camera Scan</>}
            </button>
            <button
              type="button"
              className={`btn ${nfcActive ? 'btn-primary' : ''}`}
              onClick={startNfc}
            >
              <Nfc size={16} aria-hidden="true" /> {nfcActive ? 'NFC Live' : 'NFC Tap'}
            </button>
          </form>

          {nfcNote ? (
            <div className="field-hint" style={{ marginBlockStart: 8 }}>{nfcNote}</div>
          ) : null}

          {cameraError ? (
            <div className="auth-banner" role="alert" style={{ marginBlockStart: 12 }}>
              <span>{cameraError}</span>
            </div>
          ) : null}

          {cameraActive ? (
            <div className="scanner-box">
              <video ref={videoRef} playsInline muted aria-label="Live QR scanner camera feed" />
              <div className="scanner-reticle" aria-hidden="true" />
              <div className="scanner-hint">Member ka Digital QR Code orange frame mein rakhein</div>
              <canvas ref={canvasRef} hidden />
            </div>
          ) : null}

          <div style={{ marginBlockStart: 12 }}>
            <span className="field-hint">Quick test members (1-click check-in):</span>
            <div className="chip-row" style={{ marginBlockStart: 6 }}>
              {members.slice(0, 5).map((m) => {
                const st = deriveMemberStatus(m, today);
                return (
                  <button
                    key={m.id}
                    type="button"
                    className="chip"
                    onClick={() => processQrCode(m.code, 'kiosk')}
                  >
                    {m.name.split(' ')[0]} ({st === 'active' ? 'OK' : st})
                  </button>
                );
              })}
            </div>
          </div>

          {lastResult ? (
            <div className={`kiosk-result ${lastResult.duplicate ? 'duplicate' : lastResult.ok ? 'allowed' : 'blocked'}`} role="status" aria-live="polite">
              <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 }}>
                <div style={{ display: 'flex', gap: 10, alignItems: 'flex-start' }}>
                  {lastResult.ok ? (
                    <CheckCircle2 size={22} color="var(--ok)" aria-hidden="true" />
                  ) : (
                    <ShieldAlert size={22} color={lastResult.duplicate ? 'var(--warn)' : 'var(--danger)'} aria-hidden="true" />
                  )}
                  <div>
                    <strong style={{ display: 'block', fontSize: '0.96rem' }}>{lastResult.title}</strong>
                    <span className="field-hint" style={{ color: 'var(--ink)' }}>{lastResult.detail}</span>
                    {lastResult.member ? (
                      <div className="field-hint" style={{ marginBlockStart: 4 }}>
                        Plan: {lastResult.member.planName} • Expiry: {formatDateShort(lastResult.member.expiryDate)} • Due: {formatINR(lastResult.member.dueAmount || 0)}
                      </div>
                    ) : null}
                  </div>
                </div>
                {!lastResult.ok && !lastResult.duplicate && lastResult.member ? (
                  <button type="button" className="btn btn-primary btn-sm" onClick={() => onNavigate('billing')}>
                    Renew Now
                  </button>
                ) : null}
              </div>
            </div>
          ) : null}
        </div>

        <div className="panel">
          <div className="panel-header">
            <div>
              <h2 className="panel-title">Top Consistency Streaks</h2>
              <p className="panel-sub">Regular members ko reward ya shout-out dein</p>
            </div>
            <Flame size={20} color="var(--brand)" aria-hidden="true" />
          </div>
          <ul className="alert-list">
            {streakLeaders.map((m, i) => (
              <li key={m.id} className="alert-item" style={{ alignItems: 'center', padding: '10px 12px' }}>
                <div>
                  <strong>#{i + 1} {m.name}</strong>
                  <span>{m.totalVisits || 0} total visits • {m.planName}</span>
                </div>
                <span className="badge badge-warn tabular">{m.streak || 0} din streak</span>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <div className="panel">
        <div className="panel-header">
          <div>
            <h2 className="panel-title">Attendance Register</h2>
            <p className="panel-sub">{dayRows.length} entries dikh rahi hain</p>
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            <label htmlFor="att-date" className="visually-hidden">Date filter</label>
            <input
              id="att-date"
              type="date"
              style={{ inlineSize: 165 }}
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
            />
            <button type="button" className="btn btn-sm" onClick={() => setDateFilter('')}>
              All Dates
            </button>
            <button type="button" className="btn btn-sm" onClick={() => exportToCsv('ironpulse-attendance.csv', dayRows)}>
              <Download size={14} aria-hidden="true" /> CSV
            </button>
          </div>
        </div>

        <div tabIndex={0} role="region" aria-label="Attendance log table" className="table-wrapper">
          <table className="data-table">
            <thead>
              <tr>
                <th scope="col">Member</th>
                <th scope="col">Date</th>
                <th scope="col">Check-In</th>
                <th scope="col">Check-Out</th>
                <th scope="col">Method</th>
                <th scope="col">Gate Status</th>
                <th scope="col">Action</th>
              </tr>
            </thead>
            <tbody>
              {dayRows.map((a) => (
                <tr key={a.id}>
                  <th scope="row">
                    <div>{a.memberName}</div>
                    <span className="field-hint">{a.memberCode}</span>
                  </th>
                  <td data-label="Date" className="tabular">{formatDateShort(a.dateKey)}</td>
                  <td data-label="Check-In" className="tabular">{formatTimeShort(a.checkInAt)}</td>
                  <td data-label="Check-Out" className="tabular">{a.checkOutAt ? formatTimeShort(a.checkOutAt) : 'Inside Gym'}</td>
                  <td data-label="Method"><span className="badge badge-neutral">{String(a.method || 'qr').toUpperCase()}</span></td>
                  <td data-label="Gate Status">
                    {a.gateResult === 'allowed' ? (
                      <span className="badge badge-ok">Allowed</span>
                    ) : (
                      <span className="badge badge-danger">{a.gateResult === 'blocked_frozen' ? 'Blocked (Frozen)' : 'Blocked (Expired)'}</span>
                    )}
                    {a.note ? <div className="field-hint">{a.note}</div> : null}
                  </td>
                  <td data-label="Action">
                    {a.gateResult === 'allowed' && !a.checkOutAt ? (
                      <button type="button" className="btn btn-sm" onClick={() => onRecordCheckOut(a)}>
                        <LogOut size={13} aria-hidden="true" /> Out
                      </button>
                    ) : (
                      <span className="field-hint">—</span>
                    )}
                  </td>
                </tr>
              ))}
              {!dayRows.length ? (
                <tr>
                  <td colSpan={7} className="empty-state">
                    <strong>Is date par koi entry nahi hai</strong>
                    Camera QR Scan karein ya ID type karke check-in karein.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}
