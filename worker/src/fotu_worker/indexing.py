"""Resumable event-scoped indexing orchestration; persistence is supplied by worker storage."""
from __future__ import annotations

from collections.abc import Sequence
from typing import Protocol

from .faces import FaceProvider


class IndexStore(Protocol):
    def read_asset(self, event_id: str, asset_id: str) -> bytes: ...
    def replace_asset_embeddings(
        self,
        event_id: str,
        asset_id: str,
        provider: str,
        model_version: str,
        embeddings: Sequence[tuple[int, tuple[float, ...]]],
    ) -> None: ...
    def add_memberships(self, event_id: str, asset_id: str, group_ids: Sequence[str]) -> None: ...


def index_asset(
    event_id: str,
    asset_id: str,
    group_ids: Sequence[str],
    provider: FaceProvider,
    store: IndexStore,
) -> int:
    """Upsert embeddings for one asset and attach it to any event groups.

    Store methods must be transactional/idempotent. A raised exception leaves the
    job retryable; membership uses conflict-ignore semantics and assets are never copied.
    """
    if not event_id or not asset_id:
        raise ValueError("event_id and asset_id are required")
    image = store.read_asset(event_id, asset_id)
    faces = provider.embed(image)
    rows = [(face.face_index, face.values) for face in faces]
    store.replace_asset_embeddings(event_id, asset_id, provider.name, provider.model_version, rows)
    if group_ids:
        store.add_memberships(event_id, asset_id, tuple(dict.fromkeys(group_ids)))
    return len(rows)
