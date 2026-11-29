import os
import sys

os.environ["INDIC_TTS_SKIP_LOAD"] = "1"
os.environ["INDIC_TTS_API_KEY"] = "secret"
sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

import pytest
from fastapi.testclient import TestClient

import app as service
import engine
from voices import TtsRequestError, clean_text, describe, pick_speaker


def test_speakers_come_from_the_model_card_and_unknown_languages_are_refused():
    assert pick_speaker("kn", "female") == "Anu"
    assert pick_speaker("kn", "male") == "Suresh"
    assert pick_speaker("hi", "female") == "Divya"
    assert pick_speaker("hi", "male") == "Rohit"
    with pytest.raises(TtsRequestError):
        pick_speaker("ta", "female")  # no verified voice: refuse instead of guessing
    with pytest.raises(TtsRequestError):
        pick_speaker("kn", "robot")


def test_text_rules():
    assert clean_text("  ನಮಸ್ಕಾರ   ") == "ನಮಸ್ಕಾರ"
    with pytest.raises(TtsRequestError):
        clean_text("   ")
    with pytest.raises(TtsRequestError):
        clean_text("a" * 901)
    assert "Anu" in describe("Anu")


def test_api(monkeypatch):
    c = TestClient(service.app)
    body = {"text": "ನಮಸ್ಕಾರ", "language": "kn", "gender": "female"}
    assert c.post("/v1/tts", json=body).status_code == 401
    h = {"x-api-key": "secret"}
    assert c.post("/v1/tts", json={**body, "language": "ta"}, headers=h).status_code == 400
    assert c.post("/v1/tts", json=body, headers=h).status_code == 503  # model not loaded
    calls = []
    monkeypatch.setattr(engine, "is_loaded", lambda: True)
    monkeypatch.setattr(engine, "synthesize", lambda t, d: calls.append(t) or b"RIFFfake")
    r = c.post("/v1/tts", json=body, headers=h)
    assert r.status_code == 200 and r.headers["content-type"] == "audio/wav" and r.headers["x-tts-speaker"] == "Anu"
    c.post("/v1/tts", json=body, headers=h)
    assert len(calls) == 1  # the repeat came from the cache
    assert c.get("/health").json()["languages"] == ["hi", "kn"]
