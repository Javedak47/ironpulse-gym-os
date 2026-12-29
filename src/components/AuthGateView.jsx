import { useEffect, useState } from 'react';
import {
  ArrowRight,
  Download,
  ExternalLink,
  IdCard,
  KeyRound,
  LogIn,
  MessageCircle,
  Moon,
  ShieldCheck,
  Smartphone,
  Sun,
  User
} from 'lucide-react';
import { clearRecaptchaVerifier } from '../firebase.js';

export default function AuthGateView({
  initialMode = 'owner',
  onModeChange,
  hasOwnerSession = false,
  hasMemberSession = false,
  colorScheme = 'light dark',
  onToggleTheme,
  onOwnerSignIn,
  onOwnerSendOtp,
  onOwnerVerifyOtp,
  onMemberLogin,
  onMemberSendSmsOtp,
  onMemberVerifySmsOtp,
  onMemberSendWaOtp,
  onMemberVerifyWaOtp,
  whatsappOtpConfigured = false,
  canInstallApp = false,
  isAppInstalled = false,
  onInstallApp,
  authHint = '',
  authFallbackUrl = ''
}) {
  const [mode, setMode] = useState(initialMode === 'member' ? 'member' : 'owner');
  const [ownerMethod, setOwnerMethod] = useState('google'); // 'google' | 'otp'
  const [memberMethod, setMemberMethod] = useState('otp'); // 'otp' | 'id'
  const [memberOtpChannel, setMemberOtpChannel] = useState('sms'); // 'sms' | 'whatsapp'

  useEffect(() => {
    setMode(initialMode === 'member' ? 'member' : 'owner');
  }, [initialMode]);

  // Owner OTP state
  const [ownerPhone, setOwnerPhone] = useState('');
  const [ownerOtp, setOwnerOtp] = useState('');
  const [ownerOtpSent, setOwnerOtpSent] = useState(false);
  const [ownerCooldown, setOwnerCooldown] = useState(0);

  // Member login / OTP state
  const [memberCode, setMemberCode] = useState('');
  const [memberPhone, setMemberPhone] = useState('');
  const [memberOtp, setMemberOtp] = useState('');
  const [memberOtpSent, setMemberOtpSent] = useState(false);
  const [memberMaskedPhone, setMemberMaskedPhone] = useState('');
  const [memberCooldown, setMemberCooldown] = useState(0);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');

  useEffect(() => () => clearRecaptchaVerifier(), []);

  useEffect(() => {
    if (ownerCooldown <= 0) return undefined;
    const t = setTimeout(() => setOwnerCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => clearTimeout(t);
  }, [ownerCooldown]);

  useEffect(() => {
    if (memberCooldown <= 0) return undefined;
    const t = setTimeout(() => setMemberCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => clearTimeout(t);
  }, [memberCooldown]);

  const resetMessages = () => {
    setError('');
    setInfo('');
  };

  const handleSwitchMode = (next) => {
    setMode(next);
    setOwnerOtpSent(false);
    setMemberOtpSent(false);
    resetMessages();
    clearRecaptchaVerifier();
    onModeChange?.(next);
  };

  // ==================== OWNER OTP HANDLERS ====================
  const handleOwnerRequestOtp = async (e) => {
    e?.preventDefault?.();
    if (!onOwnerSendOtp) return;
    resetMessages();
    setBusy(true);
    try {
      const res = await onOwnerSendOtp(ownerPhone.trim(), 'owner-recaptcha-container');
      if (res?.ok) {
        setOwnerOtpSent(true);
        setOwnerOtp('');
        setOwnerCooldown(45);
        setInfo(`6-digit SMS OTP ${res.e164 || ownerPhone} par bhej diya gaya hai.`);
      } else {
        setError(res?.error || 'OTP send nahi ho saka.');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleOwnerConfirmOtp = async (e) => {
    e.preventDefault();
    if (!onOwnerVerifyOtp) return;
    resetMessages();
    setBusy(true);
    try {
      const res = await onOwnerVerifyOtp(ownerOtp.trim());
      if (res && !res.ok) {
        setError(res.error || 'OTP verify nahi ho saka.');
      }
    } finally {
      setBusy(false);
    }
  };

  // ==================== MEMBER HANDLERS ====================
  const handleMemberIdSubmit = async (e) => {
    e.preventDefault();
    resetMessages();
    setBusy(true);
    try {
      const res = await onMemberLogin(memberCode.trim().toUpperCase(), memberPhone.trim());
      if (res && !res.ok) {
        setError(res.error || 'Member ID ya registered mobile number galat hai.');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleMemberRequestOtp = async (e) => {
    e?.preventDefault?.();
    resetMessages();
    setBusy(true);
    try {
      const res =
        memberOtpChannel === 'whatsapp'
          ? await onMemberSendWaOtp?.(memberPhone.trim(), memberCode.trim().toUpperCase())
          : await onMemberSendSmsOtp?.(memberPhone.trim(), 'member-recaptcha-container');
      if (res?.ok) {
        setMemberOtpSent(true);
        setMemberOtp('');
        setMemberCooldown(res.cooldownSec || 45);
        setMemberMaskedPhone(res.maskedPhone || res.e164 || memberPhone.trim());
        setInfo(
          memberOtpChannel === 'whatsapp'
            ? `6-digit WhatsApp OTP ${res.maskedPhone || memberPhone} par bhej diya gaya hai.`
            : `6-digit SMS OTP ${res.e164 || memberPhone} par bhej diya gaya hai.`
        );
      } else {
        setError(res?.error || 'OTP send nahi ho saka.');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleMemberConfirmOtp = async (e) => {
    e.preventDefault();
    resetMessages();
    setBusy(true);
    try {
      const res =
        memberOtpChannel === 'whatsapp'
          ? await onMemberVerifyWaOtp?.(memberPhone.trim(), memberOtp.trim(), memberCode.trim().toUpperCase())
          : await onMemberVerifySmsOtp?.(memberOtp.trim(), memberCode.trim().toUpperCase());
      if (res && !res.ok) {
        setError(res.error || 'OTP verify nahi ho saka.');
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={`auth-gate mode-${mode}`}>
      <div className="auth-gate-top">
        <div className="auth-gate-brand">
          <img src="/images/ironpulse-logo.jpg" alt="IronPulse OS logo" />
          <div>
            <strong>{mode === 'member' ? 'IRONPULSE FITNESS' : 'IRONPULSE OS'}</strong>
            <span>{mode === 'member' ? 'MY FITNESS MEMBER APP' : 'ADMIN COMMAND CENTER'}</span>
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          {canInstallApp && !isAppInstalled && onInstallApp ? (
            <button type="button" className="btn btn-primary btn-sm" onClick={onInstallApp}>
              <Download size={14} aria-hidden="true" /> Install App
            </button>
          ) : null}
          <button
            type="button"
            className="icon-btn"
            onClick={onToggleTheme}
            aria-label="Theme badlein"
            title="Light / Dark Theme"
          >
            {colorScheme === 'dark' ? <Sun size={17} aria-hidden="true" /> : <Moon size={17} aria-hidden="true" />}
          </button>
        </div>
      </div>

      <main className="auth-gate-card">
        <div style={{ textAlign: 'center', marginBlockEnd: 16 }}>
          <span className={`badge ${mode === 'member' ? 'badge-ok' : 'badge-warn'}`} style={{ marginBlockEnd: 8 }}>
            {mode === 'member' ? 'Member Personal App' : 'Gym Owner & Staff Console'}
          </span>
          <h1 className="auth-gate-title">
            {mode === 'member' ? 'Member Login' : 'Owner / Staff Login'}
          </h1>
          <p className="field-hint" style={{ margin: '4px 0 0' }}>
            {mode === 'member'
              ? 'Apna Entry QR Pass, Workout, Diet Plan, Class Booking aur Receipts kholein'
              : 'Members, QR Attendance, GST Billing, AI Agent, Automation & Reports manage karein'}
          </p>
        </div>

        {mode === 'member' && hasOwnerSession ? (
          <div className="auth-banner" role="status" style={{ marginBlockEnd: 12 }}>
            <span>Is browser mein Owner session active hai.</span>
            <button type="button" className="btn btn-sm" onClick={() => handleSwitchMode('owner')}>
              Open Owner Dashboard
            </button>
          </div>
        ) : null}

        {mode === 'owner' && hasMemberSession ? (
          <div className="auth-banner" role="status" style={{ marginBlockEnd: 12 }}>
            <span>Is browser mein Member Pass active hai.</span>
            <button type="button" className="btn btn-sm" onClick={() => handleSwitchMode('member')}>
              Open Member Pass
            </button>
          </div>
        ) : null}

        <div className="auth-role-tabs" role="tablist" aria-label="Login type">
          <button
            type="button"
            role="tab"
            className={`auth-role-tab ${mode === 'owner' ? 'active' : ''}`}
            aria-selected={mode === 'owner'}
            onClick={() => handleSwitchMode('owner')}
          >
            <ShieldCheck size={17} aria-hidden="true" />
            <span>Owner / Staff</span>
          </button>
          <button
            type="button"
            role="tab"
            className={`auth-role-tab ${mode === 'member' ? 'active' : ''}`}
            aria-selected={mode === 'member'}
            onClick={() => handleSwitchMode('member')}
          >
            <User size={17} aria-hidden="true" />
            <span>Member App</span>
          </button>
        </div>

        {mode === 'owner' ? (
          <div className="auth-gate-panel" role="tabpanel" aria-label="Owner Login">
            <div className="auth-portal-info">
              <strong>Admin Command Center</strong>
              <p>Members, QR/NFC Attendance, GST Billing, All-UPI Invoices, WhatsApp AI Agent, Reports &amp; Staff PIN Lock manage karein.</p>
            </div>

            <div className="chip-row" role="group" aria-label="Owner login method" style={{ justifyContent: 'center' }}>
              <button
                type="button"
                className="chip"
                aria-pressed={ownerMethod === 'google'}
                onClick={() => {
                  setOwnerMethod('google');
                  setOwnerOtpSent(false);
                  resetMessages();
                  clearRecaptchaVerifier();
                }}
              >
                <LogIn size={13} style={{ display: 'inline', verticalAlign: 'middle', marginInlineEnd: 4 }} aria-hidden="true" />
                Google Sign-In
              </button>
              <button
                type="button"
                className="chip"
                aria-pressed={ownerMethod === 'otp'}
                onClick={() => {
                  setOwnerMethod('otp');
                  resetMessages();
                }}
              >
                <Smartphone size={13} style={{ display: 'inline', verticalAlign: 'middle', marginInlineEnd: 4 }} aria-hidden="true" />
                Mobile OTP (SMS)
              </button>
            </div>

            {authHint ? (
              <div className="auth-banner" role="alert">
                <span>{authHint}</span>
                {authFallbackUrl ? (
                  <a className="btn btn-sm btn-primary" href={authFallbackUrl} target="_blank" rel="noopener noreferrer">
                    <ExternalLink size={14} aria-hidden="true" /> Open in Browser
                  </a>
                ) : null}
              </div>
            ) : null}

            {error ? (
              <div className="auth-banner" role="alert">
                <span>{error}</span>
              </div>
            ) : null}

            {info ? (
              <div className="auth-banner" role="status" style={{ borderColor: 'rgba(16, 185, 129, 0.45)', background: 'rgba(16, 185, 129, 0.1)' }}>
                <span>{info}</span>
              </div>
            ) : null}

            {ownerMethod === 'google' ? (
              <button type="button" className="btn btn-primary auth-submit-btn" onClick={onOwnerSignIn}>
                <LogIn size={17} aria-hidden="true" /> Sign in with Google (Owner)
              </button>
            ) : !ownerOtpSent ? (
              <form onSubmit={handleOwnerRequestOtp} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <div className="field">
                  <label htmlFor="owner-login-phone">
                    <Smartphone size={14} style={{ display: 'inline', verticalAlign: 'middle', marginInlineEnd: 5 }} aria-hidden="true" />
                    Owner Mobile Number (+91) *
                  </label>
                  <input
                    id="owner-login-phone"
                    type="tel"
                    inputMode="numeric"
                    required
                    autoComplete="tel"
                    placeholder="10-digit mobile (e.g. 9810011223)"
                    value={ownerPhone}
                    onChange={(e) => setOwnerPhone(e.target.value)}
                  />
                </div>
                <button type="submit" className="btn btn-primary auth-submit-btn" disabled={busy}>
                  <span>{busy ? 'Sending OTP...' : 'Send SMS OTP'}</span>
                  <ArrowRight size={16} aria-hidden="true" />
                </button>
                <p className="field-hint" style={{ margin: 0, textAlign: 'center' }}>
                  Firebase Phone Auth ke liye Blaze plan &amp; Console Phone provider active hona chahiye. Naye phone login se alag empty owner account banega — existing Google gym data dekhne ke liye Google Sign-In use karein.
                </p>
              </form>
            ) : (
              <form onSubmit={handleOwnerConfirmOtp} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <div className="field">
                  <label htmlFor="owner-login-otp">
                    <KeyRound size={14} style={{ display: 'inline', verticalAlign: 'middle', marginInlineEnd: 5 }} aria-hidden="true" />
                    6-Digit SMS OTP *
                  </label>
                  <input
                    id="owner-login-otp"
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={6}
                    required
                    placeholder="••••••"
                    value={ownerOtp}
                    onChange={(e) => setOwnerOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    style={{ letterSpacing: '0.28em', fontWeight: 700, textAlign: 'center' }}
                  />
                </div>
                <button type="submit" className="btn btn-primary auth-submit-btn" disabled={busy || ownerOtp.length !== 6}>
                  <span>{busy ? 'Verifying...' : 'Verify & Open Admin'}</span>
                  <ArrowRight size={16} aria-hidden="true" />
                </button>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() => {
                      setOwnerOtpSent(false);
                      setOwnerOtp('');
                      resetMessages();
                    }}
                  >
                    Change Number
                  </button>
                  <button
                    type="button"
                    className="btn btn-sm"
                    disabled={busy || ownerCooldown > 0}
                    onClick={handleOwnerRequestOtp}
                  >
                    {ownerCooldown > 0 ? `Resend in ${ownerCooldown}s` : 'Resend OTP'}
                  </button>
                </div>
              </form>
            )}

            <div id="owner-recaptcha-container" />

            <p className="field-hint" style={{ margin: 0, textAlign: 'center' }}>
              Receptionist / Trainer desk lock sign-in ke baad <strong>Settings → Staff Role Lock</strong> mein set karein.
            </p>
          </div>
        ) : (
          <div className="auth-gate-panel" role="tabpanel" aria-label="Member Login">
            <div className="auth-portal-info">
              <strong>Digital Member Pass Portal</strong>
              <p>Apna QR Entry Pass, Expiry Date, Workout Split, Indian Diet Plan, Attendance Streak aur UPI Fee QR dekhein.</p>
            </div>

            <div className="chip-row" role="group" aria-label="Member login method" style={{ justifyContent: 'center' }}>
              <button
                type="button"
                className="chip"
                aria-pressed={memberMethod === 'otp'}
                onClick={() => {
                  setMemberMethod('otp');
                  resetMessages();
                }}
              >
                <Smartphone size={13} style={{ display: 'inline', verticalAlign: 'middle', marginInlineEnd: 4 }} aria-hidden="true" />
                Mobile OTP
              </button>
              <button
                type="button"
                className="chip"
                aria-pressed={memberMethod === 'id'}
                onClick={() => {
                  setMemberMethod('id');
                  setMemberOtpSent(false);
                  resetMessages();
                  clearRecaptchaVerifier();
                }}
              >
                <IdCard size={13} style={{ display: 'inline', verticalAlign: 'middle', marginInlineEnd: 4 }} aria-hidden="true" />
                Member ID + Phone
              </button>
            </div>

            {error ? (
              <div className="auth-banner" role="alert">
                <span>{error}</span>
              </div>
            ) : null}

            {info ? (
              <div className="auth-banner" role="status" style={{ borderColor: 'rgba(16, 185, 129, 0.45)', background: 'rgba(16, 185, 129, 0.1)' }}>
                <span>{info}</span>
              </div>
            ) : null}

            {memberMethod === 'otp' ? (
              !memberOtpSent ? (
                <form onSubmit={handleMemberRequestOtp} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                  <div className="chip-row" role="group" aria-label="OTP channel" style={{ justifyContent: 'center' }}>
                    <button
                      type="button"
                      className="chip"
                      aria-pressed={memberOtpChannel === 'sms'}
                      onClick={() => {
                        setMemberOtpChannel('sms');
                        resetMessages();
                      }}
                    >
                      <Smartphone size={13} style={{ display: 'inline', verticalAlign: 'middle', marginInlineEnd: 4 }} aria-hidden="true" />
                      SMS OTP
                    </button>
                    <button
                      type="button"
                      className="chip"
                      aria-pressed={memberOtpChannel === 'whatsapp'}
                      onClick={() => {
                        setMemberOtpChannel('whatsapp');
                        resetMessages();
                      }}
                    >
                      <MessageCircle size={13} style={{ display: 'inline', verticalAlign: 'middle', marginInlineEnd: 4 }} aria-hidden="true" />
                      WhatsApp OTP {whatsappOtpConfigured ? '• Ready' : ''}
                    </button>
                  </div>

                  {memberOtpChannel === 'whatsapp' && !whatsappOtpConfigured ? (
                    <div className="field-hint" style={{ textAlign: 'center', margin: 0 }}>
                      WhatsApp OTP ke liye server par <code>WHATSAPP_TOKEN</code> / <code>WHATSAPP_PHONE_ID</code> required hain — abhi ke liye SMS OTP ya <strong>Member ID + Phone</strong> use karein.
                    </div>
                  ) : null}

                  <div className="field">
                    <label htmlFor="mem-otp-phone">
                      <Smartphone size={14} style={{ display: 'inline', verticalAlign: 'middle', marginInlineEnd: 5 }} aria-hidden="true" />
                      Registered Mobile Number (+91) *
                    </label>
                    <input
                      id="mem-otp-phone"
                      type="tel"
                      inputMode="numeric"
                      required
                      autoComplete="tel"
                      placeholder="10-digit mobile (e.g. 9810011223)"
                      value={memberPhone}
                      onChange={(e) => setMemberPhone(e.target.value)}
                    />
                  </div>

                  <div className="field">
                    <label htmlFor="mem-otp-code">
                      <IdCard size={14} style={{ display: 'inline', verticalAlign: 'middle', marginInlineEnd: 5 }} aria-hidden="true" />
                      Member ID (optional)
                    </label>
                    <input
                      id="mem-otp-code"
                      type="text"
                      autoComplete="username"
                      placeholder="Sirf tab daalein agar same number family/multiple gyms mein ho"
                      value={memberCode}
                      onChange={(e) => setMemberCode(e.target.value.toUpperCase().replace(/\s+/g, ''))}
                    />
                  </div>

                  <button type="submit" className="btn btn-primary auth-submit-btn" disabled={busy}>
                    <span>{busy ? 'Sending OTP...' : memberOtpChannel === 'whatsapp' ? 'Send WhatsApp OTP' : 'Send SMS OTP'}</span>
                    <ArrowRight size={16} aria-hidden="true" />
                  </button>
                </form>
              ) : (
                <form onSubmit={handleMemberConfirmOtp} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                  <div className="field-hint" style={{ margin: 0, textAlign: 'center' }}>
                    OTP sent to <strong>{memberMaskedPhone || memberPhone}</strong> ({memberOtpChannel === 'whatsapp' ? 'WhatsApp' : 'SMS'})
                  </div>
                  <div className="field">
                    <label htmlFor="mem-login-otp">
                      <KeyRound size={14} style={{ display: 'inline', verticalAlign: 'middle', marginInlineEnd: 5 }} aria-hidden="true" />
                      6-Digit OTP *
                    </label>
                    <input
                      id="mem-login-otp"
                      type="text"
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      maxLength={6}
                      required
                      placeholder="••••••"
                      value={memberOtp}
                      onChange={(e) => setMemberOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                      style={{ letterSpacing: '0.28em', fontWeight: 700, textAlign: 'center' }}
                    />
                  </div>
                  <button type="submit" className="btn btn-primary auth-submit-btn" disabled={busy || memberOtp.length !== 6}>
                    <span>{busy ? 'Verifying...' : 'Verify & Open My Pass'}</span>
                    <ArrowRight size={16} aria-hidden="true" />
                  </button>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={() => {
                        setMemberOtpSent(false);
                        setMemberOtp('');
                        resetMessages();
                      }}
                    >
                      Change Number
                    </button>
                    <button
                      type="button"
                      className="btn btn-sm"
                      disabled={busy || memberCooldown > 0}
                      onClick={handleMemberRequestOtp}
                    >
                      {memberCooldown > 0 ? `Resend in ${memberCooldown}s` : 'Resend OTP'}
                    </button>
                  </div>
                </form>
              )
            ) : (
              <form onSubmit={handleMemberIdSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <div className="field">
                  <label htmlFor="mem-login-code">
                    <IdCard size={14} style={{ display: 'inline', verticalAlign: 'middle', marginInlineEnd: 5 }} aria-hidden="true" />
                    Member ID *
                  </label>
                  <input
                    id="mem-login-code"
                    type="text"
                    required
                    autoComplete="username"
                    placeholder="Jaise: IP-1001"
                    value={memberCode}
                    onChange={(e) => setMemberCode(e.target.value.toUpperCase().replace(/\s+/g, ''))}
                  />
                </div>

                <div className="field">
                  <label htmlFor="mem-login-phone">
                    <Smartphone size={14} style={{ display: 'inline', verticalAlign: 'middle', marginInlineEnd: 5 }} aria-hidden="true" />
                    Registered Mobile Number *
                  </label>
                  <input
                    id="mem-login-phone"
                    type="tel"
                    inputMode="numeric"
                    required
                    autoComplete="tel"
                    placeholder="10-digit mobile (e.g. 9810011223)"
                    value={memberPhone}
                    onChange={(e) => setMemberPhone(e.target.value)}
                  />
                </div>

                <button type="submit" className="btn btn-primary auth-submit-btn" disabled={busy}>
                  <span>{busy ? 'Checking...' : 'Open My Member Pass'}</span>
                  <ArrowRight size={16} aria-hidden="true" />
                </button>
              </form>
            )}

            <div id="member-recaptcha-container" />

            <p className="field-hint" style={{ margin: 0, textAlign: 'center' }}>
              Member login mein sirf aapka apna pass dikhta hai — Admin/Owner data bilkul alag &amp; locked hai.
            </p>
          </div>
        )}
      </main>

      <footer className="field-hint" style={{ textAlign: 'center' }}>
        IronPulse OS • Owner URL: <code>/?mode=owner</code> • Member URL: <code>/?mode=member</code>
      </footer>
    </div>
  );
}
