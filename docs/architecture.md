# Arquitectura técnica da Fotu

## Objectivo

Construir um MVP funcional, simples de operar e suficientemente modular para suportar múltiplos eventos, fotógrafos e fornecedores de armazenamento sem reescrever o núcleo do produto.

## Decisões de alto nível

### Aplicação web e API

O MVP será uma aplicação web em Next.js e TypeScript. O mesmo projecto alojará a interface, endpoints HTTP e módulos de domínio, mantendo uma separação clara entre apresentação, aplicação e infra-estrutura.

### Worker de visão computacional

O processamento facial será executado num worker Python separado, no mesmo repositório. Python será usado para integrar bibliotecas de imagem e modelos pré-treinados, sem misturar dependências de machine learning com o runtime web.

O worker não será responsável por autenticação, páginas ou regras de negócio públicas. Receberá jobs, lerá os assets autorizados, executará um fornecedor facial através de uma interface interna e persistirá apenas os resultados necessários.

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

O worker terá inicialmente estas fronteiras:

- `jobs`: consumo, retries, idempotência e estados;
- `media`: leitura e validação de imagens;
- `face_provider`: contrato para detecção, embeddings e comparação;
- `grouping`: agrupamento e consolidação de resultados;
- `retention`: eliminação de selfies e embeddings conforme a política do evento.

O contrato `face_provider` permitirá trocar o modelo sem alterar a API nem o domínio. Não será criado um fornecedor falso que simule qualidade em produção; testes usarão fixtures e implementações controladas.

## Módulos de domínio

- `accounts`: identidade do fotógrafo e sessões.
- `events`: criação, estado, acesso e configuração do evento.
- `assets`: importação, metadados, variantes e estado de processamento.
- `biometrics`: detecção facial, embeddings, grupos e pesquisa.
- `galleries`: resultados, visualização e downloads.
- `consent`: consentimento, finalidade, retenção e eliminação.
- `jobs`: fila, retries, idempotência e observabilidade.

O módulo `biometrics` será implementado no worker Python. A aplicação TypeScript apenas orquestra pedidos, autorizações e estados; nunca recebe embeddings.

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

## Stack por serviço

| Serviço | Tecnologia | Responsabilidade |
| --- | --- | --- |
| Web/API | Next.js 16, TypeScript | Interface, autenticação, eventos e contratos HTTP |
| Worker | Python 3.12+, `pyproject.toml` | Jobs de imagem, biometria e agrupamento |
| Dados | PostgreSQL | Estado transaccional e referências aos assets |
| Fila | Redis | Jobs, retries e locks transitórios |
| Ficheiros | Object storage S3-compatible | Originais, thumbnails e variantes privadas |

## Decisões da fundação

- Next.js 16 com App Router e TypeScript para a aplicação web e API inicial.
- PostgreSQL será acedido através de uma camada de persistência isolada do domínio; o ORM será escolhido antes da primeira migração.
- O worker de processamento será um processo separado no mesmo monorepo, partilhando contratos e tipos com a aplicação.
- O MVP usará npm e Docker Compose para desenvolvimento local.
- O linting usa ESLint e o typecheck usa `tsc --noEmit`.
