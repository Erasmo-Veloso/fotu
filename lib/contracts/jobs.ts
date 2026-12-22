export const JOB_CONTRACT_VERSION = "1.0.0" as const;
export const JOB_TYPES = ["face_index"] as const;
export type JobType = (typeof JOB_TYPES)[number];
export const JOB_ERROR_CODES = [
  "invalid_contract", "unsupported_contract_version", "authorization_denied",
  "asset_unavailable", "storage_unavailable", "processing_failed", "lease_expired",
  "processing_rejected",
] as const;
export type JobErrorCode = (typeof JOB_ERROR_CODES)[number];
export const JOB_ERROR_RETRYABLE: Record<JobErrorCode, boolean> = {
  invalid_contract: false,
  unsupported_contract_version: false,
  authorization_denied: false,
  asset_unavailable: false,
  storage_unavailable: true,
  processing_failed: true,
  lease_expired: true,
  processing_rejected: false,
};
export type JobErrorV1 = { code: JobErrorCode; retryable: boolean };

export type FaceIndexJobV1 = {
  contract_version: typeof JOB_CONTRACT_VERSION;
  id: string;
  type: "face_index";
  event_id: string;
  created_at: string;
  payload: { asset_id: string; group_ids: string[] | null };
};

const opaqueId = /^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/;
const utcTimestamp = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z$/;
export function isFaceIndexJobV1(value: unknown): value is FaceIndexJobV1 {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const job = value as Record<string, unknown>;
  if (job.contract_version !== JOB_CONTRACT_VERSION || job.type !== "face_index") return false;
  if (typeof job.id !== "string" || !opaqueId.test(job.id)) return false;
  if (typeof job.event_id !== "string" || !opaqueId.test(job.event_id)) return false;
  if (typeof job.created_at !== "string" || !utcTimestamp.test(job.created_at)) return false;
  const timestamp = Date.parse(job.created_at);
  if (Number.isNaN(timestamp) || new Date(timestamp).toISOString().slice(0, 19) !== job.created_at.slice(0, 19)) return false;
  if (!job.payload || typeof job.payload !== "object" || Array.isArray(job.payload)) return false;
  const payload = job.payload as Record<string, unknown>;
  if (!Object.hasOwn(payload, "group_ids")) return false;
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
  return Object.keys(error).length === 2 && Object.hasOwn(error, "code") && Object.hasOwn(error, "retryable")
    && JOB_ERROR_CODES.includes(error.code as JobErrorCode)
    && error.retryable === JOB_ERROR_RETRYABLE[error.code as JobErrorCode];
}
