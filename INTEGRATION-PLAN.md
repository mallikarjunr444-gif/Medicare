# ABDM M1 Integration Plan — MediCare (Medicus Labs)

- **Entity Type**: `private` (HealthTech / Private HIE-CM applicant per sandbox onboarding configuration)
- **Track & Milestones**: `HIE-CM` — **M1** (ABHA Creation and Verification) in scope now; M2 (HIP) and M3 (HIU) deferred until M1 exit.
- **Government-only M1 functionalities (Not Applicable)**:
  - `create-abha-demo-auth` (`CRT_ABHA_301`–`CRT_ABHA_309`): Not applicable for `private` entity (`NA`)
  - `find-abha-benefit`: Not applicable for `private` entity (`NA`)
- **Optional biometric / document / child functionalities**: Deferred unless hardware/deployment adds them (`create-abha-face-auth`, `find-abha-face-auth`, `create-abha-biometric`, `find-abha-biometric`, `login-aadhaar-biometric`, `create-abha-driving-licence`). `update-mobile` (`PROF_ABHA_601`) and `read-abha-qr` (`VRFY_ABHA_501`) are included as optional placements alongside the 7 mandatory groups per [foundations.md](.github/skills/abdm-m1/references/foundations.md) ("The surface is more than a registration form").

## 1. Existing Codebase Inventory

Every row maps directly to observed files in this repository or marks new files to be created (`none, add at <path>`).

| Find | Observed File(s) | ABDM M1 Role |
|---|---|---|
| Languages and runtime versions | [workers/api/package.json](workers/api/package.json) (TypeScript `^7.0.2`, Hono `^4.13.23`, Cloudflare Workers `compat 2026-11-01`), [frontend/package.json](frontend/package.json) (Next.js `^16.1.6`, React `^18.2.0`, TypeScript `^5`) | Server ABDM M1 calls run in Cloudflare Worker TypeScript; counter & patient ABHA screens run in Next.js 16 static UI |
| Build, run and test commands | [.github/workflows/ci.yml](.github/workflows/ci.yml) (`workers/api`: `npm ci && npm run typecheck && npm test`; `frontend`: `npm ci && npm run typecheck && npm run build`), [workers/api/tsconfig.json](workers/api/tsconfig.json), [frontend/tsconfig.json](frontend/tsconfig.json) | New M1 API tests run under Vitest (`workers/api/test/abdmM1.test.ts`); Deno check used offline when system `node` binary is broken |
| Frontend / backend split & communication | Static Next.js export ([frontend/next.config.js](frontend/next.config.js)) calling Cloudflare Worker REST API via [frontend/lib/api.ts](frontend/lib/api.ts) (`apiClient` axios w/ `withCredentials` + Bearer token); backend routes mounted in [workers/api/src/app.ts](workers/api/src/app.ts) | Frontend ABHA screens ([frontend/components/abdm/AbhaWorkspace.tsx](frontend/components/abdm/AbhaWorkspace.tsx), `new`) call `/api/v1/abdm/m1/*`; zero ABDM secrets or direct ABDM calls in browser |
| Outbound HTTP client in backend | Native `fetch` in [workers/api/src/db.ts](workers/api/src/db.ts), [workers/api/src/firebaseAuth.ts](workers/api/src/firebaseAuth.ts), [workers/api/src/routes/urlSecurity.ts](workers/api/src/routes/urlSecurity.ts) | Shared ABDM v3 `fetch` wrapper at `none, add at workers/api/src/abdmClient.ts` |
| Secrets and configuration | [workers/api/src/env.ts](workers/api/src/env.ts), [workers/api/wrangler.jsonc](workers/api/wrangler.jsonc), [.env.example](.env.example), [.env.prod.example](.env.prod.example), [.github/workflows/deploy-worker.yml](.github/workflows/deploy-worker.yml) | Non-secret ABDM URLs/CM-ID in `wrangler.jsonc` `vars`; `ABDM_CLIENT_ID` and `ABDM_CLIENT_SECRET` via Wrangler secrets |
| Patient model and identifier fields | `users` table in [workers/api/migrations/002_firebase_profiles.sql](workers/api/migrations/002_firebase_profiles.sql) & [workers/api/test/schema.sql](workers/api/test/schema.sql); exposed via [workers/api/src/routes/profile.ts](workers/api/src/routes/profile.ts) & [frontend/lib/types.ts](frontend/lib/types.ts) | Extend `users` in `none, add at workers/api/migrations/015_abdm_m1.sql` with `abha_number`, `abha_address`, `patient_uhid`, `abha_kyc_verified`, demographics, consent log |
| Visit / encounter / record model | `sessions`, `conversations`, `consultation_reports`, `health_records`, `reports` in [workers/api/test/schema.sql](workers/api/test/schema.sql) and [workers/api/src/routes/profile.ts](workers/api/src/routes/profile.ts) | Care context links associate to `sessions` / `users.patient_uhid`; Scan & Share queue arrivals stored in `abdm_share_events` (`015_abdm_m1.sql`) |
| Inbound HTTP routing, auth, and public URL | Router in [workers/api/src/app.ts](workers/api/src/app.ts), middleware in [workers/api/src/auth.ts](workers/api/src/auth.ts) & [workers/api/src/security.ts](workers/api/src/security.ts) (`originGuard` allows headerless server callbacks; `/api/v1/*` runs `loadUser`); hosting in [firebase.json](firebase.json) & [workers/api/wrangler.jsonc](workers/api/wrangler.jsonc) | Authenticated patient actions on `/api/v1/abdm/m1/*`; public ABDM Scan & Share callback at `POST /api/v3/hip/patient/share` |
| Existing cryptography helpers | Web Crypto helpers in [workers/api/src/crypto.ts](workers/api/src/crypto.ts) (`sha256Hex`, `AES-GCM`, `HKDF`) and [workers/api/src/firebaseAuth.ts](workers/api/src/firebaseAuth.ts) (`crypto.subtle`) | Dynamic RSA-OAEP encryption from `/abha/api/v3/profile/public/certificate` added in `workers/api/src/abdmClient.ts` using `crypto.subtle` |
| Error surfaces and logging | API JSON `{ detail }` in [workers/api/src/http.ts](workers/api/src/http.ts) & error redaction in [workers/api/src/app.ts](workers/api/src/app.ts); frontend UI inline alerts + `react-hot-toast` in [frontend/components/profile/ProfilePage.tsx](frontend/components/profile/ProfilePage.tsx) | Inline step alerts preserve exact ABDM error messages (no PII/secrets logged; masked numbers to last 4 digits) |

