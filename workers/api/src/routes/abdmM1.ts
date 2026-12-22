import { Hono } from "hono/tiny";
import {
  AbdmApiError,
  abdmConfig,
  abdmFetchBinaryOrJson,
  abdmFetchJson,
  encryptForAbdm,
  formatAbhaNumber,
  maskTail,
  normalizeAadhaar,
  normalizeMobile10,
  parseAbhaQrPayload,
  validateAbhaAddress,
} from "../abdmClient";
import {
  ABHA_TERMS_AND_CONDITIONS,
  type ConsentSubmission,
  type SealedAbdmSession,
  buildConsentDeclarations,
  checkAbhaPatientMatch,
  generatePatientUhid,
  normalizeAbhaProfile,
  processInboundPatientShare,
  recordM1Txn,
  sealHandle,
  unsealHandle,
  validateAadhaarConsent,
} from "../abdmM1Service";
import { requireUser } from "../auth";
import type { AppVars, DbUser, Env } from "../env";
import { fail, iso } from "../http";
import { readJson } from "../validate";
import { profileOut } from "./profile";

type App = Hono<{ Bindings: Env; Variables: AppVars }>;

const OTP_RE = /^\d{6}$/;
const COUNTER_ID_RE = /^[A-Za-z0-9]{1,20}$/;
const MAX_OTP_RESENDS = 2;
const RESEND_LIMIT_MSG = "Maximum OTP resend attempts reached. Please try again after 30 mins";

function handleAbdmError(c: any, userId: string | null, operation: string, err: unknown, txnId?: string | null) {
  if (err instanceof AbdmApiError) {
    void recordM1Txn(c.var.query, userId, {
      requestId: err.requestId,
      txnId: txnId ?? null,
      operation,
      httpStatus: err.status,
      errorCode: err.code,
      detail: err.message.slice(0, 300),
    });
    const status = err.status >= 400 && err.status < 600 ? err.status : 502;
    const isNotFound = err.code === "ABDM-1114" || err.code === "ABDM-1211";
    const alreadyExists =
      err.status === 409 ||
      /already exist/i.test(err.message);
    return c.json(
      {
        detail: err.message,
        abdmCode: err.code,
        requestId: err.requestId,
        fieldErrors: err.fieldErrors,
        notFound: isNotFound,
        alreadyExists,
      },
      status as any,
    );
  }
  const msg = err instanceof Error ? err.message : "ABDM request failed";
  return c.json({ detail: msg }, 502);
}

/** Public ABDM Gateway callback mounted at `/api/v3/hip/patient/share` (outside `/api/v1/*`). */
export const hipPatientShare = new Hono<{ Bindings: Env; Variables: AppVars }>();

hipPatientShare.post("/", async (c) => {
  const requestId = c.req.header("REQUEST-ID") ?? c.req.header("request-id") ?? crypto.randomUUID();
  const hipIdHeader = c.req.header("X-HIP-ID") ?? c.req.header("x-hip-id") ?? null;
  const body = await c.req.json().catch(() => null);
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return c.json({ detail: "Invalid Share Profile JSON payload" }, 400);
  }

  const work = processInboundPatientShare(c.env, c.var.query, { requestId, hipIdHeader }, body as Record<string, any>);
  let hasCtx = false;
  try {
    c.executionCtx.waitUntil(work.then(() => undefined, () => undefined));
    hasCtx = true;
  } catch {
    hasCtx = false;
  }

  if (hasCtx) {
    return c.json({ status: "acknowledged", requestId }, 200);
  }
  const result = await work;
  return c.json({ status: "acknowledged", requestId, ...result }, 200);
});

export const abdmM1: App = new Hono<{ Bindings: Env; Variables: AppVars }>();
abdmM1.use("*", requireUser);

abdmM1.get("/config", (c) => {
  const cfg = abdmConfig(c.env);
  const u = c.var.user!;
  return c.json({
    configured: cfg.configured,
    entityType: cfg.entityType,
    cmId: cfg.cmId,
    phrWebUrl: cfg.phrWebUrl,
    hipId: cfg.hipId || null,
    benefitName: cfg.benefitName || null,
    defaultSuffix: cfg.cmId === "sbx" ? "@sbx" : "@abdm",
    consent: {
      code: "abha-enrollment",
      version: "1.4",
      termsAndConditions: ABHA_TERMS_AND_CONDITIONS,
      declarations: buildConsentDeclarations(cfg.entityType),
      workerName: u.full_name || u.username || u.email,
      beneficiaryName: u.full_name || u.username || "",
    },
  });
});

// ── 1. Create ABHA by Aadhaar OTP (CRT_ABHA_101..116) ────────────────────────
abdmM1.post("/enrol/aadhaar/otp", async (c) => {
  const b = await readJson(c.req.raw);
  const u = c.var.user!;
  if (b.method !== undefined && b.method !== "aadhaar") {
    return c.json(
      { detail: "ABHA creation is restricted to Aadhaar KYC routes to prevent duplicate non-KYC ABHA numbers." },
      400,
    );
  }

  const isResend = b.isResend === true;
  const resendCount = typeof b.resendCount === "number" ? b.resendCount : 0;
  if (isResend && resendCount >= MAX_OTP_RESENDS) {
    return c.json({ detail: RESEND_LIMIT_MSG }, 429);
  }

  let aadhaar: string | null = null;
  let txnId: string | undefined;
  if (isResend) {
    if (typeof b.txnId !== "string" || !b.txnId.trim()) fail(400, "txnId is required to resend OTP.");
    const sealed = await unsealHandle<{ aadhaar: string }>(c.env, u.id, "aadhaar_enrol", b.idHandle);
    aadhaar = sealed.aadhaar;
    txnId = b.txnId.trim();
  } else {
    const consentErr = validateAadhaarConsent(b.consent as ConsentSubmission | undefined);
    if (consentErr) return c.json({ detail: consentErr }, 400);
    if (typeof b.enrolIdHandle === "string" && b.enrolIdHandle.trim()) {
      const sealed = await unsealHandle<{ aadhaar: string }>(c.env, u.id, "aadhaar_enrol", b.enrolIdHandle);
      aadhaar = sealed.aadhaar;
    } else {
      aadhaar = typeof b.aadhaar === "string" ? normalizeAadhaar(b.aadhaar) : null;
      if (!aadhaar) {
        return c.json({ detail: "Aadhaar Number is not valid", code: "INVALID_AADHAAR" }, 400);
      }
    }
  }

  try {
    const encryptedAadhaar = await encryptForAbdm(c.env, aadhaar);
    const payload: Record<string, unknown> = {
      scope: ["abha-enrol"],
      loginHint: "aadhaar",
      loginId: encryptedAadhaar,
      otpSystem: "aadhaar",
    };
    if (txnId) payload.txnId = txnId;

    const resp = await abdmFetchJson(c.env, {
      base: "abha",
      path: "/abha/api/v3/enrollment/request/otp",
      method: "POST",
      body: payload,
      operation: "enrol_request_aadhaar_otp",
    });

    const returnedTxn = String(resp.data.txnId ?? txnId ?? "");
    await recordM1Txn(c.var.query, u.id, {
      requestId: resp.requestId,
      txnId: returnedTxn,
      operation: "enrol_request_aadhaar_otp",
      httpStatus: resp.status,
      detail: `masked=${maskTail(aadhaar)}`,
    });

    const idHandle = await sealHandle(c.env, u.id, "aadhaar_enrol", { aadhaar }, 1800);
    return c.json({
      txnId: returnedTxn,
      message: String(resp.data.message ?? "OTP sent to Aadhaar linked mobile number."),
      maskedAadhaar: maskTail(aadhaar),
      idHandle,
      requestId: resp.requestId,
    });
  } catch (e) {
    return handleAbdmError(c, u.id, "enrol_request_aadhaar_otp", e, txnId);
  }
});

