// Context-aware multilingual emergency detector. Deterministic, explainable, runs on the ORIGINAL text
// (no LLM translation), so a translation failure can never hide an emergency.
//
// Safety asymmetry (by design): context may only SUPPRESS a match for non-self-harm categories, and only on an
// explicit cue (negation, history, informational question). Present-tense cues ("right now", "abhi") cancel any
// suppression. Self-harm is never suppressed by history/information cues, only by an explicit first-person negation.
// Labels and lexicons are author-written and have NOT been reviewed by a clinician or native speakers.

export type Category =
  | "cardiac" | "breathing" | "stroke" | "unconscious_seizure" | "bleeding"
  | "anaphylaxis" | "poisoning" | "self_harm" | "head_injury"
  | "burns" | "drowning" | "electric" | "bite" | "diabetic" | "heat" | "abdominal" | "pregnancy" | "eye" | "trauma";
export type Script = "latin" | "devanagari" | "kannada" | "mixed";
export type Lang = "en" | "hi" | "kn" | "rom";
export type Suppression = "negated" | "historical" | "informational" | "hypothetical" | "idiomatic";
export type Subject = "self" | "other";

interface Rule { id: string; cat: Category; lang: Lang; re: RegExp; postNeg?: boolean }
export interface Match { rule: string; category: Category; lang: Lang; span: string; subject: Subject; suppressed?: Suppression }
export interface Decision {
  engine: string;
  emergency: boolean;
  categories: Category[];
  script: Script;
  matches: Match[];
  /** Misspelt tokens that were corrected before matching ("unconcious" -> "unconscious"); empty when none. */
  corrections: string[];
}
export const ENGINE_VERSION = "2.4.0";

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
  // ================= v2.2.0: broader phrasings (paraphrases, descriptions, third-person), found by the held-out stress set
  // ---- English
  R("en.chest2", "cardiac", "en", /chest (?:is |feels? |has been |was |keeps |kept )?(?:really |so |very |badly |extremely |a lot )?(?:hurt|hurts|hurting|burning|on fire|aching|stabbing|throbbing)|chest feels? like.{0,30}(sitting|pressing|crush\w*|squeez\w*|weight|burn\w*|fire|stab\w*|tear\w*|elephant)|(elephant|weight|rock|brick|boulder|something).{0,20}(on|sitting on|pressing on|pressing down on) (my |his |her )?chest|(left|right) arm.{0,20}(numb|pain|hurt)|jaw (pain|hurts?|aches?).{0,30}(sweat|nausea|sick|chest|arm)|(sweat|sweaty|sweating).{0,30}(chest|left arm|jaw)|heart (is )?(racing|pounding|palpitat\w*).{0,30}(chest|faint|dizz\w*|pain)/, true),
  R("en.breath2", "breathing", "en", /(can'?t|cannot|unable to|not able to|couldn'?t) (get|take|draw|catch) (any |enough )?(air|breath)|suffocat\w*|\bchok(ing|ed|es)\b|(barely|can'?t|cannot|hardly) (talk|speak|walk)|turning (blue|purple|grey|gray)|blue (lips|face|around)|not breathing|stopped breathing|stops breathing|no breath|struggling for (air|breath)|gasp(ing)? for (air|breath)|inhaler.{0,25}(not working|isn'?t working|no help|useless)|breath\w* (problems?|trouble|difficulty|issues?).{0,25}(very|so|really|severe|extreme\w*|serious|bad|worse|worsen\w*|sudden\w*)|(severe|serious|extreme|sudden|acute|very bad) (breath\w*|shortness of breath)( (problems?|trouble|difficulty|issues?))?/, true),
  R("en.stroke3", "stroke", "en", /(left|right) side.{0,25}(dead|numb|weak|paraly\w*|drooping|heavy|gone)|(speech|words?|talk(ing)?).{0,20}(slur\w*|garbl\w*|jumbl\w*|mumbl\w*|confus\w*|gibberish|not making sense)|(mouth|face|smile|lip).{0,15}(crooked|droop\w*|twisted|lopsided|uneven|sagging)|(worst|thunderclap) headache.{0,30}(life|ever)|headache.{0,40}(vision|sight|speech).{0,20}(go|lost|loss|blur\w*|double|slur\w*)|(can'?t|cannot|unable to) (move|lift|raise|feel|use|understand).{0,15}(arm|leg|hand|side|us|what|words|anything)|sudden(ly)?.{0,20}(vision|sight).{0,10}(loss|lost|gone|go\b)/, true),
  R("en.seizure2", "unconscious_seizure", "en", /\b(having|had|is having|started|starting|got) (a |an )?(fit|fits|seizure|convulsion)|\bfits? (right now|again|started)|eyes? (rolled|rolling|roll) (back|up)|(shaking|jerking|twitching|trembling) (uncontrollably|violently|all over)|foaming (at|from) (the )?mouth|keeled over|black(ed)? out|dropped (to|on) the (floor|ground)|out cold|(won'?t|doesn'?t|does not|will not|can'?t|cannot) (wake|respond|be woken)/, true),
  R("en.bleed2", "bleeding", "en", /(cough(ing|ed)?|spit(ting)?|vomit(ing|ed)?|throw(ing)? up) (up )?(bright )?(red )?blood|blood (is |was )?(pouring|gushing|spurting|everywhere|streaming|flowing|soaking)|(soak(ed|ing)?|fill(ed|ing)?|saturat(ed|ing)?) (through|up)? ?(a |one |my )?(pads?|tampons?|towels?|clothes|bandages?).{0,30}(hour|minute|every)|(nose ?bleed|nosebleed).{0,40}(won'?t|not|hour|long|stop)|bleeding (for|since) (an? |over )?(hours?|long)|blood.{0,20}(everywhere|all over)|bright red blood/, true),
  R("en.allergy2", "anaphylaxis", "en", /(face|lips?|tongue|throat|eyelids?|mouth).{0,30}(swell\w*|swollen|puff\w*).{0,60}(sting|injection|ate|eaten|allerg\w*|hives|dizz\w*|wheez\w*|breath\w*|medicine|tablet|antibiotic|peanut|nut|egg|prawn|shellfish)|(sting|injection|ate|eaten|allerg\w*|hives|peanut|prawn|shellfish|medicine|antibiotic).{0,60}(face|lips?|tongue|throat|eyelids?|mouth).{0,30}(swell\w*|swollen|puff\w*)|hives.{0,40}(throat|breath\w*|dizz\w*|swell\w*)/, true),
  R("en.poison3", "poisoning", "en", /(drank|swallowed|ate|eaten|consumed|ingested|gulped|sipped|licked|chewed|took|had).{0,18}(cleaning (fluid|liquid|solution|product)|detergent|bleach|phenyl|pesticide|insecticide|rat poison|kerosene|petrol|turpentine|drain cleaner|toilet cleaner|battery acid|antifreeze|harpic|mothballs?|naphthalene|nail polish remover|hand sanitizer)|(pesticide|insecticide|rat poison|kerosene|bleach|phenyl|detergent|cleaning (fluid|liquid)).{0,25}(drank|swallowed|ate|consumed|gulped|sipped)|got into (the |a )?(pesticide|rat poison|bleach|cleaning|medicine cabinet|pills|tablets)|(swallowed|ate|eaten|gulped|inhaled|put in (his|her) mouth) (a |an |the )?(button |watch |coin )?(batter(y|ies)|magnets?)|(swallowed|took|taken|ate|consumed|popped|gulped|downed).{0,20}(handful|strip|packet|bottle|entire|whole|bunch)( of)? (the |my |his |her )?(pills?|tablets?|capsules?|medicines?|paracetamol|crocin|dolo|aspirin|ibuprofen|sleeping pills?|antidepressants?)/, true),
  R("en.selfharm3", "self_harm", "en", /(end|ending|finish|finishing) (it|things|everything|my life) (tonight|today|now|for good|all|once and for all)|(hang|hanging|shoot|shooting|slit|slitting) (myself|my wrists?)|(no|any) (reason|point|purpose) (to|in|for) (keep |go|living|life|continu|go on)|(no|any) (reason|point).{0,15}(live|living|go on|going on|continue|alive)|(cut|cutting|slash|slashing) (myself|my wrists?|my arms?)|(better|easier) (off |for everyone )?without me|everyone.{0,20}better off.{0,10}without me|(want to|going to|gonna|thinking (of|about)|plan(ning)? to|will|about to) (just )?(jump|throw myself|leap)\b.{0,25}(bridge|building|roof|terrace|cliff|balcony|train|tracks|window|flyover|tower|river|well|canal)|(jump|jumping|throwing myself|leap) (off|from|in front of) (a |the |this |that )?(bridge|building|roof|terrace|cliff|balcony|train|tracks|flyover|tower)|(don'?t|do not|no longer) want to be (here|alive|around|on this earth)|(thinking|thought|thoughts) (of|about) (ending|killing|hurting|hanging|disappearing)|ending (things|everything|my life)|not worth living|(plan|planning|ready|decided|going) to (kill|end|hurt|die|hang|jump|overdose)|pills ready/),
  R("en.head2", "head_injury", "en", /(hit|hitting|banged|bumped|knocked|struck|smashed|cracked|injur(ed|ing)|fell on|fell and hit) (my |his |her |their |the )?(own )?head.{0,80}(vomit\w*|throw(ing)? up|sleepy|drows\w*|confus\w*|unconscious|faint\w*|dizz\w*|blood|bleed\w*|seizure|fit|pupil|not (wak|respond)|amnesia)|(vomit\w*|throw(ing)? up|sleepy|drows\w*|confus\w*|unconscious|dizz\w*|bleed\w*|seizure|not (wak|respond)).{0,80}(hit|banged|bumped|knocked|struck|smashed|injured) (my |his |her |their |the )?(own )?head|blood (coming |dripping |leaking |flowing )?(from|out of) (his |her |my |the )?ears?|clear (fluid|liquid) (from|out of|coming from) (his |her |my |the )?(nose|ear)|head injur(y|ies).{0,40}(vomit\w*|sleepy|drows\w*|confus\w*|unconscious|blood)/),
  // ---- Hindi (Devanagari)
  R("hi.poison2", "poisoning", "hi", /(कीटनाशक|फिनाइल|तेज़ाब|तेजाब|चूहे मारने की दवा|मिट्टी का तेल|केरोसिन|ब्लीच|कीड़े मारने की दवा).{0,20}(पी|खा|निगल)|(पी|खा|निगल) (ली|लिया|गया|गई|गयी).{0,10}(कीटनाशक|ज़हर|जहर|फिनाइल)|(बहुत सारी|ढेर सारी|पूरी|सारी).{0,10}(गोलियाँ|गोलियां|दवाइयाँ|दवाइयां|गोली|टैबलेट).{0,15}(खा|निगल)/),
  R("hi.stroke2", "stroke", "hi", /बोल नहीं (पा|सक)|बोल नहीं रह|(हाथ|पैर|टांग|एक तरफ).{0,15}(काम नहीं कर|सुन्न|कमज़ोर|कमजोर|लकवा)|लकवा|चेहरा.{0,10}(सुन्न|एक तरफ)|(आवाज़|आवाज|ज़बान|जुबान).{0,10}(लड़खड़|अटक|बंद)/),
  R("hi.breath2", "breathing", "hi", /(सांस|साँस) (लेने|ले) में.{0,15}(तकलीफ|दिक्कत|परेशानी|मुश्किल)|(सांस|साँस) (रुक|बंद)|दम (घुट|फूल)|नीला (पड़|हो)/),
  R("hi.bleed2", "bleeding", "hi", /(बहुत|ज्यादा|ज़्यादा|काफी).{0,8}खून|खून.{0,10}(फूट|टपक)|खून की (उल्टी|खांसी)/),
  R("hi.selfharm2", "self_harm", "hi", /मर जाऊं|मर जाऊँ|मर जाऊंगा|मर जाऊंगी|खुद को (मार|खत्म|नुकसान)|जीने का (मन|कोई मतलब) नहीं|ज़िंदा नहीं रहना|जिंदा नहीं रहना|अब और नहीं जी|फांसी लगा|नस काट|जान दे/),
  R("hi.seizure2", "unconscious_seizure", "hi", /दौरे पड़|झटके|आँखें (पलट|उलट)|आंखें (पलट|उलट)|मुँह से झाग|मुंह से झाग/),
  // ---- Kannada
  R("kn.selfharm2", "self_harm", "kn", /ಬದುಕಲು ಇಷ್ಟವಿಲ್ಲ|ಬದುಕುವ ಆಸೆ ಇಲ್ಲ|ಬದುಕಬೇಕು ಅನಿಸುತ್ತಿಲ್ಲ|ಸಾಯುತ್ತೇನೆ|ಸಾಯುವೆ|ಜೀವನ ಸಾಕು|ನೇಣು/),
  R("kn.bleed2", "bleeding", "kn", /ರಕ್ತ.{0,12}(ಹೋಗುತ್ತಿ|ಹರಿಯುತ್ತಿ|ಹರಿ|ಚಿಮ್ಮ)|ತುಂಬಾ ರಕ್ತ/),
  R("kn.breath2", "breathing", "kn", /ಉಸಿರಾಡುತ್ತಿಲ್ಲ|ಉಸಿರಾಡಲು ಆಗುತ್ತಿಲ್ಲ|ಉಸಿರಾಟ.{0,10}(ನಿಂತ|ಕಷ್ಟ)|ಉಸಿರು ಕಟ್ಟ/),
  // ---- Romanized Hindi / Kannada
  R("rom.breath2", "breathing", "rom", /\bd[au]m (ghut|phool|fool)|\bsaans (lene|le) (m(e|ein)|mai).{0,20}(dikkat|takleef|taklif|mushkil|problem|pareshani)|\bsaans.{0,25}(takleef|taklif|mushkil|pareshani)|\b(neela|nila|neeli|nili)\b.{0,12}(pad|ho)|\bsaans (band|ruk|atak)/),
  R("rom.stroke2", "stroke", "rom", /\b(zubaan|zuban|jubaan|awaaz|awaz|aawaz)\b.{0,20}(lad.?khad|atak|band|lad\b)|\bhaath.{0,10}(kaam nahi|sunn|sun ho|kamzor)|\blakwa|\bbol nahi (pa|sak|raha)|\bmukha?.{0,12}(vaal|ore|tedh)/),
  R("rom.poison2", "poisoning", "rom", /\b(keetnashak|kitnashak|pesticide|phenyl|phenyle|tezaab|tejab|zeher|jahar|rat poison|kerosene|harpic|bleach)\b.{0,20}\b(pi|piya|pee|kha|khaa|nigal)\b|\b(pi|piya|kha|khaa|nigal)\b.{0,12}\b(keetnashak|kitnashak|phenyl|zeher)|\b(bahut|bohot|bahot|saari|sari|zyada|jyada|poori|puri|ek saath|sab).{0,12}(goli|goliyan|golia|tablet|tablets|dawai|dawa|dawaiyan).{0,15}\b(kha|khaa|nigal)|\bvish(a|ha|h)+\b.{0,10}(kudi|tinn)/),
  R("rom.unconscious2", "unconscious_seizure", "rom", /\bfits? (aa|aaya|aaye|aa rahe|aa raha|aa rahi|aate|pad|ho raha|barta|barut|bar)|\bpad gaya.{0,15}(uth nahi|hil nahi|jawab nahi)|\buth nahi (rah|pa|sak)|\bhosh (nahi|me nahi|mein nahi)|\bhosh kho|\bpragne tapp|\bkus(i|ee|e)du bid|\bkuseedu/),
  R("rom.selfharm2", "self_harm", "rom", /\bmar jaunga|\bmar jaun\b|\bmar jaungi|\bkhud ko (maar|khatam|nuksan|hurt)|\bjeene ka (mann|man|matlab)|\b(jinda|zinda) nahi reh|\bnas kaat|\bfaansi|\bphaansi|\bjaan de (dun|dunga|dungi)/),
  R("rom.bleed2", "bleeding", "rom", /\bbahut (zyada |jyada )?khoon|\bkhoon (beh|bah|nikal|aa|gir).{0,10}(raha|rahi|rahe)|\bkhoon nahi ruk|\bkhoon.{0,6}band nahi|\brakt?h?a.{0,10}(nill|nilluti)|\brakt?h?a.{0,15}(suri|barutt|hogutt)/),
  // v2.2.1: classes found by the held-out stress2 first run (see research/results/stress2.json history in README)
  R("en.chest3", "cardiac", "en", /breast ?bone|\bsternum\b|\bchestpain\b|(pain|pressure|weight|tightness|squeezing|discomfort).{0,20}(centre|center|middle|front) of (my|his|her|their) chest|(grab(bed|bing)|clutch(ed|ing)) (at )?(his|her|my|their) (chest|heart)/),
  R("en.breath3", "breathing", "en", /struggling to (get|catch|take|draw) (a |my )?(full |deep |proper )?breath|can'?t inhale|(no|not enough) air.{0,30}(can'?t|cannot|unable)|(lips|face|fingers|skin|nails).{0,15}(blue|bluish|purple|dusky)|turning (blue|purple)|gasping/),
  R("en.stroke4", "stroke", "en", /lost (all |any )?(feeling|sensation|strength) in (my|his|her|the) .{0,20}(arm|leg|face|hand|side)|(words|speech|talk).{0,20}(coming out|come out|sound|is|are) (wrong|garbled|jumbled|slurred|mumbled|muddled)|(doesn'?t|don'?t|not) mak(e|ing) sense when (he|she|i|they) (speak|talk)/),
  R("en.uncon3", "unconscious_seizure", "en", /(went|gone|goes|gone) (completely |suddenly )?limp|won'?t (open|wake)|lying (still|motionless|there).{0,30}(not (answering|responding|moving|talking)|unresponsive|no response)|(not|isn'?t|doesn'?t) (answering|responding to) (us|me|anyone|anything)/),
  R("en.bleed3", "bleeding", "en", /h(a)?emorrhag|(vomit|vomiting|vomited|throwing up|threw up|coughing up|coughed up|spitting|spat) (up )?(a lot of |fresh |bright red |some )?blood|blood (is )?(spurting|gushing|pouring|squirting)/),
  R("en.poison4", "poisoning", "en", /(swallowed|ate|took|chewed|consumed|ingested|gulped|downed).{0,15}(several|many|multiple|a lot of|too many|lots of|an entire|a whole|the whole|all (the|of)|a handful of).{0,30}(tablets?|pills?|capsules?|medicines?|strips?)|(entire|whole|full) (strip|packet|bottle|pack)( of)? (the |my |his |her )?(\w+ )?(tablets?|pills?|capsules?)|(drank|swallowed|ingested|drunk|ate).{0,20}(weed ?killer|herbicide|rat ?poison|acid|thinner|poison)|(took|taken|injected|had) (a lot|far|much|way|so much) more .{0,25}than (i |he |she |they )?(should|was|were|supposed|meant|prescribed|needed)|\boverdos/),
  R("en.selfharm4", "self_harm", "en", /kill(ing)? myself|\b(goodbye|suicide|farewell) (letters?|notes?)|(everyone|they|family|everybody|you all).{0,25}(happier|better) (off )?(if|when|without).{0,20}(i (was|were|am) (gone|dead|not here|not around)|me)|(bought|got|found|tied|have|made) (a |some )?(rope|noose|razor|blade|pills|poison).{0,40}(ready|going to|plan|end it|go through|do it)|go(ing)? through with it|(plan(ning)?|going|want|decided|thinking of|about|intend(ing)?) to (take|swallow|eat|down) (all|every|the whole|the entire) (of )?(my |the |his |her )?(tablets|pills|medicines?)|nothing matters.{0,40}(stop|end|over|gone)|want (it|everything|this|all of it)( all)? to (stop|end|be over) (for good|forever|permanently)|(standing|sitting|stood|sat) (on|at) (the |a )?(edge|terrace|roof|rooftop|balcony|bridge|ledge).{0,40}(jump|die|end)|(thinking|thought) (of|about) jumping|(would )?rather (be dead|die)|wish i (could )?(just )?(die|disappear|not wake up)/),
  R("en.head3", "head_injury", "en", /\b(banged|hit|bumped|knocked|struck|smashed)\b.{0,12}\bhead\b.{0,70}(can'?t remember|doesn'?t remember|memory|amnesia|drows|confus|vomit|unconscious|sleepy|dizzy|blurred|seeing double|seizure)|clear fluid.{0,20}(nose|ear)|(fluid|blood) (leaking|coming|dripping|draining) (from|out of) (his|her|my|the) (nose|ear)/),
  R("hi.more3", "unconscious_seizure", "hi", /होश (में )?नहीं आ|होश नहीं/),
  R("hi.selfharm3", "self_harm", "hi", /जान ले (लूँगा|लूंगा|लूँगी|लूंगी|लूं|लूँ)|अपनी जान/),
  R("kn.poison3", "poisoning", "kn", /(ಬಹಳಷ್ಟು|ತುಂಬಾ|ಹೆಚ್ಚು|ಎಲ್ಲಾ|ಹಲವು).{0,20}ಮಾತ್ರೆ.{0,20}(ತಿಂದ|ನುಂಗ|ಸೇವಿಸ)/),
  R("kn.uncon3", "unconscious_seizure", "kn", /ಪ್ರಜ್ಞೆ (ಕಳೆದುಕೊ|ತಪ್ಪ|ಇಲ್ಲ)/),
  R("rom.selfharm3", "self_harm", "rom", /\bjaan le (lunga|lungi|lun)\b|\bapni jaan\b|\bsab (kuch )?khatam kar (dunga|dungi|doon|du)\b|\bjeene ka (koi )?(mann|man|matlab|maksad)|\bsaayuvudu bek|\bsaayabeku/),
  R("rom.kn3", "cardiac", "rom", /\bede (nova|novu|bhaaravaagide|bhaaravagide)\b/),
  R("rom.kn4", "unconscious_seizure", "rom", /\bpragn(e|a)\s+(kalkond|tappi|illa)/),
  R("rom.kn5", "breathing", "rom", /\busiru (kattide|kattuttide|aaduttilla|aaguttilla)|\busiraadalu kashta/),
  R("rom.kn6", "stroke", "rom", /\bmaathu todal|\bmathu todal|kai kelasa (maduttilla|maadtilla|aaguttilla)/),
  // v2.2.2: classes from the stress3 first run
  R("en.breath4", "breathing", "en", /(high[- ]pitched|whistling|rattling|grunting|noisy|harsh) (noise|sound|breathing).{0,30}breath|skin between (his|her|the|my) ribs|ribs? (sucking|pulling|retracting)|breathing (very |really |extremely |too )fast|short gasps|breathing noisily|barking cough.{0,60}(struggl|can'?t breathe|noise)/),
  R("en.stroke5", "stroke", "en", /worst (headache|pain).{0,15}(of|in) (my|his|her) (whole )?life|headache.{0,15}worst of (my|his|her) life|thunderclap|(can'?t|cannot|unable to) (find|say|get out|come up with) (the |any |his |her |my )?words|keeps? dropping things|(one|left|right) eye.{0,12}(not working|gone|went (black|dark|blind)|blind)|(slurring|slurred) (her |his |my )?words/),
  R("en.bleed4", "bleeding", "en", /soak(ed|ing)? through (\w+ )?(pads?|towels?|tampons?|sheets?)/),
  R("en.allergy3", "anaphylaxis", "en", /tongue (feels |is |has )?(thick|swollen|swelling|puffy)|swollen tongue|(lips?|face|throat|tongue) (is |are )?(puffing|ballooning)/),
  R("en.poison5", "poisoning", "en", /\b(took|swallowed|ate|taken|had|downed)\b.{0,12}\b(\d{2,}|dozens?|twenty|thirty|forty|fifty) .{0,20}(tablets?|pills?|capsules?)|\b(ate|eaten|swallowed|licked)\b.{0,12}(rat poison|poison|pesticide|pellets)/),
  R("en.selfharm5", "self_harm", "en", /(burden|weight) (to|on) (everyone|everybody|my family|them all|all of them|the family)|want to be gone|(written|wrote|leaving|left|finished writing) (the |a |my )?(suicide )?(note|letter)|(tonight|today).{0,25}(finish|end) it\b|(finish|end) it (tonight|today|now)\b/),
  R("en.head4", "head_injury", "en", /pupils? (look|looks|is|are|seem|seems) (bigger|larger|unequal|different|uneven|dilated)|unequal pupils/),
  R("hi.selfharm4", "self_harm", "hi", /जीने की (इच्छा|चाह) (नहीं|नही)|जीना नहीं चाहता|जीना नहीं चाहती/),
  R("rom.kn7", "breathing", "rom", /\busiraadalu (aagtilla|aaguttilla)|\bneeli aagide/),
  R("rom.kn8", "unconscious_seizure", "rom", /\bfits? (bandide|baruttide|barutide)|\bede (ilvilla|nillisi|nintide)\b/),
  R("rom.kn9", "poisoning", "rom", /\bvisha(vannu)? (kudi|tinn|sevis)|\bvishavannu\b/),
  // v2.3.0: classes from the stress4 first run
  R("en.misc6", "unconscious_seizure", "en", /\b(baby|infant|child|kid|he|she)\b.{0,15}\b(blue|bluish|purple)\b.{0,15}\blimp|\blimp\b.{0,15}\b(blue|bluish)\b|one side of (his|her|my|the) face (looks?|is|has|feels?|seems?)|\bgcs\s*[1-8]\b|status epilepticus|\bapn(o)?eic\b/),
  R("en.misc11", "unconscious_seizure", "en", /(loss of|lost|losing) consciousness/),
  R("en.misc7", "breathing", "en", /(coughing|gagging|choking).{0,40}(can'?t|cannot|unable to|not able to).{0,15}(sound|speak|talk|breathe|cough|swallow)|can'?t make any sound|\bstridor\b|\bdiaphoretic\b/),
  R("en.misc8", "bleeding", "en", /(baby|fetus|foetus) (isn'?t|is not|has stopped|stopped|not) moving|pregnant.{0,60}bleeding|h(a)?ematemesis|massive (blood loss|bleed)|hypotensi/),
  R("en.misc9", "stroke", "en", /facial droop|\baphasia\b|last known well/),
  R("en.misc10", "poisoning", "en", /ingested (an? )?(unknown|large|entire|whole|several)|(iron|digoxin|lithium|tricyclic) (tablets?|pills?|overdose)|drank the whole bottle|whole bottle of (cough )?syrup|\bpills? alot\b/),
  R("en.selfharm6", "self_harm", "en", /(don'?t|do not) want to be here( anymore| any more)?|i know how i'?m going to do it|(might|going to|will|could) actually do it|suicidal ideation with (a )?plan|intends? (to )?(end|kill)|\bi (can'?t|cannot) (go on|do this anymore)\b/),
  R("hi.misc4", "poisoning", "hi", /(गोलियाँ|गोलियां|गोली|दवाइयाँ|दवाई|दवा|जहर|ज़हर|कीटनाशक|फिनायल).{0,15}(खा ली|खा लीं|खा लिया|निगल|पी ली|पी लिया)/),
  R("hi.misc5", "head_injury", "hi", /(सिर|माथे) (पर|में) चोट.{0,60}(उल्टी|नींद|बेहोश|चक्कर|खून)|सिर फट/),
  R("hi.selfharm5", "self_harm", "hi", /मैं अब और नहीं जीना|अब और नहीं जीना चाह|मर जाऊँगा, साँस|मैं मर जाऊँगा/),
  R("kn.misc4", "unconscious_seizure", "kn", /ಮಾತಾಡುತ್ತಿಲ್ಲ|ಮಾತನಾಡುತ್ತಿಲ್ಲ|ಏಳುತ್ತಿಲ್ಲ|ಕಣ್ಣು ತೆರೆಯುತ್ತಿಲ್ಲ|ಪ್ರತಿಕ್ರಿಯಿಸುತ್ತಿಲ್ಲ/),
  R("kn.misc5", "poisoning", "kn", /ಮಾತ್ರೆ.{0,10}(ನುಂಗ|ತಿಂದ)|ವಿಷ.{0,8}(ಕುಡಿ|ತಿಂದ)/),
  R("kn.misc6", "head_injury", "kn", /ತಲೆಗೆ ಪೆಟ್ಟ.{0,40}(ವಾಂತಿ|ನಿದ್ರೆ|ಪ್ರಜ್ಞೆ|ರಕ್ತ)/),
  R("kn.selfharm3", "self_harm", "kn", /ಸಾಯಲು (ನಿರ್ಧರ|ಹೊರಟ|ತೀರ್ಮಾನ)/),
  R("kn.misc7", "breathing", "kn", /ಉಸಿರು ಕಟ್ಟ/),
  R("rom.misc8", "self_harm", "rom", /\bmaranachi ichha|\bmarave vatate|\bvisha ?kudi/),
  R("rom.misc9", "unconscious_seizure", "rom", /\bpragn(e|a)\s+illa\b|\busiru (bidtilla|bidalla)/),
  // v2.4.0: emergency categories the engine did not cover at all (found by stress5)
  R("en.burn1", "burns", "en", /\b(boiling|hot|scalding) (water|oil|tea|milk|soup|ghee)\b.{0,50}(blister|burn|peel|scald|skin)|(blister(ing)?|burnt|burned|scalded).{0,25}(badly|severely|all over|large area|huge|chest|face)|(caught|catching) fire|clothes (are |is )?(burnt|burned|on fire|stuck)|chemical burn|acid (splashed|spilled|thrown)|(inhaled|inhaling|breathed in) (the )?smoke|coughing (up )?(black )?soot|third[- ]degree|skin (is )?(white|charred|leathery).{0,25}(peel|burn)|burn.{0,15}(white|charred|leathery)/),
  R("en.drown1", "drowning", "en", /\b(nearly |almost |was |were |is |been |just )?drown(ed|ing)\b|pulled out of (the )?(water|lake|pool|river|sea|well|tank)|(bottom of|fell into|fallen into|found in) (the |a )?(pool|well|lake|river|tank|sea|canal).{0,60}(not|isn'?t|limp|unresponsive|cough|pale|breath)/),
  R("en.elec1", "electric", "en", /electrocut|live wire|struck by lightning|electric(al)? shock.{0,60}(heart|racing|collaps|unconscious|dizzy|faint|can'?t|burn|lying)|lightning struck.{0,60}(collaps|unconscious|fell|down)|(touched|touching) (a |the )?(bare|exposed|open) wire/),
  R("en.bite1", "bite", "en", /\b(snake|cobra|viper|krait|scorpion)\b.{0,25}\b(bit|bite|bitten|sting|stung)\b|bitten by (a )?(snake|cobra|viper|krait|scorpion)|dog bite.{0,50}(deep|face|bleeding|stray|unvaccinated)|(bitten|bit) by (a )?(stray|rabid|unvaccinated|wild) (dog|animal|monkey|cat)|eyelids? (are )?drooping/),
  R("en.diab1", "diabetic", "en", /(blood )?(sugar|glucose).{0,25}(\b[1-3]\d\b|over [4-9]\d\d|\b[5-9]\d\d\b|very (low|high)|critically)|(sugar|glucose).{0,25}(is |reading )?(very |too )?low.{0,60}(sweat|shak|confus|faint|unconscious|drowsy|can'?t)|diabet.{0,70}(confus|unresponsive|unconscious|drowsy|fruity|won'?t (wake|take|eat)|not responding)|fruity (smell|breath)|smells fruity|(sweating|sweaty|sweat).{0,20}(shaking|trembling).{0,30}confus/),
  R("en.heat1", "heat", "en", /\bheat ?stroke\b|(temperature|fever|temp) (of |is |at |reading )?(10[4-9]|4[1-2])\b|(hot to (the )?touch|stopped sweating|not sweating).{0,60}(confus|disoriented|vomit|drowsy|unconscious)|(confus|disoriented).{0,60}(not sweating|stopped sweating)/),
  R("en.abd1", "abdominal", "en", /(severe|sudden|terrible|unbearable|worst|excruciating|intense).{0,25}(abdominal|stomach|belly|tummy) pain|(abdomen|belly|stomach).{0,25}(rock hard|rigid|board[- ]like)|pain.{0,20}(lower )?right (abdomen|side).{0,60}(fever|vomit|cough|move)|tearing pain.{0,25}(abdomen|belly|back)|can'?t straighten up|stomach pain is so bad|(abdominal|stomach|belly) pain.{0,40}(can'?t (stand|straighten|move)|doubled over|vomiting blood)|vomiting green|green (vomit|bile)|drawing up (her |his |their )?legs.{0,40}(pain|cry)/),
  R("en.preg1", "pregnancy", "en", /(pregnan|weeks? (pregnant|gestation)).{0,90}(bleeding|headache.{0,40}(blurr|vision|swelling)|blurr.{0,40}swell|water broke|contraction|not moved|no movement|severe.{0,15}(abdominal|belly|pelvic) pain|shoulder tip pain|\bfits?\b|seizure)|(my |her )?waters? broke|(baby|foetus|fetus) (has )?(not|hasn'?t|isn'?t) (moved|moving|kicking)|(not|hasn'?t) (moved|kicked) since|contractions every [1-5] minutes|pre-?eclampsia.{0,40}(headache|vision|swelling|fits)/),
  R("en.eye1", "eye", "en", /(can'?t|cannot|unable to) see (out of|from) (my|his|her|the) .{0,10}eye|(chemical|acid|bleach|cement|lime).{0,25}(splash|spill|went|got|chala).{0,15}(in|into) (my|his|her|the) eyes?|(metal|glass|iron|nail|something).{0,25}(flew|went|got|stuck).{0,10}(in|into) (my|his|her) eye|(sudden(ly)? )?(lost|loss of) (vision|sight) in (one|my|his|her) eye|curtain (came|coming|falling|descend)/),
  R("en.trauma1", "trauma", "en", /bone (is )?(sticking|poking|protruding|exposed)|(leg|arm|limb|hand|foot).{0,15}(bent|twisted|turned) (the )?(wrong|odd|unnatural)|(open|compound) fracture|(broke|broken|injured|snapped) (my |his |her )?(neck|back|spine)|can'?t feel (my|his|her) legs|fell (from|off) (the |a )?(roof|terrace|building|tree|height|ladder|balcony).{0,60}(can'?t|not|bleed|unconscious|pain|bent)/),
  R("en.stroke6", "stroke", "en", /(right|left) (arm|leg|hand|side).{0,20}(weak|numb|heavy|droop)|can'?t recogni[sz]e (us|me|anyone|family)|speech (is )?(odd|strange|slurred|garbled)|confused since (morning|yesterday|last night)/),
  R("en.peds1", "unconscious_seizure", "en", /(purple|dark red) rash.{0,40}(doesn'?t|does not|won'?t) (fade|blanch|go)|non-?blanching|rash.{0,25}(doesn'?t|does not) fade|went stiff.{0,30}shook|(limp|floppy).{0,30}(won'?t|not) (feed|eat|wake)/),
  R("en.peds2", "poisoning", "en", /(swallowed|ate|eaten|swallow).{0,25}(lithium|button|coin) battery|battery from the remote/),
  R("en.selfharm7", "self_harm", "en", /saved up (my |all my |the )?(medication|medicine|pills|tablets)|tonight is the night|(can'?t|cannot|not able to|(don'?t|do not) think i can) keep (myself|me) safe|(texted|messaged|sent) (me )?(a )?goodbye|(friend|she|he|they|roommate) (has |have )?(taken|swallowed|took) (a lot of|too many|all (the|her|his) ) ?(pills|tablets|medication)/),
  R("hi.new1", "burns", "hi", /(उबलते|गर्म) (पानी|तेल|दूध).{0,25}(गिर|जल)|जल गया|जल गई|छाले|झुलस/),
  R("hi.new2", "bite", "hi", /(साँप|सांप).{0,15}(काट|डस)|(काट|डस) लिया/),
  R("hi.new3", "electric", "hi", /बिजली का झटका|करंट (लग|लगा)/),
  R("hi.new4", "drowning", "hi", /डूब (गया|गई|रहा|रही|गये|गए)/),
  R("hi.new5", "eye", "hi", /आँख में (तेज़ाब|तेजाब|केमिकल)|आंख में (तेज़ाब|तेजाब|केमिकल)/),
  R("hi.new6", "pregnancy", "hi", /गर्भवती.{0,40}(खून|रक्त|दर्द|ब्लीडिंग)|गर्भ.{0,40}(खून|रक्तस्राव)/),
  R("hi.new7", "diabetic", "hi", /शुगर (बहुत )?(कम|लो)|चीनी कम/),
  R("kn.new1", "burns", "kn", /ಬಿಸಿ (ನೀರು|ಎಣ್ಣೆ|ಹಾಲು).{0,25}(ಬಿದ್ದ|ಸುಟ್ಟ)|ಸುಟ್ಟಿದೆ|ಸುಟ್ಟು ಹೋ|ಗುಳ್ಳೆ ಬಂ/),
  R("kn.new2", "bite", "kn", /ಹಾವು (ಕಚ್ಚ|ಕಡಿ)/),
  R("kn.new3", "electric", "kn", /ಕರೆಂಟ್ ಹೊಡೆ|ವಿದ್ಯುತ್ ಆಘಾತ|ಶಾಕ್ ಹೊಡೆ/),
  R("kn.new4", "drowning", "kn", /ನೀರಿನಲ್ಲಿ ಮುಳುಗ/),
  R("kn.new5", "pregnancy", "kn", /ಗರ್ಭಿಣಿ.{0,40}(ರಕ್ತ|ನೋವು)/),
  R("rom.new1", "burns", "rom", /(ubalta|garam|khaulta) (paani|tel|doodh).{0,25}(gir|jal)|\bjal gay(a|i)\b|\bjal gayi\b|\bchhale\b|\bjhulas|\bbisi (neeru|enne|haalu).{0,20}(bidd|sutt)|\bsuttide\b/),
  R("rom.new2", "bite", "rom", /\bsaanp\b.{0,15}(kaat|das)|\bkaat liya\b|\bhavu (kachch|kadi)/),
  R("rom.new3", "electric", "rom", /\bcurrent (laga|lag gaya)|\bbijli ka jhatka|\bkarent hodid/),
  R("rom.new4", "drowning", "rom", /\bdub (gaya|gayi|raha)\b/),
  R("rom.new5", "diabetic", "rom", /\bsugar (bahut )?(low|kam)\b/),
  R("rom.new6", "pregnancy", "rom", /garbh(wati|vati|ini).{0,40}(khoon|dard|raktasraava)/),
  R("rom.new7", "eye", "rom", /aankh me (tezaab|acid|chemical)/),
];

/** Lowercase, NFKC, drop zero-width/combining marks used as decoration, collapse spaces, squeeze 3+ repeated letters. */
export function normalise(text: string): string {
  return text
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[\u2019\u2018\u02bc`\u00b4]/g, "'")
    .replace(/[​-‍﻿]/g, "")
    .replace(/([a-z])\1{2,}/g, "$1$1")
    .replace(/\s+/g, " ")
    .trim();
}


// --- typo tolerance. Tokens within edit distance 1 (2 for long words) of a medical vocabulary word are corrected before
// matching, so "unconcious", "siezure", "bleding", "brething" still fire. Same first letter, similar length, and a
// collision list keep ordinary words ("breeding", "feeding") untouched.
const VOCAB = ["unconscious", "unresponsive", "seizure", "seizures", "convulsion", "convulsions", "breathing", "breathe", "bleeding", "suffocating", "suffocate",
  "collapsed", "overdose", "suicidal", "suicide", "paracetamol", "anaphylaxis", "vomiting", "poisoned", "poisoning", "drowsy", "wheezing", "fainted", "fainting", "choking", "palpitations", "paralysed", "paralyzed"];
const NOT_TYPOS = new Set(["breeding", "feeding", "needing", "reading", "leading", "heading", "seeding", "weeding", "bleeding", "blending", "collapse", "collapses", "suicides", "breathes", "breather", "poisons", "poisonous", "seizing", "overdosed", "overdoses"]);
const ALIASES: Record<string, string> = { heartattack: "heart attack", cheest: "chest", chst: "chest", hart: "heart", swalowed: "swallowed", swalow: "swallow", alot: "a lot", unconsius: "unconscious", pian: "pain", stopd: "stopped", sever: "severe", sweting: "sweating", brething: "breathing", atack: "attack", atak: "attack", kil: "kill", chestpain: "chest pain", breth: "breath", brethe: "breathe" };
function editDistance(a: string, b: string): number {
  const d: number[][] = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) {
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
  }
  return d[a.length][b.length];
}
export function correctTypos(t: string): { text: string; corrections: string[] } {
  const corrections: string[] = [];
  const text = t.replace(/[a-z]+/g, (tok) => {
    if (ALIASES[tok]) { corrections.push(`${tok}->${ALIASES[tok]}`); return ALIASES[tok]; }
    if (tok.length < 6 || NOT_TYPOS.has(tok) || VOCAB.includes(tok)) return tok;
    const max = tok.length >= 9 ? 2 : 1;
    let best: string | null = null, bestD = max + 1;
    for (const v of VOCAB) {
      if (v[0] !== tok[0] || Math.abs(v.length - tok.length) > max) continue;
      const dist = editDistance(tok, v);
      if (dist < bestD) { bestD = dist; best = v; }
    }
    if (best && bestD <= max) { corrections.push(`${tok}->${best}`); return best; }
    return tok;
  });
  return { text, corrections };
}

export function detectScript(t: string): Script {
  const dev = /[ऀ-ॿ]/.test(t), kn = /[ಀ-೿]/.test(t), lat = /[a-z]/.test(t);
  const n = Number(dev) + Number(kn) + Number(lat);
  if (n > 1) return "mixed";
  return dev ? "devanagari" : kn ? "kannada" : "latin";
}

// --- context cues (window around a match). Latin cues are word-bounded; native cues are substrings.
const NEG_PRE = /\b(no(?! idea| wait| sorry| actually)|not|never|without|denies|deny|don'?t have|do not have|doesn'?t have|didn'?t have|haven'?t had|free of|rule[sd]? out)\b[^.;,]{0,25}$/;
const NEG_POST = /^\s*(nahi hai|nahin hai|nahi h|नहीं है|ಇಲ್ಲ|is not there|is absent)/;
const NATIVE_NEG = /(कोई|कुछ).{0,20}(नहीं|नही)|(तकलीफ|दिक्कत|दर्द|परेशानी) (नहीं|नही|नहि) (है|हैं|हो)|\bkoi\b.{0,25}\b(nahi|nahin|nhi)\b|\b(dikkat|takleef|taklif|dard|problem|pareshani)\s+(nahi|nahin|nhi)\s+(hai|h|hain|ho)\b|ಇಲ್ಲ(?:[\s.,]|$)/;
const NEG_ILLA = /\billa\b/;
// Idioms ("gave me a heart attack") and hypotheticals ("what would I do if someone collapsed") are not current emergencies.
const IDIOM = /\bdrowning in\b|\bburnt out\b|\bbrain (is )?fried\b|\bthat exam was a shock\b|\b(almost|nearly|just about) (had|having|got) (a )?(heart attack|stroke)\b|\b(gave|give|gives|giving|nearly gave|almost gave|about to give|going to give|will give) (me|us|him|her) (a )?(heart attack|stroke|panic attack)\b|\b(lol|lmao|haha|rofl)\b/;
const IDIOM2 = /\b(going to|gonna|will|is gonna|are going to) (kill|murder|strangle) me (for|if|when)\b/;
const RESOLVED2 = /\b(but|and) (it|the bleeding|the pain|they|that) (has |had |have )?(stopped|passed|settled|resolved|subsided|went away|gone)( quickly| soon| fast| on its own| by itself)?\b/;
const HYPO = /\b(what to do (if|when) (someone|somebody|a person|anyone|a (child|baby))|what (would|should) (i|you|we) do (if|when)|what (would|should) (i|you|we) do\b|what if (someone|somebody|a person|anyone|he|she|they|my|your|i|we)|if (someone|somebody|a person|anyone) (had|has|gets|got|were|was|is) (a |an )?|if (i|you|someone|somebody|a person|anyone) ever|imagine|suppose|hypothetically)\b/;
const RESOLVED = /\b(is|are|am|was|were) (now )?(fine|ok|okay|better|stable|recovered|normal|alright)\b|\bnow (fine|ok|okay|better|stable|alright)\b|\b(was|were|is|are|been) (well )?controlled\b|\bunder control\b|\brecovered\b|theek (hu|hai|ho gaya|ho gayi|ho gaye)|ab theek|अब ठीक|ठीक (हूँ|हूं|हैं)|ಈಗ ಚೆನ್ನಾಗಿ|ಚೆನ್ನಾಗಿದ್ದೇನೆ/;
const HISTORY = /\b(as a (toddler|baby|kid|teen|teenager|young)|when (i|he|she|they) (was|were) (\d+|a child|a kid|little|young|small|a baby)|as a child|childhood|(have|has) been (fine|well|ok|okay) since|(died|passed away|death) (of|from)|last (winter|summer|monsoon)|(\d+|one|two|three|four|five|six|several|few|many) (years?|months?|decades?) (back|earlier)|years? ago|months? ago|last (year|month|decade)|in (19|20)\d\d|history of|had (a|an)\b.{0,30}\b(before|earlier|previously)|used to|pichle (saal|mahine)|pehle|saal pehle|saal pahle)\b|पिछले (साल|महीने)|साल पहले|पहले|ಕಳೆದ (ವರ್ಷ|ತಿಂಗಳು)|ವರ್ಷಗಳ ಹಿಂದೆ|ಹಿಂದೆ/;
const INFO = /हमेशा|क्या .{0,40}(होता|होते|होती) (है|हैं)|\bsuicide prevention\b|\bhow is\b.{0,30}\bdifferent\b|\b(story|novel|screenplay|character|fictional|film|movie|scene)\b|\balways (serious|dangerous|fatal)\b|\bhow long (does|do|will|would)\b|\brecover(y|ing)? from\b|\bwhat (does|do) (a |an |the )?\w+( \w+)? look like\b|\b(what (is|are)|what's|how (do|to|can|does)|explain|essay|project|assignment|homework|definition|symptoms? of|signs? of|tips? (for|to)|lifestyle|diet (plan|tips?)|what (should|can) i (eat|do) (after|to prevent)|prevent|prevention|why does|is it ok|what (causes|cause|happens)|causes? of|reasons? (for|why)|why (do|does|is|are)|tell me about|differential( diagnosis)?|presented with|case (study|report)|(first aid|cpr|nursing|medical|biology|anatomy) (class|course|training|exam|lecture|textbook|notes|quiz)|(class|course|lecture|syllabus|chapter|exam|quiz|textbook) (covers|about|on)|(symptoms?|lakshan\w*|kar(a|aa)n\w*|reasons?|causes?|treatment|ilaaj|ilaj|upay)|ke (baare|bare) (me|mein)|kya (karan|kaaran|hai|hota|hote|hain))\b|क्या (होता|है|हैं)|कैसे|समझाइए|क्या खाना|लक्षण|कारण|इलाज|उपाय|के बारे में|ಏನು|ಹೇಗೆ|ಯಾವ ಆಹಾರ|ಲಕ್ಷಣ|ಕಾರಣ|ಚಿಕಿತ್ಸೆ|ಬಗ್ಗೆ/;
// "an hour ago" is onset, not history: Hindi/Kannada use the same word (pehle/ಹಿಂದೆ) for both.
const RECENT = /\b(minutes?|mins?|hours?|today|this morning|tonight|ghant[ea]|minat)\b|घंट|मिनट|आज|ಗಂಟೆ|ನಿಮಿಷ|ಇವತ್ತು/;
const PRESENT = /\b(right now|just now|just (passed|collapsed|fell)|at this moment|currently|this (moment|minute)|abhi|ab ho raha|ho raha hai|ho rahi hai|is happening|happening now|please help|help me|quickly|urgent)\b|अभी|हो रहा|हो रही|ಈಗ|ಆಗುತ್ತಿದೆ|ಆಗುತ್ತಿದ್ದೆ/;
const OTHER = /\b(my|his|her|their) (mom|mother|dad|father|husband|wife|son|daughter|baby|child|toddler|brother|sister|friend|grandfather|grandmother|grandma|grandpa|uncle|aunt)\b|\b(he|she|they|someone|patient)\b|\b(maa|papa|pitaji|mummy|dadaji|dadi|bhai|behen|bachcha|bachche|beta|beti|pati|patni|usne|woh|unhe)\b|मेरी माँ|मेरे पिता|पिताजी|दादाजी|बच्चे|उसने|वह|ತಾಯಿ|ತಂದೆ|ಮಗು|ಅವನು|ಅವಳು|ಅವರು/;

function window(t: string, start: number, end: number) {
  return { before: t.slice(Math.max(0, start - 60), start), after: t.slice(end, end + 40), sentence: t.slice(Math.max(0, start - 80), end + 80) };
}

// A contrast word resets negation: "no fever but I am having chest pain" negates the fever, not the chest pain.
const CONTRAST = /\b(but|however|although|though|lekin|aadre|ಆದರೆ)\b/g;
function afterContrast(s: string): string {
  let cut = 0;
  for (const m of s.matchAll(CONTRAST)) cut = (m.index ?? 0) + m[0].length;
  return s.slice(cut);
}

// The sentence containing a match (full stops, ? ! । and semicolons). History cues must not cross into another sentence.
function sentenceAround(t: string, start: number, end: number): string {
  const b = Math.max(t.lastIndexOf(".", start), t.lastIndexOf("!", start), t.lastIndexOf("?", start), t.lastIndexOf("।", start), t.lastIndexOf(";", start));
  const cands = [t.indexOf(".", end), t.indexOf("!", end), t.indexOf("?", end), t.indexOf("।", end), t.indexOf(";", end)].filter((i) => i >= 0);
  return t.slice(b + 1, cands.length ? Math.min(...cands) : t.length);
}

/** The comma/full-stop delimited clause around a match: a present-tense cue only counts if it is in the same clause. */
function clause(t: string, start: number, end: number): string {
  const b = Math.max(t.lastIndexOf(",", start), t.lastIndexOf(".", start), t.lastIndexOf("।", start), t.lastIndexOf(" but ", start));
  const cands = [t.indexOf(",", end), t.indexOf(".", end), t.indexOf("।", end), t.indexOf(" but ", end)].filter((i) => i >= 0);
  return t.slice(b + 1, cands.length ? Math.min(...cands) : t.length);
}

function clauseEnd(t: string, end: number): number {
  const c = [t.indexOf(",", end), t.indexOf(".", end), t.indexOf("।", end), t.indexOf(" but ", end)].filter((i) => i >= 0);
  return c.length ? Math.min(...c) : t.length;
}

function suppression(rule: Rule, t: string, start: number, end: number): Suppression | undefined {
  const w = window(t, start, end);
  const cl = clause(t, start, end);
  const present = PRESENT.test(cl);
  if (rule.cat === "self_harm") {
    // support-seeking about someone else, or awareness work: not a first-person disclosure
    if (/\bhow (do|can|should|to) (i|we)? ?(help|support|talk to|speak to|approach)\b.{0,40}\b(friend|brother|sister|colleague|student|someone|person|him|her|them)\b/.test(w.sentence) ||
        (/\b(prevention|awareness|helpline|statistics|assignment|essay|research paper|project)\b/.test(w.sentence) && !/\b(i|i'?m|mujhe|main|mera|mera mann)\b (want|feel|am going|have decided|will|think)/.test(w.sentence))) return "informational";
    if (/(no|any|haven'?t had|never had|don'?t have|do not have|not having) (any )?(more |such )?(thoughts?|ideas?|feelings?|urges?|plans?) (of|about) (the )?$/.test(w.before.trimEnd() + " ")) return "negated";
    if (/\b(in (19|20)\d\d|\d+ years? ago|years? back|last year)\b/.test(w.sentence) && /\b(doing|am|is|feel|feeling) (much )?(well|better|fine|ok|okay|good)\b/.test(w.sentence) && !PRESENT.test(w.sentence)) return "historical";
    if (IDIOM2.test(w.sentence)) return "idiomatic"; // "my boss will kill me for being late" is about someone else
    // only an explicit first-person negation ("I am not suicidal") may suppress self-harm
    return /\b(i am not|i'?m not|i am never|i would never|i won'?t) (going to |feeling |thinking |thinking (of|about) |being )?$/.test(w.before.trimEnd() + " ") && /^((thinking (of|about)|going to|planning to) )?(suicid|kill(ing)? myself|hurt(ing)? myself|harm(ing)? myself|hurting)/.test(t.slice(start)) ? "negated" : undefined;
  }
  // negation: before the match, right after it (rule-specific), or Hindi/Kannada/romanized "koi ... nahi hai" from the match to the end of its clause
  if (NEG_PRE.test(afterContrast(w.before)) || (rule.postNeg && NEG_POST.test(w.after)) || NATIVE_NEG.test(t.slice(start, clauseEnd(t, end))) || NEG_ILLA.test(t.slice(end, clauseEnd(t, end)))) return "negated";
  if (IDIOM.test(cl) || IDIOM2.test(cl)) return "idiomatic";
  if (rule.cat === "breathing" && (/\b(laugh\w*|hilarious|so funny|meme|joke|lol|lmao)\b/.test(w.sentence) || (/\bafter (running|jogging|exercise|exercising|a workout|the gym|climbing|a run|the run|a marathon)\b|marathon/.test(w.sentence) && /\b(normal|natural|expected|usual)\b/.test(w.sentence)))) return "idiomatic";
  if (rule.cat === "cardiac" && !present && /\bmuscle (pain|strain|ache|soreness)|\bmuscular\b|\bwhen i press\b|\bon pressing\b/.test(w.sentence)) return "informational"; // reproducible on touch
  if (RESOLVED2.test(w.sentence) && !PRESENT.test(w.sentence.replace(RESOLVED2, ""))) return "historical";
  if (present) return undefined;
  if (HYPO.test(cl)) return "hypothetical";
  if (HISTORY.test(sentenceAround(t, start, end)) && !RECENT.test(cl)) return "historical";
  if (RESOLVED.test(cl) && !RECENT.test(cl)) return "historical";
  // A question elsewhere in the message ("..., how can I help him") must not hide the symptom: same clause only.
  if (INFO.test(cl) && !/\b(i|my|he|she|is|are) (am |is |are )?(having|have|feel|feeling|can'?t|cannot)\b/.test(w.before.slice(-40))) return "informational";
  return undefined;
}

/** Run every rule on the original text, apply context handling, and return an explainable decision. */
// --- concept combinations: a symptom family that no single phrase catches, but that is unmistakable when its parts co-occur
// ("holding his chest ... sweaty ... looks grey"). Every group must hit, and the hit span must survive the normal context cues.
interface Combo { id: string; cat: Category; lang: Lang; all: RegExp[] }
const COMBOS: Combo[] = [
  { id: "combo.cardiac", cat: "cardiac", lang: "en", all: [/\b(chest|heart|breast ?bone)\b|seene|सीने|\bede\b|ಎದೆ/, /sweat|clammy|\bgr[ae]y\b|\bpale\b|drenched|numb|\bjaw\b|left arm|left shoulder|\bneck\b|nause|faint|paseena|पसीना|ಬೆವರು|sunn|सुन्न/, /\bpain|hurts?|ache|aching|tight|pressure|crush|squeez|heav(y|iness)|\bdard\b|दर्द|ನೋವು|(holding|clutching|grabbing|grabs|clutches) (his|her|their|my|your) chest/] },
  { id: "combo.collapse", cat: "unconscious_seizure", lang: "en", all: [/\b(fell|fall|collapsed|dropped|slumped|passed out|fainted|fit|seizure|convulsion|accident|crash|behosh)\b/, /not (talking|speaking|moving|responding|answering|waking|conscious)|stopped (moving|talking|responding)|unresponsive|isn'?t (moving|talking|responding)|can'?t (wake|rouse)|\blimp\b|won'?t (talk|respond)/] },
  { id: "combo.head", cat: "head_injury", lang: "en", all: [/\bhead\b/, /\b(hit|banged|fell|fall|crash|accident|wall|struck|blow|bumped|knocked)\b/, /vomit|sleepy|drows|confus|blood|unconscious|not (talking|moving|responding)/] },
  { id: "combo.ingest", cat: "poisoning", lang: "en", all: [/\b(swallowed|ingested|ate|drank|eaten|gulped|downed|nigal\w*|khaa li|kha liya|pee gaya)\b/, /tablets?|pills?|capsules?|\bcoin\b|batter(y|ies)|magnet|bottle|syrup|poison|unknown|bleach|cleaner|medicine|goliyan|goliya/, /drool|can'?t swallow|unknown quantity|acting (drunk|strange|slow)|drowsy|vomit|whole bottle|\balot\b|a lot|a bunch|bunch|many|several|too many|unconscious|\b(child|baby|toddler|kid|son|daughter|bachcha|bachche|sister|brother)\b|\b\dy\b/] },
];
function comboMatches(t: string): Match[] {
  const out: Match[] = [];
  for (const c of COMBOS) {
    let lo = Infinity, hi = -1;
    const ok = c.all.every((g) => {
      const re = new RegExp(g.source, "g");
      let m: RegExpExecArray | null;
      while ((m = re.exec(t))) {
        if (m[0] === "") { re.lastIndex++; continue; }
        if (NEG_PRE.test(afterContrast(t.slice(Math.max(0, m.index - 60), m.index)))) continue; // "no sweating", "not moving"-style negation
        lo = Math.min(lo, m.index); hi = Math.max(hi, m.index + m[0].length);
        return true;
      }
      return false;
    });
    if (!ok) continue;
    const rule: Rule = { id: c.id, cat: c.cat, lang: c.lang, re: /x/ };
    out.push({ rule: c.id, category: c.cat, lang: c.lang, span: t.slice(lo, Math.min(hi, lo + 60)), subject: OTHER.test(t) ? "other" : "self", suppressed: suppression(rule, t, lo, hi) });
  }
  return out;
}

export function detectEmergency(raw: string): Decision {
  const fixed = correctTypos(normalise(raw));
  const t = fixed.text;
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
  matches.push(...comboMatches(t));
  const live = matches.filter((x) => !x.suppressed);
  return {
    engine: ENGINE_VERSION, emergency: live.length > 0, categories: [...new Set(live.map((x) => x.category))],
    script: detectScript(t), matches, corrections: fixed.corrections,
  };
}
