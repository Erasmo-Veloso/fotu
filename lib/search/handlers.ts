import { timingSafeEqual } from "node:crypto";
import { detectImageType } from "@/lib/assets/handlers";

export const MAX_SELFIE_BYTES = 10 * 1024 * 1024;
export const SEARCH_RETENTION_SECONDS = 15 * 60;
export type SearchMatch = { asset_id: string };
export type PublicSearchResult = { status: "matches" | "no_results" | "ambiguous"; results: SearchMatch[] };
export type PublicSearchStore = {
  event(publicId: string): Promise<{ id: string; threshold: number } | null>;
  createSession(eventId: string, noticeVersion: string): Promise<{ id: string } | null>;
  finishSession(sessionId: string, eventId: string, result: PublicSearchResult): Promise<boolean>;
  readSession(sessionId: string, eventId: string): Promise<PublicSearchResult | null>;
  deleteSession(sessionId: string, eventId: string): Promise<boolean>;
};
export type FaceSearchProvider = { search(eventId: string, selfie: Uint8Array, threshold: number): Promise<PublicSearchResult> };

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
  if (body.results.some((item) => !item || typeof item !== "object" || Array.isArray(item) || typeof (item as Record<string, unknown>).asset_id !== "string")) return null;
  return { status: body.status, results: [...new Map((body.results as SearchMatch[]).map((item) => [item.asset_id, item])).values()] };
};

export function createPublicSearchHandlers(store: PublicSearchStore, provider: FaceSearchProvider, noticeVersion: string) {
  return {
    POST: async (request: Request, publicId: string) => {
      let form: FormData;
      try { form = await request.formData(); } catch { return json({ error: "Pedido inválido." }, 400); }
      if (form.get("consent") !== "true") return json({ error: "Consentimento explícito obrigatório." }, 400);
      const file = form.get("selfie");
      if (!(file instanceof File) || file.size < 1 || file.size > MAX_SELFIE_BYTES) return json({ error: "Selfie inválida." }, 400);
      const selfie = new Uint8Array(await file.arrayBuffer());
      if (detectImageType(selfie) !== file.type) return json({ error: "Formato de selfie inválido." }, 422);
      const event = await store.event(publicId);
      if (!event) return json({ error: "Evento não encontrado." }, 404);
      // Persist consent before any biometric provider receives the selfie.
      const session = await store.createSession(event.id, noticeVersion);
      if (!session) return json({ error: "Pesquisa facial indisponível." }, 409);
      let result: PublicSearchResult;
      try {
        const raw = await provider.search(event.id, selfie, event.threshold);
        result = safeResult(raw) ?? { status: "no_results", results: [] };
      } catch {
        await store.deleteSession(session.id, event.id);
        return json({ error: "Pesquisa temporariamente indisponível." }, 503);
      } finally { selfie.fill(0); }
      if (!(await store.finishSession(session.id, event.id, result))) return json({ error: "Sessão expirada." }, 410);
      return json({ search_session_id: session.id, expires_in: SEARCH_RETENTION_SECONDS, ...result }, 201);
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
  };
}
