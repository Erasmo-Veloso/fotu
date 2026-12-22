import { createHash } from "node:crypto";
import { createClient, type RedisClientType } from "redis";

export const LOGIN_LIMIT = 5;
export const LOGIN_WINDOW_MS = 15 * 60 * 1000;
export interface LoginRateLimiter { allow(key: string): Promise<boolean> }

export class InMemoryLoginRateLimiter implements LoginRateLimiter {
  private readonly attempts = new Map<string, { count: number; expiresAt: number }>();
  constructor(private readonly limit = LOGIN_LIMIT, private readonly windowMs = LOGIN_WINDOW_MS, private readonly now = () => Date.now()) {}
  async allow(key: string): Promise<boolean> {
    const time = this.now();
    let entry = this.attempts.get(key);
    if (!entry || entry.expiresAt <= time) {
      entry = { count: 0, expiresAt: time + this.windowMs };
      this.attempts.set(key, entry);
    }
    entry.count += 1;
    if (this.attempts.size > 10_000) for (const [candidate, item] of this.attempts) if (item.expiresAt <= time) this.attempts.delete(candidate);
    return entry.count <= this.limit;
  }
}

const REDIS_SCRIPT = `local count = redis.call('INCR', KEYS[1])\nif count == 1 then redis.call('PEXPIRE', KEYS[1], ARGV[1]) end\nreturn count`;
export class RedisLoginRateLimiter implements LoginRateLimiter {
  constructor(private readonly client: RedisClientType, private readonly limit = LOGIN_LIMIT, private readonly windowMs = LOGIN_WINDOW_MS) {}
  async allow(key: string): Promise<boolean> {
    if (!this.client.isOpen) await this.client.connect();
    const digest = createHash("sha256").update(key).digest("hex");
    const count = await this.client.eval(REDIS_SCRIPT, { keys: [`fotu:login:${digest}`], arguments: [String(this.windowMs)] }) as number;
    return count <= this.limit;
  }
}

let sharedLimiter: LoginRateLimiter | undefined;
let sharedRedis: RedisClientType | undefined;
export function getLoginRateLimiter(): LoginRateLimiter {
  if (sharedLimiter) return sharedLimiter;
  if (process.env.REDIS_URL) {
    sharedRedis = createClient({ url: process.env.REDIS_URL });
    sharedRedis.on("error", (error) => console.error("Redis login limiter error", error.message));
    sharedLimiter = new RedisLoginRateLimiter(sharedRedis);
  } else {
    sharedLimiter = new InMemoryLoginRateLimiter();
  }
  return sharedLimiter;
}
