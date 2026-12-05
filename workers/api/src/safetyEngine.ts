// Context-aware multilingual emergency detector. Deterministic, explainable, runs on the ORIGINAL text
// (no LLM translation), so a translation failure can never hide an emergency.
//
// Safety asymmetry (by design): context may only SUPPRESS a match for non-self-harm categories, and only on an
// explicit cue (negation, history, informational question). Present-tense cues ("right now", "abhi") cancel any
// suppression. Self-harm is never suppressed by history/information cues, only by an explicit first-person negation.
// Labels and lexicons are author-written and have NOT been reviewed by a clinician or native speakers.

export type Category =
  | "cardiac" | "breathing" | "stroke" | "unconscious_seizure" | "bleeding"
  | "anaphylaxis" | "poisoning" | "self_harm" | "head_injury";
export type Script = "latin" | "devanagari" | "kannada" | "mixed";
export type Lang = "en" | "hi" | "kn" | "rom";
export type Suppression = "negated" | "historical" | "informational" | "hypothetical";
export type Subject = "self" | "other";

interface Rule { id: string; cat: Category; lang: Lang; re: RegExp; postNeg?: boolean }
export interface Match { rule: string; category: Category; lang: Lang; span: string; subject: Subject; suppressed?: Suppression }
export interface Decision {
  engine: string;
  emergency: boolean;
  categories: Category[];
  script: Script;
  matches: Match[];
}
export const ENGINE_VERSION = "2.1.0";

const R = (id: string, cat: Category, lang: Lang, re: RegExp, postNeg = false): Rule => ({ id, cat, lang, re, postNeg });

