# Uptime and notification setup

## Independent monitor included in this repository

`.github/workflows/uptime-monitor.yml` runs every 15 minutes from GitHub-hosted infrastructure. It checks:

- `https://medicare-care.web.app/`
- `https://medicare-api-prod.mallikarjunr444.workers.dev/`

On a failure, it opens a GitHub issue or comments on the existing open uptime incident. GitHub email notifications can then reach repository watchers configured to receive issue activity.

This monitor remains independent of a local Mac because GitHub Actions hosts the runner.

## Sentry

The Cloudflare Worker already initializes Sentry when `SENTRY_DSN` is set. Configure Sentry alert routing in the Sentry project:

1. Create an email, Slack, Microsoft Teams, or webhook alert rule.
2. Route only production environment events to the operator.
3. Set an alert threshold for error frequency and unresolved crash groups.
4. Do not include patient prompts or secrets in Sentry tags or breadcrumbs.
5. Verify the alert with a harmless test event before relying on it.

No Sentry credential or DSN belongs in source control.

## Uptime Kuma option

Uptime Kuma can provide an additional independent dashboard and notification center. A deployment is not included in this repository because it requires infrastructure and credentials.

Recommended setup:

1. Deploy Uptime Kuma to a separate free or low-cost host, not the same Mac used for development.
2. Add HTTP monitors for the Firebase website and Cloudflare Worker root endpoint.
3. Add a `/health` monitor separately once the database service is verified and stable.
4. Configure GitHub Issues, email, or an approved webhook for notifications.
5. Set retry and confirmation intervals to avoid alerting on transient network failures.
6. Use HTTPS and authentication for the Uptime Kuma dashboard.

Do not put API keys or account passwords in Docker Compose files committed to Git.

## Email notifications

Repository notifications and Sentry notifications are the first no-credit-card options. If transactional email delivery is required, use the existing Resend-compatible `EMAIL_API_KEY`, `EMAIL_FROM`, and `EMAIL_API_URL` settings only after sender-domain verification and secret configuration in Cloudflare or GitHub Actions.

## Database health

The `/health` endpoint currently checks database connectivity and can return `503` when the database is disconnected. An uptime monitor should initially use the public root endpoints, then add `/health` only after the production database check has been verified independently.
