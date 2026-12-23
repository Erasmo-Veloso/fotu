import { notFound, redirect } from "next/navigation";
import { getCurrentAccount } from "@/lib/auth/session";
import { pool } from "@/lib/auth/store";
import { eventStore } from "@/lib/events/store";
import EventWorkspace from "./workspace";

export default async function EventPage({ params }: { params: Promise<{ publicId: string }> }) {
  const account = await getCurrentAccount();
  if (!account) redirect("/login");
  const { publicId } = await params;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(publicId)) notFound();
  const event = await eventStore.find(account.id, publicId);
  if (!event) notFound();
  const flags = await pool.query("SELECT face_indexing_enabled, face_biometric_notice_version, public_gallery_enabled FROM events WHERE account_id = $1 AND public_id = $2", [account.id, publicId]);
  return <EventWorkspace initialEvent={JSON.parse(JSON.stringify(event))} initialEnabled={flags.rows[0]?.face_indexing_enabled ?? false} initialVersion={flags.rows[0]?.face_biometric_notice_version ?? ""} initialPublicGallery={flags.rows[0]?.public_gallery_enabled ?? false} />;
}
