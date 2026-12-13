---
description: Goal Mode — esgota todos os cartões pendentes do board sem pedir confirmações (Rule 3.13)
argument-hint: "[foco opcional]"
---

Ative o **Goal Mode** do Savano Playbook (`Rule 3.13`).

1. Localize e leia, nesta ordem:
   - `.savano-playbook/rules/workflow-kanban.md` (ou `rules/workflow-kanban.md` neste repositório), seção `Rule 3.13`.
   - A skill `savano-goal` em `.agents/skills/savano-goal/SKILL.md`, `.claude/skills/savano-goal/SKILL.md` ou `skills/goal/SKILL.md`.
   - `docs/kanban.md` e `docs/backlog-exploratorio.md`.
2. Rode o helper da skill para listar os cartões pendentes:

   ```bash
   node <diretório-da-skill>/scripts/pending-cards.mjs
   ```

   Use `--json` se precisar de saída estruturada.
3. Execute a fila até esgotar todos os cartões acionáveis, em ordem: `Em Andamento`/`Em Progresso`, depois `P0`, `P1` e `P2`.
4. Não peça confirmações. Escolha o caminho padrão mais seguro. Só pare por cancelamento explícito do usuário ou bloqueio externo real (credencial ausente, decisão irreversível, hardware/ambiente indisponível, risco de segurança ou ação destrutiva).
5. Se um cartão tiver um bloqueio crítico excepcional, mantenha **um** cartão em `Pendências`/`Bloqueado` no `docs/kanban.md` com o que falta, o que já foi tentado e o próximo passo verificável; siga para o próximo cartão. Ao final, faça uma segunda passada nesses bloqueios.
6. Só mova para `Concluído` com evidência dos checks. Faça commits semânticos em branch, abra PR com o template e `--assignee SAVANOo` e faça merge quando os checks passarem (`Rule 3.3`, `Rule 3.7`, `Rule 3.9`).
7. Encerre com `<!-- GOAL_COMPLETE -->` quando não houver mais cartão acionável (bloqueios remanescentes podem ficar no board) ou `<!-- GOAL_CANCELLED -->` se o usuário cancelar explicitamente.

Foco opcional: $ARGUMENTS
