# Orquestrador de desenvolvimento para Claude (`orquestrador-dev`)

Skill para o Claude que organiza o desenvolvimento e a correção de bugs em projetos Node.js na AWS gastando menos tokens. Você descreve o pedido (com prints ou PDFs, se quiser), e a skill:

1. transforma o pedido numa **ficha** com critérios de aceite verificáveis;
2. divide o trabalho em **tarefas pequenas**;
3. entrega cada tarefa ao **modelo e nível de esforço mais adequados** (Haiku para tarefas mecânicas, Sonnet para código simples e médio, Opus para o que é complexo ou sensível);
4. roda lint, tipos, testes e build;
5. faz uma **auditoria independente**: um Opus que não escreveu o código confere cada critério de aceite e as prioridades do projeto, e pode reprovar a entrega;
6. devolve um **relatório curto** com o que mudou e como testar.

## Por que economiza tokens

- A sessão principal (orquestrador) só entende, decide e junta resultados; o trabalho repetitivo vai para modelos mais baratos.
- Na API, o Sonnet 5.5 custa metade do Opus 5.5 por token, e o Haiku 5.5 cerca de 2,5% (prompts de até 100 mil tokens).
- Saídas longas (buscas, logs, testes) ficam dentro dos subagentes; a sessão principal recebe só resumos.
- Os subagentes recebem caminhos de arquivos, não conteúdo colado.
- `docs/CONTEXTO.md` guarda o essencial do projeto, para nenhuma sessão redescobri-lo.
- No máximo 2 ciclos de correção após uma auditoria reprovada; depois a skill para e pergunta.

Estimativa (não medida) em relação a usar Opus em esforço alto em tudo: cerca de 30% menos tokens e cerca de 55% menos custo. Meça no seu projeto com `/usage` no Claude Code, que mostra o consumo por subagente.

## Fluxo

```
Pedido (+ prints/PDFs)
   │
   ▼
1. Preparar ──── anota o commit inicial, lê docs/CONTEXTO.md
2. Ficha ─────── docs/fichas/AAAA-MM-DD-titulo.md
                 tipo, tamanho (P/M/G), critérios de aceite CA-1, CA-2…, tarefas
3. Executar ──── cada tarefa com o modelo/esforço da tabela; tarefas independentes em paralelo
                 bug: primeiro um teste que reproduz o erro, depois a correção
4. Verificar ─── Haiku roda lint, tipos, testes e build e devolve só as falhas
5. Auditar ───── Opus independente, somente leitura ── reprovada? volta ao passo 3 (máx. 2 vezes)
6. Fechar ────── marca os critérios, atualiza o CONTEXTO.md, relatório final
```

## Quem faz o quê

| Tarefa | Agente | Modelo | Esforço |
|---|---|---|---|
| Localizar arquivos, mapear o repositório, ler logs | Explore | Haiku | low |
| Ler PDF de texto que está no disco | general-purpose | Haiku | low |
| Ler prints ou PDF com telas/diagramas que está no disco | general-purpose | Sonnet | medium |
| Rodar lint, tipos, testes e build | general-purpose | Haiku | low |
| Código simples (texto, estilo, validação, ajuste pontual) | general-purpose | Sonnet | low |
| Código médio e correção de bug localizado | general-purpose | Sonnet | medium |
| Escrever testes | general-purpose | Sonnet | medium |
| Planejar pedidos médios e grandes | Plan | Opus | high |
| Código complexo (autenticação, permissões, pagamentos, concorrência, otimização de consultas) | general-purpose | Opus | high |
| Diagnosticar bug difícil | general-purpose | Opus | high |

## Auditoria

| Tamanho do pedido | Auditoria |
|---|---|
| P (até 2 arquivos, sem área sensível) | 1 auditor Opus, esforço medium |
| M (várias partes, regras claras) | 1 auditor Opus, esforço high |
| G ou área sensível | especialistas em paralelo: Segurança (Opus, xhigh), Código e consultas (Opus, high), UX (Sonnet, high, se houver tela), AWS (Sonnet, high, se houver infraestrutura) |
| Envolve cartão | + auditor PCI (Opus, xhigh) |

