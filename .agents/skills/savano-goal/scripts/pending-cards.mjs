#!/usr/bin/env node
/**
 * Lista os cartões pendentes de docs/kanban.md para o Goal Mode (Rule 3.13).
 *
 * Uso:
 *   node scripts/pending-cards.mjs [--board docs/kanban.md] [--json]
 *
 * O helper é somente leitura. Ele não altera o board e não substitui a
 * revisão humana/agente de cartões em formatos não tabulares.
 */

import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const STATUS_RANK = { doing: 0, todo: 1, pending: 2, blocked: 3 };
const STATUS_LABEL = {
  doing: 'Em andamento',
  todo: 'A fazer',
  pending: 'Pendência',
  blocked: 'Bloqueado',
};
const PRIORITY_RANK = { P0: 0, P1: 1, P2: 2 };
const PLACEHOLDER_IDS = new Set(['', '-', '—', '–', 'id']);

function parseArgs(argv) {
  const options = { board: 'docs/kanban.md', json: false, help: false };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--json') {
      options.json = true;
    } else if (arg === '--board') {
      options.board = argv[i + 1] ?? options.board;
      i += 1;
    } else if (arg === '--help' || arg === '-h') {
      options.help = true;
    } else if (!arg.startsWith('-')) {
      options.board = arg;
    } else {
      console.error(`Opção desconhecida: ${arg}`);
      options.help = true;
    }
  }

  return options;
}

function usage() {
  console.log('Uso: node scripts/pending-cards.mjs [--board docs/kanban.md] [--json]');
}

function stripAccents(value) {
  return String(value)
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase();
}

function classifySection(title) {
  const heading = stripAccents(title);

  if (/\b(conclu|done|entregue|historico|arquivad)/.test(heading)) return 'done';
  if (/\b(em andamento|em progresso|doing|in progress)\b/.test(heading)) return 'doing';
  if (/\bbloquead/.test(heading)) return 'blocked';
  if (/\b(parcial|proximo commit|pendencia|pendente|aberto)\b/.test(heading)) return 'pending';
  if (/\b(a fazer|backlog|todo|a iniciar|proximo ciclo|proximos passos)\b/.test(heading)) {
    return 'todo';
  }
  return null;
}

function splitRow(line) {
  const trimmed = line.trim();
  if (!trimmed.startsWith('|')) return null;

  return trimmed
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((cell) => cell.trim());
}

function isSeparator(cells) {
  return cells.length > 0 && cells.every((cell) => /^:?-{3,}:?$/.test(cell.replace(/\s/g, '')));
}

function columnIndex(headers, candidates) {
  for (let i = 0; i < headers.length; i += 1) {
    const header = stripAccents(headers[i]);
    if (candidates.some((candidate) => header.includes(candidate))) return i;
  }
  return -1;
}