abdmM1.post("/enrol/aadhaar/verify", async (c) => {
  const b = await readJson(c.req.raw);
  const u = c.var.user!;
  const txnId = typeof b.txnId === "string" ? b.txnId.trim() : "";
  const otp = typeof b.otp === "string" ? b.otp.trim() : "";
  const mobile = typeof b.mobile === "string" ? normalizeMobile10(b.mobile) : null;

  if (!txnId) fail(400, "txnId is required.");
  if (!OTP_RE.test(otp)) fail(400, "OTP must be 6 digits.");
  if (!mobile) return c.json({ detail: "Please enter a valid mobile number." }, 400);
  const consentErr = validateAadhaarConsent(b.consent as ConsentSubmission | undefined);
  if (consentErr) return c.json({ detail: consentErr }, 400);

  const cfg = abdmConfig(c.env);
  try {
    const encryptedOtp = await encryptForAbdm(c.env, otp);
    const resp = await abdmFetchJson(c.env, {
      base: "abha",
      path: "/abha/api/v3/enrollment/enrol/byAadhaar",
      method: "POST",
      headers: cfg.benefitName ? { BENEFIT_NAME: cfg.benefitName } : undefined,
      body: {
        authData: {
          authMethods: ["otp"],
          otp: {
            txnId,
            otpValue: encryptedOtp,
            mobile,
          },
        },
        consent: {
          code: "abha-enrollment",
          version: "1.4",
        },
      },
      operation: "enrol_by_aadhaar",
    });

    const d = resp.data;
    const isNew = d.isNew !== false;
    const profRaw = (d.ABHAProfile ?? d.profile ?? {}) as Record<string, any>;
    const normalized = normalizeAbhaProfile(profRaw);
    const tokens = (d.tokens ?? {}) as Record<string, any>;
    const xToken = typeof tokens.token === "string" ? tokens.token : typeof d.token === "string" ? d.token : "";
    const rToken = typeof tokens.refreshToken === "string" ? tokens.refreshToken : typeof d.refreshToken === "string" ? d.refreshToken : "";

    const consentLog = {
      code: "abha-enrollment",
      version: "1.4",
      agreedAt: new Date().toISOString(),
      agreedByUserId: u.id,
      workerName: u.full_name || u.username || u.email,
      beneficiaryName: normalized.name || u.full_name || "",
      language: typeof (b.consent as any)?.language === "string" ? (b.consent as any).language : "en",
      txnId: String(d.txnId ?? txnId),
    };
    await c.var.query("UPDATE users SET abha_consent_log = $2::jsonb, updated_at = now() WHERE id = $1", [
      u.id,
      JSON.stringify(consentLog),
    ]).catch(() => undefined);

    const abhaProfileMobileDigits = normalized.mobile ? normalized.mobile.replace(/\D/g, "") : "";
    const needsMobileVerification =
      abhaProfileMobileDigits.length >= 4 && !mobile.endsWith(abhaProfileMobileDigits.slice(-4));

    const abdmSession = xToken
      ? await sealHandle(c.env, u.id, "abdm_session", {
          xToken,
          rToken: rToken || undefined,
          isPhr: false,
          txnId: String(d.txnId ?? txnId),
          abhaNumber: normalized.abhaNumber,
          abhaAddress: normalized.abhaAddress,
        } satisfies SealedAbdmSession)
      : null;

    const existingMatch = await checkAbhaPatientMatch(c.var.query, u.id, {
      abhaNumber: normalized.abhaNumber,
      name: normalized.name,
      mobile: normalized.mobile ?? mobile,
      gender: normalized.gender,
      dob: normalized.dob,
    });

    await recordM1Txn(c.var.query, u.id, {
      requestId: resp.requestId,
      txnId: String(d.txnId ?? txnId),
      operation: "enrol_by_aadhaar",
      httpStatus: resp.status,
      detail: `isNew=${isNew} abha=${normalized.abhaNumber ? maskTail(normalized.abhaNumber) : "none"}`,
    });

    return c.json({
      txnId: String(d.txnId ?? txnId),
      isNew,
      message: String(d.message ?? (isNew ? "Account created successfully" : "This account already exist")),
      profile: normalized,
      needsMobileVerification,
      abdmSession,
      existingMatch,
      requestId: resp.requestId,
    });
  } catch (e) {
    return handleAbdmError(c, u.id, "enrol_by_aadhaar", e, txnId);
  }
});

abdmM1.post("/enrol/mobile/otp", async (c) => {
  const b = await readJson(c.req.raw);
  const u = c.var.user!;
  const txnId = typeof b.txnId === "string" ? b.txnId.trim() : "";
  const isResend = b.isResend === true;
  const resendCount = typeof b.resendCount === "number" ? b.resendCount : 0;
  if (!txnId) fail(400, "txnId is required.");
  if (isResend && resendCount >= MAX_OTP_RESENDS) {
    return c.json({ detail: RESEND_LIMIT_MSG }, 429);
  }

  let mobile: string | null = null;
  if (isResend) {
    const sealed = await unsealHandle<{ mobile: string }>(c.env, u.id, "enrol_mobile", b.idHandle);
    mobile = sealed.mobile;
  } else {
    mobile = typeof b.mobile === "string" ? normalizeMobile10(b.mobile) : null;
    if (!mobile) return c.json({ detail: "Please enter a valid mobile number." }, 400);
  }

  try {
    const encryptedMobile = await encryptForAbdm(c.env, mobile);
    const resp = await abdmFetchJson(c.env, {
      base: "abha",
      path: "/abha/api/v3/enrollment/request/otp",
      method: "POST",
      body: {
        txnId,
        scope: ["abha-enrol", "mobile-verify"],
        loginHint: "mobile",
        loginId: encryptedMobile,
        otpSystem: "abdm",
      },
      operation: "enrol_request_mobile_otp",
    });

    const idHandle = await sealHandle(c.env, u.id, "enrol_mobile", { mobile }, 1800);
    return c.json({
      txnId: String(resp.data.txnId ?? txnId),
      message: String(resp.data.message ?? "OTP sent to mobile number."),
      idHandle,
      requestId: resp.requestId,
    });
  } catch (e) {
    return handleAbdmError(c, u.id, "enrol_request_mobile_otp", e, txnId);
  }
});

