"""Fenced job dispatch and atomic event-scoped face indexing contracts."""
from __future__ import annotations

from collections.abc import Sequence
from contextlib import AbstractContextManager
from dataclasses import dataclass
from typing import Protocol

from .faces import FaceProvider


class PermanentIndexError(Exception):
    """The job cannot succeed without changing its input or configuration."""


class TransientIndexError(Exception):
    """A retry may succeed (for example a temporary object-store outage)."""


class IndexTransaction(Protocol):
    def replace_embeddings(
        self,
        event_id: str,
        asset_id: str,
        provider: str,
        model_version: str,
        model_metadata: str,
        embeddings: Sequence[tuple[int, tuple[float, ...]]],
    ) -> None: ...
    def replace_memberships(
        self, event_id: str, asset_id: str, group_ids: Sequence[str]
    ) -> None: ...


class IndexStore(Protocol):
    def indexing_allowed(self, event_id: str, subject_key: str) -> bool: ...
    def read_asset(self, event_id: str, asset_id: str) -> bytes: ...
    def transaction(self) -> AbstractContextManager[IndexTransaction]: ...


@dataclass(frozen=True)
class FaceIndexJob:
    id: str
    lease_token: str
    event_id: str
    asset_id: str
    subject_key: str
    group_ids: tuple[str, ...] = ()


class JobQueue(Protocol):
    def claim(self, purpose: str) -> FaceIndexJob | None: ...
    def finish(
        self, job_id: str, lease_token: str, status: str, error: str | None = None
    ) -> bool: ...


def index_asset(
    event_id: str,
    asset_id: str,
    subject_key: str,
    group_ids: Sequence[str],
    provider: FaceProvider,
    store: IndexStore,
) -> int:
    if not event_id or not asset_id or not subject_key:
        raise PermanentIndexError("event_id, asset_id and subject_key are required")
    if not store.indexing_allowed(event_id, subject_key):
        raise PermanentIndexError(
            "Face indexing is disabled or explicit indexing consent is absent"
        )
    image = store.read_asset(event_id, asset_id)
    faces = provider.embed(image)
    rows = [(face.face_index, face.values) for face in faces]
    # One transaction clears stale embeddings and memberships, then writes the
    # complete current result. An adapter must roll the entire context back on error.
    with store.transaction() as transaction:
        transaction.replace_embeddings(
            event_id,
            asset_id,
            provider.name,
            provider.model_version,
            provider.model_metadata,
            rows,
        )
        transaction.replace_memberships(event_id, asset_id, tuple(dict.fromkeys(group_ids)))
    return len(rows)


def dispatch_one(queue: JobQueue, store: IndexStore, provider: FaceProvider) -> bool:
    """Claim and process one face-index job; lease token fences completion."""
    job = queue.claim("face_index")
    if job is None:
        return False
    try:
        index_asset(
            job.event_id,
            job.asset_id,
            job.subject_key,
            job.group_ids,
            provider,
            store,
        )
    except PermanentIndexError as exc:
        queue.finish(job.id, job.lease_token, "permanent", str(exc))
    except Exception as exc:
        queue.finish(job.id, job.lease_token, "transient", str(exc))
    else:
        queue.finish(job.id, job.lease_token, "success")
    return True
