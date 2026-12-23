"""Production PostgreSQL job/index store and S3-compatible asset reader."""

from __future__ import annotations

import os
from collections.abc import Sequence
from contextlib import AbstractContextManager
from dataclasses import dataclass
from typing import Any

from .contracts import JOB_ERROR_CODES, JOB_ERROR_RETRYABLE
from .image_preview import PREVIEW_TYPES
from .indexing import FaceIndexJob, PermanentIndexError, TransientIndexError


@dataclass(frozen=True)
class WorkerConfig:
    database_url: str
    s3_endpoint: str
    s3_bucket: str
    s3_access_key_id: str
    s3_secret_access_key: str
    s3_region: str
    s3_force_path_style: bool
    lease_seconds: int = 300

    @classmethod
    def from_env(cls) -> WorkerConfig:
        required = {
            "DATABASE_URL": os.getenv("DATABASE_URL"),
            "S3_ENDPOINT": os.getenv("S3_ENDPOINT"),
            "S3_BUCKET": os.getenv("S3_BUCKET"),
            "S3_ACCESS_KEY_ID": os.getenv("S3_ACCESS_KEY_ID"),
            "S3_SECRET_ACCESS_KEY": os.getenv("S3_SECRET_ACCESS_KEY"),
        }
        missing = [key for key, value in required.items() if not value]
        if missing:
            raise RuntimeError("Missing worker configuration: " + ", ".join(missing))
        return cls(
            database_url=required["DATABASE_URL"] or "",
            s3_endpoint=required["S3_ENDPOINT"] or "",
            s3_bucket=required["S3_BUCKET"] or "",
            s3_access_key_id=required["S3_ACCESS_KEY_ID"] or "",
            s3_secret_access_key=required["S3_SECRET_ACCESS_KEY"] or "",
            s3_region=os.getenv("S3_REGION", "us-east-1"),
            s3_force_path_style=os.getenv("S3_FORCE_PATH_STYLE", "true").lower() == "true",
            lease_seconds=int(os.getenv("FOTU_JOB_LEASE_SECONDS", "300")),
        )


class PostgresJobQueue:
    def __init__(self, pool: Any, lease_seconds: int = 300):
        self.pool = pool
        self.lease_seconds = lease_seconds


    def claim(self, purpose: str) -> FaceIndexJob | None:
        with self.pool.connection() as conn:
            row = conn.execute(
                """WITH recovered AS (
                     UPDATE processing_jobs SET
                       status = CASE WHEN attempts >= max_attempts THEN 'failed' ELSE 'queued' END,
                       available_at = CASE WHEN attempts >= max_attempts THEN available_at
                         ELSE now() + (LEAST(300, 2 ^ attempts)::integer * interval '1 second') END,
                       lease_token = NULL, lease_expires_at = NULL,
                       completed_at = CASE WHEN attempts >= max_attempts THEN now() ELSE NULL END,
                       last_error = 'lease_expired', updated_at = now()
                     WHERE status = 'running' AND purpose = %s AND lease_expires_at <= now()
                     RETURNING id
                   ), candidate AS (
                     SELECT id FROM processing_jobs
                     WHERE status = 'queued' AND purpose = %s AND available_at <= now()
                       AND attempts < max_attempts
                     ORDER BY available_at, created_at FOR UPDATE SKIP LOCKED LIMIT 1
                   )
                   UPDATE processing_jobs j SET status = 'running', attempts = j.attempts + 1,
                     lease_token = gen_random_uuid(),
                     lease_expires_at = now() + (%s * interval '1 second'), updated_at = now()
                   FROM candidate c WHERE j.id = c.id
                   RETURNING j.id, j.lease_token, j.event_id, j.asset_id""",
                (purpose, purpose, self.lease_seconds),
            ).fetchone()
            if row is None:
                return None
            return FaceIndexJob(*(str(value) for value in row))

    def finish(self, job_id: str, lease_token: str, status: str, error: str | None = None) -> bool:
        if status not in {"success", "transient", "permanent"}:
            raise ValueError("unsupported job outcome")
        if status == "success" and error is not None:
            raise ValueError("success cannot include an error code")
        if status != "success" and error not in JOB_ERROR_CODES:
            raise ValueError("unsupported job error code")
        if status != "success" and (status == "transient") is not JOB_ERROR_RETRYABLE[error]:
            raise ValueError("job outcome does not match error retryability")
        with self.pool.connection() as conn:
            row = conn.execute(
                """UPDATE processing_jobs SET
                     status = CASE WHEN %s = 'success' THEN 'succeeded'
                       WHEN %s = 'permanent' OR attempts >= max_attempts THEN 'failed'
                       ELSE 'queued' END,
                     available_at = CASE WHEN %s = 'transient' AND attempts < max_attempts
                       THEN now() + (LEAST(300, 2 ^ attempts)::integer * interval '1 second')
                       ELSE available_at END,
                     lease_token = NULL, lease_expires_at = NULL,
                     last_error = CASE WHEN %s = 'success' THEN NULL ELSE %s END,
                     completed_at = CASE WHEN %s = 'success' OR %s = 'permanent'
                       OR attempts >= max_attempts THEN now() ELSE NULL END,
                     updated_at = now()
                   WHERE id = %s AND status = 'running' AND lease_token = %s
                     AND lease_expires_at > now() RETURNING id""",
                (status, status, status, status, error, status, status, job_id, lease_token),
            ).fetchone()
            return row is not None


