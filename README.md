# AI Lab Builder (Remix SynapseLab)

An interactive, AI-assisted STEM virtual laboratory platform to generate, wire, simulate, translate, analyze, and export Physics, Electronics, Chemistry, Optics, Thermodynamics, Biology, and Mechanics experiments in real time.

---

## Table of Contents

1. [System Architecture](#system-architecture)
2. [Project Structure & File Map](#project-structure--file-map)
3. [Core Features & Subsystems](#core-features--subsystems)
4. [Authentication, Admin Access & 3-Minute OTP Security](#authentication-admin-access--3-minute-otp-security)
5. [Free Features & AI Quotas](#free-features--ai-quotas)
6. [Backend API Reference (`server.ts`)](#backend-api-reference-serverts)
7. [Database & Security Rules (`firestore.rules`)](#database--security-rules-firestorerules)
8. [Local Setup, Environment & Scripts](#local-setup-environment--scripts)
9. [Free Render Deployment](#free-render-deployment)
10. [Single-File Project Backup (`AI-Lab-Builder-Project.zip`)](#single-file-project-backup-ai-lab-builder-projectzip)

---

## System Architecture

AI Lab Builder follows a unified full-stack TypeScript architecture served by a single Node.js + Express process (`server.ts`) paired with Vite / React 19 on the frontend and Firebase Auth + Cloud Firestore for identity and cloud persistence.

```mermaid
flowchart TB
  subgraph Client["Frontend (React 19 + TypeScript + Vite + Tailwind v4)"]
    UI["App.tsx Workspace & Navigation"]
    Logo["BrandLogo.tsx (Custom SVG Brand & Hero Logos)"]
    Stage["LabStageRenderer.tsx (Interactive Canvas, SVG Apparatus & Recharts)"]
    Chat["ChatPanel.tsx (AI Lab Assistant & Prompt Commands)"]
    Auth["AuthModal.tsx (Sign In / Sign Up / 3-Min OTP / Email Verify)"]
    History["PracticalHistory.tsx (Per-User Lab Runs & Patch History)"]
    Admin["AdminDashboardView.tsx (CMS, Users, Quotas, API Keys, Languages)"]
    Pricing["PricingView.tsx & SettingsOpenSourceView.tsx"]

    subgraph Engines["Shared Deterministic & Quality Engines (src/shared/)"]
      SimEng["simulationEngine.ts (Physics/Chem/Circuit Solver)"]
      PatchEng["patchEngine.ts (Safe Versioned Spec Patching)"]
      Presets["presetSpecs.ts (9 Built-In STEM Presets)"]
      Harness["labQualityHarness.ts + .skills/lab-quality-harness/SKILL.md"]
      Langs["languages.ts (11 Languages + RTL Support)"]
    end
  end

  subgraph Firebase["Firebase Client & Cloud Layer"]
    FBAuth["Firebase Authentication (Google + Email/Password)"]
    Firestore["Cloud Firestore (firestore.rules + firestoreStore.ts)"]
    IDB["Browser IndexedDB Fallback (src/lib/storage.ts)"]
  end

  subgraph Server["Backend Express Server (server.ts, Port 3000)"]
    Verify["Firebase Admin Token Verifier & Admin Guard"]
    OTP["3-Min Single-Use OTP Engine & HMAC Cookie (ailab_otp_session)"]
    Gemini["@google/genai (/api/lab-command, /api/lab-translate)"]
    SMTP["Brevo free-tier email API or configured SMTP provider"]
    LocalData["Local Runtime JSON Store (data/)"]
  end

  UI --> Stage & Chat & Auth & History & Admin & Pricing & Logo
  UI --> Engines
  UI <--> FBAuth & Firestore & IDB
  Auth & Chat & Admin & Pricing <-->|Bearer ID Token + Same-Origin Cookie| Verify
  Verify --> OTP & Gemini & SMTP & LocalData
```

---

## Project Structure & File Map

### Root Files
| Path | Purpose |
| --- | --- |
| `server.ts` | Express + Vite dev/prod server, Firebase Admin token verification, Gemini AI routes, 3-minute OTP auth, free-tier email delivery, quota tracking, and local CMS endpoints |
| `package.json` | Dependencies and npm scripts (`dev`, `build`, `start`, `lint`, `clean`) |
| `index.html` | HTML entry template and metadata |
| `vite.config.ts` | Vite configuration with React & Tailwind CSS v4 |
| `tsconfig.json` | TypeScript compiler configuration (`tsc --noEmit`) |
| `eslint.config.mjs` | ESLint and Firebase security-rules linting rules |
| `firestore.rules` | Production Cloud Firestore security rules (`isPrimaryAdmin`, `isAdmin`, `users`, `access_keys`, etc.) |
| `firestore.rules.test.ts` | Security rules test suite including admin verification & spoofing tests |
| `firebase-blueprint.json` | Schema blueprint for Firestore entities (`UserProfile`, etc.) |
| `firebase-applet-config.example.json` | Template for Firebase web configuration (copy to `firebase-applet-config.json` locally) |
| `.env.example` | Template for server environment variables (copy to `.env` locally) |
| `security_spec.md` | Security architecture & Firestore rules specification |
| `.skills/lab-quality-harness/SKILL.md` | Quality guidelines for lab shapes, colors, animations, and deterministic simulations |
| `README.md` | Complete architecture and setup documentation |

### Frontend Modules (`src/`)
| Path | Purpose |
| --- | --- |
| `src/App.tsx` | Main studio layout, navigation, OTP & Admin gating, multi-language switching, quota enforcement, report printing/exports |
| `src/types.ts` | Core TypeScript types (`LabSpec`, `PracticalRecord`, `AuditRecord`, `SiteControlConfig`, etc.) |
| `src/ChatPanel.tsx` | AI Assistant drawer for creating new simulations or modifying apparatus via prompts |
| `src/PracticalHistory.tsx` | Per-user lab history, audit trail, undo/restore checkpoints, and run analytics |
| `src/components/BrandLogo.tsx` | Custom SVG website mark and hero illustration logos |
| `src/components/LabStageRenderer.tsx` | Real-time interactive apparatus stage, controls, animations, and graphs |
| `src/components/AuthModal.tsx` | Sign In, Sign Up, Google Auth, Email Verification helper, and 3-minute countdown OTP modal |
| `src/components/AdminDashboardView.tsx` | Full Admin Command Center (CMS copy, simulation controls, user management, API key issuing, languages, test email) |
| `src/components/PricingView.tsx` | Free feature overview and account sign-in |
| `src/components/SettingsOpenSourceView.tsx` | Account management, verification status, theme/preferences, sign-out (`logout-otp`) |
| `src/components/ExperimentIllustration.tsx` | Experiment preview card artwork renderer |
| `src/components/ErrorBoundary.tsx` | Top-level React error boundary |
| `src/lib/firebase.ts` | Firebase Web SDK init, Google Auth provider, and `ADMIN_EMAIL` constant |
| `src/lib/firestoreStore.ts` | Cloud Firestore CRUD helpers for user profiles, admin checks, experiments, API keys, and platform config |
| `src/lib/storage.ts` | Local IndexedDB (`idb-keyval`) cache for offline/fast lab persistence |
| `src/lib/utils.ts` | Tailwind `cn()` class utility |
| `src/shared/presetSpecs.ts` | 9 curated interactive STEM experiment presets |
| `src/shared/simulationEngine.ts` | Deterministic math/physics/chemistry calculation engine |
| `src/shared/patchEngine.ts` | Version-locked JSON patching engine for AI modifications with rollback safety |
| `src/shared/labQualityHarness.ts` | Automated visual palette, apparatus style inference, and simulation quality harness |
| `src/shared/languages.ts` | Definitions & localized report labels for 11 languages |
| `src/shared/metadataCatalogue.ts` | Domain, visual style, and metadata catalog |

---

## Core Features & Subsystems

### 1. Interactive STEM Simulation Studio
- **9 Built-In Presets + Universal STEM Engine**:
  1. Ohm's Law Verification
  2. RC Transient Charging Circuit
  3. Simple Pendulum
  4. Harmonic Spring-Mass Oscillator
  5. Projectile Ballistics
  6. Ideal Gas Law
  7. Acid-Base Titration
  8. Optics Refraction
  9. Wave Motion
  - Plus arbitrary AI-generated `universal_stem` experiments across 6 visual render styles: `beaker`, `optics`, `wave`, `thermal`, `mechanics`, `circuit`.
- **Lab Quality Harness (`labQualityHarness.ts` + `.skills/lab-quality-harness/SKILL.md`)**: Enforces high-contrast scientific palettes (`#2563EB`, `#FACC15`, `#EF4444`, `#10B981`, `#38BDF8`), clean geometric apparatus shapes, continuous animation feedback, and state-preserving patches.

### 2. AI Assistant, Per-User History & Analysis
- Prompt Gemini AI via `POST /api/lab-command` to either synthesize a fresh interactive lab or modify existing instruments, parameters, and equations safely using `patchEngine.ts`.
- Every created lab and AI-assisted edit logs a structured `PracticalRecord` and `AuditRecord` history entry linked to the signed-in user so experiments can be inspected, replayed, or restored later.

### 3. Multi-Language Lab Explanations & Reports
Users can switch explanation & report languages directly from the workspace (controllable via Admin settings):
- **11 Supported Languages** (`src/shared/languages.ts`): English (`en`), Hindi (`hi` / हिन्दी), Gujarati (`gu` / ગુજરાતી), Marathi (`mr` / मराठी), Tamil (`ta` / தமிழ்), Telugu (`te` / తెలుగు), Bengali (`bn` / বাংলা), Spanish (`es` / Español), French (`fr` / Français), German (`de` / Deutsch), and Arabic (`ar` / العربية, including `dir="rtl"`).
- **On-Demand Translation**: `POST /api/lab-translate` translates Aim, Theory, Procedure, Result, and Viva Questions while caching results per lab version.
- **Export Formats**: Observation Table **CSV**, **Excel (`.xls`)**, localized **Printable HTML / PDF Report** (`jsPDF` / `html2canvas`), **LabSpec JSON**, and complete **ZIP Bundle** (`JSZip`).

---

## Authentication, Admin Access & 3-Minute OTP Security

### User Sign In & Sign Up OTP Flow
1. Users authenticate via **Email/Password** (Sign In or Sign Up) or **Google Sign-In**.
2. Upon account creation (`register`) or sign-in (`login`), the frontend requests a **one-time 6-digit OTP** via `POST /api/auth/send-login-otp` with `purpose`.
3. The server generates a cryptographically random 6-digit code (`crypto.randomInt`), stores only its salted SHA-256 hash (`loginOtpStore`) with a **strict 3-minute TTL (`180` seconds)** and maximum 5 verification attempts, then sends it using a configured HTTPS email API or SMTP provider.
   - In local development (`NODE_ENV !== 'production'`) when email delivery is not configured, the API returns `devOtpPreview` so OTP verification remains testable locally. Production never returns the OTP in an API response.
4. `AuthModal.tsx` displays a live `03:00` countdown timer. Once entered (`POST /api/auth/verify-login-otp`), the OTP is **immediately invalidated** (single-use) and the backend establishes a signed `HttpOnly; SameSite=Lax` cookie (`ailab_otp_session`) plus server-side session record (`otpVerifiedSessions`).
5. On new email registrations (`Sign Up`), after confirming the 3-minute OTP, users complete Firebase inbox link verification (`sendEmailVerification`) if not yet verified.

### Dedicated Admin Email Connection
- **Primary Admin Email**: Strictly fixed to `vishvanathmokashi@gmail.com` across client (`ADMIN_EMAIL`), backend (`PRIMARY_ADMIN_EMAIL`), and Firestore (`isPrimaryAdmin()` / `isAdmin()`).
- **Simulation Email → Admin OTP**: Opening the Admin Console triggers `purpose: 'admin_login'`. The server verifies `isVerifiedAdminToken(decoded)` (rejecting any other account with HTTP `403`) and dispatches a 3-minute one-time OTP to `vishvanathmokashi@gmail.com` using the configured email provider.
- `App.tsx` gates `<AdminDashboardView>` on both `isVerifiedAdminUser(user, profile)` **and** `otpSessionVerified` (synced via `GET /api/auth/otp-status` and cleared on sign-out via `POST /api/auth/logout-otp`).

---

## Free Features & AI Quotas

- All user-facing lab, account, cloud-history, and export features are free; paid checkout has been removed.
- AI requests remain subject to a daily quota, rate limits, and the configured AI provider's free-tier limits. Free API quotas and terms can change; set usage limits in the admin controls and monitor provider usage.
- Firebase Authentication and Firestore have free usage limits. Exceeding a provider's free quota may require a billing account, so check the provider console and do not enable paid billing unless you intend to.
- Legacy subscription and payment records remain in Firestore for existing data/admin review; no online checkout or payment API is active.

---

## Backend API Reference (`server.ts`)

| Endpoint | Auth | Purpose |
| --- | --- | --- |
| `GET /api/health` | Public | Lightweight health check |
| `GET /api/system-status` | Public | Server uptime, Gemini/Firebase/email configuration status (never exposes secrets) |
| `GET /api/site-config` | Public | Live CMS configuration (branding, text, languages, OTP flags) |
| `PUT /api/admin/site-config` | Verified Admin | Persist live CMS configuration changes |
| `POST /api/auth/send-login-otp` | Firebase Bearer | Issue 3-min single-use 6-digit OTP (`login` \| `register` \| `admin_login`) |
| `POST /api/auth/verify-login-otp` | Firebase Bearer | Verify & consume 6-digit OTP, issue signed `ailab_otp_session` cookie |
| `GET /api/auth/otp-status` | Firebase Bearer | Check whether current session passed OTP verification |
| `POST /api/auth/logout-otp` | Optional Bearer | Invalidate server OTP session & clear cookie |
| `GET /api/trial/status` | Firebase Bearer | Fetch user's 2-day Free Trial eligibility/status |
| `POST /api/trial/activate` | Verified User | Activate 2-day Free Trial once per user |
| `GET /api/usage/status` | Firebase Bearer | Read user's daily/plan AI simulation usage |
| `POST /api/notify-signin` | Verified User | Send optional sign-in alert email via configured free-tier email service |
| `POST /api/subscription/notify` | Verified User | Notify user/admin on subscription activation |
| `POST /api/admin/test-email` | Verified Admin | Send a test email using the configured email service |
| `POST /api/lab-command` | Optional / Verified Bearer | Execute Gemini AI lab generation or version-locked patching with quota enforcement |
| `POST /api/lab-translate` | Public / Session | Translate lab explanation sections into any of the 11 supported languages |
| `GET /api/project/download-zip` | Public | Download clean single-file ZIP archive (`AI-Lab-Builder-Project.zip`) excluding secrets |

---

## Database & Security Rules (`firestore.rules`)

Cloud Firestore collections and enforcement highlights:
- `users/{uid}`: User profiles (`role`, `plan`, `planStatus`, simulation counts). Only admins can elevate roles or grant/modify subscription status; self-registration defaults to `role: "student"`.
- `access_keys/{keyId}`: Admin-issued scoped API keys; writable **only** by verified admin accounts for active subscribers.
- `payments/{paymentId}` & `platform_config/*`: Protected payment ledger and admin platform configuration.
- Experiments / Practicals subcollections: Scoped per-user read/write ownership with strict field validation.

Deploy updated Firestore rules to your Firebase project with:
```bash
firebase deploy --only firestore:rules
```

---

## Local Setup, Environment & Scripts

### Prerequisites
- Node.js 20+
- Gemini API Key (`GEMINI_API_KEY`)
- Firebase Project (Authentication + Cloud Firestore enabled)

### 1. Install Dependencies
```bash
npm install
```

### 2. Configure Local Secrets (Never Commit)
Copy the template files and populate your own credentials (both target files are ignored in `.gitignore`):
```bash
cp .env.example .env
cp firebase-applet-config.example.json firebase-applet-config.json
```

Environment variables in `.env`:
- `GEMINI_API_KEY` — Server-side Google Gemini API key
- `APP_URL` — Application base URL (e.g. `http://localhost:3000`)
- `BREVO_API_KEY` / `EMAIL_FROM` — Optional HTTPS email API and verified sender for OTPs
- Or `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `EMAIL_FROM` — Generic SMTP provider settings (Gmail, TurboSMTP, etc.); use the exact values from its dashboard and an authorized sender
- `ADMIN_NOTIFY_EMAIL` — Admin recipient (`vishvanathmokashi@gmail.com`)
- Firebase web app settings — Copy these from Firebase Console into `firebase-applet-config.json` (local) or set the corresponding `FIREBASE_*` variables for Render deployment

### 3. Available npm Scripts
| Command | Action |
| --- | --- |
| `npm run dev` | Start full-stack Express + Vite dev server at `http://localhost:3000` |
| `npm run lint` | Run TypeScript type checks (`tsc --noEmit`) |
| `npm run build` | Build client bundle (`dist/`) and server bundle (`dist/server.cjs`) |
| `npm run build:render` | Generate the ignored Firebase config from environment variables, then build |
| `npm run start` | Start production server (`node dist/server.cjs`) |
| `npm run clean` | Remove generated `dist/` directory |

---

## Free Render Deployment

The included `render.yaml` configures a free Render web service:

1. Push the project to your GitHub repository and create a Render Blueprint from `render.yaml`.
2. In Firebase Console, enable the Email/Password and Google sign-in providers, create Firestore, and add your Render `onrender.com` hostname to Firebase Authentication's authorized domains.
3. Configure the required environment variables below in Render. The Firebase web settings are used at build time to generate the ignored `firebase-applet-config.json`; the file is not committed. The build rejects the example template values so placeholder credentials cannot produce a misleading deployment.
4. Configure either a verified sender/API key for an HTTPS email provider or your SMTP host, port, credentials, and authorized sender. Render free services may block SMTP ports; verify provider connectivity or use an HTTPS email API. Deploy the service and check `/api/health`.
5. Deploy the Firestore security rules from your trusted local project checkout with `firebase deploy --only firestore:rules`.

Required Render values:
- `FIREBASE_API_KEY`, `FIREBASE_PROJECT_ID`, `FIREBASE_APP_ID` (from Firebase Console)
- `GEMINI_API_KEY` (Gemini API key; use an eligible free-tier model/quota)
- One email option: `BREVO_API_KEY` plus `EMAIL_FROM`, or `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, and `EMAIL_FROM`
- `ADMIN_NOTIFY_EMAIL`

Optional values: `OTP_SESSION_SECRET` (auto-generated by `render.yaml` so OTP sessions stay valid across restarts), `FIREBASE_AUTH_DOMAIN`, `FIREBASE_STORAGE_BUCKET`, `FIREBASE_MESSAGING_SENDER_ID`, `FIRESTORE_DATABASE_ID`.

The Render free web service can sleep while idle and uses an ephemeral filesystem. Firebase user data remains in Firestore, but server JSON data, usage counters, rate limits, and in-progress OTP sessions can reset after restarts/redeploys; users may need to request a fresh OTP. This is a free-tier limitation; do not treat local JSON as durable storage. Provider free tiers, quotas, and availability can change, and this repository setup does not create external accounts or deploy automatically.

---

## Single-File Project Backup (`AI-Lab-Builder-Project.zip`)

A clean single-file source backup **`AI-Lab-Builder-Project.zip`** is saved in the project root.

**Included in the single archive:**
- All source code (`src/`, `server.ts`, `public/`, `index.html`, configs, `README.md`, `firestore.rules`, `firestore.rules.test.ts`, `security_spec.md`, `.skills/`, templates `.env.example` & `firebase-applet-config.example.json`)

**Excluded for safety & size:**
- Secrets & local credentials (`.env*` except `.env.example`, `firebase-applet-config.json`, `*.key`, `*.pem`, `data/`)
- Reconstructible build/dependency folders (`node_modules/`, `dist/`, `.git/`, `.antigravity/`)

To restore from the single archive on any machine:
```bash
unzip AI-Lab-Builder-Project.zip -d AI-Lab-Builder
cd AI-Lab-Builder
npm install
cp .env.example .env
cp firebase-applet-config.example.json firebase-applet-config.json
npm run dev
```

---

## Support & Administration
- **AI Simulation Support Email**: `ailabsimulation.support@gmail.com`
- **Primary Administrator**: `vishvanathmokashi@gmail.com`
