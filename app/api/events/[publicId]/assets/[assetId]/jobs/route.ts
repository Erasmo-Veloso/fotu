import { getCurrentAccount } from "@/lib/auth/session";
import { createJobHandlers } from "@/lib/jobs/handlers";
import { jobStore } from "@/lib/jobs/store";

export const dynamic = "force-dynamic";
const handlers = createJobHandlers(getCurrentAccount, jobStore);
type Context = { params: Promise<{ publicId: string; assetId: string }> };
export async function POST(request: Request, context: Context) {
  const { publicId, assetId } = await context.params;
  return handlers.POST(request, publicId, assetId);
}
