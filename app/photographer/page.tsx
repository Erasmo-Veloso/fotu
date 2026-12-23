import { getCurrentAccount } from "@/lib/auth/session";
import { eventStore } from "@/lib/events/store";
import { redirect } from "next/navigation";
import EventOverview from "./event-overview";

export default async function PhotographerPage() {
  const account = await getCurrentAccount();
  if (!account) redirect("/login");
  const events = await eventStore.list(account.id);
  return <EventOverview events={JSON.parse(JSON.stringify(events))} overview />;
}
