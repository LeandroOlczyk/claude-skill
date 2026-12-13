# Pagamentos com cartão: PCI DSS e tokenização

Base: PCI DSS v4.0.1 (versão contra a qual se valida hoje; há revisão em andamento no PCI SSC, então confira o documento vigente em pcisecuritystandards.org antes de cada projeto), o Information Supplement "PCI DSS Tokenization Guidelines" e o "Tokenization Product Security Guidelines". Números de requisito abaixo referem-se à v4.0.1. Esta referência orienta o desenvolvimento; quem valida a conformidade é o QSA ou o adquirente.

## 1. Decisão número 1: manter o PAN fora dos nossos servidores
O objetivo padrão é que o número completo do cartão (PAN) e o código de segurança vão do navegador direto para o PSP (Stripe, Adyen, Pagar.me, Mercado Pago, Cielo, Rede, Getnet, PagBank etc.), e o backend receba só um token.

| Modelo de captura | Quem desenha a página do cartão | Questionário típico | Recomendação |
|---|---|---|---|
| Redirecionamento para checkout do PSP | PSP | SAQ A | Melhor para reduzir escopo |
| Iframe / campos hospedados do PSP (hosted fields) | PSP, dentro da nossa página | SAQ A (com o critério de scripts abaixo) | Padrão recomendado para UX própria |
| Formulário nosso com JS que envia direto ao PSP (direct post / JS que monta o formulário) | Nós | SAQ A-EP | Só com justificativa |
| Backend recebe o PAN (API direta, cofre próprio) | Nós | SAQ D ou ROC | Exige ADR, escopo PCI completo e aprovação do usuário |

- O nível do lojista (e se basta SAQ ou é preciso ROC com QSA) é definido pelas bandeiras e pelo adquirente conforme o volume. Pergunte ao usuário.
- Critério de elegibilidade do SAQ A (revisão de jan/2025): o lojista confirma que seu site não é suscetível a ataques de scripts que afetem o e-commerce. Na prática, aplique na página que hospeda o iframe/redirecionamento os controles de scripts da seção 4 e documente.
- Pix e boleto não são cartão e não entram no PCI DSS, mas seguem as mesmas regras de webhooks assinados e idempotência da seção 5.

## 2. O que pode e o que não pode ser guardado
| Dado | Pode guardar? | Observação |
|---|---|---|
| Token do PSP (payment method, customer, card id) | Sim | Trate como credencial: quem tem acesso pode cobrar |
| Bandeira, últimos 4 dígitos, mês/ano de validade, nome no cartão | Sim, sem o PAN | Suficiente para exibir "Visa final 4242" |
| BIN (6 ou 8 primeiros) | Com cuidado | Exibir no máximo BIN + últimos 4 (req. 3.4.1) |
| PAN completo | Não, salvo cenário SAQ D | Se guardado: ilegível (token, truncamento, hash com chave ou criptografia forte — 3.5.1) e retenção mínima (3.2.1) |
| CVV/CVC, trilha, PIN | Nunca | Proibido após a autorização, mesmo criptografado (3.3.1) |

## 3. Tokenização
- Prefira os tokens do PSP e, quando disponíveis via PSP, network tokens das bandeiras (VTS, MDES): atualizam cartão vencido/reemitido e costumam melhorar aprovação.
- Recorrência e compra com um clique: guarde o token com o consentimento do cliente; marque transações como iniciadas pelo cliente (CIT) ou pelo lojista (MIT) conforme a API do PSP (stored credential).
- Tokens que permitem cobrar ("high-value tokens") não são PAN, mas exigem: acesso restrito por perfil, auditoria de uso, limites e alertas de cobranças anormais, e nunca expostos ao front-end de outro cliente.
- Cofre de tokens próprio (só com ADR): o token não pode ser derivável do PAN (sem fórmula reversível, resistente a força bruta); o sistema de tokenização e o cofre ficam no escopo PCI, segregados em conta/VPC própria; detokenização restrita a poucos serviços, com MFA para acesso humano, registrada e revisada; chaves em HSM/KMS com gestão de chaves (3.6, 3.7); diagrama mostrando onde o PAN existe em claro.

