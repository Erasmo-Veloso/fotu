# Fotu Worker

Worker Python responsável pelo processamento assíncrono de fotografias e tarefas de visão computacional.

## Estado actual

Esta é apenas a fundação do serviço. O worker ainda não contém um modelo facial nem processa dados reais. A escolha do fornecedor será feita na issue de avaliação de modelos, considerando licença, precisão, desempenho, custo e privacidade.

## Contrato de efeitos dos jobs

O worker reclama um efeito com a combinação `(job_id, effect_key)` e o token de lease actual. Para efeitos em PostgreSQL, a reclamação, a alteração de dados e a marcação como concluído devem usar a mesma transacção; assim, um rollback deixa a chave disponível para nova tentativa. Para serviços externos, envie sempre uma chave idempotente estável derivada de `job_id` e `effect_key`, marque o efeito concluído após sucesso e liberte a reclamação após falha conhecida. Se o worker cair, uma reclamação pendente fica disponível quando o lease expirar. A renovação do lease do job estende atomicamente a validade das reclamações pendentes associadas ao mesmo token. O serviço externo tem de deduplicar essa chave porque uma operação pode ter sido aceite antes da queda, embora a conclusão não tenha sido registada. Reclamações, conclusões e liberações exigem o lease activo; efeitos concluídos permanecem deduplicados.

## Requisitos

- Python 3.12 ou superior
- `pip` ou `uv`

## Execução local

```bash
python -m venv .venv
source .venv/bin/activate
pip install -e ".[dev]"
python -m fotu_worker
```

## Verificações

```bash
pytest
ruff check .
```

O worker deve permanecer independente do runtime Next.js e comunicar com a aplicação através de jobs e contratos versionados.

## Indexação facial

`fotu_worker.indexing.dispatch_one` é o handler de jobs `face_index`: reclama um job
com token de lease, valida enablement do evento e consentimento explícito de
indexação, processa a imagem e conclui o job com sucesso, falha permanente ou
falha transitória. A store de produção deve aplicar o token como fencing token no
claim/finish e implementar `transaction()` em PostgreSQL. O corpo transaccional
substitui todos os embeddings e memberships do asset, apagando primeiro os dados
anteriores; qualquer erro deve reverter ambas as alterações. A repetição do mesmo
job/asset fica assim idempotente e retoma após falha.

Os adaptadores PostgreSQL, object storage e execução contínua do dispatcher ainda
não fazem parte deste worker. O contrato não presume Redis: `JobQueue` representa
o contrato de jobs existente (claim com lease e finish condicionado pelo token).
O esquema mantém consentimento para indexação separado do consentimento para
submeter selfie/pesquisar. O índice só pode ser calculado com o primeiro activo e
com `events.face_indexing_enabled = true`; ambos negam por omissão.

Embeddings e metadados de modelos são apenas para servidor/worker, segregados por
evento e nunca são mecanismo de autenticação. Pesos não são incluídos no repositório.
