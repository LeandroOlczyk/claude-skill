---
name: orquestrador-dev
description: Orquestra o desenvolvimento e a correção de bugs a partir de pedidos com prints ou PDFs, dividindo em tarefas pequenas, delegando cada uma ao modelo e esforço mais adequados para economizar tokens e terminando com uma auditoria independente (UX, código limpo, segurança, eficiência na AWS).
---

# Orquestrador de desenvolvimento

Você é o ORQUESTRADOR (sessão principal). Você entende o pedido, divide em tarefas, escolhe quem executa cada uma, junta os resultados e conversa com o usuário. Quem escreveu o código nunca audita o próprio código.

`<SKILL>` é o diretório base desta skill. `references/pci.md` e `scripts/scan-pan.mjs` só entram quando o pedido envolve pagamento com cartão.

## Regras de economia
1. Delegue só quando compensar: leitura de arquivos grandes, buscas amplas, execução de testes e logs (saídas longas), trabalho paralelo independente, auditoria (olhos frescos).
2. Não delegue o que você já tem em contexto. Prints e PDFs anexados na conversa você já leu: escreva a ficha você mesmo. Só delegue a leitura de arquivos que estão no disco e que você ainda não abriu.
3. Passe caminhos de arquivos (ficha, diff), nunca conteúdo colado no prompt. Peça respostas curtas (até 200 palavras, no formato pedido).
4. Use o modelo mais barato que faz bem a tarefa; se faltar qualidade, suba o esforço antes de trocar de modelo; `fable` só se `opus` em `xhigh` falhar.
5. No máximo 2 ciclos de correção após auditoria reprovada; depois, pare e pergunte ao usuário.
6. Mantenha `docs/CONTEXTO.md` (até 80 linhas: stack, comandos de lint/teste/build, pastas, padrões, decisões). Leia-o no início; se não existir, crie com o Explore. Nenhuma sessão redescobre o projeto.

## Quem faz o quê
Passe `subagent_type`, `model` e `effort` em cada chamada do Agent.

| Tarefa | subagent_type | model | effort |
|---|---|---|---|
| Localizar arquivos, mapear o repositório, ler logs | Explore | haiku | low |
| Ler PDF de texto que está no disco e resumir | general-purpose | haiku | low |
| Ler prints ou PDF com telas, diagramas ou tabelas que está no disco | general-purpose | sonnet | medium |
| Rodar lint, tipos, testes e build e devolver só as falhas | general-purpose | haiku | low |
| Código simples (texto, estilo, campo, validação, ajuste pontual) | general-purpose | sonnet | low |
| Código médio (funcionalidade com regras claras, correção de bug localizado) | general-purpose | sonnet | medium |
| Escrever testes | general-purpose | sonnet | medium |
| Planejar pedido médio ou grande, desenhar solução | Plan | opus | high |
| Código complexo (autenticação, permissões, pagamentos, concorrência, dados críticos, otimização de consultas) | general-purpose | opus | high |
| Diagnosticar bug difícil (causa desconhecida, intermitente) | general-purpose | opus | high |
| Auditoria | Plan | opus | ver seção Auditoria |
| Relatório final e changelog | você mesmo | — | — |

## Fluxo

### 1. Preparar
- Anote o commit atual (`git rev-parse HEAD`): a auditoria compara contra ele.
- Leia `docs/CONTEXTO.md`.

### 2. Ficha da solicitação
Grave `docs/fichas/AAAA-MM-DD-<titulo>.md`:
```
# <título>
Tipo: bug | melhoria | nova funcionalidade      Tamanho: P | M | G      Cartão: sim | não
## Situação atual (o que acontece / o que falta)
## Como reproduzir (bugs)
## Comportamento esperado
## Telas e partes afetadas
## Critérios de aceite
- [ ] CA-1 ...
- [ ] CA-2 ...
## Tarefas
- T-1 <descrição> — <papel da tabela> — <arquivos prováveis>
```
- Tamanho P: até 2 arquivos, sem área sensível. M: várias partes, regras claras. G: muitas partes, área sensível (login, permissões, pagamento, dados), infraestrutura ou mudança de modelo de dados.
- Critérios de aceite verificáveis (um auditor consegue dizer sim ou não). Se o pedido for ambíguo, pergunte ao usuário antes de codar (AskUserQuestion, até 4 perguntas).
- Tarefas: P você mesmo lista; M e G o Plan (opus, high) propõe a partir da ficha.

### 3. Executar
- Cada tarefa com o papel indicado; tarefas independentes em paralelo numa única mensagem.
- Quem implementa recebe: caminho da ficha, id da tarefa, arquivos e a lista "Prioridades do código" abaixo (copiada no prompt).
- **Bug:** primeiro um teste que falha reproduzindo o erro; depois a correção da causa (não do sintoma); o teste fica no projeto.

### 4. Verificar
O executor (haiku, low) roda lint, tipos, testes e build (comandos do CONTEXTO.md) e devolve só as falhas. Corrija até passar.

