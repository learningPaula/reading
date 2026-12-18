"""Synthesizes many texts with one loaded Piper voice (npm run audio).

Usage: python piper_batch.py VOICE.onnx  < jobs.jsonl
Each input line: {"text": "...", "wav": "/path/out.wav"}
Each output line: {"phonemes": "..."} (Piper's own espeak-ng phonemes, for the review page).
Needs piper-tts 1.9.0 (module piper_tts).
"""

import json
import sys
import wave

from piper_tts import PiperVoice


def main() -> None:
    voice = PiperVoice.load(sys.argv[1])
    for line in sys.stdin:
        if not line.strip():
            continue
        job = json.loads(line)
        with wave.open(job["wav"], "wb") as wav_file:
            voice.synthesize_wav(job["text"], wav_file)
        phonemes = " ".join("".join(sentence) for sentence in voice.phonemize(job["text"]))
        print(json.dumps({"phonemes": phonemes}, ensure_ascii=False), flush=True)


if __name__ == "__main__":
    main()
