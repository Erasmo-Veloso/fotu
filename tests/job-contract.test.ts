import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { strict as assert } from "node:assert";
import { isFaceIndexJobV1, isJobErrorV1 } from "../lib/contracts/jobs";

test("API accepts the shared face-index v1 fixture", () => {
  const fixture = JSON.parse(readFileSync(join(process.cwd(), "contracts/jobs/v1/face-index.json"), "utf8"));
  assert.equal(isFaceIndexJobV1(fixture), true);
  assert.equal(isFaceIndexJobV1({ ...fixture, contract_version: "2.0.0" }), false);
  assert.equal(isFaceIndexJobV1({ ...fixture, payload: { asset_id: "private/path.jpg", group_ids: null } }), false);
  assert.equal(isFaceIndexJobV1({ ...fixture, payload: { asset_id: fixture.payload.asset_id } }), false);
  assert.equal(isFaceIndexJobV1({ ...fixture, payload: { asset_id: fixture.payload.asset_id, group_ids: [] } }), true);
  for (const created_at of ["2026-01-02", "2026-01-02T03:04:05", "2026-01-02T03:04:05+00:00", "2026-01-02T03:04:05+01:00"]) {
    assert.equal(isFaceIndexJobV1({ ...fixture, created_at }), false);
  }
  assert.equal(isFaceIndexJobV1({ ...fixture, created_at: "2026-02-30T03:04:05Z" }), false);
  assert.equal(isFaceIndexJobV1({ ...fixture, created_at: "2026-01-02T03:04:05.123Z" }), true);
  const errorFixture = JSON.parse(readFileSync(join(process.cwd(), "contracts/jobs/v1/job-error.json"), "utf8"));
  assert.equal(isJobErrorV1(errorFixture), true);
  assert.equal(isJobErrorV1({ ...errorFixture, message: "https://signed.example/private" }), false);
  assert.equal(isJobErrorV1({ code: "unknown_code", retryable: false }), false);
  assert.equal(isJobErrorV1({ code: "authorization_denied", retryable: true }), false);
  assert.equal(isJobErrorV1({ code: "processing_failed", retryable: false }), false);
  assert.equal(isJobErrorV1({ code: "authorization_denied", retryable: false }), true);
  assert.equal(isJobErrorV1({ code: "processing_failed", retryable: true }), true);
});
