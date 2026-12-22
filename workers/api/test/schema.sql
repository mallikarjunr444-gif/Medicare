-- Mirror of backend/app/models.py + alembic 0000-0005 (Alembic remains the source of truth).
CREATE TABLE users (
  id varchar PRIMARY KEY, email varchar NOT NULL UNIQUE, username varchar NOT NULL UNIQUE,
  hashed_password varchar NOT NULL, full_name varchar, is_active boolean DEFAULT true,
  firebase_uid varchar, photo_url text, phone varchar, date_of_birth date, gender varchar, last_login_at timestamptz,
  is_superuser boolean DEFAULT false, is_guest boolean NOT NULL DEFAULT false,
  created_at timestamptz DEFAULT now(), updated_at timestamptz);
CREATE TABLE avatars (
  id varchar PRIMARY KEY, user_id varchar NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name varchar NOT NULL, image_url varchar NOT NULL, thumbnail_url varchar, s3_key varchar NOT NULL,
  status varchar DEFAULT 'processing', voice_id varchar, avatar_metadata json,
  created_at timestamptz DEFAULT now(), updated_at timestamptz);
CREATE TABLE sessions (
  id varchar PRIMARY KEY, user_id varchar NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  avatar_id varchar NOT NULL REFERENCES avatars(id) ON DELETE CASCADE,
  status varchar DEFAULT 'active', settings json, started_at timestamptz DEFAULT now(), ended_at timestamptz);
CREATE TABLE messages (
  id varchar PRIMARY KEY, session_id varchar NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
  role varchar NOT NULL, content text NOT NULL, content_type varchar DEFAULT 'text',
  audio_url varchar, video_url varchar, message_metadata json, tokens integer, latency double precision,
  created_at timestamptz DEFAULT now());
CREATE TABLE conversations (
  id varchar PRIMARY KEY, session_id varchar NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
  title varchar, summary text, message_count integer DEFAULT 0,
  created_at timestamptz DEFAULT now(), updated_at timestamptz);
CREATE TABLE consultation_reports (
  id varchar PRIMARY KEY, session_id varchar NOT NULL UNIQUE REFERENCES sessions(id) ON DELETE CASCADE,
  user_id varchar NOT NULL REFERENCES users(id) ON DELETE CASCADE, doctor_id varchar, language varchar,
  triage_level integer, duration_seconds integer, report json NOT NULL,
  created_at timestamptz DEFAULT now(), updated_at timestamptz);


CREATE TABLE IF NOT EXISTS knowledge_chunks (
  chunk_id text PRIMARY KEY,
  collection text NOT NULL,
  category text,
  title text NOT NULL,
  content text NOT NULL,
  source_name text,
  origin_url text,
  license text,
  approved boolean NOT NULL DEFAULT true,
  tsv tsvector GENERATED ALWAYS AS (
    setweight(to_tsvector('english', coalesce(title, '')), 'A') ||
    setweight(to_tsvector('english', coalesce(content, '')), 'B')) STORED
);
CREATE INDEX IF NOT EXISTS knowledge_chunks_tsv_idx ON knowledge_chunks USING gin (tsv);
CREATE INDEX IF NOT EXISTS knowledge_chunks_collection_idx ON knowledge_chunks (collection);

CREATE UNIQUE INDEX users_firebase_uid_uq ON users (firebase_uid) WHERE firebase_uid IS NOT NULL;
CREATE TABLE health_records (
  id varchar PRIMARY KEY, user_id varchar NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  record_type varchar NOT NULL DEFAULT 'note', title varchar NOT NULL, data jsonb NOT NULL DEFAULT '{}'::jsonb,
  recorded_at timestamptz NOT NULL DEFAULT now(), created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE reports (
  id varchar PRIMARY KEY, user_id varchar NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  session_id varchar REFERENCES sessions(id) ON DELETE SET NULL, report_type varchar NOT NULL DEFAULT 'lab',
  title varchar NOT NULL, content text, data jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS url_threat_events (
  id bigserial PRIMARY KEY,
  url_hash text NOT NULL,
  domain text,
  status text NOT NULL,
  risk_score integer NOT NULL,
  categories jsonb NOT NULL DEFAULT '[]'::jsonb,
  scan_status text NOT NULL,
  external_scans jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE users ADD COLUMN IF NOT EXISTS patient_uhid varchar;
ALTER TABLE users ADD COLUMN IF NOT EXISTS abha_number varchar;
ALTER TABLE users ADD COLUMN IF NOT EXISTS abha_address varchar;
ALTER TABLE users ADD COLUMN IF NOT EXISTS abha_kyc_verified boolean NOT NULL DEFAULT false;
ALTER TABLE users ADD COLUMN IF NOT EXISTS abha_address_text text;
ALTER TABLE users ADD COLUMN IF NOT EXISTS abha_state varchar;
ALTER TABLE users ADD COLUMN IF NOT EXISTS abha_district varchar;
ALTER TABLE users ADD COLUMN IF NOT EXISTS abha_city varchar;
ALTER TABLE users ADD COLUMN IF NOT EXISTS abha_pincode varchar;
ALTER TABLE users ADD COLUMN IF NOT EXISTS abha_linked_at timestamptz;
ALTER TABLE users ADD COLUMN IF NOT EXISTS abha_consent_log jsonb NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE users ADD COLUMN IF NOT EXISTS abha_profile_json jsonb NOT NULL DEFAULT '{}'::jsonb;
CREATE UNIQUE INDEX IF NOT EXISTS users_abha_number_uq ON users (abha_number) WHERE abha_number IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS users_patient_uhid_uq ON users (patient_uhid) WHERE patient_uhid IS NOT NULL;

CREATE TABLE IF NOT EXISTS abdm_share_events (
  id varchar PRIMARY KEY,
  request_id varchar NOT NULL UNIQUE,
  hip_id varchar,
  counter_id varchar NOT NULL,
  abha_number varchar,
  abha_address varchar NOT NULL,
  patient_name varchar,
  patient_phone varchar,
  patient_gender varchar,
  patient_yob integer,
  matched_user_id varchar REFERENCES users(id) ON DELETE SET NULL,
  candidate_user_id varchar REFERENCES users(id) ON DELETE SET NULL,
  match_status varchar NOT NULL,
  queue_status varchar NOT NULL DEFAULT 'active',
  token_number varchar NOT NULL,
  token_expires_at timestamptz NOT NULL,
  on_share_status varchar NOT NULL DEFAULT 'pending',
  on_share_http_status integer,
  shared_profile jsonb NOT NULL DEFAULT '{}'::jsonb,
  scan_count integer NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS abdm_m1_transactions (
  id bigserial PRIMARY KEY,
  user_id varchar REFERENCES users(id) ON DELETE SET NULL,
  request_id varchar NOT NULL,
  txn_id varchar,
  operation varchar NOT NULL,
  http_status integer,
  error_code varchar,
  detail text,
  created_at timestamptz NOT NULL DEFAULT now()
);
