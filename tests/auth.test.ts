import { describe, it } from "node:test";
import assert from "node:assert/strict";
import bcrypt from "bcryptjs";
import { hashToken, newSessionToken } from "../lib/auth/crypto";
import { createLoginHandler, createLogoutHandler, createSessionLookupHandler, DUMMY_PASSWORD_HASH, resolvePhotographerAccess } from "../lib/auth/handlers";

describe("auth primitives", () => {
  it("stores password hashes that verify without retaining the password", async () => {
    const password = "correct horse battery staple";
    const hash = await bcrypt.hash(password, 12);
    assert.notEqual(hash, password);
    assert.equal(await bcrypt.compare(password, hash), true);
    assert.equal(await bcrypt.compare("wrong", hash), false);
  });
  it("creates opaque tokens and only persists their deterministic digest", () => {
    const token = newSessionToken();
    assert.ok(token.length >= 40);
    assert.notEqual(hashToken(token), token);
    assert.equal(hashToken(token), hashToken(token));
  });
});

describe("authentication handlers and protected access", () => {
  it("performs bcrypt comparison against a dummy hash for an unknown email", async () => {
    let comparedHash = "";
    const login = createLoginHandler({ findAccount: async () => null, createSession: async () => assert.fail("must not create a session"), comparePassword: async (_password, hash) => { comparedHash = hash; return false; } });
    const response = await login(new Request("http://localhost/api/auth/login", { method: "POST", body: JSON.stringify({ email: "missing@example.test", password: "guess" }) }));
    assert.equal(response.status, 401);
    assert.equal(comparedHash, DUMMY_PASSWORD_HASH);
  });
  it("logs in a valid account and rejects an incorrect password", async () => {
    let createdFor = "";
    const user = { id: "account-1", email: "photo@example.test", password_hash: "stored-hash" };
    const login = createLoginHandler({ findAccount: async () => user, createSession: async (id) => { createdFor = id; }, comparePassword: async (password, hash) => password === "secret" && hash === user.password_hash });
    const denied = await login(new Request("http://localhost/api/auth/login", { method: "POST", body: JSON.stringify({ email: user.email, password: "wrong" }) }));
    assert.equal(denied.status, 401);
    assert.equal(createdFor, "");
    const allowed = await login(new Request("http://localhost/api/auth/login", { method: "POST", body: JSON.stringify({ email: user.email, password: "secret" }) }));
    assert.equal(allowed.status, 200);
    assert.equal(createdFor, user.id);
  });
  it("logs out by deleting the current session", async () => {
    let deleted = false;
    const logout = createLogoutHandler(async () => { deleted = true; });
    assert.equal((await logout()).status, 200);
    assert.equal(deleted, true);
  });
  it("returns unauthorized for missing sessions and account data for valid sessions", async () => {
    const anonymous = createSessionLookupHandler(async () => null);
    assert.equal((await anonymous()).status, 401);
    const account = { id: "account-2", email: "owner@example.test" };
    const authenticated = createSessionLookupHandler(async () => account);
    assert.deepEqual(await (await authenticated()).json(), { account });
  });
  it("protects the photographer area based on the resolved session", async () => {
    assert.deepEqual(await resolvePhotographerAccess(async () => null), { authorized: false });
    const account = { id: "account-3", email: "owner@example.test" };
    assert.deepEqual(await resolvePhotographerAccess(async () => account), { authorized: true, account });
  });
});
