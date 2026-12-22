# Roadmap do MVP

## Resultado esperado

Um fotógrafo consegue criar um evento, carregar fotografias, acompanhar o processamento e partilhar um link. Um participante autoriza o processamento, envia uma selfie e recebe uma galeria com as fotografias compatíveis, podendo descarregá-las.

## Milestones

### M0 — Fundação e decisões

Repositório, documentação, convenções, CI, ambiente local e decisões técnicas registadas.

### M1 — Núcleo de eventos e media

Contas de fotógrafos, eventos, importação directa, armazenamento privado, thumbnails e estados de processamento.

### M2 — Indexação e pesquisa facial

Worker assíncrono, detecção facial, embeddings, agrupamento por pessoa e pesquisa por selfie com consentimento.

### M3 — Entrega e experiência do participante

Link público seguro, galeria responsiva, downloads, estados vazios e mensagens de erro compreensíveis.

### M4 — Piloto e prontidão

Testes com dados controlados, avaliação do evento familiar, correcções de qualidade, segurança, privacidade, observabilidade e deploy.

## Fora do MVP

- pagamentos e catálogo comercial;
- subscrições;
- aplicação móvel nativa;
- reconhecimento de identidade civil;
- autenticação através de selfie;
- partilha social avançada;
- multi-região e optimizações de grande escala;
- integração Google Drive, salvo se for necessária para o piloto.

## Critérios de sucesso do piloto

- o fotógrafo consegue completar o fluxo sem intervenção técnica;
- o processamento é retomável e reporta erros por fotografia;
- a pesquisa devolve resultados relevantes para participantes autorizados;
- uma fotografia partilhada por várias pessoas não é duplicada fisicamente;
- nenhum dado biométrico é exposto indevidamente;
- a experiência funciona em telemóvel e em ligações móveis comuns;
- os resultados e falhas são medidos, não avaliados apenas por impressão visual.
