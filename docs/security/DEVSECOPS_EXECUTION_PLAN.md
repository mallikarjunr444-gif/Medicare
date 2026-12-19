# MediCare DevSecOps Execution Plan

## Scope and approval boundary

This plan covers repository and live-surface checks that can be performed without changing authentication rules, healthcare logic, database permissions, or production configuration.

### Permitted

- Static analysis of source code and Git history
- Dependency, container, workflow, and infrastructure configuration scanning
- Passive HTTP header and TLS checks against production endpoints
- Authorized staging active scans with explicit workflow approval
- Test suites, builds, and low-risk formatting or dependency fixes
- Pull requests for all ordinary repairs
- Independent monitoring configuration that is not deployed until approved

### Not permitted without explicit approval

- Production deployment
- Active penetration testing against production
- Destructive load, brute-force, account enumeration, or state-changing attacks
- Authentication or MFA rule changes
- Medical safety, triage, diagnosis, prescription, or crisis logic changes
- Database schema, row-level security, role, or permission changes
- Secret rotation or credential replacement
- Automatic modification of production Cloudflare, Firebase, or Neon configuration

An AI repair agent may open or update a branch and pull request, but may not merge or deploy the result. Production deployment remains a separate human-authorized action.

## Repository baseline

The repository already has:

- Gitleaks full-history scanning
- Semgrep OWASP and TypeScript/JavaScript scanning
- Trivy filesystem vulnerability, misconfiguration, and secret scanning
- CodeQL for JavaScript/TypeScript, Python, and GitHub Actions
- Dependabot for npm, pip, and GitHub Actions
- Worker and frontend test/build gates
- Manual-only Firebase deployment
- Production Worker deployment from GitHub
- Sentry SDK integration for the API
- CSP and security response headers
- Origin guards and login lockout tests

The remaining controlled additions are:

1. Make security scan results machine-readable and retainable in Actions artifacts.
2. Add a manual passive DAST workflow with explicit target and mode validation.
3. Add independent external health monitoring that creates a GitHub issue on failure.
4. Document the current findings and verification method separately from claims.
5. Keep all active scanning outside production unless a staging target is supplied.

## Execution phases

### Phase 1: Baseline

- Run Gitleaks locally and in GitHub Actions.
- Run Semgrep locally or in CI.
- Run Trivy locally or in CI.
- Run npm audit for API and frontend.
- Run typecheck, tests, and builds.
- Record exact pass/fail results and tool versions.

### Phase 2: Low-risk hardening

- Remove generated or build artifacts from source where appropriate.
- Tighten exact CORS and CSP origins when verified.
- Improve secret scanning and report upload.
- Add independent health checks and issue notifications.
- Add passive DAST with target validation.

### Phase 3: Human-reviewed findings

- Review any authentication or authorization finding.
- Review every medical-safety logic finding; no autonomous edits.
- Review database and infrastructure findings.
- Create a separate repair pull request for each approved low-risk fix.

### Phase 4: Staging validation

- Run OWASP ZAP baseline or active scan only against an authorized staging deployment.
- Run Nuclei only against staging or an explicitly approved passive target.
- Verify rate limits and security headers.
- Re-run tests and builds.

### Phase 5: Production monitoring

- Enable independent external uptime monitors.
- Use GitHub Issues or email notifications for failures.
- Configure Sentry alert routing separately in the Sentry dashboard.
- Add Cloudflare monitoring or Uptime Kuma only after credentials and notification targets are supplied.

## Finding format

Every finding must include:

- Severity
- Affected file or endpoint
- Evidence
- Exploitability or reachability
- Recommended fix
- Owner and approval state
- Verification command or test
- Residual risk

## Stop conditions

Stop and request approval when a repair would:

- Change authentication, authorization, MFA, sessions, or account recovery
- Change triage, crisis escalation, medical boundaries, or screening logic
- Change database access or permissions
- Add or rotate secrets
- Deploy or promote code
- Contact or scan a host not supplied or owned by the operator
- Generate destructive traffic or attempt uncontrolled load
