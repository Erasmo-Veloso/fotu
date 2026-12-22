# Fotu Worker

Worker Python responsável pelo processamento assíncrono de fotografias e tarefas de visão computacional.

## Estado actual

Esta é apenas a fundação do serviço. O worker ainda não contém um modelo facial nem processa dados reais. A escolha do fornecedor será feita na issue de avaliação de modelos, considerando licença, precisão, desempenho, custo e privacidade.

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
