import type { Env } from "./env";

const DEFAULT_GATEWAY_URL = "https://dev.abdm.gov.in";
const DEFAULT_ABHA_URL = "https://abhasbx.abdm.gov.in";
const DEFAULT_PHR_WEB_URL = "https://phrsbx.abdm.gov.in";
const DEFAULT_CM_ID = "sbx";

const CERT_TTL_MS = 15 * 60 * 1000; // Cache certificate 15 minutes; never forever.
const SESSION_SAFETY_MARGIN_MS = 60 * 1000;

export interface AbdmCertificate {
  publicKey: string;
  encryptionAlgorithm: string;
  fetchedAt: number;
  expiresAt: number;
}

export interface AbdmCallLog {
  requestId: string;
  operation: string;
  httpStatus: number;
  errorCode: string | null;
  detail: string | null;
}

export class AbdmApiError extends Error {
  status: number;
  code: string | null;
  requestId: string;
  rawBody: unknown;
  fieldErrors: Record<string, string> | null;

  constructor(opts: {
    status: number;
    message: string;
    code?: string | null;
    requestId: string;
    rawBody?: unknown;
    fieldErrors?: Record<string, string> | null;
  }) {
    super(opts.message);
    this.name = "AbdmApiError";
    this.status = opts.status;
    this.code = opts.code ?? null;
    this.requestId = opts.requestId;
    this.rawBody = opts.rawBody ?? null;
    this.fieldErrors = opts.fieldErrors ?? null;
  }
}

let fetchImpl: typeof fetch = (...args) => fetch(...args);
const sessionCache = new Map<string, { accessToken: string; expiresAt: number }>();
const certCache = new Map<string, AbdmCertificate>();

export function setAbdmFetchForTests(fn: typeof fetch | null): void {
  fetchImpl = fn ?? ((...args) => fetch(...args));
}

export function clearAbdmCachesForTests(): void {
  sessionCache.clear();
  certCache.clear();
}

export function abdmConfig(env: Env) {
  const gatewayUrl = (env.ABDM_GATEWAY_URL || DEFAULT_GATEWAY_URL).replace(/\/+$/, "");
  const abhaUrl = (env.ABDM_ABHA_URL || DEFAULT_ABHA_URL).replace(/\/+$/, "");
  const phrWebUrl = (env.ABDM_PHR_WEB_URL || DEFAULT_PHR_WEB_URL).replace(/\/+$/, "");
  const cmId = (env.ABDM_CM_ID || DEFAULT_CM_ID).trim();
  const entityType: "private" | "government" =
    (env.ABDM_ENTITY_TYPE || "private").trim().toLowerCase() === "government" ? "government" : "private";
  const hipId = (env.ABDM_HIP_ID || "").trim();
  const benefitName = (env.ABDM_BENEFIT_NAME || "").trim();
  const clientId = (env.ABDM_CLIENT_ID || "").trim();
  const clientSecret = (env.ABDM_CLIENT_SECRET || "").trim();
  return {
    gatewayUrl,
    abhaUrl,
    phrWebUrl,
    cmId,
    entityType,
    hipId,
    benefitName,
    clientId,
    clientSecret,
    configured: Boolean(clientId && clientSecret),
  };
}

/** ABDM requires UTC ISO-8601 with milliseconds and trailing 'Z', e.g. 2022-10-06T15:10:00.587Z */
export function abdmTimestamp(now = new Date()): string {
  return now.toISOString();
}

/** Mask an identifier to its last 4 chars before storing in audit logs. */
export function maskTail(value: string, visible = 4): string {
  const clean = value.trim();
  if (!clean) return "";
  if (clean.length <= visible) return "X".repeat(clean.length);
  return "X".repeat(clean.length - visible) + clean.slice(-visible);
}

/** Accepts 12 digits only (stripping spaces/dashes strictly disallowed if non-digits exist). */
export function normalizeAadhaar(raw: string): string | null {
  const trimmed = raw.trim();
  const compact = trimmed.replace(/[\s-]/g, "");
  if (!/^\d{12}$/.test(compact)) return null;
  if (!/^[\d\s-]+$/.test(trimmed)) return null;
  return compact;
}

