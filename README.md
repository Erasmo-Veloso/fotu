# Fotu

**Find yourself.**

A Fotu é uma plataforma B2B2C para organização e entrega inteligente de fotografias de eventos. Os participantes encontram as suas fotografias através de uma selfie, enquanto fotógrafos e organizadores reduzem o trabalho manual de distribuição.

## Estado do projecto

O projecto está na fase de definição técnica e preparação do MVP. O primeiro objectivo é validar o agrupamento facial, a pesquisa por selfie e a experiência de entrega num evento-piloto familiar antes do Natal de 2026.

## Documentação

- [Arquitectura](docs/architecture.md)
- [Roadmap e critérios do MVP](docs/roadmap.md)
- [Princípios de contribuição](CONTRIBUTING.md)

## Princípios técnicos

- Processamento assíncrono das fotografias.
- Separação dos dados por evento.
- Consentimento explícito para processamento biométrico.
- A selfie não é um mecanismo de autenticação.
- Eliminação controlada de selfies, embeddings e dados temporários.
- Arquitectura simples, modular e preparada para evoluir.

## Desenvolvimento local

### Requisitos

- Node.js 22 ou superior e npm 11 ou superior
- Docker com Docker Compose v2
- Python 3.12 ou superior (para o worker)

### Serviços locais

Na raiz do repositório, copie o exemplo de variáveis e inicie PostgreSQL, Redis e armazenamento S3 compatível (MinIO):

```bash
cp .env.example .env.local
docker compose up -d
docker compose ps
```

O Compose cria automaticamente o bucket `fotu-local` quando o MinIO fica saudável. Os serviços ficam disponíveis no host em:

| Serviço | Endereço local | Credenciais |
| --- | --- | --- |
| PostgreSQL | `localhost:5432` | `fotu` / `fotu_local`, base `fotu` |
| Redis | `localhost:6379` | sem palavra-passe |
| MinIO S3 | `http://localhost:9000` | `fotu_local` / `fotu_local_secret` |
| Consola MinIO | `http://localhost:9001` | `fotu_local` / `fotu_local_secret` |

Os valores de `.env.example` são credenciais exclusivamente locais. Não os reutilize fora do ambiente de desenvolvimento. O ficheiro `.env.local` é ignorado pelo Git.

Para iniciar a aplicação Next.js:

```bash
npm install
npm run dev
```

A aplicação ficará disponível em `http://localhost:3000`. Para executar o worker, siga as instruções em [`worker/README.md`](worker/README.md). O worker ainda não integra estes serviços.

Os dados persistem em volumes Docker. Para parar os serviços sem apagar dados, execute `docker compose down`; para apagar também os dados locais, execute `docker compose down -v`.

### Verificações

```bash
npm run lint
npm run typecheck
npm run build
```
