export const MAX_DRIVE_CHECK_IDS = 100;
export function validDriveFileId(value: unknown): value is string {
  return typeof value === "string" && /^[A-Za-z0-9_-]{10,200}$/.test(value);
}

export function driveCheckIds(value: unknown): string[] | null {
  if (!Array.isArray(value) || !value.length || value.length > MAX_DRIVE_CHECK_IDS ||
    !value.every(validDriveFileId)) return null;
  return [...new Set(value as string[])];
}

export function driveFolderId(value: string): string | null {
  const raw = value.trim();
  if (/^[A-Za-z0-9_-]{10,200}$/.test(raw)) return raw;
  try {
    const url = new URL(raw);
    if (url.protocol !== "https:" || url.hostname !== "drive.google.com") return null;
    return url.pathname.match(/^\/drive\/(?:u\/\d+\/)?folders\/([A-Za-z0-9_-]{10,200})\/?$/)?.[1] ?? null;
  } catch { return null; }
}

export function driveFolderResourceKey(value: string): string | undefined {
  if (!driveFolderId(value)) return undefined;
  try {
    const key = new URL(value.trim()).searchParams.get("resourcekey");
    return key && /^[A-Za-z0-9_-]{1,200}$/.test(key) ? key : undefined;
  } catch { return undefined; }
}

export function driveFolderAccessProblem(status: number, reason?: string): "unavailable" | "expired" | null {
  if (status === 401) return "expired";
  if (status === 404 || (status === 403 && (!reason || ["insufficientFilePermissions", "insufficientPermissions", "forbidden", "appNotAuthorizedToFile", "domainPolicy"].includes(reason)))) return "unavailable";
  return null;
}
