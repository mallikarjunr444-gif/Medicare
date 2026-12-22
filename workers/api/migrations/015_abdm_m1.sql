-- ABDM M1 (ABHA Creation, Verification, Profile Linking, and Scan & Share).
-- Idempotent and additive: nothing is dropped or overwritten.
-- Never store raw Aadhaar numbers, OTP values, gateway secrets, or ABDM bearer tokens here.

-- ── users: beneficiary UHID + single linked ABHA identity ──────────────────
ALTER TABLE users ADD COLUMN IF NOT EXISTS patient_uhid       varchar;
ALTER TABLE users ADD COLUMN IF NOT EXISTS abha_number        varchar;
ALTER TABLE users ADD COLUMN IF NOT EXISTS abha_address       varchar;
ALTER TABLE users ADD COLUMN IF NOT EXISTS abha_kyc_verified  boolean NOT NULL DEFAULT false;
ALTER TABLE users ADD COLUMN IF NOT EXISTS abha_address_text  text;
ALTER TABLE users ADD COLUMN IF NOT EXISTS abha_state         varchar;
ALTER TABLE users ADD COLUMN IF NOT EXISTS abha_district      varchar;
ALTER TABLE users ADD COLUMN IF NOT EXISTS abha_city          varchar;
ALTER TABLE users ADD COLUMN IF NOT EXISTS abha_pincode       varchar;
ALTER TABLE users ADD COLUMN IF NOT EXISTS abha_linked_at     timestamptz;
ALTER TABLE users ADD COLUMN IF NOT EXISTS abha_consent_log   jsonb NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE users ADD COLUMN IF NOT EXISTS abha_profile_json  jsonb NOT NULL DEFAULT '{}'::jsonb;

-- TAGGING_UNIQUEPATIENTID_UNIQUEABHANUMBER:
-- Guarantees at the database level that one ABHA number maps to at most one patient record.
CREATE UNIQUE INDEX IF NOT EXISTS users_abha_number_uq ON users (abha_number) WHERE abha_number IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS users_patient_uhid_uq ON users (patient_uhid) WHERE patient_uhid IS NOT NULL;

-- ── abdm_share_events: Scan & Share counter arrivals & active queues ────────
CREATE TABLE IF NOT EXISTS abdm_share_events (
  id                   varchar PRIMARY KEY,
  request_id           varchar NOT NULL UNIQUE,
  hip_id               varchar,
  counter_id           varchar NOT NULL,
  abha_number          varchar,
  abha_address         varchar NOT NULL,
  patient_name         varchar,
  patient_phone        varchar,
  patient_gender       varchar,
  patient_yob          integer,
  matched_user_id      varchar REFERENCES users(id) ON DELETE SET NULL,
  candidate_user_id    varchar REFERENCES users(id) ON DELETE SET NULL,
  match_status         varchar NOT NULL,
  queue_status         varchar NOT NULL DEFAULT 'active',
  token_number         varchar NOT NULL,
  token_expires_at     timestamptz NOT NULL,
  on_share_status      varchar NOT NULL DEFAULT 'pending',
  on_share_http_status integer,
  shared_profile       jsonb NOT NULL DEFAULT '{}'::jsonb,
  scan_count           integer NOT NULL DEFAULT 1,
  created_at           timestamptz NOT NULL DEFAULT now(),
  updated_at           timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS abdm_share_events_counter_idx
  ON abdm_share_events (counter_id, queue_status, created_at DESC);
CREATE INDEX IF NOT EXISTS abdm_share_events_abha_idx
  ON abdm_share_events (abha_number, abha_address);

-- ── abdm_m1_transactions: redacted audit trail of ABDM REQUEST-ID / errors ──
CREATE TABLE IF NOT EXISTS abdm_m1_transactions (
  id         bigserial PRIMARY KEY,
  user_id    varchar REFERENCES users(id) ON DELETE SET NULL,
  request_id varchar NOT NULL,
  txn_id     varchar,
  operation  varchar NOT NULL,
  http_status integer,
  error_code varchar,
  detail     text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS abdm_m1_txns_user_idx
  ON abdm_m1_transactions (user_id, created_at DESC);
