import assert from "node:assert/strict";
import { test } from "node:test";
import { RequestGeneration } from "../lib/search/request-generation";

test("withdrawal invalidates an in-flight search before stale success or error can apply", async () => {
  const generation = new RequestGeneration();
  const request = generation.begin();
  let resolve!: (value: string) => void;
  const pending = new Promise<string>((done) => { resolve = done; });
  generation.invalidate(); // Participant withdraws while the POST is pending.
  resolve("late search result");
  const result = await pending;
  assert.equal(generation.isCurrent(request), false);
  assert.equal(generation.isCurrent(generation.begin()), true);
  assert.equal(result, "late search result");
});

test("a newer search makes errors from an older request stale", () => {
  const generation = new RequestGeneration();
  const oldRequest = generation.begin();
  const currentRequest = generation.begin();
  assert.equal(generation.isCurrent(oldRequest), false);
  assert.equal(generation.isCurrent(currentRequest), true);
});
