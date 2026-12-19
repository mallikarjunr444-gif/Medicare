-- Privacy-preserving URL and phishing threat telemetry.
-- Stores a SHA-256 URL hash, registrable-looking domain, risk score and categories only.
-- Never store full URLs, form text, IP addresses, or private query parameters.
-- Apply to a Neon dev branch first, then production only after review.

CREATE TABLE IF NOT EXISTS url_threat_events (
  id             bigserial PRIMARY KEY,
  url_hash       text NOT NULL,
  domain         text,
  status         text NOT NULL CHECK (status IN ('safe','suspicious','malicious','unknown')),
  risk_score     integer NOT NULL CHECK (risk_score >= 0 AND risk_score <= 100),
  categories     jsonb NOT NULL DEFAULT '[]'::jsonb,
  scan_status    text NOT NULL CHECK (scan_status IN ('completed','partial','error')),
  external_scans jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at     timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS url_threat_events_created_idx ON url_threat_events(created_at DESC);
CREATE INDEX IF NOT EXISTS url_threat_events_status_idx ON url_threat_events(status, created_at DESC);
CREATE INDEX IF NOT EXISTS url_threat_events_hash_idx ON url_threat_events(url_hash);
