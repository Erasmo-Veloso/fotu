import { readFile } from "node:fs/promises";
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { createUploadUrlHandler, MAX_ASSET_SIZE_BYTES, type AssetStore, type UploadSigner } from "../lib/assets/handlers";

function fixture(owned = true) {
  const created: Parameters<AssetStore["create"]>[0][] = [];
  const signed: Parameters<UploadSigner["signPut"]>[0][] = [];
  const store: AssetStore = {
    async ownsEvent(accountId, publicId) { return owned && accountId === "account-a" && publicId === "event-public" ? { id: "event-internal" } : null; },
    async create(input) { created.push(input); return { publicId: "asset-public" }; },
  };
  const signer: UploadSigner = { async signPut(input) { signed.push(input); return "https://storage.invalid/signed"; } };
  return { created, signed, handler: createUploadUrlHandler(async () => ({ id: "account-a" }), store, signer) };
}
const request = (body: unknown) => new Request("http://localhost", { method: "POST", body: JSON.stringify(body) });
const valid = { filename: "photo.jpg", content_type: "image/jpeg", size_bytes: 1234 };

describe("asset upload URL handler", () => {
  it("requires authentication", async () => {
    const { handler } = fixture();
    assert.equal((await createUploadUrlHandler(async () => null, { ownsEvent: async () => null, create: async () => ({ publicId: "" }) }, { signPut: async () => "" })(request(valid), "event-public")).status, 401);
  });
  it("associates the asset and signed upload with the owned event using an opaque key", async () => {
    const { handler, created, signed } = fixture();
    const response = await handler(request(valid), "event-public");
    assert.equal(response.status, 201);
    assert.equal(created[0].eventId, "event-internal");
    assert.equal(created[0].accountId, "account-a");
    assert.match(created[0].objectKey, /^events\/event-internal\/[0-9a-f-]{36}\.jpg$/);
    assert.equal(created[0].objectKey.includes("photo"), false);
    assert.deepEqual(signed, [{ key: created[0].objectKey, contentType: "image/jpeg", sizeBytes: 1234 }]);
    assert.deepEqual(await response.json(), { asset_id: "asset-public", upload_url: "https://storage.invalid/signed", method: "PUT", headers: { "Content-Type": "image/jpeg" }, expires_in: 300 });
  });
  it("hides events owned by another account", async () => {
    const { handler, created, signed } = fixture(false);
    assert.equal((await handler(request(valid), "event-public")).status, 404);
    assert.equal(created.length, 0);
    assert.equal(signed.length, 0);
  });
  it("keeps assets private by default at the database layer", async () => {
    const migration = await readFile(new URL("../db/migrations/003_assets.sql", import.meta.url), "utf8");
    assert.match(migration, /is_public boolean NOT NULL DEFAULT false CHECK \(is_public = false\)/);
  });
  it("enforces paired image extensions and MIME types plus the size limit", async () => {
    const { handler, created } = fixture();
    const invalid = [
      { ...valid, filename: "photo.jpg", content_type: "image/png" },
      { ...valid, filename: "photo.svg", content_type: "image/svg+xml" },
      { ...valid, filename: "../photo.jpg" },
      { ...valid, size_bytes: 0 },
      { ...valid, size_bytes: MAX_ASSET_SIZE_BYTES + 1 },
      { ...valid, size_bytes: 1.5 },
    ];
    for (const body of invalid) assert.equal((await handler(request(body), "event-public")).status, 400);
    assert.equal(created.length, 0);
    assert.equal((await handler(request({ ...valid, size_bytes: MAX_ASSET_SIZE_BYTES }), "event-public")).status, 201);
  });
});