function cleanCell(value) {
  return String(value ?? '')
    .replace(/`/g, '')
    .replace(/\*/g, '')
    .trim();
}

function cleanId(value) {
  return cleanCell(value).replace(/[.:;]+$/, '').trim();
}

function extractPriority(value) {
  const match = String(value ?? '').match(/\bP([0-9])\b/i);
  return match ? `P${match[1]}` : '—';
}

function isAlreadyDelivered(card, criterion) {
  const deliveredRe = /^(ja\s+)?(entregue|concluido|feito|validado|implementado|publicado)\b/;
  const isDelivered = (value) => deliveredRe.test(stripAccents(value).trim());
  return isDelivered(card) || isDelivered(criterion);
}

function addUnique(cards, seen, card) {
  const key = card.id.toUpperCase();
  if (seen.has(key)) return;
  seen.add(key);
  cards.push(card);
}

export function parseBoard(content) {
  const lines = content.split(/\r?\n/);
  const cards = [];
  const seen = new Set();

  let section = '';
  let status = null;
  let headers = null;

  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    const heading = line.match(/^(#{1,6})\s+(.+?)\s*#*\s*$/);

    if (heading) {
      section = heading[2].trim();
      status = classifySection(section);
      headers = null;
      continue;
    }

    if (!status || status === 'done') continue;

    const cells = splitRow(line);
    if (cells) {
      if (isSeparator(cells)) continue;

      if (!headers) {
        if (stripAccents(cells[0]) === 'id') headers = cells;
        continue;
      }

      const idIndex = columnIndex(headers, ['id']);
      const priorityIndex = columnIndex(headers, ['prioridade', 'prio']);
      const cardIndex = columnIndex(headers, ['cartao', 'card', 'tarefa', 'entrega']);
      const criterionIndex = columnIndex(headers, [
        'criterio',
        'resultado',
        'verificacao',
        'proxima',
      ]);

      const id = cleanId(cells[idIndex ?? 0]);
      if (PLACEHOLDER_IDS.has(id.toLowerCase()) || !id) continue;

      const card = cleanCell(cells[cardIndex] ?? '');
      const criterion = cleanCell(cells[criterionIndex] ?? '');
      if (isAlreadyDelivered(card, criterion)) continue;

      addUnique(cards, seen, {
        id,
        priority: extractPriority(cells[priorityIndex] ?? ''),
        card: card || '(sem descrição)',
        criterion,
        section,
        status: roleForSection(status),
        line: index + 1,
        source: 'table',
      });
      continue;
    }

    if (!/^\s*[-*]\s+/.test(line)) continue;

    const text = line.replace(/^\s*[-*]\s+/, '').trim();
    if (!text || isAlreadyDelivered(text, '')) continue;

    const idMatch =
      text.match(/^`([^`]+)`/) ||
      text.match(/^([A-Z][A-Z0-9]*(?:-[A-Z0-9]+)+)\b/);
    if (!idMatch) continue;

    const id = cleanId(idMatch[1]);
    if (PLACEHOLDER_IDS.has(id.toLowerCase())) continue;

    addUnique(cards, seen, {
      id,
      priority: extractPriority(text),
      card: text.replace(/^`[^`]+`\s*[-—:]\s*/, ''),
      criterion: '',
      section,
      status: roleForSection(status),
      line: index + 1,
      source: 'bullet',
    });
  }

  return cards;
}

function roleForSection(status) {
  return status === 'blocked' ? 'blocked' : status;
}

export function sortCards(cards) {
  return [...cards].sort((a, b) => {
    const statusDiff = (STATUS_RANK[a.status] ?? 9) - (STATUS_RANK[b.status] ?? 9);
    if (statusDiff !== 0) return statusDiff;

    const priorityDiff =
      (PRIORITY_RANK[a.priority] ?? 9) - (PRIORITY_RANK[b.priority] ?? 9);
    if (priorityDiff !== 0) return priorityDiff;

    return a.line - b.line;
  });
}

/**
 * Lê o board e devolve os cartões pendentes já ordenados pela fila do Goal Mode.
 * É a fonte única de verdade da fila: um cartão está entregue quando deixa de
 * aparecer nesta lista.
 */
export function loadCards(boardPath) {
  const resolved = path.resolve(boardPath);
  if (!fs.existsSync(resolved)) {
    const error = new Error(`Board não encontrado: ${boardPath}`);
    error.code = 'ENOENT';
    throw error;
  }
  return sortCards(parseBoard(fs.readFileSync(resolved, 'utf8')));
}

export function formatHuman(cards, boardPath) {
  const actionable = cards.filter((card) => card.status !== 'blocked');
  const blocked = cards.filter((card) => card.status === 'blocked');
  const output = [
    `Goal Mode — cartões pendentes (Rule 3.13)`,
    `Board: ${boardPath}`,
    `Acionáveis: ${actionable.length} | Bloqueados: ${blocked.length}`,
    '',
  ];

  if (cards.length === 0) {
    output.push('Nenhum cartão pendente encontrado.');
    output.push('Verifique docs/backlog-exploratorio.md antes de encerrar o Goal Mode.');
    return output.join('\n');
  }

  const printCard = (card) => {
    output.push(
      `[${STATUS_LABEL[card.status] ?? card.status}][${card.priority}] ${card.id} — ${card.card}`
    );
    output.push(`  Seção: ${card.section} (linha ${card.line})`);
    if (card.criterion) output.push(`  Critério: ${card.criterion}`);
    output.push('');
  };

  if (actionable.length > 0) {
    output.push('## Fila acionável');
    output.push('');
    actionable.forEach(printCard);
  }

  if (blocked.length > 0) {
    output.push('## Bloqueados (revisar na segunda passada)');
    output.push('');
    blocked.forEach(printCard);
  }

  return output.join('\n').trimEnd();
}

function main() {
  const options = parseArgs(process.argv.slice(2));
  if (options.help) {
    usage();
    return;
  }

  let cards;
  try {
    cards = loadCards(options.board);
  } catch (error) {
    console.error(error.message);
    console.error('Informe --board <caminho> ou crie docs/kanban.md (Rule 3.2).');
    process.exitCode = 2;
    return;
  }

  if (options.json) {
    console.log(
      JSON.stringify(
        {
          board: options.board,
          generatedAt: new Date().toISOString(),
          summary: {
            total: cards.length,
            actionable: cards.filter((card) => card.status !== 'blocked').length,
            blocked: cards.filter((card) => card.status === 'blocked').length,
          },
          cards,
        },
        null,
        2
      )
    );
    return;
  }

  console.log(formatHuman(cards, options.board));
}

const invokedDirectly =
  process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href;

if (invokedDirectly) main();
