import { pool } from "@/lib/auth/store";
import { JOB_ERROR_RETRYABLE, type JobErrorCode } from "@/lib/contracts/jobs";
import type { JobProgress, JobStore } from "./handlers";

const projection = `j.public_id, a.public_id AS asset_public_id, j.purpose, j.status, j.attempts, j.max_attempts, j.available_at, j.last_error, j.created_at, j.updated_at, j.completed_at`;
export const jobStore: JobStore = {
  async create(accountId, eventPublicId, assetPublicId, purpose) {
    const result = await pool.query(`INSERT INTO processing_jobs (account_id, event_id, asset_id, purpose)
      SELECT e.account_id, e.id, a.id, $4 FROM events e JOIN assets a ON a.event_id = e.id AND a.account_id = e.account_id
      WHERE e.account_id = $1 AND e.public_id = $2 AND a.public_id = $3 AND a.status = 'uploaded'
      ON CONFLICT (event_id, asset_id, purpose) DO UPDATE SET purpose = EXCLUDED.purpose
      RETURNING public_id, purpose, status, attempts, max_attempts, available_at, last_error, created_at, updated_at, completed_at,
        (SELECT public_id FROM assets WHERE id = processing_jobs.asset_id) AS asset_public_id`, [accountId, eventPublicId, assetPublicId, purpose]);
    return (result.rows[0] as JobProgress | undefined) ?? null;
  },
  async list(accountId, eventPublicId) {
    const event = await pool.query("SELECT id FROM events WHERE account_id = $1 AND public_id = $2", [accountId, eventPublicId]);
    if (!event.rows[0]) return null;
    const result = await pool.query(`SELECT ${projection} FROM processing_jobs j JOIN assets a ON a.id = j.asset_id WHERE j.account_id = $1 AND j.event_id = $2 ORDER BY j.created_at DESC`, [accountId, event.rows[0].id]);
    return result.rows as JobProgress[];
  },
};

// Worker contract: atomically claims one due job and receives a fencing token.
// Every heartbeat/finish must match both job id and lease token.
export async function claimJob(leaseSeconds = 60) {
  const result = await pool.query(`WITH candidate AS (
      SELECT id FROM processing_jobs WHERE status = 'queued' AND available_at <= now() AND attempts < max_attempts
      ORDER BY available_at, created_at FOR UPDATE SKIP LOCKED LIMIT 1
    )
    UPDATE processing_jobs j SET status = 'running', attempts = j.attempts + 1,
      lease_token = gen_random_uuid(), lease_expires_at = now() + ($1::integer * interval '1 second'),
      updated_at = now() FROM candidate c WHERE j.id = c.id
    RETURNING j.id, j.event_id, j.asset_id, j.purpose, j.attempts, j.max_attempts, j.lease_token, j.lease_expires_at`, [leaseSeconds]);
  return result.rows[0] ?? null;
}

export async function recoverExpiredLeases() {
  await pool.query(`UPDATE processing_jobs SET status = CASE WHEN attempts >= max_attempts THEN 'failed' ELSE 'queued' END,
    available_at = CASE WHEN attempts >= max_attempts THEN available_at ELSE now() + (LEAST(300, 2 ^ attempts)::integer * interval '1 second') END,
    lease_token = NULL, lease_expires_at = NULL, completed_at = CASE WHEN attempts >= max_attempts THEN now() ELSE NULL END,
    last_error = 'lease_expired', updated_at = now() WHERE status = 'running' AND lease_expires_at <= now()`);
}

export type JobOutcome = { kind: "success" } | { kind: "failure"; code: JobErrorCode; retryable: boolean };

export function validateJobOutcome(outcome: JobOutcome): boolean {
  if (outcome.kind === "success") return false;
  if (outcome.retryable !== JOB_ERROR_RETRYABLE[outcome.code]) {
    throw new TypeError("Job retryability does not match its error code");
  }
  return outcome.retryable;
}

export async function finishJob(id: string, leaseToken: string, outcome: JobOutcome) {
  const failed = outcome.kind === "failure";
  const retryable = validateJobOutcome(outcome);
  const result = await pool.query(`UPDATE processing_jobs SET
    status = CASE WHEN NOT $3 THEN 'succeeded' WHEN NOT $4 OR attempts >= max_attempts THEN 'failed' ELSE 'queued' END,
    available_at = CASE WHEN $4 AND attempts < max_attempts THEN now() + (LEAST(300, 2 ^ attempts)::integer * interval '1 second') ELSE available_at END,
    lease_token = NULL, lease_expires_at = NULL, last_error = CASE WHEN $3 THEN $5 ELSE NULL END,
    completed_at = CASE WHEN NOT $3 OR NOT $4 OR attempts >= max_attempts THEN now() ELSE NULL END, updated_at = now()
    WHERE id = $1 AND status = 'running' AND lease_token = $2 AND lease_expires_at > now() RETURNING status`, [id, leaseToken, failed, retryable, outcome.kind === "failure" ? outcome.code : null]);
  return (result.rows[0] as { status: string } | undefined) ?? null;
}

