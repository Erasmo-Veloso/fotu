# Arquitectura técnica da Fotu

## Objectivo

Construir um MVP funcional, simples de operar e suficientemente modular para suportar múltiplos eventos, fotógrafos e fornecedores de armazenamento sem reescrever o núcleo do produto.

## Decisões de alto nível

### Aplicação

O MVP será uma aplicação web em Next.js e TypeScript. O mesmo projecto poderá alojar a interface, endpoints HTTP e módulos de domínio, mantendo uma separação clara entre apresentação, aplicação e infra-estrutura. Se a carga do processamento crescer, o worker será executado e escalado separadamente sem alterar o contrato da API.

### Dados

- PostgreSQL será a fonte de verdade transaccional.
- Object storage compatível com S3 guardará fotografias originais, versões optimizadas e thumbnails.
- Redis será usado para fila, locks e estado transitório de jobs, quando necessário.
- Embeddings faciais serão tratados como dados biométricos sensíveis e associados a um evento.

### Processamento

O processamento de fotografias será assíncrono:

1. a API regista a fotografia e cria um job;
2. o worker lê a fotografia do object storage;
3. o worker detecta rostos, calcula embeddings e actualiza os índices do evento;
4. o estado e os erros do job ficam disponíveis para a interface do fotógrafo;
5. a pesquisa por selfie consulta apenas dados previamente indexados.

O algoritmo concreto de reconhecimento facial só será adoptado depois de uma avaliação de licença, desempenho, privacidade e qualidade em fotografias reais do evento-piloto.

## Módulos de domínio

- `accounts`: identidade do fotógrafo e sessões.
- `events`: criação, estado, acesso e configuração do evento.
- `assets`: importação, metadados, variantes e estado de processamento.
- `biometrics`: detecção facial, embeddings, grupos e pesquisa.
- `galleries`: resultados, visualização e downloads.
- `consent`: consentimento, finalidade, retenção e eliminação.
- `jobs`: fila, retries, idempotência e observabilidade.

## Modelo conceptual inicial

`Account` possui `Event`.

`Event` possui `Asset`.

Cada `Asset` pode ter zero ou mais `FaceEmbedding`.

Um `PersonGroup` pertence a um `Event` e referencia vários `Asset` sem duplicar ficheiros.

Uma pesquisa de participante cria uma `SearchSession` com consentimento registado e pode devolver assets de vários grupos compatíveis.

## Segurança e privacidade

- URLs de ficheiros devem ser privadas e temporárias.
- O acesso público ao evento usa um identificador não previsível e regras de acesso explícitas.
- A selfie deve ser processada apenas após consentimento informado.
- A selfie e os dados derivados devem possuir política de retenção configurável.
- Embeddings não devem ser expostos ao cliente nem usados para autenticação.
- Logs não podem conter imagens, selfies, embeddings ou tokens.
- Operações destrutivas devem ser auditáveis e idempotentes.

## Fronteiras de evolução

No MVP, a API pode permanecer no mesmo repositório e deployment da aplicação web. O worker deve ter uma fronteira de execução própria. Integrações como Google Drive, pagamentos, multi-região e processamento em larga escala ficam atrás de interfaces estáveis e não fazem parte do primeiro corte funcional.

## Decisões ainda pendentes

- fornecedor de cloud e região inicial;
- fornecedor de object storage;
- biblioteca/modelo facial e respectiva licença;
- mecanismo exacto de autenticação do fotógrafo;
- política de retenção padrão por evento;
- métricas de qualidade e limiar de aceitação do agrupamento.
