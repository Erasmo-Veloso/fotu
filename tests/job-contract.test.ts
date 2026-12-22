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
  assert.equal(isJobErrorV1({ class: "transient", code: "storage_unavailable", message: "Retry later" }), true);
  assert.equal(isJobErrorV1({ class: "unknown", code: "oops", message: "failure" }), false);
});
