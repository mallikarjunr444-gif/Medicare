-- Self-check screening results taken during an AI consultation (PHQ-9, GAD-7, ASRS-6).
-- Scored by code on the server (psychScoring.ts), never by a language model. The patient is not shown the score;
-- a human psychologist reviews it. Access is enforced in the Worker route (the app uses Neon, not Supabase RLS).
CREATE TABLE IF NOT EXISTS self_check_results (
  id varchar PRIMARY KEY,
  user_id varchar NOT NULL,
  session_id varchar,
  instrument varchar NOT NULL,
  instrument_version varchar NOT NULL,
  answers jsonb NOT NULL,
  total_score integer,
  severity varchar NOT NULL,
  item9_positive boolean NOT NULL DEFAULT false,
  result jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS self_check_results_user_idx ON self_check_results (user_id, created_at DESC);
