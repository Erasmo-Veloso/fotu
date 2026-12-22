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
    def indexing_allowed(self, event_id: str) -> bool: ...
    def read_asset(self, event_id: str, asset_id: str) -> bytes: ...
    def transaction(
        self, job_id: str, lease_token: str
    ) -> AbstractContextManager[IndexTransaction]: ...


class GroupMembershipResolver(Protocol):
    """Resolve an asset's event groups from current embeddings.

    Return None when unavailable or below its configured confidence threshold to
    preserve current memberships. Return an explicit sequence (possibly empty)
    only when the resolver has a valid result. This contract does not identify a
    person and must not be used without a configured resolver and threshold.
    """

    def resolve(
        self,
        event_id: str,
        asset_id: str,
        embeddings: Sequence[tuple[int, tuple[float, ...]]],
    ) -> Sequence[str] | None: ...


@dataclass(frozen=True)
class FaceIndexJob:
    id: str
    lease_token: str
    event_id: str
    asset_id: str
    group_ids: tuple[str, ...] | None = None


class JobQueue(Protocol):
    def claim(self, purpose: str) -> FaceIndexJob | None: ...
    def finish(
        self, job_id: str, lease_token: str, status: str, error: str | None = None
    ) -> bool: ...


def index_asset(
    event_id: str,
    asset_id: str,
    group_ids: Sequence[str] | None,
    provider: FaceProvider,
    store: IndexStore,
    job_id: str,
    lease_token: str,
    group_resolver: GroupMembershipResolver | None = None,
) -> int:
    if not event_id or not asset_id:
        raise PermanentIndexError("event_id and asset_id are required")
    if not store.indexing_allowed(event_id):
        raise PermanentIndexError(
            "Face indexing is disabled or event biometric authorization is absent"
        )
    image = store.read_asset(event_id, asset_id)
    faces = provider.embed(image)
    rows = [(face.face_index, face.values) for face in faces]
    if group_ids is None and group_resolver is not None:
        group_ids = group_resolver.resolve(event_id, asset_id, rows)
    # Embeddings are replaced atomically. Memberships change only for an explicit
    # resolver result; absent/uncertain resolution preserves the existing set.
    with store.transaction(job_id, lease_token) as transaction:
        transaction.replace_embeddings(
            event_id,
            asset_id,
            provider.name,
            provider.model_version,
            provider.model_metadata,
            rows,
        )
        if group_ids is not None:
            transaction.replace_memberships(event_id, asset_id, tuple(dict.fromkeys(group_ids)))
    return len(rows)


def dispatch_one(
    queue: JobQueue,
    store: IndexStore,
    provider: FaceProvider,
    group_resolver: GroupMembershipResolver | None = None,
) -> bool:
    """Claim and process one face-index job; lease token fences completion."""
    job = queue.claim("face_index")
    if job is None:
        return False
    try:
        index_asset(
            job.event_id,
            job.asset_id,
            job.group_ids,
            provider,
            store,
            job.id,
            job.lease_token,
            group_resolver,
        )
    except PermanentIndexError:
        queue.finish(job.id, job.lease_token, "permanent", "processing_rejected")
    except Exception:
        queue.finish(job.id, job.lease_token, "transient", "processing_failed")
    else:
        queue.finish(job.id, job.lease_token, "success")
    return True
