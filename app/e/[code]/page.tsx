import { notFound, redirect } from "next/navigation";
import { eventIdFromShareCode } from "@/lib/events/share-link";

export default async function SharedEvent({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const id = eventIdFromShareCode(code);
  if (!id) notFound();
  redirect(`/evento/${id}`);
}