## 2. Deployment & Placement Decisions

| Placement | Status | Surface / Notes |
|---|---|---|
| Registration & ABHA verification before confirming profile | **Build now** | Dedicated ABHA panel in [frontend/components/abdm/AbhaWorkspace.tsx](frontend/components/abdm/AbhaWorkspace.tsx) reachable from [frontend/app/page.tsx](frontend/app/page.tsx), [frontend/components/patient/PatientDashboard.tsx](frontend/components/patient/PatientDashboard.tsx), and [frontend/components/profile/ProfilePage.tsx](frontend/components/profile/ProfilePage.tsx); includes "Continue without ABHA" bypass |
| Find a forgotten ABHA by mobile | **Build now (mandatory)** | Built directly inside the Verify/Login identifier chooser (`mobile` identifier -> free `search` list -> account selection -> OTP -> profile confirm) |
| Show ABHA card and QR code | **Build now (mandatory CRT_ABHA_114)** | Card preview/PNG download + QR viewer + MediCare programme identity summary (`CRT_ABHA_115`) in ABHA workspace & profile |
| Scan and share at a counter | **Build now (mandatory)** | Counter QR generator (`https://phrsbx.abdm.gov.in/share-profile?hip-id=...&counter-id=...`), inbound `POST /api/v3/hip/patient/share`, automatic registration + `on-share` reply, and queue/returning-patient panel |
| Update mobile on an ABHA | **Build now (optional placement)** | Offered in ABHA profile screen & when local mobile differs from ABHA mobile (`PROF_ABHA_601`) |
| Read an ABHA QR code | **Build now (optional placement)** | Local QR payload JSON/string decoder (`VRFY_ABHA_501`) via camera/paste/upload filling the same read-only confirmation form |

## 3. Build Steps & Status

| Step | Scope | Exit Condition | Status |
|---|---|---|---|
| 1 | Survey codebase & M1 docs | Inventory table complete; all paths verified against repo | `done` |
| 2 | Create `INTEGRATION-PLAN.md` | Tracking file committed on disk with inventory & case map | `done` |
| 3 | Database migration `015_abdm_m1.sql` + `test/schema.sql` + env config | Idempotent SQL migration adds ABHA columns & `abdm_share_events` / `abdm_m1_transactions` | `done` |
| 4 | Worker ABDM M1 client (`abdmClient.ts`) & routes (`routes/abdmM1.ts`, `app.ts`) | Typechecks cleanly; unit & route tests pass against mock ABDM responses | `done` |
| 5 | Frontend ABHA M1 UI (`frontend/lib/abdmApi.ts`, `components/abdm/*`, navigation/dashboard links) | Typechecks cleanly; implements all 6 screen contracts, T&C, resend rules, confirmation form | `done` |
| 6 | Verification & offline test suite (`workers/api/test/abdmM1.test.ts`, Deno test runs) | 8/8 Deno M1 unit+route tests passed; Vitest & Next build await CI/Node environment; live sandbox awaits credentials & human OTP | `done` |

## 4. M1 Functionality Tracker (`private` Entity)

