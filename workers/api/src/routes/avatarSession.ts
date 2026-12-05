import { Hono } from "hono/tiny";
import { requireUser } from "../auth";
import type { AppVars, Env } from "../env";
import { fail } from "../http";

/** Mints a short-lived Simli (lip-synced video avatar) token. The API key never leaves the Worker. */
export const avatarSession = new Hono<{ Bindings: Env; Variables: AppVars }>();
avatarSession.use("*", requireUser);

const HOURLY_CAP = 6; // per user, per Worker instance: protects the paid minutes
const used = new Map<string, { n: number; reset: number }>();

avatarSession.post("/", async (c) => {
  const body = (await c.req.json().catch(() => ({}))) as { doctor_id?: unknown };
  const faceId = body.doctor_id === "dr_arjun" ? c.env.SIMLI_FACE_ARJUN : body.doctor_id === "dr_ananya" ? c.env.SIMLI_FACE_ANANYA : undefined;
  if (!c.env.SIMLI_API_KEY || !faceId) fail(503, "Video avatar is not configured.");

  const id = c.var.user!.id;
  const now = Date.now();
  let u = used.get(id);
  if (!u || now > u.reset) {
    if (used.size > 5000) used.clear();
    u = { n: 0, reset: now + 3_600_000 };
    used.set(id, u);
  }
  if (++u.n > HOURLY_CAP) return c.json({ detail: "Video avatar limit reached. Try again later." }, 429);

  const res = await fetch("https://api.simli.ai/compose/token", {
    method: "POST",
    headers: { "content-type": "application/json", "x-simli-api-key": String(c.env.SIMLI_API_KEY) },
    body: JSON.stringify({ faceId, maxSessionLength: 600, maxIdleTime: 120 }),
    signal: AbortSignal.timeout(8000),
  });
  const j = (await res.json().catch(() => null)) as { session_token?: string } | null;
  if (!res.ok || !j?.session_token) fail(502, "Video avatar is unavailable.");
  return c.json({ session_token: j!.session_token });
});
