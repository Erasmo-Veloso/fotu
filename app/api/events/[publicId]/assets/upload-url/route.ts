import { getCurrentAccount } from "@/lib/auth/session";
import { createUploadUrlHandler } from "@/lib/assets/handlers";
import { assetStore } from "@/lib/assets/store";
import { s3UploadSigner } from "@/lib/assets/s3";

export const dynamic = "force-dynamic";
const handler = createUploadUrlHandler(getCurrentAccount, assetStore, s3UploadSigner);
type Context = { params: Promise<{ publicId: string }> };
export async function POST(request: Request, context: Context) {
  return handler(request, (await context.params).publicId);
}
