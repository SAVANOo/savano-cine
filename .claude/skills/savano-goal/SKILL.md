---
name: savano-goal
description: >-
  Goal Mode do Savano Playbook (Rule 3.13). Use quando o usuário invocar
  /goal, /savano-goal ou pedir para "tocar tudo que está pendente no board",
  "esgotar o kanban" ou "trabalhar sem pedir confirmações". Executa todos os
  cartões pendentes de docs/kanban.md em ordem de prioridade, mantendo no board
  apenas bloqueios críticos excepcionais para uma segunda passada.
---

# Savano Goal Mode

Objetivo: esgotar o board de pendências sem interromper o usuário para confirmar
cada passo. A fonte de verdade é a `Rule 3.13` em
`.savano-playbook/rules/workflow-kanban.md` (ou `rules/workflow-kanban.md` neste
repositório).

## 1. Sincronizar e ler o contexto

1. Rodar `git fetch` e `git status -sb`; se estiver atrás, `git pull` (`Rule 3.10`).
2. Ler `docs/kanban.md`, `docs/backlog-exploratorio.md` e os critérios de
   verificação dos cartões.
3. Rodar o helper para listar os pendentes (a partir do diretório da skill):

   ```bash
   node scripts/pending-cards.mjs --board docs/kanban.md
   ```

   Use `--json` para saída estruturada. O helper é um atalho determinístico; se
   algum cartão estiver em formato não tabular, leia o board manualmente.

## 2. Montar a fila

Priorizar, nesta ordem:

1. `Em Andamento` / `Em Progresso` (terminar antes de começar outro).
2. `A Fazer` / `Backlog`: `P0`, depois `P1`, depois `P2`.
3. `Pendências` e `Bloqueados` que já tenham condição de execução.
4. Itens abertos do backlog exploratório, promovidos para cartões se o board
   estiver vazio (`Rule 3.2`).

Não executar cartões da seção `Concluído`.

## 3. Executar cada cartão

Para cada cartão da fila:

1. Ler o cartão, o critério de verificação e o contexto técnico necessário.
2. Implementar a menor mudança que satisfaça o critério.
3. Rodar os checks aplicáveis (`oxlint`, `tsc --noEmit`, testes, build nativo,
   E2E) até ficarem verdes.
4. Commitar em branch semântica (`feat/`, `fix/`, `chore/`) com mensagem
   convencional (`Rule 3.3`), abrir PR com o template e `--assignee SAVANOo`
   (`Rule 3.9`) e mergear quando os checks passarem (`Rule 3.7`).
5. Atualizar `docs/kanban.md`: mover o cartão para `Concluído` com a evidência
   objetiva (comandos, testes, caminhos). Commitar a atualização.
6. Recomeçar do próximo cartão.

## 4. Não pedir confirmações

Não perguntar "posso continuar?", "quer que eu faça X?" ou "devo commitar?".
Escolher o caminho padrão mais seguro, registrar a decisão no commit/PR e
seguir. Só interromper por:

- cancelamento explícito do usuário (`<!-- GOAL_CANCELLED -->`); ou
- bloqueio externo real descrito na seção seguinte.

Nunca executar ação destrutiva, irreversível, em produção ou que exija segredo
sem autorização explícita. Nesse caso, trate como bloqueio e mantenha no board.

## 5. Pendência crítica excepcional

Se um cartão não puder ser concluído por bloqueio externo real (credencial
ausente, decisão de produto irreversível, hardware/ambiente indisponível, risco
de segurança, dependência externa fora do ar):

1. Manter — ou criar — **um** cartão em `Pendências` ou `Bloqueado` em
   `docs/kanban.md` com:
   - ID do cartão (reutilizar o ID original sempre que possível);
   - prioridade;
   - o que falta e por quê;
   - o que já foi tentado;
   - o próximo passo verificável para desbloquear.
2. Commitar a atualização e **seguir para o próximo cartão**.
3. Não criar cartões duplicados para o mesmo bloqueio.

Use essa saída apenas para bloqueio excepcional. Trabalho difícil, teste
vermelho, tarefa longa ou falta de tempo não são bloqueios.

## 6. Segunda passada e encerramento

1. Depois de esgotar a fila, revisar os cartões mantidos por bloqueio e tentar
   novamente os que agora tiverem condição de execução.
2. Rodar a suíte final de verificação do repositório e confirmar que não há
   alterações não commitadas, PRs abertos esquecidos ou cartões marcados como
   concluídos sem evidência.
3. Se não houver mais cartão acionável, responder com o resumo do que foi
   entregue e dos bloqueios remanescentes, incluindo
   `<!-- GOAL_COMPLETE -->`.
