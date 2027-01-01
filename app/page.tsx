import Link from "next/link";
import Image from "next/image";
import HeroVideo from "./hero-video";
import MotionIcon from "./motion-icons";

const steps = [
  ["folder", "Importe do Google Drive", "Cole a ligação da pasta no Fotu Studio e autorize o acesso ao Drive. As fotografias das subpastas também são importadas."],
  ["grid", "Prepare a galeria", "Organize o evento e active a pesquisa por selfie quando tiver a autorização necessária."],
  ["link", "Partilhe o link", "Publique a galeria e envie o link ao organizador ou aos participantes. Cada pessoa pode procurar e descarregar as suas fotografias."],
] as const;

export default function Home() {
  return <main className="site-shell marketing">
    <nav className="nav" aria-label="Navegação principal">
      <Link className="brand" href="/" aria-label="Fotu, início">
        <Image className="brand-logo" src="/brand/fotu-logo.svg" alt="Fotu" width={142} height={38} priority />
      </Link>
      <div className="marketing-nav">
        <a href="#como-funciona">Como funciona</a>
        <Link className="button button-primary" href="/login">Entrar no Studio</Link>
      </div>
    </nav>
    <section className="hero" aria-labelledby="hero-title">
      <div className="hero-copy">
        <p className="eyebrow">Fotu para fotógrafos de eventos</p>
        <h1 id="hero-title">Entregue eventos com menos trabalho.</h1>
        <p className="hero-description">Importe fotografias directamente do Google Drive, publique a galeria e partilhe um único link. Os seus clientes encontram as suas fotografias através de uma selfie.</p>
        <div className="hero-actions">
          <Link className="button button-primary" href="/registar">Criar conta gratuita <span aria-hidden="true">→</span></Link>
          <a className="hero-more" href="#como-funciona">Ver como funciona ↓</a>
        </div>
        <p className="marketing-note drive-note"><Image src="/google-drive.svg" alt="" width={20} height={20} /> Importação directa do Google Drive</p>
      </div>
      <HeroVideo />
    </section>
    <section className="process" id="como-funciona" aria-labelledby="process-title">
      <div className="section-heading"><div><p className="eyebrow">Como funciona</p><h2 id="process-title">Da pasta à galeria.</h2></div></div>
      <div className="steps">{steps.map(([icon, title, description]) => <article className="step" key={icon}>
        <MotionIcon name={icon} /><h3>{title}</h3><p>{description}</p>
      </article>)}</div>
    </section>
    <section className="marketing-value">
      <div><p className="eyebrow">Para o seu negócio</p><h2>Uma entrega simples para cada cliente.</h2>
        <p>O fotógrafo gere os eventos no Fotu Studio. Os participantes acedem à galeria pelo link que partilha e podem pesquisar as fotografias do evento.</p>
        <Link className="button button-primary" href="/login">Entrar no Studio <span aria-hidden="true">→</span></Link>
      </div>
      <div className="source-note"><MotionIcon name="selfie" /><strong>Cada convidado encontra-se</strong><p>Com uma selfie, e com o seu consentimento, cada pessoa procura as suas fotografias na galeria do evento.</p><strong>As suas fotografias, de onde estiverem</strong><p>Importe directamente do Google Drive ou carregue ficheiros do computador. Para o WeTransfer, descarregue os ficheiros e seleccione-os no Studio.</p></div>
    </section>
    <footer className="marketing-footer"><span>© Fotu</span><nav aria-label="Informação legal"><Link href="/privacidade">Política de Privacidade</Link><Link href="/termos">Termos de Uso</Link><a href="mailto:info@fotu.it.ao">Contacto</a></nav></footer>
  </main>;
}
