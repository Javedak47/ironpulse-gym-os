import { getApps, initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  inMemoryPersistence,
  linkWithPhoneNumber,
  RecaptchaVerifier,
  setPersistence,
  signInWithPhoneNumber,
  signInWithPopup,
  signOut
} from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

// Isolated in-memory Auth instance for Member SMS OTP so verifying a member phone
// never overwrites or signs out an active Owner session in the same browser.
const memberOtpApp =
  getApps().find((a) => a.name === 'member-otp-auth') ||
  initializeApp(firebaseConfig, 'member-otp-auth');
const memberOtpAuth = getAuth(memberOtpApp);
const memberOtpPersistenceReady = setPersistence(memberOtpAuth, inMemoryPersistence).catch(() => {});

export const OperationType = {
  CREATE: 'create',
  UPDATE: 'update',
  DELETE: 'delete',
  LIST: 'list',
  GET: 'get',
  WRITE: 'write'
};

export function handleFirestoreError(error, operationType, path) {
  const u = auth.currentUser;
  const errInfo = {
    error: error instanceof Error ? error.message : String(error),
    operationType,
    path: path || null,
    authInfo: {
      userId: u?.uid || null,
      email: u?.email || null,
      emailVerified: u?.emailVerified ?? null,
      isAnonymous: u?.isAnonymous ?? null,
      tenantId: u?.tenantId || null,
      providerInfo:
        u?.providerData?.map((p) => ({
          providerId: p.providerId,
          email: p.email
        })) || []
    }
  };
  console.error('Firestore Error:', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export function getStandaloneUrl() {
  const url = new URL(window.location.href);
  if (url.hostname === '127.0.0.1') {
    url.hostname = 'localhost';
  }
  return url.toString();
}

export function isEmbeddedPreview() {
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}

export async function signInWithGoogle() {
  // Normalize 127.0.0.1 -> localhost so Firebase Auth authorized domains match
  if (window.location.hostname === '127.0.0.1') {
    const nextUrl = new URL(window.location.href);
    nextUrl.hostname = 'localhost';
    window.location.replace(nextUrl.toString());
    return null;
  }

  const result = await signInWithPopup(auth, googleProvider);
  return result.user;
}

export function normalizeClientE164India(rawPhone) {
  const digits = String(rawPhone || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.length === 10) return `+91${digits}`;
  if (digits.length === 11 && digits.startsWith('0')) return `+91${digits.slice(1)}`;
  if (digits.length === 12 && digits.startsWith('91')) return `+${digits}`;
  if (digits.length >= 11 && digits.length <= 15 && String(rawPhone || '').trim().startsWith('+')) {
    return `+${digits}`;
  }
  return '';
}

function mapPhoneAuthError(err) {
  const code = String(err?.code || '');
  if (code === 'auth/billing-not-enabled') {
    return 'SMS OTP abhi activate nahi hai: Firebase project par Blaze (pay-as-you-go) billing enable karna zaroori hai. Tab tak Google Sign-In ya WhatsApp OTP / Member ID use karein.';
  }
  if (code === 'auth/operation-not-allowed') {
    return 'Firebase Phone Sign-In abhi enabled nahi hai: Firebase Console → Authentication → Sign-in method → Phone ON karein (India +91 allow karke).';
  }
  if (code === 'auth/invalid-phone-number') {
    return 'Valid 10-digit Indian mobile number daalein (jaise 9810011223).';
  }
  if (code === 'auth/too-many-requests' || code === 'auth/quota-exceeded') {
    return 'Bahut zyada OTP requests ya daily SMS quota reach ho gaya. Thodi der baad try karein.';
  }
  if (code === 'auth/captcha-check-failed') {
    return 'reCAPTCHA verification fail ho gaya. Page refresh karke dobara try karein.';
  }
  if (code === 'auth/unauthorized-domain') {
    return 'Yeh domain Firebase Authorized Domains mein listed nahi hai.';
  }
  if (code === 'auth/invalid-verification-code') {
    return 'Galat OTP daala gaya hai. 6-digit SMS code dobara check karein.';
  }
  if (code === 'auth/code-expired' || code === 'auth/session-expired') {
    return 'OTP expire ho gaya hai. "Resend OTP" par click karein.';
  }
  if (code === 'auth/provider-already-linked') {
    return 'Is Owner account se pehle hi ek mobile number link hai.';
  }
  if (code === 'auth/credential-already-in-use' || code === 'auth/account-exists-with-different-credential') {
    return 'Yeh mobile number pehle se kisi doosre Firebase account se juda hai.';
  }
  return err?.message || 'Phone OTP verification fail ho gaya.';
}

let activeRecaptcha = null;
let activeRecaptchaContainer = '';

export function clearRecaptchaVerifier() {
  if (activeRecaptcha) {
    try {
      activeRecaptcha.clear();
    } catch {
      // Ignore cleanup errors
    }
    activeRecaptcha = null;
    activeRecaptchaContainer = '';
  }
}

export async function sendPhoneOtp(rawPhone, containerId, { scope = 'owner' } = {}) {
  const e164 = normalizeClientE164India(rawPhone);
  if (!e164) {
    return { ok: false, error: 'Valid 10-digit Indian mobile number daalein (jaise 9810011223).' };
  }
  if (window.location.hostname === '127.0.0.1') {
    return { ok: false, error: 'OTP login ke liye localhost ya live IronPulse URL open karein.' };
  }
  const targetAuth = scope === 'member' ? memberOtpAuth : auth;
  try {
    if (scope === 'member') {
      await memberOtpPersistenceReady;
    }
    if (!activeRecaptcha || activeRecaptchaContainer !== containerId) {
      clearRecaptchaVerifier();
      const el = document.getElementById(containerId);
      if (!el) {
        return { ok: false, error: 'reCAPTCHA container ready nahi tha. Dobara try karein.' };
      }
      el.innerHTML = '';
      activeRecaptcha = new RecaptchaVerifier(targetAuth, el, { size: 'invisible' });
      activeRecaptchaContainer = containerId;
    }
    const confirmationResult = await signInWithPhoneNumber(targetAuth, e164, activeRecaptcha);
    return { ok: true, e164, confirmationResult };
  } catch (err) {
    clearRecaptchaVerifier();
    return { ok: false, code: err?.code || '', error: mapPhoneAuthError(err) };
  }
}

export async function signOutMemberOtpAuth() {
  try {
    await signOut(memberOtpAuth);
  } catch {
    // Ignore cleanup errors
  }
}

export async function sendLinkPhoneOtp(rawPhone, containerId) {
  const user = auth.currentUser;
  if (!user) {
    return { ok: false, error: 'Pehle Google se Sign In karein.' };
  }
  const e164 = normalizeClientE164India(rawPhone);
  if (!e164) {
    return { ok: false, error: 'Valid 10-digit Indian mobile number daalein (jaise 9810011223).' };
  }
  try {
    if (!activeRecaptcha || activeRecaptchaContainer !== containerId) {
      clearRecaptchaVerifier();
      const el = document.getElementById(containerId);
      if (!el) {
        return { ok: false, error: 'reCAPTCHA container ready nahi tha. Dobara try karein.' };
      }
      el.innerHTML = '';
      activeRecaptcha = new RecaptchaVerifier(auth, el, { size: 'invisible' });
      activeRecaptchaContainer = containerId;
    }
    const confirmationResult = await linkWithPhoneNumber(user, e164, activeRecaptcha);
    return { ok: true, e164, confirmationResult };
  } catch (err) {
    clearRecaptchaVerifier();
    return { ok: false, code: err?.code || '', error: mapPhoneAuthError(err) };
  }
}

export async function confirmPhoneOtp(confirmationResult, otpCode) {
  const cleanCode = String(otpCode || '').replace(/\D/g, '');
  if (cleanCode.length !== 6) {
    return { ok: false, error: '6-digit numeric OTP daalein.' };
  }
  if (!confirmationResult) {
    return { ok: false, error: 'Pehle OTP bhejein.' };
  }
  try {
    const cred = await confirmationResult.confirm(cleanCode);
    const idToken = await cred.user.getIdToken(true);
    clearRecaptchaVerifier();
    return { ok: true, user: cred.user, idToken };
  } catch (err) {
    return { ok: false, code: err?.code || '', error: mapPhoneAuthError(err) };
  }
}

export async function signOutUser() {
  await signOut(auth);
}

export async function getAuthHeaderToken() {
  if (!auth.currentUser) return null;
  return auth.currentUser.getIdToken();
}
