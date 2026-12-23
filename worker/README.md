# Fotu Worker

O contrato de jobs partilhado com a API, incluindo payload v1, estados, retries, lease/fencing, idempotência e evolução, está documentado em [`../docs/contrato-jobs.md`](../docs/contrato-jobs.md). O fixture em `../contracts/jobs/v1/face-index.json` é validado tanto pelo TypeScript como pelo Python.

Worker Python responsável pelo processamento assíncrono de fotografias e tarefas de visão computacional.

## Estado actual

O worker inclui o provider provisório OpenCV YuNet/SFace, mas não inclui nem descarrega pesos. Os artefactos devem ser fornecidos pelo deployment. A selecção continua condicionada à validação de qualidade, proveniência e privacidade descrita na decisão de modelo.

## Pesquisa por selfie

O modo `FOTU_WORKER_MODE=face-search` inicia o adaptador HTTP privado na porta `8081` (configurável por `FOTU_FACE_SEARCH_HOST` e `FOTU_FACE_SEARCH_PORT`). A API web usa `FOTU_FACE_SEARCH_URL` e partilha `FOTU_FACE_SEARCH_TOKEN`, com pelo menos 32 caracteres. Expor o worker apenas numa rede privada. O servidor admite no máximo duas pesquisas simultâneas por omissão; `FOTU_FACE_SEARCH_MAX_CONCURRENCY` pode definir um valor de 1 a 16. Pedidos acima do limite recebem `503` com `Retry-After: 1` antes de o corpo ser lido ou a inferência começar. A API grava o consentimento antes de encaminhar os bytes; a selfie permanece em memória e não é guardada em S3 nem na base de dados. O worker devolve somente estado e identificadores públicos dos assets; nunca devolve embeddings ou pontuações.

As sessões e resultados expiram após 15 minutos. Agendar `POST /api/internal/search/cleanup` com `Authorization: Bearer <SEARCH_CLEANUP_SECRET>` para remover linhas expiradas. `FACE_SEARCH_NOTICE_VERSION` identifica a versão do aviso mostrado no cliente. As imagens dos modelos YuNet/SFace continuam a ser fornecidas pelo deployment via `FOTU_YUNET_MODEL` e `FOTU_SFACE_MODEL`; este repositório não contém pesos.

## Contrato de efeitos dos jobs

O worker reclama um efeito com a combinação `(job_id, effect_key)` e o token de lease actual. Para efeitos em PostgreSQL, a reclamação, a alteração de dados e a marcação como concluído devem usar a mesma transacção; assim, um rollback deixa a chave disponível para nova tentativa. Para serviços externos, envie sempre uma chave idempotente estável derivada de `job_id` e `effect_key`, marque o efeito concluído após sucesso e liberte a reclamação após falha conhecida. Se o worker cair, uma reclamação pendente fica disponível quando o lease expirar. A renovação do lease do job estende atomicamente a validade das reclamações pendentes associadas ao mesmo token. O serviço externo tem de deduplicar essa chave porque uma operação pode ter sido aceite antes da queda, embora a conclusão não tenha sido registada. Reclamações, conclusões e liberações exigem o lease activo; efeitos concluídos permanecem deduplicados.

## Requisitos

- Python 3.12 ou superior
- `pip` ou `uv`

## Pesquisa e indexação locais em Windows

Na raiz do projecto, descarregue os modelos do OpenCV Zoo e instale as dependências.

```powershell
python scripts/fetch-face-models.py
uv sync --locked --directory worker --extra production
```

Em `.env.local`, configure `FOTU_YUNET_MODEL` e `FOTU_SFACE_MODEL` com os caminhos absolutos dos ficheiros em `worker/models`. Defina `FOTU_FACE_SEARCH_URL=http://127.0.0.1:8081` e um `FOTU_FACE_SEARCH_TOKEN` aleatório de pelo menos 32 caracteres. Use o mesmo token na aplicação e no worker.

Execute cada comando num terminal separado, mantendo a aplicação Next.js activa.

```powershell
& ./scripts/start-worker.ps1 -Mode face-index
& ./scripts/start-worker.ps1 -Mode face-search
```

