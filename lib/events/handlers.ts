export type EventStatus = "draft" | "published" | "archived";
export type EventRecord = { public_id: string; title: string; description: string; status: EventStatus; starts_at: string | null; ends_at: string | null; created_at: string; updated_at: string };
export type EventInput = { title?: string; description?: string; status?: EventStatus; starts_at?: string | null; ends_at?: string | null };
export type EventStore = {
  list(accountId: string): Promise<EventRecord[]>;
  create(accountId: string, input: EventInput): Promise<EventRecord>;
  find(accountId: string, publicId: string): Promise<EventRecord | null>;
  update(accountId: string, publicId: string, input: EventInput): Promise<EventRecord | null>;
};

const statuses = new Set<EventStatus>(["draft", "published", "archived"]);
function parseInput(value: unknown, creating: boolean): EventInput | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const body = value as Record<string, unknown>;
  const allowed = new Set(["title", "description", "status", "starts_at", "ends_at"]);
  if (Object.keys(body).some((key) => !allowed.has(key)) || (creating && (typeof body.title !== "string" || !body.title.trim()))) return null;
  const input: EventInput = {};
  if ("title" in body) { if (typeof body.title !== "string" || !body.title.trim() || body.title.trim().length > 160) return null; input.title = body.title.trim(); }
  if ("description" in body) { if (typeof body.description !== "string" || body.description.length > 5000) return null; input.description = body.description; }
  if ("status" in body) { if (typeof body.status !== "string" || !statuses.has(body.status as EventStatus)) return null; input.status = body.status as EventStatus; }
  for (const key of ["starts_at", "ends_at"] as const) {
    if (key in body) { const date = body[key]; if (date !== null && (typeof date !== "string" || !Number.isFinite(Date.parse(date)))) return null; input[key] = date === null ? null : new Date(date as string).toISOString(); }
  }
  const start = input.starts_at === undefined ? undefined : input.starts_at;
  const end = input.ends_at === undefined ? undefined : input.ends_at;
  if (start && end && Date.parse(end) < Date.parse(start)) return null;
  return input;
}
const json = (body: unknown, status = 200) => Response.json(body, { status });
export function createEventCollectionHandlers(getAccount: () => Promise<{ id: string } | null>, store: EventStore) {
  return {
    GET: async () => { const account = await getAccount(); if (!account) return json({ error: "Não autenticado." }, 401); return json({ events: await store.list(account.id) }); },
    POST: async (request: Request) => {
      const account = await getAccount(); if (!account) return json({ error: "Não autenticado." }, 401);
      let raw: unknown; try { raw = await request.json(); } catch { return json({ error: "Dados inválidos." }, 400); }
      const input = parseInput(raw, true); if (!input) return json({ error: "Dados inválidos." }, 400);
      return json({ event: await store.create(account.id, input) }, 201);
    },
  };
}
export function createEventItemHandlers(getAccount: () => Promise<{ id: string } | null>, store: EventStore) {
  return {
    GET: async (_request: Request, publicId: string) => { const account = await getAccount(); if (!account) return json({ error: "Não autenticado." }, 401); const event = await store.find(account.id, publicId); return event ? json({ event }) : json({ error: "Evento não encontrado." }, 404); },
    PATCH: async (request: Request, publicId: string) => {
      const account = await getAccount(); if (!account) return json({ error: "Não autenticado." }, 401);
      let raw: unknown; try { raw = await request.json(); } catch { return json({ error: "Dados inválidos." }, 400); }
      const input = parseInput(raw, false); if (!input || Object.keys(input).length === 0) return json({ error: "Dados inválidos." }, 400);
      const current = await store.find(account.id, publicId);
      if (!current) return json({ error: "Evento não encontrado." }, 404);
      const startsAt = input.starts_at === undefined ? current.starts_at : input.starts_at;
      const endsAt = input.ends_at === undefined ? current.ends_at : input.ends_at;
      if (startsAt && endsAt && Date.parse(endsAt) < Date.parse(startsAt)) return json({ error: "Intervalo de datas inválido." }, 400);
      const event = await store.update(account.id, publicId, input);
      if (event) return json({ event });
      return await store.find(account.id, publicId)
        ? json({ error: "Intervalo de datas inválido." }, 400)
        : json({ error: "Evento não encontrado." }, 404);
    },
  };
}
