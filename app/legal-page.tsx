import Link from "next/link";
import Image from "next/image";

export type LegalSection = { title: string; paragraphs: string[]; bullets?: string[] };

export default function LegalPage({ title, intro, updated, sections }: {
  title: string; intro: string; updated: string; sections: LegalSection[];
}) {
  return <main className="legal-shell">
    <nav className="legal-nav" aria-label="Navegação">
      <Link href="/" aria-label="Fotu, início"><Image src="/brand/fotu-logo.svg" alt="Fotu" width={142} height={38} priority /></Link>
      <Link href="/">Voltar ao Fotu</Link>
    </nav>
    <article className="legal-document">
      <p className="eyebrow">Fotu</p>
      <h1>{title}</h1>
      <p className="legal-intro">{intro}</p>
      <p className="legal-updated">Última actualização: {updated}</p>
      {sections.map(section => <section key={section.title}>
        <h2>{section.title}</h2>
        {section.paragraphs.map((paragraph, index) => <p key={index}>{paragraph}</p>)}
        {section.bullets && <ul>{section.bullets.map(item => <li key={item}>{item}</li>)}</ul>}
      </section>)}
      <p className="legal-contact">Dúvidas ou pedidos: <a href="mailto:info@fotu.it.ao">info@fotu.it.ao</a></p>
    </article>
    <footer className="legal-footer"><Link href="/privacidade">Política de Privacidade</Link><Link href="/termos">Termos de Uso</Link><span>© Fotu</span></footer>
  </main>;
}
