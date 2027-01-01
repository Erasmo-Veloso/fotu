import type { Metadata } from "next";
import LegalPage, { type LegalSection } from "../legal-page";

export const metadata: Metadata = {
  title: "Termos de Uso | Fotu",
  description: "Condições de utilização do Fotu Studio e das galerias de eventos Fotu.",
};

const sections: LegalSection[] = [
  { title: "1. Sobre o serviço", paragraphs: [
    "O Fotu disponibiliza ferramentas para fotógrafos organizarem eventos, importarem ou carregarem fotografias, publicarem galerias e permitirem que participantes encontrem fotografias por pesquisa facial temporária.",
    "Nesta fase, a utilização do Fotu é gratuita. Não há uma subscrição paga activa. Se vierem a ser introduzidos preços ou funcionalidades pagas, as condições e os valores serão apresentados antes de qualquer contratação ou cobrança."
  ] },
  { title: "2. Conta do fotógrafo", paragraphs: [
    "O fotógrafo deve fornecer informação correcta, proteger as credenciais da conta e informar o Fotu se suspeitar de acesso não autorizado. A conta é pessoal ou do estúdio que a criou e não deve ser usada para contornar limites de segurança ou aceder a eventos de terceiros.",
    "O titular da conta é responsável pelas acções realizadas através da sua sessão e por manter actualizados os meios de contacto associados à conta."
  ] },
  { title: "3. Fotografias e direitos", paragraphs: [
    "O fotógrafo mantém os direitos sobre as fotografias que carrega ou importa. Concede ao Fotu uma autorização limitada, não exclusiva e válida enquanto o conteúdo estiver no serviço para alojar, processar, organizar, apresentar e entregar esse conteúdo de acordo com as funcionalidades e definições do evento.",
    "O fotógrafo declara que tem os direitos, licenças e autorizações necessários para carregar, processar e partilhar as imagens, incluindo autorizações de pessoas fotografadas ou dos seus representantes legais quando aplicável. Não carregue conteúdo ilegal, enganador, ofensivo ou que viole direitos de terceiros."
  ] },
  { title: "4. Pesquisa facial e consentimento", paragraphs: [
    "A pesquisa facial é opcional por evento. O fotógrafo só a pode activar quando tiver autorização para o processamento das fotografias e tiver informado os participantes. Cada participante tem de ler o aviso e autorizar a utilização da selfie antes de iniciar a pesquisa. Para menores, o fotógrafo deve assegurar as autorizações exigidas dos representantes legais.",
    "A pesquisa encontra fotografias semelhantes dentro do evento. Pode falhar, deixar de encontrar uma fotografia ou apresentar resultados incorrectos; não é uma confirmação de identidade nem deve ser usada para controlo de acesso, vigilância, avaliação ou tomada de decisões sobre pessoas."
  ] },
  { title: "5. Galeria pública e ligações", paragraphs: [
    "Ao activar a galeria pública, o fotógrafo autoriza a disponibilização das fotografias escolhidas a qualquer pessoa que obtenha a ligação do evento, incluindo a visualização e a transferência quando disponíveis. O fotógrafo deve verificar o conteúdo e a audiência antes de partilhar a ligação. Uma ligação partilhada pode ser encaminhada por quem a recebe.",
    "O Fotu pode desactivar ou restringir uma galeria perante uma denúncia plausível, violação destes termos, risco de segurança ou obrigação legal."
  ] },
  { title: "6. Google Drive e outros serviços", paragraphs: [
    "A importação do Google Drive requer que o fotógrafo autorize a leitura da pasta e dos ficheiros acessíveis pela conta Google escolhida. O Fotu não controla a disponibilidade, permissões ou políticas do Google Drive. Para serviços sem integração directa, o fotógrafo deve descarregar os ficheiros e carregá-los pelo Studio."
  ] },
  { title: "7. Uso permitido e disponibilidade", paragraphs: [
    "Não use o Fotu para violar a lei ou direitos de terceiros, tentar obter acesso não autorizado, interferir com o serviço, carregar ficheiros maliciosos, recolher dados de participantes para outros fins ou contornar limites técnicos.",
    "Trabalhamos para manter o serviço disponível e protegido, mas podem ocorrer interrupções, manutenção, falhas de fornecedores ou perda de conectividade. Recomendamos que o fotógrafo mantenha cópias de segurança dos originais. O Fotu não substitui o arquivo original nem garante correspondência facial perfeita."
  ] },
  { title: "8. Suspensão e encerramento", paragraphs: [
    "Podemos suspender temporariamente o acesso quando necessário para proteger contas, participantes ou a infra-estrutura, cumprir a lei ou investigar uma violação destes termos. Sempre que possível, comunicaremos a razão e os passos para recuperar o acesso. O fotógrafo pode deixar de usar o serviço e pedir a eliminação dos dados da conta e dos eventos através do contacto abaixo, sujeito a verificações e obrigações legais."
  ] },
  { title: "9. Alterações e lei aplicável", paragraphs: [
    "Estes termos podem ser actualizados para acompanhar o serviço ou a legislação. Alterações relevantes serão comunicadas aos fotógrafos; a versão em vigor fica disponível em fotu.it.ao/termos.",
    "Aplicam-se as leis da República de Angola, sem prejuízo das normas imperativas que protejam o utilizador no local onde reside. Se alguma disposição for inválida, as restantes continuam aplicáveis."
  ] },
];

export default function TermsPage() {
  return <LegalPage title="Termos de Uso" intro="Estes termos regulam a utilização do Fotu Studio pelos fotógrafos e o acesso às galerias de eventos pelos participantes." updated="30 de Dezembro de 2026" sections={sections} />;
}