abdmM1.post("/enrol/mobile/verify", async (c) => {
  const b = await readJson(c.req.raw);
  const u = c.var.user!;
  const txnId = typeof b.txnId === "string" ? b.txnId.trim() : "";
  const otp = typeof b.otp === "string" ? b.otp.trim() : "";
  if (!txnId) fail(400, "txnId is required.");
  if (!OTP_RE.test(otp)) fail(400, "OTP must be 6 digits.");

  try {
    const encryptedOtp = await encryptForAbdm(c.env, otp);
    const resp = await abdmFetchJson(c.env, {
      base: "abha",
      path: "/abha/api/v3/enrollment/auth/byAbdm",
      method: "POST",
      body: {
        scope: ["abha-enrol", "mobile-verify"],
        authData: {
          authMethods: ["otp"],
          otp: { txnId, otpValue: encryptedOtp },
        },
      },
      operation: "enrol_verify_mobile_otp",
    });
    return c.json({
      txnId: String(resp.data.txnId ?? txnId),
      authResult: resp.data.authResult ?? "success",
      message: String(resp.data.message ?? "Mobile verified successfully"),
      requestId: resp.requestId,
    });
  } catch (e) {
    return handleAbdmError(c, u.id, "enrol_verify_mobile_otp", e, txnId);
  }
});

abdmM1.get("/enrol/suggestions", async (c) => {
  const u = c.var.user!;
  const txnId = (c.req.query("txnId") ?? "").trim();
  if (!txnId) fail(400, "txnId query parameter is required.");

  try {
    const resp = await abdmFetchJson<{ abhaAddressList?: string[]; suggestions?: string[] }>(c.env, {
      base: "abha",
      path: "/abha/api/v3/enrollment/enrol/suggestion",
      method: "GET",
      headers: { TRANSACTION_ID: txnId },
      operation: "enrol_get_suggestions",
    });
    const list = Array.isArray(resp.data.abhaAddressList)
      ? resp.data.abhaAddressList
      : Array.isArray(resp.data.suggestions)
        ? resp.data.suggestions
        : [];
    return c.json({ txnId, suggestions: list, requestId: resp.requestId });
  } catch (e) {
    return handleAbdmError(c, u.id, "enrol_get_suggestions", e, txnId);
  }
});

abdmM1.post("/enrol/abha-address", async (c) => {
  const b = await readJson(c.req.raw);
  const u = c.var.user!;
  const txnId = typeof b.txnId === "string" ? b.txnId.trim() : "";
  const rawAddr = typeof b.abhaAddress === "string" ? b.abhaAddress.trim() : "";
  const fromSuggestion = b.fromSuggestion === true;
  if (!txnId) fail(400, "txnId is required.");
  if (!rawAddr) fail(400, "ABHA address is required.");

  const cfg = abdmConfig(c.env);
  const defaultSuffix = cfg.cmId === "sbx" ? "@sbx" : "@abdm";
  const check = validateAbhaAddress(rawAddr, defaultSuffix);
  if (!fromSuggestion && !check.valid) {
    return c.json({ detail: check.error || "Invalid ABHA address.", rules: check.rules }, 400);
  }

  try {
    const resp = await abdmFetchJson(c.env, {
      base: "abha",
      path: "/abha/api/v3/enrollment/enrol/abha-address",
      method: "POST",
      body: {
        txnId,
        abhaAddress: check.localPart,
        preferred: 1,
      },
      operation: "enrol_create_abha_address",
    });
    return c.json({
      txnId: String(resp.data.txnId ?? txnId),
      healthIdNumber: formatAbhaNumber(String(resp.data.healthIdNumber ?? "")) ?? resp.data.healthIdNumber ?? null,
      preferredAbhaAddress: String(resp.data.preferredAbhaAddress ?? check.fullAddress),
      requestId: resp.requestId,
    });
  } catch (e) {
    return handleAbdmError(c, u.id, "enrol_create_abha_address", e, txnId);
  }
});

// ── 2–5. Verify / Login & Find Forgotten ABHA ─────────────────────────────────
abdmM1.post("/login/aadhaar/otp", async (c) => {
  const b = await readJson(c.req.raw);
  const u = c.var.user!;
  const isResend = b.isResend === true;
  const resendCount = typeof b.resendCount === "number" ? b.resendCount : 0;
  if (isResend && resendCount >= MAX_OTP_RESENDS) {
    return c.json({ detail: RESEND_LIMIT_MSG }, 429);
  }

  let aadhaar: string | null = null;
  let txnId: string | undefined;
  if (isResend) {
    if (typeof b.txnId !== "string" || !b.txnId.trim()) fail(400, "txnId is required to resend OTP.");
    aadhaar = (await unsealHandle<{ aadhaar: string }>(c.env, u.id, "login_aadhaar", b.idHandle)).aadhaar;
    txnId = b.txnId.trim();
  } else {
    aadhaar = typeof b.aadhaar === "string" ? normalizeAadhaar(b.aadhaar) : null;
    if (!aadhaar) {
      return c.json({ detail: "Aadhaar Number is not valid", code: "INVALID_AADHAAR" }, 400);
    }
  }

  try {
    const encryptedAadhaar = await encryptForAbdm(c.env, aadhaar);
    const body: Record<string, unknown> = {
      scope: ["abha-login", "aadhaar-verify"],
      loginHint: "aadhaar",
      loginId: encryptedAadhaar,
      otpSystem: "aadhaar",
    };
    if (txnId) body.txnId = txnId;

    const resp = await abdmFetchJson(c.env, {
      base: "abha",
      path: "/abha/api/v3/profile/login/request/otp",
      method: "POST",
      body,
      operation: "login_request_aadhaar_otp",
    });

    const idHandle = await sealHandle(c.env, u.id, "login_aadhaar", { aadhaar }, 1800);
    // Carried so ABDM-1114 ("No ABHA user registered") hands off into Create ABHA without re-entering Aadhaar.
    const enrolIdHandle = await sealHandle(c.env, u.id, "aadhaar_enrol", { aadhaar }, 1800);
    return c.json({
      txnId: String(resp.data.txnId ?? txnId ?? ""),
      message: String(resp.data.message ?? "OTP sent to Aadhaar linked mobile number."),
      maskedAadhaar: maskTail(aadhaar),
      idHandle,
      enrolIdHandle,
      requestId: resp.requestId,
    });
  } catch (e) {
    return handleAbdmError(c, u.id, "login_request_aadhaar_otp", e, txnId);
  }
});

