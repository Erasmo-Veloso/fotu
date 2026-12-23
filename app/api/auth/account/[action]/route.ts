import { accountAction } from "@/lib/auth/account-handler";

export async function POST(request: Request, context: { params: Promise<{ action: string }> }) {
  return accountAction(request, (await context.params).action);
}