<!-- abdm-tracker:start -->
| # | Functionality | Mandatory Cases (Private) | Mapped Backend Routes / Handlers | Mapped Frontend Screen / Component | Code Status | Sandbox / Test Status |
|---|---|---|---|---|---|---|
| 1 | Create ABHA by Aadhaar OTP | `CRT_ABHA_101, 102, 104, 105, 106, 107, 108, 109, 112, 113, 114, 116` | `POST /api/v1/abdm/m1/enrol/aadhaar/otp`, `POST /enrol/aadhaar/verify`, `POST /enrol/mobile/otp`, `POST /enrol/mobile/verify`, `GET /enrol/suggestions`, `POST /enrol/abha-address`, `GET /profile`, `GET /profile/card`, `POST /patient/link` | `AbhaWorkspace` -> Create ABHA (Consent -> Aadhaar -> OTP -> Comms Mobile -> Address Suggestions -> Profile/Card -> Confirm) | `built` | Mock-tested in Deno; awaits sandbox creds & tester OTP |
| 2 | Log in with ABHA number | `VRFY_ABHA_101, VRFY_ABHA_201` | `POST /api/v1/abdm/m1/login/abha-number/otp`, `POST /login/verify`, `POST /login/verify-user`, `GET /profile`, `POST /profile/mobile/otp`, `POST /profile/mobile/verify` | `AbhaWorkspace` -> Verify (Identifier: ABHA Number -> Method: Aadhaar OTP / Mobile OTP -> OTP -> Confirm Form) | `built` | Mock-tested in Deno; awaits sandbox creds & tester OTP |
| 3 | Log in with ABHA address | `VRFY_ABHA_102, VRFY_ABHA_202` | `POST /api/v1/abdm/m1/login/abha-address/search`, `POST /login/abha-address/otp`, `POST /login/abha-address/verify`, `GET /phr/profile`, `GET /phr/card`, `GET /phr/qr` | `AbhaWorkspace` -> Verify (Identifier: ABHA Address -> Dynamic `authMethods` -> OTP -> Confirm Form) | `built` | Mock-tested in Deno; awaits sandbox creds & tester OTP |
| 4 | Find a forgotten ABHA by mobile | `VRFY_ABHA_301..308` | `POST /api/v1/abdm/m1/find-mobile/search`, `POST /find-mobile/otp`, `POST /login/verify`, `POST /login/verify-user`, `GET /profile` | `AbhaWorkspace` -> Verify (Identifier: Mobile -> Account Chooser before OTP -> OTP -> Confirm / Duplicate Comparison) | `built` | Mock-tested in Deno; awaits sandbox creds & tester OTP |
| 5 | Log in with Aadhaar OTP | `VRFY_ABHA_401..405` | `POST /api/v1/abdm/m1/login/aadhaar/otp`, `POST /login/verify` (`ABDM-1114` detection), `GET /profile`, `GET /profile/card` | `AbhaWorkspace` -> Verify (Identifier: Aadhaar -> OTP -> `ABDM-1114` carries Aadhaar into Creation / Existing Profile) | `built` | Mock-tested in Deno; awaits sandbox creds & tester OTP |
| 6 | Link one ABHA number to one patient record | `TAGGING_UNIQUEPATIENTID_UNIQUEABHANUMBER` | `POST /api/v1/abdm/m1/patient/match`, `POST /api/v1/abdm/m1/patient/link`, `users_abha_number_uq` partial unique index | `AbhaWorkspace` -> Returning Patient Comparison & Duplicate ABHA Guard | `built` | Mock/state-tested; sandbox needs `patient-registered` run |
| 7 | Scan and share at a counter | `SHARE_PATIENT_PROFILE_701, SHARE_PATIENT_PROFILE_702` | `GET /api/v1/abdm/m1/scan-share/qr`, `GET /scan-share/events`, `POST /scan-share/events/:id/confirm`, `POST /scan-share/events/:id/close`, `POST /api/v3/hip/patient/share` | `AbhaWorkspace` -> Counter Scan & Share tab (Counter QR display, Live Queue Arrivals, Revisit/Different-Address handling) | `built` | State machine tested in Deno; sandbox needs public callback & PHR app |
| 8 | Update mobile on ABHA (optional) | `PROF_ABHA_601` (optional) | `POST /api/v1/abdm/m1/profile/mobile/otp`, `POST /profile/mobile/verify` | `AbhaWorkspace` -> Profile / Mobile mismatch prompt | `built` | Optional |
| 9 | Read an ABHA QR code (optional) | `VRFY_ABHA_501` (optional) | `POST /api/v1/abdm/m1/qr/parse` + frontend confirmation screen | `AbhaWorkspace` -> Scan/Paste ABHA Card QR -> Confirm Form | `built` | Optional |
<!-- abdm-tracker:end -->

## 5. Sandbox Exit Preconditions (User-Supplied Runtime Inputs)

Before live `abdm-ft` sandbox testing can run against `abhasbx.abdm.gov.in` and `dev.abdm.gov.in`:
1. Complete onboarding at `sbxai.abdm.gov.in` and set Worker secrets: `ABDM_CLIENT_ID`, `ABDM_CLIENT_SECRET`, plus vars `ABDM_HIP_ID` (from HFR) and `ABDM_BENEFIT_NAME` (if issued).
2. Point ABDM Bridge URL to the deployed Cloudflare Worker origin so `POST <WORKER_ORIGIN>/api/v3/hip/patient/share` is reachable for Scan & Share callbacks.
3. Run live functional & UI tests with a tester holding a sandbox Aadhaar, mobile number, and ABHA Sandbox PHR app for human OTP entry and consent capture.
