import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { hashPassword, isPasswordWithinLimit, MAX_PASSWORD_BYTES, verifyPassword } from "../lib/auth/password";
import { hashToken, newSessionToken } from "../lib/auth/crypto";
import { createLoginRateLimiter, InMemoryLoginRateLimiter } from "../lib/auth/rate-limit";
import { createLoginHandler, createLogoutHandler, createSessionLookupHandler, DUMMY_PASSWORD_HASH, resolvePhotographerAccess } from "../lib/auth/handlers";

describe("auth primitives", () => {
  it("stores password hashes that verify without retaining the password", async () => {
    const password = "correct horse battery staple";
    const hash = await hashPassword(password);
    assert.notEqual(hash, password);
    assert.equal(await verifyPassword(password, hash), true);
    assert.equal(await verifyPassword("wrong", hash), false);
  });
  it("enforces the bcrypt byte limit for ASCII and multibyte passwords", async () => {
    assert.equal(isPasswordWithinLimit("a".repeat(MAX_PASSWORD_BYTES)), true);
    assert.equal(isPasswordWithinLimit("a".repeat(MAX_PASSWORD_BYTES + 1)), false);
    assert.equal(isPasswordWithinLimit("é".repeat(36)), true);
    assert.equal(isPasswordWithinLimit("é".repeat(37)), false);
    assert.equal(isPasswordWithinLimit("😀".repeat(18)), true);
    assert.equal(isPasswordWithinLimit("😀".repeat(19)), false);
    await assert.rejects(hashPassword("a".repeat(73)), /72-byte UTF-8 limit/);
    await assert.rejects(hashPassword("é".repeat(37)), /72-byte UTF-8 limit/);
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
    const login = createLoginHandler({ rateLimiter: { allow: async () => true, allowAggregate: async (_clientKey: string) => true }, findAccount: async () => null, createSession: async () => assert.fail("must not create a session"), comparePassword: async (_password, hash) => { comparedHash = hash; return false; } });
    const response = await login(new Request("http://localhost/api/auth/login", { method: "POST", body: JSON.stringify({ email: "missing@example.test", password: "guess" }) }));
    assert.equal(response.status, 401);
    assert.equal(comparedHash, DUMMY_PASSWORD_HASH);
  });
  it("logs in a valid account and rejects an incorrect password", async () => {
    let createdFor = "";
    const user = { id: "account-1", email: "photo@example.test", password_hash: "stored-hash" };
    const login = createLoginHandler({ rateLimiter: { allow: async () => true, allowAggregate: async (_clientKey: string) => true }, findAccount: async () => user, createSession: async (id) => { createdFor = id; }, comparePassword: async (password, hash) => password === "secret" && hash === user.password_hash });
    const denied = await login(new Request("http://localhost/api/auth/login", { method: "POST", body: JSON.stringify({ email: user.email, password: "wrong" }) }));
    assert.equal(denied.status, 401);
    assert.equal(createdFor, "");
    const allowed = await login(new Request("http://localhost/api/auth/login", { method: "POST", body: JSON.stringify({ email: user.email, password: "secret" }) }));
    assert.equal(allowed.status, 200);
    assert.equal(createdFor, user.id);
  });

  it("rejects over-limit login passwords before throttling or bcrypt", async () => {
    let compared = 0;
    const login = createLoginHandler({ rateLimiter: { allow: async () => true, allowAggregate: async () => true }, findAccount: async () => null, createSession: async () => {}, comparePassword: async () => { compared += 1; return false; } });
    for (const password of ["a".repeat(73), "é".repeat(37)]) {
      const response = await login(new Request("http://localhost/api/auth/login", { method: "POST", body: JSON.stringify({ email: "person@example.test", password }) }));
      assert.equal(response.status, 400);
      assert.deepEqual(await response.json(), { error: "Credenciais inválidas." });
    }
    assert.equal(compared, 0);
  });
  it("limits repeated failed login attempts while preserving generic responses", async () => {
    let compared = 0;
    const limiter = new InMemoryLoginRateLimiter(2, 60_000, () => 1_000);
    const login = createLoginHandler({ rateLimiter: limiter, isProduction: true, trustedClientIpHeader: "x-real-ip", findAccount: async () => null, createSession: async () => {}, comparePassword: async () => { compared += 1; return false; } });
    const makeRequest = (forwarded: string) => new Request("http://localhost/api/auth/login", { method: "POST", headers: { "x-real-ip": forwarded, "x-forwarded-for": forwarded }, body: JSON.stringify({ email: "same@example.test", password: "guess" }) });
    assert.equal((await login(makeRequest("192.0.2.4"))).status, 401);
    assert.equal((await login(makeRequest("192.0.2.4"))).status, 401);
    const limited = await login(makeRequest("192.0.2.4"));
    assert.equal(limited.status, 429);
    assert.deepEqual(await limited.json(), { error: "E-mail ou palavra-passe incorrectos." });
    assert.equal(compared, 2);
  });
  it("caps aggregate bcrypt work when attackers vary email addresses", async () => {
    const limiter = new InMemoryLoginRateLimiter(5, 60_000, () => 1_000, 10, 2);
    let compared = 0;
    const login = createLoginHandler({ rateLimiter: limiter, findAccount: async () => null, createSession: async () => {}, comparePassword: async () => { compared += 1; return false; } });
    const request = (email: string) => new Request("http://localhost/api/auth/login", { method: "POST", body: JSON.stringify({ email, password: "guess" }) });
    assert.equal((await login(request("one@example.test"))).status, 401);
    assert.equal((await login(request("two@example.test"))).status, 401);
    const capped = await login(request("three@example.test"));
    assert.equal(capped.status, 429);
    assert.deepEqual(await capped.json(), { error: "E-mail ou palavra-passe incorrectos." });
    assert.equal(compared, 2);
  });
  it("isolates aggregate caps between client keys", async () => {
    const limiter = new InMemoryLoginRateLimiter(5, 60_000, () => 1_000, 20, 1);
    assert.equal(await limiter.allowAggregate("198.51.100.10"), true);
    assert.equal(await limiter.allowAggregate("198.51.100.10"), false);
    assert.equal(await limiter.allowAggregate("203.0.113.20"), true);
    assert.equal(await limiter.allowAggregate("203.0.113.20"), false);
  });
  it("returns the same client-cap response for known and unknown emails", async () => {
    async function run(firstKnown: boolean) {
      const limiter = new InMemoryLoginRateLimiter(5, 60_000, () => 1_000, 20, 1);
      const account = { id: "known", email: "known@example.test", password_hash: "known-hash" };
      let compared = 0;
      const login = createLoginHandler({
        rateLimiter: limiter,
        isProduction: true,
        trustedClientIpHeader: "x-real-ip",
        findAccount: async (email) => email === account.email ? account : null,
        createSession: async () => {},
        comparePassword: async (password, hash) => { compared += 1; return password === "correct" && hash === account.password_hash; },
      });
      const request = (email: string, password: string) => new Request("http://localhost/api/auth/login", { method: "POST", headers: { "x-real-ip": "198.51.100.8" }, body: JSON.stringify({ email, password }) });
      const first = firstKnown ? await login(request(account.email, "correct")) : await login(request("missing@example.test", "guess"));
      const second = firstKnown ? await login(request("missing@example.test", "guess")) : await login(request(account.email, "correct"));
      return { first, second, compared };
    }
    const knownFirst = await run(true);
    const unknownFirst = await run(false);
    assert.equal(knownFirst.first.status, 200);
    assert.equal(unknownFirst.first.status, 401);
    assert.equal(knownFirst.second.status, 429);
    assert.equal(unknownFirst.second.status, 429);
    assert.deepEqual(await knownFirst.second.json(), await unknownFirst.second.json());
    assert.equal(knownFirst.compared, 1);
    assert.equal(unknownFirst.compared, 1);
  });
  it("blocks an exhausted client/email pair before bcrypt", async () => {
    const account = { id: "known-account", email: "photographer@example.test", password_hash: "known-hash" };
    const limiter = new InMemoryLoginRateLimiter(1, 60_000, () => 1_000);
    let sessionsCreated = 0;
    let compared = 0;
    const login = createLoginHandler({
      rateLimiter: limiter,
      isProduction: true,
      trustedClientIpHeader: "x-real-ip",
      findAccount: async () => account,
      createSession: async () => { sessionsCreated += 1; },
      comparePassword: async (password) => { compared += 1; return password === "correct-password"; },
    });
    const request = (ip: string, password: string) => new Request("http://localhost/api/auth/login", { method: "POST", headers: { "x-real-ip": ip }, body: JSON.stringify({ email: account.email, password }) });
    assert.equal((await login(request("198.51.100.10", "wrong"))).status, 401);
    const blockedValid = await login(request("198.51.100.10", "correct-password"));
    assert.equal(blockedValid.status, 429);
    assert.deepEqual(await blockedValid.json(), { error: "E-mail ou palavra-passe incorrectos." });
    assert.equal(compared, 1);
    assert.equal(sessionsCreated, 0);
  });
  it("allows another client to attempt the same email independently", async () => {
    const account = { id: "known-account", email: "photographer@example.test", password_hash: "known-hash" };
    const limiter = new InMemoryLoginRateLimiter(1, 60_000, () => 1_000);
    let compared = 0;
    const login = createLoginHandler({
      rateLimiter: limiter,
      isProduction: true,
      trustedClientIpHeader: "x-real-ip",
      findAccount: async () => account,
      createSession: async () => {},
      comparePassword: async (password) => { compared += 1; return password === "correct-password"; },
    });
    const request = (ip: string, password: string) => new Request("http://localhost/api/auth/login", { method: "POST", headers: { "x-real-ip": ip }, body: JSON.stringify({ email: account.email, password }) });
    assert.equal((await login(request("198.51.100.10", "wrong"))).status, 401);
    assert.equal((await login(request("198.51.100.10", "correct-password"))).status, 429);
    assert.equal((await login(request("203.0.113.20", "correct-password"))).status, 200);
    assert.equal(compared, 2);
  });
  it("ignores spoofed forwarding headers by default and enforces the stable email bucket", async () => {
    delete process.env.FOTU_TRUSTED_CLIENT_IP_HEADER;
    const limiter = new InMemoryLoginRateLimiter(1, 60_000, () => 1_000);
    const login = createLoginHandler({ rateLimiter: limiter, findAccount: async () => null, createSession: async () => {}, comparePassword: async () => false });
    const request = (ip: string) => new Request("http://localhost/api/auth/login", { method: "POST", headers: { "x-real-ip": ip, "x-forwarded-for": ip }, body: JSON.stringify({ email: "stable@example.test", password: "guess" }) });
    assert.equal((await login(request("198.51.100.1"))).status, 401);
    assert.equal((await login(request("203.0.113.9"))).status, 429);
  });
  it("fails closed in production when trusted proxy configuration is missing", async () => {
    const limiter = new InMemoryLoginRateLimiter();
    const login = createLoginHandler({ rateLimiter: limiter, isProduction: true, findAccount: async () => null, createSession: async () => {}, comparePassword: async () => false });
    const response = await login(new Request("http://localhost/api/auth/login", { method: "POST", body: JSON.stringify({ email: "a@example.test", password: "guess" }) }));
    assert.equal(response.status, 503);
    assert.deepEqual(await response.json(), { error: "Serviço temporariamente indisponível." });
    assert.equal(limiter.bucketCount, 0);
    const configLimited = createLoginRateLimiter("redis://localhost", true, undefined);
    await assert.rejects(configLimited.allowAggregate("client"), /FOTU_TRUSTED_CLIENT_IP_HEADER=x-real-ip is required/);
  });
  it("bounds the local fallback and rejects new buckets at capacity", async () => {
    const limiter = new InMemoryLoginRateLimiter(5, 60_000, () => 1_000, 2);
    assert.equal(await limiter.allow(["email:a"]), true);
    assert.equal(await limiter.allow(["email:b"]), true);
    assert.equal(await limiter.allow(["email:c"]), false);
    assert.equal(limiter.bucketCount, 2);
  });
  it("uses local memory without Redis outside production and fails closed in production", async () => {
    assert.ok(createLoginRateLimiter(undefined, false) instanceof InMemoryLoginRateLimiter);
    const productionLimiter = createLoginRateLimiter(undefined, true, "x-real-ip");
    await assert.rejects(productionLimiter.allowAggregate("test"), /REDIS_URL is required in production/);
    const login = createLoginHandler({ rateLimiter: productionLimiter, findAccount: async () => null, createSession: async () => {}, comparePassword: async () => false });
    const response = await login(new Request("http://localhost/api/auth/login", { method: "POST", body: JSON.stringify({ email: "a@example.test", password: "guess" }) }));
    assert.equal(response.status, 503);
    assert.deepEqual(await response.json(), { error: "Serviço temporariamente indisponível." });
  });
  it("resets local attempt counts after the window", async () => {
    let now = 0;
    const limiter = new InMemoryLoginRateLimiter(1, 100, () => now);
    assert.equal(await limiter.allow(["key"]), true);
    assert.equal(await limiter.allow(["key"]), false);
    now = 100;
    assert.equal(await limiter.allow(["key"]), true);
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
