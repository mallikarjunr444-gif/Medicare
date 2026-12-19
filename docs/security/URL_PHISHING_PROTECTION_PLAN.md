# MediCare URL and Phishing Protection

## Architecture

- **Cloudflare Worker public validation API**: `POST /api/v1/security/scan` and `POST /api/v1/security/redirect` perform scheme, hostname, lookalike, punycode, URL-shortener, credential-in-URL, and redirect-parameter checks.
- **Threat-intelligence adapters**: Google Safe Browsing is used when `GSB_API_KEY` is configured. URLhaus is opt-in through `URLHAUS_ENABLED=true`. External checks run only after `external_consent=true` and `URL_SCAN_EXTERNAL_ENABLED=true`.
- **Privacy-preserving event store**: the `url_threat_events` table stores a SHA-256 URL hash, domain, score, categories, scan status, and timestamps. Full URLs, private form text, IP addresses, cookies, and query parameters are not retained.
- **Superuser dashboard**: existing `/api/v1/admin` authorization gates `/security/summary` and `/security/threats`. No patient-facing administration is exposed.
- **Frontend link guard**: external medical citation links are checked before opening. Malicious links are blocked; suspicious links require explicit confirmation. Safe is never claimed without qualification.
- **Existing controls**: Hono origin guard, CORS allowlist, secure headers, per-IP rate limiting, login throttling, MFA/passkeys, and audit logging remain in place.

## Dashboard access and privacy decision

The implementation uses conservative defaults pending owner confirmation:

1. Dashboard access is limited to existing superuser accounts.
2. Telemetry stores only domain, URL hash, categories, risk score, scan status, and timestamp.
3. GitHub security workflows remain the primary alert channel.
4. Email alerts are sent only when `SECURITY_ALERT_EMAIL` and the existing transactional mail secret are configured; alert text contains no full URL or user information.

## Secrets and variables

| Name | Location | Purpose |
|---|---|---|
| `GSB_API_KEY` | Worker secret | Google Safe Browsing API |
| `URL_SCAN_EXTERNAL_ENABLED` | Worker variable | Opt-in external-provider gate |
| `URLHAUS_ENABLED` | Worker variable | Enable URLhaus lookup |
| `TURNSTILE_SECRET_KEY` | Worker secret | Optional bot verification |
| `SECURITY_ALERT_EMAIL` | Worker variable/secret | Confirmed-threat notification recipient |
| `EMAIL_API_KEY` | Existing Worker secret | Transactional email |
| `EMAIL_FROM` | Existing Worker variable | Verified sender |

## Phased implementation plan

### Phase 1 — Safe local detection
- Add URL parser and deterministic heuristics.
- Add test coverage for safe, suspicious, malicious-pattern, redirect, scheme, and false-positive cases.
- Add privacy-preserving event migration.

### Phase 2 — Controlled external intelligence
- Add Google Safe Browsing and URLhaus adapters behind explicit consent and feature flags.
- Enforce short timeouts and API limits.
- Never send private form text or sensitive URLs by default.

### Phase 3 — User-facing prevention
- Protect external medical citations with `SafeExternalLink`.
- Block confirmed malicious destinations.
- Require explicit confirmation for suspicious links.
- Show clear, non-certainty language.

### Phase 4 — Dashboard and alerts
- Add superuser-only threat summary and event table.
- Send confirmed-threat email alerts without URL or identity disclosure.
- Keep GitHub SARIF/issues and scheduled security workflows as independent alert channels.

### Phase 5 — Validation and operations
- Run unit tests, type checks, frontend build, SAST, secret scan, and dependency audit.
- Apply the database migration only through the manual workflow after review.
- Keep production deployment disabled until explicit approval.

## Explicit non-goals

- No automatic blocking of a domain based only on heuristic similarity.
- No active crawling or arbitrary server-side redirect following.
- No full-URL retention or third-party transmission without explicit consent.
- No production database migration or deployment in this change set.
- No claim that a URL is 100% safe.
