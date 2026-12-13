#!/usr/bin/env node
/**
 * Goal Mode Runner — Rule 3.13
 *
 * Orquestra o board de forma DETERMINÍSTICA e roda cada cartão em uma sessão
 * limpa e isolada (`pi --mode json -p`). O runner é o cérebro: ele — não um LLM
 * — decide qual cartão vem agora, verifica a evidência e escreve o log. Cada
 * cartão custa apenas o próprio trabalho, nunca a história dos anteriores.
 *
 * Economia de tokens (por que isto é mais barato que um Goal Mode in-session):
 *   1. O loop é código: nenhum token gasto para "ler o board e decidir".
 *   2. Contexto limpo por cartão: sem context rot, sem reenvio de diffs antigos.
 *   3. Prefixo estável: o contrato do worker é um arquivo idêntico para todos os
 *      filhos, então o cache de prompt do provedor reusa o mesmo prefixo.
 *   4. Memória compacta: só digests de cartões anteriores viajam para o filho.
 *   5. Fonte de verdade determinística: cartão entregue = cartão que deixou de
 *      aparecer em `pending-cards.mjs`. Nada de "confie no relato do modelo".
 *
 * Uso:
 *   node goal-run.mjs [--board docs/kanban.md] [--max-cards 0] [--dry-run]
 *
 * Só roda quando o binário `pi` está disponível; fora do pi, use o caminho
 * in-session da Rule 3.13 / SKILL.md.
 */

import { spawn, execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

import { loadCards } from './pending-cards.mjs';

const RUNNER_VERSION = 1;
const MAX_ARGV_SAFE = 24000;

const DEFAULTS = {
  board: 'docs/kanban.md',
  backlog: 'docs/backlog-exploratorio.md',
  logDir: '.goal/runs',
  rules: null,
  cwd: process.cwd(),
  maxCards: 0,
  maxAttempts: 2,
  maxStalls: 24,
  timeoutMin: 45,
  memory: 8,
  tools: 'read,bash,edit,write,grep,find,ls',
  model: null,
  thinking: null,
  ephemeral: false,
  dryRun: false,
  json: false,
  secondPass: true,
  only: [],
  verify: [],
  gitExclude: ['.goal'],
  resume: null,
  quiet: false,
  allowNested: false,
};

const MARKER_DONE = /<!--\s*GOAL_CARD_DONE\s+id=([^\s>]+)\s*-->/i;
const MARKER_BLOCKED = /<!--\s*GOAL_CARD_BLOCKED\s+id=([^\s>]+)\s*-->/i;

// ---------------------------------------------------------------------------
// Utilidades
// ---------------------------------------------------------------------------

function nowIso() {
  return new Date().toISOString();
}

function stamp(date = new Date()) {
  const pad = (n, size = 2) => String(n).padStart(size, '0');
  return [
    date.getFullYear(),
    pad(date.getMonth() + 1),
    pad(date.getDate()),
    '-',
    pad(date.getHours()),
    pad(date.getMinutes()),
    pad(date.getSeconds()),
  ].join('');
}

function normalizeId(value) {
  return String(value ?? '').trim().toUpperCase();
}

function formatTokens(count) {
  const n = Number(count) || 0;
  if (n < 1000) return String(n);
  if (n < 10000) return `${(n / 1000).toFixed(1)}k`;
  if (n < 1000000) return `${Math.round(n / 1000)}k`;
  return `${(n / 1000000).toFixed(1)}M`;
}

function formatDuration(ms) {
  const total = Math.round((Number(ms) || 0) / 1000);
  const min = Math.floor(total / 60);
  const sec = total % 60;
  if (min >= 60) return `${Math.floor(min / 60)}h${String(min % 60).padStart(2, '0')}`;
  return min > 0 ? `${min}m${String(sec).padStart(2, '0')}` : `${sec}s`;
}

function firstLine(text, max = 160) {
  const line = String(text ?? '')
    .split(/\r?\n/)
    .map((item) => item.trim())
    .find(Boolean);
  if (!line) return '';
  return line.length > max ? `${line.slice(0, max - 1)}…` : line;
}

// Progresso vai para stderr quando a saída final é JSON.
let logsToStderr = false;

function log(message) {
  const stream = logsToStderr ? process.stderr : process.stdout;
  stream.write(`${message}\n`);
}

function runCapture(command, args, cwd) {
  try {
    const stdout = execFileSync(command, args, {
      cwd,
      encoding: 'utf8',
      timeout: 15000,
      stdio: ['ignore', 'pipe', 'ignore'],
    });
    return { ok: true, stdout: stdout.trim(), code: 0 };
  } catch (error) {
    return {
      ok: false,
      stdout: String(error?.stdout ?? '').trim(),
      code: typeof error?.status === 'number' ? error.status : 1,
      error: error instanceof Error ? error.message : String(error),
    };
  }
}

function runShell(command, cwd, timeoutMs) {
  return new Promise((resolve) => {
    const child = spawn(command, {
      cwd,
      shell: true,
      stdio: ['ignore', 'pipe', 'pipe'],
      env: process.env,
    });
    let out = '';
    let err = '';
    let settled = false;
    const finish = (result) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(result);
    };
    const timer = setTimeout(() => {
      try {
        child.kill('SIGKILL');
      } catch {
        /* ignore */
      }
      finish({ ok: false, code: null, output: `${out}\n${err}`.trim(), timedOut: true });
    }, Math.max(1000, timeoutMs));
    child.stdout?.on('data', (chunk) => {
      out += String(chunk);
    });
    child.stderr?.on('data', (chunk) => {
      err += String(chunk);
    });
    child.on('error', (error) => {
      finish({ ok: false, code: null, output: error.message, spawnError: true });
    });
    child.on('close', (code) => {
      finish({ ok: code === 0, code, output: `${out}\n${err}`.trim() });
    });
  });
}

