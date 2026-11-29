// Clinical question bank (Phase 1 of the Dr. Ananya interview engine).
//
// Rules this module enforces:
//  - Every question names its source and licence. Wording written for MediCare is marked source "original"; it is NEVER
//    attributed to a clinical instrument. Validated questionnaire wording (PHQ-9, GAD-7 ...) lives in the scoring module, not here.
//  - Nothing is served to patients until a clinician sets clinician_review_status to "approved" (servableQuestions()).
//  - The safety question is required and is never scored; a positive answer is escalated by rules, not by a model.

export type QuestionType = "open" | "yes_no" | "scale" | "choice";
export type ReviewStatus = "pending_review" | "approved" | "rejected";

export const STAGES = [
  "rapport", "presenting", "history", "daily_life", "personal_social", "safety", "assessment", "summary", "support", "follow_up",
] as const;
export type Stage = (typeof STAGES)[number];

export const CATEGORIES: { id: string; label: string; sensitive?: boolean }[] = [
  { id: "initial_consultation", label: "Initial consultation" },
  { id: "presenting_concerns", label: "Presenting concerns" },
  { id: "depression", label: "Depression symptoms" },
  { id: "anxiety", label: "Anxiety symptoms" },
  { id: "academic_pressure", label: "Academic pressure" },
  { id: "work_stress", label: "Work-related stress" },
  { id: "family", label: "Family relationships" },
  { id: "relationships", label: "Relationship difficulties" },
  { id: "social_isolation", label: "Social isolation" },
  { id: "sleep", label: "Sleep problems" },
  { id: "appetite_energy", label: "Appetite and energy" },
  { id: "concentration", label: "Concentration difficulties" },
  { id: "emotional_regulation", label: "Emotional regulation" },
  { id: "trauma", label: "Trauma-related concerns", sensitive: true },
  { id: "self_esteem", label: "Self-esteem" },
  { id: "loneliness", label: "Loneliness" },
  { id: "substance_use", label: "Substance-use concerns", sensitive: true },
  { id: "safety", label: "Safety and crisis screening", sensitive: true },
  { id: "coping", label: "Coping strategies" },
  { id: "treatment_history", label: "Previous treatment history" },
  { id: "social_support", label: "Social support" },
];

export interface FollowUp {
  /** Case-insensitive pattern tested on the client's answer (English). */
  whenAnswerMatches: string;
  ask: string;
}

export interface BankQuestion {
  question_id: string;
  question_text: string;
  category: string;
  interview_stage: Stage;
  clinical_purpose: string;
  question_type: QuestionType;
  follow_up_conditions: FollowUp[];
  optional_or_required: "optional" | "required";
  source_reference: string;
  license_information: string;
  clinician_review_status: ReviewStatus;
  /** Safety questions are escalated by rules and are never scored or interpreted by a model. */
  escalates?: boolean;
}

const ORIGINAL = "original: written for MediCare, not taken from any clinical instrument";
const OWN_LICENCE = "MediCare project text; replace or edit freely";

function q(
  question_id: string, category: string, interview_stage: Stage, question_text: string, clinical_purpose: string,
  extra: Partial<BankQuestion> = {},
): BankQuestion {
  return {
    question_id, question_text, category, interview_stage, clinical_purpose,
    question_type: "open", follow_up_conditions: [], optional_or_required: "optional",
    source_reference: ORIGINAL, license_information: OWN_LICENCE, clinician_review_status: "pending_review",
    ...extra,
  };
}

