import { createHash } from "node:crypto";
import { createClient, type RedisClientType } from "redis";

export const LOGIN_LIMIT = 5;
export const LOGIN_WINDOW_MS = 15 * 60 * 1000;
export const AGGREGATE_LOGIN_LIMIT = 1_000;
export interface LoginRateLimiter { allow(keys: string[]): Promise<boolean>; allowAggregate(clientKey: string): Promise<boolean> }

export class InMemoryLoginRateLimiter implements LoginRateLimiter {
  private readonly attempts = new Map<string, { count: number; expiresAt: number }>();
  private operations = 0;
  constructor(private readonly limit = LOGIN_LIMIT, private readonly windowMs = LOGIN_WINDOW_MS, private readonly now = () => Date.now(), private readonly maxBuckets = 10_000, private readonly aggregateLimit = AGGREGATE_LOGIN_LIMIT) {}
  get bucketCount() { return this.attempts.size; }
  async allowAggregate(clientKey: string): Promise<boolean> { return this.increment([`aggregate:login:${clientKey.trim().toLowerCase()}`], this.aggregateLimit); }
  async allow(keys: string[]): Promise<boolean> { return this.increment(keys, this.limit); }
  private async increment(keys: string[], limit: number): Promise<boolean> {
    const time = this.now();
    this.operations += 1;
    if (this.operations % 256 === 0) {
      for (const [candidate, item] of this.attempts) if (item.expiresAt <= time) this.attempts.delete(candidate);
    }
    const uniqueKeys = [...new Set(keys)];
    const newKeys = uniqueKeys.filter((key) => {
      const existing = this.attempts.get(key);
      return !existing || existing.expiresAt <= time;
    });
    if (this.attempts.size + newKeys.length > this.maxBuckets) return false;

    let allowed = true;
    for (const key of uniqueKeys) {
      let entry = this.attempts.get(key);
      if (!entry || entry.expiresAt <= time) {
        entry = { count: 0, expiresAt: time + this.windowMs };
        this.attempts.set(key, entry);
      }
      entry.count += 1;
      if (entry.count > limit) allowed = false;
    }
    return allowed;
  }
}

const REDIS_SCRIPT = `local count = redis.call('INCR', KEYS[1])\nif count == 1 then redis.call('PEXPIRE', KEYS[1], ARGV[1]) end\nreturn count`;
export class RedisLoginRateLimiter implements LoginRateLimiter {
  constructor(private readonly client: RedisClientType, private readonly limit = LOGIN_LIMIT, private readonly windowMs = LOGIN_WINDOW_MS, private readonly aggregateLimit = AGGREGATE_LOGIN_LIMIT) {}
  async allowAggregate(clientKey: string): Promise<boolean> { return this.increment([`aggregate:login:${clientKey.trim().toLowerCase()}`], this.aggregateLimit); }
  async allow(keys: string[]): Promise<boolean> { return this.increment(keys, this.limit); }
  private async increment(keys: string[], limit: number): Promise<boolean> {
    if (!this.client.isOpen) await this.client.connect();
    let allowed = true;
    for (const key of keys) {
      const digest = createHash("sha256").update(key).digest("hex");
      const count = await this.client.eval(REDIS_SCRIPT, { keys: [`fotu:login:${digest}`], arguments: [String(this.windowMs)] }) as number;
      if (count > limit) allowed = false;
    }
    return allowed;
  }
}

export function createLoginRateLimiter(redisUrl: string | undefined, isProduction: boolean, trustedClientIpHeader?: string): LoginRateLimiter {
  if (isProduction && trustedClientIpHeader?.toLowerCase() !== "x-real-ip") {
    const reason = "FOTU_TRUSTED_CLIENT_IP_HEADER=x-real-ip is required in production";
    return { allow: async () => { throw new Error(reason); }, allowAggregate: async () => { throw new Error(reason); } };
  }
  if (redisUrl) {
    const client = createClient({ url: redisUrl });
    client.on("error", (error) => console.error("Redis login limiter error", error.message));
    return new RedisLoginRateLimiter(client);
  }
  if (isProduction) {
    const reason = !redisUrl ? "REDIS_URL is required in production" : "FOTU_TRUSTED_CLIENT_IP_HEADER=x-real-ip is required in production";
    return { allow: async () => { throw new Error(reason); }, allowAggregate: async () => { throw new Error(reason); } };
  }
  return new InMemoryLoginRateLimiter();
}

let sharedLimiter: LoginRateLimiter | undefined;
export function getLoginRateLimiter(): LoginRateLimiter {
  sharedLimiter ??= createLoginRateLimiter(process.env.REDIS_URL, process.env.NODE_ENV === "production", process.env.FOTU_TRUSTED_CLIENT_IP_HEADER);
  return sharedLimiter;
}
