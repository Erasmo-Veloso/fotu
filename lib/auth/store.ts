import { Pool } from "pg";

const globalForPool = globalThis as typeof globalThis & { fotuPool?: Pool };
const databaseSsl = process.env.DATABASE_SSL === "false" ? undefined : process.env.NODE_ENV === "production" ? { rejectUnauthorized: true } : undefined;
export const pool = globalForPool.fotuPool ?? new Pool({ connectionString: process.env.DATABASE_URL, ssl: databaseSsl });
if (process.env.NODE_ENV !== "production") globalForPool.fotuPool = pool;
