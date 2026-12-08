-- Passkeys (WebAuthn). Idempotent and additive: nothing is dropped or overwritten.
-- Only public keys are stored; biometrics never leave the user's device.
CREATE TABLE IF NOT EXISTS passkeys (
  id            text PRIMARY KEY,              -- credential id (base64url)
  user_id       varchar NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  public_key    text    NOT NULL,              -- COSE public key (base64url)
  counter       bigint  NOT NULL DEFAULT 0,
  transports    jsonb   NOT NULL DEFAULT '[]'::jsonb,
  rp_id         text    NOT NULL,              -- website hostname the passkey belongs to
  name          text    NOT NULL,
  created_at    timestamptz NOT NULL DEFAULT now(),
  last_used_at  timestamptz
);
CREATE INDEX IF NOT EXISTS passkeys_user_idx ON passkeys (user_id);

-- Single-use, short-lived challenges. user_id is NULL for sign-in (nobody is known yet).
CREATE TABLE IF NOT EXISTS webauthn_challenges (
  challenge  text PRIMARY KEY,
  user_id    varchar REFERENCES users(id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL
);
