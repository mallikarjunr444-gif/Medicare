import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/app";
import { createAccessToken } from "../src/auth";
import type { Env } from "../src/env";
import {
  clearAbdmCachesForTests,
  normalizeAadhaar,
  formatAbhaNumber,
  parseAbdmFailure,
  resolveWebCryptoRsaAlgorithm,
  setAbdmFetchForTests,
  validateAbhaAddress,
} from "../src/abdmClient";
import { buildConsentDeclarations, validateAadhaarConsent } from "../src/abdmM1Service";

const env: Env = {
  DATABASE_URL: "unused",
  JWT_SECRET_KEY: "test-secret-test-secret-test-secret-123456",
  ENVIRONMENT: "test",
  CORS_ORIGINS: "https://app.example.web.app",
  AUTH_COOKIE_NAME: "access_token",
  AUTH_COOKIE_SECURE: "false",
  AUTH_COOKIE_SAMESITE: "lax",
  JWT_EXPIRATION_HOURS: "24",
  GUEST_ACCOUNTS_ENABLED: "true",
  ABDM_GATEWAY_URL: "https://dev.abdm.gov.in",
  ABDM_ABHA_URL: "https://abhasbx.abdm.gov.in",
  ABDM_PHR_WEB_URL: "https://phrsbx.abdm.gov.in",
  ABDM_CM_ID: "sbx",
  ABDM_CLIENT_ID: "sbx-client-id",
  ABDM_CLIENT_SECRET: "sbx-client-secret",
  ABDM_HIP_ID: "IN-HIP-TEST-001",
  ABDM_ENTITY_TYPE: "private",
};

let db: PGlite;
let app: ReturnType<typeof createApp>;
let userToken: string;
let userId: string;
let rsaPair: CryptoKeyPair;
let abdmCalls: { url: string; headers: Record<string, string>; body: any }[] = [];
let onShareReplies: any[] = [];

async function authUser(email: string) {
  const id = crypto.randomUUID();
  const uname = email.split("@")[0].replace(/[^A-Za-z0-9]/g, "") + id.slice(0, 4);
  await db.query(
    `INSERT INTO users (id, email, username, hashed_password, full_name, is_active, is_superuser, is_guest)
     VALUES ($1,$2,$3,'*', 'Test User', true, false, false)`,
    [id, email, uname],
  );
  const tok = await createAccessToken(env, id);
  return { id, tok };
}

beforeAll(async () => {
  db = new PGlite({ extensions: { pgcrypto } });
  await db.exec("CREATE EXTENSION IF NOT EXISTS pgcrypto;");
  await db.exec(readFileSync(new URL("./schema.sql", import.meta.url), "utf8"));
  await db.exec(readFileSync(new URL("../migrations/003_account_protection.sql", import.meta.url), "utf8"));
  await db.exec(readFileSync(new URL("../migrations/015_abdm_m1.sql", import.meta.url), "utf8"));
  app = createApp(() => async (text, params = []) => (await db.query(text, params as any[])).rows as any[]);
  const u = await authUser("patient1@example.com");
  userId = u.id;
  userToken = u.tok;

  rsaPair = (await crypto.subtle.generateKey(
    { name: "RSA-OAEP", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-1" },
    true,
    ["encrypt", "decrypt"],
  )) as CryptoKeyPair;
});

beforeEach(async () => {
  clearAbdmCachesForTests();
  abdmCalls = [];
  onShareReplies = [];
  const spki = new Uint8Array(await crypto.subtle.exportKey("spki", rsaPair.publicKey));
  let b64 = "";
  for (const byte of spki) b64 += String.fromCharCode(byte);
  const pubB64 = btoa(b64);

  setAbdmFetchForTests(async (input, init) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
    const hdrs = Object.fromEntries(new Headers(init?.headers).entries());
    const parsedBody = typeof init?.body === "string" ? JSON.parse(init.body) : null;
    abdmCalls.push({ url, headers: hdrs, body: parsedBody });

    if (url.endsWith("/api/hiecm/gateway/v3/sessions")) {
      return new Response(JSON.stringify({ accessToken: "gw-token-1", expiresIn: 1200 }), { status: 200 });
    }
    if (url.endsWith("/abha/api/v3/profile/public/certificate")) {
      return new Response(
        JSON.stringify({ publicKey: pubB64, encryptionAlgorithm: "RSA/ECB/OAEPWithSHA-1AndMGF1Padding" }),
        { status: 200 },
      );
    }
    if (url.endsWith("/abha/api/v3/enrollment/request/otp")) {
      return new Response(
        JSON.stringify({ txnId: parsedBody?.txnId || "txn-enrol-1", message: "OTP sent to Aadhaar linked mobile ending with ******4321" }),
        { status: 200 },
      );
    }
    if (url.endsWith("/abha/api/v3/enrollment/enrol/byAadhaar")) {
      return new Response(
        JSON.stringify({
          isNew: false,
          txnId: "txn-enrol-1",
          message: "This account already exist",
          tokens: { token: "x-user-tok", refreshToken: "r-user-tok", expiresIn: 1800 },
          ABHAProfile: {
            ABHANumber: "91-1234-5678-9012",
            phrAddress: ["patient.test@sbx"],
            name: "Asha Kumar",
            gender: "F",
            dob: "14-05-1992",
            mobile: "******4321",
            kycVerified: true,
          },
        }),
        { status: 200 },
      );
    }
    if (url.endsWith("/abha/api/v3/profile/account/abha/search")) {
      return new Response(
        JSON.stringify([{
          txnId: "search-txn-1",
          ABHA: [
            { index: "0", ABHANumber: "91-1111-2222-3333", name: "First Member", preferredAbhaAddress: "first@sbx" },
            { index: "1", ABHANumber: "91-4444-5555-6666", name: "Second Member", preferredAbhaAddress: "second@sbx" },
          ],
        }]),
        { status: 200 },
      );
    }
    if (url.endsWith("/api/hiecm/patient-share/v3/on-share")) {
      onShareReplies.push({ url, hdrs, body: parsedBody });
      return new Response(null, { status: 202 });
    }
    return new Response(JSON.stringify({ error: { code: "ABDM-1001: ", message: "Unexpected endpoint in test" } }), { status: 404 });
  });
});

