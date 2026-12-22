import { createPublicSearchHandlers, SEARCH_NOTICE_VERSION } from "@/lib/search/handlers";
import { publicSearchStore } from "@/lib/search/store";
import { getLoginRateLimiter } from "@/lib/auth/rate-limit";

export const dynamic = "force-dynamic";
const provider = {
  async search(eventId: string, selfie: Uint8Array, threshold: number) {
    const endpoint = process.env.FOTU_FACE_SEARCH_URL;
    const token = process.env.FOTU_FACE_SEARCH_TOKEN;
    if (!endpoint || !token) throw new Error("Face search worker is not configured");
    const response = await fetch(new URL("/v1/search", endpoint), {
      method: "POST",
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
      body: JSON.stringify({ event_id: eventId, image_base64: Buffer.from(selfie).toString("base64"), threshold }),
      cache: "no-store",
      signal: AbortSignal.timeout(30_000),
    });
    if (!response.ok) throw new Error("Search worker failed");
    return response.json();
  },
};
const handlers = createPublicSearchHandlers(publicSearchStore, provider, SEARCH_NOTICE_VERSION, getLoginRateLimiter());
type Context = { params: Promise<{ publicId: string }> };
export async function GET() { return handlers.NOTICE(); }
export async function POST(request: Request, context: Context) {
  return handlers.POST(request, (await context.params).publicId);
}
export async function DELETE(request: Request, context: Context) {
  const sessionId = /^Bearer ([0-9a-f-]{36})$/i.exec(request.headers.get("authorization") ?? "")?.[1];
  if (!sessionId) return Response.json({ error: "Sessão necessária." }, { status: 401, headers: { "Cache-Control": "no-store" } });
  const { publicId } = await context.params;
  return handlers.DELETE(request, publicId, sessionId);
}
