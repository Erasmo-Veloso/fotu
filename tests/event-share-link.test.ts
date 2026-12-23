import assert from "node:assert/strict";
import { it } from "node:test";
import { randomUUID } from "node:crypto";
import { eventShareCode, eventIdFromShareCode, eventSharePath } from "../lib/events/share-link";

it("round trips event IDs through compact share links", () => {
  for (let i = 0; i < 100; i++) {
    const id = randomUUID();
    const code = eventShareCode(id)!;
    assert.equal(code.length, 22);
    assert.equal(eventIdFromShareCode(code), id);
    assert.equal(eventSharePath(id), `/e/${code}`);
  }
});

it("rejects malformed and noncanonical share codes", () => {
  assert.equal(eventShareCode("invalid"), null);
  assert.equal(eventIdFromShareCode("invalid"), null);
  assert.equal(eventIdFromShareCode("A".repeat(21) + "B"), null);
});
