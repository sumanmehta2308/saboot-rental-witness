# Saboot (सबूत) — Bilateral Rental Evidence, Deposit Ledger & Mediation Platform

> **Your flat's honest witness** — Tamper-evident Move-In / Move-Out room inspections (`SHA-256` hash chains + PDF & QR certificates), multi-roommate UPI deposit & Email-OTP refund ledgers, mid-stay incident logs, and impartial age-aware mediation.

---

### Quick Links

| Resource | Link / Value |
| :--- | :--- |
| **Live Web App (Vercel)** | https://saboot-rental-witness.vercel.app |
| **Public Certificate Verifier (Zero-PII)** | https://saboot-rental-witness.vercel.app/verify |
| **Backend API Health (Render)** | https://saboot-api.onrender.com/api/v1/health |
| **GitHub Repository** | https://github.com/sumanmehta2308/saboot-rental-witness |
| **Author** | Suman Mehta (`@sumanmehta2308`) |
| **Demo Video (5-Min Walkthrough)** | `[Add Demo Video Link Here]` |
| **LinkedIn Profile** | [Suman Mehta](https://www.linkedin.com/in/sumanmehta2308) |

---

## Problem Statement & Core Philosophy

When tenants pay large rental security deposits (for example, ₹1,00,000), Move-Out disputes often happen because neither side has trusted records of pre-existing room conditions or out-of-app deposit transfers.

**Saboot is not a payment gateway or escrow wallet**—security deposits stay directly between owner and tenant via UPI, bank transfer, or cash. Saboot acts as a **bilateral cryptographic witness & settlement ledger** so neither landlord nor tenant can unilaterally alter room evidence or dispute documented facts.

---

## Visual Tour

### 1. Public Showcase & Interactive Before/After Comparison Sandbox
![Saboot Public Landing Page](screenshots/landing.png)

### 2. Zero-Scroll Dual-Intent Login, Email-OTP Signup & 1-Click Demo Access
![Saboot Login Page](screenshots/login.png)
![Saboot Create Account with Email OTP](screenshots/signup.png)

### 3. Owner Portfolio Dashboard (Multi-Building, Invite Codes & Move-Out History)
![Saboot Owner Portfolio Dashboard](screenshots/owner-portfolio.png)

### 4. Decoupled Property, Flats & One-Click Room Inventory Setup
![Saboot Building & Flat Setup](screenshots/building-setup.png)

### 5. Tenancy Workspace (5-Step Tracker, Seal Certificate, Lease & Settlement Calculator)
![Saboot Tenancy Workspace](screenshots/tenancy-workspace.png)

### 6. Tenant Dashboard (Multi-Tenancy View & Unverified-Owner Safeguards)
![Saboot Tenant Dashboard](screenshots/tenant-dashboard.png)

### 7. Zero-PII Public Certificate Verifier (`/verify`)
![Saboot Public Hash Verifier](screenshots/public-verify.png)

---

## Core Engineering & Product Highlights

1. **Bilateral SHA-256 Evidence Sealing (`cryptoSeal.service.js`, `seal.processor.js`):**
   - Browser computes Web Crypto `SHA-256` digests before uploading photos directly to Cloudinary using signed parameters (`useCloudinaryUpload.js`) — zero image bytes pass through Node.js API pods.
   - Once an Owner approves every room, a BullMQ background worker (`worker.js` / `seal.processor.js`) sequentially re-streams original `rawUrl` files to verify client-server digest parity (`CLIENT_SERVER_HASH_MISMATCH`), chains `previousSealHash` (`GENESIS` → `MOVE_IN` → `MOVE_OUT`), builds a QR-embedded PDF certificate (`pdfkit` + `qrcode`), uploads to Cloudinary, and emails all parties.
   - Schema `post('init')`, `pre('save')`, and query middleware hooks in `Inspection.model.js` enforce strict immutability (`IMMUTABLE_SEALED_INSPECTION`) once an inspection becomes `SEALED`.

2. **Ghost Camera Overlay & Age-Aware Fair Deduction Meter (`GhostCameraCapture.jsx`, `BeforeAfterSlider.jsx`, `deduction.service.js`):**
   - Move-Out photo capture overlays the locked Move-In reference image at 30% adjustable opacity so tenants capture identical camera framing for side-by-side slider comparison.
   - `evaluateFairnessRating` applies **12% annual depreciation (capped at 70%)** on damaged item ceilings, flags `HIGH_CLAIM` for pre-damaged items or acknowledged mid-stay incidents (`IncidentLog.model.js`), and enforces a capped `₹500` pre-agreed cleaning charge (`Unit.model.js`).

3. **Multi-Roommate Invite Codes, Proportional Splits & Email-OTP Settlement (`tenancy.controller.js`, `refund.controller.js`):**
   - Owners can generate multiple 48-hour invite codes (`SBT-XXXXXX`) across `VACANT`, `ONBOARDING`, or open-slot `OCCUPIED` flats; atomic `Invite.findOneAndUpdate` slot claims prevent race conditions above `maxUses`.
   - Tenancy activation (`tryActivateTenancy`) requires both `(a)` 100% verified deposit shares matching `unit.securityDepositAmount` and `(b)` a `SEALED` Move-In inspection.
   - Proportional deductions (`calculateProportionalRefundSplit`) assign any `₹1` rounding delta to the primary tenant, close per roommate via 6-digit Email OTP (`otp.service.js`), generate downloadable final settlement receipt PDFs (`pdfReceipt.service.js`), update anti-gaming Owner `trustScore`, and reset the flat back to `VACANT`.

4. **Redis Resilience, Idempotency, Sliding Window & Worker-to-Socket Bridge:**
   - **Idempotency (`idempotency.middleware.js`):** Atomic Redis `SET ... NX` 30-second in-flight lock (`409 IDEMPOTENCY_IN_FLIGHT`) + 24-hour response replay (`X-Idempotency-Replayed: true`), paired with automatic UUID `Idempotency-Key` headers in `axiosClient.js`.
   - **20-Min OTP + 24-Day Sliding Window (`otpSlidingWindow.service.js`):** Redis Sorted Set (`ZSET`) limits OTP email dispatch/resends to `4` per `24` days across Signup, Forgot Password, and Refund OTPs, with automatic rollback on email dispatch failure.
   - **Worker-to-Socket Bridge (`socketManager.js`):** Worker publishes `inspection:sealed` and `notification:new` events over Redis Pub/Sub (`saboot:realtime_events`) for live UI updates without page refresh.
   - **Fail-Open Cache Guard (`redis.js`, `auth.middleware.js`, `rateLimit.middleware.js`):** `commandTimeout: 2000` on shared client prevents Redis latency from blocking authenticated routes.

5. **Dual-Role `[Owner Mode | Tenant Mode]` Switcher & Private Owner KYC Vault:**
   - Single account supports simultaneous property ownership and renting in another building (`activeMode` switcher in `DashboardShell.jsx`).
   - Owner Electricity Bill / Property Tax proofs upload to Cloudinary `authenticated` private delivery and open via 10-minute expiring Admin signed URLs (`generatePrivateKycSignedUrl`).

---

## Tech Stack

- **Frontend:** React 18, Vite 6, Tailwind CSS v3, React Router v7, Axios (single-flight 401 refresh queue + automatic `Idempotency-Key` + cold-start banner), Socket.IO Client (`polling` → `websocket`), Web Crypto API, Lucide Icons.
- **Backend API & Worker:** Node.js (`>= 20`), Express 4, Mongoose 9 (MongoDB Atlas with `maxPoolSize: 50`, `secondaryPreferred` reads), Redis (`ioredis`) + BullMQ 5, Socket.IO 4 (`@socket.io/redis-adapter`), Zod 4, PDFKit, QRCode, Cloudinary v2, SendGrid HTTPS v3 API, `concurrently`.

---

## System Architecture

```text
[ Browser (React PWA) ]
   ├── Direct Media Upload (Signed) ──────────► [ Cloudinary (Public Evidence + Private Auth KYC) ]
   ├── WebSocket (JWT + Redis Adapter) ───────► [ Express API Pods (Stateless, Helmet, CORS, Idempotency) ]
   └── REST JSON (/api/v1/*) ───────────────────────┬──────────────────────────┬──────────────────────┐
                                                    ▼                          ▼                      ▼
                                            [ MongoDB Atlas ]          [ Redis (Cache, OTP,   [ BullMQ Worker ]
                                            (9 Models, Hooks,           ZSET Sliding Window,   (Seq SHA-256,
                                             Unique Indexes)            Pub/Sub Events)         PDFKit + QR, Mail)
```

---

## Local Development (2-Terminal Startup)

Saboot runs both the Express API (`[API]`) and the BullMQ Seal Worker (`[WORKER]`) concurrently from one backend terminal:

### 1. Environment Configuration

Create `backend/.env`:
```env
PORT=5000
NODE_ENV=development
MONGO_URI=mongodb+srv://<user>:<password>@<cluster>/saboot
REDIS_URL=rediss://default:<password>@<host>:<port>

JWT_ACCESS_SECRET=<strong-random-access-secret>
JWT_REFRESH_SECRET=<strong-random-refresh-secret>
JWT_ACCESS_EXPIRES=15m
JWT_REFRESH_EXPIRES=7d

CLOUDINARY_CLOUD_NAME=<your-cloud-name>
CLOUDINARY_API_KEY=<your-api-key>
CLOUDINARY_API_SECRET=<your-api-secret>

# Production HTTPS Email API (SendGrid v3 over port 443 — compatible with Render Free Tier)
SENDGRID_API_KEY=<SG.your_sendgrid_api_key>
MAIL_FROM=Saboot Witness <your-verified-sender@gmail.com>

CLIENT_URL=http://localhost:5173
PUBLIC_VERIFY_BASE_URL=http://localhost:5173/verify
```

Create `frontend/.env` (optional locally; Vite proxies `/api` and `/socket.io` to `http://127.0.0.1:5000` by default):
```env
VITE_API_URL=/api/v1
```

### 2. Terminal 1 — Backend (API + Worker)
```bash
cd backend
npm install
npm run dev
```
*Optional standalone worker mode for horizontal scaling:* `npm run worker`

### 3. Terminal 2 — Frontend (Vite Dev Server)
```bash
cd frontend
npm install
npm run dev
```
Open `http://localhost:5173`.

---

## Pre-Seeded Interview Demo Accounts

On server startup (and via `npm run seed`), `seed.js` idempotently provisions **Shanti Residency** (Koramangala, Bengaluru — `Flat 101` occupied with sealed Move-In proof & acknowledged mid-stay incident, plus vacant `Flat 102` and `Flat 103`) alongside 1-click demo accounts (password: `Demo@1234`):

| Role | Email | Password |
| :--- | :--- | :--- |
| **Demo Owner** (`Verified Owner ✓`, Trust 96) | `owner.demo@saboot.app` | `Demo@1234` |
| **Demo Tenant (Primary — Flat 101)** | `tenant.demo@saboot.app` | `Demo@1234` |
| **Demo Roommate (Flat 101)** | `roommate.demo@saboot.app` | `Demo@1234` |
| **Demo Admin** (KYC Reviewer) | `admin.demo@saboot.app` | `Demo@1234` |
| **Demo Mediator** (Dispute Desk) | `mediator.demo@saboot.app` | `Demo@1234` |

---

## Verification, Testing & Benchmarking

```bash
# 1. Run Backend Unit & Route Isolation Tests (23 tests across 5 suites)
cd backend
npm test

# 2. Build Frontend Production Bundle
cd frontend
npm run build

# 3. Run Autocannon Throughput Benchmark (against running backend)
cd backend
node src/scripts/loadTest.js
```

Test suites in `backend/tests/`:
- `hashChain.test.js` — sequential SHA-256 streaming parity, client mismatch rejection, `GENESIS -> MOVE_IN -> MOVE_OUT` chaining, non-blocking Haversine GPS flags.
- `splitMath.test.js` — proportional roommate deduction splits with `₹1` primary rounding adjustment & Fair Deduction Meter rules.
- `stateMachine.test.js` — 5-state inspection transitions & Mongoose `SEALED` pre-save immutability guard.
- `upgradeFeatures.test.js` — Redis idempotency cache/replay + `409` in-flight lock, cleaning-charge split on no-dispute refund, signup & reset OTP verification, Building collation index, Invite 48h TTL index.
- `slidingWindowAndFeatures.test.js` — 20m OTP TTL, 24-day ZSET sliding window (4 sends max), PDFKit settlement receipt binary generation, Notification/Lease validation, unauthenticated `/public/*` vs protected `/buildings` (`401`) Express route isolation.

---

## Cloud Deployment Notes (Render + Vercel + Atlas + Upstash)

- **Outbound SMTP vs HTTPS Email:** Render Free instances restrict outbound SMTP (`465`/`587`). `backend/src/config/mailer.js` uses the SendGrid v3 REST API (`SENDGRID_API_KEY`) over HTTPS port `443` with a verified `MAIL_FROM` Single Sender Identity, avoiding SMTP timeouts (and logs dev-only OTP previews locally when `SENDGRID_API_KEY` is unset).
- **CORS & Cross-Site Cookies:** Set `CLIENT_URL=https://saboot-rental-witness.vercel.app` and `PUBLIC_VERIFY_BASE_URL=https://saboot-rental-witness.vercel.app/verify` on Render, and `VITE_API_URL=https://saboot-api.onrender.com/api/v1` on Vercel.
- **Upstash Redis Command Optimization:** BullMQ worker (`worker.js`) configures `stalledInterval: 300000` and `drainDelay: 30` to conserve idle polling commands on free Redis tiers.
