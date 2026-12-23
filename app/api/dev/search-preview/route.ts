import { SEARCH_NOTICE_VERSION } from "@/lib/search/handlers";

export const dynamic = "force-dynamic";
export async function GET() {
  if (process.env.NODE_ENV !== "development") return new Response(null, { status: 404 });
  return Response.json({ text: "Simulação local. Nenhum rosto será comparado.", version: SEARCH_NOTICE_VERSION });
}
export async function POST(request: Request) {
  if (process.env.NODE_ENV !== "development") return new Response(null, { status: 404 });
  const form = await request.formData();
  if (form.get("consent") !== "true" || !(form.get("selfie") instanceof File)) {
    return Response.json({ error: "Seleccione uma imagem de teste." }, { status: 400 });
  }
  return Response.json({ search_session_id: "preview", status: "matches", results: [{ asset_id: "preview" }] });
}
