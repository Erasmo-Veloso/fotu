import { getCurrentAccount } from "@/lib/auth/session";
import { assetStore } from "@/lib/assets/store";
import { s3UploadSigner } from "@/lib/assets/s3";

export const dynamic = "force-dynamic";
export async function POST(_request: Request, context: { params: Promise<{ publicId: string; assetId: string }> }) {
  const account = await getCurrentAccount();
  if (!account) return Response.json({ error: "Autenticação necessária." }, { status: 401 });
  const { publicId, assetId } = await context.params;
  if (![publicId, assetId].every(id => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id))) {
    return Response.json({ error: "Ficheiro não encontrado." }, { status: 404 });
  }
  const asset = await assetStore.findForCompletion(account.id, publicId, assetId);
  if (!asset) return Response.json({ error: "Ficheiro não encontrado." }, { status: 404 });
  if (asset.status === "uploaded") return Response.json({ status: "uploaded" });
  if (asset.status !== "pending") return Response.json({ error: "Carregamento expirado ou recusado." }, { status: 409 });
  const upload = await s3UploadSigner.signPut({ key: asset.stagingKey, contentType: asset.contentType });
  return Response.json({ status: "pending", upload_url: upload.url, method: "PUT", headers: { "content-type": asset.contentType } });
}
