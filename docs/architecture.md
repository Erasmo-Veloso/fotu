# Arquitectura técnica da Fotu

## ADR-001 — stack e fornecedores do MVP

- **Estado:** aceite para o MVP
- **Data:** 2026-12-22
- **Âmbito:** piloto privado, Angola-first; não define arquitectura de escala nem requisitos de residência de dados.

### Contexto e critérios

O Fotu processa fotografias privadas e dados biométricos sensíveis. O MVP precisa de operação pequena, fornecedores disponíveis numa região africana, interfaces substituíveis e custos previsíveis o suficiente para um piloto. A escolha de região é uma hipótese de latência e operação; deve ser validada com utilizadores e conectividade reais em Angola antes de produção.

### Decisões

| Área | Decisão para o MVP | Alternativas consideradas e razão |
| --- | --- | --- |
| Cloud e região | AWS, região Africa (Cape Town), `af-south-1`. Manter aplicação, base, cache e bucket na região. | Europa (`eu-west-1`) pode ter melhor preço/disponibilidade de serviços e é alternativa de contingência; escolhemos Cape Town pela proximidade regional presumida. Não há medição que prove menor latência para Angola. Cloud local/auto-hospedada acrescentaria operação e recuperação de falhas ao MVP. |
| Object storage | Amazon S3 Standard, bucket privado, versionamento e encriptação gerida pelo serviço; acesso por URL assinada curta. Código usa API S3 e endpoint/configuração por ambiente. | EFS/disco de instância não oferece o mesmo ciclo de vida e desacoplamento. R2, Backblaze B2 e MinIO ficam como alternativas compatíveis, mas não juntamos fornecedores no piloto. A API S3 reduz o custo de migração, sem prometer compatibilidade perfeita. |
| Base de dados | Amazon RDS for PostgreSQL, instância Single-AZ para piloto, backups automáticos e armazenamento cifrado. PostgreSQL é a fonte de verdade. | PostgreSQL auto-gerido reduz a factura aparente, mas transfere patches, backups e recuperação para a equipa. Aurora é adiado por custo e complexidade sem necessidade demonstrada. |
| Cache/fila | Amazon ElastiCache para Redis OSS-compatible, nó pequeno em modo não HA no piloto; Redis contém somente fila, locks e estado reconstruível, nunca dados duráveis únicos. | Fila gerida SQS reduz operação, mas não substitui locks/cache e introduz outro contrato. Redis auto-gerido não compensa para um serviço sempre ligado. Migrar fila para SQS é decisão futura se disponibilidade/escala justificar. |
| Deploy | ECS com AWS Fargate: serviço Next.js web/API e serviço worker Python separados, imagens de container do mesmo monorepo; ALB para web/API; RDS, ElastiCache e S3 privados na VPC. Sem Kubernetes. | EC2 oferece mais controlo e pode baixar custo com utilização estável, à custa de gestão. EKS/Kubernetes é desproporcional ao piloto. Fargate permite dimensionar worker e web separadamente e manter portabilidade via OCI containers. |
| Modelo facial | Nenhum fornecedor/modelo é aprovado por este ADR. O worker mantém o contrato `face_provider`; antes de seleccionar modelo, avaliar licença do código **e dos pesos**, uso comercial, qualidade no conjunto consentido do piloto, processamento local e eliminação. Iniciar avaliação sem enviar imagens a API facial externa. | API gerida de reconhecimento facial simplificaria operação, mas envia biometria a terceiro e cria dependência/preço por imagem. InsightFace e outros modelos open-source não são automaticamente aprovados: licença de código, pesos e uso comercial podem diferir. A selecção é um ADR separado após revisão jurídica e ensaio. |
| Desenvolvimento local | Docker Compose com PostgreSQL e Redis oficiais e S3Mock para testes de integração S3; web e worker correm no host quando conveniente. Credenciais e endpoint via variáveis de ambiente. S3Mock é Apache-2.0 e implementa apenas subconjunto da API; dados persistentes não são garantia. | LocalStack e MinIO são opções possíveis, mas não são necessários para o primeiro ambiente local. Testes finais de integração devem também usar uma conta/bucket AWS isolado porque mocks não provam comportamento integral do S3. |

### Custos e licenças

