import { getCurrentAccount } from "@/lib/auth/session";
import { createCompleteUploadHandler } from "@/lib/assets/handlers";
import { assetStore } from "@/lib/assets/store";
import { s3ObjectInspector } from "@/lib/assets/s3";

export const dynamic = "force-dynamic";
const handler = createCompleteUploadHandler(getCurrentAccount, assetStore, s3ObjectInspector);
type Context = { params: Promise<{ publicId: string; assetId: string }> };
export async function POST(request: Request, context: Context) {
  const { publicId, assetId } = await context.params;
  return handler(request, publicId, assetId);
}
