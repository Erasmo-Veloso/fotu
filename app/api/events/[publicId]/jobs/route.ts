import { getCurrentAccount } from "@/lib/auth/session";
import { createJobHandlers } from "@/lib/jobs/handlers";
import { jobStore } from "@/lib/jobs/store";

export const dynamic = "force-dynamic";
const handlers = createJobHandlers(getCurrentAccount, jobStore);
type Context = { params: Promise<{ publicId: string }> };
export async function GET(_request: Request, context: Context) {
  return handlers.GET((await context.params).publicId);
}