// ---------------------------------------------------------------------------
// Argumentos
// ---------------------------------------------------------------------------

function parseArgs(argv) {
  const options = { ...DEFAULTS, help: false };
  const numeric = new Set(['maxCards', 'maxAttempts', 'maxStalls', 'timeoutMin', 'memory']);

  const assign = (key, raw) => {
    if (numeric.has(key)) {
      const value = Number(raw);
      if (!Number.isFinite(value) || value < 0) {
        throw new Error(`Valor inválido para --${key}: ${raw}`);
      }
      options[key] = Math.floor(value);
      return;
    }
    options[key] = raw;
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (!arg.startsWith('-')) {
      options.board = arg;
      continue;
    }

    const [flag, inlineValue] = arg.includes('=') ? arg.split(/=(.*)/s) : [arg, undefined];
    const takeValue = () => {
      if (inlineValue !== undefined) return inlineValue;
      i += 1;
      return argv[i];
    };

    switch (flag) {
      case '--help':
      case '-h':
        options.help = true;
        break;
      case '--json':
        options.json = true;
        break;
      case '--dry-run':
        options.dryRun = true;
        break;
      case '--ephemeral':
        options.ephemeral = true;
        break;
      case '--no-second-pass':
        options.secondPass = false;
        break;
      case '--quiet':
        options.quiet = true;
        break;
      case '--allow-nested':
        options.allowNested = true;
        break;
      case '--board':
        options.board = takeValue();
        break;
      case '--backlog':
        options.backlog = takeValue();
        break;
      case '--log-dir':
        options.logDir = takeValue();
        break;
      case '--rules':
        options.rules = takeValue();
        break;
      case '--cwd':
        options.cwd = takeValue();
        break;
      case '--max-cards':
        assign('maxCards', takeValue());
        break;
      case '--max-attempts':
        assign('maxAttempts', takeValue());
        break;
      case '--max-stalls':
        assign('maxStalls', takeValue());
        break;
      case '--timeout-min':
        assign('timeoutMin', takeValue());
        break;
      case '--memory':
        assign('memory', takeValue());
        break;
      case '--tools':
        options.tools = takeValue();
        break;
      case '--model':
        options.model = takeValue();
        break;
      case '--thinking':
        options.thinking = takeValue();
        break;
      case '--only':
        options.only.push(
          ...String(takeValue() ?? '')
            .split(',')
            .map((id) => normalizeId(id))
            .filter(Boolean)
        );
        break;
      case '--verify':
        options.verify.push(String(takeValue() ?? ''));
        break;
      case '--git-exclude':
        options.gitExclude.push(String(takeValue() ?? ''));
        break;
      case '--resume':
        options.resume = takeValue();
        break;
      default:
        throw new Error(`Opção desconhecida: ${flag}`);
    }
  }

  if (options.maxAttempts < 1) options.maxAttempts = 1;
  options.cwd = path.resolve(options.cwd);
  return options;
}

function usage() {
  log(`Goal Mode Runner (Rule 3.13)

Uso:
  node goal-run.mjs [opções]

Opções:
  --board <path>        Board de origem (padrão: docs/kanban.md)
  --backlog <path>      Backlog exploratório (padrão: docs/backlog-exploratorio.md)
  --log-dir <dir>       Diretório de execuções (padrão: .goal/runs)
  --rules <path>        Regras do playbook (auto: .savano-playbook/rules, rules/)
  --cwd <dir>           Diretório de trabalho (padrão: cwd)
  --max-cards <n>       Limite de cartões nesta execução (0 = todos)
  --max-attempts <n>    Tentativas por cartão (padrão: 2)
  --timeout-min <n>     Timeout por cartão em minutos (padrão: 45)
  --memory <n>          Digests anteriores injetados no filho (padrão: 8)
  --tools <lista>       Allowlist de tools do filho (padrão: read,bash,edit,write,grep,find,ls)
  --model <pattern>     Modelo do filho (permite rotear modelo barato por cartão)
  --thinking <nível>    Thinking level do filho
  --only <ids>          Executa somente estes IDs (separados por vírgula)
  --verify <cmd>        Comando de verificação extra (repetível)
  --git-exclude <path>  Caminho ignorado na checagem de worktree limpo (padrão: .goal)
  --resume <runId|last> Retoma uma execução anterior
  --ephemeral           Filhos sem sessão persistida (--no-session)
  --dry-run             Mostra o plano e o prompt do primeiro cartão sem executar
  --no-second-pass      Desliga a segunda passada em bloqueios
  --json                Saída final em JSON
  --quiet               Silencia progresso (mantém o resumo final)
  -h, --help            Esta ajuda

Ambiente:
  PI_BIN                Caminho explícito do binário do pi
`);
}

// ---------------------------------------------------------------------------
// Localizar o pi
// ---------------------------------------------------------------------------

function resolvePi() {
  if (process.env.PI_BIN) {
    return { command: process.env.PI_BIN, args: [], source: 'PI_BIN' };
  }

  const names = process.platform === 'win32' ? ['pi.cmd', 'pi.exe', 'pi'] : ['pi'];
  const dirs = String(process.env.PATH ?? '')
    .split(path.delimiter)
    .filter(Boolean);

  for (const dir of dirs) {
    for (const name of names) {
      const candidate = path.join(dir, name);
      if (!fs.existsSync(candidate)) continue;
      const launcher = path.join(path.dirname(candidate), 'pi-launcher.js');
      if (fs.existsSync(launcher)) {
        return { command: process.execPath, args: [launcher], source: launcher };
      }
      return { command: candidate, args: [], source: candidate, needsShell: process.platform === 'win32' };
    }
  }

  return null;
}

// ---------------------------------------------------------------------------
// Prompt do worker
// ---------------------------------------------------------------------------

