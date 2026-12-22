import assert from "node:assert/strict";
import { test } from "node:test";
import { cancelSearchRequest } from "../lib/search/cancel-request";

test("failed revocation remains retryable until the server confirms it", async () => {
  let attempts = 0;
  const requestId = "123e4567-e89b-42d3-a456-426614174099";
  const send: typeof fetch = async (_input, init) => {
    attempts += 1;
    assert.equal(init?.method, "DELETE");
    assert.deepEqual(JSON.parse(String(init?.body)), { request_id: requestId });
    return new Response(null, { status: attempts === 1 ? 503 : 202 });
  };
  await assert.rejects(cancelSearchRequest("event-public", requestId, send));
  assert.equal(attempts, 1);
  await cancelSearchRequest("event-public", requestId, send);
  assert.equal(attempts, 2);
});
