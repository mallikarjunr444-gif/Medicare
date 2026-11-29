"""Indic TTS service: Indic Parler-TTS behind a small HTTP API, used by the MediCare Worker as a backup voice.

Run:  uvicorn app:app --host 0.0.0.0 --port 8080
Env:  INDIC_TTS_API_KEY (required in production), HF_TOKEN (the model is gated: accept its terms on Hugging Face first)
"""
import hashlib
import hmac
import os
import time
from collections import OrderedDict
from contextlib import asynccontextmanager

from fastapi import FastAPI, Header, HTTPException
from fastapi.responses import Response
from pydantic import BaseModel

import engine
from voices import LANGUAGES, VOICES, TtsRequestError, clean_text, describe, pick_speaker

API_KEY = os.environ.get("INDIC_TTS_API_KEY", "")
CACHE_MAX = 200
_cache: "OrderedDict[str, bytes]" = OrderedDict()


@asynccontextmanager
async def lifespan(_: FastAPI):
    if os.environ.get("INDIC_TTS_SKIP_LOAD") != "1":
        engine.load()  # once, at start-up. Never per request.
    yield


app = FastAPI(title="MediCare Indic TTS", lifespan=lifespan)


class Req(BaseModel):
    text: str
    language: str
    gender: str = "female"


def _auth(key: str | None) -> None:
    if API_KEY and not hmac.compare_digest(key or "", API_KEY):
        raise HTTPException(401, "unauthorized")


@app.get("/health")
def health():
    return {"ok": engine.is_loaded(), "device": engine.device(), "languages": sorted(LANGUAGES)}


@app.get("/voices")
def voices():
    return {lang: {"name": LANGUAGES[lang], **v} for lang, v in VOICES.items()}


@app.post("/v1/tts")
def tts(req: Req, x_api_key: str | None = Header(default=None)):
    _auth(x_api_key)
    try:
        speaker = pick_speaker(req.language, req.gender)
        text = clean_text(req.text)
    except TtsRequestError as e:
        raise HTTPException(400, str(e))
    if not engine.is_loaded():
        raise HTTPException(503, "model not loaded")
    key = hashlib.sha256(f"{req.language}|{speaker}|{text}".encode()).hexdigest()
    hit = _cache.get(key)
    started = time.perf_counter()
    if hit is None:
        hit = engine.synthesize(text, describe(speaker))
        _cache[key] = hit
        if len(_cache) > CACHE_MAX:
            _cache.popitem(last=False)
    else:
        _cache.move_to_end(key)
    ms = int((time.perf_counter() - started) * 1000)
    return Response(hit, media_type="audio/wav", headers={"x-tts-speaker": speaker, "x-tts-ms": str(ms), "x-tts-model": "ai4bharat/indic-parler-tts"})
