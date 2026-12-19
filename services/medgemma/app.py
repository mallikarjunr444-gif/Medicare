"""MedGemma 2 server: google/medgemma-2-E4B-it behind an OpenAI-compatible API for the MediCare Worker (Dr. Smit).

Run:  uvicorn app:app --host 0.0.0.0 --port 8080
Env:  HF_TOKEN            Hugging Face token (the model is gated: accept its terms on the model page first,
                          or run `hf auth login` once on the machine)
      MEDGEMMA_API_KEY    shared secret the Worker sends as a Bearer token (required in production)
      MEDGEMMA_MODEL      default google/medgemma-2-E4B-it
      MEDGEMMA_SKIP_LOAD  "1" for tests (no model download)
"""
import hmac
import json
import os
import threading
import time
import uuid
from contextlib import asynccontextmanager
from typing import List, Optional

from fastapi import FastAPI, Header, HTTPException
from fastapi.responses import JSONResponse, StreamingResponse
from pydantic import BaseModel

MODEL_ID = os.environ.get("MEDGEMMA_MODEL", "google/medgemma-2-E4B-it")
API_KEY = os.environ.get("MEDGEMMA_API_KEY", "")
_state: dict = {}
_gpu = threading.Semaphore(int(os.environ.get("MEDGEMMA_CONCURRENCY", "2")))


def load() -> None:
    import torch
    from transformers import AutoModelForMultimodalLM, AutoProcessor

    _state["processor"] = AutoProcessor.from_pretrained(MODEL_ID)
    _state["model"] = AutoModelForMultimodalLM.from_pretrained(
        MODEL_ID, device_map="auto", torch_dtype=torch.bfloat16
    )


@asynccontextmanager
async def lifespan(_: FastAPI):
    if os.environ.get("MEDGEMMA_SKIP_LOAD") != "1":
        load()  # once, at start-up. Never per request.
    yield


app = FastAPI(title="MediCare MedGemma", lifespan=lifespan)


class Msg(BaseModel):
    role: str
    content: str


class ChatReq(BaseModel):
    model: Optional[str] = None
    messages: List[Msg]
    max_tokens: int = 320
    temperature: float = 0.6
    stream: bool = False


def to_chat(messages: List[Msg]) -> list:
    """The processor wants typed content blocks. A system prompt stays a system turn."""
    return [{"role": m.role, "content": [{"type": "text", "text": m.content}]} for m in messages if m.content.strip()]


def check_auth(authorization: Optional[str]) -> None:
    if not API_KEY:
        return
    token = (authorization or "").removeprefix("Bearer ").strip()
    if not hmac.compare_digest(token, API_KEY):
        raise HTTPException(status_code=401, detail="unauthorized")


def _generation_kwargs(req: ChatReq):
    proc, model = _state["processor"], _state["model"]
    inputs = proc.apply_chat_template(
        to_chat(req.messages), add_generation_prompt=True, tokenize=True, return_dict=True, return_tensors="pt"
    ).to(model.device)
    kw = dict(**inputs, max_new_tokens=req.max_tokens, do_sample=req.temperature > 0)
    if req.temperature > 0:
        kw["temperature"] = req.temperature
    return proc, model, inputs, kw


def generate_text(req: ChatReq) -> str:
    proc, model, inputs, kw = _generation_kwargs(req)
    with _gpu:
        out = model.generate(**kw)
    return proc.decode(out[0][inputs["input_ids"].shape[-1]:], skip_special_tokens=True).strip()


def generate_stream(req: ChatReq):
    from transformers import TextIteratorStreamer

    proc, model, _inputs, kw = _generation_kwargs(req)
    streamer = TextIteratorStreamer(proc.tokenizer, skip_prompt=True, skip_special_tokens=True)

    def run():
        with _gpu:
            model.generate(**kw, streamer=streamer)

    threading.Thread(target=run, daemon=True).start()
    yield from streamer


def sse(cid: str, delta: dict, finish: Optional[str] = None) -> str:
    chunk = {
        "id": cid, "object": "chat.completion.chunk", "created": int(time.time()), "model": MODEL_ID,
        "choices": [{"index": 0, "delta": delta, "finish_reason": finish}],
    }
    return f"data: {json.dumps(chunk)}\n\n"


@app.get("/health")
def health():
    return {"ok": True, "model": MODEL_ID, "loaded": "model" in _state}


@app.post("/v1/chat/completions")
def chat(req: ChatReq, authorization: Optional[str] = Header(default=None)):
    check_auth(authorization)
    if not req.messages:
        raise HTTPException(status_code=400, detail="messages required")
    if "model" not in _state:
        raise HTTPException(status_code=503, detail="model not loaded")
    cid = f"chatcmpl-{uuid.uuid4().hex[:24]}"
    if not req.stream:
        text = generate_text(req)
        return JSONResponse({
            "id": cid, "object": "chat.completion", "created": int(time.time()), "model": MODEL_ID,
            "choices": [{"index": 0, "message": {"role": "assistant", "content": text}, "finish_reason": "stop"}],
        })

    def events():
        yield sse(cid, {"role": "assistant"})
        for piece in generate_stream(req):
            if piece:
                yield sse(cid, {"content": piece})
        yield sse(cid, {}, "stop")
        yield "data: [DONE]\n\n"

    return StreamingResponse(events(), media_type="text/event-stream")
