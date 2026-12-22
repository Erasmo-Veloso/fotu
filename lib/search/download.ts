export type DownloadStore = { findAuthorizedAsset(eventPublicId: string, sessionId: string, assetPublicId: string): Promise<string | null> };
export function createDownloadHandler(store: DownloadStore, sign: (key: string, lifetime: number) => Promise<string>) {
  return async (eventId: string, assetId: string, sessionId: string | null): Promise<Response> => {
    const headers = { "Cache-Control": "no-store" };
    if (!sessionId) return Response.json({ error: "Sessão necessária." }, { status: 401, headers });
    const key = await store.findAuthorizedAsset(eventId, sessionId, assetId);
    if (!key) return Response.json({ error: "Fotografia indisponível ou sessão expirada." }, { status: 404, headers });
    return Response.json({ url: await sign(key, 60), expires_in: 60 }, { headers });
  };
}