abdmM1.post("/login/abha-number/otp", async (c) => {
  const b = await readJson(c.req.raw);
  const u = c.var.user!;
  const otpSystem = b.otpSystem === "aadhaar" ? "aadhaar" : b.otpSystem === "abdm" ? "abdm" : null;
  if (!otpSystem) fail(400, "otpSystem must be 'aadhaar' or 'abdm'.");
  const isResend = b.isResend === true;
  const resendCount = typeof b.resendCount === "number" ? b.resendCount : 0;
  if (isResend && resendCount >= MAX_OTP_RESENDS) {
    return c.json({ detail: RESEND_LIMIT_MSG }, 429);
  }

  let abhaNumber: string | null = null;
  let txnId: string | undefined;
  if (isResend) {
    if (typeof b.txnId !== "string" || !b.txnId.trim()) fail(400, "txnId is required to resend OTP.");
    abhaNumber = (await unsealHandle<{ abhaNumber: string }>(c.env, u.id, "login_abha_num", b.idHandle)).abhaNumber;
    txnId = b.txnId.trim();
  } else {
    abhaNumber = typeof b.abhaNumber === "string" ? formatAbhaNumber(b.abhaNumber) : null;
    if (!abhaNumber) {
      return c.json({ detail: "ABHA Number must be 14 digits (XX-XXXX-XXXX-XXXX)." }, 400);
    }
  }

  try {
    const encryptedAbha = await encryptForAbdm(c.env, abhaNumber);
    const body: Record<string, unknown> = {
      scope: ["abha-login", otpSystem === "aadhaar" ? "aadhaar-verify" : "mobile-verify"],
      loginHint: "abha-number",
      loginId: encryptedAbha,
      otpSystem,
    };
    if (txnId) body.txnId = txnId;

    const resp = await abdmFetchJson(c.env, {
      base: "abha",
      path: "/abha/api/v3/profile/login/request/otp",
      method: "POST",
      body,
      operation: `login_request_abha_number_${otpSystem}_otp`,
    });

    const idHandle = await sealHandle(c.env, u.id, "login_abha_num", { abhaNumber }, 1800);
    return c.json({
      txnId: String(resp.data.txnId ?? txnId ?? ""),
      message: String(resp.data.message ?? "OTP sent."),
      idHandle,
      requestId: resp.requestId,
    });
  } catch (e) {
    return handleAbdmError(c, u.id, `login_request_abha_number_${otpSystem}_otp`, e, txnId);
  }
});

abdmM1.post("/find-mobile/search", async (c) => {
  const b = await readJson(c.req.raw);
  const u = c.var.user!;
  const mobile = typeof b.mobile === "string" ? normalizeMobile10(b.mobile) : null;
  if (!mobile) {
    return c.json({ detail: "Please enter a valid mobile number." }, 400);
  }

  try {
    const encryptedMobile = await encryptForAbdm(c.env, mobile);
    const resp = await abdmFetchJson<any>(c.env, {
      base: "abha",
      path: "/abha/api/v3/profile/account/abha/search",
      method: "POST",
      body: {
        scope: ["search-abha"],
        mobile: encryptedMobile,
      },
      operation: "find_abha_mobile_search",
    });

    // Response may be top-level array `[{ txnId, ABHA: [...] }]` OR object `{ txnId, ABHA: [...] }`
    const first = Array.isArray(resp.data) ? resp.data[0] ?? {} : resp.data ?? {};
    const searchTxnId = typeof first.txnId === "string" ? first.txnId : "";
    const accountsRaw = Array.isArray(first.ABHA) ? first.ABHA : Array.isArray(first.accounts) ? first.accounts : [];

    if (!accountsRaw.length) {
      return c.json(
        {
          notFound: true,
          detail: "ABHA details not found. We did not find any ABHA number linked to this mobile number. Please use an ABHA-linked mobile number.",
          requestId: resp.requestId,
        },
        404,
      );
    }

    const accounts = await Promise.all(
      accountsRaw.map(async (item: Record<string, any>) => {
        const indexVal = item.index != null ? String(item.index) : "0";
        const indexHandle = await sealHandle(c.env, u.id, "find_mobile_index", {
          index: indexVal,
          searchTxnId,
          abhaNumber: item.ABHANumber ?? null,
        });
        return {
          index: indexVal,
          abhaNumber: item.ABHANumber ?? null,
          preferredAbhaAddress: item.preferredAbhaAddress ?? item.abhaAddress ?? null,
          name: item.name ?? null,
          gender: item.gender ?? null,
          status: item.status ?? null,
          kycVerified: Boolean(item.kycVerified),
          indexHandle,
        };
      }),
    );

    return c.json({ txnId: searchTxnId, accounts, requestId: resp.requestId });
  } catch (e) {
    if (e instanceof AbdmApiError && e.code === "ABDM-1114") {
      return c.json(
        {
          notFound: true,
          abdmCode: "ABDM-1114",
          detail: "ABHA details not found. We did not find any ABHA number linked to this mobile number. Please use an ABHA-linked mobile number.",
          requestId: e.requestId,
        },
        404,
      );
    }
    return handleAbdmError(c, u.id, "find_abha_mobile_search", e);
  }
});

abdmM1.post("/find-mobile/otp", async (c) => {
  const b = await readJson(c.req.raw);
  const u = c.var.user!;
  const isResend = b.isResend === true;
  const resendCount = typeof b.resendCount === "number" ? b.resendCount : 0;
  if (isResend && resendCount >= MAX_OTP_RESENDS) {
    return c.json({ detail: RESEND_LIMIT_MSG }, 429);
  }

  let index = "";
  let searchTxnId = "";
  if (b.indexHandle) {
    const sealed = await unsealHandle<{ index: string; searchTxnId: string }>(c.env, u.id, "find_mobile_index", b.indexHandle);
    index = sealed.index;
    searchTxnId = typeof b.txnId === "string" && b.txnId.trim() ? b.txnId.trim() : sealed.searchTxnId;
  } else {
    index = b.index != null ? String(b.index) : "";
    searchTxnId = typeof b.searchTxnId === "string" ? b.searchTxnId.trim() : "";
  }
  if (!index || !searchTxnId) fail(400, "Selected account index and searchTxnId are required.");

  try {
    const encryptedIndex = await encryptForAbdm(c.env, index);
    const resp = await abdmFetchJson(c.env, {
      base: "abha",
      path: "/abha/api/v3/profile/login/request/otp",
      method: "POST",
      body: {
        scope: ["abha-login", "search-abha", "mobile-verify"],
        loginHint: "index",
        loginId: encryptedIndex,
        otpSystem: "abdm",
        txnId: searchTxnId,
      },
      operation: "find_abha_mobile_request_otp",
    });

    const idHandle = await sealHandle(c.env, u.id, "find_mobile_index", {
      index,
      searchTxnId: String(resp.data.txnId ?? searchTxnId),
    });
    return c.json({
      txnId: String(resp.data.txnId ?? searchTxnId),
      message: String(resp.data.message ?? "OTP sent to communication mobile number."),
      idHandle,
      requestId: resp.requestId,
    });
  } catch (e) {
    return handleAbdmError(c, u.id, "find_abha_mobile_request_otp", e, searchTxnId);
  }
});

