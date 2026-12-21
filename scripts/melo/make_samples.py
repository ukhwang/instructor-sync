"""MeloTTS(MIT) 한국어 샘플 3문장을 만든다. 들어 보기용이며 앱에는 아직 쓰지 않는다."""
from pathlib import Path

from melo.api import TTS

OUT = Path("samples/melo")
OUT.mkdir(parents=True, exist_ok=True)

SAMPLES = [
    ("1-count-hana", "하나"),
    ("2-rest-30", "휴식 30초입니다"),
    ("3-next-deadbug", "다음은 데드버그입니다"),
]

model = TTS(language="KR", device="cpu")
speaker = model.hps.data.spk2id["KR"]
for name, text in SAMPLES:
    model.tts_to_file(text, speaker, str(OUT / f"{name}.wav"), speed=1.0)
    print("made", name, text)
