"""Loads Indic Parler-TTS once and synthesises speech. Imported lazily so tests run without torch."""
import io
import threading

_lock = threading.Lock()
_state: dict = {}


def load(model_id: str = "ai4bharat/indic-parler-tts") -> None:
    import torch
    from parler_tts import ParlerTTSForConditionalGeneration
    from transformers import AutoTokenizer

    device = "cuda:0" if torch.cuda.is_available() else "cpu"
    model = ParlerTTSForConditionalGeneration.from_pretrained(model_id).to(device)
    tokenizer = AutoTokenizer.from_pretrained(model_id)
    desc_tokenizer = AutoTokenizer.from_pretrained(model.config.text_encoder._name_or_path)
    _state.update(model=model, tokenizer=tokenizer, desc=desc_tokenizer, device=device, torch=torch)


def is_loaded() -> bool:
    return "model" in _state


def device() -> str:
    return _state.get("device", "none")


def synthesize(text: str, description: str) -> bytes:
    """Returns a 16-bit mono WAV. One generation at a time (the model is not thread-safe)."""
    import numpy as np
    import soundfile as sf

    s = _state
    d = s["desc"](description, return_tensors="pt").to(s["device"])
    p = s["tokenizer"](text, return_tensors="pt").to(s["device"])
    with _lock, s["torch"].inference_mode():
        out = s["model"].generate(
            input_ids=d.input_ids, attention_mask=d.attention_mask,
            prompt_input_ids=p.input_ids, prompt_attention_mask=p.attention_mask,
        )
    audio = out.cpu().numpy().squeeze().astype(np.float32)
    buf = io.BytesIO()
    sf.write(buf, audio, s["model"].config.sampling_rate, format="WAV", subtype="PCM_16")
    return buf.getvalue()