abdmM1.post("/login/verify", async (c) => {
  const b = await readJson(c.req.raw);
  const u = c.var.user!;
  const flow = String(b.flow ?? "");
  const authMethod = b.authMethod === "aadhaar" ? "aadhaar" : "abdm";
  const txnId = typeof b.txnId === "string" ? b.txnId.trim() : "";
  const otp = typeof b.otp === "string" ? b.otp.trim() : "";

  if (!["aadhaar", "abha-number", "find-mobile"].includes(flow)) fail(400, "Unsupported login flow.");
  if (!txnId) fail(400, "txnId is required.");
  if (!OTP_RE.test(otp)) fail(400, "OTP must be 6 digits.");

  const scope =
    flow === "aadhaar" || (flow === "abha-number" && authMethod === "aadhaar")
      ? ["abha-login", "aadhaar-verify"]
      : ["abha-login", "mobile-verify"];

  try {
    const encryptedOtp = await encryptForAbdm(c.env, otp);
    const resp = await abdmFetchJson(c.env, {
      base: "abha",
      path: "/abha/api/v3/profile/login/verify",
      method: "POST",
      body: {
        scope,
        authData: {
          authMethods: ["otp"],
          otp: { txnId, otpValue: encryptedOtp },
        },
      },
      operation: `login_verify_${flow}`,
    });

    const d = resp.data;
    const accountsRaw = Array.isArray(d.accounts) ? (d.accounts as Record<string, any>[]) : [];
    const accounts = accountsRaw.map(normalizeAbhaProfile);
    const token = typeof d.token === "string" ? d.token : "";
    const refreshToken = typeof d.refreshToken === "string" ? d.refreshToken : "";

    // Branch on refreshToken presence, never on accounts.length (foundations.md).
    const hasFinalToken = Boolean(refreshToken);
    const selectedProfile = accounts[0] ?? null;

    const abdmSession = token
      ? await sealHandle(c.env, u.id, "abdm_session", {
          xToken: hasFinalToken ? token : undefined,
          rToken: hasFinalToken ? refreshToken : undefined,
          tToken: hasFinalToken ? undefined : token,
          isPhr: false,
          txnId: String(d.txnId ?? txnId),
          abhaNumber: selectedProfile?.abhaNumber ?? null,
          abhaAddress: selectedProfile?.abhaAddress ?? null,
        } satisfies SealedAbdmSession)
      : null;

    const existingMatch = selectedProfile
      ? await checkAbhaPatientMatch(c.var.query, u.id, {
          abhaNumber: selectedProfile.abhaNumber,
          name: selectedProfile.name,
          mobile: selectedProfile.mobile,
          gender: selectedProfile.gender,
          dob: selectedProfile.dob,
        })
      : { status: "no_match", message: null, existingRecord: null };

    return c.json({
      txnId: String(d.txnId ?? txnId),
      authResult: d.authResult ?? "success",
      message: String(d.message ?? "OTP verified successfully"),
      needsAccountSelection: Boolean(token && !hasFinalToken),
      accounts,
      profile: selectedProfile,
      abdmSession,
      existingMatch,
      requestId: resp.requestId,
    });
  } catch (e) {
    return handleAbdmError(c, u.id, `login_verify_${flow}`, e, txnId);
  }
});

abdmM1.post("/login/verify-user", async (c) => {
  const b = await readJson(c.req.raw);
  const u = c.var.user!;
  const session = await unsealHandle<SealedAbdmSession>(c.env, u.id, "abdm_session", b.abdmSession);
  if (!session.tToken) fail(400, "This session already holds a user X-token and does not need account selection.");

  const abhaNumber = typeof b.abhaNumber === "string" ? formatAbhaNumber(b.abhaNumber) : null;
  const txnId = typeof b.txnId === "string" && b.txnId.trim() ? b.txnId.trim() : session.txnId ?? "";
  if (!abhaNumber || !txnId) fail(400, "Valid ABHANumber and txnId are required.");

  try {
    const encryptedAbha = await encryptForAbdm(c.env, abhaNumber);
    const resp = await abdmFetchJson(c.env, {
      base: "abha",
      path: "/abha/api/v3/profile/login/verify/user",
      method: "POST",
      headers: { "T-token": `Bearer ${session.tToken}` },
      body: { txnId, ABHANumber: encryptedAbha },
      operation: "login_verify_user",
    });

    const d = resp.data;
    const xToken = typeof d.token === "string" ? d.token : "";
    const rToken = typeof d.refreshToken === "string" ? d.refreshToken : "";
    if (!xToken) fail(502, "ABDM verify/user response missing X-token.");

    const abdmSession = await sealHandle(c.env, u.id, "abdm_session", {
      xToken,
      rToken: rToken || undefined,
      isPhr: false,
      txnId: String(d.txnId ?? txnId),
      abhaNumber,
    } satisfies SealedAbdmSession);

    const profResp = await abdmFetchJson(c.env, {
      base: "abha",
      path: "/abha/api/v3/profile/account",
      method: "GET",
      headers: { "X-token": `Bearer ${xToken}` },
      operation: "get_profile_after_verify_user",
    });
    const normalized = normalizeAbhaProfile(profResp.data);
    const existingMatch = await checkAbhaPatientMatch(c.var.query, u.id, {
      abhaNumber: normalized.abhaNumber ?? abhaNumber,
      name: normalized.name,
      mobile: normalized.mobile,
      gender: normalized.gender,
      dob: normalized.dob,
    });

    return c.json({
      txnId: String(d.txnId ?? txnId),
      profile: normalized,
      abdmSession,
      existingMatch,
      requestId: resp.requestId,
    });
  } catch (e) {
    return handleAbdmError(c, u.id, "login_verify_user", e, txnId);
  }
});

// ── ABHA Address Login (/phr/web/login/abha/* — VRFY_ABHA_102, VRFY_ABHA_202) ─
abdmM1.post("/login/abha-address/search", async (c) => {
  const b = await readJson(c.req.raw);
  const u = c.var.user!;
  const abhaAddress = typeof b.abhaAddress === "string" ? b.abhaAddress.trim() : "";
  if (!abhaAddress || !abhaAddress.includes("@")) {
    return c.json({ detail: "Please enter a valid ABHA address (e.g. name@sbx)." }, 400);
  }

  try {
    const resp = await abdmFetchJson(c.env, {
      base: "abha",
      path: "/abha/api/v3/phr/web/login/abha/search",
      method: "POST",
      body: { abhaAddress },
      operation: "phr_search_abha_address",
    });
    const methods = Array.isArray(resp.data.authMethods) ? resp.data.authMethods : [];
    return c.json({ abhaAddress, authMethods: methods, data: resp.data, requestId: resp.requestId });
  } catch (e) {
    return handleAbdmError(c, u.id, "phr_search_abha_address", e);
  }
});

