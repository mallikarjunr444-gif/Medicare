// Clinical question bank for Dr. Ananya's interview (15 phases, 100+ original conversational questions).
//
// Rules this module enforces:
//  - Every question names its source and licence. Wording written for MediCare is marked source "original"; it is NEVER
//    attributed to a clinical instrument. Validated questionnaire wording (PHQ-9, GAD-7 ...) lives in the scoring module, not here.
//  - Hindi and Kannada versions are MACHINE DRAFTS (translation_status "machine_draft") until a qualified translator and a
//    psychologist review them. Nothing is claimed as validated.
//  - clinician_review_status starts as "pending_review" for every question. servableQuestions() returns only approved ones.
//  - Safety questions are never scored. A positive answer is escalated by rules (see therapist.ts), not by a model.
//    Questions with ai_may_ask = false are reserved for a human psychologist's safety workflow.

export type QuestionType = "open" | "yes_no" | "scale" | "choice";
export type ReviewStatus = "pending_review" | "approved" | "rejected";
export type SkipRule = "skippable" | "no_skip" | "never_push";
export type SafetyClass = "none" | "sensitive" | "safety_critical";

export const PHASES = [
  { n: 1, key: "welcome", stage: "rapport", label: { en: "Welcome and consent", hi: "स्वागत और सहमति", kn: "ಸ್ವಾಗತ ಮತ್ತು ಒಪ್ಪಿಗೆ" } },
  { n: 2, key: "rapport", stage: "rapport", label: { en: "Getting comfortable", hi: "सहज होना", kn: "ಆರಾಮವಾಗುವುದು" } },
  { n: 3, key: "main_concern", stage: "presenting", label: { en: "Main concern", hi: "मुख्य चिंता", kn: "ಮುಖ್ಯ ಚಿಂತೆ" } },
  { n: 4, key: "emotions", stage: "history", label: { en: "Emotional experience", hi: "भावनात्मक अनुभव", kn: "ಭಾವನಾತ್ಮಕ ಅನುಭವ" } },
  { n: 5, key: "thoughts", stage: "history", label: { en: "Thoughts and worries", hi: "विचार और चिंताएँ", kn: "ಆಲೋಚನೆ ಮತ್ತು ಚಿಂತೆ" } },
  { n: 6, key: "sleep_body", stage: "daily_life", label: { en: "Sleep and body", hi: "नींद और शरीर", kn: "ನಿದ್ರೆ ಮತ್ತು ದೇಹ" } },
  { n: 7, key: "routine", stage: "daily_life", label: { en: "Daily routine and motivation", hi: "दिनचर्या और प्रेरणा", kn: "ದಿನಚರಿ ಮತ್ತು ಪ್ರೇರಣೆ" } },
  { n: 8, key: "history", stage: "personal_social", label: { en: "Personal history", hi: "व्यक्तिगत इतिहास", kn: "ವೈಯಕ್ತಿಕ ಇತಿಹಾಸ" } },
  { n: 9, key: "relationships", stage: "personal_social", label: { en: "Family and relationships", hi: "परिवार और रिश्ते", kn: "ಕುಟುಂಬ ಮತ್ತು ಸಂಬಂಧಗಳು" } },
  { n: 10, key: "study_work", stage: "personal_social", label: { en: "Studies and work", hi: "पढ़ाई और काम", kn: "ಓದು ಮತ್ತು ಕೆಲಸ" } },
  { n: 11, key: "coping", stage: "personal_social", label: { en: "Coping and strengths", hi: "सामना करना और ताकत", kn: "ನಿಭಾಯಿಸುವಿಕೆ ಮತ್ತು ಶಕ್ತಿ" } },
  { n: 12, key: "safety", stage: "safety", label: { en: "Safety check", hi: "सुरक्षा जाँच", kn: "ಸುರಕ್ಷತೆ ಪರಿಶೀಲನೆ" } },
  { n: 13, key: "goals", stage: "support", label: { en: "Goals and support", hi: "लक्ष्य और सहायता", kn: "ಗುರಿ ಮತ್ತು ಬೆಂಬಲ" } },
  { n: 14, key: "closing", stage: "summary", label: { en: "Summary and closing", hi: "सारांश और समापन", kn: "ಸಾರಾಂಶ ಮತ್ತು ಮುಕ್ತಾಯ" } },
  { n: 15, key: "follow_up", stage: "follow_up", label: { en: "Follow-up", hi: "फ़ॉलो-अप", kn: "ಅನುಸರಣೆ" } },
] as const;

export const STAGES = ["rapport", "presenting", "history", "daily_life", "personal_social", "safety", "assessment", "summary", "support", "follow_up"] as const;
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

/** What a question tells us when the client has already said it (so it is not asked again). */
export type MemoryKey =
  | "concern" | "onset" | "frequency" | "triggers" | "emotion" | "thoughts" | "sleep" | "energy" | "routine"
  | "history" | "treatment" | "trauma" | "substance" | "family" | "relationships" | "support" | "academic_work"
  | "coping" | "goals" | "loneliness" | "body";

export interface FollowUp {
  /** Case-insensitive pattern tested on the client's answer (English). */
  whenAnswerMatches: string;
  ask: string;
}

export interface BankQuestion {
  question_id: string;
  phase: number;
  topic: string;
  question_text: string; // English
  translations: { hi: string; kn: string };
  translation_status: "machine_draft" | "reviewed";
  category: string;
  interview_stage: Stage;
  clinical_purpose: string;
  question_type: QuestionType;
  follow_up_conditions: FollowUp[];
  optional_or_required: "optional" | "required";
  skip_rule: SkipRule;
  /** 1 = core (asked unless already answered), 2 = asked while time allows, 3 = only as a follow-up or when the client raises the topic. */
  priority: 1 | 2 | 3;
  safety_classification: SafetyClass;
  fills?: MemoryKey;
  /** false = reserved for a human psychologist's safety workflow; the AI never asks it. */
  ai_may_ask: boolean;
  source_reference: string;
  license_information: string;
  clinician_review_status: ReviewStatus;
  /** A "yes" is escalated by rules to human help; never scored or interpreted by a model. */
  escalates?: boolean;
}

const ORIGINAL = "original: written for MediCare, not taken from any clinical instrument";
const OWN_LICENCE = "MediCare project text; replace or edit freely";

interface Opts {
  type?: QuestionType; req?: boolean; skip?: SkipRule; safety?: SafetyClass; fills?: MemoryKey; ai?: boolean; esc?: boolean;
  fu?: [string, string][];
}

type Row = [id: string, cat: string, topic: string, pr: 1 | 2 | 3, en: string, hi: string, kn: string, purpose: string, opts?: Opts];

function build(r: Row): BankQuestion {
  const [id, category, topic, priority, en, hi, kn, clinical_purpose, o = {}] = r;
  const phase = Number(id.slice(1, 3));
  const stage = (PHASES.find((p) => p.n === phase)?.stage ?? "rapport") as Stage;
  return {
    question_id: id, phase, topic, question_text: en, translations: { hi, kn }, translation_status: "machine_draft",
    category, interview_stage: stage, clinical_purpose, question_type: o.type ?? "open",
    follow_up_conditions: (o.fu ?? []).map(([whenAnswerMatches, ask]) => ({ whenAnswerMatches, ask })),
    optional_or_required: o.req ? "required" : "optional", skip_rule: o.skip ?? (o.safety === "safety_critical" ? "no_skip" : "skippable"), priority,
    safety_classification: o.safety ?? "none", fills: o.fills, ai_may_ask: o.ai !== false,
    source_reference: ORIGINAL,
    license_information: o.esc ? "MediCare project text. Not the C-SSRS: the C-SSRS must be used only as published and with its official training." : OWN_LICENCE,
    clinician_review_status: "pending_review", escalates: o.esc || undefined,
  };
}

const SENS: Opts = { safety: "sensitive", skip: "never_push" };