## 4. Página de pagamento e scripts (6.4.3 e 11.6.1)
- Inventário de todos os scripts carregados na página de pagamento e na página que hospeda o iframe, com justificativa de cada um; scripts não autorizados não carregam.
- Content-Security-Policy restritiva (script-src e frame-src só com origens necessárias, sem `unsafe-inline` e sem curingas amplos) e Subresource Integrity em scripts de terceiros com versão fixa.
- Detecção de alteração de scripts e cabeçalhos HTTP da página de pagamento, com alerta (semanal no mínimo ou conforme análise de risco).
- Sem tags de marketing, chat, mapas de calor ou analytics na página de pagamento. Em SPA, scripts carregados em outras rotas continuam ativos no checkout: isole o checkout (rota com carregamento limpo ou subdomínio).
- Proteja a página contra adulteração: build reprodutível, dependências travadas, deploy por pipeline, S3/CloudFront sem escrita pública.

## 5. Backend Node.js
- A API recebe só token/ids do PSP; valide que nenhum campo de PAN chegue (rejeite payloads com sequência de 13 a 19 dígitos que passe no Luhn).
- Logs: redact de PAN, CVV, tokens, cabeçalhos de autorização e corpo de requisições de pagamento; nunca logar payload bruto do PSP. Rode `scripts/scan-pan.mjs` antes da auditoria.
- Webhooks do PSP: verificar assinatura, rejeitar repetição (timestamp + id), processar de forma idempotente, responder rápido e processar em fila.
- Idempotency key em toda criação de cobrança, captura, estorno e cancelamento; conciliação diária PSP × ERP.
- Valores de cobrança, parcelamento e juros calculados no backend (nunca confiar no valor vindo do front).
- Credenciais do PSP no Secrets Manager, uma por ambiente; chaves de teste nunca em produção e vice-versa.
- Antifraude e autenticação 3DS conforme o PSP e as regras do adquirente; trate desafios e retornos 3DS no fluxo de UX.
- Proteção contra card testing: rate limit por IP/cliente/dispositivo no endpoint de pagamento, CAPTCHA/antibot do PSP, alerta de picos de recusas.

## 6. Ambiente e processos (quando houver escopo PCI)
- Segmentação: componentes do escopo (CDE) em conta AWS/VPC separada; tudo que se conecta a eles também entra no escopo.
- AWS é provedor de serviços validado no PCI DSS, mas a responsabilidade é compartilhada; obtenha o AOC no AWS Artifact. CloudWatch Logs data protection pode mascarar números de cartão; Amazon Macie detecta cartões em buckets S3.
- MFA para todo acesso ao CDE (8.4.2); senhas com no mínimo 12 caracteres (8.3.6); acesso por menor privilégio.
- TLS forte em toda transmissão de dados de cartão (4.2.1).
- WAF ou solução automatizada na frente de aplicações web públicas (6.4.2).
- Inventário de software próprio e componentes de terceiros (6.3.2); treinamento e revisão de código seguros (6.2.x); PAN real nunca em ambientes de teste (6.5.5).
- Logs de auditoria com revisão automatizada (10.x); varreduras ASV trimestrais (11.3.2) e teste de invasão anual (11.4).
- Gestão de terceiros: AOC anual do PSP e matriz de responsabilidades (12.8); plano de resposta a incidentes cobrindo vazamento de cartão (12.10).

## 7. Documentos que a skill mantém em docs/pci/
- `fluxo-de-dados.md`: diagrama de onde o dado de cartão entra, por onde passa e onde vira token.
- `escopo.md`: modelo de captura, SAQ esperado, componentes no escopo, nível do lojista informado pelo usuário.
- `scripts-checkout.md`: inventário e justificativa dos scripts da página de pagamento.
- `terceiros.md`: PSP, antifraude, data do AOC de cada um e matriz de responsabilidades.