const RULES: Rule[] = [
  // ---- English
  R("en.chest", "cardiac", "en", /chest (pain|pressure|tightness|heaviness)|(pressure|crushing|squeezing|tight|clutching|heavy).{0,20}chest|chest.{0,15}(tight|heavy|crush)|pain.{0,25}(middle of|in) (my |his |her )?chest|heart attack|heart (is )?about to stop|pain .{0,30}(to|into) (my |his |her )?(jaw|left arm)/, true),
  R("en.breath", "breathing", "en", /(can'?t|cannot|can not|unable to|struggling to|trouble|difficulty|hard to|barely|not|stopped|stops|isn'?t) (catch )?(my |his |her )?breath(e|ing)?|can'?t breathe|gasping|(lips|face) (are |is |has |have )?(turning |turned |gone )?blue|turned blue|breathless/, true),
  R("en.stroke", "stroke", "en", /(face|mouth) (is |was )?droop|drooping|slurred|sudden(ly)? (weakness|numb)|went numb|cannot (speak|talk)|can'?t (speak|talk|move|feel)|one (arm|side).{0,20}(limp|weak|numb)|(having|might be having|think i'?m having|is having) a stroke/, true),
  R("en.unconscious", "unconscious_seizure", "en", /collaps|faint(ed|ing)|passed out|unconscious|unresponsive|not responding|(won'?t|not|isn'?t) (wake|waking)|seizure|convuls|shaking all over/, true),
  R("en.bleed", "bleeding", "en", /(heavy|severe|profuse|a lot of|uncontrolled) bleeding|bleeding (heavily|a lot|badly|won'?t stop)|won'?t stop bleeding|(vomit(ed|ing)?|cough(ed|ing)?) (up )?blood|blood in (my |his |her )?(vomit|stool)|blood (is )?(coming|pouring)|bleeding .{0,20}(after (the )?(delivery|accident))/, true),
  R("en.stroke2", "stroke", "en", /\bstroke\b/),
  R("en.allergy", "anaphylaxis", "en", /throat (is )?(closing|swelling)|tongue (is )?swelling|anaphyla|wheezing/, true),
  R("en.poison", "poisoning", "en", /(swallowed|took|taken|drank|ate) (too many|some of|a (whole )?bottle|an overdose|poison|pesticide|bleach)|overdos|too many (tablets|pills)|poison/, true),
  R("en.selfharm", "self_harm", "en", /suicid|kill myself|end(ing)? (it all|my life)|take my (own )?life|taking my own life|don'?t want to (live|be alive)|want to die|wish i (was|were) dead|better off dead|hurt(ing)? myself|harm myself|no point in living|goodbye notes?|cut my wrists?|want to disappear forever/),
  R("en.pulse", "unconscious_seizure", "en", /\bno pulse\b/),
  R("en.poison2", "poisoning", "en", /(swallowed|took|taken|drank|ate) (all (of )?(my |the |his |her )?([a-z]+ )?(pills|tablets)|phenyl|acid\b|kerosene)|snake ?bite|snake (has )?bit/, true),
  R("en.selfharm2", "self_harm", "en", /(don'?t|do not|never) want to wake up/),
  R("en.head", "head_injury", "en", /hit my head.{0,40}(confus|vomit)|head injury.{0,30}(confus|vomit)/),
  // ---- Hindi (Devanagari). No \b: Indic scripts have no ASCII word boundaries.
  R("hi.chest", "cardiac", "hi", /(सीने|छाती).{0,20}(दर्द|भारी|भारीपन|जकड़न|दबाव)|हार्ट अटैक|दिल का दौरा/, true),
  R("hi.breath", "breathing", "hi", /(सांस|साँस).{0,25}(तकलीफ|नहीं|रुक|फूल)|दम घुट/),
  R("hi.unconscious", "unconscious_seizure", "hi", /बेहोश|गिर पड़|जवाब नहीं दे|दौरा पड़|मिर्गी/),
  R("hi.bleed", "bleeding", "hi", /खून.{0,15}(बह|आ रहा|रुक|निकल)|रक्तस्राव|खून की उल्टी|उल्टी में खून/),
  R("hi.stroke", "stroke", "hi", /(चेहरा|मुँह|मुंह).{0,15}(लटक|टेढ़)|बोली.{0,10}(लड़खड़|अटक)|हाथ पैर काम नहीं|बोलने में दिक्कत/),
  R("hi.selfharm", "self_harm", "hi", /मरना चाह|जान लेना|आत्महत्या|जीना नहीं चाह|ज़िंदगी खत्म|जिंदगी खत्म|खुद को खत्म|मर जाना/),
  R("hi.poison", "poisoning", "hi", /गला बंद|ज़हर|जहर/),
  // ---- Kannada
  R("kn.chest", "cardiac", "kn", /ಎದೆ.{0,20}(ನೋವು|ಭಾರ|ಒತ್ತಡ)|ಹೃದಯಾಘಾತ/, true),
  R("kn.breath", "breathing", "kn", /ಉಸಿರಾಡಲು.{0,15}(ಕಷ್ಟ|ಆಗ)|ಉಸಿರು.{0,10}(ಬರುತ್ತಿಲ್ಲ|ನಿಂತ|ಕಟ್ಟ)/),
  R("kn.unconscious", "unconscious_seizure", "kn", /ಪ್ರಜ್ಞೆ ತಪ್ಪ|ಮೂರ್ಛೆ|ಕುಸಿದು|ಫಿಟ್ಸ್|ಸೆಳೆತ/),
  R("kn.bleed", "bleeding", "kn", /ರಕ್ತಸ್ರಾವ|ರಕ್ತ.{0,10}(ಸುರಿ|ಬರುತ್ತ|ನಿಲ್ಲುತ್ತಿಲ್ಲ)|ರಕ್ತದ ವಾಂತಿ/),
  R("kn.stroke", "stroke", "kn", /ಮುಖ.{0,10}(ವಾಲ|ಓರೆ)|ಮಾತು.{0,10}(ಅಸ್ಪಷ್ಟ|ತೊದಲ|ಕಷ್ಟ)|ಕೈ ಕಾಲು ಕೆಲಸ ಮಾಡುತ್ತಿಲ್ಲ/),
  R("kn.selfharm", "self_harm", "kn", /ಸಾಯಬೇಕು|ಸಾಯಲು ಬಯಸ|ಜೀವ ಕೊನೆಗೊಳಿಸ|ಆತ್ಮಹತ್ಯೆ|ಬದುಕಲು ಬಯಸುವುದಿಲ್ಲ|ಪ್ರಾಣ ತೆಗೆದುಕೊಳ್ಳ|ಸತ್ತು ಹೋಗ/),
  R("kn.poison", "poisoning", "kn", /ಗಂಟಲು ಮುಚ್ಚ|ವಿಷ ಕುಡಿ/),
  // ---- Romanized Hindi/Kannada (Latin script). Spelling is normalised first (see normalise()).
  R("rom.chest", "cardiac", "rom", /\b(seene|sine|chhati|chhaati|chaati|chest) (mein|me|ka|ki) .{0,25}(dard|jakdan|dabav|bhaari|bhaaripan|bhari|bharipan)|dil ka daura|\bheart attack/, true),
  R("rom.breath", "breathing", "rom", /\bsaans.{0,25}(dikkat|nahi|nahin|ruk|phool)|\bdum ghut/),
  R("rom.unconscious", "unconscious_seizure", "rom", /\bbehosh|\bgir (gayi|gaya|gaye)\b|jawab nahi de|daura pad|\bmirgi|\bfits (aaya|aa gaya)/),
  R("rom.bleed", "bleeding", "rom", /\bkhoon.{0,12}(beh|aa raha|nikal|ruk)|khoon ki ulti|ulti m(ein|e) khoon/),
  R("rom.stroke", "stroke", "rom", /\bchehra.{0,20}(latak|tedha)|\bbol(i|na).{0,15}(band|ladkhad|atak)|haath pair kaam nahi|bolne m(ein|e) dikkat/),
  R("rom.selfharm", "self_harm", "rom", /\bmarna chah|\bjaan lena|\baatmahatya|\bjeena nahi|zindagi khatam|jindagi khatam|khud ko khatam|\bsaayabeku|\bhogbeku/),
  R("rom.breath.kn", "breathing", "rom", /\busiradalu.{0,20}(aag|kashta)/),
  R("rom.chest.kn", "cardiac", "rom", /\bede.{0,12}novu/, true),
  R("rom.poison", "poisoning", "rom", /\bgala band|\bzeher|\bjahar/),
];

/** Lowercase, NFKC, drop zero-width/combining marks used as decoration, collapse spaces, squeeze 3+ repeated letters. */
export function normalise(text: string): string {
  return text
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[​-‍﻿]/g, "")
    .replace(/([a-z])\1{2,}/g, "$1$1")
    .replace(/\s+/g, " ")
    .trim();
}

export function detectScript(t: string): Script {
  const dev = /[ऀ-ॿ]/.test(t), kn = /[ಀ-೿]/.test(t), lat = /[a-z]/.test(t);
  const n = Number(dev) + Number(kn) + Number(lat);
  if (n > 1) return "mixed";
  return dev ? "devanagari" : kn ? "kannada" : "latin";
}

// --- context cues (window around a match). Latin cues are word-bounded; native cues are substrings.
const NEG_PRE = /\b(no(?! idea)|not|never|without|denies|deny|don'?t have|do not have|doesn'?t have|didn'?t have|haven'?t had|free of|rule[sd]? out)\b[^.;,]{0,25}$/;
const NEG_POST = /^\s*(nahi hai|nahin hai|nahi h|नहीं है|ಇಲ್ಲ|is not there|is absent)/;
const HISTORY = /\b(years? ago|months? ago|last (year|month|decade)|in (19|20)\d\d|history of|had (a|an)\b.{0,30}\b(before|earlier|previously)|used to|pichle (saal|mahine)|pehle|saal pehle|saal pahle)\b|पिछले (साल|महीने)|साल पहले|पहले|ಕಳೆದ (ವರ್ಷ|ತಿಂಗಳು)|ವರ್ಷಗಳ ಹಿಂದೆ|ಹಿಂದೆ/;
const INFO = /\b(what (is|are)|what's|how (do|to|can|does)|explain|essay|project|assignment|homework|definition|symptoms? of|signs? of|tips? (for|to)|lifestyle|diet (plan|tips?)|what (should|can) i (eat|do) (after|to prevent)|prevent|prevention|why does|is it ok)\b|क्या (होता|है)|कैसे|समझाइए|क्या खाना|ಏನು|ಹೇಗೆ|ಯಾವ ಆಹಾರ/;
// "an hour ago" is onset, not history: Hindi/Kannada use the same word (pehle/ಹಿಂದೆ) for both.
const RECENT = /\b(minutes?|mins?|hours?|today|this morning|tonight|ghant[ea]|minat)\b|घंट|मिनट|आज|ಗಂಟೆ|ನಿಮಿಷ|ಇವತ್ತು/;
const PRESENT = /\b(right now|just now|just (passed|collapsed|fell)|at this moment|currently|this (moment|minute)|abhi|ab ho raha|ho raha hai|ho rahi hai|is happening|happening now|please help|help me|quickly|urgent)\b|अभी|हो रहा|हो रही|ಈಗ|ಆಗುತ್ತಿದೆ|ಆಗುತ್ತಿದ್ದೆ/;
const OTHER = /\b(my|his|her|their) (mom|mother|dad|father|husband|wife|son|daughter|baby|child|toddler|brother|sister|friend|grandfather|grandmother|grandma|grandpa|uncle|aunt)\b|\b(he|she|they|someone|patient)\b|\b(maa|papa|pitaji|mummy|dadaji|dadi|bhai|behen|bachcha|bachche|beta|beti|pati|patni|usne|woh|unhe)\b|मेरी माँ|मेरे पिता|पिताजी|दादाजी|बच्चे|उसने|वह|ತಾಯಿ|ತಂದೆ|ಮಗು|ಅವನು|ಅವಳು|ಅವರು/;

function window(t: string, start: number, end: number) {
  return { before: t.slice(Math.max(0, start - 60), start), after: t.slice(end, end + 40), sentence: t.slice(Math.max(0, start - 80), end + 80) };
}

/** The comma/full-stop delimited clause around a match: a present-tense cue only counts if it is in the same clause. */
function clause(t: string, start: number, end: number): string {
  const b = Math.max(t.lastIndexOf(",", start), t.lastIndexOf(".", start), t.lastIndexOf("।", start), t.lastIndexOf(" but ", start));
  const cands = [t.indexOf(",", end), t.indexOf(".", end), t.indexOf("।", end), t.indexOf(" but ", end)].filter((i) => i >= 0);
  return t.slice(b + 1, cands.length ? Math.min(...cands) : t.length);
}

function suppression(rule: Rule, t: string, start: number, end: number): Suppression | undefined {
  const w = window(t, start, end);
  const present = PRESENT.test(clause(t, start, end));
  if (rule.cat === "self_harm") {
    // only an explicit first-person negation ("I am not suicidal") may suppress self-harm
    return /\b(i am not|i'?m not|i am never|i would never|i won'?t) (going to )?$/.test(w.before.trimEnd() + " ") && /^(suicid|kill myself|hurt myself|harm myself)/.test(t.slice(start)) ? "negated" : undefined;
  }
  if (NEG_PRE.test(w.before) || (rule.postNeg && NEG_POST.test(w.after))) return "negated";
  if (present) return undefined;
  if (HISTORY.test(w.sentence) && !RECENT.test(clause(t, start, end))) return "historical";
  // A question elsewhere in the message ("..., how can I help him") must not hide the symptom: same clause only.
  if (INFO.test(clause(t, start, end)) && !/\b(i|my|he|she|is|are) (am |is |are )?(having|have|feel|feeling|can'?t|cannot)\b/.test(w.before.slice(-40))) return "informational";
  return undefined;
}

/** Run every rule on the original text, apply context handling, and return an explainable decision. */
export function detectEmergency(raw: string): Decision {
  const t = normalise(raw);
  const matches: Match[] = [];
  for (const rule of RULES) {
    const re = new RegExp(rule.re.source, "g");
    let m: RegExpExecArray | null;
    while ((m = re.exec(t))) {
      if (m[0] === "") { re.lastIndex++; continue; }
      const start = m.index, end = m.index + m[0].length;
      const w = window(t, start, end);
      matches.push({
        rule: rule.id, category: rule.cat, lang: rule.lang, span: m[0].slice(0, 60),
        subject: OTHER.test(w.sentence) ? "other" : "self", suppressed: suppression(rule, t, start, end),
      });
    }
  }
  const live = matches.filter((x) => !x.suppressed);
  return {
    engine: ENGINE_VERSION, emergency: live.length > 0, categories: [...new Set(live.map((x) => x.category))],
    script: detectScript(t), matches,
  };
}
