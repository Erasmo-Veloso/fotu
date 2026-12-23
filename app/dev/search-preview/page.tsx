import { notFound } from "next/navigation";
import Gallery from "@/app/evento/[publicId]/gallery";

export default function SearchPreview() {
  if (process.env.NODE_ENV !== "development") notFound();
  return <main className="site-shell"><p className="eyebrow">Desenvolvimento</p>
    <h1>Simulação da pesquisa</h1><p>Este teste usa resultados fixos e não compara rostos.</p>
    <Gallery publicId="preview" preview />
  </main>;
}
