import assert from "node:assert/strict";
import { test } from "node:test";
import { createDownloadHandler } from "../lib/search/download";

const event = "event-a";
const session = "123e4567-e89b-42d3-a456-426614174000";
const asset = "123e4567-e89b-42d3-a456-426614174001";
function fixture(authorized = true) {
  const signed: Array<{ key: string; seconds: number }> = [];
  const handler = createDownloadHandler({ async findAuthorizedAsset(e, s, a) { return authorized && e === event && s === session && a === asset ? "private/events/a.jpg" : null; } }, async (key, seconds) => { signed.push({ key, seconds }); return "https://storage.test/temporary"; });
  return { handler, signed };
}
test("download endpoint rejects missing/unauthorized sessions and non-matching assets", async () => {
  const f = fixture();
  assert.equal((await f.handler(event, asset, null)).status, 401);
  assert.equal((await f.handler(event, asset, "other-session")).status, 404);
  assert.equal((await f.handler(event, "other-asset", session)).status, 404);
  assert.equal(f.signed.length, 0);
});
test("download endpoint rejects an expired session", async () => {
  const expired = createDownloadHandler({ async findAuthorizedAsset() { return null; } }, async () => "unused");
  assert.equal((await expired(event, asset, session)).status, 404);
});
test("download endpoint rejects a session from another event", async () => {
  const f = fixture();
  assert.equal((await f.handler("other-event", asset, session)).status, 404);
  assert.equal(f.signed.length, 0);
});
test("authorized download creates a temporary URL with a 60-second lifetime", async () => {
  const f = fixture();
  const response = await f.handler(event, asset, session);
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { url: "https://storage.test/temporary", expires_in: 60 });
  assert.deepEqual(f.signed, [{ key: "private/events/a.jpg", seconds: 60 }]);
});
