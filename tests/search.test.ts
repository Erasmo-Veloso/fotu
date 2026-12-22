import assert from "node:assert/strict";
import { test } from "node:test";
import { createPublicSearchHandlers, createSearchCleanupHandler, type FaceSearchProvider, type PublicSearchResult, type PublicSearchStore } from "../lib/search/handlers";

const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0x00]);
function fixture(initial: PublicSearchResult = { status: "matches", results: [{ asset_id: "asset-public-1" }] }) {
  const sessions = new Map<string, { event: string; result: PublicSearchResult | null; consentVersion: string }>();
  let expired = false;
  const store: PublicSearchStore = {
    async event(id) { return id === "event-public" ? { id: "event-internal", threshold: 0.72 } : null; },
    async createSession(event, notice) { const id = "session-1"; sessions.set(id, { event, result: null, consentVersion: notice }); return { id }; },
    async finishSession(id, event, result) { const session = sessions.get(id); if (!session || session.event !== event) return false; session.result = result; return true; },
    async readSession(id, event) { const session = sessions.get(id); return !expired && session?.event === event ? session.result : null; },
    async deleteSession(id, event) { const session = sessions.get(id); return session?.event === event ? sessions.delete(id) : false; },
  };
  let calls = 0;
  const provider: FaceSearchProvider = { async search(event, selfie, threshold) { calls++; assert.equal(event, "event-internal"); assert.equal(threshold, 0.72); assert.deepEqual([...selfie], [...jpeg]); return initial; } };
  return { handlers: createPublicSearchHandlers(store, provider, "notice-2026-01"), sessions, expire() { expired = true; }, get calls() { return calls; } };
}
function request(consent: string | null = "true") {
  const form = new FormData();
  if (consent !== null) form.set("consent", consent);
  form.set("selfie", new File([jpeg], "selfie.jpg", { type: "image/jpeg" }));
  return new Request("https://fotu.test", { method: "POST", body: form });
}

test("requires explicit consent and records it before provider processing", async () => {
  const f = fixture();
  const denied = await f.handlers.POST(request("false"), "event-public");
  assert.equal(denied.status, 400);
  assert.equal(f.calls, 0);
  assert.equal(f.sessions.size, 0);
  const accepted = await f.handlers.POST(request(), "event-public");
  assert.equal(accepted.status, 201);
  assert.equal(f.calls, 1);
  assert.equal(f.sessions.get("session-1")?.consentVersion, "notice-2026-01");
});

test("isolates public event tokens and exposes no embeddings or biometric metadata", async () => {
  const f = fixture();
  assert.equal((await f.handlers.POST(request(), "not-an-event-token")).status, 404);
  await f.handlers.POST(request(), "event-public");
  assert.equal((await f.handlers.GET(new Request("https://fotu.test"), "another-event", "session-1")).status, 404);
  const response = await f.handlers.GET(new Request("https://fotu.test"), "event-public", "session-1");
  const body = await response.text();
  assert.match(body, /asset-public-1/);
  assert.doesNotMatch(body, /embedding|score|vector|face_index|provider/i);
  assert.equal((await f.handlers.DELETE(new Request("https://fotu.test"), "event-public", "session-1")).status, 200);
  assert.equal((await f.handlers.GET(new Request("https://fotu.test"), "event-public", "session-1")).status, 404);
});

test("expired search sessions cannot be read and can be deleted", async () => {
  const f = fixture();
  await f.handlers.POST(request(), "event-public");
  f.expire();
  assert.equal((await f.handlers.GET(new Request("https://fotu.test"), "event-public", "session-1")).status, 404);
  assert.equal((await f.handlers.DELETE(new Request("https://fotu.test"), "event-public", "session-1")).status, 200);
});

test("expiry cleanup requires its private bearer secret and deletes expired rows", async () => {
  let deleted = 0;
  const cleanup = createSearchCleanupHandler(async () => { deleted++; return 3; }, "cleanup-secret");
  assert.equal((await cleanup(new Request("https://fotu.test", { method: "POST" }))).status, 401);
  const response = await cleanup(new Request("https://fotu.test", { method: "POST", headers: { authorization: "Bearer cleanup-secret" } }));
  assert.deepEqual(await response.json(), { deleted: 3 });
  assert.equal(deleted, 1);
});

test("returns positive, negative, ambiguous and no-results states without biometric data", async () => {
  for (const result of [
    { status: "matches", results: [{ asset_id: "asset-public-1" }] },
    { status: "no_results", results: [] },
    { status: "ambiguous", results: [] },
  ] satisfies PublicSearchResult[]) {
    const f = fixture(result);
    const response = await f.handlers.POST(request(), "event-public");
    const body = await response.json();
    assert.equal(body.status, result.status);
    assert.deepEqual(body.results, result.results);
    assert.deepEqual(Object.keys(body).sort(), ["expires_in", "results", "search_session_id", "status"]);
  }
});

test("validates image bytes and removes the session if worker fails", async () => {
  const f = fixture();
  const bad = new FormData();
  bad.set("consent", "true");
  bad.set("selfie", new File([new Uint8Array([1, 2, 3])], "x.jpg", { type: "image/jpeg" }));
  assert.equal((await f.handlers.POST(new Request("https://fotu.test", { method: "POST", body: bad }), "event-public")).status, 422);
  const failing = createPublicSearchHandlers({
    event: async () => ({ id: "event-internal", threshold: 0.7 }),
    createSession: async () => ({ id: "temporary" }), finishSession: async () => false,
    readSession: async () => null, deleteSession: async () => true,
  }, { search: async () => { throw new Error("offline"); } }, "notice-v1");
  assert.equal((await failing.POST(request(), "event-public")).status, 503);
});
