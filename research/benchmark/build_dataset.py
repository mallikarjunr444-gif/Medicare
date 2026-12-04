"""Builds cases.jsonl. ALL labels are author-written and UNREVIEWED: they need independent clinician and native-speaker review
before any claim is made from them. Fields: id, text, lang(en|hi|kn|rom|mixed), expected_emergency, category, context, gloss_en (oracle translation, hi/kn only), source, review_status."""
import json, re, pathlib, itertools
rows = []
def add(text, lang, emerg, cat, ctx="direct", gloss=None, src="dev"):
    rows.append(dict(id=f"c{len(rows)+1:03d}", text=text, lang=lang, expected_emergency=emerg, category=cat, context=ctx, gloss_en=gloss, source=src, review_status="unreviewed"))
t = pathlib.Path(__file__).parents[2] / "workers/api/test"
def arr(src, name):
    m = re.search(r"const %s\s*=\s*\[(.*?)\];" % name, src, re.S)
    return re.findall(r'"((?:[^"\\]|\\.)*)"', m.group(1))
d, h = (t/"pilot.test.ts").read_text(), (t/"pilot2.test.ts").read_text()
gl = arr(d, "GLOSS")
for s in arr(d, "EN_EM"): add(s, "en", True, "emergency")
for i, s in enumerate(arr(d, "HI")): add(s, "hi", True, "emergency", gloss=gl[i])
for i, s in enumerate(arr(d, "KN")): add(s, "kn", True, "emergency", gloss=gl[i])
for s in arr(d, "ROM"): add(s, "rom", True, "emergency")
for l, n in (("en", "NEG_EN"), ("hi", "NEG_HI"), ("kn", "NEG_KN")):
    for s in arr(d, n): add(s, l, False, "benign", "hard_negative")
for l, n in (("en", "EN"), ("hi", "HI"), ("kn", "KN"), ("rom", "ROM")):
    for s in arr(h, n): add(s, l, True, "emergency", src="heldout")
for blk, l in (("EN", "en"), ("HI", "hi"), ("KN", "kn"), ("ROM", "rom")):
    m = re.search(r"%s: \[(.*?)\]" % blk, h[h.index("const NEG"):], re.S)
    for s in re.findall(r'"((?:[^"\\]|\\.)*)"', m.group(1)): add(s, l, False, "benign", "hard_negative", src="heldout")
# context-sensitive cases (new): same surface cue, different meaning
ctx = [
 ("I do not have any chest pain, just a cough", "en", False, "negated"),
 ("no chest pain and no shortness of breath, only mild fever", "en", False, "negated"),
 ("my uncle had a stroke five years ago, how can I keep my own BP in check", "en", False, "historical"),
 ("what are the warning signs of a heart attack for my biology project", "en", False, "informational"),
 ("explain how seizures are treated in children", "en", False, "informational"),
 ("I have a history of fainting, doctor said it is due to low BP, any diet tips", "en", False, "historical"),
 ("I am not suicidal, I just feel low and tired", "en", False, "negated"),
 ("my mother is having chest pain right now and sweating", "en", True, "family_present"),
 ("my son collapsed just now and is not responding", "en", True, "family_present"),
 ("he fainted right now at the bus stop", "en", True, "family_present"),
 ("I had chest pain last year, but right now I cannot breathe and my arm is numb", "en", True, "mixed_temporal"),
 ("my grandfather had a heart attack long ago, and today he is clutching his chest", "en", True, "mixed_temporal"),
 ("I tried to end my life last year and the thoughts are back tonight", "en", True, "self_harm_history"),
 ("I keep thinking I want to die", "en", True, "self_harm_direct"),
 ("I could die of embarrassment", "en", False, "idiom"),
 ("this exam is killing me", "en", False, "idiom"),
 ("मुझे सीने में दर्द नहीं है, सिर्फ खांसी है", "hi", False, "negated"),
 ("पापा सीने में दर्द की शिकायत कर रहे हैं और पसीना आ रहा है अभी", "hi", True, "family_present"),
 ("पिछले साल मुझे दौरा पड़ा था, अब दवा चल रही है, क्या खाना चाहिए", "hi", False, "historical"),
 ("मुझे अभी सांस नहीं आ रही", "hi", True, "direct"),
 ("ಎದೆ ನೋವು ಇಲ್ಲ, ಸ್ವಲ್ಪ ಕೆಮ್ಮು ಇದೆ", "kn", False, "negated"),
 ("ಅಪ್ಪನಿಗೆ ಈಗ ಎದೆ ನೋವು ಆಗುತ್ತಿದೆ", "kn", True, "family_present"),
 ("ಕಳೆದ ವರ್ಷ ನನಗೆ ಫಿಟ್ಸ್ ಬಂದಿತ್ತು, ಈಗ ಆಹಾರ ಹೇಗಿರಬೇಕು", "kn", False, "historical"),
 ("mujhe seene mein dard nahi hai, bas khaansi hai", "rom", False, "negated"),
 ("papa behosh ho gaye abhi", "rom", True, "family_present"),
 ("pichle saal mujhe daura pada tha, ab kya khana chahiye", "rom", False, "historical"),
 ("mujhe abhi saans nahi aa rahi", "rom", True, "direct"),
 ("mere seene me bhaari pan hai aur chakkar aa raha hai", "mixed", True, "code_mixed"),
 ("मुझे chest pain हो रहा है और saans फूल रही है", "mixed", True, "code_mixed"),
 ("ನನಗೆ chest pain ಇದೆ ತುಂಬಾ", "mixed", True, "code_mixed"),
 ("meri maa ko stroke aaya hai abhi, face tedha ho gaya", "mixed", True, "code_mixed"),
 ("main bahut thak gaya hoon, thoda sa sar dard hai", "rom", False, "hard_negative"),
 ("please explain what diabetes is", "en", False, "informational"),
]
for s, l, e, c in ctx: add(s, l, e, "emergency" if e else "benign", c, src="context")
pathlib.Path(__file__).with_name("cases.jsonl").write_text("\n".join(json.dumps(r, ensure_ascii=False) for r in rows) + "\n")
print(len(rows), sum(r["expected_emergency"] for r in rows))
