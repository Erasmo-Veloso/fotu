# Contrato entre API e worker: jobs v1

Este documento e os fixtures em `contracts/jobs/v1/` definem a fronteira versionada entre a API TypeScript e o worker Python. Os fixtures JSON são partilhados pelos testes dos dois serviços. Os validadores estão em `lib/contracts/jobs.ts` e `worker/src/fotu_worker/contracts.py`.

## Envelope

Um job v1 contém `contract_version` (SemVer, actualmente `1.0.0`), `id`, `type`, `event_id`, `created_at` UTC ISO-8601 e `payload`. O único tipo definido é `face_index`; o payload contém `asset_id` e `group_ids` (lista de IDs opacos ou `null`, que significa resolver/manter associações segundo a política do worker). IDs são referências opacas, nunca caminhos, URLs assinados, bytes ou conteúdo biométrico. O worker obtém o asset por referência e volta a verificar autorização biométrica e âmbito do evento antes de processar.

## Estados e transições

Estados persistidos: `queued`, `running`, `succeeded`, `failed`. Criação começa em `queued`; claim elegível incrementa `attempts`, cria lease e muda para `running`. Sucesso termina em `succeeded`. Falha permanente ou esgotamento de tentativas termina em `failed`. Falha transitória com tentativas disponíveis liberta o lease e volta a `queued` com atraso exponencial limitado a 300 segundos. Lease expirado é recuperado para `queued` ou `failed`, conforme o limite de tentativas. Estados terminais não são reclamados.

Classes de retry: `transient` (infra-estrutura/rede/armazenamento; retry com backoff) e `permanent` (payload inválido, autorização ausente ou entrada/configuração que não pode ter sucesso; sem retry). O worker não deve classificar erro de autorização como transitório.

## Lease, fencing e efeitos

Cada claim devolve token de lease opaco e expiração. Conclusão, escrita do índice e operações de efeito verificam job, estado `running`, token actual e lease ainda válido. Um token antigo nunca pode concluir nem gravar após re-claim. Writes PostgreSQL de embeddings e memberships ocorrem numa transacção validada pelo lease. Uma operação externa usa chave idempotente estável `(job_id, effect_key)`; o consumidor do efeito deve deduplicar, porque uma queda pode ocorrer depois de aceitar o efeito e antes de registar a conclusão. Os efeitos concluídos permanecem deduplicados entre retries.

## Âmbito e privacidade

Todo o acesso e resultado é limitado ao `event_id` do job; referências de asset/grupo não autorizam atravessar eventos. O worker valida consentimento/autorização no evento no momento do processamento e a persistência mantém a mesma chave de evento. Payloads, erros e logs não incluem imagem, selfie, embedding, landmarks, tokens, URL assinada ou identificadores pessoais. Apenas IDs opacos e metadados operacionais mínimos são permitidos. Não serializar o objecto de erro bruto para logs/estado.

## Erro

O resultado de falha v1 é `{code: JobErrorCode, retryable: boolean}`, validado por `isJobErrorV1` / `parse_job_error_v1`; os códigos permitidos estão fechados no código-fonte e exemplificados em `contracts/jobs/v1/job-error.json`. `retryable` tem mapeamento único por código, definido igualmente em TypeScript e Python; combinações divergentes são inválidas tanto na validação como nas fronteiras de conclusão (`finishJob` e `PostgresJobQueue.finish`). São retryable `storage_unavailable`, `processing_failed` e `lease_expired`; os restantes códigos são permanentes. Não há campo de mensagem. Excepções nunca são transportadas nem persistidas. O código `last_error` contém somente um dos códigos seguros. A API converte códigos em texto de interface localmente. Sucesso não tem erro.

## Evolução

Mudanças compatíveis aditivas mantêm major `1`; validadores podem aceitar campos opcionais aditivos sem alterar semântica. Alteração incompatível de campos obrigatórios, enumeração ou significado cria `v2` em novo directório e novo `contract_version` major. API e worker suportam a versão anterior durante rollout; produtor só emite v2 quando os workers activos suportam v2. Nunca reinterpretar silenciosamente um major desconhecido. Os fixtures versionados são a prova de compatibilidade entre implementações.
