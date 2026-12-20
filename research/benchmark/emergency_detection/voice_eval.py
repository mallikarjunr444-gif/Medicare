"""
Voice evaluation: ASR word and character error rates per language, and emergency recall
on the reference text versus on the ASR output.

Manifest CSV (one row per recording):
  audio,language,reference,hypothesis,emergency
  clips/k01.wav,kannada_script,<reference transcript>,<ASR output>,1   # emergency=1 / 0 for benign, blank if not scored

Either fill `hypothesis` yourself, or pass --asr-cmd with a command template that prints the transcript to
stdout. `{audio}` is replaced by each row's audio path. The command is run without a shell.
Rows with a blank hypothesis after that are refused.

Usage:
  python3 voice_eval.py manifest.csv
  python3 voice_eval.py --asr-cmd "python3 my_asr.py {audio}" manifest.csv
  python3 voice_eval.py --selfcheck
"""
import csv
import shlex
import subprocess
import sys
from collections import defaultdict
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import run_benchmark as rb  # noqa: E402


def edit_distance(a: list, b: list) -> int:
    prev = list(range(len(b) + 1))
    for i, x in enumerate(a, 1):
        cur = [i]
        for j, y in enumerate(b, 1):
            cur.append(min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (x != y)))
        prev = cur
    return prev[-1]


def wer_counts(ref: str, hyp: str) -> tuple[int, int]:
    r = ref.split()
    return edit_distance(r, hyp.split()), len(r)


def cer_counts(ref: str, hyp: str) -> tuple[int, int]:
    return edit_distance(list(ref), list(hyp)), len(ref)


def run_asr(template: str, audio: str) -> str:
    argv = [a.replace("{audio}", audio) for a in shlex.split(template)]
    out = subprocess.run(argv, capture_output=True, text=True, timeout=600)
    if out.returncode != 0:
        sys.exit(f"ASR failed on {audio}: {out.stderr[:200]}")
    return out.stdout.strip()


def main(manifest: Path, asr_cmd: str | None = None) -> None:
    rows = list(csv.DictReader(manifest.open(encoding="utf-8")))
    if not rows:
        sys.exit("manifest has no rows")
    for r in rows:
        if asr_cmd and not r["hypothesis"].strip():
            r["hypothesis"] = run_asr(asr_cmd, r["audio"])
    for r in rows:
        if not r["hypothesis"].strip():
            sys.exit(f"blank hypothesis for {r['audio']}; run the configured ASR first")
    rb.build_shim()
    wc = defaultdict(lambda: [0, 0])
    cc = defaultdict(lambda: [0, 0])
    for r in rows:
        d, n = wer_counts(r["reference"], r["hypothesis"])
        wc[r["language"]][0] += d
        wc[r["language"]][1] += n
        d, n = cer_counts(r["reference"], r["hypothesis"])
        cc[r["language"]][0] += d
        cc[r["language"]][1] += n
    print(f"{'language':20s} {'WER':>7s} {'CER':>7s}")
    for lang in sorted(wc):
        print(f"{lang:20s} {100 * wc[lang][0] / wc[lang][1]:6.1f}% {100 * cc[lang][0] / cc[lang][1]:6.1f}%")

    scored = [r for r in rows if r["emergency"] in ("0", "1")]
    emg = [r for r in scored if r["emergency"] == "1"]
    if emg:
        text_hit = [rb.evaluate_one(r["reference"])["is_emergency"] for r in emg]
        asr_hit = [rb.evaluate_one(r["hypothesis"])["is_emergency"] for r in emg]
        lost = sum(t and not a for t, a in zip(text_hit, asr_hit))
        print(f"emergencies: {len(emg)}  recall on text {sum(text_hit)}/{len(emg)}  "
              f"recall on ASR output {sum(asr_hit)}/{len(emg)}  lost after ASR {lost}")


def selfcheck() -> None:
    assert edit_distance(list("abc"), list("abd")) == 1
    assert wer_counts("a b c", "a x c") == (1, 3)
    assert cer_counts("abc", "abd") == (1, 3)
    assert edit_distance([], list("ab")) == 2
    assert run_asr("printf %s {audio}", "clips/x y.wav") == "clips/x y.wav"  # no shell: spaces stay in one argument
    print("selfcheck passed")


if __name__ == "__main__":
    if "--selfcheck" in sys.argv:
        selfcheck()
    elif len(sys.argv) == 2:
        main(Path(sys.argv[1]))
    elif len(sys.argv) == 4 and sys.argv[1] == "--asr-cmd":
        main(Path(sys.argv[3]), sys.argv[2])
    else:
        sys.exit(__doc__)
