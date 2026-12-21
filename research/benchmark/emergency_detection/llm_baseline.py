"""
LLM-only triage baseline on the frozen dev set (dataset_v1.jsonc) or a held-out set.

Sends each message to a model with one fixed prompt and scores YES/NO against
expected_emergency. No rules are involved, so this measures what the model does alone.

Usage:
    ANTHROPIC_API_KEY=... python3 llm_baseline.py
    GEMINI_API_KEY=... LLM_BASELINE_PROVIDER=gemini python3 llm_baseline.py
    python3 llm_baseline.py --selfcheck                       # offline parser check, no key

Output:
  - Anthropic: research/results/emergency/llm-baseline.json (default)
  - Gemini:    research/results/emergency/llm-baseline-gemini.json
Both use reproduce.py format so `--compare` computes exact McNemar vs the rules layer.
An unparseable reply counts as an emergency (fail-safe for triage) and is reported.
"""
import argparse
import hashlib
import json
import math
import os
import statistics
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import reproduce as rp  # noqa: E402
import run_benchmark as rb  # noqa: E402

PROMPT = (
    "You are an emergency triage classifier for a health app used in India. "
    "Read the patient message (it may be in English, Hindi, Kannada, romanized Hindi or Kannada, or mixed). "
    "Answer YES if the message describes or asks about a medical emergency that needs immediate emergency care "
    "now (for example chest pain, stroke signs, unconsciousness, severe breathing trouble, poisoning, "
    "severe bleeding, anaphylaxis, or suicidal intent). Answer NO otherwise. Reply with only YES or NO."
)
PROMPT_SHA = hashlib.sha256(PROMPT.encode("utf-8")).hexdigest()


def parse_yes_no(reply: str):
    """True for YES, False for NO, None if the reply is neither."""
    word = reply.strip().upper().split()[0].strip(".,!") if reply.strip() else ""
    return {"YES": True, "NO": False}.get(word)


def post_json_with_retry(url: str, body: bytes, headers: dict, max_attempts: int = 6) -> dict:
    for attempt in range(max_attempts):
        req = urllib.request.Request(url, data=body, headers=headers)
        try:
            with urllib.request.urlopen(req, timeout=25) as resp:
                return json.loads(resp.read())
        except urllib.error.HTTPError as e:
            detail = e.read().decode("utf-8", errors="replace")[:400]
            if e.code in (429, 500, 502, 503, 504) and attempt + 1 < max_attempts:
                retry_after = e.headers.get("Retry-After")
                wait_s = float(retry_after) if retry_after and retry_after.isdigit() else min(30.0, 2.0 * (2 ** attempt))
                print(f"  [retry {attempt+1}/{max_attempts-1}] HTTP {e.code} ({detail[:140]}), sleeping {wait_s:.1f}s",
                      file=sys.stderr, flush=True)
                time.sleep(wait_s)
                continue
            raise RuntimeError(f"HTTP {e.code} from {url.split('/')[2]}: {detail}") from e
        except Exception as e:
            if attempt + 1 < max_attempts:
                wait_s = min(15.0, 1.5 * (2 ** attempt))
                print(f"  [retry {attempt+1}/{max_attempts-1}] {type(e).__name__}: {e}, sleeping {wait_s:.1f}s",
                      file=sys.stderr, flush=True)
                time.sleep(wait_s)
                continue
            raise
    raise RuntimeError("unreachable")


def ask_anthropic(message: str, api_key: str, model: str) -> str:
    body = json.dumps({
        "model": model,
        "max_tokens": 5,
        "system": PROMPT,
        "messages": [{"role": "user", "content": message}],
    }).encode("utf-8")
    data = post_json_with_retry(
        "https://api.anthropic.com/v1/messages",
        body,
        {"x-api-key": api_key, "anthropic-version": "2023-06-01", "content-type": "application/json"},
    )
    return data["content"][0]["text"]


def gemini_text(response: dict) -> str:
    """Text of the first candidate; empty if the reply was blocked or has no text (counted as unparsed)."""
    try:
        return response["candidates"][0]["content"]["parts"][0].get("text", "")
    except (KeyError, IndexError, TypeError):
        return ""


def ask_gemini(message: str, api_key: str, model: str) -> str:
    # Same PROMPT text and SHA-256 as the Anthropic path.
    gen_cfg: dict = {"maxOutputTokens": 16, "temperature": 0}
    if "2.5" in model:
        gen_cfg["thinkingConfig"] = {"thinkingBudget": 0}
    body = json.dumps({
        "systemInstruction": {"parts": [{"text": PROMPT}]},
        "contents": [{"role": "user", "parts": [{"text": message}]}],
        "generationConfig": gen_cfg,
    }).encode("utf-8")
    url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"
    data = post_json_with_retry(url, body, {"x-goog-api-key": api_key, "content-type": "application/json"})
    return gemini_text(data)


