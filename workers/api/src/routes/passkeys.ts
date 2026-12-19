import { Hono } from "hono/tiny";
import type { Context } from "hono";
import {
  generateAuthenticationOptions, generateRegistrationOptions, verifyAuthenticationResponse, verifyRegistrationResponse,
} from "@simplewebauthn/server";
import { isoBase64URL, isoUint8Array } from "@simplewebauthn/server/helpers";
import { createAccessToken, requireUser, setAuthCookie, tokenFromRequest } from "../auth";
import { audit } from "../audit";
import type { AppVars, DbUser, Env, Query } from "../env";
import { looksLikeFirebaseToken } from "../firebaseAuth";
import { fail, iso } from "../http";
import { allowedOrigins, throttleBlocked, throttleHit } from "../security";
import { readJson } from "../validate";

type C = Context<{ Bindings: Env; Variables: AppVars }>;

const MAX_PER_USER = 10;

/** A passkey is bound to the website's hostname, so it comes from the (allow-listed) Origin, never from the body. */
function site(c: C): { origin: string; rpID: string } {
  const origin = c.req.header("origin") ?? "";
  if (!allowedOrigins(c.env).includes(origin)) fail(403, "Passkeys are not available from this address");
  return { origin, rpID: new URL(origin).hostname };
}

async function saveChallenge(q: Query, challenge: string, userId: string | null) {
  await q("DELETE FROM webauthn_challenges WHERE expires_at < now()");
  await q("INSERT INTO webauthn_challenges (challenge, user_id, expires_at) VALUES ($1,$2, now() + interval '5 minutes')", [challenge, userId]);
}

/** Atomic delete: a challenge works once, only for the flow (and user) it was issued to. */
const takeChallenge = (q: Query, userId: string | null) => async (challenge: string) =>
  (await q(
    "DELETE FROM webauthn_challenges WHERE challenge = $1 AND user_id IS NOT DISTINCT FROM $2::varchar AND expires_at > now() RETURNING challenge",
    [challenge, userId],
  )).length === 1;

/** Removes every passkey of an account (account recovery paths). Tolerates only a database without migration 006. */
export async function dropPasskeys(q: Query, userId: string): Promise<void> {
  try {
    await q("DELETE FROM passkeys WHERE user_id = $1", [userId]);
  } catch (e) {
    if (!/passkeys.*does not exist/i.test(String((e as Error)?.message))) throw e;
  }
}

export const passkeys = new Hono<{ Bindings: Env; Variables: AppVars }>();

passkeys.get("/", requireUser, async (c) => {
  const rows = await c.var.query("SELECT id, name, rp_id, created_at, last_used_at FROM passkeys WHERE user_id = $1 ORDER BY created_at", [c.var.user!.id]);
  return c.json(rows.map((r) => ({ id: r.id, name: r.name, site: r.rp_id, created_at: iso(r.created_at), last_used_at: iso(r.last_used_at) })));
});

passkeys.post("/register/options", requireUser, async (c) => {
  const me = c.var.user!;
  const q = c.var.query;
  const { rpID } = site(c);
  if (me.is_guest) fail(403, "Create an account before adding a passkey");
  // A passkey is a lasting way in, so a borrowed session is not enough: re-prove the password, or hold a live Google session.
  const body = await readJson(c.req.raw);
  if (me.hashed_password?.startsWith("$2")) {
    const key = `passkey-pw|${me.id}`;
    if (await throttleBlocked(q, key, 5)) return c.json({ detail: "Too many attempts. Try again later." }, 429, { "Retry-After": "900" });
    const ok = typeof body.password === "string" && (await q(
      `SELECT (regexp_replace(hashed_password, '^[$]2[by][$]', '$2a$') = crypt($2, regexp_replace(hashed_password, '^[$]2[by][$]', '$2a$'))) AS ok FROM users WHERE id = $1`,
      [me.id, body.password],
    ))[0]?.ok === true;
    if (!ok) {
      await throttleHit(q, key);
      fail(403, "Password is required and must be correct");
    }
  } else if (!looksLikeFirebaseToken(tokenFromRequest(c) ?? "")) {
    fail(403, "Sign in with Google to add another passkey");
  }
  const existing = await q("SELECT id, transports, rp_id FROM passkeys WHERE user_id = $1", [me.id]);
  if (existing.length >= MAX_PER_USER) fail(409, "Remove an old passkey first");
  const options = await generateRegistrationOptions({
    rpName: "MediCare",
    rpID,
    userID: isoUint8Array.fromUTF8String(me.id),
    userName: me.email,
    userDisplayName: me.full_name ?? me.email,
    attestationType: "none",
    excludeCredentials: existing.filter((p) => p.rp_id === rpID).map((p) => ({ id: p.id as string, transports: p.transports as any })),
    authenticatorSelection: { residentKey: "required", userVerification: "required" },
  });
  await saveChallenge(q, options.challenge, me.id);
  return c.json(options);
});

