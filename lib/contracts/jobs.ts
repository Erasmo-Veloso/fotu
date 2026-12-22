export const JOB_CONTRACT_VERSION = "1.0.0" as const;
export const JOB_TYPES = ["face_index"] as const;
export type JobType = (typeof JOB_TYPES)[number];
export type JobErrorV1 = { class: "transient" | "permanent"; code: string; message: string };

export type FaceIndexJobV1 = {
  contract_version: typeof JOB_CONTRACT_VERSION;
  id: string;
  type: "face_index";
  event_id: string;
  created_at: string;
  payload: { asset_id: string; group_ids: string[] | null };
};

const opaqueId = /^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/;
export function isFaceIndexJobV1(value: unknown): value is FaceIndexJobV1 {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const job = value as Record<string, unknown>;
  if (job.contract_version !== JOB_CONTRACT_VERSION || job.type !== "face_index") return false;
  if (typeof job.id !== "string" || !opaqueId.test(job.id)) return false;
  if (typeof job.event_id !== "string" || !opaqueId.test(job.event_id)) return false;
  if (typeof job.created_at !== "string" || Number.isNaN(Date.parse(job.created_at))) return false;
  if (!job.payload || typeof job.payload !== "object" || Array.isArray(job.payload)) return false;
  const payload = job.payload as Record<string, unknown>;
  return typeof payload.asset_id === "string" && opaqueId.test(payload.asset_id)
    && (payload.group_ids === null || (Array.isArray(payload.group_ids)
      && payload.group_ids.every((id) => typeof id === "string" && opaqueId.test(id))));
}

export function parseFaceIndexJobV1(value: unknown): FaceIndexJobV1 {
  if (!isFaceIndexJobV1(value)) throw new TypeError("Invalid face-index job contract v1");
  return value;
}

export function isJobErrorV1(value: unknown): value is JobErrorV1 {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const error = value as Record<string, unknown>;
  return (error.class === "transient" || error.class === "permanent")
    && typeof error.code === "string" && /^[a-z][a-z0-9_]{0,63}$/.test(error.code)
    && typeof error.message === "string" && error.message.length <= 2000;
}
