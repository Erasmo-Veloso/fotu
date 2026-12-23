import { randomUUID } from "node:crypto";
import { MAX_PHOTO_BYTES } from "../uploads/limits";
import { IMAGE_TYPES, needsImagePreview } from "../uploads/formats";
export { IMAGE_TYPES } from "../uploads/formats";

export const MAX_ASSET_SIZE_BYTES = MAX_PHOTO_BYTES;
export function uploadPostConditions(contentType: string): Array<["content-length-range", number, number] | ["eq", string, string]> {
  return [["content-length-range", 1, MAX_ASSET_SIZE_BYTES], ["eq", "$Content-Type", contentType]];
}
export class InvalidPreviewImage extends Error {}
export type AssetStore = {
  ownsEvent(accountId: string, eventPublicId: string): Promise<{ id: string } | null>;
  create(input: { accountId: string; eventId: string; objectKey: string; stagingKey: string; contentType: string; sizeBytes: number }): Promise<{ publicId: string }>;
  findForCompletion(accountId: string, eventPublicId: string, assetPublicId: string): Promise<{ id: string; objectKey: string; stagingKey: string; contentType: string; status: "pending" | "uploaded" | "rejected" | "cleaning" } | null>;
  setStatus(assetId: string, status: "uploaded" | "rejected", verifiedSizeBytes?: number): Promise<void>;
  claimExpiredPending(): Promise<Array<{ id: string; stagingKey: string }>>;
  finishCleanup(assetId: string): Promise<void>;
};
export type UploadSigner = { signPost(input: { key: string; contentType: string }): Promise<{ url: string; fields: Record<string, string> }> };
export type ObjectInspector = {
  inspect(key: string): Promise<{ sizeBytes: number; prefix: Uint8Array; etag?: string } | null>;
  finalize(stagingKey: string, objectKey: string, etag?: string): Promise<void>;
  delete(key: string): Promise<void>;
  preparePreview?(sourceKey: string, objectKey: string, etag: string | undefined, contentType: string): Promise<void>;
};
type Account = { id: string } | null;

export function detectImageType(bytes: Uint8Array): string | null {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  if (bytes.length >= 8 && [137, 80, 78, 71, 13, 10, 26, 10].every((value, index) => bytes[index] === value)) return "image/png";
  if (bytes.length >= 6 && (new TextDecoder().decode(bytes.subarray(0, 6)) === "GIF87a" || new TextDecoder().decode(bytes.subarray(0, 6)) === "GIF89a")) return "image/gif";
  if (bytes.length >= 12 && new TextDecoder().decode(bytes.subarray(0, 4)) === "RIFF" && new TextDecoder().decode(bytes.subarray(8, 12)) === "WEBP") return "image/webp";
  return null;
}

export function matchesImageType(bytes: Uint8Array, contentType: string): boolean {
  if (!needsImagePreview(contentType)) return detectImageType(bytes) === contentType;
  const ascii = (start: number, end: number) => new TextDecoder().decode(bytes.subarray(start, end));
  if (contentType === "image/heic" || contentType === "image/heif") {
    return bytes.length >= 12 && ascii(4, 8) === "ftyp" &&
      ["heic", "heix", "hevc", "hevx", "mif1", "msf1"].includes(ascii(8, 12));
  }
  if (contentType === "image/x-canon-cr3") return bytes.length >= 12 && ascii(4, 8) === "ftyp" && ascii(8, 12) === "crx ";
  return bytes.length >= 4 && (
    [0x49, 0x49, 0x2a, 0].every((v, i) => bytes[i] === v) ||
    [0x4d, 0x4d, 0, 0x2a].every((v, i) => bytes[i] === v)
  );
}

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
    const stagingKey = `staging/${event.id}/${randomUUID()}${extension}`;
    const asset = await store.create({ accountId: account.id, eventId: event.id, objectKey: key, stagingKey, contentType, sizeBytes: sizeBytes as number });
    const upload = await signer.signPost({ key: stagingKey, contentType });
    return Response.json({ asset_id: asset.publicId, upload_url: upload.url, method: "POST", fields: upload.fields, expires_in: 300 }, { status: 201 });
  };
}

export function createCompleteUploadHandler(getAccount: () => Promise<Account>, store: AssetStore, inspector: ObjectInspector) {
  return async function POST(_request: Request, eventPublicId: string, assetPublicId: string): Promise<Response> {
    const account = await getAccount();
    if (!account) return Response.json({ error: "Autenticação necessária." }, { status: 401 });
    const asset = await store.findForCompletion(account.id, eventPublicId, assetPublicId);
    if (!asset) return Response.json({ error: "Asset não encontrado." }, { status: 404 });
    if (asset.status === "uploaded") return Response.json({ status: "uploaded" });
    if (asset.status === "rejected") return Response.json({ error: "Upload inválido." }, { status: 422 });
    if (asset.status === "cleaning") return Response.json({ error: "Upload expirado." }, { status: 409 });
    const stagingObject = await inspector.inspect(asset.stagingKey);
    const object = stagingObject ?? await inspector.inspect(asset.objectKey);
    const valid = object !== null && object.sizeBytes >= 1 && object.sizeBytes <= MAX_ASSET_SIZE_BYTES && matchesImageType(object.prefix, asset.contentType) && (!stagingObject || typeof stagingObject.etag === "string");
    if (!valid) {
      if (object) await inspector.delete(stagingObject ? asset.stagingKey : asset.objectKey);
      await store.setStatus(asset.id, "rejected");
      return Response.json({ error: "Upload inválido." }, { status: 422 });
    }
    if (needsImagePreview(asset.contentType)) {
      if (!inspector.preparePreview) throw new Error("Conversão de imagem indisponível.");
      try {
        await inspector.preparePreview(stagingObject ? asset.stagingKey : asset.objectKey, asset.objectKey, object.etag, asset.contentType);
      } catch (error) {
        if (!(error instanceof InvalidPreviewImage)) throw error;
        await inspector.delete(stagingObject ? asset.stagingKey : asset.objectKey);
        await store.setStatus(asset.id, "rejected");
        return Response.json({ error: "Não foi possível descodificar esta imagem HEIC/RAW." }, { status: 422 });
      }
    }
    if (stagingObject) await inspector.finalize(asset.stagingKey, asset.objectKey, stagingObject.etag);
    await store.setStatus(asset.id, "uploaded", object.sizeBytes);
    return Response.json({ status: "uploaded" });
  };
}
