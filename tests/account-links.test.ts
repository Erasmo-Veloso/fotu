import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { Pool } from "pg";
import { accountLink, consumeChallenge, isNewPasswordValid, isValidEmail, issueChallenge, normalizeEmail } from "../lib/auth/account-links";

test("account input and links", () => {
  assert.equal(normalizeEmail("  Studio@Example.COM "), "studio@example.com");
  assert.equal(isValidEmail("studio@example.com"), true);
  assert.equal(isValidEmail("studio@"), false);
  assert.equal(isNewPasswordValid("short"), false);
  assert.equal(isNewPasswordValid("a".repeat(73)), false);
  assert.equal(isNewPasswordValid("a".repeat(12)), true);
  const link = new URL(accountLink("signup", "secret", "https://example.com"));
  assert.equal(link.pathname, "/confirmar-conta");
  assert.equal(link.search, "");
  assert.equal(link.hash, "#secret");
});

test("verification, one-use tokens and password reset", { skip: process.env.FOTU_TEST_AUTH_DB !== "1" }, async () => {
  const admin = new Pool({ connectionString: process.env.DATABASE_URL });
  const schema = `auth_test_${randomUUID().replaceAll("-", "")}`;
  const scoped = new Pool({ connectionString: process.env.DATABASE_URL, options: `-c search_path=${schema},public` });
  try {
    await admin.query(`CREATE SCHEMA ${schema}`);
    for (const migration of ["001_accounts_sessions.sql", "012_account_challenges.sql"])
      await scoped.query(await readFile(`db/migrations/${migration}`, "utf8"));
    const signup = await issueChallenge(scoped, "signup", "studio@example.com", "Studio");
    assert.ok(signup);
    assert.equal(await consumeChallenge(scoped, "reset", signup, "a-long-password"), null);
    const id = await consumeChallenge(scoped, "signup", signup, "a-long-password");
    assert.ok(id);
    assert.equal(await consumeChallenge(scoped, "signup", signup, "a-long-password"), null);
    assert.equal(await issueChallenge(scoped, "signup", "studio@example.com", "Studio"), null);
    await scoped.query("INSERT INTO sessions (account_id, token_hash, expires_at) VALUES ($1, $2, now() + interval '1 day')", [id, "a".repeat(64)]);
    const reset = await issueChallenge(scoped, "reset", "studio@example.com");
    assert.ok(reset);
    assert.equal(await consumeChallenge(scoped, "reset", reset, "another-long-password"), id);
    assert.equal((await scoped.query("SELECT * FROM sessions")).rowCount, 0);
  } finally {
    await scoped.end();
    await admin.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`);
    await admin.end();
  }
});
