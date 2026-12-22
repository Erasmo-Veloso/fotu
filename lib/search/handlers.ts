import { timingSafeEqual } from "node:crypto";
import sharp from "sharp";

export const MAX_SELFIE_BYTES = 10 * 1024 * 1024;
export const SEARCH_RETENTION_SECONDS = 15 * 60;
export const SEARCH_NOTICE_VERSION = "selfie-search-v1";
export const SEARCH_NOTICE = "Ao continuar, autorizo o tratamento desta selfie e a comparação facial temporária para encontrar fotografias minhas neste evento. A selfie e os resultados são eliminados após 15 minutos. Esta pesquisa serve apenas para encontrar fotografias do evento; não confirma a minha identidade civil nem é usada para autenticação ou para iniciar sessão.";
const MAX_MULTIPART_BYTES = MAX_SELFIE_BYTES + 128 * 1024;
export type SearchMatch = { asset_id: string };
export type PublicSearchResult = { status: "matches" | "no_results" | "ambiguous"; results: SearchMatch[] };
export type PublicSearchStore = {
  event(publicId: string): Promise<{ id: string; threshold: number } | null>;
  createSession(eventId: string, noticeVersion: string, requestId: string): Promise<{ id: string } | null>;
  cancelRequest(publicId: string, requestId: string): Promise<void>;
  finishSession(sessionId: string, eventId: string, result: PublicSearchResult): Promise<boolean>;
  readSession(sessionId: string, eventId: string): Promise<PublicSearchResult | null>;
  deleteSession(sessionId: string, eventId: string): Promise<boolean>;
};
export type FaceSearchProvider = { search(eventId: string, selfie: Uint8Array, threshold: number): Promise<PublicSearchResult> };
export type SearchRateLimiter = { allow(keys: string[]): Promise<boolean> };

