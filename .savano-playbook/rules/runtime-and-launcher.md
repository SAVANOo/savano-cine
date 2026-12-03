# Runtime Local & Launcher Padronizado — Ecossistema Savano

**Escopo:** Todos os repositórios executáveis do ecossistema Savano (`core`).

## Rule 7.0 — Contrato de Execução (`savano.app.json`) & Controle via IDP

- **Rule 7.1 — Manifesto `savano.app.json`:** Todo repositório executável (web, API, bridge, serviço Node ou app mobile com emulador) deve declarar um arquivo `savano.app.json` na raiz contendo `schemaVersion` (`1`), `id`, `name`, `runtime` (`"web-server" | "api" | "bridge" | "android-app" | "static-web"`), `install` (`command`, `args`, `cwd` — opcional), `build` (`command`, `args`, `cwd` — obrigatório quando houver etapa de compilação/bundle), `start` (`command`, `args`, `cwd`), `ports[]`, `healthUrl` (quando aplicável) e `openUrl` (quando aplicável).
- **Rule 7.2 — Execução Silenciosa Sem Terminal:** Aplicações gerenciadas pelo `savano-idp` devem iniciar sem abrir janelas visíveis de terminal (`windowsHide: true`), redirecionando `stdout` e `stderr` para o streaming de logs do IDP.
- **Rule 7.3 — Encerramento Limpo de Árvore de Processos:** O encerramento pelo IDP deve finalizar toda a árvore de subprocessos (no Windows, via `taskkill /PID <pid> /T /F` ou Job Objects), garantindo liberação imediata das portas declaradas em `ports[]` sem processos zumbis.
- **Rule 7.4 — Detecção de Instância Ativa:** Antes de iniciar um app, o launcher deve consultar `healthUrl` ou as portas em `ports[]`; caso já esteja ativo, o IDP deve anexar o estado como em execução e focar/abrir a interface sem duplicar processos.
