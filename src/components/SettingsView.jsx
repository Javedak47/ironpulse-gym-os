import { useEffect, useRef, useState } from 'react';
import { Database, Download, Link2, Lock, LogIn, LogOut, Monitor, Moon, Plug, Save, ShieldCheck, Smartphone, Sun, Unlock } from 'lucide-react';
import { ROLE_META } from '../lib/rbac.js';
import { clearRecaptchaVerifier, confirmPhoneOtp, sendLinkPhoneOtp } from '../firebase.js';

export default function SettingsView({
  gym,
  user,
  colorScheme,
  onChangeColorScheme,
  canInstallApp = false,
  isAppInstalled = false,
  onInstallApp,
  rbacState = { role: 'owner', pinHash: '', staffName: '' },
  serverCapabilities = {},
  onSetOwnerPin,
  onSwitchRole,
  onExportBackup,
  onVerifyBackupFile,
  onRestoreBackupFile,
  onSaveGym,
  onSignIn,
  onSignOut,
  onToast
}) {
  const [form, setForm] = useState(gym || {});
  const [pinInput, setPinInput] = useState('');
  const [unlockPin, setUnlockPin] = useState('');
  const [staffNameInput, setStaffNameInput] = useState(rbacState?.staffName || '');
  const [linkPhone, setLinkPhone] = useState('');
  const [linkOtp, setLinkOtp] = useState('');
  const [linkSent, setLinkSent] = useState(false);
  const [linkBusy, setLinkBusy] = useState(false);
  const [linkError, setLinkError] = useState('');
  const linkConfirmRef = useRef(null);

  useEffect(() => () => clearRecaptchaVerifier(), []);

  useEffect(() => {
    setForm(gym || {});
  }, [gym]);

  const submit = async (e) => {
    e.preventDefault();
    await onSaveGym({
      ...form,
      phone: String(form.phone || '').trim(),
      upiId: String(form.upiId || '').trim(),
      gstin: String(form.gstin || '').trim().toUpperCase(),
      currency: String(form.currency || 'INR').trim().toUpperCase() || 'INR',
      gstRate: Number(form.gstRate ?? 18),
      graceDays: Number(form.graceDays ?? 3),
      autoFreezeDays: Math.max(1, Number(form.autoFreezeDays || 7)),
      updatedAt: new Date().toISOString()
    });
  };

  return (
    <div className="grid-aside">
      <form className="panel" onSubmit={submit}>
        <div className="panel-header">
          <div>
            <h2 className="panel-title">Gym Profile &amp; Automation Settings</h2>
            <p className="panel-sub">Invoices, WhatsApp templates aur auto-freeze thresholds ke liye defaults</p>
          </div>
        </div>
        <div className="form-grid">
          <div className="field span-2">
            <label htmlFor="st-name">Gym ka Naam *</label>
            <input id="st-name" type="text" required maxLength={120} value={form.name || ''} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </div>
          <div className="field span-2">
            <label htmlFor="st-tag">Tagline</label>
            <input id="st-tag" type="text" maxLength={160} value={form.tagline || ''} onChange={(e) => setForm({ ...form, tagline: e.target.value })} />
          </div>
          <div className="field">
            <label htmlFor="st-phone">Reception Phone</label>
            <input id="st-phone" type="tel" maxLength={30} pattern="[0-9+() -]*[0-9][0-9+() -]*" title="Valid phone number (digits, +, -, spaces)" value={form.phone || ''} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
          </div>
          <div className="field">
            <label htmlFor="st-gstin">GSTIN Number</label>
            <input id="st-gstin" type="text" maxLength={15} pattern="[0-9]{2}[A-Za-z]{5}[0-9]{4}[A-Za-z][1-9A-Za-z]Z[0-9A-Za-z]" title="15-character Indian GSTIN (e.g. 07AABCI1234F1Z5)" placeholder="07AABCI1234F1Z5" value={form.gstin || ''} onChange={(e) => setForm({ ...form, gstin: e.target.value.toUpperCase() })} />
          </div>
          <div className="field">
            <label htmlFor="st-upi">UPI ID (Invoice Scan-to-Pay QR)</label>
            <input id="st-upi" type="text" maxLength={100} pattern="[a-zA-Z0-9._-]+@[a-zA-Z0-9]+" title="Valid UPI ID (e.g. gymname@upi)" placeholder="gymname@upi" value={form.upiId || ''} onChange={(e) => setForm({ ...form, upiId: e.target.value })} />
          </div>
          <div className="field">
            <label htmlFor="st-upiname">UPI Payee Name</label>
            <input id="st-upiname" type="text" maxLength={120} placeholder="IronPulse Fitness Studio" value={form.upiPayeeName || ''} onChange={(e) => setForm({ ...form, upiPayeeName: e.target.value })} />
          </div>
          <div className="field span-2">
            <label htmlFor="st-addr">Branch Address</label>
            <input id="st-addr" type="text" maxLength={300} value={form.address || ''} onChange={(e) => setForm({ ...form, address: e.target.value })} />
          </div>
          <div className="field">
            <label htmlFor="st-city">City</label>
            <input id="st-city" type="text" maxLength={80} value={form.city || ''} onChange={(e) => setForm({ ...form, city: e.target.value })} />
          </div>
          <div className="field">
            <label htmlFor="st-gstrate">Default GST %</label>
            <input id="st-gstrate" type="number" min="0" max="28" step="1" value={form.gstRate ?? 18} onChange={(e) => setForm({ ...form, gstRate: e.target.value })} />
          </div>
          <div className="field">
            <label htmlFor="st-open">Opening Time</label>
            <input id="st-open" type="time" value={form.openTime || '05:30'} onChange={(e) => setForm({ ...form, openTime: e.target.value })} />
          </div>
          <div className="field">
            <label htmlFor="st-close">Closing Time</label>
            <input id="st-close" type="time" value={form.closeTime || '22:30'} onChange={(e) => setForm({ ...form, closeTime: e.target.value })} />
          </div>
          <div className="field">
            <label htmlFor="st-grace">Grace Period (Days)</label>
            <input id="st-grace" type="number" min="0" max="30" step="1" value={form.graceDays ?? 3} onChange={(e) => setForm({ ...form, graceDays: e.target.value })} />
          </div>
          <div className="field">
            <label htmlFor="st-freeze">Auto-Freeze After (Days Overdue) *</label>
            <input id="st-freeze" type="number" min="1" max="60" step="1" required value={form.autoFreezeDays ?? 7} onChange={(e) => setForm({ ...form, autoFreezeDays: e.target.value })} />
          </div>
          <div className="field span-2">
            <label className="checkbox-row">
              <input type="checkbox" checked={Boolean(form.gstEnabled)} onChange={(e) => setForm({ ...form, gstEnabled: e.target.checked })} />
              <span>GST Tax Invoice default ON rakhein</span>
            </label>
          </div>
        </div>
        <div style={{ marginBlockStart: 18, display: 'flex', justifyContent: 'flex-end' }}>
          <button type="submit" className="btn btn-primary">
            <Save size={15} aria-hidden="true" /> Settings Save Karein
          </button>
        </div>
      </form>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div className="panel">
          <h2 className="panel-title" style={{ marginBlockEnd: 6 }}>Theme / Appearance</h2>
          <p className="field-hint" style={{ marginBlockEnd: 12 }}>System preference follow karein ya manual mode chunein.</p>
          <div className="chip-row" role="group" aria-label="Color scheme">
            <button type="button" className="chip" aria-pressed={colorScheme === 'light dark'} onClick={() => onChangeColorScheme('light dark')}>
              <Monitor size={14} style={{ display: 'inline', verticalAlign: 'middle', marginInlineEnd: 4 }} aria-hidden="true" /> System
            </button>
            <button type="button" className="chip" aria-pressed={colorScheme === 'light'} onClick={() => onChangeColorScheme('light')}>
              <Sun size={14} style={{ display: 'inline', verticalAlign: 'middle', marginInlineEnd: 4 }} aria-hidden="true" /> Light
            </button>
            <button type="button" className="chip" aria-pressed={colorScheme === 'dark'} onClick={() => onChangeColorScheme('dark')}>
              <Moon size={14} style={{ display: 'inline', verticalAlign: 'middle', marginInlineEnd: 4 }} aria-hidden="true" /> Dark
            </button>
          </div>
        </div>

        <div className="panel">
          <h2 className="panel-title" style={{ marginBlockEnd: 6, display: 'flex', alignItems: 'center', gap: 7 }}>
            <Smartphone size={17} color="var(--brand)" aria-hidden="true" />
            Android / Desktop App (PWA)
          </h2>
          {isAppInstalled ? (
            <p className="field-hint" style={{ margin: 0 }}>
              <span className="badge badge-ok" style={{ marginInlineEnd: 6 }}>Installed</span>
              IronPulse OS app mode mein chal raha hai (offline shell active).
            </p>
          ) : canInstallApp ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <p className="field-hint" style={{ margin: 0 }}>
                Ek tap mein apne phone ya laptop par app icon ke saath install karein — full screen, fast load aur offline shell!
              </p>
              <button type="button" className="btn btn-primary" onClick={onInstallApp}>
                <Download size={15} aria-hidden="true" /> App Install Karein
              </button>
            </div>
          ) : (
            <p className="field-hint" style={{ margin: 0 }}>
              Android Chrome: <strong>⋮ Menu → Add to Home screen / Install app</strong> dabakar APK-jaisa standalone app install karein.
            </p>
          )}
        </div>

        <div className="panel">
          <h2 className="panel-title" style={{ marginBlockEnd: 6, display: 'flex', alignItems: 'center', gap: 7 }}>
            <ShieldCheck size={17} color="var(--brand)" aria-hidden="true" />
            Staff Role Lock (Desk RBAC)
          </h2>
          <p className="field-hint" style={{ marginBlockEnd: 10 }}>
            Is phone/tablet ko Receptionist ya Trainer mode mein lock karein — PIN set karke Revenue, Settings aur Delete safe rakhein.
          </p>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div className="field">
              <label htmlFor="rbac-pin">{rbacState.pinHash ? 'Owner PIN Update (4–8 digits)' : 'Owner PIN Set Karein (4–8 digits)'}</label>
              <div style={{ display: 'flex', gap: 8 }}>
                <input
                  id="rbac-pin"
                  type="password"
                  inputMode="numeric"
                  minLength={4}
                  maxLength={8}
                  placeholder="e.g. 2580"
                  value={pinInput}
                  onChange={(e) => setPinInput(e.target.value.replace(/\D/g, '').slice(0, 8))}
                />
                <button
                  type="button"
                  className="btn btn-sm"
                  disabled={pinInput.length < 4}
                  onClick={async () => {
                    const ok = await onSetOwnerPin?.(pinInput);
                    if (ok) setPinInput('');
                  }}
                >
                  <Lock size={14} aria-hidden="true" /> Save PIN
                </button>
              </div>
            </div>
            <div className="field">
              <label htmlFor="rbac-staff">Staff Name (Optional)</label>
              <input
                id="rbac-staff"
                type="text"
                maxLength={60}
                placeholder="e.g. Neha (Front Desk)"
                value={staffNameInput}
                onChange={(e) => setStaffNameInput(e.target.value)}
              />
            </div>
            <div className="chip-row" role="group" aria-label="Switch desk role">
              {Object.values(ROLE_META).map((rm) => (
                <button
                  key={rm.id}
                  type="button"
                  className="chip"
                  aria-pressed={rbacState.role === rm.id}
                  onClick={() => onSwitchRole?.(rm.id, staffNameInput, unlockPin)}
                >
                  {rm.shortLabel}
                </button>
              ))}
            </div>
            {rbacState.role !== 'owner' && rbacState.pinHash ? (
              <div style={{ display: 'flex', gap: 8 }}>
                <input
                  type="password"
                  inputMode="numeric"
                  placeholder="Owner PIN to unlock"
                  value={unlockPin}
                  onChange={(e) => setUnlockPin(e.target.value.replace(/\D/g, '').slice(0, 8))}
                />
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={async () => {
                    const ok = await onSwitchRole?.('owner', staffNameInput, unlockPin);
                    if (ok) setUnlockPin('');
                  }}
                >
                  <Unlock size={14} aria-hidden="true" /> Unlock
                </button>
              </div>
            ) : null}
            <p className="field-hint" style={{ margin: 0 }}>
              Active: <strong>{ROLE_META[rbacState.role]?.label || 'Owner'}</strong> — {ROLE_META[rbacState.role]?.desc}
            </p>
            <p className="field-hint" style={{ margin: 0 }}>
              Note: Multi-device alag Google accounts ke liye Firestore <code>staffMembers</code> rules baad mein jode jayenge (ye device-level lock hai).
            </p>
          </div>
        </div>

        <div className="panel">
          <h2 className="panel-title" style={{ marginBlockEnd: 8, display: 'flex', alignItems: 'center', gap: 7 }}>
            <Plug size={17} color="var(--brand)" aria-hidden="true" />
            Live Integrations Status
          </h2>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, fontSize: '0.84rem' }}>
            {[
              { label: 'Gemini AI Agent', on: Boolean(serverCapabilities.aiConfigured), fallback: 'Built-in Hinglish AI active' },
              { label: 'WhatsApp Cloud Auto-Send', on: Boolean(serverCapabilities.whatsappAutoSend), fallback: '1-click wa.me active' },
              { label: 'WhatsApp Member OTP Login', on: Boolean(serverCapabilities.whatsappOtpConfigured || serverCapabilities.whatsappAutoSend), fallback: 'Needs WHATSAPP_TOKEN / PHONE_ID' },
              { label: 'WhatsApp Approved Templates', on: Boolean(serverCapabilities.whatsappTemplateConfigured), fallback: 'Optional (24h window)' },
              { label: 'WhatsApp Inbound Webhook', on: Boolean(serverCapabilities.whatsappWebhookConfigured), fallback: 'Needs WHATSAPP_VERIFY_TOKEN' },
              { label: 'Razorpay Payment Links', on: Boolean(serverCapabilities.razorpayConfigured), fallback: 'All-UPI QR active' },
              { label: 'Daily Auto-Cron Scheduler', on: Boolean(serverCapabilities.cronConfigured), fallback: 'Needs CRON_SECRET' },
              { label: 'Android APK Asset Links', on: Boolean(serverCapabilities.assetLinksConfigured), fallback: 'PWA ready; add SHA-256 for TWA' }
            ].map((item) => (
              <div key={item.label} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                <span>{item.label}</span>
                <span className={`badge ${item.on ? 'badge-ok' : 'badge-neutral'}`} title={item.on ? 'Live API key configured' : item.fallback}>
                  {item.on ? 'Connected' : item.fallback}
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="panel">
          <h2 className="panel-title" style={{ marginBlockEnd: 6, display: 'flex', alignItems: 'center', gap: 7 }}>
            <Database size={17} color="var(--brand)" aria-hidden="true" />
            Full Gym Backup (JSON)
          </h2>
          <p className="field-hint" style={{ marginBlockEnd: 10 }}>
            Members, plans, payments, leads, workouts, diets aur rules ka complete encrypted-ready JSON backup download karein ya verify karein.
          </p>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {onExportBackup ? (
              <button type="button" className="btn btn-primary btn-sm" onClick={onExportBackup}>
                <Download size={14} aria-hidden="true" /> Download Full Backup
              </button>
            ) : null}
            <label className="btn btn-sm" style={{ cursor: 'pointer' }}>
              Verify Backup File
              <input
                type="file"
                accept=".json,application/json"
                style={{ display: 'none' }}
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  e.target.value = '';
                  if (file && onVerifyBackupFile) {
                    const text = await file.text();
                    onVerifyBackupFile(text);
                  }
                }}
              />
            </label>
            {onRestoreBackupFile ? (
              <label className="btn btn-sm" style={{ cursor: 'pointer', borderColor: 'var(--brand)', color: 'var(--brand)' }}>
                Restore Backup
                <input
                  type="file"
                  accept=".json,application/json"
                  style={{ display: 'none' }}
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    e.target.value = '';
                    if (file) {
                      const text = await file.text();
                      onRestoreBackupFile(text);
                    }
                  }}
                />
              </label>
            ) : null}
          </div>
        </div>

        <div className="panel">
          <h2 className="panel-title" style={{ marginBlockEnd: 6 }}>Owner Account &amp; Data</h2>
          {user ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <div className="avatar-circle">
                  {user.photoURL ? <img src={user.photoURL} alt={user.displayName || 'Owner'} /> : (user.displayName || 'O')[0]}
                </div>
                <div>
                  <strong style={{ display: 'block', fontSize: '0.92rem' }}>{user.displayName || 'Gym Owner'}</strong>
                  <span className="field-hint">{user.email || user.phoneNumber || 'Verified Owner'}</span>
                  {user.phoneNumber ? (
                    <div style={{ marginBlockStart: 3 }}>
                      <span className="badge badge-ok">Phone Linked: {user.phoneNumber}</span>
                    </div>
                  ) : null}
                </div>
              </div>

              {!user.phoneNumber ? (
                <div className="panel" style={{ padding: 12, background: 'var(--surface-2)', display: 'flex', flexDirection: 'column', gap: 8 }}>
                  <strong style={{ fontSize: '0.86rem', display: 'flex', alignItems: 'center', gap: 6 }}>
                    <Link2 size={15} color="var(--brand)" aria-hidden="true" />
                    Mobile OTP Login Link Karein
                  </strong>
                  <span className="field-hint" style={{ margin: 0 }}>
                    Apna mobile number is Google account se link karein — phir Google ya Mobile OTP dono se exact same gym data khulega!
                  </span>
                  {linkError ? (
                    <div className="field-hint" role="alert" style={{ color: 'var(--danger)', margin: 0 }}>{linkError}</div>
                  ) : null}
                  {!linkSent ? (
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                      <input
                        type="tel"
                        inputMode="numeric"
                        placeholder="10-digit mobile (+91)"
                        aria-label="Mobile number to link"
                        value={linkPhone}
                        onChange={(e) => setLinkPhone(e.target.value)}
                        style={{ flex: 1, minInlineSize: 150 }}
                      />
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        disabled={linkBusy || !linkPhone.trim()}
                        onClick={async () => {
                          setLinkError('');
                          setLinkBusy(true);
                          try {
                            const res = await sendLinkPhoneOtp(linkPhone.trim(), 'settings-link-recaptcha');
                            if (res.ok) {
                              linkConfirmRef.current = res.confirmationResult;
                              setLinkSent(true);
                              setLinkOtp('');
                              onToast?.(`OTP ${res.e164} par bheja gaya!`, 'ok');
                            } else {
                              setLinkError(res.error || 'OTP send nahi ho saka.');
                            }
                          } finally {
                            setLinkBusy(false);
                          }
                        }}
                      >
                        {linkBusy ? 'Sending...' : 'Send OTP'}
                      </button>
                    </div>
                  ) : (
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                      <input
                        type="text"
                        inputMode="numeric"
                        maxLength={6}
                        placeholder="6-digit OTP"
                        aria-label="OTP to confirm phone link"
                        value={linkOtp}
                        onChange={(e) => setLinkOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                        style={{ flex: 1, minInlineSize: 120 }}
                      />
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        disabled={linkBusy || linkOtp.length !== 6}
                        onClick={async () => {
                          setLinkError('');
                          setLinkBusy(true);
                          try {
                            const res = await confirmPhoneOtp(linkConfirmRef.current, linkOtp);
                            if (res.ok) {
                              linkConfirmRef.current = null;
                              setLinkSent(false);
                              setLinkOtp('');
                              setLinkPhone('');
                              onToast?.('Mobile number Google account se link ho gaya!', 'ok');
                            } else {
                              setLinkError(res.error || 'OTP verify nahi ho saka.');
                            }
                          } finally {
                            setLinkBusy(false);
                          }
                        }}
                      >
                        {linkBusy ? 'Linking...' : 'Verify & Link'}
                      </button>
                      <button type="button" className="btn btn-sm" onClick={() => { setLinkSent(false); setLinkOtp(''); setLinkError(''); }}>
                        Cancel
                      </button>
                    </div>
                  )}
                  <div id="settings-link-recaptcha" />
                </div>
              ) : null}

              <button type="button" className="btn btn-danger" onClick={onSignOut}>
                <LogOut size={15} aria-hidden="true" /> Sign Out
              </button>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <p className="field-hint" style={{ margin: 0 }}>
                Live records save aur sync karne ke liye Google se Sign In karein.
              </p>
              <button type="button" className="btn btn-primary" onClick={onSignIn}>
                <LogIn size={15} aria-hidden="true" /> Sign in with Google
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
