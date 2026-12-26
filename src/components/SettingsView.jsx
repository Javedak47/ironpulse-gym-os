import { useEffect, useState } from 'react';
import { Database, Download, LogIn, LogOut, Moon, Save, Smartphone, Sun, Monitor } from 'lucide-react';

export default function SettingsView({
  gym,
  user,
  hasCloudData = false,
  colorScheme,
  onChangeColorScheme,
  canInstallApp = false,
  isAppInstalled = false,
  onInstallApp,
  onSaveGym,
  onLoadDemoData,
  onSignIn,
  onSignOut
}) {
  const [form, setForm] = useState(gym || {});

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
          <h2 className="panel-title" style={{ marginBlockEnd: 6 }}>Owner Account &amp; Data</h2>
          {user ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <div className="avatar-circle">
                  {user.photoURL ? <img src={user.photoURL} alt={user.displayName || 'Owner'} /> : (user.displayName || 'O')[0]}
                </div>
                <div>
                  <strong style={{ display: 'block', fontSize: '0.92rem' }}>{user.displayName || 'Gym Owner'}</strong>
                  <span className="field-hint">{user.email}</span>
                </div>
              </div>
              <button type="button" className="btn" onClick={onLoadDemoData} disabled={hasCloudData}>
                <Database size={15} aria-hidden="true" /> {hasCloudData ? 'Demo Data Already Loaded' : 'Demo Gym Data Load Karein'}
              </button>
              <button type="button" className="btn btn-danger" onClick={onSignOut}>
                <LogOut size={15} aria-hidden="true" /> Sign Out
              </button>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <p className="field-hint" style={{ margin: 0 }}>
                Abhi aap Preview Mode dekh rahe hain. Live records save karne aur sync karne ke liye Google se Sign In karein.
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
