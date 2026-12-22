import Link from "next/link";
import Image from "next/image";

const steps = [
  ["01", "Crie o evento", "Importe as fotografias e deixe a Fotu organizar o trabalho."],
  ["02", "Tire uma selfie", "O seu rosto encontra os grupos de fotografias compatíveis."],
  ["03", "Encontre-se", "Veja e descarregue as suas fotografias, sem procurar uma a uma."],
];

export default function Home() {
  return (
    <main className="site-shell">
      <nav className="nav" aria-label="Navegação principal">
        <Link className="brand" href="/" aria-label="Fotu, início">
          <Image className="brand-logo" src="/brand/fotu-logo.svg" alt="Fotu" width={142} height={38} priority />
        </Link>
        <span className="nav-note">Find yourself.</span>
      </nav>

      <section className="hero" aria-labelledby="hero-title">
        <div className="hero-copy">
          <p className="eyebrow">Fotografias de eventos, reencontradas</p>
          <h1 id="hero-title">A sua melhor fotografia está mais perto do que pensa.</h1>
          <p className="hero-description">
            Uma selfie. Segundos de espera. Todas as fotografias em que aparece —
            organizadas para si.
          </p>
          <div className="hero-actions">
            <a className="button button-primary" href="#como-funciona">Como funciona <span aria-hidden="true">↓</span></a>
            <span className="trust-note">Feito para momentos que merecem ser recordados.</span>
          </div>
        </div>

        <div className="hero-visual" aria-label="Pré-visualização de fotografias organizadas pela Fotu">
          <div className="photo photo-back" />
          <div className="photo photo-front">
            <div className="photo-label">encontrámos<br /><strong>o seu momento</strong></div>
            <div className="photo-sun" />
            <div className="photo-person" />
          </div>
          <span className="floating-pill">✦ 24 fotografias suas</span>
        </div>
      </section>

      <section className="process" id="como-funciona" aria-labelledby="process-title">
        <div className="section-heading">
          <p className="eyebrow">Simples por design</p>
          <h2 id="process-title">Do evento à sua galeria.</h2>
        </div>
        <div className="steps">
          {steps.map(([number, title, description]) => (
            <article className="step" key={number}>
              <span className="step-number">{number}</span>
              <h3>{title}</h3>
              <p>{description}</p>
            </article>
          ))}
        </div>
      </section>
    </main>
  );
}
