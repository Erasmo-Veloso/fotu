import { createAssetCleanupHandler } from "@/lib/assets/cleanup";
import { s3ObjectInspector } from "@/lib/assets/s3";
import { assetStore } from "@/lib/assets/store";

export const dynamic = "force-dynamic";
const handler = createAssetCleanupHandler(assetStore, s3ObjectInspector, process.env.ASSET_CLEANUP_SECRET);
export const POST = handler;
