export type JobStatus = "queued" | "running" | "succeeded" | "failed";
export type JobProgress = { public_id: string; asset_public_id: string; purpose: string; status: JobStatus; attempts: number; max_attempts: number; available_at: string; last_error: string | null; created_at: string; updated_at: string; completed_at: string | null };
export type JobStore = {
  create(accountId: string, eventPublicId: string, assetPublicId: string, purpose: string): Promise<JobProgress | null>;
  list(accountId: string, eventPublicId: string): Promise<JobProgress[] | null>;
};
const json = (body: unknown, status = 200) => Response.json(body, { status });
const purposePattern = /^[a-z][a-z0-9_]{0,63}$/;

export function createJobHandlers(getAccount: () => Promise<{ id: string } | null>, store: JobStore) {
  return {
    POST: async (request: Request, eventPublicId: string, assetPublicId: string) => {
      const account = await getAccount(); if (!account) return json({ error: "Não autenticado." }, 401);
      let raw: unknown; try { raw = await request.json(); } catch { return json({ error: "Dados inválidos." }, 400); }
      const purpose = raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as Record<string, unknown>).purpose : null;
      if (typeof purpose !== "string" || !purposePattern.test(purpose)) return json({ error: "Finalidade inválida." }, 400);
      const job = await store.create(account.id, eventPublicId, assetPublicId, purpose);
      return job ? json({ job }, 200) : json({ error: "Evento ou asset não encontrado, ou asset ainda não carregado." }, 404);
    },
    GET: async (eventPublicId: string) => {
      const account = await getAccount(); if (!account) return json({ error: "Não autenticado." }, 401);
      const jobs = await store.list(account.id, eventPublicId);
      return jobs ? json({ jobs }) : json({ error: "Evento não encontrado." }, 404);
    },
  };
}