Não há preço mensal verificado nem estimativa total neste ADR: faltam volume de fotografias, retenção, tráfego de downloads, tamanho de worker e padrão de utilização. AWS publica tarifas variáveis por região, tipo de instância, armazenamento, pedidos, transferência e backups; estimar no AWS Pricing Calculator com `af-south-1` antes de abrir o piloto. S3 e transferência de saída podem dominar num produto de fotografia. Single-AZ/nós pequenos são escolhas de piloto, não promessa de disponibilidade.

| Componente | Base de custo | Licença/termos |
| --- | --- | --- |
| AWS (Fargate, ALB, RDS, ElastiCache, S3, rede/logs) | Consumo e região; não se afirma valor fixo. Confirmar cada serviço/tipo e custos de NAT, snapshots, logs e egress no cálculo do piloto. | Serviço proprietário, sujeito aos termos AWS. PostgreSQL continua sob licença PostgreSQL; Redis OSS sob BSD-3-Clause, sem alterar os termos do serviço gerido. |
| PostgreSQL / Redis local | Sem tarifa de fornecedor; custos de máquina local. | PostgreSQL License / BSD-3-Clause, respectivamente. |
| S3Mock local | Sem preço de licença; máquina local. | Apache License 2.0; confirmar versão e avisos do artefacto seleccionado. |
| Modelo facial | Custo e licença ainda não determinados. | Bloqueado a avaliação de licença para código, pesos, dataset e uso comercial. |

### Riscos e controlos

- **Região/latência:** Cape Town pode não ser o caminho de rede mais rápido de Angola. Medir upload e galeria em redes móveis e fixas; reavaliar `eu-west-1` antes do piloto público.
- **Transferência internacional e subcontratantes:** como a opção seleccionada aloja fotos e embeddings fora de Angola e envolve fornecedores/subcontratantes, uma revisão jurídica e de conformidade relativa aos requisitos angolanos aplicáveis à protecção de dados é condição de lançamento antes de qualquer piloto com dados reais e antes da produção. A revisão deve avaliar os fluxos e locais de tratamento, contratos e subcontratantes, notificações/autorizações eventualmente aplicáveis, salvaguardas e informação/consentimento dos titulares. Este ADR não conclui que a transferência é proibida nem substitui essa revisão. A Lei angolana n.º 22/11 inclui disposições sobre comunicação a subcontratado (art. 23.º) e transferência internacional (arts. 33.º e seguintes); confirmar interpretação e requisitos vigentes com assessoria qualificada e a autoridade competente.
- **Disponibilidade e recuperação:** Single-AZ e cache sem HA aceitam interrupções de piloto. Fazer backups, testar restauração e definir RPO/RTO antes de guardar eventos comerciais.
- **Custo:** egress de fotografias, NAT Gateway sempre ligado, logs, backups e capacidade mínima dos serviços podem exceder o compute. Usar alertas de orçamento e retenção curta; validar contas reais.
- **Biometria:** embeddings e selfies são dados sensíveis. Aplicar consentimento, isolamento por evento, menor retenção, encriptação, permissões mínimas e eliminação verificável; avaliar obrigações legais aplicáveis em Angola antes de produção.
- **Lock-in:** usar PostgreSQL padrão, OCI, API S3 e configurações por ambiente; manter adaptadores para fila e modelo. Serviços geridos AWS, IAM e rede ainda exigem trabalho para migrar.
- **Mock incompleto:** S3Mock cobre subconjunto da API e não representa fiabilidade nem políticas IAM do S3. Manter teste de integração numa conta AWS isolada.

### Expansões deliberadamente adiadas

Multi-região, réplica de leitura, RDS Multi-AZ, cache HA, CDN, lifecycle/tiering de objectos, SQS, Kubernetes, GPU dedicada, modelo facial remoto e requisitos formais de residência/soberania de dados exigem métricas, revisão de custo e ADR próprio. Nenhuma destas opções é necessária para autorizar o piloto privado.

### Fontes oficiais consultadas