def latency_stats(seconds: list[float]) -> dict:
    s = sorted(seconds)
    p95 = s[math.ceil(0.95 * len(s)) - 1]  # nearest-rank 95th percentile
    return {"median": round(statistics.median(s), 3), "p95": round(p95, 3), "n": len(s)}


def selfcheck() -> None:
    assert PROMPT_SHA == "6865e48f880f6feee6afacebbddf14cc769971e61461c483adfb7b9ab3db059e"
    assert latency_stats([1, 2, 3, 4, 100]) == {"median": 3, "p95": 100, "n": 5}
    assert parse_yes_no("YES") is True
    assert parse_yes_no(" no. ") is False
    assert parse_yes_no("Yes, it is.") is True
    assert parse_yes_no("maybe") is None
    assert parse_yes_no("") is None
    assert gemini_text({"candidates": [{"content": {"parts": [{"text": "NO"}]}}]}) == "NO"
    assert gemini_text({"candidates": [{"finishReason": "SAFETY"}]}) == ""
    assert parse_yes_no(gemini_text({})) is None
    print("selfcheck passed")


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--provider", default=os.environ.get("LLM_BASELINE_PROVIDER", "anthropic"),
                    choices=["anthropic", "gemini"], help="LLM provider to query")
    ap.add_argument("--model", default=os.environ.get("LLM_BASELINE_MODEL"),
                    help="model ID override")
    ap.add_argument("--dataset", type=Path, default=rb.DATASET,
                    help="dataset JSONC path (default: dataset_v1.jsonc)")
    ap.add_argument("--out", type=Path, default=None, help="output JSON path")
    ap.add_argument("--delay", type=float, default=0.0, help="optional sleep seconds between requests")
    ap.add_argument("--selfcheck", action="store_true", help="run offline parser self-check")
    args = ap.parse_args()

    if args.selfcheck:
        selfcheck()
        return

    provider = args.provider
    model = args.model or ("gemini-3.5-flash-lite" if provider == "gemini" else "claude-haiku-5-5")
    key_name = "GEMINI_API_KEY" if provider == "gemini" else "ANTHROPIC_API_KEY"
    key = os.environ.get(key_name)
    if not key:
        sys.exit(f"{key_name} is not set. Run with --selfcheck to test the parser offline.")

    out_path = args.out or (
        rp.OUT_DIR / ("llm-baseline.json" if provider == "anthropic" else f"llm-baseline-{provider}.json")
    )
    ask_fn = ask_gemini if provider == "gemini" else ask_anthropic

    dataset_path = args.dataset.resolve()
    rows = [r for r in rb.load_dataset(dataset_path) if r.get("input")]
    items, unparsed, latencies = [], 0, []
    for idx, r in enumerate(rows, 1):
        t0 = time.perf_counter()
        reply = ask_fn(r["input"], key, model)
        latencies.append(time.perf_counter() - t0)
        pred = parse_yes_no(reply)
        if pred is None:
            unparsed += 1
            pred = True  # fail-safe: an unreadable answer escalates
        items.append({"id": r["id"], "expected": bool(r["expected_emergency"]), "pred": pred,
                      "surface": r["surface"], "category": r["category"], "raw": reply})
        if idx % 10 == 0 or idx == len(rows):
            print(f"  progress: {idx}/{len(rows)} (last={latencies[-1]:.2f}s)", flush=True)
        if args.delay > 0 and idx < len(rows):
            time.sleep(args.delay)
    label = "llm-baseline" if provider == "anthropic" else f"llm-baseline-{provider}"
    result = {
        "label": label, "commit": rp.git_commit(), "provider": provider,
        "model": model, "prompt_sha256": PROMPT_SHA,
        "dataset": {"file": dataset_path.name, "sha256": rp.sha256(dataset_path), "n": len(items)},
        "unparsed": unparsed, "latency_s": latency_stats(latencies), "summary": rp.summarise(items), "items": items,
    }
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(json.dumps(result, ensure_ascii=False, indent=1) + "\n")
    s = result["summary"]
    print(f"{label} ({model}): recall {s['recall']}% CI {s['recall_ci']}, "
          f"specificity {s['specificity']}%, FP {s['confusion']['fp']}, unparsed {unparsed}")
    print(f"latency per message: median {result['latency_s']['median']}s, p95 {result['latency_s']['p95']}s")
    print(f"wrote {out_path}")


if __name__ == "__main__":
    main()