/** Seed bank. Every entry starts as "pending_review": none is approved for patients until a psychologist signs it off. */
export const QUESTION_BANK: BankQuestion[] = [
  q("IC-01", "initial_consultation", "rapport", "How have you been feeling recently?", "Open the session and let the client set the pace.", { optional_or_required: "required" }),
  q("IC-02", "initial_consultation", "presenting", "What would you like help with today?", "Learn the client's own goal for the session."),
  q("PC-01", "presenting_concerns", "presenting", "What has been bothering you the most?", "Identify the main concern in the client's words.", {
    follow_up_conditions: [
      { whenAnswerMatches: "lonely|alone|nobody|no one", ask: "LON-01" },
      { whenAnswerMatches: "sad|low|down|empty|hopeless", ask: "DEP-01" },
      { whenAnswerMatches: "anxious|worry|worried|panic|nervous|scared", ask: "ANX-01" },
      { whenAnswerMatches: "exam|study|studies|college|marks", ask: "ACA-01" },
      { whenAnswerMatches: "work|job|boss|office", ask: "WRK-01" },
    ],
  }),
  q("PC-02", "presenting_concerns", "history", "When did you first notice this, and was anything going on in your life around then?", "Onset and possible precipitants."),
  q("PC-03", "presenting_concerns", "history", "How often does it happen, and is it getting better, worse or staying the same?", "Frequency and course."),
  q("PC-04", "presenting_concerns", "history", "What tends to set it off or make it harder?", "Triggers and maintaining factors."),
  q("DEP-01", "depression", "daily_life", "How has your mood been through the day: low, irritable, or empty?", "Low mood pattern (not a diagnostic item)."),
  q("DEP-02", "depression", "daily_life", "Do you still enjoy the things you used to enjoy?", "Interest and enjoyment."),
  q("ANX-01", "anxiety", "daily_life", "Does your mind keep racing or worrying?", "Worry and racing thoughts."),
  q("ANX-02", "anxiety", "daily_life", "Does your body feel tense or restless when this happens?", "Physical tension."),
  q("ACA-01", "academic_pressure", "daily_life", "How are your studies going, and how much pressure do you feel about them?", "Academic functioning and pressure."),
  q("WRK-01", "work_stress", "daily_life", "How is work affecting how you feel?", "Occupational stress and functioning."),
  q("FAM-01", "family", "personal_social", "How are things with your family at the moment?", "Family context and support or strain."),
  q("REL-01", "relationships", "personal_social", "How are things in your close relationships?", "Relationship difficulties."),
  q("ISO-01", "social_isolation", "personal_social", "How often do you spend time with other people, and how do you feel about that?", "Social contact."),
  q("SLP-01", "sleep", "daily_life", "How have you been sleeping?", "Sleep pattern."),
  q("APP-01", "appetite_energy", "daily_life", "Have your appetite or energy changed?", "Appetite and energy."),
  q("CON-01", "concentration", "daily_life", "Are you finding it harder to concentrate or remember things?", "Concentration and memory."),
  q("EMO-01", "emotional_regulation", "daily_life", "When your emotions get strong, what do you do, and how long do they last?", "Emotional regulation and coping at peak distress."),
  q("TRA-01", "trauma", "personal_social", "Has anything very upsetting happened that still stays with you? You do not have to share any details.", "Trauma exposure screen, without asking for detail.", { question_type: "yes_no" }),
  q("SEL-01", "self_esteem", "personal_social", "How do you usually talk to yourself when things go wrong?", "Self-talk and self-esteem."),
  q("LON-01", "loneliness", "presenting", "When do you tend to feel most lonely?", "Pattern of loneliness.", {
    follow_up_conditions: [{ whenAnswerMatches: "night|evening|alone", ask: "LON-02" }],
  }),
  q("LON-02", "loneliness", "presenting", "What usually goes through your mind during those moments?", "Thoughts that accompany loneliness."),
  q("SUB-01", "substance_use", "personal_social", "Have you been using alcohol, tobacco or other substances more than usual to cope?", "Substance use as coping.", { question_type: "yes_no" }),
  q("SAF-01", "safety", "safety", "Have you had thoughts of harming yourself, or of not wanting to live?", "Direct safety screen. A yes is escalated by rules to human help; it is never scored or judged by a model.", {
    question_type: "yes_no", optional_or_required: "required", escalates: true,
    license_information: "MediCare project text. Not the C-SSRS: the C-SSRS must be used only as published and with its official training.",
  }),
  q("COP-01", "coping", "personal_social", "When things get hard, what helps you even a little?", "Existing coping strategies and strengths."),
  q("TRT-01", "treatment_history", "personal_social", "Have you spoken to a counsellor, psychologist or doctor about this before?", "Previous help-seeking and treatment.", { question_type: "yes_no" }),
  q("SUP-01", "social_support", "personal_social", "Who can you talk to when things get difficult?", "Social support."),
  q("SUM-01", "initial_consultation", "summary", "Is there anything we have not covered that you would like to tell me?", "Give the client the last word before summarising."),
];

export interface BankProblem { id: string; problem: string }

/** Checks the rules above. Used by tests and could gate a deployment. */
export function validateBank(bank: BankQuestion[] = QUESTION_BANK): BankProblem[] {
  const problems: BankProblem[] = [];
  const ids = new Set<string>();
  const cats = new Set(CATEGORIES.map((c) => c.id));
  for (const x of bank) {
    const bad = (problem: string) => problems.push({ id: x.question_id, problem });
    if (ids.has(x.question_id)) bad("duplicate id");
    ids.add(x.question_id);
    if (!x.question_text.trim()) bad("empty text");
    if (!cats.has(x.category)) bad("unknown category");
    if (!STAGES.includes(x.interview_stage)) bad("unknown stage");
    if (!x.source_reference.trim()) bad("missing source_reference");
    if (!x.license_information.trim()) bad("missing license_information");
    if (!x.clinical_purpose.trim()) bad("missing clinical_purpose");
    if (x.source_reference !== ORIGINAL && /\b(PHQ|GAD|DASS|PCL|ASRS|WHO-?5|ISI|PSS|C-?SSRS)\b/i.test(x.source_reference) === false && !/^https?:\/\//.test(x.source_reference)) {
      bad("a non-original source must be a real URL or a named instrument");
    }
    if (x.escalates && (x.optional_or_required !== "required" || x.category !== "safety")) bad("escalating questions must be required safety questions");
    if (x.category === "safety" && !x.escalates) bad("safety questions must escalate");
    if (x.clinician_review_status === "approved" && !x.question_text) bad("approved without text");
  }
  for (const x of bank) for (const f of x.follow_up_conditions) {
    if (!ids.has(f.ask)) problems.push({ id: x.question_id, problem: `follow-up points to missing question ${f.ask}` });
    try { new RegExp(f.whenAnswerMatches, "i"); } catch { problems.push({ id: x.question_id, problem: "invalid follow-up pattern" }); }
  }
  for (const c of CATEGORIES) if (!bank.some((x) => x.category === c.id)) problems.push({ id: c.id, problem: "category has no question" });
  return problems;
}

/** Only clinician-approved questions may be shown to patients. */
export function servableQuestions(bank: BankQuestion[] = QUESTION_BANK): BankQuestion[] {
  return bank.filter((x) => x.clinician_review_status === "approved");
}

/** Follow-up questions suggested by the client's last answer, skipping anything already asked. */
export function followUpsFor(questionId: string, answer: string, asked: ReadonlySet<string>, bank: BankQuestion[] = QUESTION_BANK): BankQuestion[] {
  const from = bank.find((x) => x.question_id === questionId);
  if (!from) return [];
  return from.follow_up_conditions
    .filter((f) => new RegExp(f.whenAnswerMatches, "i").test(answer) && !asked.has(f.ask))
    .map((f) => bank.find((x) => x.question_id === f.ask)!)
    .filter(Boolean);
}