abdmM1.post("/login/abha-address/otp", async (c) => {
  const b = await readJson(c.req.raw);
  const u = c.var.user!;
  const otpSystem = b.otpSystem === "aadhaar" ? "aadhaar" : b.otpSystem === "abdm" ? "abdm" : null;
  if (!otpSystem) fail(400, "otpSystem must be 'aadhaar' or 'abdm'.");
  const isResend = b.isResend === true;
  const resendCount = typeof b.resendCount === "number" ? b.resendCount : 0;
  if (isResend && resendCount >= MAX_OTP_RESENDS) {
    return c.json({ detail: RESEND_LIMIT_MSG }, 429);
  }

  let abhaAddress = "";
  let txnId: string | undefined;
  if (isResend) {
    if (typeof b.txnId !== "string" || !b.txnId.trim()) fail(400, "txnId is required to resend OTP.");
    abhaAddress = (await unsealHandle<{ abhaAddress: string }>(c.env, u.id, "login_abha_addr", b.idHandle)).abhaAddress;
    txnId = b.txnId.trim();
  } else {
    abhaAddress = typeof b.abhaAddress === "string" ? b.abhaAddress.trim() : "";
    if (!abhaAddress) fail(400, "ABHA address is required.");
  }

  try {
    const encryptedAddr = await encryptForAbdm(c.env, abhaAddress);
    const resp = await abdmFetchJson(c.env, {
      base: "abha",
      path: "/abha/api/v3/phr/web/login/abha/request/otp",
      method: "POST",
      body: {
        scope: ["abha-address-login", otpSystem === "aadhaar" ? "aadhaar-verify" : "mobile-verify"],
        loginHint: "abha-address",
        loginId: encryptedAddr,
        otpSystem,
        ...(txnId ? { txnId } : {}),
      },
      operation: `phr_request_otp_${otpSystem}`,
    });

    const idHandle = await sealHandle(c.env, u.id, "login_abha_addr", { abhaAddress }, 1800);
    return c.json({
      txnId: String(resp.data.txnId ?? txnId ?? ""),
      message: String(resp.data.message ?? "OTP sent."),
      idHandle,
      requestId: resp.requestId,
    });
  } catch (e) {
    return handleAbdmError(c, u.id, `phr_request_otp_${otpSystem}`, e, txnId);
  }
});

abdmM1.post("/login/abha-address/verify", async (c) => {
  const b = await readJson(c.req.raw);
  const u = c.var.user!;
  const otpSystem = b.otpSystem === "aadhaar" ? "aadhaar" : "abdm";
  const txnId = typeof b.txnId === "string" ? b.txnId.trim() : "";
  const otp = typeof b.otp === "string" ? b.otp.trim() : "";
  if (!txnId) fail(400, "txnId is required.");
  if (!OTP_RE.test(otp)) fail(400, "OTP must be 6 digits.");

  try {
    const encryptedOtp = await encryptForAbdm(c.env, otp);
    const verifyResp = await abdmFetchJson(c.env, {
      base: "abha",
      path: "/abha/api/v3/phr/web/login/abha/verify",
      method: "POST",
      body: {
        scope: ["abha-address-login", otpSystem === "aadhaar" ? "aadhaar-verify" : "mobile-verify"],
        authData: {
          authMethods: ["otp"],
          otp: { txnId, otpValue: encryptedOtp },
        },
      },
      operation: `phr_verify_${otpSystem}`,
    });

    const vd = verifyResp.data;
    const xToken = String(vd.token ?? vd.jwtToken ?? vd.accessToken ?? "");
    const rToken = typeof vd.refreshToken === "string" ? vd.refreshToken : "";
    if (!xToken) fail(502, "ABHA address verification succeeded without returning a profile token.");

    const profResp = await abdmFetchJson(c.env, {
      base: "abha",
      path: "/abha/api/v3/phr/web/login/profile/abha-profile",
      method: "GET",
      headers: { "X-token": `Bearer ${xToken}` },
      operation: "phr_get_profile",
    });

    const normalized = normalizeAbhaProfile(profResp.data);
    const abdmSession = await sealHandle(c.env, u.id, "abdm_session", {
      xToken,
      rToken: rToken || undefined,
      isPhr: true,
      txnId: String(vd.txnId ?? txnId),
      abhaNumber: normalized.abhaNumber,
      abhaAddress: normalized.abhaAddress,
    } satisfies SealedAbdmSession);

    const existingMatch = await checkAbhaPatientMatch(c.var.query, u.id, {
      abhaNumber: normalized.abhaNumber,
      name: normalized.name,
      mobile: normalized.mobile,
      gender: normalized.gender,
      dob: normalized.dob,
    });

    return c.json({
      txnId: String(vd.txnId ?? txnId),
      authResult: vd.authResult ?? "success",
      message: String(vd.message ?? "OTP verified successfully"),
      profile: normalized,
      abdmSession,
      existingMatch,
      requestId: verifyResp.requestId,
    });
  } catch (e) {
    return handleAbdmError(c, u.id, `phr_verify_${otpSystem}`, e, txnId);
  }
});

// ── Profile, Card, QR & Mobile Update ─────────────────────────────────────────
abdmM1.post("/profile", async (c) => {
  const b = await readJson(c.req.raw);
  const u = c.var.user!;
  const session = await unsealHandle<SealedAbdmSession>(c.env, u.id, "abdm_session", b.abdmSession);
  if (!session.xToken) fail(400, "Please complete account selection before loading profile.");

  try {
    const path = session.isPhr ? "/abha/api/v3/phr/web/login/profile/abha-profile" : "/abha/api/v3/profile/account";
    const resp = await abdmFetchJson(c.env, {
      base: "abha",
      path,
      method: "GET",
      headers: { "X-token": `Bearer ${session.xToken}` },
      operation: "get_abha_profile",
    });
    return c.json({ profile: normalizeAbhaProfile(resp.data), requestId: resp.requestId });
  } catch (e) {
    return handleAbdmError(c, u.id, "get_abha_profile", e, session.txnId);
  }
});

abdmM1.post("/profile/card", async (c) => {
  const b = await readJson(c.req.raw);
  const u = c.var.user!;
  const session = await unsealHandle<SealedAbdmSession>(c.env, u.id, "abdm_session", b.abdmSession);
  if (!session.xToken) fail(400, "User X-token is missing.");

  const path = session.isPhr
    ? "/abha/api/v3/phr/web/login/profile/abha/phr-card"
    : b.download === true
      ? "/abha/api/v3/profile/account/download-abha-card"
      : "/abha/api/v3/profile/account/abha-card";

  try {
    const res = await abdmFetchBinaryOrJson(c.env, {
      base: "abha",
      path,
      headers: { "X-token": `Bearer ${session.xToken}` },
      operation: "get_abha_card",
    });
    return c.json(res);
  } catch (e) {
    if (e instanceof AbdmApiError && (e.status === 400 || e.status === 422 || /kyc/i.test(e.message))) {
      return c.json(
        {
          nonKycBlocked: true,
          detail: "Non-KYC ABHA addresses cannot download an ABHA card until KYC verification is completed.",
          abdmMessage: e.message,
          abdmCode: e.code,
          requestId: e.requestId,
        },
        422,
      );
    }
    return handleAbdmError(c, u.id, "get_abha_card", e, session.txnId);
  }
});

abdmM1.post("/profile/qr", async (c) => {
  const b = await readJson(c.req.raw);
  const u = c.var.user!;
  const session = await unsealHandle<SealedAbdmSession>(c.env, u.id, "abdm_session", b.abdmSession);
  if (!session.xToken) fail(400, "User X-token is missing.");

  const path = session.isPhr
    ? "/abha/api/v3/phr/web/login/profile/abha/qr-code"
    : "/abha/api/v3/profile/account/qrCode";

  try {
    const res = await abdmFetchBinaryOrJson(c.env, {
      base: "abha",
      path,
      headers: { "X-token": `Bearer ${session.xToken}` },
      operation: "get_abha_qr",
    });
    return c.json(res);
  } catch (e) {
    return handleAbdmError(c, u.id, "get_abha_qr", e, session.txnId);
  }
});