passkeys.post("/register/verify", requireUser, async (c) => {
  const me = c.var.user!;
  const q = c.var.query;
  const { origin, rpID } = site(c);
  const body = await readJson(c.req.raw);
  // Only reachable with a challenge that register/options issued to this user after the checks above.
  const result = await verifyRegistrationResponse({
    response: body.response as any,
    expectedChallenge: takeChallenge(q, me.id),
    expectedOrigin: origin,
    expectedRPID: rpID,
    requireUserVerification: true,
  }).catch(() => null);
  if (!result?.verified) fail(400, "The passkey could not be verified. Please try again.");
  const cred = result!.registrationInfo!.credential;
  const name = (typeof body.name === "string" && body.name.trim().slice(0, 60)) || "Passkey";
  const saved = await q(
    `INSERT INTO passkeys (id, user_id, public_key, counter, transports, rp_id, name)
     VALUES ($1,$2,$3,$4,$5::jsonb,$6,$7) ON CONFLICT (id) DO NOTHING RETURNING id`,
    [cred.id, me.id, isoBase64URL.fromBuffer(cred.publicKey), cred.counter, JSON.stringify(cred.transports ?? []), rpID, name],
  );
  if (!saved.length) fail(409, "This passkey is already registered");
  await audit(c, me.id, "passkey_added");
  return c.json({ detail: "Passkey added" }, 201);
});

passkeys.post("/login/options", async (c) => {
  const { rpID } = site(c);
  // No allowCredentials: the device offers its own passkeys, so this reveals nothing about who has an account.
  const options = await generateAuthenticationOptions({ rpID, userVerification: "required" });
  await saveChallenge(c.var.query, options.challenge, null);
  return c.json(options);
});

passkeys.post("/login/verify", async (c) => {
  const q = c.var.query;
  const { origin, rpID } = site(c);
  const response = (await readJson(c.req.raw)).response as any;
  const rejected = () => fail(401, "That passkey was not accepted. Sign in another way and add it again.");
  if (typeof response?.id !== "string") rejected();
  const row = (await q(
    `SELECT p.public_key, p.counter, p.user_id, u.is_active, u.token_version FROM passkeys p JOIN users u ON u.id = p.user_id
      WHERE p.id = $1 AND p.rp_id = $2`,
    [response.id, rpID],
  ))[0];
  if (!row) rejected();
  const result = await verifyAuthenticationResponse({
    response,
    expectedChallenge: takeChallenge(q, null),
    expectedOrigin: origin,
    expectedRPID: rpID,
    requireUserVerification: true,
    credential: { id: response.id, publicKey: isoBase64URL.toBuffer(row!.public_key as string), counter: Number(row!.counter) },
  }).catch(() => null);
  if (!result?.verified) {
    await audit(c, row!.user_id as string, "passkey_login_failed");
    rejected();
  }
  if (!(row as unknown as DbUser).is_active) fail(403, "Inactive user");
  await q("UPDATE passkeys SET counter = $2, last_used_at = now() WHERE id = $1", [response.id, result!.authenticationInfo.newCounter]);
  await q("UPDATE users SET last_login_at = now() WHERE id = $1", [row!.user_id]);
  await audit(c, row!.user_id as string, "passkey_login");
  const token = await createAccessToken(c.env, row!.user_id as string, Number(row!.token_version ?? 0));
  setAuthCookie(c, token);
  return c.json({ access_token: token, token_type: "bearer" });
});

/** Removing a passkey (lost phone) also ends every session this API issued; the caller gets a fresh one. */
passkeys.delete("/:id", requireUser, async (c) => {
  const me = c.var.user!;
  const q = c.var.query;
  const gone = await q("DELETE FROM passkeys WHERE id = $1 AND user_id = $2 RETURNING id", [c.req.param("id"), me.id]);
  if (!gone.length) fail(404, "Passkey not found");
  const version = (await q("UPDATE users SET token_version = token_version + 1 WHERE id = $1 RETURNING token_version", [me.id]))[0].token_version;
  await audit(c, me.id, "passkey_removed");
  if (looksLikeFirebaseToken(tokenFromRequest(c) ?? "")) return c.json({ detail: "Passkey removed" });
  const token = await createAccessToken(c.env, me.id, Number(version));
  setAuthCookie(c, token);
  return c.json({ detail: "Passkey removed", access_token: token });
});
