import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  createFaceIndexingProducerHandlers,
  type FaceIndexingAuthorization,
  type FaceIndexingProducerStore,
} from "../lib/events/face-indexing";

function fixture(owner = "owner") {
  let enabled = false;
  const jobs = new Set<string>();
  const store: FaceIndexingProducerStore = {
    async configureAndEnqueue(accountId, eventPublicId, authorization: FaceIndexingAuthorization) {
      if (accountId !== owner || eventPublicId !== "event-public") return null;
      enabled = authorization.enabled;
      if (!enabled) return { enabled, jobsEnqueued: 0 };
      let jobsEnqueued = 0;
      for (const asset of ["asset-1", "asset-2"]) {
        if (!jobs.has(asset)) {
          jobs.add(asset);
          jobsEnqueued += 1;
        }
      }
      return { enabled, jobsEnqueued };
    },
  };
  return { store, jobs, isEnabled: () => enabled };
}

const request = (body: unknown) => new Request("http://localhost/api/events/event-public/face-indexing", {
  method: "PUT",
  body: JSON.stringify(body),
});
const authorization = {
  enabled: true,
  biometric_processing_authorized: true,
  notice_version: "notice-v1",
  organizer_approved: true,
};

describe("event face-indexing producer", () => {
  it("requires authentication, event ownership and explicit event authorization", async () => {
    const { store } = fixture();
    const anonymous = createFaceIndexingProducerHandlers(async () => null, store);
    assert.equal((await anonymous.PUT(request(authorization), "event-public")).status, 401);
    const otherOwner = createFaceIndexingProducerHandlers(async () => ({ id: "other" }), store);
    assert.equal((await otherOwner.PUT(request(authorization), "event-public")).status, 404);
    const owner = createFaceIndexingProducerHandlers(async () => ({ id: "owner" }), store);
    for (const body of [
      { ...authorization, organizer_approved: false },
      { ...authorization, biometric_processing_authorized: false },
      { ...authorization, notice_version: "" },
      { enabled: true },
      { ...authorization, participant_search_consent: true },
    ]) assert.equal((await owner.PUT(request(body), "event-public")).status, 400);
  });

  it("enqueues uploaded event assets idempotently after authorization", async () => {
    const { store, jobs } = fixture();
    const owner = createFaceIndexingProducerHandlers(async () => ({ id: "owner" }), store);
    const first = await owner.PUT(request(authorization), "event-public");
    const second = await owner.PUT(request(authorization), "event-public");
    assert.deepEqual(await first.json(), { face_indexing_enabled: true, jobs_enqueued: 2 });
    assert.deepEqual(await second.json(), { face_indexing_enabled: true, jobs_enqueued: 0 });
    assert.equal(jobs.size, 2);
  });

  it("does not enqueue jobs when event indexing is disabled", async () => {
    const { store, jobs, isEnabled } = fixture();
    const owner = createFaceIndexingProducerHandlers(async () => ({ id: "owner" }), store);
    const response = await owner.PUT(request({ enabled: false }), "event-public");
    assert.deepEqual(await response.json(), { face_indexing_enabled: false, jobs_enqueued: 0 });
    assert.equal(isEnabled(), false);
    assert.equal(jobs.size, 0);
  });
});