Os modelos são obtidos do OpenCV Zoo. Consulte as licenças de [YuNet](https://github.com/opencv/opencv_zoo/tree/main/models/face_detection_yunet) e [SFace](https://github.com/opencv/opencv_zoo/tree/main/models/face_recognition_sface) antes de distribuir os ficheiros. Indexe apenas fotografias com a autorização aplicável.

Na pesquisa, `FOTU_SEARCH_DETECTION_THRESHOLD` controla a confiança mínima da detecção facial e assume 0,7 por omissão. A indexação mantém 0,9. Valide a detecção e a taxa de falsos positivos com fotografias autorizadas antes de usar em produção.

## Execução local

```bash
python -m venv .venv
source .venv/bin/activate
pip install -e ".[dev]"
python -m fotu_worker
```

Para executar o worker com PostgreSQL, S3 e OpenCV, instale
`pip install -e '.[production]'`, defina as variáveis de configuração em
`.env.example`, configure os caminhos dos modelos e execute
`FOTU_WORKER_MODE=face-index python -m fotu_worker`.

## Verificações

```bash
pytest
ruff check .
```

O worker deve permanecer independente do runtime Next.js e comunicar com a aplicação através de jobs e contratos versionados.

## Indexação facial

`fotu_worker.indexing.dispatch_one` reclama jobs `face_index` do PostgreSQL com
`FOR UPDATE SKIP LOCKED`, processa assets no bucket S3 configurado e conclui o job
sob o token de lease actual. `FOTU_WORKER_MODE=face-index` inicia o consumo
contínuo; a configuração de banco e armazenamento é obrigatória.

Antes da inferência e novamente dentro da transacção final, o worker exige
`events.face_indexing_enabled`, autorização de processamento biométrico e versão
de aviso registadas. Todos negam por omissão. O bloqueio partilhado da linha do
evento serializa a escrita com a revogação; a validação do lease na mesma
transacção impede um worker obsoleto de gravar. Permissão individual para enviar
selfie/pesquisar é registada separadamente e não autoriza processamento das fotos
do evento.

Esta autorização é deliberadamente ao nível do evento: cada fotografia pode
conter várias pessoas e o worker não tem um meio fiável de identificar cada rosto
antes de gerar embeddings. Por isso, o organizador tem de obter autorização e
apresentar aviso aplicável ao processamento facial de todas as pessoas que possam
aparecer nas fotografias antes de activar a função. Uma autorização individual
para pesquisa não cobre terceiros presentes na mesma imagem. Se não for possível
obter essa autorização/aviso para o evento, mantenha a indexação desactivada.

O adaptador PostgreSQL apaga embeddings/memberships antigos e grava o resultado
inteiro numa única transacção. Falhas revertem as alterações para permitir retry.
O adaptador S3 lê o objecto privado pelo `object_key`; não copia assets. Redis não
é necessário para este contrato de job.

O contrato `GroupMembershipResolver` recebe os embeddings actuais e devolve uma
lista de grupos do evento, uma lista vazia quando a resolução válida não encontrou
grupo, ou `None` quando o resolver está ausente/abaixo do limiar configurado.
`None` preserva memberships existentes; uma lista explícita substitui-as na mesma
transacção que os embeddings. Não há resolver de produção nem limiar configurado
neste momento, portanto novos assets não recebem uma identidade/grupo inferido e
reprocessamentos mantêm memberships existentes. Uma implementação futura tem de
configurar limiar e validar todos os grupos no mesmo evento antes de associar.

Embeddings e metadados de modelos são apenas para servidor/worker, segregados por
evento e nunca são mecanismo de autenticação. Pesos não são incluídos no repositório.

## Pré-visualizações HEIC e RAW

O servidor Next.js converte HEIC/HEIF e RAW DNG, CR2, CR3, NEF e ARW para JPEG
durante a conclusão do carregamento. O original fica no S3. A galeria e a
indexação usam a pré-visualização, limitada a 3200 píxeis no lado maior.
O limite de entrada é 50 MiB e a compatibilidade RAW depende da versão LibRaw
incluída no rawpy para a câmara utilizada.

Instale as dependências no servidor que executa o Next.js

```bash
uv sync --locked --extra imaging --directory worker
```

Se o ambiente do worker também usar a mesma virtualenv, inclua
`--extra production`. O servidor precisa do directório `worker/src` e do
executável Python com as dependências de `imaging`. Configure
`FOTU_IMAGE_PYTHON` com o caminho absoluto do executável se a virtualenv
estiver noutro local. A conversão usa processos limitados a dois por instância
e um tempo máximo de 90 segundos. Para grandes volumes, dimensione o servidor
ou mova esta conversão para uma fila dedicada.
