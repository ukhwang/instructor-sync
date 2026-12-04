#!/usr/bin/env python3
"""고정 코치 멘트 WAV 를 미리 만든다.

카카오톡 인앱 브라우저에서 speechSynthesis 가 무음이 되는 문제를 피하려고,
정해진 문장은 미리 녹음해 public/audio/cues/*.wav 로 둔다.
(재생은 lib/voice-coach/cue-audio.ts 가 AudioContext 로 한다)

준비물:
  pip install edge-tts miniaudio   # 무료 Microsoft Edge TTS + MP3 디코더

실행:
  python3 scripts/generate-cue-audio.py

`lib/voice-coach/cue-audio.ts` 의 CUE_CLIPS 와 목록을 맞춰 둔다
(tests/voice-cue-audio.test.mjs 가 파일 존재를 검사한다).
"""

from __future__ import annotations

import asyncio
import tempfile
import wave
from pathlib import Path

import edge_tts
import miniaudio

VOICE = "ko-KR-SunHiNeural"
RATE = "+0%"
SAMPLE_RATE = 16000
ROOT = Path(__file__).resolve().parents[1]
OUT_DIR = ROOT / "public" / "audio" / "cues"

CLIPS: list[tuple[str, str]] = [
    ("prepare-right", "반대쪽 오른쪽 준비하세요"),
    ("rest-10", "휴식 10초입니다"),
    ("rest-15", "휴식 15초입니다"),
    ("rest-20", "휴식 20초입니다"),
    ("rest-25", "휴식 25초입니다"),
    ("rest-30", "휴식 30초입니다"),
    ("rest-40", "휴식 40초입니다"),
    ("rest-45", "휴식 45초입니다"),
    ("rest-60", "휴식 60초입니다"),
    ("rest-90", "휴식 90초입니다"),
    ("countdown-3", "3"),
    ("countdown-2", "2"),
    ("countdown-1", "1"),
    ("cue-posture", "자세 유지"),
    ("cue-breath", "천천히 호흡"),
]


async def synth(text: str, mp3_path: Path) -> None:
    communicate = edge_tts.Communicate(text, VOICE, rate=RATE)
    await communicate.save(str(mp3_path))


def trim_silence(samples, threshold: int = 320, pad_ms: int = 30):
    """앞뒤 무음(숨 고르는 구간)을 잘라 카운트가 늦게 들리지 않게 한다."""
    pad = int(SAMPLE_RATE * pad_ms / 1000)
    start = 0
    end = len(samples)
    while start < end and abs(samples[start]) < threshold:
        start += 1
    while end > start and abs(samples[end - 1]) < threshold:
        end -= 1
    return samples[max(0, start - pad) : min(len(samples), end + pad)]


def to_wav(mp3_path: Path, wav_path: Path) -> None:
    decoded = miniaudio.decode_file(
        str(mp3_path),
        output_format=miniaudio.SampleFormat.SIGNED16,
        nchannels=1,
        sample_rate=SAMPLE_RATE,
    )
    samples = trim_silence(decoded.samples)
    with wave.open(str(wav_path), "wb") as wav:
        wav.setnchannels(1)
        wav.setsampwidth(2)
        wav.setframerate(SAMPLE_RATE)
        wav.writeframes(samples.tobytes())


async def main() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory() as tmp:
        tmp_dir = Path(tmp)
        for key, text in CLIPS:
            mp3_path = tmp_dir / f"{key}.mp3"
            wav_path = OUT_DIR / f"{key}.wav"
            await synth(text, mp3_path)
            to_wav(mp3_path, wav_path)
            print(f"{key}.wav  {wav_path.stat().st_size:>6} bytes  \"{text}\"")


if __name__ == "__main__":
    asyncio.run(main())
