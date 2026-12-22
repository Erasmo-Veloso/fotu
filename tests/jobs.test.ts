import { readFile } from "node:fs/promises";
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { createJobHandlers, type JobProgress, type JobStore } from "../lib/jobs/handlers";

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
});
