import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { createEventCollectionHandlers, createEventItemHandlers, type EventRecord, type EventStore } from "../lib/events/handlers";

const event = (id: string, title: string): EventRecord => ({ public_id: id, title, description: "", status: "draft", starts_at: null, ends_at: null, created_at: "2026-01-01T00:00:00.000Z", updated_at: "2026-01-01T00:00:00.000Z" });
function fixture() {
  const rows = new Map<string, { owner: string; event: EventRecord }>();
  let sequence = 0;
  const store: EventStore = {
    async list(owner) { return [...rows.values()].filter((row) => row.owner === owner).map((row) => row.event); },
    async create(owner, input) { const record = { ...event(`opaque-${++sequence}`, input.title!), ...input } as EventRecord; rows.set(record.public_id, { owner, event: record }); return record; },
    async find(owner, id) { const row = rows.get(id); return row?.owner === owner ? row.event : null; },
    async update(owner, id, input) { const row = rows.get(id); if (!row || row.owner !== owner) return null; row.event = { ...row.event, ...input }; return row.event; },
  };
  return { store };
}
const request = (body: unknown) => new Request("http://localhost/api/events", { method: "POST", body: JSON.stringify(body) });

describe("event handlers", () => {
  it("requires a session for collection and item operations", async () => {
    const { store } = fixture(); const collection = createEventCollectionHandlers(async () => null, store); const item = createEventItemHandlers(async () => null, store);
    assert.equal((await collection.GET()).status, 401);
    assert.equal((await collection.POST(request({ title: "A" }))).status, 401);
    assert.equal((await item.GET(new Request("http://localhost"), "opaque")).status, 401);
  });
  it("creates events, returns an opaque public ID, and limits editable fields", async () => {
    const { store } = fixture(); const collection = createEventCollectionHandlers(async () => ({ id: "a" }), store); const item = createEventItemHandlers(async () => ({ id: "a" }), store);
    const created = await collection.POST(request({ title: "Wedding", description: "Ceremony" })); const payload = await created.json();
    assert.equal(created.status, 201); assert.equal(payload.event.title, "Wedding"); assert.equal(payload.event.id, undefined); assert.match(payload.event.public_id, /^opaque-/);
    const updated = await item.PATCH(new Request("http://localhost", { method: "PATCH", body: JSON.stringify({ status: "published", title: "Reception", account_id: "b" }) }), payload.event.public_id);
    assert.equal(updated.status, 400);
    const statusChange = await item.PATCH(new Request("http://localhost", { method: "PATCH", body: JSON.stringify({ status: "published" }) }), payload.event.public_id);
    assert.equal((await statusChange.json()).event.status, "published");
  });
  it("isolates reads, lists, and updates by account", async () => {
    const { store } = fixture(); const a = createEventCollectionHandlers(async () => ({ id: "a" }), store); const b = createEventCollectionHandlers(async () => ({ id: "b" }), store); const itemB = createEventItemHandlers(async () => ({ id: "b" }), store);
    const created = await a.POST(request({ title: "Private" })); const id = (await created.json()).event.public_id;
    assert.equal((await b.GET()).status, 200); assert.deepEqual((await (await b.GET()).json()).events, []);
    assert.equal((await itemB.GET(new Request("http://localhost"), id)).status, 404);
    const update = await itemB.PATCH(new Request("http://localhost", { method: "PATCH", body: JSON.stringify({ title: "Stolen" }) }), id);
    assert.equal(update.status, 404); assert.equal((await store.find("a", id))?.title, "Private");
  });
  it("rejects malformed, oversized, and invalid date/status input", async () => {
    const collection = createEventCollectionHandlers(async () => ({ id: "a" }), fixture().store);
    for (const body of [{ title: " " }, { title: "x".repeat(161) }, { title: "ok", status: "deleted" }, { title: "ok", starts_at: "yesterday" }, { title: "ok", starts_at: "2026-02-02", ends_at: "2026-01-01" }]) assert.equal((await collection.POST(request(body))).status, 400);
  });
  it("validates partial date changes against the persisted endpoint", async () => {
    const { store } = fixture();
    const collection = createEventCollectionHandlers(async () => ({ id: "a" }), store);
    const item = createEventItemHandlers(async () => ({ id: "a" }), store);
    const created = await collection.POST(request({ title: "Timed", starts_at: "2026-06-10T10:00:00Z", ends_at: "2026-06-10T12:00:00Z" }));
    const id = (await created.json()).event.public_id;

    const invalidStart = await item.PATCH(new Request("http://localhost", { method: "PATCH", body: JSON.stringify({ starts_at: "2026-06-10T13:00:00Z" }) }), id);
    const invalidEnd = await item.PATCH(new Request("http://localhost", { method: "PATCH", body: JSON.stringify({ ends_at: "2026-06-10T09:00:00Z" }) }), id);
    assert.equal(invalidStart.status, 400);
    assert.equal(invalidEnd.status, 400);
    assert.deepEqual(await invalidStart.json(), { error: "Intervalo de datas inválido." });

    const valid = await item.PATCH(new Request("http://localhost", { method: "PATCH", body: JSON.stringify({ starts_at: "2026-06-10T11:00:00Z" }) }), id);
    assert.equal(valid.status, 200);
    assert.equal((await valid.json()).event.starts_at, "2026-06-10T11:00:00.000Z");
  });
  it("maps an atomic date-range rejection after a concurrent change to 400", async () => {
    const { store } = fixture();
    const collection = createEventCollectionHandlers(async () => ({ id: "a" }), store);
    const created = await collection.POST(request({ title: "Racing", starts_at: "2026-06-10T10:00:00Z", ends_at: "2026-06-10T12:00:00Z" }));
    const id = (await created.json()).event.public_id;
    const racingStore: EventStore = {
      ...store,
      async update() { return null; },
    };
    const item = createEventItemHandlers(async () => ({ id: "a" }), racingStore);
    const response = await item.PATCH(new Request("http://localhost", { method: "PATCH", body: JSON.stringify({ starts_at: "2026-06-10T11:00:00Z" }) }), id);
    assert.equal(response.status, 400);
    assert.deepEqual(await response.json(), { error: "Intervalo de datas inválido." });
  });
});
