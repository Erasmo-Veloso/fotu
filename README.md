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

<<<<<<< HEAD
- Node.js 22 ou superior e npm 11 ou superior
- Docker com Docker Compose v2
- Python 3.12 ou superior (para o worker)

### Serviços locais

Na raiz do repositório, copie o exemplo de variáveis e inicie PostgreSQL, Redis e armazenamento S3 compatível:

```bash
cp .env.example .env.local
docker compose up -d
docker compose ps
```

O Compose usa o S3Mock da Adobe para armazenamento S3 local. O bucket `fotu-local` é criado no arranque. O S3Mock implementa um subconjunto da API S3 para desenvolvimento e integração local; use path-style access. Os serviços ficam disponíveis apenas no host local:

| Serviço | Endereço local | Credenciais |
| --- | --- | --- |
| PostgreSQL | `localhost:5432` | `fotu` / `fotu_local`, base `fotu` |
| Redis | `localhost:6379` | sem palavra-passe |
| S3Mock | `http://localhost:9090` | quaisquer credenciais de teste |

As credenciais S3 de `.env.example` são valores de teste aceites pelo S3Mock. Não as reutilize fora do ambiente de desenvolvimento. O ficheiro `.env.local` é ignorado pelo Git. PostgreSQL, Redis e S3Mock estão ligados a `127.0.0.1` e não ficam expostos na rede.

Para iniciar a aplicação Next.js:

```bash
npm install
npm run dev
```

A aplicação ficará disponível em `http://localhost:3000`. Para executar o worker, siga as instruções em [`worker/README.md`](worker/README.md). O worker ainda não integra estes serviços.

PostgreSQL e Redis guardam os dados em volumes Docker. O volume S3Mock tenta conservar os ficheiros para desenvolvimento local, mas o S3Mock não garante que os dados possam ser reutilizados entre arranques; não o use como armazenamento durável. `docker compose down` mantém os volumes Docker e `docker compose down -v` remove-os, incluindo o volume S3Mock.

### Verificações
=======
- Node.js 22 ou superior e npm
- Python 3.12 ou superior e pip (para o worker)

### Instalação

```bash
npm ci
python -m venv worker/.venv
worker/.venv/bin/python -m pip install -e "worker[dev]"
```

### Verificações de qualidade

Execute as mesmas verificações localmente antes de abrir ou actualizar um pull request:
>>>>>>> ff28998 (Add automated quality CI)

```bash
npm run lint
npm run typecheck
<<<<<<< HEAD
npm run build
```
=======
ruff check worker
pytest worker
```

O GitHub Actions executa estas verificações em cada pull request para `main` e em cada push para `main`. Qualquer falha bloqueia a conclusão do workflow. O job instala as dependências JavaScript com `npm ci` e as dependências de desenvolvimento do worker com `pip install -e "worker[dev]"`; não necessita de serviços ou segredos externos.
>>>>>>> ff28998 (Add automated quality CI)
