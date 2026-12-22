export interface Env {
  // Secrets (wrangler secret put)
  DATABASE_URL: string;
  JWT_SECRET_KEY: string;
  /** Public Firebase project id (not a secret). Firebase sign-in is disabled while unset. */
  FIREBASE_PROJECT_ID?: string;
  SENTRY_DSN?: string;
  /** Transactional email (Resend-compatible). Verification/reset emails are not sent while unset. */
  EMAIL_API_KEY?: string;
  EMAIL_FROM?: string;
  EMAIL_API_URL?: string;
  /** Public frontend URL used in email links (defaults to the first CORS origin). */
  APP_URL?: string;
  /** Optional dedicated key for encrypting MFA secrets (defaults to a HKDF derivation of JWT_SECRET_KEY). */
  MFA_ENC_KEY?: string;
  /** Google Safe Browsing API key. Never exposed to the frontend. */
  GSB_API_KEY?: string;
  /** Opt-in gate for sending explicitly submitted URLs to external threat feeds. */
  URL_SCAN_EXTERNAL_ENABLED?: string;
  /** When true, consult the public URLhaus API after explicit user consent. */
  URLHAUS_ENABLED?: string;
  /** Optional recipient for confirmed-threat email alerts. */
  SECURITY_ALERT_EMAIL?: string;
  /** Optional Cloudflare Turnstile verification secret. */
  TURNSTILE_SECRET_KEY?: string;
  // Vars
  ENVIRONMENT: string;
  CORS_ORIGINS: string;
  AUTH_COOKIE_NAME: string;
  AUTH_COOKIE_SECURE: string;
  AUTH_COOKIE_SAMESITE: string;
  AUTH_COOKIE_DOMAIN?: string;
  JWT_EXPIRATION_HOURS: string;
  GUEST_ACCOUNTS_ENABLED: string;
  AI_MODEL?: string;
  AI_MODEL_LARGE?: string;
  // Optional OpenAI-compatible provider (Groq/Gemini/OpenRouter free tiers): larger limits than Workers AI.
  AI_API_KEY?: string;
  AI_BASE_URL?: string;
  /** Optional backup provider (OpenAI-compatible; defaults to OpenRouter). */
  AI_FALLBACK_API_KEY?: string;
  AI_FALLBACK_BASE_URL?: string;
  AI_FALLBACK_MODEL?: string;
  /** Model for the Gemini primary provider (GEMINI_API_KEY). Default gemini-2.0-flash-lite. */
  AI_GEMINI_MODEL?: string;
  /** Model for the emergency provider (GEMINI_API_KEY via Google's OpenAI-compatible endpoint). Default gemini-2.5-flash. */
  AI_EMERGENCY_MODEL?: string;
  /** IBM WatsonX credentials (https://cloud.ibm.com → WatsonX.ai → Manage → API keys + Project ID). */
  WATSONX_API_KEY?: string;
  WATSONX_PROJECT_ID?: string;
  /** WatsonX datacenter URL, e.g. https://us-south.ml.cloud.ibm.com */
  WATSONX_URL?: string;
  /** WatsonX foundation model id. Default ibm/granite-3-8b-instruct. */
  WATSONX_MODEL?: string;
  /** MedGemma 2 server (services/medgemma), OpenAI-compatible base URL ending in /v1. MedGemma is skipped while unset. */
  MEDGEMMA_BASE_URL?: string;
  MEDGEMMA_API_KEY?: string;
  /** Default google/medgemma-2-E4B-it. */
  MEDGEMMA_MODEL?: string;
  /** Comma-separated doctor ids that use MedGemma (default dr_arjun = Dr. Smit). */
  MEDGEMMA_DOCTORS?: string;
  /** MedGemma's first-token patience in ms (default AI_STALL_MS). Raise it if the GPU server cold-starts. */
  MEDGEMMA_STALL_MS?: string;
  AI_MODEL_EXTERNAL?: string;
  AI_MODEL_LARGE_EXTERNAL?: string;
  AI_MAX_ATTEMPTS?: string;
  /** Milliseconds of silence from a model before it counts as stuck (default 12000). */
  AI_STALL_MS?: string;
  /** Hard cap for one reply across all providers and retries (default 40000). */
  AI_TURN_MS?: string;
  AI_RETRY_DELAY_MS?: string;
  // Comma-separated emails treated as psychologists (in addition to users.is_psychologist)
  PSYCHOLOGIST_EMAILS?: string;
  // Server voice (see src/tts.ts)
  TTS_PROVIDER?: string;
  GEMINI_API_KEY?: string;
  TTS_MODEL?: string;
  TTS_VOICE_MALE?: string;
  /** Optional self-hosted open-source voice (services/indic-tts). Used right after Gemini for Kannada and Hindi. */
  /** Extra last-resort Workers AI model id (default @cf/google/gemma-4-26b-a4b-it). */
  AI_MODEL_EXTRA?: string;
  INDIC_TTS_URL?: string;
  INDIC_TTS_API_KEY?: string;
  TTS_VOICE_FEMALE?: string;
  AI_USER_HOURLY_CAP?: string;
  AI_DAILY_CAP?: string;
  // Bindings
  AI?: { run(model: string, input: unknown): Promise<unknown> };
  RATE_LIMITER?: { limit(opts: { key: string }): Promise<{ success: boolean }> };
  // Privacy-preserving URL and phishing security controls (optional).
  URL_SCAN_EXTERNAL_ENABLED?: string;
  URLHAUS_ENABLED?: string;
  URLSCAN_API_KEY?: string;
  SAFE_BROWSING_API_KEY?: string;
  TURNSTILE_SECRET_KEY?: string;
  SECURITY_ALERT_EMAIL?: string;
  // ABDM M1 (ABHA Creation, Verification, Profile Linking & Scan and Share).
  // Secrets (ABDM_CLIENT_ID, ABDM_CLIENT_SECRET) are set via Wrangler secrets, never in wrangler.jsonc vars.
  ABDM_GATEWAY_URL?: string;
  ABDM_ABHA_URL?: string;
  ABDM_PHR_WEB_URL?: string;
  ABDM_CM_ID?: string;
  ABDM_CLIENT_ID?: string;
  ABDM_CLIENT_SECRET?: string;
  ABDM_HIP_ID?: string;
  ABDM_BENEFIT_NAME?: string;
  ABDM_ENTITY_TYPE?: string;
  ABDM_TOKEN_EXPIRY_MINUTES?: string;
}

