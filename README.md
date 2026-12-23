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

```bash
npm run lint
npm run typecheck
npm run build
uv run --locked --directory worker ruff check .
uv run --locked --directory worker pytest
```

O GitHub Actions executa estas verificações em cada pull request para `main` e em cada push para `main`. O job instala as dependências JavaScript com `npm ci` e sincroniza o worker com `uv.lock`; `--locked` faz o comando falhar se o lockfile estiver desactualizado. Não são necessários serviços ou segredos externos.

### Contas de fotógrafos

Para experimentar o Studio numa base local de desenvolvimento, defina uma palavra-passe de 12 a 72 bytes e execute o comando seguinte depois das migrações. A conta existente é preservada.

```powershell
$env:FOTU_DEMO_PASSWORD = "uma-palavra-passe-local"
node --env-file=.env.local scripts/seed-local.mjs
Remove-Item Env:FOTU_DEMO_PASSWORD
```

Inicie sessão em `/login` com `fotografo@fotu.local`. No evento, seleccione uma pasta ou ficheiros para carregar em massa. A fila envia até quatro fotografias em simultâneo, repete pedidos com falha e guarda os pendentes no IndexedDB do navegador. Ao voltar ao mesmo evento no mesmo navegador, use **Retomar / repetir pendentes**. O espaço disponível depende da quota do navegador. O processamento no servidor continua após a conclusão de cada carregamento.

### Google Drive

1. No Google Cloud Console, active a **Google Drive API** e configure o ecrã de consentimento OAuth.
2. Crie um cliente OAuth do tipo **Web application** e adicione as origens JavaScript autorizadas, por exemplo `http://127.0.0.1:3000` e `http://localhost:3000`.
3. Coloque o ID público em `NEXT_PUBLIC_GOOGLE_CLIENT_ID` no `.env.local` e reinicie o servidor Next.js.
4. No evento, cole a ligação da pasta, seleccione **Ligar e importar** e autorize a leitura no Google.

A integração usa o âmbito `drive.readonly`, que permite ler o Drive da conta autorizada. Consulte os [âmbitos e requisitos de verificação do Google](https://developers.google.com/workspace/drive/api/guides/api-specific-auth) antes de disponibilizar a aplicação a terceiros. São incluídas subpastas e imagens até 50 MiB. A importação exige a página aberta; se for interrompida, autorize novamente a pasta. O identificador do ficheiro evita duplicações no mesmo evento. Alterações posteriores ao mesmo ficheiro do Drive não substituem a cópia importada.

Para ficheiros recebidos por WeTransfer ou outros serviços, descarregue e extraia a pasta no computador e seleccione-a no Studio. Dropbox e OneDrive ficam para uma integração posterior.

O fotógrafo pode criar conta em `/registar` e recuperar o acesso em `/recuperar-conta`. Recebe uma ligação válida durante uma hora e define a palavra-passe após abrir a ligação. As ligações são de utilização única. A recuperação termina as sessões existentes. As contas anteriores à migração são preservadas.

Para testar localmente, defina `FOTU_DEV_MAIL_LOG=true` em `.env.local` e reinicie o servidor. As ligações aparecem no terminal do Next.js. São credenciais temporárias e devem ser mantidas privadas. Em produção, configure `RESEND_API_KEY`, `FOTU_MAIL_FROM` com um remetente de domínio verificado e `NEXT_PUBLIC_APP_URL` com a origem HTTPS pública. O envio real exige um domínio verificado no Resend. O modo de terminal está desactivado em produção.

Aplique as migrações em `db/migrations` por ordem antes de iniciar a aplicação, incluindo `012_account_challenges.sql`. As palavras-passe novas exigem pelo menos 12 caracteres e até 72 bytes UTF-8. As sessões guardam somente o SHA-256 do token aleatório; o token é enviado num cookie `httpOnly`, `SameSite=Lax` e `Secure` em produção. A área protegida fica em `/photographer`.

Consulte [Preparação para publicação](docs/publicacao-gratuita.md) para as opções e limites do piloto gratuito.

Login is limited to five attempts per 15-minute window per trusted-client/email pair and 1,000 attempts per 15-minute window per client. Both limits are checked before account lookup and bcrypt; an exhausted pair is blocked with the same generic response, including for valid credentials. In production, set `FOTU_TRUSTED_CLIENT_IP_HEADER=x-real-ip` only when a trusted reverse proxy overwrites that header, and configure `REDIS_URL`; missing proxy configuration or Redis availability fails closed with a temporary service error. The per-client cap returns the same generic rate-limit response for every email from that client. Without Redis in local development and tests, a process-local fallback uses a bounded aggregate bucket and a map capped at 10,000 active keys; new keys are denied when full until expired entries are pruned. Client-supplied forwarding headers are ignored unless the trusted header is configured.


### HEIC e RAW

Para gerar pré-visualizações JPEG no servidor, instale as dependências de imagem
com `uv sync --locked --extra imaging --directory worker`. Os originais são
preservados. Consulte [a configuração](worker/README.md#pré-visualizações-heic-e-raw)
para os formatos e limites suportados.

### Stale upload cleanup

Pending uploads expire 24 hours after they are requested. Schedule a daily `POST` to `/api/internal/assets/cleanup` with `Authorization: Bearer $ASSET_CLEANUP_SECRET`. The endpoint has no unauthenticated mode: set a long random `ASSET_CLEANUP_SECRET` in the server environment and keep it in the scheduler's secret store. Expired staging objects are deleted and their asset records become `rejected`; interrupted cleanup claims are retried after five minutes.

### Pesquisa por selfie

The public API exposes `GET /api/public/events/{publicId}/search` for the server-defined consent notice and `POST` on the same path for a multipart request containing `consent=true`, the exact returned `consent_version`, and `selfie`. Search is restricted to published events with face indexing and event biometric authorization enabled. Search attempts are limited to five per 15 minutes per client and event; production requires the trusted proxy setting and Redis used by the login limiter. Configure `FOTU_FACE_SEARCH_URL` and `FOTU_FACE_SEARCH_TOKEN` for the private worker endpoint.

Selfie bytes are size-limited, decoded with Sharp under pixel and dimension limits, forwarded only after consent is stored, and held in memory only. Consent and result rows expire after 15 minutes. The included GitHub Actions workflow invokes the protected cleanup endpoint every five minutes and retries transient failures three times; configure repository secrets `APP_ORIGIN` and `SEARCH_CLEANUP_SECRET`, with the latter also set on the application. The endpoint is safe to retry. The notice explains the event-photo search purpose and that matching is not civil identity verification or authentication.