abdmM1.post("/profile/mobile/otp", async (c) => {
  const b = await readJson(c.req.raw);
  const u = c.var.user!;
  const session = await unsealHandle<SealedAbdmSession>(c.env, u.id, "abdm_session", b.abdmSession);
  if (!session.xToken) fail(400, "Sign in with ABHA number first to update the ABHA mobile.");

  const isResend = b.isResend === true;
  const resendCount = typeof b.resendCount === "number" ? b.resendCount : 0;
  if (isResend && resendCount >= MAX_OTP_RESENDS) {
    return c.json({ detail: RESEND_LIMIT_MSG }, 429);
  }

  let mobile: string | null = null;
  if (isResend) {
    mobile = (await unsealHandle<{ mobile: string }>(c.env, u.id, "update_mobile", b.idHandle)).mobile;
  } else {
    mobile = typeof b.mobile === "string" ? normalizeMobile10(b.mobile) : null;
    if (!mobile) return c.json({ detail: "Please enter a valid mobile number." }, 400);
  }

  try {
    const encryptedMobile = await encryptForAbdm(c.env, mobile);
    const resp = await abdmFetchJson(c.env, {
      base: "abha",
      path: "/abha/api/v3/profile/account/request/otp",
      method: "POST",
      headers: { "X-token": `Bearer ${session.xToken}` },
      body: {
        scope: ["abha-profile", "mobile-verify"],
        loginHint: "mobile",
        loginId: encryptedMobile,
        otpSystem: "abdm",
        ...(isResend && typeof b.txnId === "string" && b.txnId.trim() ? { txnId: b.txnId.trim() } : {}),
      },
      operation: "update_mobile_request_otp",
    });

    const idHandle = await sealHandle(c.env, u.id, "update_mobile", { mobile }, 1800);
    return c.json({
      txnId: String(resp.data.txnId ?? b.txnId ?? ""),
      message: String(resp.data.message ?? "OTP sent to mobile number."),
      idHandle,
      requestId: resp.requestId,
    });
  } catch (e) {
    return handleAbdmError(c, u.id, "update_mobile_request_otp", e, session.txnId);
  }
});

abdmM1.post("/profile/mobile/verify", async (c) => {
  const b = await readJson(c.req.raw);
  const u = c.var.user!;
  const session = await unsealHandle<SealedAbdmSession>(c.env, u.id, "abdm_session", b.abdmSession);
  if (!session.xToken) fail(400, "User X-token is missing.");

  const txnId = typeof b.txnId === "string" ? b.txnId.trim() : "";
  const otp = typeof b.otp === "string" ? b.otp.trim() : "";
  if (!txnId) fail(400, "txnId is required.");
  if (!OTP_RE.test(otp)) fail(400, "OTP must be 6 digits.");

  try {
    const encryptedOtp = await encryptForAbdm(c.env, otp);
    const verifyResp = await abdmFetchJson(c.env, {
      base: "abha",
      path: "/abha/api/v3/profile/account/verify",
      method: "POST",
      headers: { "X-token": `Bearer ${session.xToken}` },
      body: {
        scope: ["abha-profile", "mobile-verify"],
        authData: {
          authMethods: ["otp"],
          otp: { txnId, otpValue: encryptedOtp },
        },
      },
      operation: "update_mobile_verify_otp",
    });

    // PROF_ABHA_601: re-read profile immediately after verification so screen reflects ABHA's stored mobile
    const profResp = await abdmFetchJson(c.env, {
      base: "abha",
      path: "/abha/api/v3/profile/account",
      method: "GET",
      headers: { "X-token": `Bearer ${session.xToken}` },
      operation: "get_profile_after_mobile_update",
    });

    return c.json({
      txnId: String(verifyResp.data.txnId ?? txnId),
      authResult: verifyResp.data.authResult ?? "success",
      message: String(verifyResp.data.message ?? "Mobile Number linked successfully"),
      profile: normalizeAbhaProfile(profResp.data),
      requestId: verifyResp.requestId,
    });
  } catch (e) {
    return handleAbdmError(c, u.id, "update_mobile_verify_otp", e, txnId);
  }
});

// ── Optional QR Parse (VRFY_ABHA_501) + Patient Match & Link ──────────────────
abdmM1.post("/qr/parse", async (c) => {
  const b = await readJson(c.req.raw);
  const u = c.var.user!;
  const raw = typeof b.qrPayload === "string" ? b.qrPayload : "";
  const parsed = parseAbhaQrPayload(raw);
  if (!parsed) {
    return c.json({ detail: "Could not read an ABHA QR JSON payload from that input." }, 400);
  }
  const existingMatch = await checkAbhaPatientMatch(c.var.query, u.id, {
    abhaNumber: typeof parsed.abhaNumber === "string" ? parsed.abhaNumber : null,
    name: typeof parsed.name === "string" ? parsed.name : null,
    mobile: typeof parsed.mobile === "string" ? parsed.mobile : null,
    gender: typeof parsed.gender === "string" ? parsed.gender : null,
    dob: typeof parsed.dob === "string" ? parsed.dob : null,
  });
  return c.json({ profile: parsed, existingMatch });
});

abdmM1.post("/patient/match", async (c) => {
  const b = await readJson(c.req.raw);
  const u = c.var.user!;
  const match = await checkAbhaPatientMatch(c.var.query, u.id, {
    abhaNumber: typeof b.abhaNumber === "string" ? b.abhaNumber : null,
    name: typeof b.name === "string" ? b.name : null,
    mobile: typeof b.mobile === "string" ? b.mobile : null,
    gender: typeof b.gender === "string" ? b.gender : null,
    dob: typeof b.dob === "string" ? b.dob : null,
  });
  return c.json(match);
});

