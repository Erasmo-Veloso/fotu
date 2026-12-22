import { randomUUID } from "node:crypto";

export const MAX_ASSET_SIZE_BYTES = 10 * 1024 * 1024;
const IMAGE_TYPES: Record<string, string> = {
  ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png", ".webp": "image/webp", ".gif": "image/gif",
};
export type AssetStore = {
  ownsEvent(accountId: string, eventPublicId: string): Promise<{ id: string } | null>;
  create(input: { accountId: string; eventId: string; objectKey: string; contentType: string; sizeBytes: number }): Promise<{ publicId: string }>;
};
export type UploadSigner = { signPut(input: { key: string; contentType: string; sizeBytes: number }): Promise<string> };
type Account = { id: string } | null;

export function createUploadUrlHandler(getAccount: () => Promise<Account>, store: AssetStore, signer: UploadSigner) {
  return async function POST(request: Request, eventPublicId: string): Promise<Response> {
    const account = await getAccount();
    if (!account) return Response.json({ error: "Autenticação necessária." }, { status: 401 });
    let body: unknown;
    try { body = await request.json(); } catch { return Response.json({ error: "Pedido inválido." }, { status: 400 }); }
    if (!body || typeof body !== "object" || Array.isArray(body)) return Response.json({ error: "Pedido inválido." }, { status: 400 });
    const { filename, content_type: contentType, size_bytes: sizeBytes } = body as Record<string, unknown>;
    if (typeof filename !== "string" || filename.length > 255 || filename.includes("/") || filename.includes("\\") || typeof contentType !== "string" || !Number.isSafeInteger(sizeBytes) || (sizeBytes as number) < 1 || (sizeBytes as number) > MAX_ASSET_SIZE_BYTES) {
      return Response.json({ error: "Tipo de ficheiro ou tamanho inválido." }, { status: 400 });
    }
    const extension = filename.slice(filename.lastIndexOf(".")).toLowerCase();
    if (!extension || IMAGE_TYPES[extension] !== contentType) return Response.json({ error: "Tipo de ficheiro ou tamanho inválido." }, { status: 400 });
    const event = await store.ownsEvent(account.id, eventPublicId);
    if (!event) return Response.json({ error: "Evento não encontrado." }, { status: 404 });
    const key = `events/${event.id}/${randomUUID()}${extension}`;
    const asset = await store.create({ accountId: account.id, eventId: event.id, objectKey: key, contentType, sizeBytes: sizeBytes as number });
    const uploadUrl = await signer.signPut({ key, contentType, sizeBytes: sizeBytes as number });
    return Response.json({ asset_id: asset.publicId, upload_url: uploadUrl, method: "PUT", headers: { "Content-Type": contentType }, expires_in: 300 }, { status: 201 });
  };
}
