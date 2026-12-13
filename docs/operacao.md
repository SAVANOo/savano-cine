# Guia Operacional — Cine Local (Savano Cine)

Este guia complementa [`architecture.md`](architecture.md) e [`kanban.md`](kanban.md) com os comandos de operação, variáveis de ambiente, fluxos de revisão e pontos de verificação do projeto.

## 1. Execução em desenvolvimento

A interface (`vite`) e a API local (`scripts/api-server.mjs`) rodam em processos separados:

```bash
# Terminal 1: API local (padrão http://127.0.0.1:4174)
npm run api

# Terminal 2: Interface web (Vite)
npm run dev
```

## 2. Importação e coleta de metadados

Todos os scripts abaixo preservam os arquivos físicos originais (nenhum vídeo é movido, renomeado ou apagado):

- **Pré-visualização do scanner (sem gravar no banco):**
  ```bash
  npm run scan -- "D:\\Filmes" --limit 20
  ```
- **Importação idempotente para o SQLite (`data/catalog.db`):**
  ```bash
  npm run import -- "D:\\Filmes"
  ```
  Também é possível disparar a atualização controlada pela própria interface, no botão **Atualizar catálogo** da barra lateral (com bloqueio de execuções concorrentes).
- **Coleta de artes e sinopses:**
  ```bash
  npm run artwork
  ```
  - Séries usam TVMaze (`singlesearch/shows`); se não houver correspondência direta, candidatos são salvos para revisão.
  - Filmes usam Wikipedia (com fallback de idioma) e, opcionalmente, TMDB para *backdrops*.
  - Correspondências exatas únicas são aplicadas automaticamente; correspondências ambíguas são armazenadas em `artwork_candidates` com status `pending`.

## 3. Fluxos de revisão na interface

A barra lateral oferece três painéis operacionais que atuam somente sobre o catálogo SQLite:

1. **⚑ Revisão (`ReviewPanel`):** resolve itens classificados como `review` com três ações explícitas: *Corrigir como filme*, *Aprovar como especial/outro* ou *Ignorar*.
2. **🖼 Arte (`ArtworkReviewPanel`):** exibe candidatos ambíguos de pôster/backdrop/sinopse agrupados por filme ou série, permitindo **Confirmar e aplicar** (baixa a arte localmente em `data/artwork/` e marca como verificada) ou **Descartar**.
3. **↶ Histórico (`CatalogHistoryPanel`):** lista itens arquivados (*soft delete*) e alterações de título, permitindo restauração lógica.

## 4. Variáveis de ambiente suportadas

| Variável | Uso | Padrão |
| --- | --- | --- |
| `CINE_API_PORT` | Porta HTTP da API local | `4174` |
| `CINE_API_URL` | URL base usada por `smoke.mjs` e `verify-features.mjs` | `http://127.0.0.1:4174` |
| `CINE_WIKIPEDIA_LANG` | Idioma preferido para busca na Wikipedia (fallback `pt`, `en`) | `pt` |
| `TMDB_API_KEY` | Chave opcional do TMDB para *backdrops* e candidatos de filmes | não definida |
| `OPENSUBTITLES_API_KEY` | Chave opcional para busca e download com confirmação de legendas no OpenSubtitles | não definida |
| `OPENSUBTITLES_USER_AGENT` | User-Agent enviado nas requisições ao OpenSubtitles | `SavanoCine v1.0` |
| `CINE_FFMPEG_PATH` | Caminho explícito para `ffmpeg` (transcoding MP4 sob demanda) | busca no `PATH` |
| `CINE_FFPROBE_PATH` | Caminho explícito para `ffprobe` (inspeção de faixas de áudio/legenda) | busca no `PATH` |
| `CINE_VLC_PATH` | Caminho explícito para `vlc` (diagnóstico de runtime externo) | busca no `PATH` |

> Nunca registre chaves de API ou segredos no repositório ou nos arquivos de documentação.

### 4.1 Como gerar e configurar as chaves opcionais

Nenhuma chave é gerada automaticamente pelo Savano Cine: todas vêm de contas em serviços de terceiros.
Prefira colar a chave no próprio app (roteiro → **Chaves opcionais**): ela é salva criptografada no banco e nunca é devolvida em texto. O `.env` continua aceito como fallback.

1. Copie o modelo de variáveis:

   ```bash
   cp .env.example .env
   ```

2. **TMDB** (`TMDB_API_KEY`) — usada para *backdrops*/candidatos de arte e para a **nota por episódio**:

   1. Crie uma conta em `https://www.themoviedb.org/`.
   2. Abra *Configurações → API*.
   3. Solicite uma chave e copie o valor de **API Key (v3 auth)** (32 caracteres).
   4. No `.env`: `TMDB_API_KEY=<sua_chave>`.

3. **OpenSubtitles** (`OPENSUBTITLES_API_KEY`) — busca/download de legendas já com `moviehash`/`moviebytesize` do arquivo local:

   1. Crie uma conta em `https://www.opensubtitles.com/`.
   2. Abra *Configurações → API consumers*.
   3. Registre um aplicativo (nome livre, ex.: `Savano Cine`) e copie a **Api Key**.
   4. No `.env`: `OPENSUBTITLES_API_KEY=<sua_chave>` e ajuste `OPENSUBTITLES_USER_AGENT` com um contato.
   5. Restrições do plano gratuito: cota diária de downloads e limite de requisições — o app apenas exibe o erro retornado pela API.