abdmM1.post("/patient/link", async (c) => {
  const b = await readJson(c.req.raw);
  const u = c.var.user!;
  const abhaNumberRaw = typeof b.abhaNumber === "string" ? b.abhaNumber.trim() : "";
  const abhaNumber = formatAbhaNumber(abhaNumberRaw) ?? (abhaNumberRaw || null);
  const abhaAddress = typeof b.abhaAddress === "string" ? b.abhaAddress.trim() : null;
  if (!abhaNumber) fail(400, "A verified 14-digit ABHA Number is required to link.");

  // TAGGING_UNIQUEPATIENTID_UNIQUEABHANUMBER: enforce 1:1 ABHA number -> patient ID
  const conflict = await c.var.query("SELECT * FROM users WHERE abha_number = $1 AND id <> $2 LIMIT 1", [abhaNumber, u.id]);
  if (conflict.length) {
    return c.json(
      {
        conflict: true,
        detail: "This ABHA profile is already linked to HMIS Beneficiary ID.",
        existingRecord: {
          id: conflict[0].id,
          patient_uhid: conflict[0].patient_uhid ?? null,
          full_name: conflict[0].full_name ?? null,
          phone: conflict[0].phone ?? null,
          date_of_birth: iso(conflict[0].date_of_birth)?.slice(0, 10) ?? null,
          gender: conflict[0].gender ?? null,
          abha_number: conflict[0].abha_number ?? null,
          abha_address: conflict[0].abha_address ?? null,
        },
      },
      409,
    );
  }

  const patientUhid = u.patient_uhid || generatePatientUhid(u.id);
  const kycVerified = Boolean(b.kycVerified);
  const fullName = typeof b.fullName === "string" && b.fullName.trim() ? b.fullName.trim().slice(0, 200) : u.full_name;
  const phone = typeof b.phone === "string" ? b.phone.trim() || null : u.phone ?? null;
  const dob = typeof b.dob === "string" && /^\d{4}-\d{2}-\d{2}$/.test(b.dob) ? b.dob : null;
  const gender = typeof b.gender === "string" && ["female", "male", "non_binary", "other", "prefer_not_to_say"].includes(b.gender)
    ? b.gender
    : u.gender ?? null;

  const addressText = typeof b.addressText === "string" ? b.addressText.trim() || null : null;
  const state = typeof b.state === "string" ? b.state.trim() || null : null;
  const district = typeof b.district === "string" ? b.district.trim() || null : null;
  const city = typeof b.city === "string" ? b.city.trim() || null : null;
  const pincode = typeof b.pincode === "string" ? b.pincode.trim() || null : null;
  const provenance = b.provenance && typeof b.provenance === "object" ? b.provenance : {};

  // Confirmation saves to MediCare's patient record only; never writes desk edits back to ABDM.
  const rows = await c.var.query(
    `UPDATE users SET
       patient_uhid = COALESCE(patient_uhid, $2),
       abha_number = $3,
       abha_address = COALESCE($4, abha_address),
       abha_kyc_verified = $5,
       full_name = COALESCE($6, full_name),
       phone = COALESCE($7, phone),
       date_of_birth = COALESCE($8::date, date_of_birth),
       gender = COALESCE($9, gender),
       abha_address_text = $10,
       abha_state = $11,
       abha_district = $12,
       abha_city = $13,
       abha_pincode = $14,
       abha_linked_at = COALESCE(abha_linked_at, now()),
       abha_profile_json = $15::jsonb,
       updated_at = now()
     WHERE id = $1
     RETURNING *`,
    [
      u.id,
      patientUhid,
      abhaNumber,
      abhaAddress,
      kycVerified,
      fullName,
      phone,
      dob,
      gender,
      addressText,
      state,
      district,
      city,
      pincode,
      JSON.stringify({ provenance, linkedVia: b.source ?? "m1", syncedAt: new Date().toISOString() }),
    ],
  );

  return c.json({
    linked: true,
    patient_uhid: (rows[0] as DbUser).patient_uhid,
    profile: profileOut(rows[0] as DbUser),
  });
});

// ── Scan and Share Counter Routes (SHARE_PATIENT_PROFILE_701, 702) ─────────────
abdmM1.get("/scan-share/qr", (c) => {
  const cfg = abdmConfig(c.env);
  const counterId = (c.req.query("counterId") ?? "OPD1").trim();
  if (!COUNTER_ID_RE.test(counterId)) {
    return c.json({ detail: "counterId must be 1 to 20 alphanumeric characters." }, 400);
  }
  const hipId = (c.req.query("hipId") ?? cfg.hipId ?? "MEDICARE-HIP-PENDING").trim();
  const shareUrl = `${cfg.phrWebUrl}/share-profile?hip-id=${encodeURIComponent(hipId)}&counter-id=${encodeURIComponent(counterId)}`;
  return c.json({
    url: shareUrl,
    hipId: cfg.hipId || null,
    hipIdInQr: hipId,
    hipIdConfigured: Boolean(cfg.hipId),
    counterId,
  });
});

abdmM1.get("/scan-share/events", async (c) => {
  const rows = await c.var.query(
    `SELECT e.*,
            mu.patient_uhid AS matched_uhid, mu.full_name AS matched_name, mu.abha_address AS matched_abha_address,
            cu.patient_uhid AS candidate_uhid, cu.full_name AS candidate_name, cu.phone AS candidate_phone, cu.abha_number AS candidate_abha_number
       FROM abdm_share_events e
       LEFT JOIN users mu ON mu.id = e.matched_user_id
       LEFT JOIN users cu ON cu.id = e.candidate_user_id
      ORDER BY e.updated_at DESC
      LIMIT 50`,
  );
  return c.json({ events: rows });
});

abdmM1.post("/scan-share/events/:id/confirm", async (c) => {
  const id = c.req.param("id");
  const b = await readJson(c.req.raw);
  const decision = b.decision === "link_existing" ? "link_existing" : b.decision === "create_new" ? "create_new" : null;
  if (!decision) fail(400, "decision must be 'link_existing' or 'create_new'.");

  const evRows = await c.var.query("SELECT * FROM abdm_share_events WHERE id = $1 LIMIT 1", [id]);
  const ev = evRows[0];
  if (!ev) fail(404, "Scan & Share event not found.");

  if (decision === "link_existing") {
    if (!ev.candidate_user_id) fail(400, "No candidate patient record attached to this share event.");
    await c.var.query(
      `UPDATE users SET abha_number = COALESCE(abha_number, $2), abha_address = COALESCE($3, abha_address),
              abha_kyc_verified = true, updated_at = now()
        WHERE id = $1`,
      [ev.candidate_user_id, ev.abha_number, ev.abha_address],
    );
    await c.var.query(
      "UPDATE abdm_share_events SET matched_user_id = $2, match_status = 'matched_existing', updated_at = now() WHERE id = $1",
      [id, ev.candidate_user_id],
    );
    return c.json({ ok: true, matchStatus: "matched_existing", matchedUserId: ev.candidate_user_id });
  }

  const sp = (ev.shared_profile ?? {}) as Record<string, any>;
  const newId = crypto.randomUUID();
  const uhid = generatePatientUhid(newId);
  const short = newId.replace(/-/g, "").slice(0, 12);
  await c.var.query(
    `INSERT INTO users (
       id, email, username, hashed_password, full_name, is_active, is_superuser, is_guest,
       phone, gender, patient_uhid, abha_number, abha_address, abha_kyc_verified, abha_address_text, abha_linked_at, updated_at
     ) VALUES ($1,$2,$3,'*',$4,true,false,false,$5,$6,$7,$8,$9,true,$10,now(),now())`,
    [
      newId,
      `abha-${short}@counter.medicuslabs.invalid`,
      `abha_${short}`,
      ev.patient_name ?? sp.name ?? "Patient",
      ev.patient_phone ?? null,
      ev.patient_gender ?? null,
      uhid,
      ev.abha_number ?? null,
      ev.abha_address ?? null,
      sp.address ?? null,
    ],
  );
  await c.var.query(
    "UPDATE abdm_share_events SET matched_user_id = $2, match_status = 'new_registered', updated_at = now() WHERE id = $1",
    [id, newId],
  );
  return c.json({ ok: true, matchStatus: "new_registered", matchedUserId: newId, patientUhid: uhid });
});

abdmM1.post("/scan-share/events/:id/close", async (c) => {
  const id = c.req.param("id");
  const rows = await c.var.query(
    "UPDATE abdm_share_events SET queue_status = 'closed', updated_at = now() WHERE id = $1 RETURNING id, queue_status",
    [id],
  );
  if (!rows.length) fail(404, "Scan & Share event not found.");
  return c.json(rows[0]);
});
