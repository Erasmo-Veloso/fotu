from contextlib import contextmanager
from pathlib import Path
from threading import RLock, Thread

import pytest

from fotu_worker.faces import FaceEmbedding, model_fingerprint
from fotu_worker.indexing import (
    FaceIndexJob,
    PermanentIndexError,
    dispatch_one,
    index_asset,
)


class FixtureProvider:
    name = "fixture"
    model_version = "fixture-v1"
    model_metadata = '{"fixture":true}'

    def __init__(self, faces=1, failure=False):
        self.faces = faces
        self.failure = failure

    def embed(self, image):
        if self.failure:
            raise RuntimeError("inference unavailable")
        return tuple(FaceEmbedding((float(n), 0.2), n) for n in range(self.faces))


class MemoryStore:
    def __init__(self, allowed=True):
        self.allowed = allowed
        self.embeddings = {}
        self.members = set()
        self.lock = RLock()
        self.fail_once = False

    def indexing_allowed(self, event_id):
        return self.allowed and event_id == "event-a"

    def read_asset(self, event_id, asset_id):
        if event_id != "event-a":
            raise ValueError("asset outside event")
        return b"fixture-image"

    @contextmanager
    def transaction(self, job_id, lease_token):
        with self.lock:
            old_embeddings, old_members = dict(self.embeddings), set(self.members)
            try:
                if not self.allowed:
                    raise PermanentIndexError("revoked during inference")
                yield self
            except Exception:
                self.embeddings, self.members = old_embeddings, old_members
                raise

    def replace_embeddings(self, event_id, asset_id, provider, model_version, model_metadata, rows):
        key = (event_id, asset_id)
        self.embeddings.pop(key, None)
        if self.fail_once:
            self.fail_once = False
            raise RuntimeError("write interrupted")
        self.embeddings[key] = (provider, model_version, model_metadata, tuple(rows))

    def replace_memberships(self, event_id, asset_id, group_ids):
        self.members = {m for m in self.members if m[0:2] != (event_id, asset_id)}
        self.members.update((event_id, asset_id, group) for group in group_ids)


class MemoryQueue:
    def __init__(self, job):
        self.job = job
        self.outcomes = []

    def claim(self, purpose):
        assert purpose == "face_index"
        job, self.job = self.job, None
        return job

    def finish(self, job_id, lease_token, status, error=None):
        if lease_token != "lease-1":
            return False
        self.outcomes.append((job_id, status, error))
        return True


def test_consent_denied_by_default_and_indexing_allowed():
    denied = MemoryStore(allowed=False)
    with pytest.raises(PermanentIndexError):
        index_asset("event-a", "asset-1", ["g1"], FixtureProvider(), denied, "job", "lease")
    allowed = MemoryStore()
    assert (
        index_asset("event-a", "asset-1", ["g1"], FixtureProvider(), allowed, "job", "lease") == 1
    )
    assert len(allowed.embeddings) == 1


def test_reprocessing_removes_stale_faces_and_memberships():
    store = MemoryStore()
    index_asset("event-a", "asset-1", ["g1", "g2"], FixtureProvider(3), store, "job", "lease")
    index_asset("event-a", "asset-1", ["g2"], FixtureProvider(1), store, "job", "lease")
    assert len(store.embeddings[("event-a", "asset-1")][3]) == 1
    assert store.members == {("event-a", "asset-1", "g2")}


def test_missing_group_resolution_preserves_membership_when_face_count_shrinks():
    store = MemoryStore()
    index_asset("event-a", "asset-1", ["g1", "g2"], FixtureProvider(3), store, "job", "lease")
    index_asset("event-a", "asset-1", None, FixtureProvider(1), store, "job", "lease")
    assert len(store.embeddings[("event-a", "asset-1")][3]) == 1
    assert store.members == {("event-a", "asset-1", "g1"), ("event-a", "asset-1", "g2")}


def test_configured_group_resolver_is_idempotent_and_explicit_empty_clears():
    class FixtureResolver:
        def __init__(self, result):
            self.result = result

        def resolve(self, event_id, asset_id, embeddings):
            assert event_id == "event-a"
            assert asset_id == "asset-1"
            assert embeddings
            return self.result

    store = MemoryStore()
    resolver = FixtureResolver(["event-group-1"])
    for _ in range(2):
        index_asset("event-a", "asset-1", None, FixtureProvider(), store, "job", "lease", resolver)
    assert store.members == {("event-a", "asset-1", "event-group-1")}
    index_asset(
        "event-a", "asset-1", None, FixtureProvider(), store, "job", "lease", FixtureResolver([])
    )
    assert not store.members


def test_partial_replacement_rolls_back_and_retry_succeeds():
    store = MemoryStore()
    index_asset("event-a", "asset-1", ["g1"], FixtureProvider(2), store, "job", "lease")
    before = dict(store.embeddings)
    store.fail_once = True
    with pytest.raises(RuntimeError):
        index_asset("event-a", "asset-1", ["g2"], FixtureProvider(1), store, "job", "lease")
    assert store.embeddings == before
    assert store.members == {("event-a", "asset-1", "g1")}
    assert index_asset("event-a", "asset-1", ["g2"], FixtureProvider(1), store, "job", "lease") == 1
    assert store.members == {("event-a", "asset-1", "g2")}


def test_duplicate_concurrent_invocations_are_serialized_and_idempotent():
    store = MemoryStore()
    failures = []

    def run():
        try:
            index_asset(
                "event-a", "asset-1", ["g1", "g2"], FixtureProvider(), store, "job", "lease"
            )
        except Exception as exc:  # pragma: no cover - asserted empty
            failures.append(exc)

    threads = [Thread(target=run) for _ in range(8)]
    for thread in threads:
        thread.start()
    for thread in threads:
        thread.join()
    assert not failures
    assert len(store.embeddings) == 1
    assert len(store.members) == 2


def test_job_dispatch_classifies_consent_and_transient_failures():
    job = FaceIndexJob("job-1", "lease-1", "event-a", "asset-1", ("g1",))
    queue = MemoryQueue(job)
    assert dispatch_one(queue, MemoryStore(), FixtureProvider())
    assert queue.outcomes == [("job-1", "success", None)]

    queue = MemoryQueue(job)
    assert dispatch_one(queue, MemoryStore(allowed=False), FixtureProvider())
    assert queue.outcomes[0][1] == "permanent"

    queue = MemoryQueue(job)
    assert dispatch_one(queue, MemoryStore(), FixtureProvider(failure=True))
    assert queue.outcomes[0][1] == "transient"


def test_revocation_after_inference_discards_embeddings():
    store = MemoryStore()

    class RevokingProvider(FixtureProvider):
        def embed(self, image):
            result = super().embed(image)
            store.allowed = False
            return result

    with pytest.raises(PermanentIndexError):
        index_asset("event-a", "asset-1", ["g1"], RevokingProvider(), store, "job", "lease")
    assert not store.embeddings


def test_model_version_changes_with_artifact_bytes(tmp_path: Path):
    detector, recognizer = tmp_path / "detector.onnx", tmp_path / "recognizer.onnx"
    detector.write_bytes(b"detector-v1")
    recognizer.write_bytes(b"recognizer-v1")
    first, first_metadata = model_fingerprint(detector, recognizer)
    detector.write_bytes(b"detector-v2")
    second, second_metadata = model_fingerprint(detector, recognizer)
    assert first != second
    assert first_metadata != second_metadata