const WORKER_CONTRACT = `Você é um worker do Goal Mode do Savano Playbook (Rule 3.13).

Escopo: execute EXATAMENTE UM cartão — o descrito na mensagem do usuário. Não
comece outro cartão, não faça refactor fora do escopo, não reescreva regras.

Procedimento:
1. Leia o cartão, o critério de verificação e apenas o contexto técnico necessário.
2. Implemente a menor mudança que satisfaça o critério.
3. Rode os checks aplicáveis (lint, typecheck, testes, build nativo, E2E) até ficarem verdes.
4. Commite em branch semântica (feat/, fix/, chore/) com mensagem convencional (Rule 3.3).
5. Abra PR com o template do repositório e \`--assignee SAVANOo\`; faça merge quando os checks passarem (Rule 3.7, Rule 3.9).
6. Atualize o board movendo o cartão para a seção de concluídos com a evidência objetiva (comandos, testes, caminhos). O board é a única fonte de verdade: o cartão só conta como entregue quando DEIXA de aparecer em \`pending-cards.mjs\`. Não altere outros cartões.
7. Nunca peça confirmação. Nunca execute ação destrutiva, irreversível, em produção ou que exija segredo novo.
8. Se houver bloqueio externo real (credencial ausente, decisão de produto irreversível, hardware/ambiente indisponível, risco de segurança), mova o cartão para Pendências/Bloqueado com o que falta, o que já foi tentado e o próximo passo verificável.

Contrato de saída — obrigatório, no fim da mensagem final, exatamente um destes:

Sucesso:
<!-- GOAL_CARD_DONE id=<ID> -->
## Evidência
- <comando> → <resultado objetivo>
## Digest
- até 5 linhas: o que mudou, decisões tomadas, armadilhas encontradas

Bloqueio:
<!-- GOAL_CARD_BLOCKED id=<ID> -->
## Bloqueio
- Falta: ...
- Tentado: ...
- Próximo passo verificável: ...
## Digest
- até 5 linhas

Não escreva nada depois do bloco de saída. O runner verifica a entrega de forma
independente: um marcador de sucesso sem o cartão removido do board conta como
falha.`;

function buildCardPrompt(card, context) {
  const { board, rulesRel, memory, phase, previousNotes, options } = context;
  const lines = [];

  lines.push(`# Goal Mode — cartão ${card.id}`);
  lines.push('');
  lines.push(`- Board: \`${board}\` (linha ${card.line}, seção "${card.section}")`);
  lines.push(`- Prioridade: ${card.priority}`);
  lines.push(`- Fase: ${phase === 'second-pass' ? 'segunda passada (bloqueio anterior)' : 'execução'}`);
  lines.push('');
  lines.push('## Cartão');
  lines.push(card.card || '(sem descrição — derive do critério)');
  lines.push('');
  lines.push('## Critério de verificação');
  lines.push(card.criterion || '(não informado no board — derive do cartão e registre no commit)');
  lines.push('');

  if (rulesRel) {
    lines.push('## Regras do playbook');
    lines.push(`Leia sob demanda \`${rulesRel}\` (Rule 3.3 commits, 3.7 merge, 3.9 PR, 3.13 Goal Mode).`);
    lines.push('Não leia o arquivo inteiro sem necessidade: abra só as seções aplicáveis.');
    lines.push('');
  }

  lines.push('## Memória compacta da execução');
  if (memory.length === 0) {
    lines.push('(primeiro cartão desta execução — sem histórico)');
  } else {
    for (const entry of memory) {
      lines.push(`- ${entry.cardId} [${entry.outcome}] ${entry.digest || entry.summary || '(sem digest)'}`);
    }
  }
  lines.push('');

  if (previousNotes) {
    lines.push('## Por que a tentativa anterior falhou');
    lines.push(previousNotes);
    lines.push('');
  }

  lines.push('## Fechamento');
  lines.push(
    `Termine com \`<!-- GOAL_CARD_DONE id=${card.id} -->\` ou \`<!-- GOAL_CARD_BLOCKED id=${card.id} -->\` seguindo o contrato do sistema.`
  );

  if (options.dryRun) {
    lines.push('');
    lines.push('(dry-run: nada será executado)');
  }

  return lines.join('\n');
}

// ---------------------------------------------------------------------------
// Execução do filho
// ---------------------------------------------------------------------------

function buildPiArgs(prompt, context) {
  const { options, runDir, sessionId } = context;
  const args = ['--mode', 'json', '-p'];

  if (options.ephemeral) {
    args.push('--no-session');
  } else {
    args.push('--session-dir', path.join(runDir, 'sessions'));
    if (sessionId) args.push('--session-id', sessionId);
  }

  if (options.model) args.push('--model', options.model);
  if (options.thinking) args.push('--thinking', options.thinking);
  if (options.tools) args.push('--tools', options.tools);
  args.push('--append-system-prompt', path.join(runDir, 'worker.md'));

  let promptArg = prompt;
  const promptPath = path.join(runDir, 'prompts', `${sessionId || 'card'}.md`);
  fs.mkdirSync(path.dirname(promptPath), { recursive: true });
  fs.writeFileSync(promptPath, prompt, 'utf8');
  // Prompts longos não cabem em argv no Windows; o anexo `@path` é equivalente.
  if (prompt.length > MAX_ARGV_SAFE) {
    promptArg = `@${promptPath}`;
  }

  args.push(promptArg);
  return args;
}

