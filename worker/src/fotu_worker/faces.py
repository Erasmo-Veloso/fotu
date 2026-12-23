"""Worker-only face provider contract and safe production provider setup."""

from __future__ import annotations

import hashlib
import json
import os
from collections.abc import Sequence
from dataclasses import dataclass
from pathlib import Path
from typing import Protocol


@dataclass(frozen=True)
class FaceEmbedding:
    values: tuple[float, ...]
    face_index: int


class FaceProvider(Protocol):
    name: str
    model_version: str
    model_metadata: str

    def embed(self, image: bytes) -> Sequence[FaceEmbedding]: ...


def model_fingerprint(detector_path: Path, recognizer_path: Path) -> tuple[str, str]:
    detector_hash = hashlib.sha256(detector_path.read_bytes()).hexdigest()
    recognizer_hash = hashlib.sha256(recognizer_path.read_bytes()).hexdigest()
    metadata = json.dumps(
        {
            "detector": {"name": detector_path.name, "sha256": detector_hash},
            "recognizer": {"name": recognizer_path.name, "sha256": recognizer_hash},
        },
        sort_keys=True,
        separators=(",", ":"),
    )
    return f"yunet:{detector_hash};sface:{recognizer_hash}", metadata


class OpenCvSFaceProvider:
    """Provisional YuNet/SFace provider. Model files must be supplied by deployment."""

    name = "opencv-sface-yunet"

    def __init__(
        self,
        detector_model: str | None = None,
        recognizer_model: str | None = None,
        detection_threshold: float = 0.9,
    ):
        if not 0 < detection_threshold <= 1:
            raise ValueError("Detection threshold must be greater than 0 and at most 1")
        self.detector_path = Path(detector_model or os.getenv("FOTU_YUNET_MODEL", ""))
        self.recognizer_path = Path(recognizer_model or os.getenv("FOTU_SFACE_MODEL", ""))
        missing = [
            str(p)
            for p in (self.detector_path, self.recognizer_path)
            if not str(p) or not p.is_file()
        ]
        if missing:
            raise RuntimeError(
                "Face indexing unavailable: provide YuNet and SFace model artifacts via "
                "FOTU_YUNET_MODEL and FOTU_SFACE_MODEL (missing: " + ", ".join(missing) + ")"
            )
        try:
            import cv2
        except ImportError as exc:
            raise RuntimeError(
                "Face indexing unavailable: install the optional OpenCV worker dependency"
            ) from exc
        self._cv2 = cv2
        self.model_version, self.model_metadata = model_fingerprint(
            self.detector_path, self.recognizer_path
        )
        self._detector = cv2.FaceDetectorYN.create(
            str(self.detector_path), "", (320, 320), detection_threshold, 0.3, 5000
        )
        self._recognizer = cv2.FaceRecognizerSF.create(str(self.recognizer_path), "")

    def embed(self, image: bytes) -> Sequence[FaceEmbedding]:
        import numpy as np

        frame = self._cv2.imdecode(np.frombuffer(image, dtype=np.uint8), self._cv2.IMREAD_COLOR)
        if frame is None:
            raise ValueError("Invalid image bytes")
        self._detector.setInputSize((frame.shape[1], frame.shape[0]))
        _, faces = self._detector.detect(frame)
        if faces is None:
            return ()
        output = []
        for index, face in enumerate(faces):
            aligned = self._recognizer.alignCrop(frame, face)
            vector = self._recognizer.feature(aligned).reshape(-1)
            output.append(FaceEmbedding(tuple(float(v) for v in vector), index))
        return output


def configured_provider() -> FaceProvider:
    threshold = (
        float(os.getenv("FOTU_SEARCH_DETECTION_THRESHOLD", "0.7"))
        if os.getenv("FOTU_WORKER_MODE") == "face-search"
        else 0.9
    )
    return OpenCvSFaceProvider(detection_threshold=threshold)
