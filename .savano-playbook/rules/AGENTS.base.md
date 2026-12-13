# Regras Base de Engenharia — Ecossistema Savano

Este arquivo é o ponto de entrada das regras replicadas em `.savano-playbook/rules/` para todos os repositórios do ecossistema (`savano-store`, `vocabulando`, `savano-cine`).

## Rule 0.0 — Governança do Playbook & Replicação

- **Rule 0.1 — Fonte Única de Verdade:** Toda regra, restrição técnica ou processo recorrente descoberto durante o desenvolvimento de qualquer app (`savano-cine`, `vocabulando`, `savano-store`) deve ser trazido para o repositório `savano-playbook` e replicado para os demais repositórios.
- **Rule 0.2 — Propagação via Sync (Nunca editar artefatos gerados):** Repositórios consumidores não devem manter versões divergentes das regras globais. São **gerados pelo sync e jamais editados à mão**: `.savano-playbook/` (rules/playbooks), `.claude/skills/savano-*`, `.agents/skills/savano-*`, `.claude/commands/goal.md`, `.pi/prompts/goal.md`, `.agents/hooks*`, `.github/pull_request_template.md` e a entrada `.goal/` no `.gitignore`. Alterações em `rules/`, `playbooks/`, `skills/`, `templates/` ou `sync-targets.json` na branch `main` do `savano-playbook` disparam PRs automáticos para todos os alvos via `.github/workflows/sync-playbook.yml`. Ao encontrar um defeito em qualquer arquivo gerado, edite a **origem** no `savano-playbook` e deixe o sync propagar — edições diretas nos alvos são sobrescritas no próximo sync e bloqueadas pelo hook `pre-tool-guard` (`Rule 0.5`).
- **Rule 0.3 — Formato Conciso e Numerado:** Toda nova regra deve ser adicionada em um bloco de contexto (`Rule X.0`) com identificador específico (`Rule X.Y`), redação direta, objetiva e verificável.
- **Rule 0.4 — Onboarding de Novos Repositórios:** Todo novo repositório do ecossistema Savano deve ser cadastrado em `sync-targets.json`. O primeiro sync cria `.savano-playbook/`, `.claude/skills/savano-*`, `.agents/` e o `AGENTS.md` inicial (caso não exista), devendo o time criar `docs/backlog-exploratorio.md` e `docs/kanban.md` antes de iniciar o primeiro módulo (`Rule 3.1`–`Rule 3.2`).
- **Rule 0.5 — Automação Determinística & Economia de Tokens:** Preferir hooks determinísticos (`.agents/hooks.json`: `pre-tool-guard`, `post-edit-lint`, `session-sync-check`), Git hooks (`.githooks/`), skills sob demanda e scripts de validação (`scripts/check-rules.mjs`, `oxlint`) em vez de repetir instruções extensas ou gastar tokens revisando manualmente regras mecânicas (branch `main`, prefixo de commit, segredos, SHA pinning em workflows, Zod `.strict()` e anti-AI-slop).

## Índice dos Blocos de Regras

- `Rule 1.0` — APK Updates & Versionamento ([apk-updates-and-release.md](apk-updates-and-release.md))
- `Rule 2.0` — GitHub Releases (`gh`) & Catálogo Savano Store ([apk-updates-and-release.md](apk-updates-and-release.md))
- `Rule 3.0` — Fluxo de Trabalho, Kanban & Commits ([workflow-kanban.md](workflow-kanban.md); inclui `Rule 3.13` — Goal Mode `/goal`)
- `Rule 4.0` — Segurança by Design & Privacidade ([security-and-quality.md](security-and-quality.md))
- `Rule 5.0` — Qualidade, Acessibilidade, UX Mobile & Definition of Done ([security-and-quality.md](security-and-quality.md))
- `Rule 6.0` — Código Limpo, Nomenclatura & Arquitetura ([clean-code-and-architecture.md](clean-code-and-architecture.md))
- `Rule 7.0` — Runtime Local & Launcher Padronizado ([runtime-and-launcher.md](runtime-and-launcher.md))
- `Rule 8.0` — Frontend Design, Anti-AI-Slop & Polish ([frontend-design-and-polish.md](frontend-design-and-polish.md))
