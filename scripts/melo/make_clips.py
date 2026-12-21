"""scripts/melo/phrases.json 의 문장을 MeloTTS(MIT) 한국어 목소리로 wav 로 만든다.

출력: public/audio/<dir>/<key>.wav (22.05kHz mono 16bit, 앞뒤 무음 정리)
실행: GitHub Actions(.github/workflows/melo-samples.yml) — 모델 다운로드가 필요하다.
"""
import json
import wave
from pathlib import Path

import librosa
import numpy as np
from melo.api import TTS

ROOT = Path(__file__).resolve().parents[2]
TARGET_SR = 22050
LEAD_PAD_MS = 15
TAIL_PAD_MS = 80


def trim(y: np.ndarray, sr: int) -> np.ndarray:
    peak = float(np.max(np.abs(y))) or 1.0
    loud = np.where(np.abs(y) > peak * 0.03)[0]
    if loud.size == 0:
        return y
    start = max(0, loud[0] - int(sr * LEAD_PAD_MS / 1000))
    end = min(len(y), loud[-1] + int(sr * TAIL_PAD_MS / 1000))
    return y[start:end]


def write_wav(path: Path, y: np.ndarray, sr: int) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    peak = float(np.max(np.abs(y))) or 1.0
    pcm = np.clip(y / peak * 0.9, -1, 1)
    data = (pcm * 32767).astype("<i2").tobytes()
    with wave.open(str(path), "wb") as out:
        out.setnchannels(1)
        out.setsampwidth(2)
        out.setframerate(sr)
        out.writeframes(data)


def main() -> None:
    clips = json.loads((ROOT / "scripts/melo/phrases.json").read_text(encoding="utf-8"))
    model = TTS(language="KR", device="cpu")
    speaker = model.hps.data.spk2id["KR"]
    sr = model.hps.data.sampling_rate
    for clip in clips:
        out = ROOT / "public/audio" / clip["dir"] / f"{clip['key']}.wav"
        if out.exists():
            continue  # 이미 만든 클립은 다시 만들지 않는다(목소리가 바뀌지 않게)
        try:
            y = model.tts_to_file(clip["speak"], speaker, None, speed=clip.get("speed", 1.0), quiet=True)
        except Exception as error:  # 읽을 수 없는 기호가 있어도 나머지는 만든다
            print(f"SKIP {clip['dir']}/{clip['key']}: {clip['speak']} ({error!r})")
            continue
        y = np.asarray(y, dtype=np.float32)
        y = librosa.resample(trim(y, sr), orig_sr=sr, target_sr=TARGET_SR)
        write_wav(out, y, TARGET_SR)
        print(f"{clip['dir']}/{clip['key']}: {clip['speak']} ({len(y) / TARGET_SR:.2f}s)")


if __name__ == "__main__":
    main()
