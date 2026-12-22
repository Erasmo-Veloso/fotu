import { readFile } from "node:fs/promises";
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { createCompleteUploadHandler, createUploadUrlHandler, detectImageType, MAX_ASSET_SIZE_BYTES, uploadPostConditions, type AssetStore, type ObjectInspector, type UploadSigner } from "../lib/assets/handlers";

function fixture(owned = true) {
  const created: Parameters<AssetStore["create"]>[0][] = [];
  const signed: Parameters<UploadSigner["signPost"]>[0][] = [];
  const states: string[] = [];
  const store: AssetStore = {
    async ownsEvent(accountId, publicId) { return owned && accountId === "account-a" && publicId === "event-public" ? { id: "event-internal" } : null; },
    async create(input) { created.push(input); return { publicId: "asset-public" }; },
    async findForCompletion(accountId, eventPublicId, assetPublicId) { return owned && accountId === "account-a" && eventPublicId === "event-public" && assetPublicId === "asset-public" ? { id: "asset-internal", objectKey: "opaque-key", contentType: "image/png", status: states.at(-1) === "uploaded" ? "uploaded" : states.at(-1) === "rejected" ? "rejected" : "pending" } : null; },
    async setStatus(_id, status) { states.push(status); },
  };
  const signer: UploadSigner = { async signPost(input) { signed.push(input); return { url: "https://storage.invalid/post", fields: { key: input.key, "Content-Type": input.contentType, policy: "signed-policy" } }; } };
  return { created, signed, states, store, handler: createUploadUrlHandler(async () => ({ id: "account-a" }), store, signer) };
}
const request = (body: unknown) => new Request("http://localhost", { method: "POST", body: JSON.stringify(body) });
const valid = { filename: "photo.png", content_type: "image/png", size_bytes: 1234 };

describe("asset upload handlers", () => {
  it("requires authentication and event ownership", async () => {
    const { handler } = fixture(false);
    assert.equal((await handler(request(valid), "event-public")).status, 404);
    const unauthenticated = createUploadUrlHandler(async () => null, {} as AssetStore, {} as UploadSigner);
    assert.equal((await unauthenticated(request(valid), "event-public")).status, 401);
  });
  it("associates the asset and presigned POST with the owned event using an opaque key", async () => {
    const { handler, created, signed } = fixture();
    const response = await handler(request(valid), "event-public");
    assert.equal(response.status, 201);
    assert.equal(created[0].eventId, "event-internal");
    assert.equal(created[0].accountId, "account-a");
    assert.match(created[0].objectKey, /^events\/event-internal\/[0-9a-f-]{36}\.png$/);
    assert.equal(created[0].objectKey.includes("photo"), false);
    assert.deepEqual(signed, [{ key: created[0].objectKey, contentType: "image/png" }]);
    assert.deepEqual(await response.json(), { asset_id: "asset-public", upload_url: "https://storage.invalid/post", method: "POST", fields: { key: created[0].objectKey, "Content-Type": "image/png", policy: "signed-policy" }, expires_in: 300 });
  });
  it("enforces the POST content length policy and MIME condition", () => {
    assert.deepEqual(uploadPostConditions("image/png"), [["content-length-range", 1, MAX_ASSET_SIZE_BYTES], ["eq", "$Content-Type", "image/png"]]);
  });
  it("enforces paired image extensions and declared size limits", async () => {
    const { handler, created } = fixture();
    for (const body of [{ ...valid, content_type: "image/jpeg" }, { ...valid, filename: "photo.svg", content_type: "image/svg+xml" }, { ...valid, filename: "../photo.png" }, { ...valid, size_bytes: 0 }, { ...valid, size_bytes: MAX_ASSET_SIZE_BYTES + 1 }, { ...valid, size_bytes: 1.5 }]) assert.equal((await handler(request(body), "event-public")).status, 400);
    assert.equal(created.length, 0);
  });
  it("recognizes allowlisted image signatures and rejects spoofed bytes", () => {
    assert.equal(detectImageType(Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])), "image/png");
    assert.equal(detectImageType(new TextEncoder().encode("not a png")), null);
    assert.equal(detectImageType(new TextEncoder().encode("GIF89a")), "image/gif");
    assert.equal(detectImageType(new TextEncoder().encode("RIFF0000WEBP")), "image/webp");
    assert.equal(detectImageType(Uint8Array.from([0xff, 0xd8, 0xff])), "image/jpeg");
  });
  it("rejects and deletes oversized or MIME-spoofed objects without marking them usable", async () => {
    for (const object of [{ sizeBytes: MAX_ASSET_SIZE_BYTES + 1, prefix: Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]) }, { sizeBytes: 40, prefix: new TextEncoder().encode("not an image") }]) {
      const { states } = fixture();
      const deleted: string[] = [];
      const inspector: ObjectInspector = { async inspect() { return object; }, async delete(key) { deleted.push(key); } };
      const complete = createCompleteUploadHandler(async () => ({ id: "account-a" }), { ...fixture().store, findForCompletion: async () => ({ id: "asset-internal", objectKey: "opaque-key", contentType: "image/png", status: "pending" }), async setStatus(_id, status) { states.push(status); } }, inspector);
      assert.equal((await complete(request({}), "event-public", "asset-public")).status, 422);
      assert.deepEqual(deleted, ["opaque-key"]);
      assert.deepEqual(states, ["rejected"]);
    }
  });
  it("marks valid bytes uploaded only after verification and preserves ownership", async () => {
    const { store, states } = fixture();
    const complete = createCompleteUploadHandler(async () => ({ id: "account-a" }), store, { async inspect() { return { sizeBytes: 40, prefix: Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]) }; }, async delete() { assert.fail("valid objects must not be deleted"); } });
    assert.equal((await complete(request({}), "event-public", "asset-public")).status, 200);
    assert.deepEqual(states, ["uploaded"]);
    const otherOwner = createCompleteUploadHandler(async () => ({ id: "account-b" }), store, { async inspect() { assert.fail("ownership must be checked first"); }, async delete() {} });
    assert.equal((await otherOwner(request({}), "event-public", "asset-public")).status, 404);
  });
  it("keeps assets private by default at the database layer", async () => {
    const migration = await readFile(new URL("../db/migrations/003_assets.sql", import.meta.url), "utf8");
    assert.ok(migration.includes("is_public boolean NOT NULL DEFAULT false CHECK (is_public = false)"));
  });
});
