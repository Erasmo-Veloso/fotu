import { getCurrentAccount } from "@/lib/auth/session";
import { createEventItemHandlers } from "@/lib/events/handlers";
import { eventStore } from "@/lib/events/store";

export const dynamic = "force-dynamic";
const handlers = createEventItemHandlers(getCurrentAccount, eventStore);
type Context = { params: Promise<{ publicId: string }> };
export async function GET(request: Request, context: Context) { return handlers.GET(request, (await context.params).publicId); }
export async function PATCH(request: Request, context: Context) { return handlers.PATCH(request, (await context.params).publicId); }