O auditor:
- confere cada critério de aceite com evidência (arquivo:linha ou teste);
- em bugs, confirma que existe um teste que reproduz o erro e agora passa;
- procura defeitos reais (lógica, casos de borda, regressões), não só estilo;
- verifica as prioridades do projeto na parte alterada;
- reprova se algum critério falhar ou houver achado crítico ou alto.

## Prioridades verificadas

Quem implementa e quem audita usam as mesmas listas:

- **UX:** poucos passos, estados de carregando/vazio/erro/sucesso, mensagens que dizem o que fazer, responsivo e acessível, padrão brasileiro em datas, valores e CPF/CNPJ.
- **Código limpo:** responsabilidades separadas, nomes claros, funções curtas, TypeScript estrito, erros tratados, padrões do projeto respeitados.
- **Segurança:** validação no servidor, autorização por recurso, segredos no Secrets Manager, proteção contra injeção e XSS, rate limit, menor privilégio, `npm audit` limpo.
- **AWS e consultas eficientes:** Query com chave ou índice (sem Scan), projeção só dos campos usados, leitura em lote, paginação por cursor (`LastEvaluatedKey`), sem N+1, nada pesado no processo que atende usuários no EC2, streaming, conexões reaproveitadas, retenção de logs definida.
- **PCI DSS (só quando há cartão):** o número do cartão vai direto para o provedor de pagamento e o backend recebe só o token; CVV nunca é guardado; página de pagamento com CSP restritiva; varredura com `scripts/scan-pan.mjs`. Detalhes em `orquestrador-dev/references/pci.md`.

## Estrutura do repositório

```
.
├── README.md                     este arquivo
└── orquestrador-dev/             a skill (copie esta pasta para instalar)
    ├── SKILL.md                  instruções do orquestrador
    ├── references/
    │   └── pci.md                PCI DSS e tokenização (lido só quando há cartão)
    └── scripts/
        └── scan-pan.mjs          procura números de cartão em código e logs
```

## Instalação

**Claude Code**
- Só para você: copie a pasta `orquestrador-dev` para `~/.claude/skills/` (no Windows, `%USERPROFILE%\.claude\skills\`).
- Para um projeto: copie para `.claude/skills/` na raiz do projeto e faça commit, para o time inteiro usar.

**Claude (app/web)**
- Compacte a pasta `orquestrador-dev` em um `.zip` e envie na área de Skills das configurações, se a sua organização permitir.

**Requisitos no projeto:** git (a auditoria compara contra o commit inicial) e Node.js (para o `scan-pan.mjs`).

## Como usar

No Claude Code, chame pelo nome ou deixe o Claude acionar quando o pedido combinar:

```
/orquestrador-dev O relatório de vendas trava quando filtro mais de 3 meses. Print em anexo.
```

```
/orquestrador-dev Implementar a tela de cadastro de clientes conforme o PDF em docs/pedidos/cadastro.pdf
```

Dicas para gastar menos:
- Deixe a sessão principal em `/effort medium`; o planejamento e a auditoria sobem o esforço sozinhos.
- PDFs grandes: salve no projeto e cite o caminho em vez de anexar na conversa, para um modelo mais barato ler.
- Na primeira execução a skill cria `docs/CONTEXTO.md`; revise e ajuste os comandos de lint, teste e build.

## Script `scan-pan.mjs`

```
node orquestrador-dev/scripts/scan-pan.mjs <pasta-ou-arquivo> [...]
```

Procura sequências que parecem números de cartão (validação de Luhn e prefixos de bandeiras), mostrando só o número mascarado. Ignora `node_modules`, `.git`, builds e arquivos binários. Retorna código 1 se encontrar possível número real; cartões de teste conhecidos fora de pastas de teste geram apenas aviso.

## Limites

- Nenhum deploy, alteração em produção, exclusão de recurso, migração de dados ou comando destrutivo sem aprovação explícita.
- Análises na AWS só com perfil somente leitura.
- A skill ajuda a seguir o PCI DSS, mas não certifica conformidade: quem valida é o adquirente ou um auditor credenciado (QSA).
- Os percentuais de economia são estimativas; o resultado real depende do projeto e do tipo de pedido.
