# IronPulse OS — Gym Automation App

Complete full-stack **Gym Automation & Management App** built with a **Hinglish UI**, `₹` INR pricing, QR attendance automation, dynamic UPI payment QR invoices, executive analytics, shareable member self-service portal, and bulk WhatsApp campaign broadcasting.

**Live App:** https://ironpulse-fitness.cloud.run  
*(Default Cloud Run URL: https://ironpulse-gym-os-1075285244693.asia-east1.run.app)*

## Features

- **Command Center Dashboard** — Active/expiring/overdue members, today's check-ins, revenue (`₹`), net profit, pending dues, smart action queue, revenue vs expense chart, peak hour bars, and authenticated `/api/automation/digest` summary endpoint.
- **Members & Trial Leads CRM** — Full CRUD, search & status filters (`Active`, `Expiring ≤7d`, `Overdue`, `Frozen`), Freeze/Resume, printable Digital QR ID Pass, direct WhatsApp links, CSV export, and 1-click `Lead → Member` conversion.
- **Live Camera QR & ID Attendance Kiosk** — Cross-browser camera QR scanning (`BarcodeDetector` native + `jsQR` fallback for Safari/Firefox/Desktop), auto-blocking of expired/frozen plans with audio alert, check-out tracking, consistency streaks leaderboard, and CSV register.
- **Automation Engine & Bulk WhatsApp Broadcast** — Configurable IFTTT rules (`expiry_before`, `overdue_after` auto-freeze, `inactive_days`, `birthday`, `welcome`, `lead_followup`, `low_stock`, `equipment_service`, `trainer_payout`), variable Hinglish template editor (`{{name}}`, `{{plan}}`, `{{expiry}}`, `{{amount}}`, `{{gym}}`, `{{code}}`, `{{days}}`, `{{item}}`), festive offer campaign builder, audience targeting, and 1-click WhatsApp (`wa.me`) outbox.
- **Plans, GST Billing & Dynamic UPI QR Invoices** — Membership plans CRUD, payment recorder (UPI/Cash/Card/Bank, discount, auto GST %, auto-extend expiry), printable `CGST/SGST` GST Tax Invoices with scannable NPCI `upi://pay?...` QR code (`GPay / PhonePe / Paytm`), expense tracker, and net profit summary.
- **Executive Reports & Analytics** — 6-month revenue vs expenses chart, retention & churn rate, payment mode share, lead source conversion %, plan popularity, trainer payout report, CSV export, and printable PDF layout.
- **Member Self-Service Portal** — Shareable mobile-first member pass (`?portal=...`) with entry QR, expiry, streak, pending fee UPI QR, assigned workout split, and Indian diet plan without exposing private database collections.
- **Workouts, Indian Diet & Fitness Tools** — Workout splits, Veg/Non-Veg/Egg/Vegan macro diet plans, body progress chart & logs, BMI/BMR/TDEE/Macro calculator, and HIIT rest countdown timer.
- **Trainers, Classes, Equipment & Supplement POS** — Staff salary + PT commissions, group class slot booking, equipment maintenance status tracker, and supplement inventory with quick sales & low-stock alerts.
- **Theme & Settings** — Gym profile, GSTIN, UPI ID/Payee Name, opening hours, grace/auto-freeze thresholds, and System/Light/Dark appearance mode.

## Tech Stack

- **Frontend:** React 19, Vite 6, Pure Vanilla CSS (`light-dark()`, `@container` responsive tables, native `<dialog>` modals), Lucide Icons, `qrcode`, `jsqr`
- **Backend:** Node.js 22, Express 5, Firebase Admin SDK
- **Database & Auth:** Cloud Firestore (Enterprise, named database `ironpulse-db`) & Firebase Authentication (Google Sign-In)
- **Hosting:** Google Cloud Run (`asia-east1`)

## Local Setup

1. Install dependencies:
   ```bash
   bun install
   ```
2. Copy `firebase-applet-config.example.json` to `firebase-applet-config.json` and fill in your Firebase project values.
3. Start development server or build for production:
   ```bash
   bun run dev
   # or
   bun run build && npm start
   ```
4. Deploy Firestore security rules:
   ```bash
   gcloud alpha firebase security-rules release "cloud.firestore/ironpulse-db" \
     --source=firestore.rules --project=YOUR_GCP_PROJECT_ID --quiet
   ```

## Android App (PWA & `.apk` Packaging)

IronPulse OS is an installable **Progressive Web App (PWA)** with `manifest.webmanifest`, maskable PNG icons, offline-ready service worker (`sw.js`), mobile bottom navigation, offline banner, and app shortcuts (`QR Scan`, `AI Agent`, `Members`, `Billing`).

- **Direct Android Install (Recommended, 10 seconds):** Open `https://ironpulse-fitness.cloud.run` in Chrome on Android → tap **Install** in the app topbar (or **Settings → Android / Desktop App**) → **Install App**.
- **Wrap as Signed `.apk` / Play Store `.aab`:** Once live, generate a Trusted Web Activity (TWA) APK using **PWABuilder** (`https://www.pwabuilder.com` → paste the live URL → Android Package) or **Bubblewrap CLI**:
  ```bash
  npx @bubblewrap/cli init --manifest=https://ironpulse-fitness.cloud.run/manifest.webmanifest
  npx @bubblewrap/cli build
  ```
- **Alternative (Capacitor):** Wrap `dist/` with `@capacitor/android` if native Android hardware SDKs (Bluetooth thermal printer, etc.) are needed later.

## Security Notes

[`firestore.rules`](./firestore.rules) enforces strict single-owner tenant isolation (`ownerId == request.auth.uid`, non-anonymous auth) across all 16 flat top-level collections, default-deny fallback, non-deletable finalized invoices/attendance/outbox logs, canonical UTC ISO 8601 attendance timestamps, GST arithmetic validation, and UPI ID format checks. Review and customize prototype rules before broad multi-tenant sharing.
