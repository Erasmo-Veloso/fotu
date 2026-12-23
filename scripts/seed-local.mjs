import pg from "pg";
import bcrypt from "bcryptjs";

const url = process.env.DATABASE_URL;
const password = process.env.FOTU_DEMO_PASSWORD;
if (!url || !password || password.length < 12 || Buffer.byteLength(password) > 72) {
  throw new Error("Defina DATABASE_URL e FOTU_DEMO_PASSWORD (12 a 72 bytes).");
}
const database = new URL(url);
if (!["localhost", "127.0.0.1", "[::1]"].includes(database.hostname) || process.env.NODE_ENV === "production") {
  throw new Error("A conta de demonstração só pode ser criada numa base local de desenvolvimento.");
}
const pool = new pg.Pool({ connectionString: url });
try {
  const hash = await bcrypt.hash(password, 12);
  const result = await pool.query(
    "INSERT INTO accounts (email, password_hash) VALUES ($1, $2) ON CONFLICT (email) DO NOTHING RETURNING email",
    ["fotografo@fotu.local", hash],
  );
  console.log(result.rowCount ? "Conta local criada: fotografo@fotu.local" : "A conta local já existe; a palavra-passe foi mantida.");
} finally { await pool.end(); }
