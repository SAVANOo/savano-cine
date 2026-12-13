---
name: savano-goal
description: >-
  Goal Mode do Savano Playbook (Rule 3.13). Use quando o usuário invocar
  /goal, /savano-goal ou pedir para "tocar tudo que está pendente no board",
  "esgotar o kanban" ou "trabalhar sem pedir confirmações". Esgota
  docs/kanban.md com orquestração determinística e contexto limpo por cartão,
  mantendo no board apenas bloqueios críticos excepcionais para uma segunda
  passada.
---

# Savano Goal Mode

Objetivo: esgotar o board de pendências sem interromper o usuário para confirmar
cada passo, gastando o mínimo de tokens. A fonte de verdade é a `Rule 3.13` em
`.savano-playbook/rules/workflow-kanban.md` (ou `rules/workflow-kanban.md` neste
repositório).

## 0. Arquitetura: duas rotas, uma regra

O Goal Mode tem dois caminhos. **Sempre prefira o caminho A.**

| | Caminho A — runner (preferido) | Caminho B — in-session (fallback) |
| --- | --- | --- |
| Quem decide a fila | código (`goal-run.mjs`) | o modelo |
| Contexto por cartão | limpo, processo novo | o mesmo, acumulando |
| Custo em tokens | O(trabalho do cartão) | O(trabalho × nº de cartões) |
| Requer | binário `pi` disponível | qualquer harness |

Por que o runner gasta menos:

1. **Loop em código:** nenhum token para "ler o board e decidir o próximo".
2. **Contexto limpo por cartão:** sem context rot e sem reenviar diffs/logs antigos.
3. **Prefixo estável:** o contrato do worker é byte-idêntico para todos os
   filhos, então o cache de prompt do provedor reusa o mesmo prefixo.
4. **Memória compacta:** só *digests* de cartões anteriores viajam para o filho.
5. **Verificação determinística:** cartão entregue = cartão que deixou de
   aparecer em `pending-cards.mjs`. Nada de confiar no relato do modelo.

Nunca rode o caminho B por conveniência quando o A está disponível; o B existe
para harnesses sem `pi` e para quando o runner falhar.

## 1. Caminho A — runner determinístico

A partir do diretório da skill:

```bash
node scripts/pending-cards.mjs                 # inspeção da fila
node scripts/goal-run.mjs --dry-run            # mostra o plano e o prompt do próximo cartão
node scripts/goal-run.mjs                      # executa até esgotar
```

Opções úteis:

- `--max-cards <n>` — limita a execução (bom para lotes).
- `--only <ids>` — executa cartões específicos.
- `--model <pattern>` — roteia modelo (barato para cartões mecânicos).
- `--verify <cmd>` — comando extra de verificação por cartão (repetível).
- `--resume last` — retoma a última execução, pulando o que já foi entregue.
- `--json` — resumo final estruturado.

O runner:

1. Lê o board via `pending-cards.mjs` (fonte única de verdade).
2. Escolhe **um** cartão: `Em Andamento`/`Em Progresso`, depois `P0`, `P1`, `P2`.
3. Abre uma sessão limpa (`pi --mode json -p`) com o contrato do worker.
4. Re-lê o board e verifica a entrega de forma independente.
5. Registra o resultado em `.goal/runs/<runId>/` e segue para o próximo cartão.
6. Ao final, faz a segunda passada nos bloqueios e escreve `summary.md`.

`.goal/` é artefato local de execução (log, prompts, sessões dos filhos).
Mantenha fora do Git: adicione `.goal/` ao `.gitignore` do repositório.

## 2. Caminho B — execução in-session (fallback)

Use apenas quando o runner não estiver disponível. Mesmo assim, preserve a
disciplina de contexto:

1. `git fetch` e `git status -sb`; se estiver atrás, `git pull` (`Rule 3.10`).
2. Ler `docs/kanban.md` **uma vez** por lote; depois trabalhe só com o helper.
3. Para cada cartão: ler o critério, implementar, rodar os checks, commitar em
   branch semântica, abrir/mergear PR e mover o cartão para `Concluído` com
   evidência objetiva (`Rule 3.3`, `Rule 3.7`, `Rule 3.9`).
4. Depois de cada cartão, escreva um **digest de 5 linhas** e rode `/compact`.
   Não re-leia o board inteiro nem arquivos já lidos.

## 3. Contrato de saída (obrigatório no caminho A)

O worker termina a mensagem final exatamente com um destes blocos:

```markdown
<!-- GOAL_CARD_DONE id=<ID> -->
## Evidência
- <comando> → <resultado objetivo>
## Digest
- até 5 linhas: o que mudou, decisões, armadilhas
```

```markdown
<!-- GOAL_CARD_BLOCKED id=<ID> -->
## Bloqueio
- Falta: ...
- Tentado: ...
- Próximo passo verificável: ...
## Digest
- até 5 linhas
```

O runner trata como `unverified` — e tenta de novo — qualquer execução que emita
`GOAL_CARD_DONE` sem remover o cartão do board.

## 4. Fonte de verdade e verificação

- **Entregue:** o cartão não aparece mais em `pending-cards.mjs`.
- **Commit:** `HEAD` mudou em relação ao início do cartão.
- **Worktree limpo:** `git status --porcelain` sem nada além de `.goal/`.
- **Checks extras:** todo `--verify <cmd>` precisa passar.

Se qualquer item falhar, o resultado é `unverified` ou `failed`, nunca `done`.

## 5. Não pedir confirmações

Não perguntar "posso continuar?", "quer que eu faça X?" ou "devo commitar?".
Escolher o caminho padrão mais seguro, registrar a decisão no commit/PR e
seguir. Só interromper por:

- cancelamento explícito do usuário (`<!-- GOAL_CANCELLED -->`); ou
- bloqueio externo real descrito na seção seguinte.

Nunca executar ação destrutiva, irreversível, em produção ou que exija segredo
sem autorização explícita. Nesse caso, trate como bloqueio e mantenha no board.

## 6. Pendência crítica excepcional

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

Isso é exceção para bloqueio real. Trabalho difícil, teste vermelho, tarefa
longa ou falta de tempo não são bloqueios.

## 7. Segunda passada e encerramento

1. Depois de esgotar a fila, revisar os cartões bloqueados/falhos e tentar
   novamente os que agora tiverem condição de execução.
2. Confirmar que não há alterações não commitadas, PRs abertos esquecidos ou
   cartões marcados como concluídos sem evidência.
3. Encerrar com exatamente um marcador:
   - `<!-- GOAL_COMPLETE -->` — board esgotado.
   - `<!-- GOAL_PARTIAL -->` — limite de cartões atingido com trabalho entregue.
   - `<!-- GOAL_STALLED -->` — nada entregue e ainda há cartão acionável.
   - `<!-- GOAL_CANCELLED -->` — cancelamento explícito do usuário.

Responder com o resumo do que foi entregue e dos bloqueios remanescentes.