- [AWS: regiões e zonas de disponibilidade](https://docs.aws.amazon.com/global-infrastructure/latest/regions/aws-regions.html) — lista Africa (Cape Town).
- [AWS: S3 pricing](https://aws.amazon.com/s3/pricing/) — armazenamento, pedidos e transferência têm cobrança variável.
- [AWS: RDS for PostgreSQL pricing](https://aws.amazon.com/rds/postgresql/pricing/) — preço depende de região, instância, armazenamento, backup e deployment.
- [AWS: ElastiCache pricing](https://aws.amazon.com/elasticache/pricing/) — cobrança depende do modelo e capacidade.
- [AWS: Fargate pricing](https://aws.amazon.com/fargate/pricing/) — cobrança por recursos de vCPU/memória e duração, com variação regional.
- [S3Mock README e licença](https://github.com/adobe/S3Mock) — servidor de subconjunto S3, Apache-2.0; persistência entre reinícios não é suportada como garantia.
- [Redis OSS licensing](https://redis.io/legal/licenses/) e [PostgreSQL licence](https://www.postgresql.org/about/licence/) — licenças dos projectos; não equivalem aos termos dos serviços geridos.
- [Agência de Protecção de Dados de Angola: Lei n.º 22/11, de 17 de Junho](https://apd.ao/fotos/frontend_1/editor2/110617_lei_22-11_de_17_junho-proteccao_dados_pessoais.pdf) — referência para revisão dos requisitos sobre subcontratantes e transferências internacionais; não constitui parecer sobre a aplicação ao Fotu.

## Arquitectura resultante

O contrato versionado de jobs entre API e worker, incluindo validação, transições, retries, fencing, idempotência, isolamento por evento e privacidade, está especificado em [`contrato-jobs.md`](contrato-jobs.md).

### Aplicação e worker

A aplicação web/API usa Next.js e TypeScript. O worker Python executa em processo/container separado no mesmo repositório, integrando bibliotecas de imagem sem misturar dependências de machine learning no runtime web. O worker não trata autenticação nem regras públicas; recebe jobs, obtém assets autorizados, executa o fornecedor facial escolhido futuramente e persiste apenas resultados necessários.

### Fluxo de processamento

1. A API regista a fotografia e cria um job.
2. O worker lê a fotografia privada do S3.
3. O worker detecta rostos, calcula embeddings e actualiza índices do evento.
4. Estado e erros ficam disponíveis para a interface do fotógrafo.
5. Pesquisa por selfie consulta apenas dados previamente indexados e autorizados.

### Fronteiras de domínio

- `accounts`: identidade do fotógrafo e sessões.
- `events`: criação, estado, acesso e configuração.
- `assets`: importação, metadados, variantes e estado de processamento.
- `biometrics`: detecção facial, embeddings, grupos e pesquisa; implementado no worker.
- `galleries`: resultados, visualização e downloads.
- `consent`: consentimento, finalidade, retenção e eliminação.
- `jobs`: fila, retries, idempotência e observabilidade.

A aplicação TypeScript orquestra pedidos, autorizações e estados; não recebe embeddings.

### Segurança e privacidade

- Ficheiros privados e URLs temporárias; credenciais obtidas por IAM/task role, sem segredos AWS em imagens.
- Selfie apenas após consentimento informado; retenção configurável por evento.
- Embeddings nunca são expostos ao cliente nem usados para autenticação.
- Logs não contêm imagens, selfies, embeddings ou tokens.
- Indexação só pode ser enfileirada para participantes com consentimento explícito registado para pesquisa facial nesse evento; o worker valida o âmbito do evento e não usa biometria para autenticação. O contrato de consentimento e o fluxo de recolha permanecem pré-requisitos para activar a função com dados reais.
- Operações destrutivas são auditáveis e idempotentes.

## Stack por serviço

| Serviço | Tecnologia | Responsabilidade |
| --- | --- | --- |
| Web/API | Next.js 16, TypeScript, ECS/Fargate | Interface, autenticação, eventos e contratos HTTP |
| Worker | Python 3.12+, ECS/Fargate | Jobs de imagem, biometria e agrupamento |
| Persistência | RDS PostgreSQL | Estado transaccional e referências aos assets |
| Cache/fila | ElastiCache Redis OSS-compatible | Jobs, retries e locks transitórios |
| Ficheiros | Amazon S3 Standard | Originais, thumbnails e variantes privadas |
| Local | Docker Compose, PostgreSQL, Redis, S3Mock | Desenvolvimento e testes locais |