/** Formats 14 digits to standard dashed XX-XXXX-XXXX-XXXX expected by ABDM loginId validation. */
export function formatAbhaNumber(raw: string): string | null {
  const trimmed = raw.trim();
  if (!/^[\d\s-]+$/.test(trimmed)) return null;
  const digits = trimmed.replace(/[\s-]/g, "");
  if (!/^\d{14}$/.test(digits)) return null;
  return `${digits.slice(0, 2)}-${digits.slice(2, 6)}-${digits.slice(6, 10)}-${digits.slice(10, 14)}`;
}

export function normalizeMobile10(raw: string): string | null {
  const trimmed = raw.trim();
  if (!/^\d{10}$/.test(trimmed)) return null;
  return trimmed;
}

export interface AbhaAddressValidation {
  valid: boolean;
  localPart: string;
  suffix: "@sbx" | "@abdm";
  fullAddress: string;
  rules: {
    lengthOk: boolean;
    charsOk: boolean;
    dotsAndUnderscoresOk: boolean;
    notMobileOrLeadingDigit: boolean;
  };
  error: string | null;
}

/** Validates custom ABHA address rules (CRT_ABHA_112 + ABHA Address policy). */
export function validateAbhaAddress(raw: string, defaultSuffix: "@sbx" | "@abdm" = "@sbx"): AbhaAddressValidation {
  const trimmed = raw.trim();
  const m = trimmed.match(/^(.*?)(@(?:sbx|abdm))?$/i);
  const localPart = (m?.[1] ?? trimmed).trim();
  const suffix = (m?.[2]?.toLowerCase() === "@abdm" ? "@abdm" : m?.[2]?.toLowerCase() === "@sbx" ? "@sbx" : defaultSuffix) as "@sbx" | "@abdm";
  const fullAddress = `${localPart}${suffix}`;

  const lengthOk = fullAddress.length >= 8 && fullAddress.length <= 18;
  const hasOtherAt = localPart.includes("@");
  const charsOk = localPart.length > 0 && !hasOtherAt && /^[A-Za-z0-9._]+$/.test(localPart);
  const dots = (localPart.match(/\./g) ?? []).length;
  const underscores = (localPart.match(/_/g) ?? []).length;
  const startsOrEndsEdge = /^[._]|[._]$/.test(localPart);
  const dotsAndUnderscoresOk = dots <= 1 && underscores <= 1 && !startsOrEndsEdge;
  const isPureMobile = /^\d{10}$/.test(localPart);
  const startsWithDigit = /^\d/.test(localPart);
  const notMobileOrLeadingDigit = !isPureMobile && !startsWithDigit;

  let error: string | null = null;
  if (!lengthOk) error = `ABHA address must be 8 to 18 characters including ${suffix}.`;
  else if (!charsOk) error = "ABHA address may contain letters, digits, at most one dot and one underscore.";
  else if (!dotsAndUnderscoresOk) error = "At most one dot and one underscore are allowed, and neither may be first or last.";
  else if (isPureMobile) error = "Mobile numbers cannot be used directly as ABHA Addresses.";
  else if (startsWithDigit) error = "ABHA address cannot begin with a number.";

  return {
    valid: lengthOk && charsOk && dotsAndUnderscoresOk && notMobileOrLeadingDigit,
    localPart,
    suffix,
    fullAddress,
    rules: { lengthOk, charsOk, dotsAndUnderscoresOk, notMobileOrLeadingDigit },
    error,
  };
}

/** Tolerance rule from foundations.md: strip trailing ': ' separator on ABDM codes. */
export function normalizeAbdmCode(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const cleaned = raw.trim().replace(/[:\s]+$/, "");
  return cleaned || null;
}

