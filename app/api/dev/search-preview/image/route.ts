export async function GET() {
  if (process.env.NODE_ENV !== "development") return new Response(null, { status: 404 });
  return Response.json({ url: "/brand/fotu-icon.svg" });
}
