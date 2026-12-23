# Preparação do piloto familiar

Este documento é um protocolo e não regista resultados. Não inserir fotos, selfies, embeddings, nomes, contactos ou segredos neste repositório, em fixtures, logs ou relatórios. Uma execução só pode usar material consentido e armazenado no local aprovado; o avaliador recebe exclusivamente os rótulos binários `actual` e `predicted`.

## Portas antes do piloto (todas obrigatórias)

- [ ] Responsável familiar e operador identificados; finalidade, participantes, duração e locais delimitados.
- [ ] Consentimento informado, específico, livre, documentado e revogável de cada participante; para menores, autorização do representante legal e assentimento adequado à idade. Recusa não afecta acesso a serviços.
- [ ] Revisão por profissional jurídico/privacidade em Angola da Lei n.º 22/11 (Protecção de Dados Pessoais), incluindo base legal, dados biométricos, direitos, transferências internacionais, subcontratantes e necessidade de autorização/notificação à Agência de Protecção de Dados. Esta lista não substitui parecer jurídico nem presume que o piloto está autorizado.
- [ ] Avaliação de impacto e minimização aprovadas; locais de armazenamento e acesso conhecidos; nenhum dado cru em telemetria.
- [ ] Procedimento testado de revogação, eliminação de originais, derivados, caches e cópias aplicáveis, com registo de confirmação sem conteúdo biométrico.
- [ ] Limite de confiança e fluxo de revisão humana definidos. Resultado incerto nunca desencadeia acção adversa; sem decisão exclusivamente automatizada.
- [ ] Modelo e artefacto identificados pelo nome/versão, SHA-256, fonte/licença, data de obtenção, transformações, configuração e ambiente. Sem proveniência completa: NO-GO.
- [ ] Backup cifrado e restauração testada; alertas, responsável de incidente e contacto de escalonamento confirmados.

## Execução e avaliação

Pré-registar hipótese, unidade de análise, critérios de inclusão, limiar, estratos relevantes, dimensão/amostragem, tratamento de inconclusivos e período. Separar calibração de avaliação; não ajustar o limiar no conjunto de avaliação. A amostra deve representar condições reais autorizadas sem recolha excessiva. Registar falsos positivos e falsos negativos com revisão humana segura. Não publicar cortes por grupo com amostras pequenas; documentar intervalos de confiança e limitações no relatório mantido no local aprovado.

Preparar um JSONL local com uma linha por decisão e apenas este formato:

```json
{"actual":"match","predicted":"non_match"}
```

Pode acrescentar `"stratum":"group_01"` a `group_20`, depois de mapear localmente as categorias autorizadas para códigos opacos. A ferramenta só aceita esse vocabulário e converte-o em `s001`…`s020`; nunca inclui o valor fornecido na saída. O mapa e o ficheiro de entrada ficam no local restrito e não são partilhados nem versionados. Não mapear nomes, emails, contactos, datas, idades exactas ou categorias raras; a validação rejeita nomes/emails pela regra fechada de códigos. Combinar ou suprimir grupos pequenos antes de partilhar; a ferramenta não aplica limiar de supressão automaticamente. Se todos os registos tiverem estrato, cada linha tem exactamente três campos; não misturar formatos.

Executar `npm run pilot:evaluate -- caminho/rotulado.jsonl`. O ficheiro permanece local e não deve ser versionado. A saída apresenta contagens/suporte e precisão, recall, FPR e FNR no agregado e por estrato. Precisão = TP/(TP+FP); recall = TP/(TP+FN); FPR = FP/(FP+TN); FNR = FN/(FN+TP). `null` indica denominador zero e impede aprovação dessa métrica. Precisão/recall dependem da prevalência da amostra; não comparar estratos sem considerar tamanho, incerteza e desenho amostral. Definir limites antes da avaliação; qualquer incumprimento ou amostra insuficiente resulta em NO-GO, nunca em limiar ajustado retrospectivamente. Não usar resultados como benchmark sem protocolo, amostra e revisão documentados.

## Go/no-go

**GO limitado** requer todas as portas acima, aprovação escrita do responsável e parecer jurídico aplicável, limiar pré-registado, validação de restauração e zero incidentes abertos de severidade alta. Também requer limites de precisão/recall/FPR/FNR definidos antes da avaliação e atingidos em cada estrato reportável, revisão humana operacional e caminho de eliminação demonstrado. Se qualquer denominador for zero, métrica falhar, houver consentimento ambíguo, fuga ou deriva do modelo: **NO-GO / suspender**, investigar e repetir avaliação aprovada. Não há resultados de benchmark neste pacote.

## Operação, retenção e observabilidade

- Retenção: definir prazo e evento de início por classe de dado antes da recolha. Eliminar ao expirar ou após revogação conforme parecer aplicável; manter apenas registo mínimo de execução/eliminação. Verificar lista de armazenamento primário, filas, caches e backups; documentar prazo de expiração/expurgo de backups. A restauração não pode ressuscitar dados cuja eliminação foi solicitada.
- Logs: apenas timestamp, código de operação, versão do modelo, resultado agregado, estado e identificador técnico aleatório de curta duração. Nunca conteúdo, biometria, identificadores pessoais, payloads, tokens ou URLs assinados. Acesso mínimo, cifragem, rotação e prazo definidos.
- Métricas: disponibilidade, latência, falhas por classe, fila, taxa de inconclusivos e agregados de qualidade com denominadores protegidos. Sem etiquetas pessoais; limiares/alertas e responsável devem ser definidos antes do piloto.
- Backup: cifrar em trânsito e repouso, restringir chaves/acesso, manter cópia isolada, definir RPO/RTO e retenção; auditar execução. Restaurar periodicamente num ambiente controlado, verificar integridade e permissões, reconciliar eliminações e registar duração/resultado sem dados pessoais.

## Deploy reproduzível

Fixar commit, Node/npm e dependências via lockfile; construir imagem imutável, guardar digest, configurar por ambiente sem segredos no repositório e promover o mesmo artefacto após aprovação. `/api/health` é apenas liveness do processo web: não verifica base de dados, cache ou worker e nunca constitui prova de readiness nem aprovação do piloto. Aplicar migrações compatíveis, verificações de dependências separadas, rollback para digest anterior e registo de operador/data. Antes de promover: lint, typecheck, testes, verificação de segredos, proveniência do modelo, configuração de privacidade, backup/restore e checklist de go/no-go. Deploy familiar deve ser isolado, limitado e reversível; não habilitar tráfego real por defeito.

## Melhorias priorizadas após o piloto

Copiar `pilot-improvements-template.md` para o repositório de trabalho aprovado; preencher apenas problemas agregados, sem dados biométricos. Priorizar risco de dano/privacidade primeiro, depois frequência, alcance e esforço. Toda alteração ao modelo exige nova proveniência e avaliação.
