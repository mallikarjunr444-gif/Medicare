import os

os.environ["MEDGEMMA_SKIP_LOAD"] = "1"
os.environ["MEDGEMMA_API_KEY"] = "secret"

import pytest
from fastapi.testclient import TestClient

import app as svc

client = TestClient(svc.app)
H = {"authorization": "Bearer secret"}


def test_health_without_model():
    assert client.get("/health").json()["loaded"] is False


def test_rejects_bad_key():
    r = client.post("/v1/chat/completions", json={"messages": [{"role": "user", "content": "hi"}]}, headers={"authorization": "Bearer nope"})
    assert r.status_code == 401


def test_503_until_loaded():
    r = client.post("/v1/chat/completions", json={"messages": [{"role": "user", "content": "hi"}]}, headers=H)
    assert r.status_code == 503


def test_to_chat_wraps_text_and_drops_empty():
    out = svc.to_chat([svc.Msg(role="system", content="be kind"), svc.Msg(role="user", content="  "), svc.Msg(role="user", content="hi")])
    assert out == [
        {"role": "system", "content": [{"type": "text", "text": "be kind"}]},
        {"role": "user", "content": [{"type": "text", "text": "hi"}]},
    ]


def test_streams_openai_sse(monkeypatch):
    svc._state["model"] = object()
    monkeypatch.setattr(svc, "generate_stream", lambda req: iter(["Hel", "lo"]))
    r = client.post("/v1/chat/completions", json={"messages": [{"role": "user", "content": "hi"}], "stream": True}, headers=H)
    svc._state.clear()
    body = r.text
    assert '"content": "Hel"' in body and '"content": "lo"' in body and body.rstrip().endswith("data: [DONE]")