/** Parse error body safely without throwing on empty bodies or non-JSON responses. */
export function parseAbdmFailure(status: number, text: string, requestId: string): AbdmApiError {
  if (!text || !text.trim()) {
    return new AbdmApiError({
      status,
      code: status === 401 ? "900901" : null,
      message: `ABDM returned HTTP ${status} with an empty response body (REQUEST-ID: ${requestId}).`,
      requestId,
      rawBody: null,
    });
  }

  let parsed: unknown = null;
  try {
    parsed = JSON.parse(text);
  } catch {
    return new AbdmApiError({
      status,
      code: null,
      message: text.slice(0, 500),
      requestId,
      rawBody: text,
    });
  }

  const obj = (typeof parsed === "object" && parsed !== null ? parsed : {}) as Record<string, any>;
  const nestedError = typeof obj.error === "object" && obj.error !== null ? (obj.error as Record<string, any>) : null;
  const code =
    normalizeAbdmCode(nestedError?.code) ??
    normalizeAbdmCode(obj.code) ??
    normalizeAbdmCode(obj.errorCode) ??
    null;

  // ABDM returns field-level error maps like {"loginId":"LoginId is invalid"} or {"otpValue":"..."}
  const fieldErrors: Record<string, string> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (typeof v === "string" && !["code", "errorCode", "timestamp", "txnId"].includes(k)) {
      fieldErrors[k] = v;
    }
  }

  const message =
    (typeof nestedError?.message === "string" && nestedError.message) ||
    (typeof obj.message === "string" && obj.message) ||
    (typeof obj.error_description === "string" && obj.error_description) ||
    Object.values(fieldErrors)[0] ||
    `ABDM request failed with status ${status}`;

  return new AbdmApiError({
    status,
    code,
    message,
    requestId,
    rawBody: parsed,
    fieldErrors: Object.keys(fieldErrors).length ? fieldErrors : null,
  });
}

function spkiBytesFromPublicKey(rawKey: string): ArrayBuffer {
  const stripped = rawKey
    .replace(/-----BEGIN[^-]+-----/g, "")
    .replace(/-----END[^-]+-----/g, "")
    .replace(/\s+/g, "");
  const bin = atob(stripped);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes.buffer;
}

/**
 * Translates ABDM's published `encryptionAlgorithm` to Web Crypto RSA-OAEP parameters.
 * Per foundations.md: never fall back silently to an unrecognised default.
 */
export function resolveWebCryptoRsaAlgorithm(encryptionAlgorithm: string): { name: "RSA-OAEP"; hash: "SHA-1" | "SHA-256" } {
  const normalized = encryptionAlgorithm.trim().toUpperCase();
  if (normalized === "RSA/ECB/OAEPWITHSHA-1ANDMGF1PADDING") {
    return { name: "RSA-OAEP", hash: "SHA-1" };
  }
  if (normalized === "RSA/ECB/OAEPWITHSHA-256ANDMGF1PADDING") {
    return { name: "RSA-OAEP", hash: "SHA-256" };
  }
  throw new Error(`Unsupported ABDM encryptionAlgorithm: ${encryptionAlgorithm}`);
}

export async function encryptWithAbdmCertificate(plaintext: string, cert: Pick<AbdmCertificate, "publicKey" | "encryptionAlgorithm">): Promise<string> {
  if (!cert.encryptionAlgorithm) {
    throw new Error("ABDM certificate response missing encryptionAlgorithm");
  }
  const algo = resolveWebCryptoRsaAlgorithm(cert.encryptionAlgorithm);
  const spki = spkiBytesFromPublicKey(cert.publicKey);
  const key = await crypto.subtle.importKey("spki", spki, algo, false, ["encrypt"]);
  const cipher = await crypto.subtle.encrypt({ name: "RSA-OAEP" }, key, new TextEncoder().encode(plaintext));
  const bytes = new Uint8Array(cipher);
  let bin = "";
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin);
}

/** Obtains and caches gateway session bearer token before expiry. Never retries 401 in a loop. */
export async function getGatewayToken(env: Env, forceRefresh = false): Promise<{ token: string; requestId: string }> {
  const cfg = abdmConfig(env);
  if (!cfg.configured) {
    throw new AbdmApiError({
      status: 503 as number,
      code: "CONFIG_MISSING",
      message: "ABDM integration credentials (ABDM_CLIENT_ID / ABDM_CLIENT_SECRET) are not configured on the API Worker.",
      requestId: crypto.randomUUID(),
    });
  }

  const key = `${cfg.gatewayUrl}|${cfg.clientId}|${cfg.cmId}`;
  const now = Date.now();
  const cached = sessionCache.get(key);
  if (!forceRefresh && cached && now < cached.expiresAt) {
    return { token: cached.accessToken, requestId: "cached" };
  }

  const requestId = crypto.randomUUID();
  const res = await fetchImpl(`${cfg.gatewayUrl}/api/hiecm/gateway/v3/sessions`, {
    method: "POST",
    headers: {
      "REQUEST-ID": requestId,
      TIMESTAMP: abdmTimestamp(),
      "X-CM-ID": cfg.cmId,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      clientId: cfg.clientId,
      clientSecret: cfg.clientSecret,
      grantType: "client_credentials",
    }),
  });

  const text = await res.text();
  if (!res.ok) throw parseAbdmFailure(res.status, text, requestId);

  let data: Record<string, any> = {};
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    throw parseAbdmFailure(502, "Malformed gateway session JSON", requestId);
  }

  if (typeof data.accessToken !== "string" || !data.accessToken) {
    throw parseAbdmFailure(502, "Gateway session response missing accessToken", requestId);
  }

  const expiresInSec = typeof data.expiresIn === "number" && data.expiresIn > 0 ? data.expiresIn : 1200;
  const expiresAt = now + Math.max(30_000, expiresInSec * 1000 - SESSION_SAFETY_MARGIN_MS);
  sessionCache.set(key, { accessToken: data.accessToken, expiresAt });
  return { token: data.accessToken, requestId };
}

