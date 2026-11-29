-- Clinical question bank (Phase 1). Plain Postgres (the app uses Neon over HTTP, not Supabase, so access control is enforced
-- in the Worker routes, not by row-level security). Nothing here is served to patients until clinician_review_status = 'approved'.
CREATE TABLE IF NOT EXISTS question_categories (
  id varchar PRIMARY KEY,
  label varchar NOT NULL,
  sensitive boolean NOT NULL DEFAULT false
);

CREATE TABLE IF NOT EXISTS clinical_question_bank (
  question_id varchar PRIMARY KEY,
  question_text text NOT NULL,
  category varchar NOT NULL REFERENCES question_categories(id),
  interview_stage varchar NOT NULL,
  clinical_purpose text NOT NULL,
  question_type varchar NOT NULL CHECK (question_type IN ('open', 'yes_no', 'scale', 'choice')),
  optional_or_required varchar NOT NULL CHECK (optional_or_required IN ('optional', 'required')),
  -- 'original' = written for MediCare as conversational wording. Anything else must name a real, verified source.
  source_reference varchar NOT NULL,
  license_information varchar NOT NULL,
  language varchar NOT NULL DEFAULT 'en',
  clinician_review_status varchar NOT NULL DEFAULT 'pending_review' CHECK (clinician_review_status IN ('pending_review', 'approved', 'rejected')),
  reviewed_by varchar,
  reviewed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS question_followup_rules (
  id varchar PRIMARY KEY,
  from_question_id varchar NOT NULL REFERENCES clinical_question_bank(question_id) ON DELETE CASCADE,
  -- Case-insensitive keyword pattern matched against the client's answer (English, after translation).
  when_answer_matches varchar NOT NULL,
  ask_question_id varchar NOT NULL REFERENCES clinical_question_bank(question_id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS question_followup_from_idx ON question_followup_rules(from_question_id);
