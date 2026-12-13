---
description: Goal Mode — esgota os cartões pendentes do board sem pedir confirmações (Rule 3.13)
argument-hint: "[foco opcional: ids, prioridade ou área]"
---

Ative o **Goal Mode** do Savano Playbook (`Rule 3.13`).

## 1. Localize a skill e a regra

- Skill: `.agents/skills/savano-goal/SKILL.md`, `.claude/skills/savano-goal/SKILL.md` ou `skills/goal/SKILL.md`.
- Regra: `.savano-playbook/rules/workflow-kanban.md` (seção `Rule 3.13`) ou `rules/workflow-kanban.md`.

## 2. Caminho preferido — runner determinístico

Contexto limpo por cartão = menos tokens. A partir do diretório da skill:

```bash
node scripts/goal-run.mjs --dry-run   # plano + prompt do próximo cartão
node scripts/goal-run.mjs             # executa até esgotar
```

Regras do caminho A:

1. **Não reimplemente a fila.** O runner lê o board, escolhe a ordem em código,
   abre uma sessão nova por cartão (`pi --mode json -p`) e verifica a entrega de
   forma independente.
2. Acompanhe a saída e só intervenha como operador: derrube o processo se o
   usuário cancelar.
3. Traduza o foco em flags (`--only T-12,T-15`, `--max-cards 3`); não invente
   opções.
4. Se o runner reportar `failed`/`unverified` recorrente, leia
   `.goal/runs/<runId>/summary.md` e o `cards.jsonl` antes de decidir qualquer
   coisa — não refaça o cartão manualmente por conta própria.

## 3. Fallback — in-session

Use **apenas** se o runner não puder rodar (binário `pi` ausente ou falha de
ambiente). Siga `SKILL.md` seção 2: fila via `pending-cards.mjs`, um cartão por
vez, digest de 5 linhas no fim de cada um e `/compact` entre cartões. Nunca
arraste o contexto de um cartão para o próximo.

## 4. Regras de comportamento

- Não peça confirmações ("posso continuar?", "devo commitar?"). Escolha o
  caminho padrão mais seguro e registre a decisão no commit/PR.
- Só interrompa por cancelamento explícito do usuário ou bloqueio externo real
  (credencial ausente, decisão irreversível, hardware/ambiente indisponível,
  risco de segurança, ação destrutiva).
- Nunca execute ação destrutiva, em produção ou que exija segredo sem
  autorização explícita.

## 5. Encerramento

Reproduza o marcador impresso pelo runner — `<!-- GOAL_COMPLETE -->`,
`<!-- GOAL_PARTIAL -->`, `<!-- GOAL_STALLED -->` ou `<!-- GOAL_CANCELLED -->` —
e um resumo curto: cartões entregues, bloqueios remanescentes e o caminho do
`summary.md`.

Foco opcional: $ARGUMENTS
