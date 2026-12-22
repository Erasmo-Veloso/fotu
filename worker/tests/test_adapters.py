import pytest

from fotu_worker.adapters import PostgresIndexStore, PostgresJobQueue, WorkerConfig
from fotu_worker.indexing import FaceIndexJob


class FakeConnection:
    def __init__(self, rows):
        self.rows = list(rows)
        self.calls = []

    def execute(self, query, values):
        self.calls.append((query, values))
        return self

    def fetchone(self):
        return self.rows.pop(0)


class FakePool:
    def __init__(self, conn):
        self.conn = conn

    def connection(self):
        class Context:
            def __enter__(self):
                return self_outer.conn

            def __exit__(self, *args):
                return False

        self_outer = self
        return Context()


def test_postgres_queue_claim_and_finish_use_fencing_contract():
    conn = FakeConnection(
        [
            ("job", "lease", "event", "asset"),
            ("job",),
            None,
        ]
    )
    queue = PostgresJobQueue(FakePool(conn), lease_seconds=45)
    assert queue.claim("face_index") == FaceIndexJob("job", "lease", "event", "asset")
    assert "FOR UPDATE SKIP LOCKED" in conn.calls[0][0]
    assert "lease_expires_at <= now()" in conn.calls[0][0]
    assert conn.calls[0][1] == ("face_index", "face_index", 45)
    assert queue.finish("job", "lease", "success")
    assert "lease_token = %s" in conn.calls[1][0]
    assert not queue.finish("job", "stale-lease", "success")


def test_postgres_finish_rejects_retry_status_for_permanent_error_before_persistence():
    conn = FakeConnection([])
    queue = PostgresJobQueue(FakePool(conn))
    with pytest.raises(ValueError, match="does not match error retryability"):
        queue.finish("job", "lease", "transient", "authorization_denied")
    assert conn.calls == []
    with pytest.raises(ValueError, match="does not match error retryability"):
        queue.finish("job", "lease", "transient", "processing_rejected")
    assert conn.calls == []


def test_worker_configuration_requires_explicit_database_and_storage(monkeypatch):
    for key in (
        "DATABASE_URL",
        "S3_ENDPOINT",
        "S3_BUCKET",
        "S3_ACCESS_KEY_ID",
        "S3_SECRET_ACCESS_KEY",
    ):
        monkeypatch.delenv(key, raising=False)
    try:
        WorkerConfig.from_env()
    except RuntimeError as error:
        assert "DATABASE_URL" in str(error)
    else:
        raise AssertionError("missing production configuration must fail closed")


def test_postgres_index_transaction_revalidates_lease_and_event_authorization():
    class Transaction:
        def __enter__(self):
            return self

        def __exit__(self, *args):
            return False

    class ContractConnection(FakeConnection):
        def transaction(self):
            return Transaction()

    conn = ContractConnection(
        [
            ("event", "asset"),
            (True, True, "notice-v1", "timestamp", "organizer"),
            (0,),
        ]
    )
    store = PostgresIndexStore(FakePool(conn), object(), "bucket")
    with store.transaction("job", "lease") as transaction:
        transaction.replace_embeddings("event", "asset", "provider", "version", "{}", [(0, (0.1,))])
        transaction.replace_memberships("event", "asset", ())
    assert "lease_expires_at > now() FOR UPDATE" in conn.calls[0][0]
    assert "FOR SHARE" in conn.calls[1][0]
    assert "DELETE FROM face_embeddings" in conn.calls[2][0]
    assert "ANY(%s::uuid[])" in conn.calls[4][0]


def test_postgres_index_transaction_rejects_revoked_event_before_writes():
    class Transaction:
        def __enter__(self):
            return self

        def __exit__(self, *args):
            return False

    class ContractConnection(FakeConnection):
        def transaction(self):
            return Transaction()

    conn = ContractConnection([("event", "asset"), (True, False, None, None, None)])
    store = PostgresIndexStore(FakePool(conn), object(), "bucket")
    try:
        with store.transaction("job", "lease"):
            raise AssertionError("revocation must reject the transaction")
    except Exception as error:
        from fotu_worker.indexing import PermanentIndexError

        assert isinstance(error, PermanentIndexError)
    else:
        raise AssertionError("expected revoked authorization rejection")
    assert len(conn.calls) == 2