export async function abdmFetchJson<T = Record<string, any>>(
  env: Env,
  opts: {
    base?: "abha" | "gateway";
    path: string;
    method?: "GET" | "POST" | "PATCH";
    headers?: Record<string, string | undefined>;
    body?: unknown;
    operation: string;
    requireAuth?: boolean;
  },
): Promise<{ data: T; requestId: string; status: number }> {
  const cfg = abdmConfig(env);
  const baseUrl = opts.base === "gateway" ? cfg.gatewayUrl : cfg.abhaUrl;
  const url = `${baseUrl}${opts.path.startsWith("/") ? opts.path : `/${opts.path}`}`;

  const sendOnce = async (forceRefreshToken: boolean) => {
    const requestId = crypto.randomUUID();
    const hdrs: Record<string, string> = {
      "REQUEST-ID": requestId,
      TIMESTAMP: abdmTimestamp(),
    };
    if (opts.requireAuth !== false) {
      const gw = await getGatewayToken(env, forceRefreshToken);
      hdrs.Authorization = `Bearer ${gw.token}`;
    }
    if (opts.body !== undefined) hdrs["Content-Type"] = "application/json";
    for (const [k, v] of Object.entries(opts.headers ?? {})) {
      if (v) hdrs[k] = v;
    }

    const res = await fetchImpl(url, {
      method: opts.method ?? "POST",
      headers: hdrs,
      body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
    });

    const text = await res.text();
    return { res, text, requestId };
  };

  let attempt = await sendOnce(false);
  // Single controlled token refresh only on 401/900901/900902 when caller uses gateway auth (never loop).
  if (attempt.res.status === 401 && opts.requireAuth !== false && !opts.headers?.["X-token"] && !opts.headers?.["T-token"]) {
    attempt = await sendOnce(true);
  }

  if (!attempt.res.ok) {
    throw parseAbdmFailure(attempt.res.status, attempt.text, attempt.requestId);
  }

  if (!attempt.text || !attempt.text.trim()) {
    return { data: {} as T, requestId: attempt.requestId, status: attempt.res.status };
  }

  try {
    return { data: JSON.parse(attempt.text) as T, requestId: attempt.requestId, status: attempt.res.status };
  } catch {
    return { data: { message: attempt.text } as T, requestId: attempt.requestId, status: attempt.res.status };
  }
}

/** Fetches binary (PNG card/QR) or JSON transparently depending on Content-Type. */
export async function abdmFetchBinaryOrJson(
  env: Env,
  opts: {
    base?: "abha" | "gateway";
    path: string;
    headers?: Record<string, string | undefined>;
    operation: string;
  },
): Promise<{ contentType: string; base64?: string; json?: Record<string, any>; requestId: string }> {
  const cfg = abdmConfig(env);
  const baseUrl = opts.base === "gateway" ? cfg.gatewayUrl : cfg.abhaUrl;
  const url = `${baseUrl}${opts.path.startsWith("/") ? opts.path : `/${opts.path}`}`;
  const requestId = crypto.randomUUID();
  const gw = await getGatewayToken(env, false);

  const hdrs: Record<string, string> = {
    Authorization: `Bearer ${gw.token}`,
    "REQUEST-ID": requestId,
    TIMESTAMP: abdmTimestamp(),
  };
  for (const [k, v] of Object.entries(opts.headers ?? {})) {
    if (v) hdrs[k] = v;
  }

  const res = await fetchImpl(url, { method: "GET", headers: hdrs });
  const contentType = res.headers.get("content-type") || "application/octet-stream";

  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    throw parseAbdmFailure(res.status, errText, requestId);
  }

  if (contentType.includes("application/json")) {
    const text = await res.text().catch(() => "");
    const json = text ? (JSON.parse(text) as Record<string, any>) : {};
    return { contentType, json, requestId };
  }

  const buf = new Uint8Array(await res.arrayBuffer());
  let bin = "";
  for (let i = 0; i < buf.length; i++) bin += String.fromCharCode(buf[i]);
  return { contentType, base64: btoa(bin), requestId };
}