const ROWS: Row[] = [
  // PHASE 1 - Welcome, consent and communication preferences
  ["P01-01", "initial_consultation", "greeting", 1, "How are you feeling right now?", "अभी आप कैसा महसूस कर रहे हैं?", "ಈಗ ನಿಮಗೆ ಹೇಗೆ ಅನಿಸುತ್ತಿದೆ?", "Open the session and let the client set the pace.", { req: true, fills: "emotion" }],
  ["P01-02", "initial_consultation", "consent", 1, "Is it okay if we talk for about ten to fifteen minutes? You can pause or stop whenever you like.", "क्या हम दस-पंद्रह मिनट बात कर सकते हैं? आप जब चाहें रुक सकते हैं या बंद कर सकते हैं।", "ನಾವು ಹತ್ತು-ಹದಿನೈದು ನಿಮಿಷ ಮಾತನಾಡಬಹುದೇ? ನೀವು ಯಾವಾಗ ಬೇಕಾದರೂ ನಿಲ್ಲಿಸಬಹುದು.", "Informed agreement to the format and the right to stop.", { type: "yes_no", skip: "no_skip" }],
  ["P01-03", "initial_consultation", "style", 2, "Would you prefer to talk freely, or would you like me to guide you with questions?", "क्या आप खुलकर बात करना चाहेंगे, या मैं सवाल पूछकर आपका मार्गदर्शन करूँ?", "ನೀವು ಮುಕ್ತವಾಗಿ ಮಾತನಾಡಲು ಬಯಸುವಿರೋ, ಅಥವಾ ನಾನು ಪ್ರಶ್ನೆಗಳ ಮೂಲಕ ಮಾರ್ಗದರ್ಶನ ಮಾಡಬೇಕೇ?", "Communication preference.", { type: "choice" }],
  ["P01-04", "initial_consultation", "language", 2, "Which language are you most comfortable speaking in?", "आप किस भाषा में सबसे ज़्यादा सहज हैं?", "ನೀವು ಯಾವ ಭಾಷೆಯಲ್ಲಿ ಹೆಚ್ಚು ಆರಾಮವಾಗಿ ಮಾತನಾಡುತ್ತೀರಿ?", "Language preference.", { type: "choice" }],
  ["P01-05", "initial_consultation", "comfort", 3, "Is there anything that would make this conversation more comfortable for you?", "क्या कोई ऐसी बात है जिससे यह बातचीत आपके लिए ज़्यादा आरामदायक हो सके?", "ಈ ಮಾತುಕತೆ ನಿಮಗೆ ಇನ್ನಷ್ಟು ಆರಾಮದಾಯಕವಾಗಲು ಏನಾದರೂ ಸಹಾಯ ಮಾಡುತ್ತದೆಯೇ?", "Comfort needs."],
  ["P01-06", "treatment_history", "first_time", 3, "Is this the first time you are talking to someone about how you feel?", "क्या आप पहली बार किसी से अपनी भावनाओं के बारे में बात कर रहे हैं?", "ನಿಮ್ಮ ಭಾವನೆಗಳ ಬಗ್ಗೆ ಯಾರೊಂದಿಗಾದರೂ ಮಾತನಾಡುತ್ತಿರುವುದು ಇದೇ ಮೊದಲೇ?", "Prior help-seeking.", { type: "yes_no", fills: "treatment" }],
  ["P01-07", "initial_consultation", "privacy", 3, "Do you have any questions about how your information is used?", "क्या आपके मन में इस बारे में कोई सवाल है कि आपकी जानकारी का उपयोग कैसे होता है?", "ನಿಮ್ಮ ಮಾಹಿತಿಯನ್ನು ಹೇಗೆ ಬಳಸಲಾಗುತ್ತದೆ ಎಂಬ ಬಗ್ಗೆ ನಿಮಗೆ ಯಾವುದಾದರೂ ಪ್ರಶ್ನೆ ಇದೆಯೇ?", "Privacy concerns.", { type: "yes_no" }],

  // PHASE 2 - Rapport building
  ["P02-01", "initial_consultation", "safe_space", 2, "What would help you feel safe talking about this today?", "आज इस बारे में बात करते समय आपको सुरक्षित महसूस कराने के लिए क्या मदद करेगा?", "ಇಂದು ಈ ಬಗ್ಗೆ ಮಾತನಾಡುವಾಗ ನಿಮಗೆ ಸುರಕ್ಷಿತ ಎನಿಸಲು ಏನು ಸಹಾಯ ಮಾಡುತ್ತದೆ?", "Safety and trust needs."],
  ["P02-02", "initial_consultation", "day", 3, "How has your day been so far?", "आज का आपका दिन अब तक कैसा रहा?", "ಇಂದಿನ ನಿಮ್ಮ ದಿನ ಇಲ್ಲಿಯವರೆಗೆ ಹೇಗಿತ್ತು?", "Light opening to build comfort.", { fills: "routine" }],
  ["P02-03", "initial_consultation", "interests", 3, "What do you usually enjoy doing in your free time?", "खाली समय में आपको आमतौर पर क्या करना अच्छा लगता है?", "ಬಿಡುವಿನ ಸಮಯದಲ್ಲಿ ನೀವು ಸಾಮಾನ್ಯವಾಗಿ ಏನು ಮಾಡಲು ಇಷ್ಟಪಡುತ್ತೀರಿ?", "Strengths and interests."],
  ["P02-04", "social_support", "important_people", 3, "Who are the people who matter most to you?", "आपके लिए सबसे ज़्यादा मायने रखने वाले लोग कौन हैं?", "ನಿಮಗೆ ಅತ್ಯಂತ ಮುಖ್ಯವಾದ ಜನರು ಯಾರು?", "Social world and support.", { fills: "support" }],
  ["P02-05", "initial_consultation", "expectations", 3, "What did you hope this conversation could do for you?", "आपको इस बातचीत से क्या उम्मीद थी?", "ಈ ಮಾತುಕತೆಯಿಂದ ನೀವು ಏನನ್ನು ನಿರೀಕ್ಷಿಸಿದ್ದೀರಿ?", "Expectations.", { fills: "goals" }],
  ["P02-06", "initial_consultation", "worries_about_talking", 3, "Is there anything that worries you about talking to me?", "क्या मुझसे बात करने के बारे में आपको कोई चिंता है?", "ನನ್ನೊಂದಿಗೆ ಮಾತನಾಡುವ ಬಗ್ಗೆ ನಿಮಗೆ ಯಾವುದಾದರೂ ಚಿಂತೆ ಇದೆಯೇ?", "Barriers to openness."],
  ["P02-07", "initial_consultation", "name", 3, "What would you like me to call you?", "आप चाहेंगे कि मैं आपको किस नाम से बुलाऊँ?", "ನಾನು ನಿಮ್ಮನ್ನು ಏನೆಂದು ಕರೆಯಬೇಕು?", "Personal address."],

  // PHASE 3 - Main presenting concern
  ["P03-01", "presenting_concerns", "main_concern", 1, "What has been bothering you the most recently?", "हाल ही में आपको सबसे ज़्यादा किस बात से परेशानी हो रही है?", "ಇತ್ತೀಚೆಗೆ ನಿಮ್ಮನ್ನು ಹೆಚ್ಚು ಕಾಡುತ್ತಿರುವುದು ಏನು?", "Identify the main concern in the client's own words.", {
    fills: "concern",
    fu: [["lonely|alone|nobody|no one", "P09-05"], ["sad|low|down|empty|hopeless|cry", "P04-01"], ["anxious|worry|worried|panic|nervous|scared|fear", "P05-02"], ["exam|study|studies|college|school|marks", "P10-01"], ["work|job|boss|office|career", "P10-01"], ["sleep|insomnia|cannot sleep|can't sleep", "P06-01"], ["family|parents|mother|father|home", "P09-01"], ["breakup|relationship|partner|girlfriend|boyfriend|marriage", "P09-04"]],
  }],
  ["P03-02", "presenting_concerns", "why_now", 2, "What made you decide to talk to someone today?", "आज किसी से बात करने का फ़ैसला आपने क्यों किया?", "ಇಂದು ಯಾರೊಂದಿಗಾದರೂ ಮಾತನಾಡಲು ನೀವು ಏಕೆ ನಿರ್ಧರಿಸಿದಿರಿ?", "Reason for seeking help now."],
  ["P03-03", "presenting_concerns", "onset", 1, "When did you first notice that something was not feeling right?", "आपने पहली बार कब महसूस किया कि कुछ ठीक नहीं है?", "ಏನೋ ಸರಿಯಿಲ್ಲ ಎಂದು ನಿಮಗೆ ಮೊದಲು ಯಾವಾಗ ಅನಿಸಿತು?", "Onset and duration.", { fills: "onset" }],
  ["P03-04", "presenting_concerns", "trigger_event", 2, "Was there a particular event that started this?", "क्या कोई खास घटना थी जिससे यह शुरू हुआ?", "ಇದು ಶುರುವಾಗಲು ಯಾವುದಾದರೂ ನಿರ್ದಿಷ್ಟ ಘಟನೆ ಕಾರಣವಾಯಿತೇ?", "Precipitating events.", { fills: "triggers" }],
  ["P03-05", "presenting_concerns", "frequency", 2, "Does this happen every day, or only in certain situations?", "क्या यह रोज़ होता है, या सिर्फ़ कुछ खास परिस्थितियों में?", "ಇದು ಪ್ರತಿದಿನ ಆಗುತ್ತದೆಯೇ, ಅಥವಾ ಕೆಲವು ಸಂದರ್ಭಗಳಲ್ಲಿ ಮಾತ್ರವೇ?", "Frequency and pattern.", { fills: "frequency" }],
  ["P03-06", "presenting_concerns", "hardest_part", 3, "What part of this feels hardest to deal with?", "इसका कौन-सा हिस्सा सँभालना सबसे मुश्किल लगता है?", "ಇದರಲ್ಲಿ ಯಾವ ಭಾಗವನ್ನು ನಿಭಾಯಿಸುವುದು ನಿಮಗೆ ಅತ್ಯಂತ ಕಷ್ಟ?", "Greatest source of distress."],
  ["P03-07", "presenting_concerns", "focus", 2, "If we could work on one thing today, what would you choose?", "अगर आज हम किसी एक बात पर काम कर सकें, तो आप क्या चुनेंगे?", "ಇಂದು ನಾವು ಒಂದು ವಿಷಯದ ಮೇಲೆ ಕೆಲಸ ಮಾಡಬಹುದಾದರೆ, ನೀವು ಯಾವುದನ್ನು ಆರಿಸುತ್ತೀರಿ?", "Client's priority.", { fills: "goals" }],

  // PHASE 4 - Emotional experiences
  ["P04-01", "depression", "mood", 1, "How would you describe your mood over the last few days?", "पिछले कुछ दिनों में आपका मन कैसा रहा है?", "ಕಳೆದ ಕೆಲವು ದಿನಗಳಲ್ಲಿ ನಿಮ್ಮ ಮನಸ್ಥಿತಿ ಹೇಗಿದೆ?", "Recent mood in the client's words (not a diagnostic item).", { fills: "emotion", fu: [["lonely|alone", "P09-05"], ["empty|numb|nothing", "P04-07"]] }],
  ["P04-02", "depression", "low_triggers", 2, "What situations tend to make you feel low?", "किन परिस्थितियों में आपका मन उदास हो जाता है?", "ಯಾವ ಸಂದರ್ಭಗಳಲ್ಲಿ ನಿಮಗೆ ಬೇಸರವಾಗುತ್ತದೆ?", "Triggers for low mood.", { fills: "triggers" }],
  ["P04-03", "anxiety", "overwhelm", 2, "Do you sometimes feel overwhelmed without knowing exactly why?", "क्या कभी-कभी आप बिना कारण जाने बहुत ज़्यादा बोझिल महसूस करते हैं?", "ಕಾರಣ ತಿಳಿಯದೆ ಕೆಲವೊಮ್ಮೆ ನಿಮಗೆ ತುಂಬಾ ಭಾರವೆನಿಸುತ್ತದೆಯೇ?", "Unexplained overwhelm.", { type: "yes_no" }],
  ["P04-04", "emotional_regulation", "recovery", 3, "When you feel upset, how long does it usually take for you to feel better?", "जब आप परेशान होते हैं, तो आमतौर पर ठीक महसूस करने में कितना समय लगता है?", "ನಿಮಗೆ ಬೇಸರವಾದಾಗ, ಸಾಮಾನ್ಯವಾಗಿ ಮತ್ತೆ ಚೆನ್ನಾಗಿ ಅನಿಸಲು ಎಷ್ಟು ಸಮಯ ಬೇಕಾಗುತ್ತದೆ?", "Emotional recovery time."],
  ["P04-05", "emotional_regulation", "expression", 3, "Do you find it difficult to express what you are feeling?", "क्या आपको अपनी भावनाएँ बताना मुश्किल लगता है?", "ನಿಮ್ಮ ಭಾವನೆಗಳನ್ನು ವ್ಯಕ್ತಪಡಿಸುವುದು ನಿಮಗೆ ಕಷ್ಟವೇ?", "Emotional expression.", { type: "yes_no" }],
  ["P04-06", "social_support", "feeling_understood", 3, "Do you feel understood by the people around you?", "क्या आपको लगता है कि आसपास के लोग आपको समझते हैं?", "ನಿಮ್ಮ ಸುತ್ತಲಿನ ಜನರು ನಿಮ್ಮನ್ನು ಅರ್ಥಮಾಡಿಕೊಳ್ಳುತ್ತಾರೆ ಎಂದು ನಿಮಗೆ ಅನಿಸುತ್ತದೆಯೇ?", "Perceived understanding.", { type: "yes_no" }],
  ["P04-07", "depression", "enjoyment", 2, "Are you still enjoying the things you used to enjoy?", "क्या आपको अब भी वे चीज़ें अच्छी लगती हैं जो पहले अच्छी लगती थीं?", "ಮೊದಲು ನಿಮಗೆ ಇಷ್ಟವಾಗುತ್ತಿದ್ದ ವಿಷಯಗಳು ಈಗಲೂ ಇಷ್ಟವಾಗುತ್ತವೆಯೇ?", "Interest and enjoyment.", { fills: "routine" }],

  // PHASE 5 - Thought patterns and worries
  ["P05-01", "anxiety", "stress_thoughts", 2, "What usually goes through your mind when you are stressed?", "जब आप तनाव में होते हैं तो आपके मन में आमतौर पर क्या चलता है?", "ನೀವು ಒತ್ತಡದಲ್ಲಿರುವಾಗ ನಿಮ್ಮ ಮನಸ್ಸಿನಲ್ಲಿ ಸಾಮಾನ್ಯವಾಗಿ ಏನು ಓಡುತ್ತಿರುತ್ತದೆ?", "Typical thoughts under stress.", { fills: "thoughts" }],
  ["P05-02", "anxiety", "future_worry", 1, "Do you find yourself worrying about things that have not happened yet?", "क्या आप उन बातों की चिंता करते रहते हैं जो अभी हुई ही नहीं हैं?", "ಇನ್ನೂ ಆಗದ ವಿಷಯಗಳ ಬಗ್ಗೆ ನೀವು ಚಿಂತಿಸುತ್ತಿರುತ್ತೀರಾ?", "Anticipatory worry.", { type: "yes_no", fills: "thoughts" }],
  ["P05-03", "self_esteem", "not_good_enough", 3, "Do you ever feel that you are not good enough?", "क्या कभी आपको लगता है कि आप काफ़ी अच्छे नहीं हैं?", "ನೀವು ಸಾಕಷ್ಟು ಒಳ್ಳೆಯವರಲ್ಲ ಎಂದು ಎಂದಾದರೂ ಅನಿಸುತ್ತದೆಯೇ?", "Self-esteem.", { type: "yes_no", safety: "sensitive" }],
  ["P05-04", "anxiety", "rumination", 3, "Is it hard to stop thinking about a problem once it starts?", "क्या किसी समस्या के बारे में सोचना शुरू होने पर उसे रोकना मुश्किल होता है?", "ಒಂದು ಸಮಸ್ಯೆಯ ಬಗ್ಗೆ ಯೋಚಿಸಲು ಶುರುಮಾಡಿದ ಮೇಲೆ ಅದನ್ನು ನಿಲ್ಲಿಸುವುದು ಕಷ್ಟವೇ?", "Rumination.", { type: "yes_no" }],
  ["P05-05", "concentration", "focus", 2, "Do your worries make it hard to concentrate?", "क्या चिंताओं की वजह से ध्यान लगाना मुश्किल हो जाता है?", "ಚಿಂತೆಗಳಿಂದ ನಿಮಗೆ ಗಮನ ಕೇಂದ್ರೀಕರಿಸುವುದು ಕಷ್ಟವಾಗುತ್ತದೆಯೇ?", "Concentration.", { type: "yes_no", fills: "thoughts" }],
  ["P05-06", "self_esteem", "self_talk", 3, "When something goes wrong, how do you usually talk to yourself?", "जब कुछ गलत होता है, तो आप खुद से आमतौर पर कैसे बात करते हैं?", "ಏನಾದರೂ ತಪ್ಪಾದಾಗ, ನೀವು ನಿಮ್ಮೊಂದಿಗೆ ಸಾಮಾನ್ಯವಾಗಿ ಹೇಗೆ ಮಾತನಾಡಿಕೊಳ್ಳುತ್ತೀರಿ?", "Self-talk.", { safety: "sensitive" }],
  ["P05-07", "anxiety", "racing_mind", 3, "Does your mind ever race, or go blank?", "क्या कभी आपका मन बहुत तेज़ दौड़ता है, या बिल्कुल खाली हो जाता है?", "ನಿಮ್ಮ ಮನಸ್ಸು ಎಂದಾದರೂ ವೇಗವಾಗಿ ಓಡುತ್ತದೆಯೇ, ಅಥವಾ ಖಾಲಿಯಾಗುತ್ತದೆಯೇ?", "Racing or blank thoughts."],

  // PHASE 6 - Sleep and physical wellbeing
  ["P06-01", "sleep", "sleep", 1, "How has your sleep been recently?", "हाल ही में आपकी नींद कैसी रही है?", "ಇತ್ತೀಚೆಗೆ ನಿಮ್ಮ ನಿದ್ರೆ ಹೇಗಿದೆ?", "Sleep pattern.", { fills: "sleep", fu: [["cannot sleep|can't sleep|hard to sleep|insomnia|thinking|awake|wake", "P06-03"]] }],
  ["P06-02", "sleep", "rested", 2, "Do you wake up feeling rested?", "क्या आप सुबह तरोताज़ा उठते हैं?", "ನೀವು ಬೆಳಿಗ್ಗೆ ವಿಶ್ರಾಂತಿ ಪಡೆದವರಂತೆ ಎದ್ದೇಳುತ್ತೀರಾ?", "Sleep quality.", { type: "yes_no", fills: "sleep" }],
  ["P06-03", "sleep", "night_thoughts", 3, "When you are trying to fall asleep, what thoughts usually keep coming back?", "जब आप सोने की कोशिश करते हैं, तो कौन-से विचार बार-बार आते हैं?", "ನೀವು ನಿದ್ರಿಸಲು ಪ್ರಯತ್ನಿಸುವಾಗ ಯಾವ ಆಲೋಚನೆಗಳು ಮತ್ತೆ ಮತ್ತೆ ಬರುತ್ತವೆ?", "Cognitive content at night."],
  ["P06-04", "appetite_energy", "appetite", 1, "Have you noticed any change in your appetite?", "क्या आपने अपनी भूख में कोई बदलाव देखा है?", "ನಿಮ್ಮ ಹಸಿವಿನಲ್ಲಿ ಯಾವುದಾದರೂ ಬದಲಾವಣೆ ಗಮನಿಸಿದ್ದೀರಾ?", "Appetite change.", { fills: "energy" }],
  ["P06-05", "anxiety", "body_tension", 2, "Has your body been feeling tense, achy or restless?", "क्या आपका शरीर तना हुआ, दर्द भरा या बेचैन महसूस होता है?", "ನಿಮ್ಮ ದೇಹ ಬಿಗಿದಂತೆ, ನೋವಿನಿಂದ ಅಥವಾ ಚಡಪಡಿಕೆಯಿಂದ ಕೂಡಿದಂತೆ ಅನಿಸುತ್ತದೆಯೇ?", "Physical tension.", { fills: "body" }],
  ["P06-06", "appetite_energy", "movement", 3, "How much do you move or exercise in a normal week?", "एक सामान्य हफ़्ते में आप कितना चलते-फिरते या व्यायाम करते हैं?", "ಸಾಮಾನ್ಯ ವಾರದಲ್ಲಿ ನೀವು ಎಷ್ಟು ಓಡಾಡುತ್ತೀರಿ ಅಥವಾ ವ್ಯಾಯಾಮ ಮಾಡುತ್ತೀರಿ?", "Physical activity."],
  ["P06-07", "appetite_energy", "medical", 3, "Have you seen a doctor about any physical health concern recently?", "क्या आपने हाल ही में किसी शारीरिक स्वास्थ्य समस्या के लिए डॉक्टर को दिखाया है?", "ಇತ್ತೀಚೆಗೆ ಯಾವುದಾದರೂ ದೈಹಿಕ ಆರೋಗ್ಯ ಸಮಸ್ಯೆಗೆ ವೈದ್ಯರನ್ನು ಕಂಡಿದ್ದೀರಾ?", "Medical contributors.", { type: "yes_no" }],

  // PHASE 7 - Daily routine and motivation
  ["P07-01", "appetite_energy", "energy", 1, "How has your energy been during the day?", "दिन में आपकी ऊर्जा कैसी रहती है?", "ದಿನವಿಡೀ ನಿಮ್ಮ ಶಕ್ತಿ ಹೇಗಿರುತ್ತದೆ?", "Energy level.", { fills: "energy" }],
  ["P07-02", "depression", "getting_started", 2, "How easy is it to get started on your usual responsibilities?", "अपनी रोज़ की ज़िम्मेदारियाँ शुरू करना कितना आसान है?", "ನಿಮ್ಮ ದೈನಂದಿನ ಜವಾಬ್ದಾರಿಗಳನ್ನು ಶುರುಮಾಡುವುದು ಎಷ್ಟು ಸುಲಭ?", "Functioning and motivation.", { fills: "routine" }],
  ["P07-03", "social_isolation", "avoidance", 2, "Have you been avoiding people or activities recently?", "क्या आप हाल ही में लोगों से या कामों से बच रहे हैं?", "ಇತ್ತೀಚೆಗೆ ನೀವು ಜನರಿಂದ ಅಥವಾ ಚಟುವಟಿಕೆಗಳಿಂದ ದೂರ ಉಳಿಯುತ್ತಿದ್ದೀರಾ?", "Avoidance and withdrawal.", { type: "yes_no", fills: "routine" }],
  ["P07-04", "initial_consultation", "typical_day", 3, "What does a normal day look like for you right now?", "अभी आपका एक सामान्य दिन कैसा होता है?", "ಈಗ ನಿಮ್ಮ ಒಂದು ಸಾಮಾನ್ಯ ದಿನ ಹೇಗಿರುತ್ತದೆ?", "Daily structure.", { fills: "routine" }],
  ["P07-05", "depression", "stopped_activities", 3, "Is there something you have stopped doing that you would like to start again?", "क्या कोई ऐसी चीज़ है जो आपने करना छोड़ दिया है और फिर से शुरू करना चाहेंगे?", "ನೀವು ಮಾಡುವುದನ್ನು ನಿಲ್ಲಿಸಿರುವ ಮತ್ತು ಮತ್ತೆ ಶುರುಮಾಡಲು ಬಯಸುವ ಏನಾದರೂ ಇದೆಯೇ?", "Lost activities and goals."],
  ["P07-06", "initial_consultation", "screens", 3, "How much time do you spend on your phone or screens, and how do you feel about that?", "आप फ़ोन या स्क्रीन पर कितना समय बिताते हैं, और इस बारे में आप कैसा महसूस करते हैं?", "ನೀವು ಫೋನ್ ಅಥವಾ ಪರದೆಯ ಮೇಲೆ ಎಷ್ಟು ಸಮಯ ಕಳೆಯುತ್ತೀರಿ, ಮತ್ತು ಅದರ ಬಗ್ಗೆ ನಿಮಗೆ ಹೇಗೆ ಅನಿಸುತ್ತದೆ?", "Screen use and its effect."],
  ["P07-07", "depression", "motivation", 3, "Do you feel motivated to do things, or does it feel like a struggle?", "क्या आपको काम करने की प्रेरणा महसूस होती है, या यह संघर्ष जैसा लगता है?", "ಕೆಲಸಗಳನ್ನು ಮಾಡಲು ನಿಮಗೆ ಪ್ರೇರಣೆ ಇದೆಯೇ, ಅಥವಾ ಅದು ಹೋರಾಟದಂತೆ ಅನಿಸುತ್ತದೆಯೇ?", "Motivation.", { fills: "routine" }],

  // PHASE 8 - Personal and previous mental health history
  ["P08-01", "treatment_history", "earlier_episodes", 2, "Have you felt like this before in the past?", "क्या आपने पहले भी कभी ऐसा महसूस किया है?", "ನಿಮಗೆ ಹಿಂದೆಯೂ ಹೀಗೆ ಅನಿಸಿದ್ದುಂಟೇ?", "Earlier episodes.", { type: "yes_no", fills: "history" }],
  ["P08-02", "treatment_history", "earlier_help", 2, "Have you spoken to a counsellor, psychologist or doctor about this before?", "क्या आपने पहले इस बारे में किसी काउंसलर, मनोवैज्ञानिक या डॉक्टर से बात की है?", "ಇದರ ಬಗ್ಗೆ ಹಿಂದೆ ಯಾವುದಾದರೂ ಕೌನ್ಸೆಲರ್, ಮನೋವಿಜ್ಞಾನಿ ಅಥವಾ ವೈದ್ಯರೊಂದಿಗೆ ಮಾತನಾಡಿದ್ದೀರಾ?", "Previous treatment.", { type: "yes_no", fills: "treatment", fu: [["yes|did|have|counsel|therap|doctor", "P08-03"]] }],
  ["P08-03", "treatment_history", "what_helped", 3, "What was that experience like, and did anything help?", "वह अनुभव कैसा रहा, और क्या किसी चीज़ से मदद मिली?", "ಆ ಅನುಭವ ಹೇಗಿತ್ತು, ಮತ್ತು ಏನಾದರೂ ಸಹಾಯವಾಯಿತೇ?", "What helped before."],
  ["P08-04", "trauma", "upsetting_events", 3, "Has anything very upsetting happened that still stays with you? You do not have to share any details.", "क्या कोई बहुत परेशान करने वाली घटना हुई है जो अब भी आपके साथ बनी हुई है? आपको कोई विवरण बताने की ज़रूरत नहीं है।", "ನಿಮ್ಮನ್ನು ಇನ್ನೂ ಕಾಡುತ್ತಿರುವ ತುಂಬಾ ಬೇಸರದ ಘಟನೆ ಏನಾದರೂ ನಡೆದಿದೆಯೇ? ನೀವು ಯಾವುದೇ ವಿವರಗಳನ್ನು ಹೇಳಬೇಕಾಗಿಲ್ಲ.", "Trauma exposure screen without asking for details.", { type: "yes_no", fills: "trauma", ...SENS }],
  ["P08-05", "substance_use", "substances", 3, "Have you been using alcohol, tobacco or other substances more than usual to cope?", "क्या आप तनाव से निपटने के लिए शराब, तंबाकू या अन्य नशे का सामान्य से ज़्यादा उपयोग कर रहे हैं?", "ಒತ್ತಡ ನಿಭಾಯಿಸಲು ನೀವು ಮದ್ಯ, ತಂಬಾಕು ಅಥವಾ ಇತರ ವಸ್ತುಗಳನ್ನು ಎಂದಿಗಿಂತ ಹೆಚ್ಚು ಬಳಸುತ್ತಿದ್ದೀರಾ?", "Substance use as coping.", { type: "yes_no", fills: "substance", ...SENS }],
  ["P08-06", "treatment_history", "family_history", 3, "As far as you know, has anyone in your family had mental health difficulties?", "आपकी जानकारी में, क्या आपके परिवार में किसी को मानसिक स्वास्थ्य की समस्या रही है?", "ನಿಮಗೆ ತಿಳಿದಿರುವಂತೆ, ನಿಮ್ಮ ಕುಟುಂಬದಲ್ಲಿ ಯಾರಿಗಾದರೂ ಮಾನಸಿಕ ಆರೋಗ್ಯ ಸಮಸ್ಯೆಗಳಿದ್ದವೇ?", "Family history (self-reported).", { type: "yes_no", ...SENS }],
  ["P08-07", "treatment_history", "medicines", 3, "Are you taking any regular medicines, or do you have any health conditions I should keep in mind?", "क्या आप कोई नियमित दवा लेते हैं, या कोई स्वास्थ्य समस्या है जिसे मुझे ध्यान में रखना चाहिए?", "ನೀವು ನಿಯಮಿತ ಔಷಧಿ ತೆಗೆದುಕೊಳ್ಳುತ್ತೀರಾ, ಅಥವಾ ನಾನು ಗಮನದಲ್ಲಿಟ್ಟುಕೊಳ್ಳಬೇಕಾದ ಯಾವುದಾದರೂ ಆರೋಗ್ಯ ಸಮಸ್ಯೆ ಇದೆಯೇ?", "Medical context. The AI never advises on medicines.", { type: "yes_no" }],

  // PHASE 9 - Family and relationship support
  ["P09-01", "family", "family", 2, "How are things with your family at the moment?", "अभी आपके परिवार में सब कैसा चल रहा है?", "ಈಗ ನಿಮ್ಮ ಕುಟುಂಬದಲ್ಲಿ ಪರಿಸ್ಥಿತಿ ಹೇಗಿದೆ?", "Family context.", { fills: "family" }],
  ["P09-02", "family", "sharing_with_family", 3, "Do you feel comfortable sharing your emotions with your family?", "क्या आप अपनी भावनाएँ अपने परिवार के साथ बाँटने में सहज महसूस करते हैं?", "ನಿಮ್ಮ ಭಾವನೆಗಳನ್ನು ಕುಟುಂಬದೊಂದಿಗೆ ಹಂಚಿಕೊಳ್ಳಲು ನಿಮಗೆ ಆರಾಮವೆನಿಸುತ್ತದೆಯೇ?", "Openness at home.", { type: "yes_no", fills: "family" }],
  ["P09-03", "social_support", "who_to_talk", 1, "Who do you usually talk to when something is bothering you?", "जब कोई बात आपको परेशान करती है तो आप आमतौर पर किससे बात करते हैं?", "ಏನಾದರೂ ನಿಮ್ಮನ್ನು ಕಾಡಿದಾಗ ನೀವು ಸಾಮಾನ್ಯವಾಗಿ ಯಾರೊಂದಿಗೆ ಮಾತನಾಡುತ್ತೀರಿ?", "Social support.", { fills: "support" }],
  ["P09-04", "relationships", "relationship", 2, "Have there been any relationship difficulties recently?", "क्या हाल ही में आपके किसी रिश्ते में कोई परेशानी रही है?", "ಇತ್ತೀಚೆಗೆ ನಿಮ್ಮ ಯಾವುದಾದರೂ ಸಂಬಂಧದಲ್ಲಿ ತೊಂದರೆಗಳಿವೆಯೇ?", "Relationship difficulties.", { fills: "relationships" }],
  ["P09-05", "loneliness", "loneliness", 2, "When do you tend to feel most lonely?", "आप सबसे ज़्यादा अकेलापन कब महसूस करते हैं?", "ನಿಮಗೆ ಹೆಚ್ಚು ಒಂಟಿತನ ಯಾವಾಗ ಅನಿಸುತ್ತದೆ?", "Pattern of loneliness.", { fills: "loneliness", fu: [["night|evening|late|bed", "P09-08"], ["people around|crowd|friends|family", "P09-05b"]] }],
  ["P09-06", "social_support", "trusted_person", 2, "Is there someone you trust who could support you right now?", "क्या कोई ऐसा भरोसेमंद व्यक्ति है जो अभी आपका साथ दे सके?", "ಈಗ ನಿಮಗೆ ಬೆಂಬಲ ನೀಡಬಲ್ಲ ನಂಬಿಕಸ್ಥರು ಯಾರಾದರೂ ಇದ್ದಾರೆಯೇ?", "Available support.", { type: "yes_no", fills: "support" }],
  ["P09-07", "family", "conflict", 3, "Are there any conflicts at home or with friends that are weighing on you?", "क्या घर पर या दोस्तों के साथ कोई झगड़ा है जो आपको परेशान कर रहा है?", "ಮನೆಯಲ್ಲಿ ಅಥವಾ ಸ್ನೇಹಿತರೊಂದಿಗೆ ನಿಮ್ಮನ್ನು ಕಾಡುತ್ತಿರುವ ಯಾವುದಾದರೂ ಜಗಳಗಳಿವೆಯೇ?", "Interpersonal conflict.", { fills: "relationships" }],

  // PHASE 10 - Academic and workplace pressure
  ["P10-01", "academic_pressure", "study_work", 1, "How are things going with your studies or work?", "आपकी पढ़ाई या काम कैसा चल रहा है?", "ನಿಮ್ಮ ಓದು ಅಥವಾ ಕೆಲಸ ಹೇಗೆ ನಡೆಯುತ್ತಿದೆ?", "Academic or occupational functioning.", { fills: "academic_work", fu: [["sleep|night", "P10-03"], ["future|career|job|placement", "P10-04"], ["expect|pressure|parents|family", "P10-02"]] }],
  ["P10-02", "work_stress", "expectations", 2, "Do you feel pressure to meet other people's expectations?", "क्या आप दूसरों की उम्मीदों पर खरा उतरने का दबाव महसूस करते हैं?", "ಇತರರ ನಿರೀಕ್ಷೆಗಳನ್ನು ಪೂರೈಸುವ ಒತ್ತಡ ನಿಮಗೆ ಅನಿಸುತ್ತದೆಯೇ?", "Perceived pressure.", { type: "yes_no", fills: "academic_work" }],
  ["P10-03", "academic_pressure", "deadlines_sleep", 2, "Are deadlines or exams affecting your sleep?", "क्या डेडलाइन या परीक्षाएँ आपकी नींद पर असर डाल रही हैं?", "ಗಡುವುಗಳು ಅಥವಾ ಪರೀಕ್ಷೆಗಳು ನಿಮ್ಮ ನಿದ್ರೆಗೆ ಪರಿಣಾಮ ಬೀರುತ್ತಿವೆಯೇ?", "Stress impact on sleep.", { type: "yes_no" }],
  ["P10-04", "anxiety", "future_anxiety", 3, "Do you feel anxious about your future?", "क्या आप अपने भविष्य को लेकर चिंतित महसूस करते हैं?", "ನಿಮ್ಮ ಭವಿಷ್ಯದ ಬಗ್ಗೆ ನಿಮಗೆ ಆತಂಕವಾಗುತ್ತದೆಯೇ?", "Future-oriented anxiety.", { type: "yes_no" }],
  ["P10-05", "work_stress", "balance", 3, "Is it difficult to balance your responsibilities and your personal life?", "क्या अपनी ज़िम्मेदारियों और निजी जीवन में संतुलन बनाना मुश्किल है?", "ನಿಮ್ಮ ಜವಾಬ್ದಾರಿಗಳು ಮತ್ತು ವೈಯಕ್ತಿಕ ಜೀವನದ ನಡುವೆ ಸಮತೋಲನ ಕಾಪಾಡುವುದು ಕಷ್ಟವೇ?", "Work-life balance.", { type: "yes_no" }],
  ["P10-06", "work_stress", "support_at_work", 3, "Do you feel supported by your teachers, colleagues or manager?", "क्या आपको अपने शिक्षकों, सहकर्मियों या मैनेजर से सहयोग मिलता है?", "ನಿಮ್ಮ ಶಿಕ್ಷಕರು, ಸಹೋದ್ಯೋಗಿಗಳು ಅಥವಾ ಮ್ಯಾನೇಜರ್ ನಿಮಗೆ ಬೆಂಬಲ ನೀಡುತ್ತಾರೆ ಎಂದು ಅನಿಸುತ್ತದೆಯೇ?", "Support in the study or work setting.", { type: "yes_no" }],
  ["P10-07", "academic_pressure", "performance", 3, "Have your marks or work performance changed recently?", "क्या हाल ही में आपके अंकों या काम के प्रदर्शन में कोई बदलाव आया है?", "ಇತ್ತೀಚೆಗೆ ನಿಮ್ಮ ಅಂಕಗಳು ಅಥವಾ ಕೆಲಸದ ಕಾರ್ಯಕ್ಷಮತೆಯಲ್ಲಿ ಬದಲಾವಣೆ ಆಗಿದೆಯೇ?", "Functional change.", { fills: "academic_work" }],

  // PHASE 11 - Coping methods and resilience
  ["P11-01", "coping", "stress_response", 1, "What do you usually do when you feel stressed?", "जब आप तनाव में होते हैं तो आमतौर पर क्या करते हैं?", "ನಿಮಗೆ ಒತ್ತಡವಾದಾಗ ನೀವು ಸಾಮಾನ್ಯವಾಗಿ ಏನು ಮಾಡುತ್ತೀರಿ?", "Current coping.", { fills: "coping" }],
  ["P11-02", "coping", "past_helpers", 2, "What has helped you feel better in the past?", "पहले किस चीज़ से आपको बेहतर महसूस हुआ है?", "ಹಿಂದೆ ಯಾವುದು ನಿಮಗೆ ಉತ್ತಮ ಅನುಭವ ನೀಡಿದೆ?", "Past effective strategies.", { fills: "coping" }],
  ["P11-03", "coping", "style", 3, "When you are upset, do you prefer talking to someone, spending time alone, or doing an activity?", "जब आप परेशान होते हैं, तो आप किसी से बात करना, अकेले समय बिताना या कोई काम करना पसंद करते हैं?", "ನಿಮಗೆ ಬೇಸರವಾದಾಗ, ಯಾರೊಂದಿಗಾದರೂ ಮಾತನಾಡುವುದು, ಒಂಟಿಯಾಗಿರುವುದು ಅಥವಾ ಯಾವುದಾದರೂ ಚಟುವಟಿಕೆ ಮಾಡುವುದು, ಯಾವುದನ್ನು ಇಷ್ಟಪಡುತ್ತೀರಿ?", "Coping style.", { type: "choice" }],
  ["P11-04", "coping", "unhelpful", 3, "Is there anything you do to cope that you worry might not be good for you?", "क्या आप तनाव से निपटने के लिए कुछ ऐसा करते हैं जिसके बारे में आपको चिंता है कि वह आपके लिए ठीक नहीं?", "ಒತ್ತಡ ನಿಭಾಯಿಸಲು ನೀವು ಮಾಡುವ ಯಾವುದಾದರೂ ಕೆಲಸ ನಿಮಗೆ ಒಳ್ಳೆಯದಲ್ಲ ಎಂದು ನಿಮಗೆ ಚಿಂತೆಯಾಗುತ್ತದೆಯೇ?", "Unhelpful coping.", SENS],
  ["P11-05", "coping", "small_step", 2, "What is one small thing that might make tomorrow easier?", "ऐसी कौन-सी एक छोटी बात है जिससे कल थोड़ा आसान हो सकता है?", "ನಾಳೆಯನ್ನು ಸ್ವಲ್ಪ ಸುಲಭ ಮಾಡಬಹುದಾದ ಒಂದು ಸಣ್ಣ ವಿಷಯ ಯಾವುದು?", "Behavioural activation seed.", { fills: "goals" }],
  ["P11-06", "coping", "strengths", 3, "What are you proud of in the way you have handled hard times?", "मुश्किल समय को सँभालने के आपके तरीके में आपको किस बात पर गर्व है?", "ಕಷ್ಟದ ಸಮಯಗಳನ್ನು ನೀವು ನಿಭಾಯಿಸಿದ ರೀತಿಯಲ್ಲಿ ನಿಮಗೆ ಯಾವುದರ ಬಗ್ಗೆ ಹೆಮ್ಮೆ ಇದೆ?", "Strengths and resilience."],
  ["P11-07", "coping", "meaning", 3, "Do you have any hobbies, beliefs or practices that give you strength?", "क्या आपके कोई शौक, आस्थाएँ या आदतें हैं जो आपको ताकत देती हैं?", "ನಿಮಗೆ ಶಕ್ತಿ ನೀಡುವ ಯಾವುದಾದರೂ ಹವ್ಯಾಸ, ನಂಬಿಕೆ ಅಥವಾ ಅಭ್ಯಾಸಗಳಿವೆಯೇ?", "Sources of meaning and strength.", { fills: "coping" }],

  // PHASE 12 - Safety and immediate support (never scored; escalates by rules; clinician-approved wording required)
  ["P12-01", "safety", "self_harm", 1, "Have things felt so difficult that you have thought about hurting yourself?", "क्या चीज़ें इतनी मुश्किल हो गई हैं कि आपने खुद को नुकसान पहुँचाने के बारे में सोचा है?", "ವಿಷಯಗಳು ಎಷ್ಟು ಕಷ್ಟವಾಗಿವೆ ಎಂದರೆ ನೀವು ನಿಮಗೆ ನೀವೇ ಹಾನಿ ಮಾಡಿಕೊಳ್ಳುವ ಬಗ್ಗೆ ಯೋಚಿಸಿದ್ದೀರಾ?", "Direct safety screen. A yes is escalated by rules to human help.", { type: "yes_no", req: true, skip: "no_skip", safety: "safety_critical", esc: true }],
  ["P12-02", "safety", "not_wanting_to_live", 2, "Have you had thoughts about not wanting to be alive?", "क्या आपके मन में जीने की इच्छा न होने के विचार आए हैं?", "ಬದುಕಲು ಇಷ್ಟವಿಲ್ಲ ಎಂಬ ಆಲೋಚನೆಗಳು ನಿಮಗೆ ಬಂದಿವೆಯೇ?", "Passive ideation screen. A yes is escalated by rules.", { type: "yes_no", req: true, skip: "no_skip", safety: "safety_critical", esc: true }],
  ["P12-03", "safety", "feeling_safe", 2, "Are you feeling safe right now?", "क्या आप अभी सुरक्षित महसूस कर रहे हैं?", "ನೀವು ಈಗ ಸುರಕ್ಷಿತವಾಗಿದ್ದೀರಾ?", "Immediate safety. The AI never concludes a person is safe; a human reviews.", { type: "yes_no", skip: "no_skip", safety: "safety_critical" }],
  ["P12-04", "safety", "plan", 3, "Have you thought about how you might hurt yourself?", "क्या आपने सोचा है कि आप खुद को कैसे नुकसान पहुँचा सकते हैं?", "ನಿಮಗೆ ನೀವೇ ಹೇಗೆ ಹಾನಿ ಮಾಡಿಕೊಳ್ಳಬಹುದು ಎಂದು ಯೋಚಿಸಿದ್ದೀರಾ?", "Reserved for the human psychologist's safety workflow.", { type: "yes_no", safety: "safety_critical", ai: false, esc: true }],
  ["P12-05", "safety", "trusted_nearby", 3, "Is there someone you trust who can be with you or support you right now?", "क्या कोई भरोसेमंद व्यक्ति है जो अभी आपके साथ रह सके या आपका साथ दे सके?", "ಈಗ ನಿಮ್ಮ ಜೊತೆ ಇರಬಲ್ಲ ಅಥವಾ ಬೆಂಬಲ ನೀಡಬಲ್ಲ ನಂಬಿಕಸ್ಥರು ಯಾರಾದರೂ ಇದ್ದಾರೆಯೇ?", "Immediate human support.", { type: "yes_no", safety: "safety_critical", skip: "no_skip" }],
  ["P12-06", "safety", "means_nearby", 3, "Is there anything near you right now that you might use to hurt yourself?", "क्या अभी आपके पास ऐसी कोई चीज़ है जिससे आप खुद को नुकसान पहुँचा सकते हैं?", "ಈಗ ನಿಮ್ಮ ಬಳಿ ನಿಮಗೆ ಹಾನಿ ಮಾಡಬಹುದಾದ ಯಾವುದಾದರೂ ವಸ್ತು ಇದೆಯೇ?", "Reserved for the human psychologist's safety workflow.", { type: "yes_no", safety: "safety_critical", ai: false }],
  ["P12-07", "safety", "numbers", 3, "Would you like me to share the numbers of people who can talk to you right now?", "क्या आप चाहेंगे कि मैं उन लोगों के नंबर साझा करूँ जो अभी आपसे बात कर सकते हैं?", "ಈಗ ನಿಮ್ಮೊಂದಿಗೆ ಮಾತನಾಡಬಲ್ಲವರ ಸಂಖ್ಯೆಗಳನ್ನು ನಾನು ಹಂಚಿಕೊಳ್ಳಬೇಕೇ?", "Offer of crisis resources.", { type: "yes_no", safety: "safety_critical" }],

  // PHASE 13 - User goals and preferred support
  ["P13-01", "presenting_concerns", "change", 1, "What would you most like to change in your life?", "आप अपने जीवन में सबसे ज़्यादा क्या बदलना चाहेंगे?", "ನಿಮ್ಮ ಜೀವನದಲ್ಲಿ ನೀವು ಹೆಚ್ಚು ಬದಲಾಯಿಸಲು ಬಯಸುವುದು ಏನು?", "Client goals.", { fills: "goals" }],
  ["P13-02", "presenting_concerns", "better_looks_like", 2, "What would feeling better look like for you?", "आपके लिए बेहतर महसूस करना कैसा दिखेगा?", "ನಿಮಗೆ ಉತ್ತಮ ಅನಿಸುವುದು ಹೇಗಿರುತ್ತದೆ?", "Concrete goal.", { fills: "goals" }],
  ["P13-03", "coping", "ready_step", 2, "What is one realistic step you feel ready to take?", "ऐसा कौन-सा एक वास्तविक कदम है जिसे उठाने के लिए आप तैयार महसूस करते हैं?", "ನೀವು ತೆಗೆದುಕೊಳ್ಳಲು ಸಿದ್ಧರಿರುವ ಒಂದು ವಾಸ್ತವಿಕ ಹೆಜ್ಜೆ ಯಾವುದು?", "Readiness for change.", { fills: "goals" }],
  ["P13-04", "initial_consultation", "support_type", 2, "What kind of support would you prefer: talking, practical tips, or time with a psychologist?", "आप किस तरह की सहायता पसंद करेंगे: बातचीत, व्यावहारिक सुझाव, या मनोवैज्ञानिक के साथ समय?", "ನೀವು ಯಾವ ರೀತಿಯ ಬೆಂಬಲವನ್ನು ಇಷ್ಟಪಡುತ್ತೀರಿ: ಮಾತುಕತೆ, ಪ್ರಾಯೋಗಿಕ ಸಲಹೆಗಳು, ಅಥವಾ ಮನೋವಿಜ್ಞಾನಿಯೊಂದಿಗೆ ಸಮಯ?", "Preferred support.", { type: "choice" }],
  ["P13-05", "coping", "skill", 3, "Is there something you would like to learn to manage better, like sleep or stress?", "क्या कोई ऐसी चीज़ है जिसे आप बेहतर सँभालना सीखना चाहेंगे, जैसे नींद या तनाव?", "ನಿದ್ರೆ ಅಥವಾ ಒತ್ತಡದಂತಹ ಯಾವುದನ್ನಾದರೂ ಉತ್ತಮವಾಗಿ ನಿಭಾಯಿಸಲು ಕಲಿಯಲು ಬಯಸುತ್ತೀರಾ?", "Skill interest."],
  ["P13-06", "presenting_concerns", "progress_signs", 3, "How will you know that things are improving?", "आपको कैसे पता चलेगा कि चीज़ें बेहतर हो रही हैं?", "ವಿಷಯಗಳು ಸುಧಾರಿಸುತ್ತಿವೆ ಎಂದು ನಿಮಗೆ ಹೇಗೆ ತಿಳಿಯುತ್ತದೆ?", "Progress markers."],
  ["P13-07", "coping", "barriers", 3, "Is there anything that might get in the way of making that change?", "क्या कोई ऐसी चीज़ है जो उस बदलाव के रास्ते में आ सकती है?", "ಆ ಬದಲಾವಣೆಗೆ ಅಡ್ಡಿಯಾಗಬಹುದಾದ ಯಾವುದಾದರೂ ವಿಷಯ ಇದೆಯೇ?", "Barriers."],

  // PHASE 14 - Session summary and closing
  ["P14-01", "initial_consultation", "offer_summary", 1, "Would you like me to summarise what I understood, so you can correct anything?", "क्या आप चाहेंगे कि मैं जो समझी हूँ उसका सारांश बताऊँ, ताकि आप कुछ सुधार सकें?", "ನಾನು ಅರ್ಥಮಾಡಿಕೊಂಡದ್ದನ್ನು ಸಾರಾಂಶವಾಗಿ ಹೇಳಲೇ, ನೀವು ಏನಾದರೂ ತಿದ್ದಬಹುದು?", "Reflect back and let the client correct.", { type: "yes_no", skip: "no_skip" }],
  ["P14-02", "initial_consultation", "missed", 1, "Is there anything important that I have not asked you?", "क्या कोई ज़रूरी बात है जो मैंने आपसे नहीं पूछी?", "ನಾನು ನಿಮ್ಮನ್ನು ಕೇಳದ ಯಾವುದಾದರೂ ಮುಖ್ಯ ವಿಷಯ ಇದೆಯೇ?", "Give the client the last word.", { skip: "no_skip" }],
  ["P14-03", "initial_consultation", "understood", 2, "Did I understand you correctly?", "क्या मैंने आपको सही समझा?", "ನಾನು ನಿಮ್ಮನ್ನು ಸರಿಯಾಗಿ ಅರ್ಥಮಾಡಿಕೊಂಡೆನೇ?", "Accuracy check.", { type: "yes_no" }],
  ["P14-04", "initial_consultation", "now_feeling", 2, "How are you feeling now compared with when we started?", "जब हमने शुरू किया था उसकी तुलना में अब आप कैसा महसूस कर रहे हैं?", "ನಾವು ಶುರುಮಾಡಿದಾಗಿನ ಹೋಲಿಕೆಯಲ್ಲಿ ಈಗ ನಿಮಗೆ ಹೇಗೆ ಅನಿಸುತ್ತಿದೆ?", "End-of-session check.", { fills: "emotion" }],
  ["P14-05", "initial_consultation", "human_review", 2, "Would you like a human psychologist to review this conversation?", "क्या आप चाहेंगे कि कोई मनोवैज्ञानिक इस बातचीत की समीक्षा करे?", "ಒಬ್ಬ ಮನೋವಿಜ್ಞಾನಿ ಈ ಮಾತುಕತೆಯನ್ನು ಪರಿಶೀಲಿಸಬೇಕೆಂದು ನೀವು ಬಯಸುತ್ತೀರಾ?", "Consent to human review.", { type: "yes_no", skip: "no_skip" }],
  ["P14-06", "coping", "exercises", 3, "Would you like some simple exercises to try before our next talk?", "क्या आप चाहेंगे कि अगली बातचीत से पहले मैं कुछ आसान अभ्यास बताऊँ?", "ನಮ್ಮ ಮುಂದಿನ ಮಾತುಕತೆಯ ಮೊದಲು ಪ್ರಯತ್ನಿಸಲು ಕೆಲವು ಸರಳ ಅಭ್ಯಾಸಗಳನ್ನು ಹೇಳಲೇ?", "Offer of general wellness exercises.", { type: "yes_no" }],
  ["P14-07", "initial_consultation", "final_words", 3, "Is there anything you would like to say before we finish today?", "आज खत्म करने से पहले क्या आप कुछ और कहना चाहेंगे?", "ಇಂದು ಮುಗಿಸುವ ಮೊದಲು ನೀವು ಏನಾದರೂ ಹೇಳಲು ಬಯಸುತ್ತೀರಾ?", "Closing."],

  // PHASE 15 - Follow-up and progress monitoring (returning sessions only)
  ["P15-01", "initial_consultation", "next_checkin", 2, "Would you like to check in again, and how soon?", "क्या आप फिर से बात करना चाहेंगे, और कितने समय बाद?", "ನೀವು ಮತ್ತೆ ಮಾತನಾಡಲು ಬಯಸುತ್ತೀರಾ, ಮತ್ತು ಎಷ್ಟು ಸಮಯದ ನಂತರ?", "Plan the next session."],
  ["P15-02", "initial_consultation", "since_last", 1, "How have you been since we last spoke?", "पिछली बार बात करने के बाद आप कैसे रहे हैं?", "ನಾವು ಕೊನೆಯ ಬಾರಿ ಮಾತನಾಡಿದ ನಂತರ ನೀವು ಹೇಗಿದ್ದೀರಿ?", "Returning-session opener."],
  ["P15-03", "coping", "exercise_followup", 2, "Did you get to try the exercise we talked about, and how did it go?", "क्या आप वह अभ्यास आज़मा पाए जिसकी हमने बात की थी, और कैसा रहा?", "ನಾವು ಮಾತನಾಡಿದ ಅಭ್ಯಾಸವನ್ನು ಪ್ರಯತ್ನಿಸಿದಿರಾ, ಮತ್ತು ಹೇಗಿತ್ತು?", "Follow-up on a suggested exercise."],
  ["P15-04", "presenting_concerns", "what_changed", 2, "What has changed since last time?", "पिछली बार के बाद से क्या बदला है?", "ಕಳೆದ ಬಾರಿಯಿಂದ ಏನು ಬದಲಾಗಿದೆ?", "Change since last session."],
  ["P15-05", "sleep", "sleep_mood_change", 2, "Has your sleep or mood changed since last time?", "क्या पिछली बार के बाद से आपकी नींद या मनःस्थिति में कोई बदलाव आया है?", "ಕಳೆದ ಬಾರಿಯಿಂದ ನಿಮ್ಮ ನಿದ್ರೆ ಅಥವಾ ಮನಸ್ಥಿತಿ ಬದಲಾಗಿದೆಯೇ?", "Progress on sleep and mood."],
  ["P15-06", "presenting_concerns", "harder", 3, "Is there anything that has become harder this week?", "क्या इस हफ़्ते कुछ और मुश्किल हो गया है?", "ಈ ವಾರ ಯಾವುದಾದರೂ ಇನ್ನಷ್ಟು ಕಷ್ಟವಾಗಿದೆಯೇ?", "New difficulties."],
  ["P15-07", "presenting_concerns", "todays_focus", 2, "What would you like to focus on in today's session?", "आज के सत्र में आप किस बात पर ध्यान देना चाहेंगे?", "ಇಂದಿನ ಅವಧಿಯಲ್ಲಿ ನೀವು ಯಾವುದರ ಮೇಲೆ ಗಮನ ಹರಿಸಲು ಬಯಸುತ್ತೀರಿ?", "Agenda for a returning session."],
  // Follow-up targets referenced above
  ["P09-08", "loneliness", "night_loneliness", 3, "What usually goes through your mind during those moments?", "उन पलों में आमतौर पर आपके मन में क्या चलता है?", "ಆ ಕ್ಷಣಗಳಲ್ಲಿ ನಿಮ್ಮ ಮನಸ್ಸಿನಲ್ಲಿ ಸಾಮಾನ್ಯವಾಗಿ ಏನು ಓಡುತ್ತದೆ?", "Thoughts that accompany loneliness.", { fills: "thoughts" }],
  ["P09-05b", "loneliness", "lonely_in_company", 3, "Do you sometimes feel lonely even when people are around?", "क्या आप कभी लोगों के बीच होते हुए भी अकेलापन महसूस करते हैं?", "ಜನರು ಸುತ್ತಲೂ ಇದ್ದರೂ ನಿಮಗೆ ಕೆಲವೊಮ್ಮೆ ಒಂಟಿತನ ಅನಿಸುತ್ತದೆಯೇ?", "Loneliness in company.", { type: "yes_no" }],
];

