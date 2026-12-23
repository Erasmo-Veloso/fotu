import assert from "node:assert/strict";
import { it } from "node:test";
import { driveFolderId, driveFolderResourceKey, driveFolderAccessProblem, driveCheckIds, MAX_DRIVE_CHECK_IDS, validDriveFileId } from "../lib/uploads/drive";

it("accepts Google Drive folder links and IDs", () => {
  const id = "Abc_123456789";
  assert.equal(driveFolderId(`https://drive.google.com/drive/folders/${id}?usp=sharing`), id);
  assert.equal(driveFolderId(`https://drive.google.com/drive/u/2/folders/${id}`), id);
  assert.equal(driveFolderId(id), id);
});

it("keeps valid link resource keys and rejects keys from invalid links", () => {
  assert.equal(driveFolderResourceKey("https://drive.google.com/drive/folders/Abc_123456789?resourcekey=0-Abc_123"), "0-Abc_123");
  assert.equal(driveFolderResourceKey("https://example.com/drive/folders/Abc_123456789?resourcekey=abc"), undefined);
  assert.equal(driveFolderResourceKey("https://drive.google.com/drive/folders/Abc_123456789?resourcekey=bad%2Fkey"), undefined);
});

it("distinguishes missing access and expired tokens from quota and server errors", () => {
  assert.equal(driveFolderAccessProblem(404), "unavailable");
  assert.equal(driveFolderAccessProblem(403, "insufficientFilePermissions"), "unavailable");
  assert.equal(driveFolderAccessProblem(401), "expired");
  assert.equal(driveFolderAccessProblem(403, "rateLimitExceeded"), null);
  assert.equal(driveFolderAccessProblem(500), null);
});

it("validates and deduplicates Drive IDs for the existing-file check", () => {
  assert.equal(validDriveFileId("Abc_123456789"), true);
  assert.equal(validDriveFileId("../invalid"), false);
  assert.deepEqual(driveCheckIds(["Abc_123456789", "Abc_123456789", "Def_123456789"]), ["Abc_123456789", "Def_123456789"]);
  assert.equal(driveCheckIds([]), null);
  assert.equal(driveCheckIds(["Abc_123456789", null]), null);
  assert.equal(driveCheckIds(Array(MAX_DRIVE_CHECK_IDS + 1).fill("Abc_123456789")), null);
});

it("rejects other hosts, file links and insecure URLs", () => {
  for (const value of [
    "https://drive.google.com.evil.example/drive/folders/Abc_123456789",
    "http://drive.google.com/drive/folders/Abc_123456789",
    "https://drive.google.com/file/d/Abc_123456789/view",
    "https://example.com/drive/folders/Abc_123456789",
  ]) assert.equal(driveFolderId(value), null);
});
