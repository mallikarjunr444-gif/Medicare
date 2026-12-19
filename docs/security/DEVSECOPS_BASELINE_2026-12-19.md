# MediCare DevSecOps baseline — 2026-12-19

## Scope

The baseline covers the repository and two explicitly owned production surfaces:

- `https://medicare-care.web.app/`
- `https://medicare-api-prod.mallikarjunr444.workers.dev/`

No production account, database, medical logic, authentication rule, or deployment configuration was changed. No destructive or load testing was performed.

## Repository controls already configured

| Control | Status | Evidence |
|---|---|---|
| Gitleaks | Configured | `.github/workflows/security.yml`, `.gitleaks.toml` |
| Semgrep | Configured | `.github/workflows/security.yml` |
| Trivy | Configured | `.github/workflows/security.yml` |
| CodeQL | Configured | `.github/workflows/codeql.yml` |
| Dependabot | Configured | `.github/dependabot.yml` |
| Worker tests and build gates | Configured | `.github/workflows/ci.yml` |
| Frontend tests and build gates | Configured | `.github/workflows/ci.yml` |
| Manual Firebase deployment | Configured | `.github/workflows/deploy-firebase-hosting.yml` |
| Worker deployment gate | Configured | `.github/workflows/deploy-worker.yml` |
| Sentry API SDK | Configured in code | `workers/api/src/index.ts`; DSN depends on secret configuration |

## Verified local baseline

| Check | Result | Notes |
|---|---|---|
| Gitleaks 8.30.1 | Passed | 405 commits and 513.92 MB scanned; no leaks found with the reviewed allowlist |
| Semgrep 1.190.0 | Passed | 197 tracked files, 171 community rules, zero blocking findings |
| Frontend npm audit | High findings remain | 6 findings: 5 high, 1 moderate; primary reachable package concern is transitive Firebase/grpc-js and websocket-driver |
| Worker npm audit | High findings remain | 3 high findings in `ws` through Wrangler/miniflare; verification needed after non-breaking audit fix |
| Trivy | Findings present | Repository-wide scan includes old AWS, Docker, and AI experiment stacks; live Firebase/Worker path was not all clean |
| Passive production headers | Verified | Both owned production endpoints returned HTTP 200 and TLS security headers |
| OWASP ZAP | Not run locally | A manual passive/staging DAST workflow is now provided; Docker daemon was unavailable in this session |
| Nuclei | Not run against production | A staging-limited workflow is provided and blocks production hosts |
| Uptime Kuma | Not deployed | Independent GitHub Actions monitoring is provided; Uptime Kuma remains an optional separate deployment |

## Production header observations

### Firebase website

Verified headers include:

- HTTPS with HSTS and preload
- CSP
- `X-Content-Type-Options: nosniff`
- `X-Frame-Options: SAMEORIGIN`
- Referrer policy
- Permissions policy
- Cross-origin opener policy

### Cloudflare Worker

Verified headers include:

- HTTPS with HSTS
- Worker CSP deny-all configuration
- `X-Content-Type-Options: nosniff`
- `X-Frame-Options: SAMEORIGIN`
- Referrer policy
- Cross-origin resource policy

## Prioritized findings

### High: Frontend transitive dependency advisories

- Affected: `frontend/package-lock.json`
- Evidence: npm audit reports `@grpc/grpc-js` and `websocket-driver` high advisories.
- Reachability: `@grpc/grpc-js` is transitive through Firebase; the repository previously confirmed Firestore is unused in live application code.
- Recommended fix: apply non-breaking npm fixes first; evaluate Firebase upgrade separately because a forced fix can be breaking.
- Verification: rerun npm audit and frontend build/typecheck.

### High: Worker development dependency advisory

- Affected: `workers/api/package-lock.json`, Wrangler/miniflare/ws chain.
- Evidence: npm audit reports 3 high findings in `ws`.
- Recommended fix: apply a non-breaking lockfile update and rerun Worker tests.
- Verification: npm audit and 100 focused tests or the full Worker suite.

### High: Legacy self-hosted infrastructure findings

- Affected: `infrastructure/main.tf`, `ai-avatar-system/infrastructure/main.tf`, Dockerfiles, Python/ML lockfiles, and experimental AI stacks.
- Evidence: Trivy reports public-facing AWS load balancer/S3 configuration, missing WAF/access blocks, Docker root users, and vulnerable model dependencies.
- Reachability: several findings are in infrastructure and experiments not used by the live Firebase/Worker/Neon deployment.
- Recommended fix: review each old stack as a separate migration or retirement plan; do not modify authentication or healthcare data paths as part of this baseline.
- Verification: scan live paths separately and tag or exclude retired stacks from the production CI scope.

### Medium: CSP allows inline script/style

- Affected: `frontend/public/_headers` and `frontend/firebase.json`.
- Evidence: `script-src 'unsafe-inline'` and `style-src 'unsafe-inline'` are required by the current static-export setup.
- Recommended fix: introduce per-request nonce or a CSP-safe build pattern before removing inline allowances.
- Approval required: changes to CSP can break Firebase sign-in or Jitsi/MediaPipe if not tested in staging.

### Medium: LocalStorage auth persistence and legacy WebSocket token fallback

- Affected: frontend auth store and Worker WebSocket ticket logic.
- Evidence: prior security documentation recorded this implementation.
- Recommended fix: migrate to HttpOnly cookies and same-origin routing, and remove the legacy `?token=` fallback after staged verification.
- Approval required: authentication and session behavior must be explicitly approved and tested.

### Medium: Distributed login throttle is not durable

- Affected: Cloudflare login throttling implementation.
- Evidence: prior security tests cover per-isolate behavior, not cross-isolate durability.
- Recommended fix: evaluate Durable Objects or a hashed Neon login-attempt store.
- Approval required: database or authentication policy changes require review.

## Added repository controls

- `.github/workflows/uptime-monitor.yml`: independent 15-minute public endpoint checks and GitHub incident issue notifications.
- `.github/workflows/dast.yml`: manual OWASP ZAP passive baseline and limited Nuclei staging scan with target validation.
- `docs/security/DEVSECOPS_EXECUTION_PLAN.md`: safe repair limits and execution phases.
- `docs/security/UPTIME_AND_NOTIFICATIONS.md`: Uptime Kuma, Sentry, GitHub, and email setup.

## Not yet verified

- OWASP ZAP was not run locally and is not claimed as connected.
- Nuclei was not run against production and is not claimed as connected.
- Uptime Kuma is not deployed.
- Sentry notification rules are not verified from the repository.
- Cloudflare Dashboard alert routing is not verified.
- Staging or active DAST has not been authorized or provisioned.
- Production database health is not covered as an uptime check until independently verified.
