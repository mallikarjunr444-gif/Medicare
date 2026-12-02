import { reportDocumentHtml } from "../../../frontend/lib/reportDocument";
import { psychReportText, type PsychReport } from "../../../frontend/lib/psychReport";
import { tokenFromRequest } from "./auth";
import { looksLikeFirebaseToken, verifyFirebaseToken } from "./firebaseAuth";
import { sendMail } from "./mailer";

export type EmailStatus = "sent" | "unverified" | "failed" | "skipped";

const str = (v: unknown, max = 600) => (typeof v === "string" ? v.slice(0, max) : "");
const strs = (v: unknown) => (Array.isArray(v) ? v.slice(0, 20).map((x) => str(x)).filter(Boolean) : []);

/** The stored report is client-supplied JSON: rebuild it field by field before using it. */
function psychFrom(v: any): PsychReport | null {
  if (!v || typeof v !== "object" || !Array.isArray(v.domains) || !v.risk) return null;
  return {
    presentingConcern: str(v.presentingConcern),
    clientWords: strs(v.clientWords),
    onsetAndDuration: str(v.onsetAndDuration),
    domains: v.domains.slice(0, 20).map((d: any) => ({ key: str(d?.key), label: str(d?.label), reported: d?.reported === true, evidence: strs(d?.evidence) })),
    strengths: strs(v.strengths),
    risk: { level: v.risk.level === "concern_stated" ? "concern_stated" : "none_stated", note: str(v.risk.note) },
    impression: str(v.impression, 1500),
    plan: strs(v.plan),
    notExplored: strs(v.notExplored),
    limitations: str(v.limitations, 1500),
  };
}

/**
 * The only possible recipient is the signed-in account's own address, and only once it is proven to be theirs:
 * a verified Firebase (Google) token for that same address, or a completed email verification.
 */
async function ownVerifiedEmail(c: any): Promise<string | null> {
  const user = c.var.user!;
  if (user.is_guest) return null;
  if (user.email_verified_at) return user.email;
  const token = tokenFromRequest(c);
  if (!token || !looksLikeFirebaseToken(token)) return null;
  const claims = await verifyFirebaseToken(c.env, token);
  return claims?.emailVerified && claims.email === user.email.toLowerCase() ? claims.email : null;
}

export async function emailPsychReport(c: any, sessionId: string, stored: any): Promise<EmailStatus> {
  const report = psychFrom(stored?.psychReport);
  if (!report) return "skipped";
  const to = await ownVerifiedEmail(c);
  if (!to) return "unverified";
  const reference = `MC-${sessionId.replace(/[^A-Za-z0-9]/g, "").slice(0, 8).toUpperCase()}`;
  const html = reportDocumentHtml({
    reference,
    report,
    clientName: c.var.user!.full_name || to,
    date: str(stored.consultationDate, 40),
    consultant: "Dr. Ananya (AI wellness assistant)",
    language: str(stored.languageLabel, 40),
    duration: str(stored.durationFormatted, 20),
    disclaimer: str(stored.disclaimer, 1000),
  });
  // No health details in the subject line: it shows on lock screens.
  const ok = await sendMail(c.env, { to, subject: `Your MediCare consultation report (${reference})`, text: psychReportText(report), html });
  return ok ? "sent" : "failed";
}
