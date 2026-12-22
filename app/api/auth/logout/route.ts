import { createLogoutHandler } from "@/lib/auth/handlers";
import { deleteCurrentSession } from "@/lib/auth/session";
export const POST = createLogoutHandler(deleteCurrentSession);
