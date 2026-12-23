"""Synthesizes many texts with one loaded Piper voice (npm run audio).

Usage: python piper_batch.py VOICE.onnx  < jobs.jsonl
Each input line: {"text": "...", "wav": "/path/out.wav", "steady": true, "slower": 1.2}
"steady" takes the randomness out of the voice: the same text always gives the same file, and
words are easier to recognise (measured with a speech recogniser).
Each output line: {"phonemes": "..."} (Piper's own espeak-ng phonemes, for the review page).
Needs piper-tts 1.9.0 (module piper_tts).
"""

import json
import sys
import wave

from piper_tts import PiperVoice
from piper_tts.config import SynthesisConfig


def config(job: dict) -> SynthesisConfig:
    if job["steady"]:
        return SynthesisConfig(noise_scale=0.0, noise_w_scale=0.0, length_scale=job["slower"])
    return SynthesisConfig(length_scale=job["slower"])


def main() -> None:
    voice = PiperVoice.load(sys.argv[1])
    for line in sys.stdin:
        if not line.strip():
            continue
        job = json.loads(line)
        with wave.open(job["wav"], "wb") as wav_file:
            voice.synthesize_wav(job["text"], wav_file, syn_config=config(job))
        phonemes = " ".join("".join(sentence) for sentence in voice.phonemize(job["text"]))
        print(json.dumps({"phonemes": phonemes}, ensure_ascii=False), flush=True)


if __name__ == "__main__":
    main()
