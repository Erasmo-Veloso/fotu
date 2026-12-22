import { Pool } from "pg";

const globalForPool = globalThis as typeof globalThis & { fotuPool?: Pool };
export const pool = globalForPool.fotuPool ?? new Pool({ connectionString: process.env.DATABASE_URL, ssl: process.env.NODE_ENV === "production" ? { rejectUnauthorized: true } : undefined });
if (process.env.NODE_ENV !== "production") globalForPool.fotuPool = pool;