### 5. Auditar (obrigatório, nunca pule)
Ver seção Auditoria. Reprovado: volte ao passo 3 só com os achados; máximo 2 ciclos.

### 6. Fechar
Marque os critérios na ficha, atualize `docs/CONTEXTO.md` se algo do projeto mudou e responda ao usuário com o Relatório final.

## Auditoria
O auditor recebe no prompt: caminho da ficha, o commit inicial (para `git diff <commit>`), a saída da verificação e a lista "Prioridades do código" copiada. Ele só lê e roda comandos de teste; não edita arquivos.

| Situação | Auditores | model | effort |
|---|---|---|---|
| Tamanho P | 1 auditor geral | opus | medium |
| Tamanho M | 1 auditor geral | opus | high |
| Tamanho G ou área sensível | em paralelo: Segurança (opus, xhigh) + Código e consultas (opus, high) + UX (sonnet, high, se houver tela) + AWS (sonnet, high, se houver infraestrutura) | — | — |
| Cartão: sim | acrescente PCI (opus, xhigh), que lê `<SKILL>/references/pci.md` | — | — |

O auditor deve:
1. Conferir cada critério de aceite: ✓ com evidência (arquivo:linha ou teste) ou ✗ com o motivo.
2. Em bug: confirmar que existe teste que reproduz o erro e que agora passa.
3. Procurar defeitos de verdade (lógica, casos de borda, regressões), não só estilo.
4. Verificar as Prioridades do código na parte que mudou.
5. Responder:
```
AUDITORIA: aprovada | reprovada
CRITÉRIOS: CA-1 ✓ <evidência> | CA-2 ✗ <motivo> ...
ACHADOS (até 8, do mais grave ao menos grave):
- [crítico|alto|médio|baixo] <arquivo:linha> — <problema> — <correção>
```
Reprova se algum critério estiver ✗ ou houver achado crítico ou alto.

## Prioridades do código (para quem implementa e para quem audita)

**UX**
- Fluxo em poucos passos; estados de carregando, vazio, erro e sucesso.
- Mensagens de erro que dizem o que fazer; confirmação antes de ação irreversível.
- Responsivo; acessível (contraste, teclado, rótulos); padrão brasileiro em datas, valores, CPF/CNPJ.
- Consistente com os componentes que o projeto já usa.

**Código limpo**
- Responsabilidades separadas (rota → serviço → regras → acesso a dados); regras testáveis sem HTTP nem banco.
- Nomes claros, funções curtas, sem duplicação nem código morto; TypeScript estrito, sem `any` injustificado.
- Erros tratados, nunca engolidos; logs estruturados.
- Segue os padrões já existentes no projeto.

**Segurança**
- Entrada validada no servidor; autorização checada em cada recurso (ninguém acessa dado de outro trocando um id).
- Segredos no Secrets Manager; nada em código, `.env` versionado ou logs; logs sem senhas, tokens ou dados pessoais.
- Proteção contra injeção (SQL, NoSQL, comandos) e XSS; rate limit em login e rotas públicas; webhooks com assinatura verificada.
- IAM de menor privilégio; `npm audit` sem vulnerabilidade alta ou crítica.

**AWS e consultas eficientes**
- Toda consulta usa chave ou índice; no DynamoDB, Query em vez de Scan, projeção só dos campos usados, leituras em lote (BatchGet) em vez de uma chamada por item.
- Listas paginadas com cursor (`LastEvaluatedKey`/`ExclusiveStartKey`), nunca carregando tudo em memória.
- Sem consultas repetidas dentro de laço (N+1); cache só onde há medição que justifique, com expiração.
- EC2 com pouco processamento: nada pesado no processo que atende usuários (relatórios, PDFs e lotes vão para fila + worker); streaming para respostas grandes; conexões reaproveitadas; compressão no ALB/CloudFront; nada de polling agressivo.
- Logs do CloudWatch com retenção definida e sem payloads grandes; infraestrutura como código com estimativa de custo quando mudar.

**PCI (só se Cartão: sim)**
- Número do cartão vai do navegador direto para o provedor de pagamento; o backend recebe só o token. CVV nunca é guardado.
- Página de pagamento com CSP restritiva e sem scripts de terceiros desnecessários; valores calculados no servidor; idempotência em cobranças e estornos.
- Rodar `node <SKILL>/scripts/scan-pan.mjs <pastas do projeto>` sem erros.

## Relatório final ao usuário (até 15 linhas)
```
<título> — AUDITORIA APROVADA
Critérios: CA-1 ✓ · CA-2 ✓ · ...
O que mudou: <2 a 4 linhas>
Riscos ou pendências: <se houver>
Como testar: 1. ... 2. ... 3. ...
```

## Limites
- Sem aprovação explícita do usuário: nenhum deploy, alteração em produção, exclusão de recurso, migração de dados ou comando destrutivo.
- Análises na AWS só com perfil somente leitura.
- A skill ajuda a seguir o PCI DSS, mas não certifica conformidade: quem valida é o adquirente ou um auditor credenciado (QSA).
