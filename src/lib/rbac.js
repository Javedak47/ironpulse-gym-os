// IronPulse OS — Role-Based Access Control (Desk Mode RBAC)
// Provides Owner / Receptionist / Trainer permissions with salted SHA-256 PIN lock
// so the gym owner can safely hand a phone/tablet to staff without exposing billing or delete controls.

export const ROLES = {
  OWNER: 'owner',
  RECEPTION: 'reception',
  TRAINER: 'trainer'
};

export const ROLE_META = {
  owner: {
    id: 'owner',
    label: 'Owner (Admin)',
    shortLabel: 'Owner',
    desc: 'Full access — revenue, delete, billing, settings & staff lock.',
    pages: [
      'dashboard',
      'members',
      'attendance',
      'ai_agent',
      'automations',
      'billing',
      'reports',
      'fitness',
      'operations',
      'settings'
    ],
    canDelete: true,
    canManageBilling: true,
    canViewFinance: true,
    canManageSettings: true,
    canManageBroadcast: true
  },
  reception: {
    id: 'reception',
    label: 'Receptionist',
    shortLabel: 'Reception',
    desc: 'Members, leads, QR scan, AI chat, outbox & fee collection (no delete/reports/settings).',
    pages: ['dashboard', 'members', 'attendance', 'ai_agent', 'automations', 'billing'],
    canDelete: false,
    canManageBilling: true,
    canViewFinance: false,
    canManageSettings: false,
    canManageBroadcast: true
  },
  trainer: {
    id: 'trainer',
    label: 'Trainer / Coach',
    shortLabel: 'Trainer',
    desc: 'Attendance, workouts, Indian diet, body progress & group classes only.',
    pages: ['dashboard', 'attendance', 'fitness', 'operations'],
    canDelete: false,
    canManageBilling: false,
    canViewFinance: false,
    canManageSettings: false,
    canManageBroadcast: false
  }
};

export function normalizeRole(role) {
  return ROLE_META[role] ? role : ROLES.OWNER;
}

export function getRoleMeta(role) {
  return ROLE_META[normalizeRole(role)];
}

export function canAccessPage(role, pageId) {
  return getRoleMeta(role).pages.includes(pageId);
}

export function canDelete(role) {
  return getRoleMeta(role).canDelete;
}

export function canManageBilling(role) {
  return getRoleMeta(role).canManageBilling;
}

export function canViewFinance(role) {
  return getRoleMeta(role).canViewFinance;
}

export function canManageSettings(role) {
  return getRoleMeta(role).canManageSettings;
}

export function canManageBroadcast(role) {
  return getRoleMeta(role).canManageBroadcast;
}

export function generateSalt() {
  const bytes = new Uint8Array(12);
  globalThis.crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export async function hashPin(pin, salt) {
  const cleanPin = String(pin || '').trim();
  const cleanSalt = String(salt || '').trim();
  if (!cleanPin || !cleanSalt) return '';
  const data = new TextEncoder().encode(`ironpulse:${cleanSalt}:${cleanPin}`);
  const digest = await globalThis.crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

export async function verifyPin(pin, salt, expectedHash) {
  if (!expectedHash) return false;
  const computed = await hashPin(pin, salt);
  if (computed.length !== expectedHash.length) return false;
  let diff = 0;
  for (let i = 0; i < computed.length; i += 1) {
    diff |= computed.charCodeAt(i) ^ expectedHash.charCodeAt(i);
  }
  return diff === 0;
}

const RBAC_STORAGE_KEY = 'ironpulse_rbac_v1';

export function loadRbacState() {
  try {
    const raw = localStorage.getItem(RBAC_STORAGE_KEY);
    if (!raw) return { role: ROLES.OWNER, pinSalt: '', pinHash: '', staffName: '' };
    const parsed = JSON.parse(raw);
    return {
      role: normalizeRole(parsed?.role),
      pinSalt: typeof parsed?.pinSalt === 'string' ? parsed.pinSalt : '',
      pinHash: typeof parsed?.pinHash === 'string' ? parsed.pinHash : '',
      staffName: typeof parsed?.staffName === 'string' ? parsed.staffName.slice(0, 80) : ''
    };
  } catch {
    return { role: ROLES.OWNER, pinSalt: '', pinHash: '', staffName: '' };
  }
}

export function saveRbacState(state) {
  try {
    localStorage.setItem(
      RBAC_STORAGE_KEY,
      JSON.stringify({
        role: normalizeRole(state?.role),
        pinSalt: typeof state?.pinSalt === 'string' ? state.pinSalt : '',
        pinHash: typeof state?.pinHash === 'string' ? state.pinHash : '',
        staffName: typeof state?.staffName === 'string' ? state.staffName.slice(0, 80) : ''
      })
    );
  } catch {
    // Ignore storage quota errors
  }
}
