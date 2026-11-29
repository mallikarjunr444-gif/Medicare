# Voice and vision flow

## Voice
Speech in: browser recognition (en/hi/kn) or server STT. Speech out: Gemini TTS, keyless Google TTS, MeloTTS (English), then the device voice. Each stage fails over to the next. The patient can interrupt (barge-in) at any time and can pause or stop.

## Vision (on-device, optional signal only)
- The camera runs on the patient's device. MediaPipe checks only whether a face is visible.
- Dr. Ananya's frames are **not sent to any AI model**. The old frame-description path is disabled for her.
- The client sends one word, `presence: away` or `back`, after the face has been missing for 8 seconds.
- On `away` the doctor says one gentle, localized line (en/hi/kn): you may have stepped away, take your time, we can pause or carry on. At most once per away episode and once per minute. It states no reason and makes no inference about mood.
- No emotion, depression, honesty or diagnosis is inferred from the face. This is deliberately not built.

## Languages
English, Hindi, Kannada for the greeting, every bank question, safety escalation and the presence line. Hindi and Kannada are machine drafts until reviewed by a qualified translator and psychologist.
