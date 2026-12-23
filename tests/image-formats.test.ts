import assert from "node:assert/strict";
import { it } from "node:test";
import { matchesImageType } from "../lib/assets/handlers";
import { displayObjectKey, imageTypeForName, needsImagePreview } from "../lib/uploads/formats";

it("recognizes camera formats and selects JPEG previews for display", () => {
  assert.equal(imageTypeForName("portrait.CR3"), "image/x-canon-cr3");
  assert.equal(imageTypeForName("portrait.NEF"), "image/x-nikon-nef");
  assert.equal(imageTypeForName("portrait.HEIC"), "image/heic");
  assert.equal(imageTypeForName("file.exe"), undefined);
  assert.equal(needsImagePreview("image/jpeg"), false);
  assert.equal(displayObjectKey("events/photo.nef", "image/x-nikon-nef"), "events/photo.nef.preview.jpg");
  assert.equal(displayObjectKey("events/photo.jpg", "image/jpeg"), "events/photo.jpg");
});

it("checks container signatures before invoking a decoder", () => {
  assert.equal(matchesImageType(Buffer.from([0x49, 0x49, 0x2a, 0]), "image/x-nikon-nef"), true);
  const container = (brand: string) => Buffer.concat([Buffer.from([0, 0, 0, 24]), Buffer.from("ftyp" + brand)]);
  assert.equal(matchesImageType(container("crx "), "image/x-canon-cr3"), true);
  assert.equal(matchesImageType(container("heic"), "image/heic"), true);
  assert.equal(matchesImageType(Buffer.from("not an image"), "image/heic"), false);
  assert.equal(matchesImageType(Buffer.from([0xff, 0xd8, 0xff]), "image/x-adobe-dng"), false);
});
