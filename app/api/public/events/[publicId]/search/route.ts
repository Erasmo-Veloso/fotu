import { createPublicSearchHandlers } from "@/lib/search/handlers";
import { publicSearchStore } from "@/lib/search/store";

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
const handlers = createPublicSearchHandlers(publicSearchStore, provider, process.env.FACE_SEARCH_NOTICE_VERSION ?? "selfie-search-v1");
type Context = { params: Promise<{ publicId: string }> };
export async function POST(request: Request, context: Context) {
  return handlers.POST(request, (await context.params).publicId);
}