function runChild(pi, piArgs, cwd, timeoutMs, hooks = {}) {
  return new Promise((resolve) => {
    const command = pi.command;
    const args = [...pi.args, ...piArgs];
    const startedAt = Date.now();

    let child;
    try {
      child = spawn(command, args, {
        cwd,
        env: { ...process.env, PI_GOAL_RUNNER: '1' },
        stdio: ['ignore', 'pipe', 'pipe'],
        shell: Boolean(pi.needsShell),
        windowsHide: true,
      });
    } catch (error) {
      resolve({
        code: null,
        signal: null,
        stdout: '',
        stderr: '',
        spawnError: error instanceof Error ? error.message : String(error),
        timedOut: false,
        durationMs: Date.now() - startedAt,
      });
      return;
    }

    const result = {
      code: null,
      signal: null,
      stdout: '',
      stderr: '',
      spawnError: null,
      timedOut: false,
      durationMs: 0,
    };

    let settled = false;
    let buffer = '';

    const finish = () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      result.durationMs = Date.now() - startedAt;
      resolve(result);
    };

    const timer = setTimeout(() => {
      result.timedOut = true;
      try {
        child.kill('SIGKILL');
      } catch {
        /* ignore */
      }
    }, Math.max(60000, timeoutMs));

    child.stdout.on('data', (chunk) => {
      const text = String(chunk);
      result.stdout += text;
      buffer += text;
      let index = buffer.indexOf('\n');
      while (index >= 0) {
        const line = buffer.slice(0, index);
        buffer = buffer.slice(index + 1);
        if (line.trim()) hooks.onLine?.(line);
        index = buffer.indexOf('\n');
      }
    });

    child.stderr.on('data', (chunk) => {
      result.stderr += String(chunk);
    });

    child.on('error', (error) => {
      result.spawnError = error instanceof Error ? error.message : String(error);
      finish();
    });

    child.on('close', (code, signal) => {
      if (buffer.trim()) hooks.onLine?.(buffer);
      result.code = code;
      result.signal = signal;
      finish();
    });

    hooks.attachAbort?.(() => child.kill('SIGTERM'));
  });
}

function parseChildOutput(stdout) {
  const usage = {
    input: 0,
    output: 0,
    cacheRead: 0,
    cacheWrite: 0,
    reasoning: 0,
    totalTokens: 0,
    cost: 0,
    turns: 0,
  };
  let finalText = '';
  let errorMessage = null;

  const handleMessage = (message) => {
    if (!message || message.role !== 'assistant') return;
    usage.turns += 1;
    const u = message.usage ?? {};
    usage.input += Number(u.input) || 0;
    usage.output += Number(u.output) || 0;
    usage.cacheRead += Number(u.cacheRead) || 0;
    usage.cacheWrite += Number(u.cacheWrite) || 0;
    usage.reasoning += Number(u.reasoning) || 0;
    usage.totalTokens += Number(u.totalTokens) || 0;
    usage.cost += Number(u.cost?.total) || 0;
    const text = (Array.isArray(message.content) ? message.content : [])
      .filter((part) => part && part.type === 'text')
      .map((part) => String(part.text ?? ''))
      .join('\n')
      .trim();
    if (text) finalText = text;
  };

  for (const line of String(stdout ?? '').split(/\r?\n/)) {
    if (!line.trim()) continue;
    let event;
    try {
      event = JSON.parse(line);
    } catch {
      continue;
    }
    if (event.type === 'message_end') {
      handleMessage(event.message);
    } else if (event.type === 'agent_end') {
      for (const message of event.messages ?? []) handleMessage(message);
      if (event.willRetry === false && event.error) {
        errorMessage = String(event.error);
      }
    }
  }

  return { usage, finalText, errorMessage };
}

