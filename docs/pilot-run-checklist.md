# Checklist de execução e encerramento

## Preparação
- [ ] Portas legais, consentimento e avaliação de impacto de `pilot-readiness.md` aprovadas.
- [ ] Plano, amostra, limiar, estratos e métricas pré-registados; avaliador autorizado.
- [ ] Hash/proveniência do artefacto e configuração registados no registo restrito.
- [ ] Acessos mínimos, cifragem, backup, alerta, restauração e contacto de incidente verificados.
- [ ] Retenção, revogação e eliminação ensaiadas; limpeza de backups reconciliada.
- [ ] Executar `npm run pilot:validate`; guardar resultado no índice restrito `ops/evidence/index-template.md` copiado para o registo aprovado.
- [ ] Fixar commit, versão, proveniência/hash do modelo e digest de imagem; confirmar rollback conforme `ops/deploy.md`.

## Durante
- [ ] Participantes podem parar/retirar consentimento sem penalização.
- [ ] Revisão humana para inconclusivos; nenhum uso adverso automático.
- [ ] Monitorizar disponibilidade, latência, falhas, inconclusivos e incidentes sem dados pessoais.
- [ ] Pausar perante incidente, consentimento incerto, falha de integridade ou qualidade fora do limite.
- [ ] Executar `HEALTH_URL=... scripts/check-health.sh` como liveness apenas; verificar DB, cache e worker separadamente e registar cada um. Health 200 não é readiness nem GO. Executar `node scripts/check-metrics.mjs <métricas-agregadas.json> <limites-aprovados.json>`; exemplos de limites não são aprovação.
- [ ] Confirmar allowlist de logs: `printf '%s\\n' '{"event":"pilot_check","status":"ok","service":"web","version":"<commit>"}' | node scripts/redacted-log.mjs`; campo PII deve falhar.
- [ ] Registar comando, UTC, função do operador, versão/digest e referência restrita sem copiar payloads.

## Encerramento
- [ ] Parar ingestão e revogar credenciais temporárias.
- [ ] Calcular métricas localmente sobre rótulos consentidos; preservar apenas agregados aprovados.
- [ ] Confirmar eliminação de originais, derivados, caches e expiração/expurgo de backups.
- [ ] Preencher registos de incidentes e melhorias priorizadas no local aprovado.
- [ ] Responsável decide GO limitado, repetição ou NO-GO; decisão e limitações documentadas.
- [ ] Executar backup e restore real em DB descartável conforme `ops/deploy.md`; arquivar evidência restrita.
- [ ] Comando ausente/falhado, limite não aprovado, restore não executado, incidente alto aberto ou evidência ausente determina NO-GO.
