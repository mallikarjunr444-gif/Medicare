import { Hono } from "hono/tiny";
import type { AppVars, Env } from "../env";
import { fail } from "../http";
import { readJson } from "../validate";
import { scanUrl } from "../urlProtection";
import { sendMail } from "../mailer";
import { clientIp } from "../security";

export const urlSecurity = new Hono<{ Bindings: Env; Variables: AppVars }>();

async function verifyTurnstile(c: any, token: unknown): Promise<boolean> {
  if (!c.env.TURNSTILE_SECRET_KEY) return true;
  if (typeof token !== "string" || token.length < 20 || token.length > 4096) return false;
  const r = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      secret: c.env.TURNSTILE_SECRET_KEY,
      response: token,
      remoteip: clientIp(c),
    }),
  });
  if (!r.ok) return false;
  const data = await r.json() as { success?: boolean };
  return data.success === true;
}

urlSecurity.post("/scan", async (c) => {
  const b = await readJson(c.req.raw);
  const raw = typeof b.url === "string" ? b.url.trim() : "";
  if (!raw) fail(400, "A URL is required");
  if (raw.length > 2048) fail(400, "URL exceeds the 2048-character limit");
  if (!(await verifyTurnstile(c, b.turnstile_token))) fail(403, "Bot verification failed");
  const externalConsent = b.external_consent === true;
  const result = await scanUrl(c.env, raw, externalConsent);

  try {
    await c.var.query(
      `INSERT INTO url_threat_events (url_hash, domain, status, risk_score, categories, scan_status, external_scans)
       VALUES ($1,$2,$3,$4,$5::jsonb,$6,$7::jsonb)`,
      [result.url_hash, result.domain, result.status, result.risk_score,
       JSON.stringify(result.categories), result.scan_status, JSON.stringify(result.external_scans)],
    );
  } catch {
    /* The privacy-preserving in-memory result remains available if the database is briefly unavailable. */
  }

  if (result.status === "malicious" && c.env.SECURITY_ALERT_EMAIL) {
    await sendMail(c.env, {
      to: c.env.SECURITY_ALERT_EMAIL,
      subject: "MediCare security alert: confirmed malicious URL",
      text: `A confirmed malicious URL was detected at ${new Date().toISOString()}. Domain: ${result.domain ?? "unknown"}. Risk score: ${result.risk_score}. No full URL or user information was included.`,
    });
  }
  return c.json({
    ...result,
    url_hash: undefined,
    message: result.status === "malicious"
      ? "This link is confirmed malicious or reported by a threat service. Do not open it."
      : result.status === "suspicious"
        ? "This link has suspicious characteristics and should be reviewed. It is not guaranteed to be malicious."
        : result.status === "safe"
          ? "No common warning signs or threat-feed matches were found. This is not a guarantee of safety."
          : "The URL could not be validated confidently.",
  });
});

urlSecurity.post("/redirect", async (c) => {
  const b = await readJson(c.req.raw);
  const target = typeof b.url === "string" ? b.url.trim() : "";
  if (!target) fail(400, "A redirect target is required");
  let u: URL;
  try {
    u = new URL(target);
  } catch {
    fail(400, "Invalid redirect target");
  }
  if (u.protocol !== "https:" && u.protocol !== "http:") fail(400, "Only HTTP(S) redirects are allowed");
  const approved = c.env.CORS_ORIGINS.split(",").map((v) => v.trim()).filter(Boolean);
  const approvedHosts = approved.map((v) => { try { return new URL(v).hostname; } catch { return ""; } });
  const localScan = await scanUrl(c.env, u.toString(), false);
  if (localScan.status === "malicious" || !approvedHosts.includes(u.hostname)) {
    fail(403, "External or unsafe redirect blocked");
  }
  return c.json({ allowed: true, target: u.toString() });
});
