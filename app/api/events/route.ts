import { getCurrentAccount } from "@/lib/auth/session";
import { createEventCollectionHandlers } from "@/lib/events/handlers";
import { eventStore } from "@/lib/events/store";

export const dynamic = "force-dynamic";
const handlers = createEventCollectionHandlers(getCurrentAccount, eventStore);
export const GET = handlers.GET;
export const POST = handlers.POST;
