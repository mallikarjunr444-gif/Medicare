import { createHash, generateKeyPairSync, randomBytes, sign } from "node:crypto";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";
import { beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../src/app";
import type { Env } from "../src/env";

const ORIGIN = "https://app.example.web.app";
const env: Env = {
  DATABASE_URL: "unused", JWT_SECRET_KEY: "test-secret-test-secret-test-secret-123456", ENVIRONMENT: "test", CORS_ORIGINS: ORIGIN,
  AUTH_COOKIE_NAME: "access_token", AUTH_COOKIE_SECURE: "false", AUTH_COOKIE_SAMESITE: "lax", JWT_EXPIRATION_HOURS: "24",
  GUEST_ACCOUNTS_ENABLED: "true",
};
let db: PGlite;
let app: ReturnType<typeof createApp>;
beforeAll(async () => {
  db = new PGlite({ extensions: { pgcrypto } });
  await db.exec("CREATE EXTENSION IF NOT EXISTS pgcrypto;");
  const sql = (p: string) => db.exec(readFileSync(new URL(p, import.meta.url), "utf8"));
  await sql("./schema.sql");
  await sql("../migrations/003_account_protection.sql");
  await sql("../migrations/006_passkeys.sql");
  app = createApp(() => async (text, params = []) => (await db.query(text, params as any[])).rows as any[]);
});

const post = (path: string, body: unknown, token?: string, method = "POST", origin = ORIGIN) =>
  app.request(`/api/v1/${path}`, {
    method,
    headers: { "content-type": "application/json", origin, ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify(body),
  }, env);

// ── a software authenticator: what Touch ID / Windows Hello do, with attestation "none" ──
const sha = (b: Buffer | string) => createHash("sha256").update(b).digest();
const bstr = (b: Buffer) => Buffer.concat([b.length < 24 ? Buffer.from([0x40 | b.length]) : b.length < 256 ? Buffer.from([0x58, b.length]) : Buffer.from([0x59, b.length >> 8, b.length & 255]), b]);
const tstr = (s: string) => Buffer.concat([Buffer.from([0x60 | s.length]), Buffer.from(s)]);

function device() {
  const { publicKey, privateKey } = generateKeyPairSync("ec", { namedCurve: "P-256" });
  const jwk = publicKey.export({ format: "jwk" });
  const id = randomBytes(16);
  const cose = Buffer.concat([
    Buffer.from([0xa5, 0x01, 0x02, 0x03, 0x26, 0x20, 0x01, 0x21]), bstr(Buffer.from(jwk.x!, "base64url")),
    Buffer.from([0x22]), bstr(Buffer.from(jwk.y!, "base64url")),
  ]);
  let counter = 0;
  const client = (type: string, challenge: string, origin: string) => Buffer.from(JSON.stringify({ type, challenge, origin }));
  const authData = (flags: number, extra = Buffer.alloc(0)) => {
    const n = Buffer.alloc(4);
    n.writeUInt32BE(++counter);
    return Buffer.concat([sha(new URL(ORIGIN).hostname), Buffer.from([flags]), n, extra]);
  };
  const wrap = (response: object) => ({ id: id.toString("base64url"), rawId: id.toString("base64url"), type: "public-key", clientExtensionResults: {}, response });
  return {
    id: id.toString("base64url"),
    register(challenge: string) {
      const data = authData(0x45, Buffer.concat([Buffer.alloc(16), Buffer.from([0, id.length]), id, cose]));
      const attestation = Buffer.concat([Buffer.from([0xa3]), tstr("fmt"), tstr("none"), tstr("attStmt"), Buffer.from([0xa0]), tstr("authData"), bstr(data)]);
      return wrap({ clientDataJSON: client("webauthn.create", challenge, ORIGIN).toString("base64url"), attestationObject: attestation.toString("base64url"), transports: ["internal"] });
    },
    login(challenge: string, { origin = ORIGIN, flags = 0x05 } = {}) {
      const data = authData(flags);
      const json = client("webauthn.get", challenge, origin);
      return wrap({ clientDataJSON: json.toString("base64url"), authenticatorData: data.toString("base64url"), signature: sign("sha256", Buffer.concat([data, sha(json)]), privateKey).toString("base64url") });
    },
  };
}

let n = 0;
async function signedIn(password = "Correct-Horse-9") {
  const email = `pk${++n}@example.com`;
  const r = await post("users/register", { email, username: `pkuser${n}`, password });
  const id = (await r.json()).id as string;
  const body = new URLSearchParams({ username: email, password });
  const login = await app.request("/api/v1/users/login", { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body }, env);
  return { id, email, password, token: (await login.json()).access_token as string };
}
const challengeFrom = async (r: Response) => (await r.json()).challenge as string;

async function enrolled() {
  const u = await signedIn();
  const dev = device();
  const challenge = await challengeFrom(await post("passkeys/register/options", { password: u.password }, u.token));
  expect((await post("passkeys/register/verify", { response: dev.register(challenge) }, u.token)).status).toBe(201);
  return { ...u, dev };
}
const loginChallenge = async () => challengeFrom(await post("passkeys/login/options", {}));

describe("passkeys", () => {
  it("registers, then signs in as the same account without a password", async () => {
    const u = await enrolled();
    const r = await post("passkeys/login/verify", { response: u.dev.login(await loginChallenge()) });
    expect(r.status).toBe(200);
    expect(r.headers.get("set-cookie")).toContain("HttpOnly");
    const me = await app.request("/api/v1/users/me", { headers: { authorization: `Bearer ${(await r.json()).access_token}` } }, env);
    expect((await me.json()).id).toBe(u.id);
  });

  it("rejects replays, foreign origins, missing user verification and unknown keys", async () => {
    const u = await enrolled();
    const challenge = await loginChallenge();
    const good = u.dev.login(challenge);
    expect((await post("passkeys/login/verify", { response: good })).status).toBe(200);
    expect((await post("passkeys/login/verify", { response: good })).status).toBe(401); // challenge is single use
    expect((await post("passkeys/login/verify", { response: u.dev.login(await loginChallenge(), { origin: "https://evil.example" }) })).status).toBe(401);
    expect((await post("passkeys/login/verify", { response: u.dev.login(await loginChallenge(), { flags: 0x01 }) })).status).toBe(401);
    expect((await post("passkeys/login/verify", { response: device().login(await loginChallenge()) })).status).toBe(401);
    expect((await post("passkeys/login/options", {}, undefined, "POST", "https://evil.example")).status).toBe(403);
  });

  it("needs the password to add one, and never accepts another user's challenge", async () => {
    const u = await signedIn();
    expect((await post("passkeys/register/options", {}, u.token)).status).toBe(403);
    expect((await post("passkeys/register/options", { password: u.password })).status).toBe(401);
    const challenge = await challengeFrom(await post("passkeys/register/options", { password: u.password }, u.token));
    const other = await signedIn();
    expect((await post("passkeys/register/verify", { response: device().register(challenge) }, other.token)).status).toBe(400);
  });

  it("a Google account can only add one from a live Google session", async () => {
    const u = await signedIn();
    await db.query("UPDATE users SET hashed_password = '*', firebase_uid = $2 WHERE id = $1", [u.id, `g-${u.id}`]);
    expect((await post("passkeys/register/options", {}, u.token)).status).toBe(403);
  });

  it("removal is owner-only, blocks the key and ends old sessions", async () => {
    const u = await enrolled();
    const other = await signedIn();
    expect((await post(`passkeys/${u.dev.id}`, {}, other.token, "DELETE")).status).toBe(404);
    const r = await post(`passkeys/${u.dev.id}`, {}, u.token, "DELETE");
    expect(r.status).toBe(200);
    const fresh = (await r.json()).access_token as string;
    const me = (t: string) => app.request("/api/v1/users/me", { headers: { authorization: `Bearer ${t}` } }, env);
    expect((await me(u.token)).status).toBe(401);
    expect((await me(fresh)).status).toBe(200);
    expect((await post("passkeys/login/verify", { response: u.dev.login(await loginChallenge()) })).status).toBe(401);
  });
});
