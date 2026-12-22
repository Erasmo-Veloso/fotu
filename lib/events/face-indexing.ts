export type FaceIndexingAuthorization = {
  enabled: boolean;
  biometric_processing_authorized: boolean;
  notice_version: string;
  organizer_approved: boolean;
};

export type FaceIndexingProducerStore = {
  configureAndEnqueue(
    accountId: string,
    eventPublicId: string,
    authorization: FaceIndexingAuthorization,
  ): Promise<{ enabled: boolean; jobsEnqueued: number } | null>;
};

const json = (body: unknown, status = 200) => Response.json(body, { status });

function parseAuthorization(value: unknown): FaceIndexingAuthorization | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const body = value as Record<string, unknown>;
  const fields = ["enabled", "biometric_processing_authorized", "notice_version", "organizer_approved"];
  if (Object.keys(body).some((field) => !fields.includes(field))) return null;
  if (typeof body.enabled !== "boolean") return null;
  if (body.enabled === false) {
    if (Object.keys(body).length !== 1) return null;
    return {
      enabled: false,
      biometric_processing_authorized: false,
      notice_version: "",
      organizer_approved: false,
    };
  }
  if (
    body.biometric_processing_authorized !== true ||
    body.organizer_approved !== true ||
    typeof body.notice_version !== "string" ||
    !/^[A-Za-z0-9][A-Za-z0-9._:-]{0,119}$/.test(body.notice_version)
  ) return null;
  return {
    enabled: true,
    biometric_processing_authorized: true,
    notice_version: body.notice_version,
    organizer_approved: true,
  };
}

export function createFaceIndexingProducerHandlers(
  getAccount: () => Promise<{ id: string } | null>,
  store: FaceIndexingProducerStore,
) {
  return {
    PUT: async (request: Request, eventPublicId: string) => {
      const account = await getAccount();
      if (!account) return json({ error: "Não autenticado." }, 401);
      let raw: unknown;
      try { raw = await request.json(); } catch { return json({ error: "Dados inválidos." }, 400); }
      const authorization = parseAuthorization(raw);
      if (!authorization) return json({ error: "Autorização biométrica inválida." }, 400);
      const result = await store.configureAndEnqueue(account.id, eventPublicId, authorization);
      if (!result) return json({ error: "Evento não encontrado." }, 404);
      return json({ face_indexing_enabled: result.enabled, jobs_enqueued: result.jobsEnqueued });
    },
  };
}
