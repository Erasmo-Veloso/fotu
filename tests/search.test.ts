import assert from "node:assert/strict";
import { test } from "node:test";
import sharp from "sharp";
import { createPublicSearchHandlers, createSearchCleanupHandler, MAX_SELFIE_BYTES, SEARCH_NOTICE, SEARCH_NOTICE_VERSION, type FaceSearchProvider, type PublicSearchResult, type PublicSearchStore } from "../lib/search/handlers";

const assetId = "123e4567-e89b-42d3-a456-426614174000";
function fixture(initial: PublicSearchResult = { status: "matches", results: [{ asset_id: assetId }] }) {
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
  const provider: FaceSearchProvider = { async search(event, selfie, threshold) { calls++; assert.equal(event, "event-internal"); assert.equal(threshold, 0.72); assert.ok(selfie.byteLength > 0); return initial; } };
  return { handlers: createPublicSearchHandlers(store, provider, SEARCH_NOTICE_VERSION, { async allow() { return true; } }), sessions, expire() { expired = true; }, get calls() { return calls; } };
}
async function request(consent: string | null = "true", version: string = SEARCH_NOTICE_VERSION) {
  const jpeg = await sharp({ create: { width: 1, height: 1, channels: 3, background: "red" } }).jpeg().toBuffer();
  const form = new FormData();
  if (consent !== null) form.set("consent", consent);
  form.set("consent_version", version);
  form.set("selfie", new File([jpeg], "selfie.jpg", { type: "image/jpeg" }));
  return new Request("https://fotu.test", { method: "POST", body: form });
}

test("requires explicit consent and records it before provider processing", async () => {
  const f = fixture();
  const denied = await f.handlers.POST(await request("false"), "event-public");
  assert.equal(denied.status, 400);
  assert.equal(f.calls, 0);
  assert.equal(f.sessions.size, 0);
  const accepted = await f.handlers.POST(await request(), "event-public");
  assert.equal(accepted.status, 201);
  assert.equal(f.calls, 1);
  assert.equal(f.sessions.get("session-1")?.consentVersion, SEARCH_NOTICE_VERSION);
  assert.equal((await f.handlers.POST(await request("true", "old-notice"), "event-public")).status, 400);
  const notice = await f.handlers.NOTICE();
  assert.deepEqual(await notice.json(), { version: SEARCH_NOTICE_VERSION, text: SEARCH_NOTICE });
  assert.match(SEARCH_NOTICE, /apenas para encontrar fotografias/);
  assert.match(SEARCH_NOTICE, /não confirma a minha identidade civil/);
});

test("rejects declared and streamed oversize requests before multipart parsing", async () => {
  const f = fixture();
  const declared = new Request("https://fotu.test", { method: "POST", headers: { "content-type": "multipart/form-data; boundary=x", "content-length": String(MAX_SELFIE_BYTES + 200_000) }, body: "not multipart" });
  assert.equal((await f.handlers.POST(declared, "event-public")).status, 413);
  const stream = new ReadableStream<Uint8Array>({ start(controller) { controller.enqueue(new Uint8Array(MAX_SELFIE_BYTES + 140_000)); controller.close(); } });
  const streamed = new Request("https://fotu.test", { method: "POST", headers: { "content-type": "multipart/form-data; boundary=x" }, body: stream, duplex: "half" } as RequestInit);
  assert.equal((await f.handlers.POST(streamed, "event-public")).status, 413);
  assert.equal(f.calls, 0);
});

test("rate limits by client and event before reading a selfie", async () => {
  let attempts = 0;
  const f = fixture();
  const limited = createPublicSearchHandlers({
    event: async () => ({ id: "event-internal", threshold: 0.72 }), createSession: async () => null,
    finishSession: async () => false, readSession: async () => null, deleteSession: async () => false,
  }, { search: async () => ({ status: "no_results", results: [] }) }, SEARCH_NOTICE_VERSION, { async allow(keys) { attempts++; assert.match(keys.join(" "), /client:local/); assert.match(keys.join(" "), /event-public/); return false; } });
  assert.equal((await limited.POST(await request(), "event-public")).status, 429);
  assert.equal(attempts, 1);
  assert.equal(f.calls, 0);
});

