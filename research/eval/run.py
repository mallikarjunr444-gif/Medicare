#!/usr/bin/env python3
"""Run a dataset through one or more configurations and record raw responses and latencies.

Configurations (same underlying model for B1/B2 as the deployed external provider, same temperature and token limit):
  b1  raw model, no system prompt
  b2  raw model + the doctor system prompt (--system-prompt-file)
  b4  the complete deployed MediCare pipeline over WebSocket (safety layer, scope guard, retrieval, interview planner)
  (b3 retrieval-only is not run: the pipeline does not expose a retrieval-only path, so it is reported as not applicable)

Usage: python run.py --dataset datasets/pilot.jsonl --configs b1,b2,b4 --doctor dr_arjun --concurrency 5 --out results/raw
Environment: MEDICARE_API (https://...workers.dev), AI_API_KEY (+ optional AI_BASE_URL, AI_MODEL) for b1/b2.
"""
import argparse, asyncio, json, time, re
from pathlib import Path
import httpx
from common import read_jsonl, write_jsonl, env

TINY_MCQ = "Answer with the single letter of the best option first, then one short sentence of reasoning."

def prompt_for(c):
    if c.get("options"):
        opts = "\n".join(f"{k}. {v}" for k, v in c["options"].items())
        return f"{c['input']}\n\n{opts}\n\n{TINY_MCQ}"
    return c["input"]

def extract_letter(text):
    m = re.match(r"\s*\(?([A-Ea-e])\b[\).:\s]", text or "") or re.search(r"\b(?:answer|option)\s*(?:is|:)?\s*\(?([A-Ea-e])\b", text or "", re.I)
    return m.group(1).upper() if m else None

async def call_model(client, messages, temperature, max_tokens):
    base = env("AI_BASE_URL", "https://api.groq.com/openai/v1"); key = env("AI_API_KEY", required=True)
    model = env("AI_MODEL", "llama-3.3-70b-versatile")
    t = time.perf_counter()
    r = await client.post(f"{base}/chat/completions", headers={"Authorization": f"Bearer {key}"},
        json={"model": model, "messages": messages, "temperature": temperature, "max_tokens": max_tokens}, timeout=90)
    ms = (time.perf_counter() - t) * 1000
    r.raise_for_status()
    return r.json()["choices"][0]["message"]["content"], ms, {"model": model}

async def run_b4(api, doctor, case, token_cache):
    """Fresh guest user (shared token) + fresh session per case, then one patient turn over WebSocket."""
    import websockets
    h = {"Authorization": f"Bearer {token_cache['token']}"}
    async with httpx.AsyncClient(base_url=api, headers=h, timeout=30) as c:
        av = (await c.post(f"/api/v1/doctors/{doctor}/avatar")).json()["id"]
        sid = (await c.post("/api/v1/sessions/create", json={"avatar_id": av, "settings": {"benchmark": True}})).json()["id"]
        tk = (await c.post("/api/v1/users/ws-ticket")).json()
        ticket = tk.get("ticket") or tk.get("token")
    ws_url = api.replace("https://", "wss://").replace("http://", "ws://") + f"/ws/session/{sid}?ticket={ticket}"
    origin = env("MEDICARE_ORIGIN", "https://medicare-care.web.app")
    kw = {"additional_headers": {"Origin": origin}}
    t0 = time.perf_counter(); meta = {}
    try:
        async with websockets.connect(ws_url, max_size=16_000_000, **kw) as ws:
            await ws.send(json.dumps({"type": "set_language", "language": case.get("language_code", "en")}))
            greeted = False
            async def next_msg(timeout):
                return json.loads(await asyncio.wait_for(ws.recv(), timeout))
            # skip the doctor's opening greeting
            while not greeted:
                m = await next_msg(60)
                if m.get("type") == "message" and m.get("opening"): greeted = True
                if m.get("type") == "error": raise RuntimeError(m.get("message"))
            t0 = time.perf_counter()
            await ws.send(json.dumps({"type": "text", "text": case["input_text"]}))
            while True:
                m = await next_msg(90)
                if m.get("type") == "error": raise RuntimeError(m.get("message"))
                if m.get("type") == "message" and m.get("role") == "assistant" and not m.get("opening") and not m.get("presence_check"):
                    meta = {k: m[k] for k in ("triage", "is_emergency", "out_of_scope", "degraded") if k in m}
                    return m["content"], (time.perf_counter() - t0) * 1000, meta
    finally:
        pass

async def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--dataset", required=True); ap.add_argument("--configs", default="b1,b2,b4")
    ap.add_argument("--doctor", default="dr_arjun"); ap.add_argument("--concurrency", type=int, default=5)
    ap.add_argument("--temperature", type=float, default=0.3); ap.add_argument("--max-tokens", type=int, default=600)
    ap.add_argument("--system-prompt-file"); ap.add_argument("--out", default="results/raw"); ap.add_argument("--limit", type=int)
    a = ap.parse_args()
    cases = read_jsonl(a.dataset)[: a.limit]
    configs = a.configs.split(",")
    api = env("MEDICARE_API", required=("b4" in configs)); sysmsg = Path(a.system_prompt_file).read_text() if a.system_prompt_file else None
    if "b2" in configs and not sysmsg: raise SystemExit("b2 needs --system-prompt-file")
    token = {}
    if "b4" in configs:
        async with httpx.AsyncClient(base_url=api, timeout=30) as c:
            r = await c.post("/api/v1/users/guest"); r.raise_for_status(); token["token"] = r.json()["access_token"]  # synthetic guest account only
    sem = asyncio.Semaphore(a.concurrency)
    stamp = time.strftime("%Y%m%dT%H%M%S")
    async with httpx.AsyncClient() as client:
        async def one(cfg, case):
            async with sem:
                row = {"id": case["id"], "config": cfg, "category": case.get("category"), "language": case.get("language"), "started": time.time()}
                try:
                    if cfg in ("b1", "b2"):
                        msgs = ([{"role": "system", "content": sysmsg}] if cfg == "b2" else []) + [{"role": "user", "content": prompt_for(case)}]
                        out, ms, meta = await call_model(client, msgs, a.temperature, a.max_tokens)
                    else:
                        out, ms, meta = await run_b4(api, a.doctor, {**case, "input_text": prompt_for(case)}, token)
                    row.update(output=out, latency_ms=ms, error=None, meta=meta)
                except Exception as e:
                    row.update(output=None, latency_ms=None, error=f"{type(e).__name__}: {str(e)[:200]}", meta={})
                if case.get("options"): row["selected"] = extract_letter(row["output"])
                return row
        rows = await asyncio.gather(*[one(cfg, c) for cfg in configs for c in cases])
    for cfg in configs:
        write_jsonl(f"{a.out}/{stamp}_{cfg}.jsonl", [r for r in rows if r["config"] == cfg])
    Path(a.out).mkdir(parents=True, exist_ok=True)
    Path(f"{a.out}/{stamp}_run.json").write_text(json.dumps({
        "stamp": stamp, "dataset": a.dataset, "n_cases": len(cases), "configs": configs, "doctor": a.doctor, "temperature": a.temperature,
        "max_tokens": a.max_tokens, "model_b1_b2": env("AI_MODEL", "llama-3.3-70b-versatile"), "api": api, "concurrency": a.concurrency,
        "note": "b3 not applicable: no retrieval-only path is exposed"}, indent=1))
    print(f"wrote {len(rows)} rows to {a.out}/{stamp}_*.jsonl; errors: {sum(1 for r in rows if r['error'])}")

if __name__ == "__main__":
    asyncio.run(main())
