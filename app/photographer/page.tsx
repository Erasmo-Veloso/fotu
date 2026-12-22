import { redirect } from "next/navigation";
import { resolvePhotographerAccess } from "@/lib/auth/handlers";
import { getCurrentAccount } from "@/lib/auth/session";
export const dynamic = "force-dynamic";
export default async function PhotographerPage() {
  const access = await resolvePhotographerAccess(getCurrentAccount);
  if (!access.authorized) redirect("/login");
  const { account } = access;
  return <main className="site-shell"><h1>Área do fotógrafo</h1><p>Sessão iniciada como {account.email}.</p><form action="/api/auth/logout" method="post"><button className="button button-primary">Terminar sessão</button></form></main>;
}
