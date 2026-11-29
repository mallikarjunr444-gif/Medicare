import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";
import { beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../src/app";
import { createAccessToken } from "../src/auth";
import type { Env } from "../src/env";

const env: Env = {
  DATABASE_URL: "unused", JWT_SECRET_KEY: "test-secret-test-secret-test-secret-123456", ENVIRONMENT: "test",
  CORS_ORIGINS: "https://app.example", AUTH_COOKIE_NAME: "access_token", AUTH_COOKIE_SECURE: "false",
  AUTH_COOKIE_SAMESITE: "lax", JWT_EXPIRATION_HOURS: "24", GUEST_ACCOUNTS_ENABLED: "true",
};
const all = (n: number, v: number) => Object.fromEntries(Array.from({ length: n }, (_, i) => [String(i), v]));

describe("in-call self-check", () => {
  let db: PGlite; let app: ReturnType<typeof createApp>; let a: string; let b: string;
  const call = (path: string, tok: string, method = "GET", body?: unknown) =>
    app.request("/api/v1/self-check" + path, { method, headers: { "content-type": "application/json", authorization: `Bearer ${tok}` }, body: body === undefined ? undefined : JSON.stringify(body) }, env);
  beforeAll(async () => {
    db = new PGlite({ extensions: { pgcrypto } });
    await db.exec("CREATE EXTENSION IF NOT EXISTS pgcrypto;");
    await db.exec(readFileSync(new URL("./schema.sql", import.meta.url), "utf8"));
    app = createApp(() => async (text, params = []) => (await db.query(text, params as any[])).rows as any[]);
    for (const [id, email] of [["sc1", "a@x.test"], ["sc2", "b@x.test"]]) await db.query("INSERT INTO users (id,email,username,hashed_password,is_guest) VALUES ($1,$2,$3,'x',false)", [id, email, id]);
    a = await createAccessToken(env, "sc1"); b = await createAccessToken(env, "sc2");
  });
  it("requires sign-in", async () => expect((await app.request("/api/v1/self-check/instruments", {}, env)).status).toBe(401));
  it("lists only the three screening instruments with official wording", async () => {
    const list = (await (await call("/instruments", a)).json()) as any[];
    expect(list.map((x) => x.id).sort()).toEqual(["asrs6", "gad7", "phq9"]);
    expect(list.find((x) => x.id === "phq9").items.length).toBe(9);
  });
  it("scores on the server, stores it and does not show the score to the patient", async () => {
    const r = await call("/", a, "POST", { instrument: "gad7", answers: all(7, 2) });
    expect(r.status).toBe(200);
    const body = (await r.json()) as any;
    expect(body).toEqual({ status: "completed", instrument: "gad7", support_message: null });
    const row = (await db.query("SELECT total_score, severity FROM self_check_results WHERE user_id='sc1'")).rows[0] as any;
    expect(row.total_score).toBe(14); expect(row.severity).toBe("moderate");
  });
  it("PHQ-9 item 9 above zero returns the fixed 112 / KIRAN message in the chosen language", async () => {
    const ans = { ...all(9, 0), "8": 1 };
    const kn = (await (await call("/", a, "POST", { instrument: "phq9", answers: ans, language: "kn" })).json()) as any;
    expect(kn.support_message).toMatch(/112/); expect(kn.support_message).toMatch(/[ಀ-೿]/);
    const none = (await (await call("/", a, "POST", { instrument: "phq9", answers: all(9, 0) })).json()) as any;
    expect(none.support_message).toBeNull();
    expect(((await db.query("SELECT item9_positive FROM self_check_results WHERE instrument='phq9' ORDER BY created_at")).rows as any[]).map((r) => r.item9_positive)).toEqual([true, false]);
  });
  it("rejects bad input and unknown instruments", async () => {
    expect((await call("/", a, "POST", { instrument: "gad7", answers: all(6, 1) })).status).toBe(400);
    expect((await call("/", a, "POST", { instrument: "gad7", answers: { ...all(7, 1), "0": 9 } })).status).toBe(400);
    expect((await call("/", a, "POST", { instrument: "miniipip", answers: all(20, 1) })).status).toBe(400);
  });
  it("history is private to each user and has no scores", async () => {
    const mine = (await (await call("/mine", a)).json()) as any[];
    expect(mine.length).toBe(3);
    expect(JSON.stringify(mine)).not.toMatch(/total|severity/);
    expect(((await (await call("/mine", b)).json()) as any[]).length).toBe(0);
  });
  it("a session that belongs to someone else is refused", async () => {
    await db.query("INSERT INTO avatars (id,user_id,name) VALUES ('av1','sc2','x') ON CONFLICT DO NOTHING").catch(() => undefined);
    await db.query("INSERT INTO sessions (id,user_id,avatar_id) VALUES ('s-other','sc2','av1')").catch(() => undefined);
    const r = await call("/", a, "POST", { instrument: "gad7", answers: all(7, 0), session_id: "s-other" });
    expect([403, 404, 400]).toContain(r.status);
  });
});
