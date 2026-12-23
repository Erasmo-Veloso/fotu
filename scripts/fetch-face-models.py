"""Download the pinned OpenCV Zoo models and verify their SHA-256 hashes."""
from hashlib import sha256
from pathlib import Path
from urllib.request import urlopen

MODELS = (
    ("face_detection_yunet", "face_detection_yunet_2023mar.onnx",
     "8f2383e4dd3cfbb4553ea8718107fc0423210dc964f9f4280604804ed2552fa4"),
    ("face_recognition_sface", "face_recognition_sface_2021dec.onnx",
     "0ba9fbfa01b5270c96627c4ef784da859931e02f04419c829e83484087c34e79"),
)
directory = Path(__file__).resolve().parents[1] / "worker" / "models"
directory.mkdir(parents=True, exist_ok=True)
for folder, filename, expected in MODELS:
    target = directory / filename
    if target.exists() and sha256(target.read_bytes()).hexdigest() == expected:
        print(filename, "OK")
        continue
    url = f"https://media.githubusercontent.com/media/opencv/opencv_zoo/main/models/{folder}/{filename}"
    with urlopen(url, timeout=120) as response:
        data = response.read()
    if sha256(data).hexdigest() != expected:
        raise RuntimeError(f"SHA-256 inválido para {filename}")
    target.write_bytes(data)
    print(filename, "OK")