function parseContract(finalText, cardId) {
  const done = MARKER_DONE.exec(finalText);
  const blocked = MARKER_BLOCKED.exec(finalText);
  const marker = done ? 'done' : blocked ? 'blocked' : null;
  const markerId = normalizeId(done?.[1] ?? blocked?.[1] ?? '');

  return {
    marker,
    markerId,
    markerMatchesCard: marker ? markerId === normalizeId(cardId) : true,
    evidence: extractSection(finalText, /^##\s+Evid[eê]ncia\s*$/i),
    blockNotes: extractSection(finalText, /^##\s+Bloqueio\s*$/i),
    digest: extractSection(finalText, /^##\s+Digest\s*$/i, 6),
  };
}

function extractSection(text, headingRegex, maxLines = 12) {
  const lines = String(text ?? '').split(/\r?\n/);
  const start = lines.findIndex((line) => headingRegex.test(line.trim()));
  if (start < 0) return '';
  const collected = [];
  for (let i = start + 1; i < lines.length; i += 1) {
    const line = lines[i];
    if (/^#{1,6}\s+/.test(line.trim())) break;
    if (!line.trim()) continue;
    collected.push(line.trim().replace(/^[-*]\s+/, ''));
    if (collected.length >= maxLines) break;
  }
  return collected.join(' | ');
}

// ---------------------------------------------------------------------------
// Verificação independente
// ---------------------------------------------------------------------------

function gitState(cwd, excludes = []) {
  const head = runCapture('git', ['rev-parse', 'HEAD'], cwd);
  const branch = runCapture('git', ['rev-parse', '--abbrev-ref', 'HEAD'], cwd);
  const pathspec = ['.', ...excludes.filter(Boolean).map((item) => `:(exclude)${item}`)];
  const status = runCapture('git', ['status', '--porcelain', '--', ...pathspec], cwd);
  return {
    available: head.ok,
    head: head.ok ? head.stdout : null,
    branch: branch.ok ? branch.stdout : null,
    clean: status.ok ? status.stdout === '' : null,
    dirtyPaths: status.ok && status.stdout ? status.stdout.split(/\r?\n/).slice(0, 20) : [],
  };
}

async function verifyCard(card, context, childResult) {
  const { options, baseline } = context;
  const checks = [];
  const current = gitState(options.cwd, options.gitExclude);

  const headChanged = Boolean(baseline.head && current.head && current.head !== baseline.head);
  checks.push({
    name: 'novo commit desde o início do cartão',
    ok: headChanged,
    detail: headChanged ? `HEAD ${baseline.head?.slice(0, 8)} → ${current.head?.slice(0, 8)}` : 'nenhum commit novo',
  });

  const clean = current.clean === true;
  checks.push({
    name: 'worktree limpo (filho commitou tudo)',
    ok: clean,
    detail: clean ? 'git status vazio' : current.dirtyPaths.join(', ') || 'git status não pôde ser lido',
  });

  for (const command of options.verify) {
    if (!command.trim()) continue;
    const result = await runShell(command, options.cwd, Math.max(60000, options.timeoutMin * 60000));
    checks.push({
      name: `verificação: ${command}`,
      ok: result.ok,
      detail: result.timedOut ? 'timeout' : firstLine(result.output, 200) || 'sem saída',
    });
  }

  if (childResult.spawnError) {
    checks.push({ name: 'processo do filho', ok: false, detail: childResult.spawnError });
  }

  return {
    ok: checks.every((check) => check.ok),
    checks,
    gitAfter: { head: current.head, branch: current.branch },
  };
}

// ---------------------------------------------------------------------------
// Persistência do log
// ---------------------------------------------------------------------------

function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true });
}

function appendRecord(logPath, record) {
  fs.appendFileSync(logPath, `${JSON.stringify(record)}\n`, 'utf8');
}

function readRecords(logPath) {
  if (!fs.existsSync(logPath)) return [];
  return fs
    .readFileSync(logPath, 'utf8')
    .split(/\r?\n/)
    .filter((line) => line.trim())
    .map((line) => {
      try {
        return JSON.parse(line);
      } catch {
        return null;
      }
    })
    .filter(Boolean);
}

function writeSummary(runDir, summary) {
  fs.writeFileSync(path.join(runDir, 'summary.json'), `${JSON.stringify(summary, null, 2)}\n`, 'utf8');
  fs.writeFileSync(path.join(runDir, 'summary.md'), renderSummaryMarkdown(summary), 'utf8');
}

function renderSummaryMarkdown(summary) {
  const lines = [
    `# Goal Mode — ${summary.runId}`,
    '',
    `- Status: **${summary.status}**`,
    `- Board: \`${summary.board}\``,
    `- Início: ${summary.startedAt}`,
    `- Fim: ${summary.finishedAt} (${formatDuration(summary.durationMs)})`,
    `- Cartões: ${summary.counts.done} entregues, ${summary.counts.blocked} bloqueados, ${summary.counts.failed} falhos`,
    `- Tokens: ${formatTokens(summary.totals.input)} entrada, ${formatTokens(summary.totals.output)} saída, ${formatTokens(summary.totals.cacheRead)} cache-read`,
    `- Custo: $${summary.totals.cost.toFixed(4)}`,
    '',
    '## Cartões',
    '',
    '| Cartão | Resultado | Tentativas | Duração | Tokens | Nota |',
    '| --- | --- | --- | --- | --- | --- |',
  ];

  const byCard = new Map();
  for (const record of summary.records) {
    const key = normalizeId(record.cardId);
    const entry = byCard.get(key) ?? { attempts: 0, tokens: 0, duration: 0, outcome: 'falhou', note: '' };
    entry.attempts += 1;
    entry.tokens += record.usage?.totalTokens ?? 0;
    entry.duration += record.durationMs ?? 0;
    entry.outcome = record.outcome;
    entry.note = record.digest || record.summary || record.error || '';
    byCard.set(key, entry);
  }

  for (const [id, entry] of byCard) {
    lines.push(
      `| ${id} | ${entry.outcome} | ${entry.attempts} | ${formatDuration(entry.duration)} | ${formatTokens(entry.tokens)} | ${entry.note.replace(/\|/g, '/')} |`
    );
  }

  lines.push('');
  lines.push(`Log bruto: \`${path.join(summary.runDir, 'cards.jsonl')}\``);
  lines.push('');
  return lines.join('\n');
}

function loadResumeRecords(options) {
  if (!options.resume) return { records: [], runId: null, runDir: null };

  const logRoot = path.resolve(options.cwd, options.logDir);
  let runId = options.resume;
  if (runId === 'last') {
    if (!fs.existsSync(logRoot)) return { records: [], runId: null, runDir: null };
    const dirs = fs
      .readdirSync(logRoot, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name)
      .sort();
    runId = dirs.at(-1) ?? null;
  }
  if (!runId) return { records: [], runId: null, runDir: null };

  const runDir = path.join(logRoot, runId);
  const records = readRecords(path.join(runDir, 'cards.jsonl'));
  return { records, runId, runDir };
}

// ---------------------------------------------------------------------------
// Ponto de entrada
// ---------------------------------------------------------------------------

function detectRules(options) {
  if (options.rules) return path.resolve(options.cwd, options.rules);
  for (const candidate of [
    '.savano-playbook/rules/workflow-kanban.md',
    'rules/workflow-kanban.md',
    '../rules/workflow-kanban.md',
  ]) {
    const resolved = path.resolve(options.cwd, candidate);
    if (fs.existsSync(resolved)) return resolved;
  }
  return null;
}

function pickCard(cards, state) {
  for (const card of cards) {
    const id = normalizeId(card.id);
    if (state.delivered.has(id)) continue;
    if (state.options.only.length > 0 && !state.options.only.includes(id)) continue;
    if (state.giveUp.has(id)) continue;
    if (card.status === 'blocked') continue;
    const attempts = state.attempts.get(id) ?? 0;
    if (attempts >= state.options.maxAttempts) continue;
    return card;
  }
  return null;
}

async function main() {
  let options;
  try {
    options = parseArgs(process.argv.slice(2));
  } catch (error) {
    console.error(`Erro: ${error instanceof Error ? error.message : String(error)}`);
    usage();
    process.exitCode = 2;
    return;
  }

  if (options.help) {
    usage();
    return;
  }

  logsToStderr = options.json;

  if (process.env.PI_GOAL_RUNNER === '1' && !options.allowNested) {
    console.error('Recusando rodar dentro de um worker do Goal Mode (PI_GOAL_RUNNER=1). Use --allow-nested se for intencional.');
    process.exitCode = 2;
    return;
  }

  const boardPath = path.resolve(options.cwd, options.board);
  if (!fs.existsSync(boardPath)) {
    console.error(`Board não encontrado: ${options.board}`);
    console.error('Informe --board <caminho> ou crie docs/kanban.md (Rule 3.2).');
    process.exitCode = 2;
    return;
  }

  const pi = resolvePi();
  if (!pi) {
    console.error('Não encontrei o binário do pi no PATH.');
    console.error('Defina PI_BIN ou use o caminho in-session da Rule 3.13 (SKILL.md).');
    process.exitCode = 127;
    return;
  }

  const resumed = loadResumeRecords(options);
  const runId = resumed.runId ?? stamp();
  const logRoot = path.resolve(options.cwd, options.logDir);
  const runDir = resumed.runDir ?? path.join(logRoot, runId);
  const logPath = path.join(runDir, 'cards.jsonl');
  ensureDir(path.join(runDir, 'sessions'));
  ensureDir(path.join(runDir, 'prompts'));

  fs.writeFileSync(path.join(runDir, 'worker.md'), WORKER_CONTRACT, 'utf8');

  const rulesPath = detectRules(options);
  const rulesRel = rulesPath ? path.relative(options.cwd, rulesPath).replace(/\\/g, '/') : null;

  const state = {
    options,
    delivered: new Set(),
    giveUp: new Set(),
    attempts: new Map(),
    blocked: new Set(),
    failed: new Set(),
    records: resumed.records.slice(),
    stalled: 0,
  };

  for (const record of resumed.records) {
    const id = normalizeId(record.cardId);
    if (record.outcome === 'done') state.delivered.add(id);
    state.attempts.set(id, record.attempt ?? 1);
  }

  const startedAt = nowIso();
  const startMs = Date.now();

  if (!options.quiet) {
    log(`[goal] run ${runId} · board ${options.board} · pi ${pi.source}`);
    log(`[goal] log ${path.relative(options.cwd, runDir).replace(/\\/g, '/')}`);
  }

  const initialCards = safeLoadCards(boardPath);
  if (!options.quiet) {
    log(`[goal] ${initialCards.length} cartão(ões) pendente(s) no board`);
  }

  if (options.dryRun) {
    const first = pickCard(initialCards, state);
    if (!first) {
      log('[goal] dry-run: nenhum cartão acionável');
      return finish({ status: 'complete', reason: 'nada acionável (dry-run)' });
    }
    const prompt = buildCardPrompt(first, {
      board: options.board,
      rulesRel,
      memory: [],
      phase: 'execução',
      previousNotes: '',
      options: { ...options, dryRun: true },
    });
    log('\n--- prompt do próximo cartão ---\n');
    log(prompt);
    log('\n--- invocação do filho ---\n');
    log(
      [pi.command, ...pi.args, ...buildPiArgs('(prompt)', { options, runDir, sessionId: 'dry-run' })].join(' ')
    );
    return finish({ status: 'planned', reason: 'dry-run' });
  }

  let cancelled = false;
  let currentKill = null;
  const onSigint = () => {
    cancelled = true;
    try {
      currentKill?.();
    } catch {
      /* ignore */
    }
  };
  process.on('SIGINT', onSigint);

  try {
    let spawned = 0;
    let idleRounds = 0;

    for (;;) {
      if (cancelled) break;
      if (idleRounds > options.maxStalls) {
        log('[goal] muitas rodadas sem progresso — encerrando (stalled)');
        break;
      }

      const cards = safeLoadCards(boardPath);
      const card = pickCard(cards, state);

      if (!card) {
        idleRounds += 1;
        break;
      }

      if (options.maxCards > 0 && spawned >= options.maxCards) {
        if (!options.quiet) log(`[goal] limite de ${options.maxCards} cartão(ões) atingido`);
        break;
      }

      const id = normalizeId(card.id);
      const attempt = (state.attempts.get(id) ?? 0) + 1;
      state.attempts.set(id, attempt);
      spawned += 1;

      const memory = state.records
        .filter((record) => record.outcome === 'done' || record.outcome === 'blocked')
        .slice(-Math.max(0, options.memory))
        .map((record) => ({
          cardId: record.cardId,
          outcome: record.outcome,
          digest: record.digest,
          summary: record.summary,
        }));

      const previous = state.records.filter((record) => normalizeId(record.cardId) === id).at(-1);
      const previousNotes = previous
        ? [
            `Resultado anterior: ${previous.outcome}`,
            previous.digest ? `Digest: ${previous.digest}` : '',
            previous.error ? `Erro: ${previous.error}` : '',
            previous.verification?.checks
              ?.filter((check) => !check.ok)
              .map((check) => `Verificação falhou: ${check.name} — ${check.detail}`)
              .join('\n') ?? '',
          ]
            .filter(Boolean)
            .join('\n')
        : '';

      if (!options.quiet) {
        log(`[goal] ▶ ${card.id} (${card.priority}) — ${firstLine(card.card, 90)} · tentativa ${attempt}`);
      }

      const prompt = buildCardPrompt(card, {
        board: options.board,
        rulesRel,
        memory,
        phase: 'execução',
        previousNotes,
        options,
      });

      const baseline = gitState(options.cwd, options.gitExclude);
      const sessionId = `goal-${runId}-${id.toLowerCase()}-${attempt}`.replace(/[^A-Za-z0-9._-]/g, '-');
      const piArgs = buildPiArgs(prompt, { options, runDir, sessionId });

      const child = await runChild(
        pi,
        piArgs,
        options.cwd,
        Math.max(60000, options.timeoutMin * 60000),
        { attachAbort: (kill) => { currentKill = kill; } }
      );
      currentKill = null;

      const parsed = parseChildOutput(child.stdout);
      const contract = parseContract(parsed.finalText, card.id);
      const afterCards = safeLoadCards(boardPath);
      const stillPending = afterCards.some((item) => normalizeId(item.id) === id);

      let outcome;
      let error = null;
      let verification = null;

      if (child.spawnError) {
        outcome = 'failed';
        error = `Falha ao iniciar o filho: ${child.spawnError}`;
      } else if (child.timedOut) {
        outcome = 'failed';
        error = `Timeout de ${options.timeoutMin} min`;
      } else if (!stillPending) {
        outcome = 'done';
        verification = await verifyCard(card, { options, baseline }, child);
        if (!verification.ok) {
          outcome = 'unverified';
          error = verification.checks
            .filter((check) => !check.ok)
            .map((check) => `${check.name}: ${check.detail}`)
            .join('; ');
        }
      } else if (contract.marker === 'blocked') {
        outcome = 'blocked';
      } else if (contract.marker === 'done') {
        outcome = 'unverified';
        error = 'Marcador de sucesso emitido, mas o cartão continua pendente no board';
      } else {
        outcome = 'failed';
        error =
          child.code !== 0
            ? `Filho saiu com código ${child.code}${child.signal ? ` (${child.signal})` : ''}: ${firstLine(child.stderr, 200) || 'sem stderr'}`
            : 'O filho não emitiu marcador de conclusão nem de bloqueio';
      }

      const record = {
        runnerVersion: RUNNER_VERSION,
        runId,
        cardId: card.id,
        card: card.card,
        priority: card.priority,
        section: card.section,
        attempt,
        phase: 'execução',
        startedAt: nowIso(),
        durationMs: child.durationMs,
        outcome,
        marker: contract.marker,
        markerMatchesCard: contract.markerMatchesCard,
        evidence: contract.evidence,
        digest: contract.digest,
        blockNotes: contract.blockNotes,
        summary: contract.digest || contract.blockNotes || error || '',
        error,
        usage: parsed.usage,
        verification,
        gitBefore: { head: baseline.head, branch: baseline.branch },
        gitAfter: verification?.gitAfter ?? null,
        sessionId: options.ephemeral ? null : sessionId,
        exitCode: child.code,
        timedOut: child.timedOut,
        finalText: parsed.finalText.slice(0, 4000),
        stderr: child.stderr.slice(0, 2000),
      };

      appendRecord(logPath, record);
      state.records.push(record);

      if (outcome === 'done') {
        state.delivered.add(id);
      } else if (outcome === 'blocked') {
        state.blocked.add(id);
        state.giveUp.add(id);
      } else if (attempt >= options.maxAttempts) {
        state.failed.add(id);
        state.giveUp.add(id);
      }

      if (!options.quiet) {
        const tokens = `${formatTokens(parsed.usage.totalTokens)}tok`;
        const icon = outcome === 'done' ? '✓' : outcome === 'blocked' ? '⊘' : '✗';
        log(
          `[goal] ${icon} ${card.id} ${outcome} · ${tokens} · $${parsed.usage.cost.toFixed(4)} · ${formatDuration(child.durationMs)}`
        );
        if (error) log(`[goal]   ${firstLine(error, 200)}`);
        if (outcome === 'blocked' && contract.blockNotes) log(`[goal]   ${firstLine(contract.blockNotes, 200)}`);
      }
    }

    // Segunda passada: bloqueios e falhas ainda presentes no board.
    if (options.secondPass && !cancelled) {
      const retryIds = [...new Set([...state.blocked, ...state.failed])];
      for (const id of retryIds) {
        if (cancelled) break;
        const cards = safeLoadCards(boardPath);
        const card = cards.find((item) => normalizeId(item.id) === id && item.status !== 'blocked');
        if (!card) continue;

        const previous = state.records.filter((record) => normalizeId(record.cardId) === id).at(-1);
        if (!options.quiet) log(`[goal] ↻ ${card.id} segunda passada`);

        const memory = state.records
          .filter((record) => record.outcome === 'done')
          .slice(-Math.max(0, options.memory))
          .map((record) => ({ cardId: record.cardId, outcome: record.outcome, digest: record.digest }));

        const prompt = buildCardPrompt(card, {
          board: options.board,
          rulesRel,
          memory,
          phase: 'second-pass',
          previousNotes: previous
            ? [previous.digest, previous.blockNotes, previous.error].filter(Boolean).join('\n')
            : '',
          options,
        });

        const baseline = gitState(options.cwd, options.gitExclude);
        const sessionId = `goal-${runId}-${id.toLowerCase()}-p2`.replace(/[^A-Za-z0-9._-]/g, '-');
        const child = await runChild(
          pi,
          buildPiArgs(prompt, { options, runDir, sessionId }),
          options.cwd,
          Math.max(60000, options.timeoutMin * 60000),
          { attachAbort: (kill) => { currentKill = kill; } }
        );
        currentKill = null;

        const parsed = parseChildOutput(child.stdout);
        const contract = parseContract(parsed.finalText, card.id);
        const stillPending = safeLoadCards(boardPath).some((item) => normalizeId(item.id) === id);

        let outcome = stillPending ? (contract.marker === 'blocked' ? 'blocked' : 'failed') : 'done';
        let verification = null;
        let error = null;
        if (!stillPending) {
          verification = await verifyCard(card, { options, baseline }, child);
          if (!verification.ok) {
            outcome = 'unverified';
            error = verification.checks
              .filter((check) => !check.ok)
              .map((check) => `${check.name}: ${check.detail}`)
              .join('; ');
          }
        }

        const record = {
          runnerVersion: RUNNER_VERSION,
          runId,
          cardId: card.id,
          card: card.card,
          priority: card.priority,
          section: card.section,
          attempt: (state.attempts.get(id) ?? 0) + 1,
          phase: 'second-pass',
          startedAt: nowIso(),
          durationMs: child.durationMs,
          outcome,
          marker: contract.marker,
          evidence: contract.evidence,
          digest: contract.digest,
          blockNotes: contract.blockNotes,
          summary: contract.digest || contract.blockNotes || error || '',
          error,
          usage: parsed.usage,
          verification,
          gitBefore: { head: baseline.head, branch: baseline.branch },
          gitAfter: verification?.gitAfter ?? null,
          sessionId: options.ephemeral ? null : sessionId,
          exitCode: child.code,
          timedOut: child.timedOut,
          finalText: parsed.finalText.slice(0, 4000),
          stderr: child.stderr.slice(0, 2000),
        };

        appendRecord(logPath, record);
        state.records.push(record);

        if (outcome === 'done') {
          state.delivered.add(id);
          state.blocked.delete(id);
          state.failed.delete(id);
        }
        if (!options.quiet) {
          log(`[goal] ↻ ${card.id} → ${outcome} · ${formatTokens(parsed.usage.totalTokens)}tok`);
        }
      }
    }

    const remaining = safeLoadCards(boardPath);
    const actionableRemaining = remaining.filter((card) => card.status !== 'blocked');
    const unresolved = state.records.filter(
      (record) =>
        (record.outcome === 'unverified' || record.outcome === 'failed') &&
        !state.delivered.has(normalizeId(record.cardId))
    );
    const blockedRemaining = remaining.filter((card) => card.status === 'blocked');
    const status = cancelled
      ? 'cancelled'
      : actionableRemaining.length === 0 && unresolved.length === 0
        ? 'complete'
        : state.delivered.size > 0
          ? 'partial'
          : 'stalled';

    return finish({
      status,
      reason: cancelled
        ? 'cancelado pelo usuário'
        : actionableRemaining.length > 0
          ? `${actionableRemaining.length} cartão(ões) acionável(is) permanecem no board`
          : unresolved.length > 0
            ? `${unresolved.length} cartão(ões) com entrega não verificada`
            : `${blockedRemaining.length} bloqueio(s) registrado(s) no board`,
      remaining,
    });
  } finally {
    process.off('SIGINT', onSigint);
  }

  function finish({ status, reason, remaining }) {
    const records = state.records;
    const totals = records.reduce(
      (acc, record) => {
        acc.input += record.usage?.input ?? 0;
        acc.output += record.usage?.output ?? 0;
        acc.cacheRead += record.usage?.cacheRead ?? 0;
        acc.cacheWrite += record.usage?.cacheWrite ?? 0;
        acc.cost += record.usage?.cost ?? 0;
        acc.totalTokens += record.usage?.totalTokens ?? 0;
        return acc;
      },
      { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, cost: 0, totalTokens: 0 }
    );

    const counts = records.reduce(
      (acc, record) => {
        if (record.outcome === 'done') acc.done += 1;
        else if (record.outcome === 'blocked') acc.blocked += 1;
        else acc.failed += 1;
        return acc;
      },
      { done: 0, blocked: 0, failed: 0 }
    );

    const summary = {
      runnerVersion: RUNNER_VERSION,
      runId,
      board: options.board,
      runDir,
      startedAt,
      finishedAt: nowIso(),
      durationMs: Date.now() - startMs,
      status,
      reason,
      counts,
      totals,
      remaining: (remaining ?? []).map((card) => ({
        id: card.id,
        priority: card.priority,
        status: card.status,
        card: card.card,
      })),
      records,
    };

    if (status !== 'planned') {
      ensureDir(runDir);
      writeSummary(runDir, summary);
    }

    if (options.json) {
      process.stdout.write(`${JSON.stringify(summary, null, 2)}\n`);
    } else {
      log('');
      log(
        `[goal] fim: ${status} · ${counts.done} entregue(s), ${counts.blocked} bloqueado(s), ${counts.failed} falho(s) · ${formatDuration(summary.durationMs)}`
      );
      log(
        `[goal] tokens: ${formatTokens(totals.input)} entrada, ${formatTokens(totals.output)} saída, ${formatTokens(totals.cacheRead)} cache-read · custo $${totals.cost.toFixed(4)}`
      );
      if (status !== 'planned') {
        log(`[goal] relatório: ${path.relative(options.cwd, path.join(runDir, 'summary.md')).replace(/\\/g, '/')}`);
      }
      const marker =
        status === 'cancelled'
          ? '<!-- GOAL_CANCELLED -->'
          : status === 'complete'
            ? '<!-- GOAL_COMPLETE -->'
            : status === 'partial'
              ? '<!-- GOAL_PARTIAL -->'
              : status === 'planned'
                ? '<!-- GOAL_DRY_RUN -->'
                : '<!-- GOAL_STALLED -->';
      log(marker);
    }

    process.exitCode = status === 'complete' || status === 'planned' ? 0 : status === 'cancelled' ? 130 : 1;
    return summary;
  }
}

function safeLoadCards(boardPath) {
  try {
    return loadCards(boardPath);
  } catch (error) {
    console.error(`Falha ao ler o board: ${error instanceof Error ? error.message : String(error)}`);
    process.exitCode = 2;
    return [];
  }
}

const invokedDirectly =
  process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href;

if (invokedDirectly) {
  main().catch((error) => {
    console.error(`Erro fatal no Goal Mode runner: ${error instanceof Error ? error.stack : String(error)}`);
    process.exitCode = 1;
  });
}