async function boundedFormData(request: Request): Promise<FormData | "too-large"> {
  const declared = request.headers.get("content-length");
  if (declared !== null && (!/^\d+$/.test(declared) || Number(declared) > MAX_MULTIPART_BYTES)) return "too-large";
  if (!request.body) return new FormData();
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let length = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    length += value.byteLength;
    if (length > MAX_MULTIPART_BYTES) {
      await reader.cancel();
      return "too-large";
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(length);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  const headers = new Headers(request.headers);
  headers.delete("content-length");
  return new Request(request.url, { method: "POST", headers, body: bytes }).formData();
}

async function validateImage(file: File, bytes: Uint8Array): Promise<boolean> {
  try {
    const image = sharp(bytes, { failOn: "error", limitInputPixels: 20_000_000, animated: true });
    const metadata = await image.metadata();
    const types: Record<string, string> = { jpeg: "image/jpeg", png: "image/png", webp: "image/webp", gif: "image/gif" };
    if (!metadata.width || !metadata.height || metadata.width > 8192 || metadata.height > 8192 || metadata.width * metadata.height > 20_000_000 || (metadata.pages ?? 1) !== 1 || types[metadata.format ?? ""] !== file.type) return false;
    const decoded = await image.rotate().raw().toBuffer();
    decoded.fill(0);
    return true;
  } catch { return false; }
}

export function createSearchCleanupHandler(deleteExpired: () => Promise<number>, secret: string | undefined) {
  return async (request: Request): Promise<Response> => {
    const supplied = request.headers.get("authorization")?.replace(/^Bearer /, "") ?? "";
    const expectedBytes = Buffer.from(secret ?? "");
    const suppliedBytes = Buffer.from(supplied);
    if (!secret || expectedBytes.length !== suppliedBytes.length || !timingSafeEqual(expectedBytes, suppliedBytes)) {
      return Response.json({ error: "Não autorizado." }, { status: 401, headers: { "Cache-Control": "no-store" } });
    }
    return Response.json({ deleted: await deleteExpired() }, { headers: { "Cache-Control": "no-store" } });
  };
}

const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
const safeResult = (value: unknown): PublicSearchResult | null => {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const body = value as Record<string, unknown>;
  if (!(body.status === "matches" || body.status === "no_results" || body.status === "ambiguous") || !Array.isArray(body.results)) return null;
  if (body.status !== "matches") return { status: body.status, results: [] };
  if (body.results.some((item) => !item || typeof item !== "object" || Array.isArray(item) || typeof (item as Record<string, unknown>).asset_id !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test((item as Record<string, string>).asset_id))) return null;
  const results = [...new Map((body.results as SearchMatch[]).map((item) => [item.asset_id, item])).values()];
  return results.length ? { status: "matches", results } : { status: "no_results", results: [] };
};

export function createPublicSearchHandlers(store: PublicSearchStore, provider: FaceSearchProvider, noticeVersion: string, rateLimiter: SearchRateLimiter, settings: { isProduction?: boolean; trustedClientIpHeader?: string } = {}) {
  return {
    NOTICE: async () => json({ version: noticeVersion, text: SEARCH_NOTICE }),
    POST: async (request: Request, publicId: string) => {
      const trustedHeader = (settings.trustedClientIpHeader ?? process.env.FOTU_TRUSTED_CLIENT_IP_HEADER)?.toLowerCase();
      const production = settings.isProduction ?? process.env.NODE_ENV === "production";
      if (production && trustedHeader !== "x-real-ip") return json({ error: "Serviço temporariamente indisponível." }, 503);
      const clientIp = trustedHeader === "x-real-ip" ? request.headers.get("x-real-ip")?.trim() : "local";
      if (!clientIp) return json({ error: "Serviço temporariamente indisponível." }, 503);
      let limited: boolean;
      try { limited = await rateLimiter.allow([`selfie-search:client:${clientIp}`, `selfie-search:event:${clientIp}:${publicId}`]); }
      catch { return json({ error: "Serviço temporariamente indisponível." }, 503); }
      if (!limited) return json({ error: "Limite de pesquisas atingido." }, 429);
      let form: FormData;
      try {
        const parsed = await boundedFormData(request);
        if (parsed === "too-large") return json({ error: "Selfie demasiado grande." }, 413);
        form = parsed;
      } catch { return json({ error: "Pedido inválido." }, 400); }
      if (form.get("consent") !== "true" || form.get("consent_version") !== noticeVersion) return json({ error: "Consentimento explícito e aviso actualizado obrigatórios." }, 400);
      const requestId = form.get("request_id");
      if (typeof requestId !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(requestId)) return json({ error: "Pedido de pesquisa inválido." }, 400);
      const file = form.get("selfie");
      if (!(file instanceof File) || file.size < 1 || file.size > MAX_SELFIE_BYTES) return json({ error: "Selfie inválida." }, 400);
      const selfie = new Uint8Array(await file.arrayBuffer());
      if (!(await validateImage(file, selfie))) { selfie.fill(0); return json({ error: "Formato ou conteúdo de selfie inválido." }, 422); }
      try {
        const event = await store.event(publicId);
        if (!event) return json({ error: "Evento não encontrado." }, 404);
        // Persist consent before any biometric provider receives the selfie.
        const session = await store.createSession(event.id, noticeVersion, requestId);
        if (!session) return json({ error: "Pesquisa facial indisponível." }, 409);
        let result: PublicSearchResult;
        try {
          const raw = await provider.search(event.id, selfie, event.threshold);
          result = safeResult(raw) ?? { status: "no_results", results: [] };
        } catch {
          await store.deleteSession(session.id, event.id);
          return json({ error: "Pesquisa temporariamente indisponível." }, 503);
        }
        if (!(await store.finishSession(session.id, event.id, result))) {
          await store.deleteSession(session.id, event.id);
          return json({ error: "Autorização revogada ou sessão expirada." }, 409);
        }
        return json({ search_session_id: session.id, expires_in: SEARCH_RETENTION_SECONDS, ...result }, 201);
      } finally {
        selfie.fill(0);
      }
    },
    GET: async (_request: Request, publicId: string, sessionId: string) => {
      const event = await store.event(publicId);
      if (!event) return json({ error: "Evento não encontrado." }, 404);
      const result = await store.readSession(sessionId, event.id);
      return result ? json(result) : json({ error: "Sessão expirada ou inexistente." }, 404);
    },
    DELETE: async (_request: Request, publicId: string, sessionId: string) => {
      const event = await store.event(publicId);
      if (!event) return json({ error: "Evento não encontrado." }, 404);
      const deleted = await store.deleteSession(sessionId, event.id);
      return deleted ? json({ deleted: true }) : json({ error: "Sessão expirada ou inexistente." }, 404);
    },
    CANCEL: async (request: Request, publicId: string) => {
      let body: unknown;
      try { body = await request.json(); } catch { return json({ error: "Pedido inválido." }, 400); }
      const requestId = body && typeof body === "object" ? (body as Record<string, unknown>).request_id : null;
      if (typeof requestId !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(requestId)) return json({ error: "Pedido inválido." }, 400);
      await store.cancelRequest(publicId, requestId);
      return json({ cancelled: true }, 202);
    },
  };
}
