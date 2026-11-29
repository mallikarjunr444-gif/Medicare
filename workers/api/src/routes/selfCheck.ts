import { Hono } from "hono/tiny";
import { requireUser } from "../auth";
import type { AppVars, Env } from "../env";
import { fail, iso } from "../http";
import { INSTRUMENTS, score, validateAnswers, type InstrumentId } from "../psychScoring";
import { readJson } from "../validate";

/** Screening questionnaires a signed-in person can complete during an AI consultation. */
export const SELF_CHECK_INSTRUMENTS: InstrumentId[] = ["phq9", "gad7", "asrs6"];

export const selfCheck = new Hono<{ Bindings: Env; Variables: AppVars }>();
selfCheck.use("*", requireUser);

// Same SQL as migrations/005_self_check.sql, run once per Worker instance so the route works even before the migration job has run.
const ENSURE = [
  `CREATE TABLE IF NOT EXISTS self_check_results (id varchar PRIMARY KEY, user_id varchar NOT NULL, session_id varchar, instrument varchar NOT NULL, instrument_version varchar NOT NULL, answers jsonb NOT NULL, total_score integer, severity varchar NOT NULL, item9_positive boolean NOT NULL DEFAULT false, result jsonb NOT NULL, created_at timestamptz NOT NULL DEFAULT now())`,
  `CREATE INDEX IF NOT EXISTS self_check_results_user_idx ON self_check_results (user_id, created_at DESC)`,
];
let ensured: Promise<void> | null = null;
selfCheck.use("*", async (c, next) => {
  ensured ||= (async () => { for (const sql of ENSURE) await c.var.query(sql); })().catch((e) => { ensured = null; throw e; });
  await ensured;
  await next();
});

// Fixed text, never model-written. Shown when PHQ-9 item 9 is above zero.
const SUPPORT: Record<string, string> = {
  en: "Thank you for answering honestly. One of your answers shows you may be having difficult thoughts. You do not have to face this alone: please talk to someone you trust today, and call 112 or the KIRAN helpline 1800-599-0019 (free, 24 hours) if you feel unsafe. A psychologist will review this with you.",
  hi: "ईमानदारी से जवाब देने के लिए धन्यवाद। आपके एक जवाब से लगता है कि आपके मन में कठिन विचार आ रहे हैं। आपको इसे अकेले नहीं झेलना है: आज किसी भरोसेमंद व्यक्ति से बात करें, और असुरक्षित महसूस हो तो 112 या KIRAN हेल्पलाइन 1800-599-0019 (मुफ़्त, 24 घंटे) पर कॉल करें। एक मनोवैज्ञानिक इसकी समीक्षा आपके साथ करेंगे।",
  kn: "ಪ್ರಾಮಾಣಿಕವಾಗಿ ಉತ್ತರಿಸಿದ್ದಕ್ಕೆ ಧನ್ಯವಾದಗಳು. ನಿಮ್ಮ ಒಂದು ಉತ್ತರ ನಿಮಗೆ ಕಷ್ಟಕರ ಆಲೋಚನೆಗಳು ಬರುತ್ತಿರಬಹುದು ಎಂದು ತೋರಿಸುತ್ತದೆ. ನೀವು ಇದನ್ನು ಒಂಟಿಯಾಗಿ ಎದುರಿಸಬೇಕಿಲ್ಲ: ಇಂದು ನಂಬಿಕಸ್ಥರೊಬ್ಬರೊಂದಿಗೆ ಮಾತನಾಡಿ, ಅಸುರಕ್ಷಿತ ಅನಿಸಿದರೆ 112 ಅಥವಾ KIRAN ಸಹಾಯವಾಣಿ 1800-599-0019 (ಉಚಿತ, 24 ಗಂಟೆ) ಗೆ ಕರೆ ಮಾಡಿ. ಮನೋವಿಜ್ಞಾನಿಯೊಬ್ಬರು ನಿಮ್ಮೊಂದಿಗೆ ಇದನ್ನು ಪರಿಶೀಲಿಸುತ್ತಾರೆ.",
};

selfCheck.get("/instruments", (c) =>
  c.json(
    SELF_CHECK_INSTRUMENTS.map((id) => {
      const i = INSTRUMENTS[id];
      return { id: i.id, name: i.name, full_name: i.fullName, version: i.version, intro: i.intro, options: i.options, items: i.items, notice: i.notice, attribution: i.attribution ?? null };
    }),
  ),
);

selfCheck.post("/", async (c) => {
  const user = c.var.user!;
  const b = await readJson(c.req.raw);
  const id = b.instrument as InstrumentId;
  if (!SELF_CHECK_INSTRUMENTS.includes(id)) fail(400, "Unknown instrument");
  const problem = validateAnswers(id, b.answers);
  if (problem) fail(400, problem);
  let sessionId: string | null = null;
  if (typeof b.session_id === "string" && b.session_id) {
    const s = (await c.var.query("SELECT user_id FROM sessions WHERE id = $1", [b.session_id]))[0];
    if (!s || s.user_id !== user.id) fail(403, "Not authorised to access this session");
    sessionId = b.session_id;
  }
  const result = score(id, b.answers as Record<string, number>);
  const item9 = id === "phq9" && result.flags.item9Positive === true;
  await c.var.query(
    `INSERT INTO self_check_results (id, user_id, session_id, instrument, instrument_version, answers, total_score, severity, item9_positive, result)
     VALUES ($1,$2,$3,$4,$5,$6::jsonb,$7,$8,$9,$10::jsonb)`,
    [crypto.randomUUID(), user.id, sessionId, id, INSTRUMENTS[id].version, JSON.stringify(b.answers), result.total, result.severity, item9, JSON.stringify(result)],
  );
  const lang = typeof b.language === "string" && b.language in SUPPORT ? b.language : "en";
  // The patient is not shown a score. Only the fixed support message when PHQ-9 item 9 is above zero.
  return c.json({ status: "completed", instrument: id, support_message: item9 ? SUPPORT[lang] : null });
});

/** The signed-in person's own history: which checks they completed and when (no scores). */
selfCheck.get("/mine", async (c) => {
  const rows = await c.var.query(
    "SELECT id, instrument, session_id, created_at FROM self_check_results WHERE user_id = $1 ORDER BY created_at DESC LIMIT 50",
    [c.var.user!.id],
  );
  return c.json(rows.map((r) => ({ id: r.id, instrument: r.instrument, name: INSTRUMENTS[r.instrument as InstrumentId]?.name ?? r.instrument, session_id: r.session_id, created_at: iso(r.created_at) })));
});
