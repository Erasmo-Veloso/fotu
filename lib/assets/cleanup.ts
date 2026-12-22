import { timingSafeEqual } from "node:crypto";
import type { AssetStore, ObjectInspector } from "./handlers";

type CleanupStore = Pick<AssetStore, "claimExpiredPending" | "finishCleanup">;
function authorized(request: Request, secret: string | undefined) {
  if (!secret) return false;
  const supplied = request.headers.get("authorization")?.replace(/^Bearer /, "");
  if (!supplied) return false;
  const expectedBytes = Buffer.from(secret);
  const suppliedBytes = Buffer.from(supplied);
  return expectedBytes.length === suppliedBytes.length && timingSafeEqual(expectedBytes, suppliedBytes);
}

export function createAssetCleanupHandler(store: CleanupStore, objects: Pick<ObjectInspector, "delete">, secret: string | undefined) {
  return async function POST(request: Request): Promise<Response> {
    if (!authorized(request, secret)) return Response.json({ error: "Não autorizado." }, { status: 401 });
    const expired = await store.claimExpiredPending();
    let cleaned = 0;
    let failures = 0;
    for (const asset of expired) {
      try {
        await objects.delete(asset.stagingKey);
        await store.finishCleanup(asset.id);
        cleaned++;
      } catch {
        failures++;
      }
    }
    if (failures > 0) return Response.json({ cleaned, failures }, { status: 500 });
    return Response.json({ cleaned });
  };
}
