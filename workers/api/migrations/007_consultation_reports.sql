-- Consultation reports: one saved report per session, owned by the user.
-- The table was only created by the legacy Alembic backend (backend/alembic 0005), which the
-- Worker's migration pipeline never runs. This file creates it for the Worker's own database.
-- Idempotent and additive: nothing is dropped or overwritten. Matches the columns the Worker
-- reads and writes in workers/api/src/routes/consultationReports.ts.

CREATE TABLE IF NOT EXISTS consultation_reports (
  id               varchar PRIMARY KEY,
  session_id       varchar NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
  user_id          varchar NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  doctor_id        varchar,
  language         varchar,
  triage_level     integer,
  duration_seconds integer,
  report           jsonb NOT NULL,
  created_at       timestamptz NOT NULL DEFAULT now(),
  updated_at       timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS consultation_reports_session_uq ON consultation_reports (session_id);
CREATE INDEX IF NOT EXISTS consultation_reports_user_idx ON consultation_reports (user_id);
