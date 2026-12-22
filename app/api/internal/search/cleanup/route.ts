import { createSearchCleanupHandler } from "@/lib/search/handlers";
import { deleteExpiredSearchSessions } from "@/lib/search/store";

export const dynamic = "force-dynamic";
export const POST = createSearchCleanupHandler(deleteExpiredSearchSessions, process.env.SEARCH_CLEANUP_SECRET);
