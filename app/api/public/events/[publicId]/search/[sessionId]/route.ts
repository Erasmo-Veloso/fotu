import { createPublicSearchHandlers, SEARCH_NOTICE_VERSION } from "@/lib/search/handlers";
import { publicSearchStore } from "@/lib/search/store";
import { getLoginRateLimiter } from "@/lib/auth/rate-limit";

export const dynamic = "force-dynamic";
const unusedProvider = { async search() { throw new Error("Search is only accepted on the collection endpoint"); } };
const handlers = createPublicSearchHandlers(publicSearchStore, unusedProvider, SEARCH_NOTICE_VERSION, getLoginRateLimiter());
type Context = { params: Promise<{ publicId: string; sessionId: string }> };
export async function GET(request: Request, context: Context) {
  const { publicId, sessionId } = await context.params;
  return handlers.GET(request, publicId, sessionId);
}
export async function DELETE(request: Request, context: Context) {
  const { publicId, sessionId } = await context.params;
  return handlers.DELETE(request, publicId, sessionId);
}