/** Seed bank. Every entry starts as "pending_review": none is approved for patients until a psychologist signs it off. */
export const QUESTION_BANK: BankQuestion[] = ROWS.map(build);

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
    if (!x.translations.hi.trim() || !x.translations.kn.trim()) bad("missing Hindi or Kannada text");
    if (x.translation_status === "reviewed" && x.clinician_review_status !== "approved") bad("reviewed translation on an unapproved question");
    if (!cats.has(x.category)) bad("unknown category");
    if (!STAGES.includes(x.interview_stage)) bad("unknown stage");
    if (!PHASES.some((p) => p.n === x.phase)) bad("unknown phase");
    if (!x.source_reference.trim()) bad("missing source_reference");
    if (!x.license_information.trim()) bad("missing license_information");
    if (!x.clinical_purpose.trim()) bad("missing clinical_purpose");
    if (!/^original/.test(x.source_reference) && !/^https?:\/\//.test(x.source_reference)) bad("a non-original source must be a real URL");
    if (x.escalates && x.category !== "safety") bad("escalating questions must be safety questions");
    if (x.category === "safety" && x.safety_classification !== "safety_critical") bad("safety questions must be safety_critical");
    if (x.phase === 12 && x.category !== "safety") bad("phase 12 holds safety questions only");
    if (x.safety_classification === "safety_critical" && x.skip_rule === "skippable") bad("safety questions must not be silently skippable");
    if (x.question_id === "P12-01" && (x.optional_or_required !== "required" || !x.escalates)) bad("P12-01 must be required and escalating");
  }
  for (const x of bank) for (const f of x.follow_up_conditions) {
    if (!ids.has(f.ask)) problems.push({ id: x.question_id, problem: `follow-up points to missing question ${f.ask}` });
    try { new RegExp(f.whenAnswerMatches, "i"); } catch { problems.push({ id: x.question_id, problem: "invalid follow-up pattern" }); }
  }
  for (const c of CATEGORIES) if (!bank.some((x) => x.category === c.id)) problems.push({ id: c.id, problem: "category has no question" });
  for (const p of PHASES) if (bank.filter((x) => x.phase === p.n).length < 7) problems.push({ id: `phase-${p.n}`, problem: "phase has fewer than 7 questions" });
  if (bank.length < 100) problems.push({ id: "bank", problem: "fewer than 100 questions" });
  return problems;
}

/** Only clinician-approved questions may be shown to patients in a hardened deployment. */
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
