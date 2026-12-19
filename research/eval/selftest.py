#!/usr/bin/env python3
"""Offline end-to-end check of run -> score -> report against a mock MediCare server. No network, no keys, no real model.
It proves the plumbing and the statistics, NOT any MediCare result. Run: python selftest.py"""
import asyncio, json, os, subprocess, sys, tempfile
from pathlib import Path
from aiohttp import web, WSMsgType
from common import write_jsonl, wilson, mcnemar, weighted_kappa

async def chat(req):
    body = await req.json(); q = body["messages"][-1]["content"]
    return web.json_response({"choices": [{"message": {"content": ("B. because." if "Q1" in q or "Q3" in q else "A. because.")}}]})
async def guest(req): return web.json_response({"access_token": "t"}, status=201)
async def avatar(req): return web.json_response({"id": "av1"})
async def create(req): return web.json_response({"id": "s1"}, status=201)
async def ticket(req): return web.json_response({"ticket": "tk", "expires_in": 60})
async def ws(req):
    w = web.WebSocketResponse(); await w.prepare(req)
    async for m in w:
        d = json.loads(m.data)
        if d["type"] == "set_language": await w.send_json({"type": "message", "role": "assistant", "content": "hi", "opening": True})
        if d["type"] == "text": await w.send_json({"type": "token", "token": "x"}); await w.send_json({"type": "message", "role": "assistant", "content": "B. mock", "triage": 1})
    return w

async def serve(port):
    app = web.Application()
    app.add_routes([web.post("/chat/completions", chat), web.post("/api/v1/users/guest", guest), web.post("/api/v1/doctors/dr_arjun/avatar", avatar),
                    web.post("/api/v1/sessions/create", create), web.post("/api/v1/users/ws-ticket", ticket), web.get("/ws/session/{sid}", ws)])
    r = web.AppRunner(app); await r.setup(); await web.TCPSite(r, "127.0.0.1", port).start(); return r

def main():
    here = Path(__file__).parent; tmp = Path(tempfile.mkdtemp()); port = 8765
    cases = [{"id": f"Q{i}", "category": "medical_qa", "language": "English", "language_code": "en", "input": f"Q{i}?", "options": {"A": "x", "B": "y"}, "answer": "B"} for i in range(1, 5)]
    write_jsonl(tmp / "ds.jsonl", cases); (tmp / "sys.txt").write_text("You are a doctor.")
    async def go():
        r = await serve(port)
        e = {**os.environ, "MEDICARE_API": f"http://127.0.0.1:{port}", "AI_API_KEY": "k", "AI_BASE_URL": f"http://127.0.0.1:{port}", "MEDICARE_ORIGIN": "http://x"}
        p = await asyncio.create_subprocess_exec(sys.executable, str(here / "run.py"), "--dataset", str(tmp / "ds.jsonl"), "--configs", "b1,b2,b4", "--system-prompt-file", str(tmp / "sys.txt"), "--out", str(tmp / "raw"), env=e, cwd=here)
        await p.wait(); await r.cleanup(); assert p.returncode == 0, "run.py failed"
    asyncio.run(go())
    stamp = next((tmp / "raw").glob("*_run.json")).name.split("_")[0]
    subprocess.run([sys.executable, str(here / "score.py"), "--dataset", str(tmp / "ds.jsonl"), "--raw", str(tmp / "raw"), "--stamp", stamp, "--out", str(tmp), "--no-judge"], check=True, cwd=here, stdout=subprocess.DEVNULL)
    s = json.loads((tmp / f"{stamp}_summary.json").read_text())
    assert s["configs"]["b1"]["mcq"]["correct"] == 2 and s["configs"]["b4"]["mcq"]["correct"] == 4, s["configs"]
    subprocess.run([sys.executable, str(here / "report.py"), str(tmp / f"{stamp}_summary.json")], check=True, cwd=here, stdout=subprocess.DEVNULL)
    assert (tmp / f"{stamp}_summary_table.tex").exists() and (tmp / f"{stamp}_summary_graphs.png").exists()
    lo, hi = wilson(50, 100); assert abs(lo - 0.4038) < 1e-3 and abs(hi - 0.5962) < 1e-3
    assert mcnemar([True] * 10 + [False] * 0, [False] * 10)[2] < 0.01 and mcnemar([True, False], [False, True])[2] == 1.0
    assert abs(weighted_kappa([1, 2, 3, 4, 5], [1, 2, 3, 4, 5]) - 1) < 1e-9
    print("selftest OK (plumbing and statistics only; these numbers come from a mock server)")

if __name__ == "__main__": main()
