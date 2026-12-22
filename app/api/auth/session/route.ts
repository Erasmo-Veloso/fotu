import { createSessionLookupHandler } from "@/lib/auth/handlers";
import { getCurrentAccount } from "@/lib/auth/session";
export const dynamic = "force-dynamic";
export const GET = createSessionLookupHandler(getCurrentAccount);
