"""Speaker and prompt rules for the Indic TTS service.

Speaker names are taken from the Indic Parler-TTS model card (Kannada: Suresh, Anu, Chetan, Vidya;
Hindi: Rohit, Divya, Aman, Rani). The model card does NOT state each speaker's gender, so the genders below are
inferred from the names. Listen to each voice before relying on it, and edit VOICES if one is wrong.
Languages without a verified speaker are refused instead of guessed, so speech is never produced in the wrong voice.
"""

VOICES: dict[str, dict[str, str]] = {
    "kn": {"female": "Anu", "male": "Suresh"},
    "hi": {"female": "Divya", "male": "Rohit"},
}

LANGUAGES = {"kn": "Kannada", "hi": "Hindi"}
MAX_CHARS = 900


class TtsRequestError(ValueError):
    pass


def pick_speaker(language: str, gender: str) -> str:
    if language not in VOICES:
        raise TtsRequestError(f"language '{language}' has no verified voice (supported: {', '.join(sorted(VOICES))})")
    if gender not in ("female", "male"):
        raise TtsRequestError("gender must be 'female' or 'male'")
    return VOICES[language][gender]


def describe(speaker: str) -> str:
    # Parler-TTS takes a natural-language description of the voice. Named speakers keep the voice identical between replies.
    return (
        f"{speaker}'s voice is warm, calm and clear, with a natural conversational pace, "
        "recorded very closely with almost no background noise."
    )


def clean_text(text: str) -> str:
    text = " ".join(text.split())
    if not text:
        raise TtsRequestError("text is empty")
    if len(text) > MAX_CHARS:
        raise TtsRequestError(f"text is longer than {MAX_CHARS} characters")
    return text
