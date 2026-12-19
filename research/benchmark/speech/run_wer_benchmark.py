#!/usr/bin/env python3
"""
MediCare Speech Benchmark — WER/CER measurement harness.

Usage:
    python run_wer_benchmark.py --model whisper-medium --lang kn
    python run_wer_benchmark.py --model all --lang all --dataset kathbath

Requirements:
    pip install jiwer openai-whisper datasets tqdm

"""
import argparse
import json
import time
from pathlib import Path
from typing import NamedTuple

try:
    import jiwer
except ImportError:
    raise SystemExit("Install jiwer: pip install jiwer")


# ---------------------------------------------------------------------------
# Data structures
# ---------------------------------------------------------------------------

class ASRResult(NamedTuple):
    model: str
    language: str
    dataset: str
    wer: float
    cer: float
    rtf: float          # real-time factor (< 1.0 = faster than real-time)
    medical_term_acc: float  # fraction of medical terms correctly transcribed
    n_utterances: int


# ---------------------------------------------------------------------------
# Minimal WER/CER helpers (wraps jiwer)
# ---------------------------------------------------------------------------

def compute_wer(reference: str, hypothesis: str) -> float:
    return jiwer.wer(reference, hypothesis)


def compute_cer(reference: str, hypothesis: str) -> float:
    return jiwer.cer(reference, hypothesis)


def medical_term_accuracy(hypotheses: list[str], term_list_path: Path) -> float:
    """
    Fraction of medical terms (from term_list_path) that appear verbatim
    in at least one hypothesis string. This is a coarse proxy — a proper
    evaluation would align terms to specific utterances.
    """
    if not term_list_path.exists():
        return float("nan")
    terms = [
        line.split("(")[0].strip().lower()
        for line in term_list_path.read_text(encoding="utf-8").splitlines()
        if line.strip() and not line.startswith("#")
    ]
    combined = " ".join(h.lower() for h in hypotheses)
    hits = sum(1 for t in terms if t in combined)
    return hits / len(terms) if terms else float("nan")


# ---------------------------------------------------------------------------
# Transcription stub — replace with actual model calls
# ---------------------------------------------------------------------------

def transcribe_whisper(audio_path: Path, model_size: str, language: str) -> tuple[str, float]:
    """
    Returns (transcript, rtf).
    Stub — replace with real whisper.transcribe() call.
    """
    raise NotImplementedError(
        f"Wire up whisper model '{model_size}' here. "
        "Example:\n"
        "  import whisper\n"
        "  model = whisper.load_model(model_size)\n"
        "  result = model.transcribe(str(audio_path), language=language)\n"
        "  return result['text'], rtf"
    )


def transcribe_indicconformer(audio_path: Path, language: str) -> tuple[str, float]:
    """
    Returns (transcript, rtf).
    Stub — replace with IndicConformer inference call.
    See: https://github.com/AI4Bharat/IndicConformer
    """
    raise NotImplementedError("Wire up IndicConformer here.")


TRANSCRIBERS = {
    "whisper-small":    lambda p, l: transcribe_whisper(p, "small",    l),
    "whisper-medium":   lambda p, l: transcribe_whisper(p, "medium",   l),
    "whisper-large-v3": lambda p, l: transcribe_whisper(p, "large-v3", l),
    "indicconformer":   lambda p, l: transcribe_indicconformer(p, l),
}


# ---------------------------------------------------------------------------
# Benchmark runner
# ---------------------------------------------------------------------------

def run_benchmark(
    model_name: str,
    language: str,
    pairs: list[tuple[Path, str]],  # list of (audio_path, reference_text)
    term_list_path: Path,
) -> ASRResult:
    """
    pairs: list of (audio_file, ground_truth_text)
    """
    transcriber = TRANSCRIBERS[model_name]
    references, hypotheses, rtfs = [], [], []

    for audio_path, reference in pairs:
        t0 = time.perf_counter()
        hypothesis, rtf = transcriber(audio_path, language)
        elapsed = time.perf_counter() - t0
        references.append(reference)
        hypotheses.append(hypothesis)
        rtfs.append(rtf if rtf > 0 else elapsed)

    all_ref = " ".join(references)
    all_hyp = " ".join(hypotheses)

    return ASRResult(
        model=model_name,
        language=language,
        dataset="internal",
        wer=compute_wer(all_ref, all_hyp),
        cer=compute_cer(all_ref, all_hyp),
        rtf=sum(rtfs) / len(rtfs),
        medical_term_acc=medical_term_accuracy(hypotheses, term_list_path),
        n_utterances=len(pairs),
    )


# ---------------------------------------------------------------------------
# CLI
# ---------------------------------------------------------------------------

def main():
    parser = argparse.ArgumentParser(description="MediCare ASR benchmark")
    parser.add_argument("--model", default="whisper-medium",
                        choices=list(TRANSCRIBERS) + ["all"])
    parser.add_argument("--lang", default="en", choices=["en", "hi", "kn", "all"])
    parser.add_argument("--data-dir", default="data/internal",
                        help="Directory containing audio files and a manifest.jsonl")
    parser.add_argument("--output", default="results/wer_results.json")
    args = parser.parse_args()

    data_dir = Path(args.data_dir)
    manifest = data_dir / "manifest.jsonl"

    if not manifest.exists():
        print(
            f"[ERROR] Manifest not found at {manifest}\n"
            "Create a manifest.jsonl where each line is:\n"
            '  {"audio": "relative/path.wav", "text": "ground truth", "lang": "kn"}\n'
        )
        raise SystemExit(1)

    pairs_by_lang: dict[str, list[tuple[Path, str]]] = {}
    for line in manifest.read_text().splitlines():
        entry = json.loads(line)
        lang = entry["lang"]
        pairs_by_lang.setdefault(lang, []).append(
            (data_dir / entry["audio"], entry["text"])
        )

    models = list(TRANSCRIBERS) if args.model == "all" else [args.model]
    langs  = list(pairs_by_lang)  if args.lang  == "all" else [args.lang]

    here = Path(__file__).parent
    term_files = {
        "en": here / "medical_terms_en.txt",
        "hi": here / "medical_terms_hi.txt",
        "kn": here / "medical_terms_kn.txt",
    }

    results = []
    for model in models:
        for lang in langs:
            pairs = pairs_by_lang.get(lang, [])
            if not pairs:
                print(f"[SKIP] No data for lang={lang}")
                continue
            print(f"[RUN] model={model}  lang={lang}  n={len(pairs)}")
            try:
                r = run_benchmark(model, lang, pairs, term_files.get(lang, Path("none")))
                results.append(r._asdict())
                print(f"      WER={r.wer:.3f}  CER={r.cer:.3f}  RTF={r.rtf:.3f}  "
                      f"MedTermAcc={r.medical_term_acc:.2%}")
            except NotImplementedError as e:
                print(f"[STUB] {e}")

    out = Path(args.output)
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(results, indent=2))
    print(f"\nResults written to {out}")


if __name__ == "__main__":
    main()