class PostgresIndexStore:
    def __init__(self, pool: Any, s3_client: Any, bucket: str):
        self.pool = pool
        self.s3_client = s3_client
        self.bucket = bucket

    def indexing_allowed(self, event_id: str) -> bool:
        try:
            with self.pool.connection() as conn:
                row = conn.execute(
                    """SELECT face_indexing_enabled, face_biometric_processing_authorized,
                              face_biometric_notice_version, face_biometric_authorized_at,
                              face_biometric_authorized_by
                       FROM events WHERE id = %s""",
                    (event_id,),
                ).fetchone()
            return bool(row and all(row))
        except Exception as exc:
            raise TransientIndexError("Could not read event biometric authorization") from exc

    def read_asset(self, event_id: str, asset_id: str) -> bytes:
        try:
            with self.pool.connection() as conn:
                row = conn.execute(
                    "SELECT object_key, content_type FROM assets WHERE event_id = %s AND id = %s "
                    "AND status = 'uploaded'",
                    (event_id, asset_id),
                ).fetchone()
            if row is None:
                raise PermanentIndexError("Uploaded asset was not found in the claimed event")
            key = f"{row[0]}.preview.jpg" if row[1] in PREVIEW_TYPES else row[0]
            result = self.s3_client.get_object(Bucket=self.bucket, Key=key)
            return result["Body"].read()
        except PermanentIndexError:
            raise
        except Exception as exc:
            raise TransientIndexError("Could not read uploaded event asset") from exc

    def transaction(self, job_id: str, lease_token: str) -> AbstractContextManager[Any]:
        return _IndexTransactionContext(self.pool, job_id, lease_token)