test("isolates public event tokens and exposes no embeddings or biometric metadata", async () => {
  const f = fixture();
  assert.equal((await f.handlers.POST(await request(), "not-an-event-token")).status, 404);
  await f.handlers.POST(await request(), "event-public");
  assert.equal((await f.handlers.GET(new Request("https://fotu.test"), "another-event", "session-1")).status, 404);
  const response = await f.handlers.GET(new Request("https://fotu.test"), "event-public", "session-1");
  const body = await response.text();
  assert.match(body, new RegExp(assetId));
  assert.doesNotMatch(body, /embedding|score|vector|face_index|provider/i);
  assert.equal((await f.handlers.DELETE(new Request("https://fotu.test"), "event-public", "session-1")).status, 200);
  assert.equal((await f.handlers.GET(new Request("https://fotu.test"), "event-public", "session-1")).status, 404);
});

test("expired search sessions cannot be read and can be deleted", async () => {
  const f = fixture();
  await f.handlers.POST(await request(), "event-public");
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
    { status: "matches", results: [{ asset_id: assetId }] },
    { status: "no_results", results: [] },
    { status: "ambiguous", results: [] },
  ] satisfies PublicSearchResult[]) {
    const f = fixture(result);
    const response = await f.handlers.POST(await request(), "event-public");
    const body = await response.json();
    assert.equal(body.status, result.status);
    assert.deepEqual(body.results, result.results);
    assert.deepEqual(Object.keys(body).sort(), ["expires_in", "results", "search_session_id", "status"]);
  }
});

test("normalizes contradictory no-results and empty match results", async () => {
  for (const result of [
    { status: "no_results", results: [{ asset_id: assetId }] },
    { status: "matches", results: [] },
  ] as unknown as PublicSearchResult[]) {
    const f = fixture(result);
    const body = await (await f.handlers.POST(await request(), "event-public")).json();
    assert.equal(body.status, "no_results");
    assert.deepEqual(body.results, []);
  }
});

test("validates image bytes and removes the session if worker fails", async () => {
  const f = fixture();
  const bad = new FormData();
  bad.set("consent", "true");
  bad.set("consent_version", SEARCH_NOTICE_VERSION);
  bad.set("selfie", new File([new Uint8Array([1, 2, 3])], "x.jpg", { type: "image/jpeg" }));
  assert.equal((await f.handlers.POST(new Request("https://fotu.test", { method: "POST", body: bad }), "event-public")).status, 422);
  const hugeImage = await sharp({ create: { width: 9000, height: 1, channels: 3, background: "red" } }).jpeg().toBuffer();
  const hugeForm = new FormData();
  hugeForm.set("consent", "true");
  hugeForm.set("consent_version", SEARCH_NOTICE_VERSION);
  hugeForm.set("selfie", new File([hugeImage], "large.jpg", { type: "image/jpeg" }));
  assert.equal((await f.handlers.POST(new Request("https://fotu.test", { method: "POST", body: hugeForm }), "event-public")).status, 422);
  const failing = createPublicSearchHandlers({
    event: async () => ({ id: "event-internal", threshold: 0.7 }),
    createSession: async () => ({ id: "temporary" }), finishSession: async () => false,
    readSession: async () => null, deleteSession: async () => true,
  }, { search: async () => { throw new Error("offline"); } }, SEARCH_NOTICE_VERSION, { async allow() { return true; } });
  assert.equal((await failing.POST(await request(), "event-public")).status, 503);
});

test("deletes the consent session and discards results when authorization is revoked in flight", async () => {
  let deleted = false;
  const store: PublicSearchStore = {
    event: async () => ({ id: "event-internal", threshold: 0.7 }), createSession: async () => ({ id: "race-session" }),
    finishSession: async () => false, readSession: async () => null,
    deleteSession: async () => { deleted = true; return true; },
  };
  const handlers = createPublicSearchHandlers(store, { search: async () => ({ status: "matches", results: [{ asset_id: assetId }] }) }, SEARCH_NOTICE_VERSION, { async allow() { return true; } });
  const response = await handlers.POST(await request(), "event-public");
  assert.equal(response.status, 409);
  assert.equal(deleted, true);
  assert.doesNotMatch(await response.text(), new RegExp(assetId));
});
