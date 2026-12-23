import { redirect } from "next/navigation";
import { getCurrentAccount } from "@/lib/auth/session";
import StudioShell from "./studio-shell";
import "./studio.css";

export const dynamic = "force-dynamic";

export default async function PhotographerLayout({ children }: { children: React.ReactNode }) {
  const account = await getCurrentAccount();
  if (!account) redirect("/login");
  return <StudioShell email={account.email}>{children}</StudioShell>;
}
