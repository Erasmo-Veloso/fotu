"""Event-scoped selfie matching. Embeddings stay inside the worker boundary."""

from __future__ import annotations

import math
from collections.abc import Sequence
from dataclasses import dataclass
from typing import Protocol

from .faces import FaceEmbedding, FaceProvider


class SearchStore(Protocol):
    def event_embeddings(self, event_id: str) -> Sequence[tuple[str, tuple[float, ...]]]: ...


@dataclass(frozen=True)
class SearchResult:
    status: str
    asset_ids: tuple[str, ...]


def cosine_similarity(left: Sequence[float], right: Sequence[float]) -> float:
    if not left or len(left) != len(right):
        return -1.0
    dot = sum(a * b for a, b in zip(left, right, strict=True))
    norms = math.sqrt(sum(a * a for a in left)) * math.sqrt(sum(b * b for b in right))
    return dot / norms if norms else -1.0


def search_event(
    event_id: str,
    selfie: bytes,
    provider: FaceProvider,
    store: SearchStore,
    threshold: float,
) -> SearchResult:
    if not event_id or not 0 <= threshold <= 1:
        raise ValueError("event and a threshold from zero to one are required")
    faces: Sequence[FaceEmbedding] = provider.embed(selfie)
    if len(faces) != 1:
        return SearchResult("ambiguous", ())
    matches: dict[str, float] = {}
    for asset_id, embedding in store.event_embeddings(event_id):
        score = cosine_similarity(faces[0].values, embedding)
        if score >= threshold:
            matches[asset_id] = max(score, matches.get(asset_id, -1.0))
    return SearchResult("matches" if matches else "no_results", tuple(matches))