export async function renewJobLease(id: string, leaseToken: string, leaseSeconds = 60, db: Queryable = pool) {
  const result = await db.query(`WITH active_job AS MATERIALIZED (
      SELECT id, lease_token FROM processing_jobs
      WHERE id = $1 AND status = 'running' AND lease_token = $2 AND lease_expires_at > now()
      FOR UPDATE
    ), renewed_job AS (
      UPDATE processing_jobs j SET lease_expires_at = now() + ($3::integer * interval '1 second'), updated_at = now()
      FROM active_job a WHERE j.id = a.id AND j.lease_token = a.lease_token
      RETURNING j.id, j.lease_token, j.lease_expires_at
    ), renewed_effects AS (
      UPDATE processing_job_effects e SET lease_expires_at = j.lease_expires_at
      FROM renewed_job j WHERE e.job_id = j.id AND e.status = 'pending' AND e.lease_token = j.lease_token
      RETURNING e.job_id
    )
    SELECT lease_expires_at FROM renewed_job`, [id, leaseToken, leaseSeconds]);
  return (result.rows[0] as { lease_expires_at: Date } | undefined) ?? null;
}

type Queryable = { query(sql: string, values: unknown[]): Promise<{ rows: unknown[] }> };

// For PostgreSQL effects, pass the same transaction client and apply/complete
// the effect before commit. For external effects, commit the pending claim,
// send a stable `${id}:${effectKey}` idempotency key downstream, then complete;
// release known failures, while crashes become retryable after lease expiry.
export async function claimJobEffect(id: string, leaseToken: string, effectKey: string, db: Queryable = pool) {
  const result = await db.query(`WITH active_job AS MATERIALIZED (
      SELECT id, lease_token, lease_expires_at FROM processing_jobs
      WHERE id = $1 AND status = 'running' AND lease_token = $2 AND lease_expires_at > now()
      FOR UPDATE
    )
    INSERT INTO processing_job_effects (job_id, effect_key, lease_token, lease_expires_at)
    SELECT id, $3, lease_token, lease_expires_at FROM active_job
    ON CONFLICT (job_id, effect_key) DO UPDATE SET lease_token = EXCLUDED.lease_token,
      lease_expires_at = EXCLUDED.lease_expires_at, claimed_at = now()
      WHERE processing_job_effects.status = 'pending' AND processing_job_effects.lease_expires_at <= now()
    RETURNING job_id, effect_key`, [id, leaseToken, effectKey]);
  return (result.rows[0] as { job_id: string; effect_key: string } | undefined) ?? null;
}

export async function completeJobEffect(id: string, leaseToken: string, effectKey: string, db: Queryable = pool) {
  const result = await db.query(`WITH active_job AS MATERIALIZED (
      SELECT id, lease_token FROM processing_jobs
      WHERE id = $1 AND status = 'running' AND lease_token = $2 AND lease_expires_at > now()
      FOR UPDATE
    )
    UPDATE processing_job_effects e SET status = 'completed', completed_at = now()
    FROM active_job j WHERE e.job_id = j.id AND e.effect_key = $3 AND e.status = 'pending'
      AND e.lease_token = j.lease_token AND e.lease_expires_at > now()
    RETURNING e.job_id, e.effect_key`, [id, leaseToken, effectKey]);
  return (result.rows[0] as { job_id: string; effect_key: string } | undefined) ?? null;
}

export async function releaseJobEffect(id: string, leaseToken: string, effectKey: string, db: Queryable = pool) {
  const result = await db.query(`WITH active_job AS MATERIALIZED (
      SELECT id, lease_token FROM processing_jobs
      WHERE id = $1 AND status = 'running' AND lease_token = $2 AND lease_expires_at > now()
      FOR UPDATE
    )
    UPDATE processing_job_effects e SET lease_expires_at = now()
    FROM active_job j WHERE e.job_id = j.id AND e.effect_key = $3 AND e.status = 'pending'
      AND e.lease_token = j.lease_token AND e.lease_expires_at > now()
    RETURNING e.job_id, e.effect_key`, [id, leaseToken, effectKey]);
  return (result.rows[0] as { job_id: string; effect_key: string } | undefined) ?? null;
}