4. Reinicie a API (`npm run api`) e confirme:

   ```bash
   # TMDB: retorna source "tmdb" na primeira consulta e "cache" depois (se a chave estiver válida)
   curl -s "http://127.0.0.1:4174/api/episode-ratings?q=South%20Park&season=1"

   # OpenSubtitles: deve retornar "configured": true
   curl -s -X POST -H "Content-Type: application/json" \
     -d '{"language":"pt-br"}' \
     "http://127.0.0.1:4174/api/media/<mediaId>/subtitles/search"
   ```

   > As rotas `/api/*` exigem o cookie de PIN (`CINE_ACCESS_PIN`); o próprio frontend o obtém ao desbloquear a interface.

### 4.1.1 PIN de acesso e túnel (`/api/auth/pin`)

O PIN protege **somente o acesso ao servidor** quando ele é exposto (LAN, Cloudflare Tunnel, Tailscale). Ele
**não** substitui a senha do perfil e **não** existe no modo local do APK.

- **Precedência:** configuração feita no app (`app_settings.access_pin`) → `CINE_ACCESS_PIN` do `.env` → padrão `4321`.
- **`GET /api/auth/pin`** devolve `{ required, authenticated, source: 'app'|'env'|'default'|'off', defaultPinInUse, mode: 'local'|'exposed' }`.
- **`PUT /api/auth/pin`** (admin) aceita `{ pin: "123456" }` (4–12 caracteres) ou `{ pin: "off", confirmRisk: true }`.
  Manter/definir o `4321` ou desativar o PIN **exige** `confirmRisk: true`; sem isso a API responde `400` com a explicação.
- **No app:** Menu de Cabine → **Como desbloquear recursos** → passo **6. Túnel e PIN**, que mostra a origem do PIN,
alerta quando o padrão público está em uso e permite definir/desativar com confirmação de risco.

```bash
# consultar o estado (sem revelar o PIN)
curl -s http://127.0.0.1:4174/api/auth/pin
# definir um PIN próprio (admin)
curl -s -X PUT -H 'Content-Type: application/json' -d '{"pin":"902144"}' http://127.0.0.1:4174/api/auth/pin
```

5. Sem chave, o app continua funcionando: as rotas respondem com `configured: false`/`ratings: {}` e a interface apenas não exibe esses enriquecimentos.

### 4.2 Addons de referência (`CINE_ADDONS_FEED_URL`)

O app expõe `GET /api/addons/referencia`, consumido pelo botão **Addons de referência** na aba *Addons*.

- **Sem configuração:** usa o arquivo versionado `public/addons-referencia.json`.
- **Com feed remoto:** defina `CINE_ADDONS_FEED_URL` (ex.: um JSON estático em GitHub Pages ou `raw.githubusercontent.com`) para atualizar a lista **sem publicar nova versão do app**. O feed é validado (somente `http(s)`, dedupe por id/URL, categorias `metadata|subtitles|stream`, teto de 40 entradas), passa por `assertSafeExternalUrl`/`fetchSafeWithRedirects` (bloqueio de rede privada) e fica em cache por 10 minutos; se o remoto falhar, cai no arquivo local.
- **Padrão recomendado:** mantêm `default: true` apenas addons de metadados/legendas (Cinemeta, OpenSubtitles v3, Streaming Catalogs, Anime Kitsu); fontes de vídeo ficam como opt-in de 1 clique.
- **Formato:** `{ "version": 1, "updatedAt": "AAAA-MM-DD", "addons": [{ "id", "name", "manifestUrl", "category", "language", "description", "default" }] }`.

### 4.3 Lista pessoal (não distribuída) e política

- Curadoria pessoal fica em `data/addons-referencia.local.json` (ignorado pelo git) e é **somada** à lista pública sem substituí-la.
- O repositório distribui apenas addons de **catálogo e legendas**; fontes de vídeo são escolha de quem instala.
- Regras completas em [`addons-politica.md`](addons-politica.md) (o que o projeto distribui, responsabilidades e diretrizes para PRs).

## 4.4 Android — modo local (sem PC)

O APK embute o frontend e sobe um servidor Kotlin em `127.0.0.1:4174` quando se escolhe **Abrir sem PC (modo local)** na tela inicial. Detalhes de arquitetura, endpoints suportados, validação em emulador e limites (acervo do PC, torrents, transcode) em [`android-modo-local.md`](android-modo-local.md).

- **Build:** `npm run build` antes de montar o APK (a task `copyWebDist` copia `dist/` para `android/app/src/main/assets/www`).
- **Remoto vs local:** o modo antigo (servidor no PC) continua sendo o padrão e é o único que expõe acervo local, torrents e painel Admin.

## 5. Verificação e diagnóstico

- **Diagnóstico do ambiente (`0` OK, `1` avisos, `2` falha bloqueante):**
  ```bash
  npm run doctor
  ```
- **Lint e build:**
  ```bash
  npm run lint
  npm run build
  ```
- **Smoke test da API local (somente leitura, com a API em execução):**
  ```bash
  npm run smoke
  ```
- **Verificação funcional de perfis/ratings, tags e revisão de arte (com a API em execução):**
  ```bash
  node scripts/verify-features.mjs
  ```

## 6. Comportamento quando runtimes externos estão ausentes

Se `ffmpeg`, `ffprobe` ou `vlc` não estiverem instalados ou configurados:
- O player web continua reproduzindo diretamente via streaming HTTP com suporte a `Range` (`/api/media/:id`) e legendas locais `.srt`/`.vtt` próximas ao vídeo.
- O endpoint `/api/player/capabilities` informa explicitamente a indisponibilidade de cada runtime, e a seleção de faixas alternativas com transcoding MP4 fica desabilitada sem quebrar a interface.