class _IndexTransactionContext:
    def __init__(self, pool: Any, job_id: str, lease_token: str):
        self.pool, self.job_id, self.lease_token = pool, job_id, lease_token
        self.connection_context = None
        self.transaction_context = None
        self.conn = None

    def __enter__(self) -> _IndexTransactionContext:
        self.connection_context = self.pool.connection()
        self.conn = self.connection_context.__enter__()
        self.transaction_context = self.conn.transaction()
        self.transaction_context.__enter__()
        try:
            job = self.conn.execute(
                """SELECT event_id, asset_id FROM processing_jobs
                   WHERE id = %s AND status = 'running' AND lease_token = %s
                     AND lease_expires_at > now() FOR UPDATE""",
                (self.job_id, self.lease_token),
            ).fetchone()
            if job is None:
                raise PermanentIndexError("Face-index job lease is no longer active")
            self.event_id, self.asset_id = str(job[0]), str(job[1])
            event = self.conn.execute(
                """SELECT face_indexing_enabled, face_biometric_processing_authorized,
                          face_biometric_notice_version, face_biometric_authorized_at,
                          face_biometric_authorized_by
                   FROM events WHERE id = %s FOR SHARE""",
                (self.event_id,),
            ).fetchone()
            if not (event and all(event)):
                raise PermanentIndexError(
                    "Event biometric authorization was revoked during inference"
                )
            return self
        except Exception:
            self.transaction_context.__exit__(*__import__("sys").exc_info())
            self.connection_context.__exit__(*__import__("sys").exc_info())
            raise

    def __exit__(self, exc_type, exc, traceback):
        try:
            return self.transaction_context.__exit__(exc_type, exc, traceback)
        finally:
            self.connection_context.__exit__(exc_type, exc, traceback)

    def replace_embeddings(
        self,
        event_id: str,
        asset_id: str,
        provider: str,
        model_version: str,
        model_metadata: str,
        embeddings: Sequence[tuple[int, tuple[float, ...]]],
    ) -> None:
        if (event_id, asset_id) != (self.event_id, self.asset_id):
            raise PermanentIndexError("Embedding write is outside the claimed event asset")
        self.conn.execute(
            "DELETE FROM face_embeddings WHERE event_id = %s AND asset_id = %s",
            (event_id, asset_id),
        )
        for face_index, values in embeddings:
            self.conn.execute(
                """INSERT INTO face_embeddings
                   (event_id, asset_id, face_index, provider, model_version,
                    model_metadata, embedding)
                   VALUES (%s, %s, %s, %s, %s, %s::jsonb, %s)""",
                (
                    event_id,
                    asset_id,
                    face_index,
                    provider,
                    model_version,
                    model_metadata,
                    list(values),
                ),
            )

    def replace_memberships(self, event_id: str, asset_id: str, group_ids: Sequence[str]) -> None:
        if (event_id, asset_id) != (self.event_id, self.asset_id):
            raise PermanentIndexError("Membership write is outside the claimed event asset")
        valid = self.conn.execute(
            "SELECT count(*) FROM face_groups WHERE event_id = %s AND id = ANY(%s::uuid[])",
            (event_id, list(group_ids)),
        ).fetchone()
        if valid is None or valid[0] != len(set(group_ids)):
            raise PermanentIndexError("Group resolver returned a group outside the event")
        self.conn.execute(
            "DELETE FROM face_group_memberships WHERE event_id = %s AND asset_id = %s",
            (event_id, asset_id),
        )
        for group_id in group_ids:
            self.conn.execute(
                """INSERT INTO face_group_memberships(event_id, group_id, asset_id)
                   SELECT %s, id, %s FROM face_groups WHERE event_id = %s AND id = %s
                   ON CONFLICT (group_id, asset_id) DO NOTHING""",
                (event_id, asset_id, event_id, group_id),
            )


class PostgresSearchStore:
    """Reads only embeddings belonging to the requested enabled event."""

    def __init__(self, pool: Any):
        self.pool = pool

    def event_embeddings(self, event_id: str) -> Sequence[tuple[str, tuple[float, ...]]]:
        with self.pool.connection() as conn:
            rows = conn.execute(
                """SELECT a.public_id, f.embedding
                   FROM events e
                   JOIN face_embeddings f ON f.event_id = e.id
                   JOIN assets a ON a.event_id = e.id AND a.id = f.asset_id
                   WHERE e.id = %s AND e.status = 'published'
                     AND e.face_indexing_enabled = true
                     AND e.face_biometric_processing_authorized = true
                     AND a.status = 'uploaded'""",
                (event_id,),
            ).fetchall()
        return tuple((str(row[0]), tuple(float(v) for v in row[1])) for row in rows)


def configured_adapters(config: WorkerConfig) -> tuple[PostgresJobQueue, PostgresIndexStore, Any]:
    try:
        import boto3
        from botocore.config import Config
        from psycopg_pool import ConnectionPool
    except ImportError as exc:
        raise RuntimeError(
            "Install worker production extras: pip install 'fotu-worker[production]'"
        ) from exc
    pool = ConnectionPool(config.database_url, min_size=1, max_size=5, open=True)
    s3 = boto3.client(
        "s3",
        endpoint_url=config.s3_endpoint,
        aws_access_key_id=config.s3_access_key_id,
        aws_secret_access_key=config.s3_secret_access_key,
        region_name=config.s3_region,
        config=Config(s3={"addressing_style": "path" if config.s3_force_path_style else "virtual"}),
    )
    return (
        PostgresJobQueue(pool, config.lease_seconds),
        PostgresIndexStore(pool, s3, config.s3_bucket),
        pool,
    )
