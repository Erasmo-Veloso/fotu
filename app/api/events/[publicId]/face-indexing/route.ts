import { getCurrentAccount } from "@/lib/auth/session";
import { createFaceIndexingProducerHandlers } from "@/lib/events/face-indexing";
import { faceIndexingProducerStore } from "@/lib/events/face-indexing-store";

export const dynamic = "force-dynamic";
const handlers = createFaceIndexingProducerHandlers(getCurrentAccount, faceIndexingProducerStore);
type Context = { params: Promise<{ publicId: string }> };
export async function PUT(request: Request, context: Context) {
  return handlers.PUT(request, (await context.params).publicId);
}
