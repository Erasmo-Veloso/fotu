import bcrypt from "bcryptjs";

export const MAX_PASSWORD_BYTES = 72;
export function isPasswordWithinLimit(password: string): boolean {
  return Buffer.byteLength(password, "utf8") <= MAX_PASSWORD_BYTES;
}
export async function hashPassword(password: string): Promise<string> {
  if (!isPasswordWithinLimit(password)) throw new Error("Password exceeds the 72-byte UTF-8 limit");
  return bcrypt.hash(password, 12);
}
export async function verifyPassword(password: string, passwordHash: string): Promise<boolean> {
  if (!isPasswordWithinLimit(password)) return false;
  return bcrypt.compare(password, passwordHash);
}
