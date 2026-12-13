import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

function readStdin() {
  try {
    return fs.readFileSync(0, 'utf8');
  } catch {
    return '';
  }
}

function allow() {
  process.stdout.write(JSON.stringify({ decision: "allow" }));
}

function deny(reason) {
  process.stdout.write(JSON.stringify({ decision: 'deny', reason }));
}

function getCurrentBranch(cwd) {
  return execFileSync('git', ['rev-parse', '--abbrev-ref', 'HEAD'], {
    cwd,
    encoding: 'utf8',
    timeout: 3000,
    stdio: ['ignore', 'pipe', 'ignore'],
  }).trim();
}

const raw = readStdin();
if (!raw) {
  allow();
  process.exit(0);
}

try {
  const payload = JSON.parse(raw);
  const toolName = payload?.toolCall?.name ?? '';
  const args = payload?.toolCall?.args ?? {};
  const cwd = payload?.cwd || (Array.isArray(payload?.workspacePaths) && payload.workspacePaths[0]) || process.cwd();

  if (toolName === 'edit_file' || toolName === 'write_file') {
    const targetPath = typeof args.Path === 'string' ? args.Path : '';
    const normalized = targetPath.replace(/\\/g, '/');
    const baseName = path.basename(normalized);
    const repoName = path.basename(cwd).toLowerCase();

    if (
      repoName !== 'savano-playbook' &&
      (/(^|\/)\.savano-playbook\//i.test(normalized) ||
        /(^|\/)\.(claude|agents)\/skills\/savano-/i.test(normalized) ||
        /(^|\/)\.claude\/commands\/goal\.md$/i.test(normalized) ||
        /(^|\/)\.pi\/prompts\/goal\.md$/i.test(normalized) ||
        /(^|\/)\.agents\/hooks(\.json|\/)/i.test(normalized))
    ) {
      deny(
        'Rule 0.2: Arquivos gerados pelo sync automático de savano-playbook (.savano-playbook/, .claude/skills/savano-*, .agents/skills/savano-*, .claude/commands/goal.md, .pi/prompts/goal.md, .agents/hooks*) não podem ser editados nos repositórios consumidores. Edite a origem em savano-playbook e deixe o sync propagar.'
      );
      process.exit(0);
    }

    const isEnvSecret =
      /^\.env(\..+)?$/i.test(baseName) && !/^\.env\.(example|sample)$/i.test(baseName);
    const isKeystoreSecret = /\.(jks|keystore)$/i.test(baseName) || /^keystore\.properties$/i.test(baseName);
    if (isEnvSecret || isKeystoreSecret) {
      deny('Rule 4.1: Arquivo de segredo/credencial bloqueado pelo guard determinístico.');
      process.exit(0);
    }
  }

  if (toolName === 'run_command') {
    const commandLine = typeof args.CommandLine === 'string' ? args.CommandLine : '';
    if (/\bgit\b.*\bcommit\b/i.test(commandLine) && process.env.SAVANO_ALLOW_MAIN_COMMIT !== '1') {
      const branch = getCurrentBranch(cwd);
      if (branch === 'main' || branch === 'master') {
        deny(
          'Rule 3.7: Não commite diretamente na branch main. Crie uma branch dedicada (feat/..., fix/..., chore/...).'
        );
        process.exit(0);
      }
    }
  }

  allow();
} catch {
  allow();
}
