export async function cancelSearchRequest(
  publicId: string,
  requestId: string,
  send: typeof fetch = fetch,
): Promise<void> {
  const response = await send(`/api/public/events/${publicId}/search`, {
    method: "DELETE",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ request_id: requestId }),
    cache: "no-store",
  });
  if (!response.ok) throw new Error("Search request revocation was not confirmed");
}