const callApi = (path: string, body?: unknown, method = "POST") =>
  app.request(path, {
    method,
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${userToken}`,
      origin: "https://app.example.web.app",
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  }, env);

describe("ABDM M1 pure validators & consent contract", () => {
  it("enforces strict Aadhaar, ABHA dashed format, and ABHA address rules", () => {
    expect(normalizeAadhaar("12345")).toBeNull();
    expect(normalizeAadhaar("1234abcd9012")).toBeNull();
    expect(normalizeAadhaar("1234 5678 9012")).toBe("123456789012");
    expect(formatAbhaNumber("91123456789012")).toBe("91-1234-5678-9012");
    expect(validateAbhaAddress("9876543210", "@sbx").valid).toBe(false);
    expect(validateAbhaAddress(".john.doe", "@sbx").valid).toBe(false);
    expect(validateAbhaAddress("asha.kumar", "@sbx").valid).toBe(true);
  });

  it("refuses unrecognised encryption algorithms and parses trailing-colon error codes", () => {
    expect(resolveWebCryptoRsaAlgorithm("RSA/ECB/OAEPWithSHA-1AndMGF1Padding").hash).toBe("SHA-1");
    expect(() => resolveWebCryptoRsaAlgorithm("RSA/ECB/PKCS1Padding")).toThrow();
    const err = parseAbdmFailure(404, JSON.stringify({ error: { code: "ABDM-1114: ", message: "User not found." } }), "req-1");
    expect(err.code).toBe("ABDM-1114");
  });

  it("omits the word 'government' from consent declarations for private entities (CRT_ABHA_102)", () => {
    const decls = buildConsentDeclarations("private");
    expect(decls.every((d) => !d.text.toLowerCase().includes("government"))).toBe(true);
    expect(decls.find((d) => d.id === "otherDocumentOnly")?.defaultChecked).toBe(false);
    expect(validateAadhaarConsent({ agreedTerms: false })).toBeTruthy();
  });
});

describe("ABDM M1 API routes & Scan & Share", () => {
  const validConsent = {
    agreedTerms: true,
    declarations: {
      shareAadhaar: true,
      otherDocumentOnly: false,
      linkRecords: true,
      shareWithProviders: true,
      anonymizationUse: true,
    },
    workerConfirmed: true,
    beneficiaryConfirmed: true,
  };

  it("rejects invalid Aadhaar locally without calling ABDM (CRT_ABHA_104) and limits resends to 2 (CRT_ABHA_106)", async () => {
    const bad = await callApi("/api/v1/abdm/m1/enrol/aadhaar/otp", { aadhaar: "12345", consent: validConsent });
    expect(bad.status).toBe(400);
    expect((await bad.json()).detail).toBe("Aadhaar Number is not valid");
    expect(abdmCalls.length).toBe(0);

    const ok = await callApi("/api/v1/abdm/m1/enrol/aadhaar/otp", { aadhaar: "123456789012", consent: validConsent });
    expect(ok.status).toBe(200);
    const data = await ok.json();
    expect(data.txnId).toBe("txn-enrol-1");

    const blocked = await callApi("/api/v1/abdm/m1/enrol/aadhaar/otp", {
      isResend: true,
      resendCount: 2,
      txnId: "txn-enrol-1",
      idHandle: data.idHandle,
    });
    expect(blocked.status).toBe(429);
    expect((await blocked.json()).detail).toBe("Maximum OTP resend attempts reached. Please try again after 30 mins");
  });

  it("treats isNew=false as existing account success and skips comms OTP when mobile matches (CRT_ABHA_108)", async () => {
    const res = await callApi("/api/v1/abdm/m1/enrol/aadhaar/verify", {
      txnId: "txn-enrol-1",
      otp: "123456",
      mobile: "9876544321",
      consent: validConsent,
    });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.isNew).toBe(false);
    expect(body.needsMobileVerification).toBe(false);
    expect(body.profile.abhaNumber).toBe("91-1234-5678-9012");
  });

  it("lists multiple accounts on Find by Mobile without triggering OTP early (VRFY_ABHA_301, 302)", async () => {
    const invalid = await callApi("/api/v1/abdm/m1/find-mobile/search", { mobile: "9999" });
    expect(invalid.status).toBe(400);
    expect((await invalid.json()).detail).toBe("Please enter a valid mobile number.");

    const ok = await callApi("/api/v1/abdm/m1/find-mobile/search", { mobile: "9876543210" });
    expect(ok.status).toBe(200);
    const body = await ok.json();
    expect(body.accounts).toHaveLength(2);
    expect(abdmCalls.some((c) => c.url.includes("/login/request/otp"))).toBe(false);
  });

  it("enforces 1 ABHA number per MediCare patient record (TAGGING_UNIQUEPATIENTID_UNIQUEABHANUMBER)", async () => {
    const first = await callApi("/api/v1/abdm/m1/patient/link", {
      abhaNumber: "91-9999-8888-7777",
      abhaAddress: "asha@sbx",
      kycVerified: true,
      fullName: "Asha",
    });
    expect(first.status).toBe(200);

    const u2 = await authUser("patient2@example.com");
    const dup = await app.request(
      "/api/v1/abdm/m1/patient/link",
      {
        method: "POST",
        headers: {
          "content-type": "application/json",
          authorization: `Bearer ${u2.tok}`,
          origin: "https://app.example.web.app",
        },
        body: JSON.stringify({
          abhaNumber: "91999988887777",
          abhaAddress: "asha@sbx",
          kycVerified: true,
        }),
      },
      env,
    );
    expect(dup.status).toBe(409);
    expect((await dup.json()).detail).toBe("This ABHA profile is already linked to HMIS Beneficiary ID.");
  });

  it("auto-registers Scan & Share, sends on-share 202, and deduplicates returning/same-counter scans (SHARE_PATIENT_PROFILE_701/702)", async () => {
    const shareBody = {
      intent: "PROFILE_SHARE",
      metaData: { hipId: "IN-HIP-TEST-001", context: "OPD1" },
      profile: {
        patient: {
          abhaNumber: "91-7777-6666-5555",
          abhaAddress: "ravi1@sbx",
          name: "Ravi Shankar",
          gender: "M",
          yearOfBirth: 1988,
          phoneNumber: "9888001122",
        },
      },
    };

    const s1 = await app.request("/api/v3/hip/patient/share", {
      method: "POST",
      headers: { "content-type": "application/json", "REQUEST-ID": "req-share-1", "X-HIP-ID": "IN-HIP-TEST-001" },
      body: JSON.stringify(shareBody),
    }, env);
    expect(s1.status).toBe(200);
    const r1 = await s1.json();
    expect(r1.matchStatus).toBe("new_registered");
    expect(onShareReplies).toHaveLength(1);
    expect(onShareReplies[0].body.response.requestId).toBe("req-share-1");

    // Re-scan same counter while active queue entry exists -> reuses single queue row
    const s2 = await app.request("/api/v3/hip/patient/share", {
      method: "POST",
      headers: { "content-type": "application/json", "REQUEST-ID": "req-share-2" },
      body: JSON.stringify(shareBody),
    }, env);
    expect(s2.status).toBe(200);
    const r2 = await s2.json();
    expect(r2.matchStatus).toBe("reused_queue");
    expect(r2.eventId).toBe(r1.eventId);

    // Different counter -> creates new queue entry for same patient
    const s3 = await app.request("/api/v3/hip/patient/share", {
      method: "POST",
      headers: { "content-type": "application/json", "REQUEST-ID": "req-share-3" },
      body: JSON.stringify({ ...shareBody, metaData: { hipId: "IN-HIP-TEST-001", context: "OPD2" } }),
    }, env);
    expect(s3.status).toBe(200);
    const r3 = await s3.json();
    expect(r3.eventId).not.toBe(r1.eventId);
    expect(r3.matchedUserId).toBe(r1.matchedUserId);
  });
});