export async function getAbhaCertificate(env: Env, forceRefresh = false): Promise<AbdmCertificate> {
  const cfg = abdmConfig(env);
  const now = Date.now();
  const cached = certCache.get(cfg.abhaUrl);
  if (!forceRefresh && cached && now < cached.expiresAt) return cached;

  const { data } = await abdmFetchJson<{ publicKey?: string; encryptionAlgorithm?: string }>(env, {
    base: "abha",
    path: "/abha/api/v3/profile/public/certificate",
    method: "GET",
    operation: "get_public_certificate",
  });

  if (typeof data.publicKey !== "string" || !data.publicKey || typeof data.encryptionAlgorithm !== "string" || !data.encryptionAlgorithm) {
    throw new Error("ABDM certificate endpoint returned an incomplete publicKey / encryptionAlgorithm payload");
  }

  const cert: AbdmCertificate = {
    publicKey: data.publicKey,
    encryptionAlgorithm: data.encryptionAlgorithm,
    fetchedAt: now,
    expiresAt: now + CERT_TTL_MS,
  };
  certCache.set(cfg.abhaUrl, cert);
  return cert;
}

export async function encryptForAbdm(env: Env, plaintext: string): Promise<string> {
  const cert = await getAbhaCertificate(env);
  return encryptWithAbdmCertificate(plaintext, cert);
}

/** Parses offline ABHA QR code content (JSON object or colon/newline key-value text). */
export function parseAbhaQrPayload(raw: string): Record<string, unknown> | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith("{")) {
    try {
      const obj = JSON.parse(trimmed) as Record<string, unknown>;
      const rawNumber = String(obj.hidn ?? obj.ABHANumber ?? obj.abhaNumber ?? obj.healthIdNumber ?? "");
      const abhaNumber = formatAbhaNumber(rawNumber) ?? (rawNumber || null);
      const abhaAddress = String(obj.hid ?? obj.phrAddress ?? obj.abhaAddress ?? obj.preferredAbhaAddress ?? "") || null;
      const genderRaw = String(obj.gender ?? "").trim().toUpperCase();
      const gender =
        genderRaw === "M" || genderRaw === "MALE"
          ? "male"
          : genderRaw === "F" || genderRaw === "FEMALE"
            ? "female"
            : genderRaw === "O" || genderRaw === "OTHER"
              ? "other"
              : null;

      let dob: string | null = null;
      if (typeof obj.dob === "string" && obj.dob.trim()) {
        const d = obj.dob.trim();
        const ddmm = d.match(/^(\d{2})[-/](\d{2})[-/](\d{4})$/);
        const yyyy = d.match(/^(\d{4})-(\d{2})-(\d{2})$/);
        dob = ddmm ? `${ddmm[3]}-${ddmm[2]}-${ddmm[1]}` : yyyy ? d : null;
      }

      return {
        source: "abha_qr",
        abhaNumber,
        abhaAddress,
        name: typeof obj.name === "string" ? obj.name.trim() : null,
        gender,
        dob,
        mobile: normalizeMobile10(String(obj.mobile ?? "")) ?? (typeof obj.mobile === "string" ? obj.mobile : null),
        address: typeof obj.address === "string" ? obj.address.trim() : null,
        state: String(obj["state name"] ?? obj.stateName ?? obj.state ?? "") || null,
        district: String(obj["district name"] ?? obj.districtName ?? obj.district ?? "") || null,
        pincode: String(obj.pincode ?? obj.pinCode ?? "") || null,
      };
    } catch {
      return null;
    }
  }
  return null;
}
