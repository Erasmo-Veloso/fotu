# Decisão: modelo facial para o MVP

**Estado:** selecção para protótipo controlado; não aprovado para produção
**Data:** 22 de Dezembro de 2026
**Âmbito:** detecção/alinhamento e embeddings para pesquisa de fotografias por selfie, executados no worker assíncrono. Não inclui autenticação biométrica.

## Decisão

Adoptar provisoriamente **OpenCV SFace** (`face_recognition_sface_2021dec.onnx`) como candidato do protótipo, com a detecção/alinhamento correspondente do OpenCV Zoo (`face_detection_yunet`). Os directórios dos dois modelos publicam licença Apache-2.0, incluindo uma licença específica junto dos ficheiros SFace e YuNet ([SFace](https://github.com/opencv/opencv_zoo/tree/main/models/face_recognition_sface), [YuNet](https://github.com/opencv/opencv_zoo/tree/main/models/face_detection_yunet)). Esta licença permite utilização comercial sujeita aos seus termos; antes de distribuir pesos ou uma imagem de deployment, preservar avisos e licenças aplicáveis.

Esta é uma decisão de elegibilidade e adequação arquitectural, não uma afirmação de precisão. Não foram executados pesos nem avaliadas fotografias do piloto. A promoção a produção fica condicionada ao ensaio descrito abaixo e à revisão das limitações.

## Critérios e comparação documental

Escala: **favorável**, **condicional** ou **desfavorável**. A avaliação usa critérios iguais para todos os candidatos: licença dos pesos para SaaS comercial; adequação ao worker Python e inferência local; possibilidade de reter somente embeddings por evento; evidência pública de desempenho relevante; e esforço/risco operacional. Não se inferiu licença dos pesos a partir da licença do código ou do invólucro.

| Candidato | Licença dos pesos e uso comercial | Adequação ao MVP | Evidência e limitações | Resultado |
| --- | --- | --- | --- | --- |
| OpenCV SFace + YuNet (artefactos OpenCV Zoo) | **Favorável documentalmente:** os directórios dos modelos publicam Apache-2.0. | ONNX/inferência local; pode ser integrado no worker Python atrás de `face_provider`. | SFace publica protocolo/resultados de referência, mas não estabelece desempenho nas fotos Fotu. A proveniência dos dados de treino e garantias sobre os direitos subjacentes não ficam suficientemente documentadas nas páginas consultadas. | **Seleccionado para protótipo**, sujeito a validação e revisão de proveniência. |
| InsightFace `buffalo_l` | **Desfavorável para o SaaS pretendido sem acordo:** o projecto declara que os modelos pré-treinados públicos são apenas para investigação não comercial, embora o código seja MIT. | Integração Python/ONNX conveniente e ligada ao caso de uso. | A restrição aplica-se a download automático e manual; licenciamento comercial separado pode ser solicitado ao fornecedor. | Excluído enquanto não houver licença comercial escrita. |
| CompreFace (FaceNet por omissão / builds com InsightFace) | **Condicional:** Apache-2.0 cobre o software CompreFace, mas a tabela de builds identifica modelos base e fontes separadamente; não demonstra que todos os pesos incluídos tenham autorização comercial compatível. | Serviço self-hosted HTTP/containers, maior superfície operacional que um provider dentro do worker. | Resultados publicados pelo projecto são benchmarks externos (por exemplo LFW), não uma comparação independente em imagens de eventos. | Não seleccionado; reavaliar apenas após fixar artefacto e licenças de todos os pesos. |

## Validação controlada antes de produção

Usar apenas fotografias do piloto obtidas com autorização e consentimento adequados. Congelar versão/hash dos pesos, código de pré-processamento, hardware, thresholds e conjunto de teste. Separar identidades entre calibração e teste; incluir variação real de iluminação, pose, distância, oclusão e qualidade, com cobertura de tons de pele. Medir, no mínimo, recall de detecção, falsa correspondência e correspondência perdida por identidade/evento, latência e memória; registar intervalos/tamanho da amostra e erros por condições relevantes. Comparar candidatos com o mesmo protocolo e não reutilizar as fotos de teste para ajustar thresholds. Não definir um limiar de produção até a equipa concordar com custos de falsos positivos e falsos negativos.

Este documento não contém resultados experimentais. Nenhum número de benchmark externo deve ser tratado como desempenho Fotu.

## Privacidade e arquitectura

- O processamento permanece assíncrono no worker Python e atrás do contrato `face_provider`; API e cliente não recebem embeddings.
- Embeddings são dados biométricos sensíveis, segregados por evento e sujeitos a consentimento, controlo de acesso, retenção e eliminação. Selfies temporárias devem ser eliminadas segundo a política do evento.
- Não usar selfie, embedding ou correspondência para autenticar utilizadores. A pesquisa só serve a finalidade de encontrar fotografias do evento.
- Não enviar imagens/embeddings a serviços externos nem incluir conteúdo biométrico em logs.
- A selecção técnica não substitui avaliação de conformidade e direitos sobre dados de treino, operação e dados pessoais nas jurisdições aplicáveis, incluindo Angola.

## Fallback

Se SFace não cumprir os critérios de qualidade/latência no piloto, ou se a proveniência/licença dos pesos não for aceitável após revisão, manter a interface `face_provider` e trocar o artefacto por um modelo com licença comercial explícita e proveniência documentada. Até essa selecção e validação, desactivar pesquisa facial para o evento afectado; manter descoberta manual/galeria como alternativa. InsightFace só pode voltar à lista após licença comercial escrita. Não adoptar CompreFace sem determinar a licença de cada peso efectivamente usado.

## Fontes primárias consultadas

- OpenCV Zoo, [SFace README e licença do directório](https://github.com/opencv/opencv_zoo/tree/main/models/face_recognition_sface) e [YuNet README e licença](https://github.com/opencv/opencv_zoo/tree/main/models/face_detection_yunet).
- InsightFace, [política de licença dos modelos](https://github.com/deepinsight/insightface/tree/master/python-package) e [model zoo](https://github.com/deepinsight/insightface/blob/master/python-package/docs/model_zoo.md): código MIT; pesos públicos para investigação não comercial.
- Exadel, [repositório/licença CompreFace](https://github.com/exadel-inc/CompreFace) e [builds e modelos suportados](https://github.com/exadel-inc/CompreFace/blob/master/custom-builds/README.md).
- Contexto interno: [arquitectura](architecture.md), [worker](../worker/README.md) e [roadmap](roadmap.md).
