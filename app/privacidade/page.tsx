import type { Metadata } from "next";
import LegalPage, { type LegalSection } from "../legal-page";

export const metadata: Metadata = {
  title: "Política de Privacidade | Fotu",
  description: "Como o Fotu trata dados de conta, fotografias de eventos e pesquisas temporárias por selfie.",
};

const sections: LegalSection[] = [
  { title: "1. Quem trata os dados", paragraphs: [
    "O Fotu é uma plataforma para fotógrafos de eventos. O Fotu é responsável pelos dados necessários à conta, segurança e funcionamento geral do serviço. Para fotografias, galerias e pesquisa facial de um evento, o fotógrafo ou organizador que configura o evento decide as finalidades e autoriza o tratamento; o Fotu trata esses dados para prestar o serviço, de acordo com as instruções e configurações do evento.",
    "O fotógrafo deve informar os participantes sobre a utilização das fotografias e assegurar as autorizações e bases legais necessárias antes de carregar ou publicar imagens. A activação da pesquisa facial pelo fotógrafo não substitui o consentimento individual pedido a cada participante que submete uma selfie."
  ] },
  { title: "2. Dados tratados e finalidades", paragraphs: ["Tratamos apenas os dados necessários para disponibilizar e proteger o serviço, nomeadamente:"], bullets: [
    "Conta do fotógrafo: nome ou nome do estúdio, endereço de e-mail, palavra-passe protegida por hash, sessão de acesso e pedidos de confirmação ou recuperação da conta.",
    "Evento e conteúdo: título, descrição, datas, fotografias carregadas ou importadas, estado de publicação e identificadores técnicos da origem no Google Drive.",
    "Pesquisa por selfie: imagem enviada para a pesquisa, registo do consentimento e versão do aviso, resultados temporários e representações numéricas faciais geradas a partir das fotografias do evento para permitir a comparação.",
    "Segurança e operação: dados técnicos necessários para limitar pedidos, prevenir abuso, diagnosticar falhas e manter a disponibilidade do serviço."
  ] },
  { title: "3. Pesquisa facial e dados biométricos", paragraphs: [
    "A pesquisa por selfie é opcional e específica de cada evento. Antes de enviar a selfie, o participante vê um aviso e tem de autorizar expressamente a pesquisa. A comparação serve para localizar fotografias do evento; não confirma identidade civil, não autentica a pessoa e não inicia sessão.",
    "A selfie é processada em memória para a comparação e não é guardada como ficheiro na base de dados ou no armazenamento de fotografias. O consentimento e os resultados da pesquisa expiram e são eliminados após 15 minutos. As representações faciais calculadas a partir das fotografias podem permanecer associadas ao evento enquanto as fotografias forem conservadas, mesmo depois de a pesquisa ser desligada; desligá-la impede novas pesquisas, mas não apaga por si só esses dados. O fotógrafo pode pedir a eliminação através do endereço indicado nesta página.",
    "O fotógrafo ou organizador deve obter autorização para activar o tratamento das fotografias do evento, informar os participantes e, quando necessário, obter autorização dos representantes legais de menores. O Fotu não deve ser usado para vigilância, identificação de pessoas ou decisões com efeitos sobre os participantes."
  ] },
  { title: "4. Importação do Google Drive", paragraphs: [
    "A importação usa autorização de leitura do Google Drive. O token de acesso é usado no navegador para ler a pasta autorizada e não é enviado nem guardado pelo Fotu. As fotografias seleccionadas são transferidas para o evento no Fotu e ficam sujeitas às definições e ao período de conservação desse evento. A utilização do Google Drive também está sujeita aos termos e à política de privacidade da Google."
  ] },
  { title: "5. Galerias públicas e partilha", paragraphs: [
    "A galeria pública é uma opção que o fotógrafo activa para um evento. Quando está activa, qualquer pessoa que tenha a ligação pode ver e descarregar as fotografias disponibilizadas nessa galeria. O fotógrafo é responsável por escolher as imagens e confirmar que pode publicá-las. Uma galeria desactivada não fica disponível para consulta pública através da página do evento."
  ] },
  { title: "6. Prestadores e transferências", paragraphs: [
    "Para operar o serviço, podemos recorrer a prestadores de alojamento e armazenamento, Google (importação autorizada do Drive), Cloudflare (infra-estrutura de armazenamento e entrega) e Resend (envio de mensagens de conta). Estes prestadores recebem apenas os dados necessários às funções que executam e ficam sujeitos às suas próprias condições e medidas de segurança.",
    "A infra-estrutura ou os prestadores podem tratar dados fora de Angola. Quando tal acontecer, o Fotu e o fotógrafo devem observar as regras aplicáveis à transferência e à protecção dos dados pessoais. Não vendemos dados pessoais nem fotografias."
  ] },
  { title: "7. Conservação e segurança", paragraphs: [
    "Os dados de conta e de eventos são conservados enquanto forem necessários para prestar o serviço e administrar a conta ou o evento, sem prejuízo de obrigações legais. Os carregamentos incompletos expiram após 24 horas. As sessões de pesquisa e respectivos resultados são eliminados após 15 minutos. O conteúdo e os dados faciais de um evento podem ser apagados mediante pedido ao suporte; a eliminação pode exigir confirmação da titularidade da conta e da autoridade sobre o evento.",
    "Aplicamos medidas técnicas e organizativas adequadas, incluindo ligações HTTPS, controlo de acesso às contas, palavras-passe guardadas com hash e separação de dados por conta e evento. Nenhuma transmissão ou sistema de armazenamento pode ser garantido como absolutamente seguro."
  ] },
  { title: "8. Direitos e pedidos", paragraphs: [
    "Nos termos da legislação aplicável, pode pedir informação sobre os dados tratados, acesso, rectificação, eliminação ou oposição, e retirar um consentimento quando o tratamento se baseie nele. Para dados de fotografias e eventos, contacte também o fotógrafo ou organizador responsável pelo evento. Envie o pedido para info@fotu.it.ao; poderemos solicitar informação razoável para confirmar a identidade e a legitimidade do pedido."
  ] },
  { title: "9. Alterações a esta política", paragraphs: [
    "Podemos actualizar esta política para reflectir alterações ao serviço, à lei ou aos prestadores. A versão actual estará sempre disponível em fotu.it.ao/privacidade. Alterações relevantes serão comunicadas aos fotógrafos através dos meios disponíveis."
  ] },
];

export default function PrivacyPage() {
  return <LegalPage title="Política de Privacidade" intro="Esta política explica como o Fotu trata dados pessoais quando fotógrafos gerem eventos e participantes consultam galerias ou fazem uma pesquisa temporária por selfie." updated="30 de Dezembro de 2026" sections={sections} />;
}
