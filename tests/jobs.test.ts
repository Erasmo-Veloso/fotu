import { readFile } from "node:fs/promises";
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { createJobHandlers, type JobProgress, type JobStore } from "../lib/jobs/handlers";
import { claimJobEffect, completeJobEffect, releaseJobEffect, renewJobLease, validateJobOutcome, type JobOutcome } from "../lib/jobs/store";

const job: JobProgress = { public_id: "job-1", asset_public_id: "asset-1", purpose: "index_asset", status: "queued", attempts: 0, max_attempts: 5, available_at: "2026-01-01T00:00:00Z", last_error: null, created_at: "2026-01-01T00:00:00Z", updated_at: "2026-01-01T00:00:00Z", completed_at: null };
function fixture(account: { id: string } | null = { id: "account-a" }) {
  const creates: unknown[][] = [];
  const store: JobStore = { async create(...args) { creates.push(args); return job; }, async list(id) { return id === "account-a" ? [job] : null; } };
  return { creates, handlers: createJobHandlers(async () => account, store) };
}
const req = (body: unknown) => new Request("http://localhost", { method: "POST", body: JSON.stringify(body) });

describe("processing job API", () => {
  it("requires photographer authentication for creation and progress", async () => {
    const { handlers } = fixture(null);
    assert.equal((await handlers.POST(req({ purpose: "index_asset" }), "event", "asset")).status, 401);
    assert.equal((await handlers.GET("event")).status, 401);
  });
  it("validates purpose and creates through event and asset identifiers", async () => {
    const { handlers, creates } = fixture();
    assert.equal((await handlers.POST(req({ purpose: "../private" }), "event", "asset")).status, 400);
    const response = await handlers.POST(req({ purpose: "index_asset" }), "event", "asset");
    assert.equal(response.status, 200);
    assert.deepEqual(creates, [["account-a", "event", "asset", "index_asset"]]);
  });
  it("returns event-scoped progress", async () => {
    const { handlers } = fixture();
    assert.deepEqual(await (await handlers.GET("event")).json(), { jobs: [job] });
  });
  it("defines unique idempotency, bounded attempts, leased claims and exponential retry backoff", async () => {
    const migration = await readFile(new URL("../db/migrations/004_processing_jobs.sql", import.meta.url), "utf8");
    const store = await readFile(new URL("../lib/jobs/store.ts", import.meta.url), "utf8");
    assert.match(migration, /UNIQUE \(event_id, asset_id, purpose\)/);
    assert.match(migration, /attempts BETWEEN 0 AND 5/);
    assert.match(store, /FOR UPDATE SKIP LOCKED/);
    assert.match(store, /lease_token = \$2/);
    assert.match(store, /LEAST\(300, 2 \^ attempts\)/);
  });
  it("classifies permanent failures as terminal and transient failures as retryable", async () => {
    const migration = await readFile(new URL("../db/migrations/004_processing_jobs.sql", import.meta.url), "utf8");
    const store = await readFile(new URL("../lib/jobs/store.ts", import.meta.url), "utf8");
    const permanent: JobOutcome = { kind: "failure", retryable: false, code: "processing_rejected" };
    const transient: JobOutcome = { kind: "failure", retryable: true, code: "storage_unavailable" };
    assert.equal(permanent.retryable, false);
    assert.equal(transient.retryable, true);
    assert.equal(validateJobOutcome(permanent), false);
    assert.equal(validateJobOutcome(transient), true);
    assert.throws(() => validateJobOutcome({ kind: "failure", code: "authorization_denied", retryable: true }), /does not match/);
    assert.throws(() => validateJobOutcome({ kind: "failure", code: "storage_unavailable", retryable: false }), /does not match/);
    assert.match(store, /WHEN NOT \$4 OR attempts >= max_attempts THEN 'failed'/);
    assert.match(store, /WHERE id = \$1 AND status = 'running' AND lease_token = \$2 AND lease_expires_at > now\(\)\s+FOR UPDATE/);
    assert.match(migration, /PRIMARY KEY \(job_id, effect_key\)/);
    assert.match(migration, /status text NOT NULL DEFAULT 'pending' CHECK \(status IN \('pending', 'completed'\)\)/);
  });
  it("retries a released downstream failure with the same key and rejects completed duplicates", async () => {
    const activeToken = "active-token";
    let effect: { status: "pending" | "completed"; token: string; expired: boolean } | null = null;
    const calls: Array<{ sql: string; values: unknown[] }> = [];
    const db = { async query(sql: string, values: unknown[]) {
      calls.push({ sql, values });
      const [id, token, effectKey] = values as string[];
      if (id !== "job-1" || token !== activeToken || !sql.includes("lease_expires_at > now()")) return { rows: [] };
      if (effect && effect.status === "pending" && effect.expired && sql.includes("INSERT INTO")) effect = { status: "pending", token, expired: false };
      else if (!effect && sql.includes("INSERT INTO")) effect = { status: "pending", token, expired: false };
      else if (effect?.status === "pending" && effect.token === token && sql.includes("SET status = 'completed'")) effect = { ...effect, status: "completed" };
      else if (effect?.status === "pending" && effect.token === token && sql.includes("SET lease_expires_at = now()")) effect = { ...effect, expired: true };
      else return { rows: [] };
      return { rows: [{ job_id: id, effect_key: effectKey }] };
    } };
    assert.equal(await claimJobEffect("job-1", "expired-token", "write-index", db), null);
    assert.deepEqual(await claimJobEffect("job-1", activeToken, "write-index", db), { job_id: "job-1", effect_key: "write-index" });
    assert.equal(await claimJobEffect("job-1", activeToken, "write-index", db), null);
    assert.deepEqual(await releaseJobEffect("job-1", activeToken, "write-index", db), { job_id: "job-1", effect_key: "write-index" });
    assert.deepEqual(await claimJobEffect("job-1", activeToken, "write-index", db), { job_id: "job-1", effect_key: "write-index" });
    assert.deepEqual(await completeJobEffect("job-1", activeToken, "write-index", db), { job_id: "job-1", effect_key: "write-index" });
    assert.equal(await claimJobEffect("job-1", activeToken, "write-index", db), null);
    assert.equal(calls.length, 7);
    assert.match(calls[0].sql, /ON CONFLICT \(job_id, effect_key\) DO UPDATE/);
  });
  it("serializes effect claims with recovery and rejects the old token after recovery wins", async () => {
    let lease: { status: "running" | "queued"; token: string | null } = { status: "running", token: "lease-before-recovery" };
    let observedLockedSql = false;
    const db = { async query(sql: string, values: unknown[]) {
      observedLockedSql = /FOR UPDATE/.test(sql);
      const [id, token, effectKey] = values as string[];
      if (!observedLockedSql || id !== "job-1" || lease.status !== "running" || lease.token !== token) return { rows: [] };
      return { rows: [{ job_id: id, effect_key: effectKey }] };
    } };

    // Model recovery obtaining the row lock first and replacing the lease before
    // the waiting effect claim revalidates its WHERE clause.
    lease = { status: "queued", token: null };
    const result = await claimJobEffect("job-1", "lease-before-recovery", "write-index", db);
    assert.equal(result, null);
    assert.equal(observedLockedSql, true);
  });
  it("renews pending effect claims atomically with the active job lease", async () => {
    let jobExpiry = new Date("2026-01-01T00:01:00Z");
    let effectExpiry = new Date(jobExpiry);
    let observedAtomicRenewal = false;
    const db = { async query(sql: string, values: unknown[]) {
      const [id, token] = values as string[];
      observedAtomicRenewal = /FOR UPDATE/.test(sql) && /renewed_job AS/.test(sql) && /UPDATE processing_job_effects/.test(sql);
      if (!observedAtomicRenewal || id !== "job-1" || token !== "active-token") return { rows: [] };
      jobExpiry = new Date("2026-01-01T00:05:00Z");
      effectExpiry = new Date(jobExpiry);
      return { rows: [{ lease_expires_at: jobExpiry }] };
    } };

    const renewed = await renewJobLease("job-1", "active-token", 240, db);
    assert.ok(renewed);
    assert.equal(effectExpiry.toISOString(), jobExpiry.toISOString());
    assert.ok(effectExpiry > new Date("2026-01-01T00:02:00Z"));
    assert.equal(observedAtomicRenewal, true);
  });
});
