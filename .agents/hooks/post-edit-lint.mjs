import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const LINT_EXTENSIONS = new Set(['.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs']);

function readStdin() {
  try {
    return fs.readFileSync(0, 'utf8');
  } catch {
    return '';
  }
}

const raw = readStdin();
if (!raw) {
  process.stdout.write('{}');
  process.exit(0);
}

try {
  const payload = JSON.parse(raw);
  if (payload?.error) {
    process.stdout.write('{}');
    process.exit(0);
  }

  const targetPath = typeof payload?.toolCall?.args?.Path === 'string' ? payload.toolCall.args.Path : '';
  if (!targetPath || !LINT_EXTENSIONS.has(path.extname(targetPath).toLowerCase())) {
    process.stdout.write('{}');
    process.exit(0);
  }

  const cwd = payload?.cwd || (Array.isArray(payload?.workspacePaths) && payload.workspacePaths[0]) || process.cwd();
  const binName = process.platform === 'win32' ? 'oxlint.cmd' : 'oxlint';
  const oxlintBin = path.join(cwd, 'node_modules', '.bin', binName);

  if (!fs.existsSync(oxlintBin)) {
    process.stdout.write('{}');
    process.exit(0);
  }

  const result =
    process.platform === 'win32'
      ? spawnSync('cmd.exe', ['/d', '/s', '/c', oxlintBin, '--deny-warnings', targetPath], {
          cwd,
          encoding: 'utf8',
          timeout: 5000,
        })
      : spawnSync(oxlintBin, ['--deny-warnings', targetPath], {
          cwd,
          encoding: 'utf8',
          timeout: 5000,
        });

  if (result.status === 0) {
    process.stdout.write('{}');
    process.exit(0);
  }

  const combined = `${result.stdout ?? ''}\n${result.stderr ?? ''}`.trim().slice(0, 1500);
  process.stdout.write(
    JSON.stringify({
      overwriteResult: `Arquivo salvo, mas o oxlint determinístico apontou problemas imediatos:\n${combined}`,
    })
  );
} catch {
  process.stdout.write('{}');
}
