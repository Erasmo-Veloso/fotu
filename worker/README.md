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
