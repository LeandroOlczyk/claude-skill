# Skills para Claude — LeandroOlczyk

Catálogo de skills para o Claude, organizado como um marketplace de plugins do Claude Code. Cada plugin agrupa skills de um mesmo tema; você instala o catálogo uma vez e escolhe os plugins.

## Skills disponíveis

| Plugin | Skill | Comando | O que faz |
|---|---|---|---|
| `dev` | [orquestrador-dev](docs/orquestrador-dev.md) | `/dev:orquestrador-dev` | Divide pedidos de desenvolvimento e correção de bugs (com prints ou PDFs) em tarefas, delega cada uma ao modelo e esforço mais adequados para economizar tokens e termina com uma auditoria independente (UX, código limpo, segurança, eficiência na AWS e PCI quando há cartão). |

## Instalação

### Claude Code (recomendado)

No terminal:

```bash
claude plugin marketplace add LeandroOlczyk/claude-skill
claude plugin install dev@leandroolczyk-skills
```

Ou dentro de uma sessão do Claude Code, pelo comando `/plugin`. As skills ficam disponíveis com o prefixo do plugin, por exemplo `/dev:orquestrador-dev`.

Para receber atualizações, atualize o marketplace pelo `/plugin` ou com `claude plugin marketplace update leandroolczyk-skills`.

### Sem marketplace (cópia manual)

Copie a pasta da skill para o seu diretório pessoal de skills:

- Linux/macOS: `~/.claude/skills/`
- Windows: `%USERPROFILE%\.claude\skills\`

Exemplo: `plugins/dev/skills/orquestrador-dev` → `~/.claude/skills/orquestrador-dev`. Assim o comando fica sem prefixo: `/orquestrador-dev`.

### Claude (app/web)

Compacte a pasta da skill (por exemplo `plugins/dev/skills/orquestrador-dev`) em um `.zip` e envie na área de Skills das configurações, se a sua organização permitir.

## Estrutura do repositório

```
claude-skill/
├── .claude-plugin/
│   └── marketplace.json            catálogo: lista os plugins
├── README.md                       este arquivo
├── docs/
│   └── orquestrador-dev.md         documentação de cada skill
└── plugins/
    └── dev/                        plugin "dev"
        ├── .claude-plugin/
        │   └── plugin.json         nome, descrição e versão do plugin
        └── skills/
            └── orquestrador-dev/
                ├── SKILL.md
                ├── references/
                └── scripts/
```

## Como adicionar uma nova skill

1. **Escolha o plugin.** Skill do mesmo tema: crie a pasta em `plugins/<plugin>/skills/<nome-da-skill>/` com um `SKILL.md`. Tema novo: crie `plugins/<novo-plugin>/.claude-plugin/plugin.json` e adicione uma entrada em `.claude-plugin/marketplace.json` (o `name` da entrada deve ser igual ao `name` do `plugin.json`).
2. **Documente.** Crie `docs/<nome-da-skill>.md` e acrescente uma linha na tabela "Skills disponíveis".
3. **Valide.** Rode `claude plugin validate .` na raiz do repositório.
4. **Teste localmente** antes de publicar: `claude --plugin-dir ./plugins/<plugin>`.
5. **Publique uma versão.** Aumente o `version` no `plugin.json` do plugin alterado; quem já instalou só recebe a mudança quando a versão muda.

## Licença

Defina uma licença (por exemplo, MIT) antes de divulgar o repositório; sem ela, outras pessoas não têm permissão formal para usar o código.
