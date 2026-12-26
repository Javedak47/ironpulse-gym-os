import { useState } from 'react';
import {
  ArrowRight,
  ExternalLink,
  Eye,
  IdCard,
  LogIn,
  Moon,
  ShieldCheck,
  Smartphone,
  Sun,
  User
} from 'lucide-react';

export default function AuthGateView({
  initialMode = 'owner',
  colorScheme = 'light dark',
  onToggleTheme,
  onOwnerSignIn,
  onEnterOwnerPreview,
  onMemberLogin,
  onMemberDemoLogin,
  authHint = '',
  authFallbackUrl = ''
}) {
  const [mode, setMode] = useState(initialMode === 'member' ? 'member' : 'owner');
  const [memberCode, setMemberCode] = useState('');
  const [memberPhone, setMemberPhone] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const handleMemberSubmit = async (e) => {
    e.preventDefault();
    setError('');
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

  return (
    <div className="auth-gate">
      <div className="auth-gate-top">
        <div className="auth-gate-brand">
          <img src="/images/ironpulse-logo.jpg" alt="IronPulse OS logo" />
          <div>
            <strong>IRONPULSE OS</strong>
            <span>Smart Gym &amp; Member Portal</span>
          </div>
        </div>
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

      <main className="auth-gate-card">
        <div style={{ textAlign: 'center', marginBlockEnd: 18 }}>
          <h1 className="auth-gate-title">Apna Login Portal Chunein</h1>
          <p className="field-hint" style={{ margin: '4px 0 0' }}>
            Gym Owner / Staff aur Gym Members ke liye alag-alag secure login
          </p>
        </div>

        <div className="auth-role-tabs" role="tablist" aria-label="Login type">
          <button
            type="button"
            role="tab"
            className={`auth-role-tab ${mode === 'owner' ? 'active' : ''}`}
            aria-selected={mode === 'owner'}
            onClick={() => {
              setMode('owner');
              setError('');
            }}
          >
            <ShieldCheck size={17} aria-hidden="true" />
            <span>Owner / Staff Login</span>
          </button>
          <button
            type="button"
            role="tab"
            className={`auth-role-tab ${mode === 'member' ? 'active' : ''}`}
            aria-selected={mode === 'member'}
            onClick={() => {
              setMode('member');
              setError('');
            }}
          >
            <User size={17} aria-hidden="true" />
            <span>Member Login</span>
          </button>
        </div>

        {mode === 'owner' ? (
          <div className="auth-gate-panel" role="tabpanel" aria-label="Owner Login">
            <div className="auth-portal-info">
              <strong>Admin Command Center</strong>
              <p>Members, QR/NFC Attendance, GST Billing, All-UPI Invoices, WhatsApp AI Agent, Reports &amp; Staff PIN Lock manage karein.</p>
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

            <button type="button" className="btn btn-primary auth-submit-btn" onClick={onOwnerSignIn}>
              <LogIn size={17} aria-hidden="true" /> Sign in with Google (Owner)
            </button>

            <button type="button" className="btn auth-submit-btn" onClick={onEnterOwnerPreview}>
              <Eye size={16} aria-hidden="true" /> Owner Demo Preview Dekhein
            </button>

            <p className="field-hint" style={{ margin: 0, textAlign: 'center' }}>
              Receptionist / Trainer desk lock sign-in ke baad <strong>Settings → Staff Role Lock</strong> mein set karein.
            </p>
          </div>
        ) : (
          <form className="auth-gate-panel" role="tabpanel" aria-label="Member Login" onSubmit={handleMemberSubmit}>
            <div className="auth-portal-info">
              <strong>Digital Member Pass Portal</strong>
              <p>Apna QR Entry Pass, Expiry Date, Workout Split, Indian Diet Plan, Attendance Streak aur UPI Fee QR dekhein.</p>
            </div>

            {error ? (
              <div className="auth-banner" role="alert">
                <span>{error}</span>
              </div>
            ) : null}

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

            <button type="button" className="btn auth-submit-btn" onClick={onMemberDemoLogin}>
              <Eye size={16} aria-hidden="true" /> Demo Member Pass Try Karein (IP-1001)
            </button>

            <p className="field-hint" style={{ margin: 0, textAlign: 'center' }}>
              Member login mein sirf aapka apna pass dikhta hai — Admin/Owner data bilkul alag &amp; locked hai.
            </p>
          </form>
        )}
      </main>

      <footer className="field-hint" style={{ textAlign: 'center' }}>
        IronPulse OS • Owner URL: <code>/?mode=owner</code> • Member URL: <code>/?mode=member</code>
      </footer>
    </div>
  );
}
