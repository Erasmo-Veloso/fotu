# Preparação para publicação gratuita

O objectivo inicial é um piloto com poucos fotógrafos e limites de utilização. O custo pode ser zero enquanto os recursos estiverem dentro das quotas gratuitas. O alojamento gratuito tem limites de capacidade e disponibilidade.

## Preparar

1. Criar uma conta [Oracle Cloud Free Tier](https://www.oracle.com/cloud/free/). Confirmar a disponibilidade de uma VM Always Free na região escolhida. O registo pode pedir um cartão para verificação. Evitar recursos pagos e confirmar as quotas antes de os criar. A Oracle pode recuperar instâncias gratuitas inactivas.
2. Preparar um domínio próprio quando possível. O piloto técnico pode usar um endereço temporário, desde que tenha HTTPS válido. Para enviar e-mails reais com o Resend é necessário verificar um domínio que controle. A verificação Google para acesso público ao Drive também pode exigir comprovação do domínio.
3. Criar uma conta [Resend](https://resend.com/pricing). O plano gratuito tem limites mensais e diários. Após verificar o domínio, guardar a chave da API no servidor como `RESEND_API_KEY` e o remetente em `FOTU_MAIL_FROM`.
4. Manter acesso ao projecto Google Cloud e configurar o endereço HTTPS público nas origens autorizadas do cliente OAuth. A aplicação usa `drive.readonly`, um âmbito restrito. Consultar os [requisitos do Google](https://developers.google.com/workspace/drive/api/guides/api-specific-auth) para publicação externa e eventual avaliação de segurança. Em modo de teste, configurar os utilizadores de teste permitidos.

## Publicação técnica

Uma VM pode alojar a aplicação Next.js, PostgreSQL, Redis e os processos Python. Confirmar a compatibilidade das dependências Python com a arquitectura da VM, sobretudo em ARM. Instalar um serviço de armazenamento compatível com S3 que suporte os formulários POST pré-assinados usados pelo Fotu, ou contratar armazenamento S3 compatível. O disco da VM é limitado e requer cópias de segurança externas. O S3Mock é apenas para desenvolvimento.

Configurar DNS e HTTPS com um proxy como Caddy. O proxy deve substituir `X-Real-IP` com o endereço real do cliente. Expor apenas HTTP/HTTPS e acesso administrativo protegido. Configurar `FOTU_TRUSTED_CLIENT_IP_HEADER=x-real-ip` apenas com esse proxy. Manter PostgreSQL, Redis, armazenamento administrativo e workers privados.

Configurar as variáveis de produção, incluindo `DATABASE_URL`, `REDIS_URL`, `S3_*`, `NEXT_PUBLIC_APP_URL`, `NEXT_PUBLIC_GOOGLE_CLIENT_ID`, os segredos de limpeza e as variáveis de pesquisa descritas no README. Usar segredos novos. Aplicar as migrações por ordem, instalar os modelos e dependências do worker, iniciar os processos e agendar as tarefas de limpeza.

Antes de convidar fotógrafos, testar registo com e-mail real, recuperação, importação, publicação, pesquisa autorizada e restauro de uma cópia de segurança. Confirmar a política de privacidade, consentimento dos participantes, retenção e eliminação de dados. Limitar o número de fotografias do piloto e acompanhar espaço, CPU e custos.

## Alternativas gratuitas

[Neon](https://neon.com/docs/introduction/plans) oferece PostgreSQL gratuito com quotas de computação, armazenamento e transferência. [Render](https://render.com/docs/free) tem alojamento web gratuito com suspensão por inactividade e restrições para serviços de fundo. [Cloudflare R2](https://developers.cloudflare.com/r2/pricing/) tem uma quota gratuita de armazenamento, mas [não suporta POST de formulários pré-assinados](https://developers.cloudflare.com/r2/api/s3/presigned-urls/). A integração actual precisaria de adaptação e testes para R2.
