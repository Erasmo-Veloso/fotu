import { describe, it } from "node:test";
import assert from "node:assert/strict";
import bcrypt from "bcryptjs";
import { hashToken, newSessionToken } from "../lib/auth/crypto";
import { isAuthorized } from "../lib/auth/access";

describe("auth primitives", () => {
  it("stores password hashes that verify without retaining the password", async () => {
    const password = "correct horse battery staple";
    const hash = await bcrypt.hash(password, 12);
    assert.notEqual(hash, password);
    assert.equal(await bcrypt.compare(password, hash), true);
    assert.equal(await bcrypt.compare("wrong", hash), false);
  });
  it("allows authenticated accounts and rejects anonymous access", () => {
    assert.equal(isAuthorized({ id: "account-1" }), true);
    assert.equal(isAuthorized(null), false);
  });
  it("creates opaque tokens and only persists their deterministic digest", () => {
    const token = newSessionToken();
    assert.ok(token.length >= 40);
    assert.notEqual(hashToken(token), token);
    assert.equal(hashToken(token), hashToken(token));
  });
});
