"""watsonx.ai chat, Gemini speech and the safety checks."""
import base64
import io
import re
import wave

import requests

# Mirrors workers/api/src/safety.ts, plus a few self-harm phrasings.
EMERGENCY = re.compile(
    r"chest pain|heart attack|(cannot|can't|unable to|struggling to) breathe|stroke\b|slurred speech|"
    r"facial drooping|arm weakness|unconscious|passed out|loss of consciousness|severe bleeding|"
    r"vomiting blood|coughing (up )?blood|anaphylaxis|throat closing|suicid|kill myself|end my life|"
    r"want to die|self[- ]harm|सीने में दर्द|आत्महत्या|ಎದೆ ನೋವು|ಆತ್ಮಹತ್ಯೆ", re.I)

EMERGENCY_MESSAGE = (
    "This may be an emergency. Call 112 now or go to the nearest emergency department. Do not drive yourself. "
    "For emotional crisis support call KIRAN 1800-599-0019 or Tele-MANAS 14416.")

SYSTEM = (
    "You are {doctor}, an AI health assistant for MediCare, not a licensed clinician. Reply in {language}. "
    "Be warm and brief (under 90 words) and ask one question at a time. Never give a definite diagnosis, "
    "never prescribe drugs or doses. Discuss only health and wellbeing; politely decline other topics. "
    "For emergencies tell the person to call 112.")


def is_emergency(text):
    return bool(EMERGENCY.search(text))


def ask_watsonx(cfg, history, doctor, language):
    token = requests.post(
        "https://iam.cloud.ibm.com/identity/token",
        data={"grant_type": "urn:ibm:params:oauth:grant-type:apikey", "apikey": cfg["WATSONX_API_KEY"]},
        timeout=30)
    if not token.ok:
        raise RuntimeError(f"IBM login failed ({token.status_code}). Check WATSONX_API_KEY.")
    res = requests.post(
        f"{cfg['WATSONX_URL'].rstrip('/')}/ml/v1/text/chat?version=2024-05-31",
        headers={"Authorization": f"Bearer {token.json()['access_token']}"},
        json={
            "model_id": cfg["WATSONX_MODEL"],
            "project_id": cfg["WATSONX_PROJECT_ID"],
            "messages": [{"role": "system", "content": SYSTEM.format(doctor=doctor, language=language)}, *history[-12:]],
            "max_tokens": 400,
            "temperature": 0.3,
        },
        timeout=60)
    if not res.ok:
        raise RuntimeError(f"watsonx error {res.status_code}: {res.text[:300]}")
    return res.json()["choices"][0]["message"]["content"].strip()


def to_wav(data, mime):
    """Gemini may return WAV or raw 24 kHz PCM; always give back WAV."""
    if data[:4] == b"RIFF":
        return data
    match = re.search(r"rate=(\d+)", mime or "")
    out = io.BytesIO()
    with wave.open(out, "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(int(match.group(1)) if match else 24000)
        w.writeframes(data)
    return out.getvalue()


def speak(cfg, text, voice):
    """Try each Gemini key in turn."""
    url = f"https://generativelanguage.googleapis.com/v1beta/models/{cfg['GEMINI_TTS_MODEL']}:generateContent"
    body = {
        "contents": [{"role": "user", "parts": [{"text": text}]}],
        "generationConfig": {
            "responseModalities": ["AUDIO"],
            "speechConfig": {"voiceConfig": {"prebuiltVoiceConfig": {"voiceName": voice}}},
        },
    }
    errors = []
    for number, key in enumerate(filter(None, cfg["GEMINI_API_KEYS"]), 1):
        try:
            res = requests.post(url, headers={"x-goog-api-key": key}, json=body, timeout=60)
            if not res.ok:
                errors.append(f"key {number}: HTTP {res.status_code} {res.text[:200]}")
                continue
            part = res.json()["candidates"][0]["content"]["parts"][0]["inlineData"]
            return to_wav(base64.b64decode(part["data"]), part.get("mimeType"))
        except (requests.RequestException, KeyError, IndexError, ValueError) as e:
            errors.append(f"key {number}: {type(e).__name__}")
    raise RuntimeError("Gemini voice failed. " + " | ".join(errors or ["no key set"]))