/** Runs one parameterised SQL statement and returns the rows. */
export type Query = (text: string, params?: unknown[]) => Promise<Record<string, any>[]>;

export interface AppVars {
  query: Query;
  user: DbUser | null;
}

export interface DbUser {
  id: string;
  email: string;
  username: string;
  hashed_password: string;
  full_name: string | null;
  is_active: boolean;
  is_superuser: boolean;
  is_guest: boolean;
  is_psychologist?: boolean;
  created_at: Date | string;
  firebase_uid?: string | null;
  photo_url?: string | null;
  phone?: string | null;
  date_of_birth?: Date | string | null;
  gender?: string | null;
  updated_at?: Date | string | null;
  last_login_at?: Date | string | null;
  token_version?: number;
  email_verified_at?: Date | string | null;
  mfa_enabled?: boolean;
  mfa_secret_enc?: string | null;
  mfa_last_step?: number | null;
  patient_uhid?: string | null;
  abha_number?: string | null;
  abha_address?: string | null;
  abha_kyc_verified?: boolean | null;
  abha_address_text?: string | null;
  abha_state?: string | null;
  abha_district?: string | null;
  abha_city?: string | null;
  abha_pincode?: string | null;
  abha_linked_at?: Date | string | null;
  abha_consent_log?: Record<string, unknown> | null;
  abha_profile_json?: Record<string, unknown> | null;
}
