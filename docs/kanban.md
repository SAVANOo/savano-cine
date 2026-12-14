# Kanban do Savano Cine

Este arquivo é o roteiro operacional do projeto. Cada mudança relevante deve mover um cartão
de coluna e terminar com um commit pequeno e verificável.

A auto-revisão do quadro acontece a cada 2 minutos e 30 segundos de trabalho contínuo,
com atualização do insight atual, riscos encontrados e próximo plano.

## Em andamento

| Prioridade | Cartão | Próxima verificação |
| --- | --- | --- |
| — | Nenhum cartão em andamento | Ciclo 7 concluído: `oxlint` 0, `vite build`, `35/35` E2E, `49/49` unit, `npm run verify` (14 checks) e `:app:assembleDebug` verdes |

## Próximo ciclo

| ID | Prioridade | Cartão pendente | Resultado esperado |
| --- | --- | --- | --- |
| — | — | Nenhum cartão acionável restante | Ciclo 7 entregue; o que depende de aparelho arm64/torrent segue em **Bloqueado** |

## Ciclo 7 — Mobile-first "Sem PC" (em execução)

> Diagnóstico em [`docs/experiencia-mobile-sem-pc.md`](experiencia-mobile-sem-pc.md) e
> [`docs/backlog-exploratorio.md`](backlog-exploratorio.md) §9. Prioridade sobre os cartões
> Android bloqueados por ambiente.

| ID | Prioridade | Cartão | Critério de verificação |
| --- | --- | --- | --- |
| MC-01 | P0 | **Entrada local-first no APK:** modo local como CTA primário, servidor/túnel em "Avançado", remover IP fixo (`192.168.18.136`) e explicar o que cada modo entrega | `ConnectActivity` + layout; AVD abre sem PC em 1 toque; lint/build verdes |
| MC-02 | P0 | **Roteiro com checkpoints reais:** etapas calculadas do estado (addons → fonte → pasta/galeria → chaves → proteção), abertura na primeira pendente, verde quando concluída e persistência por perfil | `UnlockGuideModal` + estado; E2E `375×812`; nenhum passo de `.env`/tecla no mobile |
| MC-03 | P0 | **Chaves in-app (BYOK):** colar/salvar mascarado e criptografado (Keystore no Android, arquivo restrito no Node), status "configurada/inválida" e remover; nunca devolver o valor | Endpoints `status`/`set`/`clear`; teste de que o segredo não sai em GET/log/telemetria |
| MC-04 | P0 | **Robustez PT-BR e ErrorBoundary:** normalização defensiva de addons, boundary por painel, "Voltar ao início" sem loop, reporte de erro e separação filtro × pacote PT-BR | Manifesto incompleto não derruba o app; teste do boundary; filtro PT-BR sem crash |
| MC-05 | P0 | **Catálogo × fonte:** badge "sem fonte", CTA para instalar fonte HTTP, aviso de torrent no APK lite e remover fallback silencioso `usedFallbackAll` | Card/detalhe distinguem metadado de fonte; E2E de zero fontes; política de addons respeitada |
| MC-06 | P0 | **Senha de perfil real no modo local:** migração `LocalStore` (DB v2), hash forte, `unlock` validando de verdade, criação de perfil com confirmação e primeiro perfil protegido | Migração sem perder perfis/progresso; senha correta/incorreta cobertas por teste; smoke no AVD |
| MC-07 | P1 | **PIN `4321` opcional:** desligado por padrão no modo local; em túnel exigir configuração explícita ou confirmar risco; remover o `4321` do roteiro e diferenciar senha de perfil × PIN remoto | `/api/auth/pin` reflete o modo; docs e copy atualizados; E2E de gate |
| MC-08 | P1 | **SAF humanizado:** pré-explicador do seletor Android, MediaStore como caminho primário, estado de sucesso com contagem e ações trocar/remover pasta | `MainActivity` + UI; texto "Usar esta pasta/Permitir"; reescolha após revogação |
| MC-09 | P1 | **Telemetria/diagnóstico mobile:** persistir eventos e erros no SQLite local, painel "Diagnóstico" no app e exportar/compartilhar JSON com opt-in remoto | `LocalServer` grava; painel lista funil e falhas; export sem chaves/conteúdo |
| MC-10 | P1 | **Instrumentar o funil:** `guide_step_view/complete`, `addon_install_result`, `stream_query_result` (zero fontes), `error_boundary`, `saf_pick_result`, `profile_password_set`, `key_save_result` | Eventos aparecem no diagnóstico; teste unitário do payload mínimo |
| MC-11 | P2 | **Polimento mobile:** ocultar atalhos de teclado em `pointer: coarse`, alvos ≥ 44px, densidade e copy em 375×812 | Auditoria visual + axe sem violações; screenshots inspecionados |
| MC-12 | P2 | **Regressão mobile automatizada:** E2E cobrindo checkpoints do roteiro, PT-BR, zero fontes e senha de perfil no modo local | `test:e2e` verde em `375×812`; casos adicionados a `critical-flows.spec.ts` |
| MC-13 | P0 | **Fechar o servidor local:** bind em `127.0.0.1`, token local no handshake, validação de `Origin`/CSRF e limites de request (hoje `NanoHTTPD(port)` abre em todas as interfaces sem auth) | Porta só acessível do próprio aparelho; teste de acesso LAN negado |
| MC-14 | P0 | **Endurecer WebView:** bridge `SavanoNative` só na origem local, `shouldOverrideUrlLoading`/`onCreateWindow` para links externos, validar URL do player nativo e desligar `allowFileAccess`/mixed/third-party | Links externos abrem no navegador; bridge indisponível em modo remoto; teste de URL maliciosa |
| MC-15 | P0 | **Paridade de addons no modo local:** `PATCH` de enabled/languageTag, normalização defensiva, `resolvedLanguage`/`configRequired`/health e pacote PT-BR separado do filtro | Toggle e idioma persistem; manifesto incompleto não derruba a UI |
| MC-16 | P0 | **Proxy de stream no modo local:** `/api/addons/http-proxy` com headers, Range e reescrita HLS; `notWebReady` explicitamente indisponível sem FFmpeg | Streams HTTP/HLS dos addons tocam; fallback de erro claro |
| MC-17 | P0 | **Paridade de legendas:** `/api/addons/subtitle-proxy` (SRT→VTT + download), busca/download em `/api/media/:id/subtitles/*` e seleção PT-BR | OpenSubtitles recomendado funciona no celular; legenda baixada abre no player |
| MC-18 | P0 | **Progresso local persistente:** `/api/progress` grava no `LocalStore`, `/api/library` mescla progresso, `mediaKey` unificado entre player web e nativo | “Continue assistindo” do celular funciona após reiniciar; teste de retomada |
| MC-19 | P0 | **Porta local correta:** fallback real de porta e propagação da porta ativa ao `NativePlayerActivity`/UI (sem fallback silencioso para servidor remoto) | Colisão em 4174 inicia em 4175; legenda/progresso do player nativo continuam funcionando |
| MC-20 | P0 | **Paridade de perfis no modo local:** POST com `id` atualiza (não duplica), `is_kids`, senha com hash/salt, `hasPassword`, unlock real, bloquear exclusão do admin | Editar não duplica; perfil Infantil filtra; senha correta/incorreta cobertas |
| MC-21 | P1 | **Recuperação de permissão/SAF:** intent para configurações do Android, re-solicitar mídia, Android 14 parcial, trocar/remover pasta e pré-explicador do seletor | Usuário que negou acesso consegue voltar; pasta atual pode ser trocada/removida |
| MC-22 | P1 | **Gating por capacidade:** esconder/desabilitar Minha Lista, notas, Social, Me Surpreenda, downloads, Admin, Debrid, fontes, Controle Remoto e Watch Party quando a rota não existe no modo local | Nenhum botão leva a 404/501; aviso “exige PC” quando aplicável |
| MC-23 | P1 | **Home local com hero online:** usar trending/recomendações dos addons como hero quando o acervo local estiver vazio; badge “sem fonte” nos cards | Home deixa de abrir vazia no modo local; card sem fonte tem CTA |
| MC-24 | P1 | **Resiliência de rede:** helper `fetchWithTimeout`, retry/backoff para addons, estados offline e fim de spinners infinitos | Nenhum fluxo fica “Instalando...” para sempre; timeout testado |
| MC-25 | P1 | **Performance mobile:** consulta de addons em paralelo com deadline, cache SQLite de catálogo/meta, índice único de MediaStore, cache SAF e limite de bytes do artwork | Abrir título responde em < 10 s; catálogo de 500 vídeos não faz 500 queries |
| MC-26 | P0 | **Sessão e credenciais:** token de sessão assinado no servidor, `requireAdmin` sem bypass por cookie ausente, hash de senha com `scrypt`/Argon2id + salt | Cookie forjado não vira admin; unlock validado no servidor; teste de autorização |
| MC-27 | P1 | **Conexão sem digitar:** deep link `savanocine://connect?server=`, QR com o schema, colar da área de transferência e troca de modo local ↔ PC nas configurações | QR/link do túnel abre o app já conectado; troca de modo disponível |
| MC-28 | P1 | **Onboarding mobile real:** seletores de tour responsivos, remover dicas de teclado/mouse no toque, checkpoints do roteiro e primeiro perfil com senha | Tour destaca elementos visíveis em 375×812; roteiro abre na primeira pendência |
| MC-29 | P1 | **CI/testes Android:** job Gradle debug + testes Kotlin/instrumentação e smoke no AVD; remover caminho fixo do Gradle no release | CI compila Android; release roda em máquina sem o caminho do `savio` |
| MC-30 | P2 | **Política e docs:** mover URLs de addons de vídeo do `StremioAddonsPanel` para feed pessoal, matriz de capacidades por modo e consolidar status real no kanban | `addons-politica.md` sem contradição; docs batem com o APK |

### Entrega 2026-12-13

**Concluído (verificado por `npm run build`, `npm run lint`, `49/49` unit, `:app:assembleDebug` e smoke no AVD `Savano_ATD_35`/Android 15):**

- `MC-01` entrada local-first no `ConnectActivity` (modo local como CTA principal, servidor como avançado, sem IP pré-preenchido), deep link `savanocine://connect` e troca de modo nas Configurações.
- `MC-02` roteiro com checkpoints (addons/fonte, acervo, chaves, proteção), sem `.env`/teclas no celular e com abertura na primeira pendência.
- `MC-03` chaves TMDB/OpenSubtitles in-app (AES-256-GCM no Node, status sem devolver valor, remover) + UI no roteiro.
- `MC-04` normalização defensiva de addons, `PATCH` de enabled/idioma, `ErrorBoundary` com reporte, retry sem loop e "Voltar ao início".
- `MC-05` catálogo × fonte: mensagem de zero fontes com CTA, fim do fallback silencioso de idioma, aviso no card "Em alta" e política de addons (URLs de vídeo removidas do código).
- `MC-06`/`MC-20` senha de perfil real no local (PBKDF2, migração DB v2, unlock, admin protegido, edição sem duplicar, `isKids`).
- `MC-07` PIN `4321` sai do roteiro; senha de perfil separada do PIN de túnel (documentado).
- `MC-08`/`MC-21` SAF com pré-explicador nativo, remover pasta, botão de permissões do Android e tratamento de acesso parcial (Android 14).
- `MC-09`/`MC-10` telemetria no SQLite local, painel **Diagnóstico**, exportar/compartilhar e eventos de roteiro/addon/stream/erro/senha.
- `MC-11` atalhos de teclado ocultos no toque, alvos maiores e `viewport-fit=cover`.
- `MC-13` servidor local em `127.0.0.1` com token de handshake (cookie/header/query) e 401 sem token.
- `MC-14` bridge só no modo local, links externos no navegador, `allowFileAccess`/mixed content/third-party desligados e `onRenderProcessGone`.
- `MC-15` paridade de addons (PATCH, languageTag, resolvedLanguage, configRequired, health default, upgrade preservando ajustes).
- `MC-16` proxy HTTP/HLS local com headers e Range; `notWebReady` usa URL direta no app.
- `MC-17` proxy de legenda local (SRT→VTT + download) e busca de legendas dos addons.
- `MC-18` progresso local persistente (`/api/progress`), `mediaKey` unificado e "Continue assistindo" do celular.
- `MC-19` fallback real de porta (4174–4178) e porta/token propagados ao player nativo.
- `MC-22` gating de Admin/Debrid/fontes/Comunidade/Me Surpreenda/Controle Remoto/Watch Party/download no modo local.
- `MC-24` `fetchWithTimeout` nos fluxos principais e limite de tamanho de manifesto.
- `MC-25` addons em paralelo com deadline, cache de catálogo/meta, MediaStore O(n²) corrigido, cache SAF e teto de 64 MB no artwork.
- `MC-26` sessão assinada por HMAC, `requireAdmin` sem bypass, `scrypt` com salt + migração do hash legado.
- `MC-27` deep link/QR do túnel com schema e colar da área de transferência.
- `MC-28` tour com alvos mobile e dicas adaptadas ao toque.
- `MC-29` workflow Android CI e remoção do caminho fixo do Gradle no release.

**Validado no emulador (2026-12-13):** boot local sem PC, token (401/200), streaming com `Range 206`,
galeria MediaStore, player HTML5, progresso local (`50%`), instalação 4/4 recomendados, filtro PT-BR sem crash,
toggle/idioma de addon persistidos, proxy HTTP/HLS `206`, proxy de legenda `text/vtt`, senha de perfil
(401/200), admin não excluível, deep link do túnel e pré-explicador do SAF.

**Fechamento do Ciclo 7 (2026-12-13, PR #67):**

- `MC-07` passo **6. Túnel e PIN** no roteiro: explica `CINE_ACCESS_PIN` × senha de perfil, mostra a origem do PIN
  (`app`/`env`/`default`/`off`) e permite definir/desativar com `confirmRisk`; `PUT /api/auth/pin` protegido por admin.
  Evidência: `npm run verify` → `PASS PIN do túnel reflete o modo e exige confirmação de risco`.
- `MC-12` `tests/e2e/mobile-local.spec.ts` (375×812): roteiro por checkpoints, filtro PT-BR, home sem fonte com badge
  “Sem fonte” e senha de perfil (errada 401 → certa entra). Evidência: `4/4` no arquivo e `35/35` na suíte E2E.
- `MC-23` hero passa a usar o trending dos addons quando `catalog.length === 0`, com aviso e badge “Sem fonte”.
- `MC-25` `ArtworkCache.kt` persiste capas em disco (TTL 30 dias, teto 128 MB, evicção LRU) antes do LRU em memória.
- `MC-30` matriz de capacidades e lista de endpoints de `docs/android-modo-local.md` revisadas (Comunidade/Debrid como
  “precisa do PC”); `docs/addons-politica.md` sem URLs de vídeo e nenhuma URL de fonte de vídeo em `src/`/`public/`.
- Extra: addons com manifesto incompleto não derrubam mais o gerenciador e `fetchWithTimeout` repete GETs uma vez.


## Bloqueado — requer decisão/ambiente (`Rule 1.7`)

Registros históricos do Ciclo 5 (todos entregues/validados; mantidos para rastreabilidade). O status atual do Android é o do **Ciclo 7**, validado no AVD `Savano_ATD_35` (Android 15) em 2026-12-13.

| Prioridade | Cartão | Bloqueio verificado |
| --- | --- | --- |
| P1 | **Ciclo 5 (Degrau 1) — Frontend embutido + serviço local + SQLite on-device** | **Entregue (Fase 2)** em `LocalServer.kt`/`LocalStore.kt` + `copyWebDist`: o app abre sem PC, com perfis, addons, catálogo online, legendas e progresso no aparelho. Ver `docs/android-modo-local.md`. |
| P1 | **Ciclo 5 (Degrau 1) — Fase 3b: pasta arbitrária via Android SAF** | **Entregue** (`SafLibrary.kt` + bridge `SavanoNative`, indexação recursiva, legendas `.srt/.vtt` vizinhas convertidas e pré-selecionadas, grant persistido com auto-descarte). |
| P1 | **Ciclo 5 (Degrau 1) — Player Nativo `Media3/ExoPlayer` sem transcode** | **Entregue (Fase 4)**: `NativePlayerActivity` com Media3 1.5, controle nativo, legendas e progresso; validado no AVD (vídeo + legenda renderizados pelo ExoPlayer). |
| P1 | **Ciclo 5 (Degrau 2) — Motor Torrent P2P em Go (`arm64`)** | **Implementado como build opcional** (`android/torrent-engine` + `TorrentBridge` + rotas `/api/addons/torrent-*`, cache LRU 3 GB). Go+gomobile instalados e AAR gerado (arm64+amd64); `Engine.start` validado no AVD. **Pendente:** sessão P2P completa em aparelho **arm64** (o AVD reinicia com o motor ativo). Ver `docs/android-torrent.md`. |
| — | *(nenhum bloqueado: release v2.5.1 publicada)* | `Rule 1.0`/`1.7`/`2.2`/`2.3` cumpridas em 2026-12-14 para a v2.5.1 (`20501`); único bloqueio real segue sendo a validação P2P em aparelho arm64. |

> O plano técnico dos 36 cartões das features Stremio Web (`v5–v6.2.0`) foi integralmente entregue e está consolidado na seção **Concluído**.

---

## Concluído

- **Release Android v2.5.1 (20501) — 2026-12-14**:
  - **APK lite assinado:** `savano-cine-v2.5.1-arm64-v8a.apk` (3.541.214 bytes, SHA-256 `8c96dcdc…134db`, signer `c29d2951…aebbb`), R8 + `apksigner` verificado.
  - **Conteúdo:** Ciclo 7 (mobile-first sem PC) + perf no `/api/library` (cache em disco da arte das séries e orçamento de 600 ms no TVMaze).
  - **Smoke test (`Rule 1.7`)** no AVD `Savano_ATD_35` (Android 15): instalação, `ConnectActivity` em 508 ms, processo ativo e sem crash no logcat.
  - **Savano Store:** `catalog/catalog.json` atualizado via `publish-release.mjs` (PR #41); release `v2.5.1` publicada com APK + `release-manifest.json`.

- **Release Android v2.5.0 (20500) — 2026-12-13**:
  - **APK lite assinado:** `savano-cine-v2.5.0-arm64-v8a.apk` (3.515.606 bytes, SHA-256 `2f3979cb…c56a`), R8 + `apksigner` verificado.
  - **Smoke test (`Rule 1.7`)** no AVD `Medium_Phone_API_37.0`; release publicada e Savano Store atualizada (PR #28 da store).
  - **Nota:** variante **full** (com motor torrent Go, ~45 MB) permanece opt-in via `npm run android:torrent-aar` até validação em aparelho arm64.

- **Android — Motor Torrent em Go (Ciclo 5, Fase 5, build opcional) (2026-12-13)**:
  - **Go (`android/torrent-engine`)**: `anacrolix/torrent` v1.66.1, HTTP loopback com Range (`http.ServeContent`, readahead 24 MB), `Add/Status/FilesJSON/StreamURL`, cache em disco com poda LRU (3 GB padrão) e 8 trackers padrão. `go build`/`go vet` verdes.
  - **AAR gomobile** (arm64 + amd64) gerado com `npm run android:torrent-aar` (inclui `libc++_shared.so` do NDK e `GOFLAGS=-ldflags=-checklinkname=0`).
  - **Kotlin (`TorrentBridge.kt`)**: fachada por reflexão (o app compila com e sem o AAR); `capabilities.torrent` reflete o estado real.
  - **API local**: `/api/addons/torrent-prepare`, `/torrent-stream` (302 com Range), `/torrent-status`, `/torrent-info`; streams `infoHash` de addons passam a ser oferecidos quando o motor está ativo.
  - **Empacotamento**: release padrão continua **lite** (~2,7 MB); build **full** (~45 MB, arm64) é opt-in e está documentado em `docs/android-torrent.md` com o status de validação (lib nativa carrega e o motor inicia no AVD; sessão P2P completa requer aparelho arm64).

- **Android — Player Nativo Media3/ExoPlayer (Ciclo 5, Fase 4) (2026-12-12)**:
  - **`NativePlayerActivity.kt` + `activity_native_player.xml`:** Media3 1.5.1 (`media3-exoplayer`/`media3-ui`), `PlayerView` com controle nativo, seek, legendas VTT e salto inicial por `start_sec`.
  - **`MainActivity`:** bridge `SavanoNative.openNativePlayer(...)` (resolve caminhos relativos para `127.0.0.1:<porta>`); entrada no menu Opções do player quando `capabilities.nativePlayer` está ativo.
  - **Progresso:** salvamento a cada 15s e ao pausar/sair via `/api/addons/progress` (SQLite on-device).
  - **Validação no AVD:** Activity aberta pelo menu, vídeo renderizado pelo ExoPlayer com controles e legenda `Segunda linha de teste` visível.

- **Android — Pasta Escolhida (Ciclo 5, Fase 3b) (2026-12-12)**:
  - **`SafLibrary.kt`:** `ACTION_OPEN_DOCUMENT_TREE` com grant persistido, indexação recursiva (vídeo + `.srt`/`.vtt`), pareamento de legendas vizinhas, `srtToVtt` no aparelho e detecção de idioma.
  - **`LocalServer.kt`:** `/api/saf/status`, `/api/saf/forget`, streaming `saf-*` com Range, `/api/media/<id>/subtitle` e `/tracks`; biblioteca mescla SAF + MediaStore com prioridade para a pasta.
  - **`MainActivity`:** bridge JS `SavanoNative.pickFolder()` + evento `savano:saf-updated` para a UI reescanear.
  - **Frontend:** botão **Escolher pasta do celular** / `Pasta: <nome>` no Acervo Local; auto-seleção da legenda PT-BR ao carregar `subtitleUrl`.
  - **Validação no AVD:** pasta `Movies` escolhida pela UI nativa, vídeo com `.srt` vizinho listado, `200`/`206` no streaming e legenda renderizada no player (texto do cue visível durante a reprodução).

- **Release Android v2.4.1 (20401) — 2026-12-12**:
  - **APK assinado:** `savano-cine-v2.4.1-arm64-v8a.apk` (2.625.728 bytes, SHA-256 `3b96414d…3b33`).
  - **Smoke test (`Rule 1.7`)** no AVD `Medium_Phone_API_37.0`, release publicada e Savano Store atualizada (PR #27).

- **Android — Catálogo do Aparelho (Ciclo 5, Fase 3a) (2026-12-12)**:
  - **`DeviceLibrary.kt`:** leitura de vídeos via `MediaStore` com título limpo (tags de release, anos, sites), detecção de episódio (`S01E02`/`1x02`/`T1E2`) e encadeamento de próximo episódio.
  - **`LocalServer.kt`:** `/api/library` passa a devolver os vídeos do aparelho; novo `/api/library/scan`; `/api/media/<id>` com **HTTP Range** (`206`) para seek; `/api/media/<id>/streams` e `/subtitles` mínimos.
  - **Permissões (`AndroidManifest`, `MainActivity`):** `READ_MEDIA_VIDEO`/`READ_EXTERNAL_STORAGE` pedidos ao abrir o modo local; `capabilities.deviceLibrary` para a UI.
  - **Frontend (`App.tsx`):** estado vazio do Acervo Local mostra **Escanear vídeos do aparelho** quando a capacidade existe.
  - **Validação no AVD (`Rule 1.7`):** vídeo de teste no MediaStore aparece como "Interestelar (2014)", streaming responde `200`/`206` e o `<video>` do player atinge `readyState=4` com `currentTime` avançando (sem erro).

- **Release Android v2.4.0 (20400) — 2026-12-12 (`Rule 1.0` / `Rule 2.0`)**:
  - **APK assinado:** `savano-cine-v2.4.0-arm64-v8a.apk` (2.619.408 bytes, SHA-256 `c66bcacd…40da`) gerado com R8/ProGuard e `apksigner` verificado.
  - **Smoke test (`Rule 1.7`):** AVD `Medium_Phone_API_37.0` — `adb install` do APK de release, `ConnectActivity` aberta sem crash e modo local validado (`/api/health` = v2.4.0 + gate de perfis renderizado).
  - **Publicação (`Rule 2.2`):** release `v2.4.0` com APK + `release-manifest.json` em `SAVANOo/savano-cine`.
  - **Savano Store (`Rule 2.3`):** `catalog/catalog.json` atualizado e mesclado (PR #25 do repositório da store).

- **Android — Modo Local (Ciclo 5, Fase 2) (2026-12-12)**
  - **Build (`android/app/build.gradle.kts`, `.gitignore`):** task `copyWebDist` embute `dist/` em `assets/www` a cada build; dependência `nanohttpd`; assets gerados ficam fora do git.
  - **Serviço on-device (`LocalServer.kt`, `LocalStore.kt`):** servidor em `127.0.0.1:4174` servindo o frontend (com fallback SPA) + subconjunto da API (perfis, addons, progresso, catálogo/meta/streams/subtitles via proxy, proxy de capas com LRU e bloqueio de host privado); SQLite local para perfis/addons/progresso; streams `infoHash` filtrados (torrent exige PC).
  - **UX (`ConnectActivity`, `MainActivity`, layout):** novo botão **Abrir sem PC (modo local)**, com aviso do que exige servidor; modo persistido e reversível.
  - **Docs:** `docs/android-modo-local.md` com arquitetura, endpoints, validação e limites.
  - **Validação (`Rule 1.7`):** AVD `Medium_Phone_API_37.0` — build `:app:assembleDebug`, instalação, boot **sem PC**, perfil semeado, banner do roteiro, addon de referência instalado, catálogo online com capas e detalhe de série com episódios; `GET /api/health`, `/api/library`, `/api/addons*` e `/api/artwork-proxy` conferidos via `adb forward`.

- **Ciclo 6 — Feed de Addons de Referência & Roteiro no App (2026-12-12)**
  - **Feed curado (`public/addons-referencia.json`, `scripts/addons-referencia.mjs`, `api-server.mjs`):** `GET /api/addons/referencia` com validação estrita (somente `http(s)`, dedupe por id/URL, categorias `metadata|subtitles|stream`, teto de 40) e suporte a feed remoto via `CINE_ADDONS_FEED_URL` (ex.: JSON estático em GitHub Pages/raw) com fallback para o arquivo local e cache de 10 min.
  - **UI (`ReferralAddonsModal.tsx`, `StremioAddonsPanel.tsx`):** botão **Addons de referência** com agrupamento por categoria, selo *Recomendado* e **Instalar recomendados** em 1 clique (apenas os 4 de metadados/legendas são `default`; fontes de vídeo ficam opt-in).
  - **Roteiro no app (`UnlockGuideModal.tsx`, `Sidebar.tsx`, `App.tsx`):** guia de 5 passos para quem só instalou o app (addons → legendas/áudio → endereço do servidor → chaves opcionais com snippet copiável → PIN), acessível pelo Menu de Cabine e por banner de primeira execução dispensável por perfil.
  - **Docs:** `.env.example` + `docs/operacao.md` §4.1 (como gerar TMDB/OpenSubtitles e verificar).
  - **Verificação:** `oxlint` (0), `tsc -b && vite build`, `48/48` unit (novos testes de `normalizeReferralFeed`/fallback) e `30/30` E2E.

- **Ciclo 6 — Áudio/Legenda Inteligente por Perfil (2026-12-11)**
  - **Player (`VideoPlayer.tsx`, `App.tsx`):** pré-seleção automática quando não há preferência salva — perfis Kids priorizam áudio PT-BR (dublado); demais perfis mantêm a faixa original e ativam legenda PT-BR automaticamente quando o áudio não é português.
  - **Verificação:** `oxlint` (0), `tsc -b && vite build`, `43/43` unit e `30/30` E2E.

- **Ciclo 6 — Sagas Enriquecidas (2026-12-11)**
  - **Home (`App.tsx`):** coleções automáticas agora em **ordem cronológica** (ano) com legenda `N/M assistidos · ordem cronológica`, sem sair da Home.
  - **Verificação:** `oxlint` (0), `tsc -b && vite build`, `43/43` unit e `30/30` E2E.

- **Ciclo 6 — Atalhos de Contexto na Home & Pôster no Controle Remoto (2026-12-11)**
  - **Home (`App.tsx`, `api-server.mjs`, `catalog.ts`):** chips **Para ver hoje**, **Curtos** (`<= 100 min`), **Recém-adicionados** e **Clássicos** no Acervo Local, filtrados sem sair da Home; `durationSeconds` passa a vir no payload da biblioteca.
  - **Controle Remoto (`RemoteControlView.tsx`, `realtime-routes.mjs`):** pôster do título em reprodução enviado pelo player e exibido no celular.
  - **Verificação:** `oxlint` (0), `tsc -b && vite build`, `43/43` unit e `30/30` E2E (novo teste dos atalhos de contexto).

- **Ciclo 6 — Filtros de Descoberta, Foco e Toque (2026-12-11)**
  - **Me Surpreenda (`discover-surprise.mjs`, `api-server.mjs`, `SurprisePickerView.tsx`):** filtros **Nota mínima** (`6+/7+/8+`) e **Duração máxima** (`≤100/120/150 min`) com `parseRuntimeMinutes` (aceita `98 min`, `1h 38min`, `2h`) e `runtime` do Cinemeta.
  - **Player (`VideoPlayer.tsx`):** auto-hide dos controles é suspenso enquanto o foco de teclado/D-pad está dentro do chrome do player (`Rule 5.4`).
  - **Toque (`MediaCard.tsx`, `AddonCarouselRow.tsx`):** ações reveladas no hover/foco agora aparecem em `pointer: coarse` (alvos `>= 24px`).
  - **Verificação:** `oxlint` (0), `tsc -b && vite build`, `43/43` unit e `29/29` E2E.

- **Ciclo 6 — Modularização do Player & Registro de Bloqueios (2026-12-11)**
  - **Modularização (`PlayerShortcutsModal.tsx`, `PlayerRemotePopover.tsx`):** guia de atalhos e popover de controle remoto extraídos do `VideoPlayer.tsx` sem alteração de comportamento.
  - **Kanban:** cartões Android do Ciclo 5 movidos para **Bloqueado** com o bloqueio verificado (toolchain `go` ausente, sem aparelho/emulador via `adb`, escopo nativo de 1,5–2 semanas).
  - **Verificação:** `oxlint` (0), `tsc -b && vite build`, `41/41` unit e `29/29` E2E.

- **Ciclo 6 — Trickplay Online na Timeline (2026-12-11)**
  - **Backend (`scripts/api-server.mjs`):** `GET /api/addons/stream-thumbnail?url=&t=` gera miniatura sob demanda via FFmpeg (`-ss` antes de `-i`, 8s de timeout, concorrência máx. 2, `429` quando saturado), cache memória + disco em `data/thumbnails/` e `Cache-Control: public, max-age=86400`. Aceita apenas `/api/addons/*` internos ou URLs externas validadas por `fetchSafeWithRedirects` + `assertSafeExternalUrl`.
  - **Player (`CinemaScrubber.tsx`, `VideoPlayer.tsx`):** preview da timeline agora funciona em streams HTTP/Torrent (antes só mídia local).
  - **Verificação:** `oxlint` (0), `tsc -b && vite build`, `41/41` unit e `29/29` E2E (novo teste de bloqueio de destino interno/host privado/tempo inválido) + teste manual com vídeo externo (200 `image/jpeg`).

- **Ciclo 6 — Estatísticas Visuais de Perfil (2026-12-11)**
  - **Backend (`scripts/routes/social-routes.mjs`):** `stats` do feed agora inclui `watchedHours` (soma real de `watch_progress` + `stremio_progress`), `favoriteGenre` (gênero mais bem avaliado via `json_each(genres_json)`) e `achievements` (conquistas da casa).
  - **UI (`SocialFeedView.tsx`):** barra de estatísticas com horas em `tabular-nums`, gênero favorito traduzido e chips de conquistas com ícones Lucide (sem emoji).
  - **Verificação:** `oxlint` (0), `tsc -b && vite build`, `41/41` unit e `28/28` E2E.

- **Ciclo 6 — Watch Party com Presença e Reações (2026-12-11)**
  - **Backend (`scripts/routes/realtime-routes.mjs`):** `POST /api/party/:code/reaction` (allowlist `heart|clap|laugh|fire|wow`), evento SSE `reaction`, `participants` com heartbeat e janela de graça de 30s, e `GET /api/party/:code` retornando `participants`/`reactions`.
  - **Player (`VideoPlayer.tsx`):** lista de quem está na sala, barra de reações rápidas (ícones Lucide, sem emoji) e bolhas flutuantes animadas com `SPRING_TACTILE`.
  - **Testes (`critical-flows.spec.ts`):** E2E de presença via `EventSource`, reação válida, reação inválida (`400`) e estado da sala; cookies de sessão/E2E agora usam `BASE_ORIGIN` (porta real do runner).
  - **Verificação:** `oxlint` (0), `tsc -b && vite build`, `41/41` unit e `28/28` E2E.

- **Ciclo 6 — Cache em Disco de Capas Externas (2026-12-11)**
  - **Backend (`scripts/artwork-cache.mjs`, `api-server.mjs`):** `GET /api/artwork-proxy?url=` com `assertSafeExternalUrl`/`fetchSafeWithRedirects` (bloqueio de rede privada e redirect-SSRF), allowlist de MIME de imagem, limite de 12 MB, cache LRU em `data/artwork-cache/` (TTL 30 dias, teto 512 MB) e `Cache-Control: public, max-age=86400, immutable`.
  - **Frontend (`domain/artworkProxy.ts`):** capas externas de `MediaCard`, `AddonCarouselRow`, `UnifiedCarouselRow`, `OnlineCatalogView` e `AddonDetailView` passam pelo proxy; URLs locais seguem diretas.
  - **Verificação:** `oxlint` (0), `tsc -b && vite build`, `41/41` unit (cache determinístico, TTL, evicção LRU e helper) e `27/27` E2E; teste manual do proxy (200 + cache hit + host privado bloqueado).

- **Ciclo 6 — Typeahead em Dropdowns Longos (2026-12-11)**
  - **Novo primitivo (`ui/SearchableSelect.tsx`):** dropdown acessível (`aria-haspopup`/`role="listbox"`) com filtro por texto, navegação `↑`/`↓`/`Enter` e `Escape`.
  - **Aplicação (`App.tsx`, `OnlineCatalogView.tsx`):** filtro de gênero do Acervo Local e seletor de catálogo online passam a aceitar digitação.
  - **Verificação:** `oxlint` (0), `tsc -b && vite build`, `37/37` unit e `27/27` E2E (novo teste de typeahead).

- **Ciclo 6 — Nota por Episódio & Modularização do Player (2026-12-11)**
  - **Notas (`scripts/episode-ratings.mjs`, `api-server.mjs`, `ShowDetailView.tsx`):** novo `GET /api/episode-ratings?q=&season=` com cache SQLite (`episode_ratings_cache`, TTL 7 dias) e TMDB opcional (`TMDB_API_KEY`); badge de nota por episódio com `sc-tabular`, oculto quando a preferência **Ocultar notas (anti-spoiler)** está ativa.
  - **Modularização (`PlayerShortcutsModal.tsx`):** guia de atalhos extraído do `VideoPlayer.tsx` para componente próprio.
  - **Verificação:** `oxlint` (0), `tsc -b && vite build`, `37/37` unit e `26/26` E2E.

- **Ciclo 6 — Sessão em Grupo no Me Surpreenda (2026-12-11)**:
  - **Backend (`discover-surprise.mjs`, `api-server.mjs`):** novo parâmetro `groupProfileId` em `GET /api/discover/surprise`; `mergeAffinityGenres` intercala os gêneros favoritos de 2 perfis (com teste unitário).
  - **UI (`SurprisePickerView.tsx`, `App.tsx`):** seção **Sessão em Grupo** no popover de Filtros com seleção do segundo perfil da casa.
  - **Verificação:** `oxlint` (0), `tsc -b && vite build`, `35/35` unit e `26/26` E2E.

- **Ciclo 6 — Acessibilidade WCAG 2.2 AA (`Rule 5.4` / `Rule 8.4`) (2026-12-11)**:
  - **Suíte `@axe-core/playwright` (`tests/e2e/accessibility.spec.ts`):** zero violações na Home nos 3 temas (*Noir Âmbar*, *Claro*, *Momolada*) e em `375x812`.
  - **Contraste (`tokens.css`):** novo token `--sc-accent-text` (âmbar escurecido no tema Claro) e `--sc-text-muted` ajustado; `text-[var(--sc-accent-text)]` substitui `text-[var(--sc-accent)]` em todo o frontend.
  - **Nome acessível (`MediaCard.tsx`, `Sidebar.tsx`):** rótulos via `sr-only`/`aria-hidden` eliminando `label-content-name-mismatch`; capa com `alt` decorativo e badges ocultos para leitores de tela.
  - **Verificação:** `oxlint` (0 warnings/errors), `tsc -b && vite build`, `34/34` unit e `26/26` E2E (`critical-flows` + `accessibility`).

- **Ciclo 6 — Preferências de Reprodução, Legendas, Densidade & Atalhos (2026-12-11)**:
  - **Preferências (`ProfileSettingsModal.tsx`, `index.css`, `MediaCarousel.tsx`):** densidade de cards (*Compacto*/*Padrão*/*Conforto*) via `data-density` e variáveis `--sc-card-w-*`; remapeamento de atalhos do player com captura de tecla e **Restaurar padrão** (`domain/playerShortcuts.ts`).
  - **App (`App.tsx`):** auto-entrada no último perfil quando `savano-cine-tv-mode` está ativo, aplicação da densidade por perfil e rota `404` amigável (`NotFoundView.tsx`).
  - **Player (`VideoPlayer.tsx`):** atalhos do player agora respeitam o mapa do perfil e o guia reflete as teclas customizadas.

- **Ciclo 6 — Preferências de Reprodução, Legendas & Navegação (2026-12-11)**:
  - **Player (`VideoPlayer.tsx`, `ProfileSettingsModal.tsx`):** popup de próximo episódio respeita `savano-cine-next-ep-sec` (`15/30/60/90s`); preferência **Priorizar legendas externas (addons)** com auto-seleção da faixa embutida PT-BR; persistência de idioma de áudio/legenda e offset por série entre episódios (binge-watching).
  - **Legendas (`scripts/opensubtitles-hash.mjs`, `api-server.mjs`):** hash OpenSubtitles (`64KB` início + fim + tamanho) enviado como `moviehash`/`moviebytesize` na busca, com testes unitários.
  - **Navegação (`App.tsx`, `NotFoundView.tsx`):** rota desconhecida renderiza `404` amigável com retorno para a Home.
  - **Próximo Episódio (`VideoPlayer.tsx`, `uiHelpers.ts`):** miniatura do próximo episódio com `blur` anti-spoiler quando ainda não assistido.

- **Ciclo 4.5 — Player Pro, Downloads Offline, EPG & Preferências**:
  - **Player Pro (`scripts/api-server.mjs`, `CinemaScrubber.tsx`, `PlayerTrackMenu.tsx`, `VideoPlayer.tsx`):** extração de capítulos via `ffprobe -show_chapters` com marcadores na timeline e atalhos `[` / `]`; exibição de canais/codec (`5.1 · AC3`, `2.0 · AAC`) nas faixas de áudio; `Force Stereo (2.0)` e `Delay` (`-50 / 0 / +50ms`) via Web Audio (`DelayNode -> GainNode -> DynamicsCompressorNode`); filtro de idioma de legendas (`Todos | PT / EN`), `Negrito`, `Altura` (`Baixa/Média/Alta`) e tooltip com nome completo do release.
  - **Downloads Offline Pro & Selo "Novo Episódio" (`scripts/api-server.mjs`, `DownloadsPanel.tsx`, `MediaCard.tsx`, `App.tsx`):** `GET/HEAD /api/addons/downloads/:id/stream` com Range `206`, painel reconstruído com pôster `2:3`, tamanho formatado (`sc-tabular`) e botão **"Assistir offline"**; coluna `last_seen_episode_count` na `watchlist`, `POST /api/watchlist/seen-episodes` e selo `"Novo ep."` nos cards de séries acompanhadas.
  - **Addons Pro, EPG & Preferências (`streamLanguages.ts`, `epgHelper.ts`, `AddonDetailView.tsx`, `OnlineCatalogView.tsx`, `ProfileSettingsModal.tsx`):** ordenação de streams (`Recomendada`, `Mais seeds`, `Menor tamanho`, `Maior tamanho`), repasse de trackers ao `/api/addons/torrent-stream`, auto-play na melhor fonte por perfil, guia EPG *"No ar agora / A seguir"* em catálogos `tv` e preferências centralizadas (`Force Stereo Downmix`, `Auto-play na melhor fonte`, `Popup Próximo Episódio` `15s/30s/60s/90s`).
  - **Verificação:** `oxlint` (0 warnings/errors), `tsc -b && vite build`, `30/30` testes unitários (incluindo `tests/unit/player-epg-streams.test.mjs`), `22/22` E2E Playwright e inspeção visual em navegador real (`1440×900` e `375×812`).

- **Motor de Recomendação MMR, Home Unificada & Overhaul Arquitetural (`PR #27`)**:
  - **Otimização Torrent (`scripts/torrent-stream.mjs`, `stremio-addons.mjs`, `api-server.mjs`):** `maxConns` elevado para `150` (teto `300`), `dht/lsd/utp/natUpnp/natPmp` ativados, lista de trackers atualizada, repasse de trackers dinâmicos (`stream.sources` → `/torrent-prepare` e `/torrent-stream`) e re-announce aos 5s quando `< 6` peers.
  - **Motor de Recomendação Personalizada (`scripts/recommendations-engine.mjs`, `GET /api/recommendations`):** vetor de gosto multi-sinal (`ratings`, `watch_progress` com decaimento por recência, `watchlist` e indicações da Comunidade), prior bayesiano (`imdbRating`), re-ranking por diversidade **MMR (`λ = 0.62`)**, mix equilibrado Local + Online e selo `isLocalAvailable` (`HardDrive`).
  - **Home Unificada & Topbar Enxuta (`App.tsx`, `UnifiedCarouselRow.tsx`, `Sidebar.tsx`, `HeroCarousel.tsx`, `OnlineCatalogView.tsx`, `MediaCard.tsx`):** remoção de `Filmes`, `Séries` e `Calendário` da Topbar (movidos para sub-abas em `Acervo Local` e `Acervo Online`), navegação com sublinhado âmbar arquitetural (zero bolhas `rounded-full`), setas do `HeroCarousel` movidas para o canto inferior direito, sessão única `Continue assistindo` (Local + Online) e `Recomendados para você` fixo logo após `Em alta`.
  - **Descoberta & 1v1 (`discover-surprise.mjs`, `ArenaBracketStage.tsx`, `SurprisePickerView.tsx`):** cruzamento estrito `TOPIC_THEME_QUERIES` + filtro anti-família para `Terror & Suspense + Natal`, cards do 1v1 com pôster `2:3` inteiro sem cortes e chips retangulares arquiteturais.
  - **Verificação:** `oxlint` (0 warnings/errors), `tsc -b && vite build`, `27/27` testes unitários, `22/22` E2E Playwright e inspeção visual em navegador real (`1440×900`).

- **Polimento UX da Cabine & Busca Inteligente (`Me Surpreenda`)**:
  - **Topbar (`Sidebar.tsx`):** uso de rótulos concisos com `aria-label`/`title` completos na cápsula de navegação desktop para exibir todos os itens (incluindo `Addons` e `Admin`) sem cortes em `1440px+`.
  - **Player (`VideoPlayer.tsx`, `CinemaScrubber.tsx`, `CinemaDock.tsx`):** remoção de `overflow-hidden` na dock para exibir o preview da timeline acima da barra (com pílula fallback em streams online), slider de volume de dupla zona (`0–100%` branco + `100–300%` âmbar com marcador em `100%` e thumb sempre visível) e `Termina às HH:MM` acompanhando o scrub em tempo real.
  - **Cards & Roleta (`MediaCard.tsx`, `Reel3DStage.tsx`, `soundFx.ts`):** remoção do tilt 3D nos cards do catálogo e no card vencedor da Roleta; botão *Hold-to-Charge* (`1x` / `2x` / `TURBO 3x`) com preenchimento energético, tensão do tambor 3D, `playChargeTick` progressivo, pool de 76 slots e fallback tipográfico de capas quebradas.
  - **Mood Rail & Algoritmo de Descoberta (`SurprisePickerView.tsx`, `surpriseTypes.ts`, `discover-surprise.mjs`, `stremio-addons.mjs`):** substituição da caixa de formulário e `<select>` nativos por busca limpa + popover `Filtros` + trilha editorial de climas; matching por fronteira de palavra (`hasWordMatch`, eliminando falsos positivos como `Natal → Natalia`), expansão semântica de tópicos (`TOPIC_SYNONYMS`), catálogos por gênero do Cinemeta, nota IMDb e afinidade do perfil.
  - **Verificação:** `oxlint` (0 warnings/errors), `tsc -b && vite build`, `23/23` testes unitários, `22/22` E2E Playwright e inspeção visual em navegador real (`1440×900`).

- **Ciclo 4 — Identidade Cinematográfica "Cabine 35mm Savano" & Motion Craft**:
  - **Fundação Física, Ambilight & Áudio (`motionPresets.ts`, `ambientColor.ts`, `soundFx.ts`, `main.tsx`, `index.css`, `vite.config.ts`):** instalação de `motion`, `embla-carousel-react`, `@number-flow/react`, `cmdk` e `canvas-confetti` com chunks dedicados (`motion`, `carousel`), `<MotionConfig reducedMotion="user">`, extração de cor dominante via Canvas 16×16 para *Ambilight* seguro, sintetizador Web Audio API 0 KB (`playReelTick`, `playReelLock`, `playCardSwipe`, `playCardFlip`, `playArenaClash`, `playFanfare`) e granulação 35mm sutil (`.sc-film-grain`).
  - **"Me Surpreenda" Estúdio 3D (`SurprisePickerView.tsx`, `Reel3DStage.tsx`, `MagneticDeckStage.tsx`, `ArenaBracketStage.tsx`, `SecretEnvelopeStage.tsx`):** atmosfera reativa ao tema/cursor, toggle de som da cabine, Projetor 35mm cilíndrico com *Charge & Release* + *ticks* mecânicos + Bilhete Dourado 3D, Baralho Magnético 3D com flip 180° para sinopse e envio para Arena, Arena Eliminatória com bracket vivo e novo modo **Sessão Secreta** com lacre quebrável e revelação sob holofote.
  - **Player Assinatura "Cabine Savano" (`VideoPlayer.tsx`, `CinemaScrubber.tsx`, `CinemaDock.tsx`, `PauseIntermissionOverlay.tsx`):** timeline elástica (`3px → 10px`) com preview inclinado pela velocidade do cursor e `NumberFlow` no horário de término, dock flutuante com equalizador de volume 0–300%, tela de intervalo editorial ao pausar e miniplayer arrastável com snap magnético nos 4 cantos.
  - **Shell Imersivo, Hero Ambilight & Cards 3D (`Sidebar.tsx`, `CommandPalette.tsx`, `App.tsx`, `HeroCarousel.tsx`, `MediaCarousel.tsx`, `AddonCarouselRow.tsx`, `MediaCard.tsx`, `ProfileGate.tsx`, `ShowDetailView.tsx`, `tokens.css`):** substituição da sidebar fixa por Topbar Flutuante com indicador líquido (`layoutId`), Menu de Cabine, Paleta de Comando `Ctrl+K`, Hero *edge-to-edge* com Ken Burns + Ambilight, carrosséis Embla com spotlight na fileira, cards com tilt 3D especular, Portal de Perfis com halo ambiental reativo e Detalhes com parallax ao rolar.
  - **Verificação:** `oxlint` (0 warnings/errors), `tsc -b && vite build`, `20/20` testes unitários e `22/22` testes E2E Playwright (`tests/e2e/critical-flows.spec.ts` incluindo `Ctrl+K`, os 4 modos do Me Surpreenda, 3 temas e viewport `375x812`).

- **Ciclo 3 — Cache Multi-GB, Seek Instantâneo, Busca PT-BR & Curadoria de Addons**:
  - **Cache Multi-GB & Fast Seek (`scripts/torrent-stream.mjs`, `scripts/api-server.mjs`, `scripts/routes/admin-routes.mjs`):** cache persistente em `data/torrent-cache/` (padrão 15 GB com eviction LRU e `GET/DELETE /api/admin/torrent-cache`), priorização de `moov`/`Cues` nos últimos 2 MB, servidor loopback HTTP Range para fast input seeking (`-ss` antes de `-i`), correção de `numPeers` em `getTorrentStatus` e suporte a `?start=` com `-c:v copy` em `/api/addons/http-transcode`.
  - **Player (`VideoPlayer.tsx`):** commit-on-release na seek bar, barra visual de cache em disco + stats (`D`), remoção do `DELETE` destrutivo no unmount, correção de seek em teclado/controle remoto/stall recovery, buffer ampliado no `hls.js` e filtro de idioma no seletor **Trocar Fonte**.
  - **Busca & Títulos em PT-BR (`stremio-addons.mjs`, `discover-surprise.mjs`, `useOnlineCatalogDiscovery.ts`, `SurprisePickerView.tsx`):** busca via IMDb Autosuggest + tradução PT→EN, tabela `stremio_title_cache` no SQLite para localizar títulos de catálogos/descoberta em lote para PT-BR, e correção de `addon.catalogs` no Me Surpreenda.
  - **Auditoria, Curadoria & Segregação (`streamLanguages.ts`, `AddonDetailView.tsx`, `StremioAddonsPanel.tsx`, `ProfileSettingsModal.tsx`, [addons-auditoria.md](file:///C:/Users/savio/Desktop/Geral/Estudos%20S%C3%A1vio/Projetos%20de%20programa%C3%A7%C3%A3o/savano-cine/docs/addons-auditoria.md)):** remoção de 18 addons inefetivos/quebrados/spam mantendo os 8 addons elite verificados, envio de `User-Agent` (desbloqueando **FenixFlix**), filtro por `addon.types`, correção de `\bDUB\b` estrangeiro, segregação por idioma com contadores reais e gestão de cache no Admin.

- **Ondas 1–5 (Features Stremio Web `v5–v6.2.0` & UX)**:
  - **Player & Atalhos (`VideoPlayer.tsx`, `vttParser.ts`):** horário estimado de término (`Termina às HH:MM` ajustado por `playbackRate`), relógio discreto opcional, debounce de seek (`220ms`), `navigator.mediaSession`, segurar `Espaço` para `2x` temporário, `Shift+N`/`M`/`C`/`D`/`Z`/`?`/`Esc` + guia de atalhos, estatísticas do stream (`Hold D`), escala de vídeo (`contain`/`cover`/`fill`), pausar ao minimizar/trocar de aba, menu de contexto com copiar link, indicador de buffer na seek bar, volume via scroll, `document.title` dinâmico, drag & drop de `.srt`/`.vtt` e higienização de tags ASS (`{\an8}`, `{\pos}`) em `vttParser.ts` (+ teste unitário).
  - **Séries & Cards (`ShowDetailView.tsx`, `MediaCard.tsx`, `api-server.mjs`):** `POST /api/progress/season` + botão **Marcar/Desmarcar temporada**, scroll automático até o episódio em progresso, scroll-to-top ao trocar temporada e menu de contexto (clique direito) no `MediaCard`.
  - **Addons, Calendário, Preferências & PWA (`StremioAddonsPanel.tsx`, `CalendarView.tsx`, `ProfileSettingsModal.tsx`, `Sidebar.tsx`, `App.tsx`, `index.css`):** `POST /api/addons/:id/upgrade` + botão Atualizar manifesto, aba **Calendário de Séries** + `GET /api/calendar.ics`, modal dedicado **Preferências do perfil**, botão **Instalar App** (`beforeinstallprompt`) e `env(safe-area-inset-*)`.
  - **Verificação:** `oxlint` (0 warnings/erros), `tsc -b && vite build`, `17/17` testes unitários e `20/20` testes E2E Playwright (`critical-flows.spec.ts`).

- **Ciclo 2 — Evolução de Experiência (Descoberta, Comunidade, Remoto, Chunking & E2E Mobile)**:
  - **Me Surpreenda (`SurprisePickerView` + `discover-surprise.mjs`):** filtro por época/década (`recent`, `2000s`, `classic`), botão **Minha lista** no vencedor da Roleta e Batalha 1v1, e trilha de **Sorteados nesta sessão** (+ teste unitário `buildSurprisePool filters by era`).
  - **Comunidade (`SocialFeedView`):** botão **+ Lista** direto nas indicações recebidas, filtro por texto e abas (*Tudo*, *Minhas*, *Para mim*).
  - **Controle Remoto (`RemoteControlView` + `VideoPlayer`):** slider de timeline interativa com `seekTo` e `formatRemoteTime` (`sc-tabular`).
  - **Acabamento & Performance:** remoção das cores hardcoded do modal de senha de perfil em `App.tsx`, `manualChunks` (`hls`, `icons`) no `vite.config.ts` e novo teste E2E em viewport mobile `375x812` (`19/19` E2E + `17/17` unit + `oxlint` 0 warnings).

- **Remodelagem Frontend & Experiências (`Rule 8.0` / `savano-frontend-craft`)**:
  - **Fundação & Primitivos (`1.5–1.9`):** `Outfit` + `Instrument Sans` + `JetBrains Mono` (`tabular-nums`), `--sc-accent-ink` (contraste WCAG AA `9.7:1` no âmbar e `6.8:1` no claro), remoção de `animate-ping` no `SavanoLoader`, remoção de `eyebrow` obrigatório no `Modal`, `CatalogSkeleton` temático e `Button`/`Badge` corrigidos.
  - **Shell, Home & Cards (`2.3–2.6`):** `Sidebar`, `HeroCarousel`, `MediaCard`, `AddonCarouselRow` e cabeçalho/resultados do `App.tsx` sem `text-white` hardcoded, sem `animate-spin` no Atualizar e com `sc-tabular` + alvos ampliados.
  - **Descoberta Multi-Tema & Comunidade (`4.1–4.7`):** novo endpoint `GET /api/discover/surprise` (`scripts/discover-surprise.mjs` + 3 testes unitários) com suporte a múltiplos temas combináveis, filtro Kids/não-assistidos e busca em addons; `SurprisePickerView.tsx` refeito do zero (Roleta tátil com parada exata no centro, Swipe arrastável com `←`/`→` e Batalha 1v1, zero emojis e zero gradientes roxos); `SocialFeedView.tsx` e `SocialRecommendModal.tsx` remodelados sem grid 3x3 clichê.
  - **Detalhes, Perfis, Telemetria, Remoto & Android (`3.2`, `3.4`, `5.3–5.4`, `6.1–6.2`, `7.2–7.4`, `8.1`):** remoção do emoji `🇧🇷` em `AddonDetailView`, `OnlineCatalogView`, `DownloadsPanel`, `ProfileGate`, `PinGate`, `TelemetryDashboard` (temático nos 3 temas com `sc-tabular`/`sc-mono`), `PlayerTrackMenu`, `RemoteControlView` ergonômico (`>= 48px`) e layouts nativos Android (`activity_connect.xml` + `activity_main.xml`) alinhados ao Noir Âmbar.
  - **Suíte & Infraestrutura de Teste (`vite.config.ts`, `test-e2e-isolated.mjs`, `critical-flows.spec.ts`):** correção de proxy/porta isolada (`CINE_API_PORT` + `preview.proxy`) e atualização dos fluxos E2E com **18/18 testes Playwright passando** + **16/16 testes unitários** + `oxlint` e `vite build` zerados.

- **1.2–1.4 — DNA Visual, `docs/design-preview.html` & `docs/style-guide.md` (`Rule 3.12` + `Rule 8.1`)**: par tipográfico **Outfit + Instrument Sans** (+ **JetBrains Mono** para métricas tabulares), 3 paletas preservadas com contraste AA (`--sc-accent-ink`), geometria concêntrica e regras anti-AI-slop consolidadas.
- **1.1 — Sincronização `origin/main` (`69d6022`) & Mapeamento Frontend (`Rule 8.0`)**: branch atualizada com `frontend-design-and-polish.md` e `savano-frontend-craft`, e inventário completo das 8 frentes registrado.

- **Segurança, Banco Isolado E2E, WCAG 2.2, Unificação Online, ETag/HWAccel & Debrid (`security-url.mjs`, `test-e2e-isolated.mjs`, `Modal.tsx`, `AddonDetailView`, `VideoPlayer`, `api-server.mjs`)**: proteção redirect-SSRF + `net.BlockList`/DNS, CORS estrito + headers defensivos, `CINE_DB_PATH` + runner `test:e2e:isolated`, focus trap + `aria-labelledby` em modais, timeline `role="slider"`, remoção do legado `AddonStreamModal`, `DELETE /api/progress` no Continue assistindo local, setas no histórico de busca, `ETag/304` em `/api/library`, detecção de encoder GPU (`NVENC/QSV/AMF`), integração Debrid opcional e Auto-Skip/Abrir no VLC.
- **Otimização de Streaming Addons/Torrent & Isolamento de TV/Séries (`torrent-stream.mjs`, `stremio-addons.mjs`, `api-server.mjs`, `OnlineCatalogView`, `AddonDetailView`, `VideoPlayer`)**: isolamento estrito de peças + prioridade do `moov` atom, 18 trackers, `POST /api/addons/torrent-prepare`, FFmpeg low-latency, proxy HTTP/HLS (`http-proxy`) e transcode (`http-transcode`) com `proxyHeaders`/`notWebReady`, circuit breaker em legendas, isolamento de catálogos `tv` na aba **TV / Ao Vivo**, remoção de episódios soltos/sem capa nas séries, ordenação inteligente + botão **Assistir Melhor Fonte**, telemetria de loading + **Trocar fonte agora** e auto-fallback em cascata (8s 0-peer e erro HTTP/codec).
- **Avaliação/Indicação Direta nos Detalhes & Próximo Episódio Online (`SocialRecommendModal`, `AddonDetailView`)**: botão **Comentar / Indicar** dentro das páginas de detalhe local e online, selo **Preferido** por reputação de addon e avanço automático para o próximo episódio em séries dos addons.
- **Personalização de Legendas, Persistência de Conexões, UI WebTorrent & Importação CSV**: fundo customizável de legendas (`Limpo`/`Suave`/`Escuro`), tabela `client_connections` no SQLite, formulário visual de limites WebTorrent e importação/exportação CSV Letterboxd/Trakt + 18 testes E2E Playwright.
- **Watch Party ("Assistir Junto") (`realtime-routes.mjs` + `VideoPlayer`)**: criação e entrada em salas com código de 6 dígitos, sincronização de play/pause/timestamp via SSE e chat rápido dentro do player.
- **Controle Remoto pelo Celular via QR Code (`RemoteControlView` + `/api/remote/*`)**: QR Code no player que abre interface mobile (`/?remote=CODE`) para comandar Play/Pause, ±10s, Volume, Mudo e Próximo Episódio em tempo real.
- **Miniplayer Persistente & Pré-carregamento do Próximo Episódio (`VideoPlayer`)**: botão de minimizar para janela flutuante no canto inferior direito enquanto navega pelo catálogo, e pré-carregamento automático do próximo episódio aos 85%.
- **Modo Smart TV (10-foot UI) (`Sidebar` + `tokens.css`)**: alternador **Modo Smart TV** na barra lateral com escala tipográfica ampliada e anel de foco dourado de alto contraste para navegação por controle/D-Pad.
- **Deduplicação de Versões, Sagas Automáticas, Re-sync de Capas & Exportação Trakt/Letterboxd**: normalização de versões (720p/1080p/4K), estantes automáticas de sagas (*Nárnia*, *Homem-Aranha*, *Maze Runner*, *Guardiões da Galáxia*), botão **Re-sincronizar Capas** (`POST /api/admin/artwork/sync-ptbr`), registro de reputação de fontes por addon, exportação CSV para Letterboxd/Trakt e limites de banda/peers no WebTorrent.

- **Espaço Social & Avaliações (`SocialFeedView` + `/api/social/*`)**: aba **Comunidade** com feed compartilhado de notas (1–5★) e comentários de todos os perfis, seção **Indicados para você**, formulário de indicação entre perfis e resumo estatístico do perfil.
- **Player Avançado**: botão **Modo Noite** (compressor dinâmico para equilibrar falas e explosões), botão **Pular abertura (+85s)** em séries/episódios, probe de faixas de áudio (`GET /api/addons/torrent-info`) e seek real com `-ss` + troca de áudio em streams torrent.
- **Saúde & Circuit Breaker para Addons**: monitoramento de latência/falhas por addon em `stremio-addons.mjs` com cooldown de 60s para addons instáveis, timeout rápido de 4.5s e badge de saúde (`Saudável`, `Lento`, `Instável`) no painel de Addons.
- **Perfil Kids & Backup do Banco**: filtragem automática de conteúdo adulto/terror em perfis infantis e endpoint `POST /api/admin/backup` com rotação dos últimos 5 snapshots de `catalog.db`.
- **Tour Guiado Interativo Step-by-Step (`OnboardingTour`)**: tutorial com spotlight dourado circulando busca, navegação, Acervo Online, Me Surpreenda e perfis/temas, disparado automaticamente no primeiro acesso de cada perfil e reabrível pelo botão **Tutorial** na barra lateral.
- **Agrupamento de Fontes & Troca de Fonte dentro do Player**: fontes agrupadas por idioma (`Dublado / Português`, `Original / Inglês`, `Outras`) ou por addon com filtros rápidos (`Todas`, `🇧🇷 PT / Dublado`, `4K / 1080p`), além de seletor **Fontes (N)** dentro do `VideoPlayer` para trocar de stream mantendo o tempo atual.
- **Identidade Visual Noir Âmbar & PWA**: remoção global de tons vermelhos (inclusive no Tema Claro e cursores SVG), geração de `favicon.ico`, `apple-touch-icon.png` e ícones `192x192`/`512x512`, `SavanoLoader` cobra-para-play ao carregar títulos e iniciar reprodução.
- **Navegação, Busca & Home Unificados**: barra lateral retrátil com hover-to-open sem sobrepor a busca, carrosséis de addons com setas de navegação (`AddonCarouselRow`), abas **Filmes** e **Séries** com gêneros locais + addons, **Continue assistindo** local + online na Home e busca unificada por Filmes/Séries.
- **Player Addons, Idiomas & Metadados PT-BR**: preservação de `duration` em streams torrent, seleção preferencial de faixa de áudio em português (`ffprobe` + `ffmpeg`), layout 50/50 estilo Stremio com modal de legendas, bandeiras SVG de países e tradução em cache de sinopses/episódios para PT-BR.
- **PIN Global `4321`, Tema `Momolada` exclusivo do perfil Convidado/Família, `Me Surpreenda` com busca online, correção de `Capitão América: Guerra Civil` / `COMANDO.TO` / capas duplicadas e melhorias no Servidor & Conexões** (botões copiar, QR Code clicável, telemetria de IP/dispositivo/perfil e badge "Já instalado" nos presets de addons).

- Motor de streaming Torrent sob demanda (`scripts/torrent-stream.mjs` com `webtorrent`, suporte HTTP Range, transcode FFmpeg para `.mkv`/`.avi` e limpeza automática de cache temporário) + suporte HLS (`.m3u8`) via `hls.js` no `VideoPlayer` e busca unificada (acervo local + addons Stremio) na Home.
- Conector de Addons compatível com protocolo Stremio (`manifest.json` via HTTP/HTTPS): tabela `stremio_addons`, endpoints `/api/addons*` (`scripts/stremio-addons.mjs`), aba **Addons (Stremio)** com atalho na Sidebar, explorador de catálogos/episódios, busca de streams e legendas e reprodução direta no `VideoPlayer`.
- Sinopses em PT-BR (TMDB `pt-BR` + fallback Wikipedia PT para séries) e banners widescreen (`background` do TVMaze + `w1280` TMDB) em `scripts/fetch-artwork.mjs`.
- Exclusão de perfil (`DELETE /api/profiles/:id`) e tela *"Quem está assistindo?"* (`ProfileGate`) com cookie `sc_profile_session` (TTL 24h), além de organização dos 32 avatares em subpastas por coleção (`public/avatars/<colecao>/`).
- Estrutura React/TypeScript/Vite com SQLite local.
- Importação idempotente de `D:\Filmes` e `E:\Filmes`.
- Fontes removíveis identificadas na interface.
- Classificação de filmes, séries, temporadas, episódios, cursos e promocionais.
- Correções para South Park, Ben 10 e Gravity Falls.
- Perfis com criação, edição, avatar e persistência.
- Player local com streaming HTTP e suporte a Range.
- URLs próprias para páginas de séries e título da aba contextual.
- Títulos exibidos normalizados sem codecs, release tags e distribuidores.
- Tags iniciais, histórico de títulos e soft delete no banco.
- Download local de capas de filmes e séries (IMDb/Wikipedia/TVMaze) sem duplicação por episódio e filtro contra imagens placeholder.
- Troca de faixas de áudio durante transcoding mantendo posição real na timeline (`start=` + duração total via FFprobe) e busca funcional na barra.
- Reconciliação de episódios de South Park classificados como filme, limpeza de títulos e remoção lógica de clipes promocionais de release.
- Retomada automática de séries/filmes no último ponto assistido (e avanço ao próximo episódio após conclusão) + altura uniforme nos `MediaCard`.
- Boost de volume até 300% via Web Audio API (`GainNode` + `DynamicsCompressorNode`), velocidade de reprodução (`0.75x`–`2x`), PiP e preferências persistidas por perfil.
- Miniaturas de preview na timeline do player (`/api/media/:id/thumbnail` com cache em memória).
- Agrupamento de filmes duplicados com seletor de versões disponíveis, ordenação (`A–Z`, `Mais recentes`) e filtro `Não assistidos`.
- Diagnóstico automático de lacunas (`/api/catalog/gaps`) na aba **Arte & Metadados** do Admin com contadores em tempo real e botão **Copiar prompt de correção** para novas sessões.
- Progresso de reprodução persistido por perfil, com retomada e marcação de assistido.
- Scanner local de legendas SRT/VTT próximas, com idioma inferido pelo nome e validação de caminho no streaming.
- Endpoint seguro de análise de faixas com FFprobe, sem shell injection ou exposição de caminhos absolutos; fallback explícito quando o runtime está ausente.
- Endpoint de transcoding MP4 sob demanda com `spawn` sem shell, stream por `stdout`, validação de mídia/confinamento e fallback explícito sem FFmpeg.
- Navegação por controle com eixos horizontal/vertical, foco inicial previsível, seleção, voltar/fechar e exclusão de elementos invisíveis, preservando teclado.
- Fontes removíveis com volume/ID persistido e atualização online/offline independente da letra da unidade,
  usando consulta nativa segura do Windows quando disponível e fallback para o caminho conhecido.
- Status das fontes atualizado automaticamente ao iniciar a API e ao consultar `/api/sources`, sem
  remover registros offline ou alterar arquivos físicos.
- Interface atualiza `/api/sources` a cada 30 segundos, sem recarregar a página ou duplicar timers,
  preservando o fallback e limpando a consulta ao desmontar; avisos e contagens refletem o estado atual.
- Especiais em pastas `Curtas` agrupados dentro da série, sem cards independentes na biblioteca.
- Lint e build executados após as últimas alterações.
- Diagnóstico operacional em português com códigos de saída `0` (OK), `1` (avisos) e `2` (falha bloqueante),
  sem exposição de segredos e sem escrita no catálogo ou no acervo.
- Atualização controlada do catálogo pela sidebar, reutilizando o importador somente leitura,
  com status via API e bloqueio de execuções concorrentes.
- Smoke test somente de leitura para health, capabilities, fontes, biblioteca, revisão/histórico,
  progresso/rating e segurança básica de mídia/legenda; API indisponível gera falha explícita.
- Tela de revisão validada com 66 itens reais: ação de filme, especial/outro e ignorar têm destinos
  distintos, erro `404` é retornado e exibido, e o caminho físico permanece inalterado.
- Persistência isolada de `ratings` validada entre dois perfis distintos e presença de gêneros/tags verificada no catálogo (`scripts/verify-features.mjs`).
- Revisão de correspondências de arte implementada: tabela `artwork_candidates`, coleta de candidatos ambíguos em `scripts/fetch-artwork.mjs` (mantendo TMDB automático apenas para candidato único exato), endpoints `/api/artwork/candidates*` em `scripts/api-server.mjs` e painel `ArtworkReviewPanel` na interface.
- Guia operacional criado em `docs/operacao.md` documentando comandos, variáveis de ambiente e fluxos de revisão.
- Integração de legendas embutidas e provedores: endpoint `/api/media/:id/subtitles/embedded/:streamIndex` (extração WebVTT via FFmpeg quando disponível), busca/download com confirmação para OpenSubtitles (`/api/media/:id/subtitles/search` e `/download`) e botão **Buscar arte/metadados** na página de detalhe.
- Protocolo extensível de adapters de fontes autorizadas definido em `src/domain/sourceAdapter.ts`.
- Adapters concretos (`LocalSourceAdapter` e `SelfHostedSourceAdapter`) em `scripts/source-adapters.mjs`, cadastro de fontes via `POST /api/sources` na sidebar e edição reversível de metadados (`PATCH /api/catalog/:id`) + arquivamento na página de detalhe.
- Correção de acentuação em legendas `.srt`/`.vtt` com decodificação UTF-8 e fallback automático para Windows-1252/Latin-1, além de exibição permanente dos seletores de legenda e faixa de áudio no player.
- Primeira etapa de polimento visual do frontend: pôsteres tipográficos com título/ano para itens sem capa, badge `CC` para legendas disponíveis, fallback de poster no hero e bordas/sombras cinematográficas nos cards e hero.
- Cabeçalho panorâmico com backdrop na página de detalhe, barra de controles do player com acabamento translúcido e estados vazios estilizados.
- `SelfHostedSourceAdapter` integrado ao refresh do catálogo e ao streaming remoto (`302 Location`), validado em `scripts/verify-features.mjs`.
- `FFmpeg` e `FFprobe` (`Gyan.FFmpeg 9.0.2`) instalados e disponíveis no `PATH`, validados via `npm run doctor` e `/api/player/capabilities`.
- Handler centralizado de erros na API (`scripts/api-server.mjs`) com log estruturado em JSONL (`data/logs/api-errors.log`) e endpoint `GET /api/logs/errors` para monitoria.
- Filtro automático de vídeos promocionais/anúncios (`1XBET`, `dinheiro_livre`, `promo`, etc.) no scanner (`scripts/scan-media.mjs`) e saneamento automático na inicialização da API (`ignorePromotionalAds`), mantendo o catálogo livre de anúncios sem alterar arquivos físicos.
- Correção do transcode ao trocar faixa de áudio (`transcodeMedia` em `scripts/api-server.mjs`): remoção do bloqueio `416` para requisições com header `Range: bytes=0-` do `<video>` e suporte a seek via `?start=<segundos>`.
- Redesign do player estilo Netflix (`VideoPlayer` em `src/App.tsx` e `src/App.css`): controles embutidos com auto-hide por inatividade do mouse, overlay de pausa após 2,2s ("Você está assistindo a..." / "Pausado") e popover flutuante em duas colunas **Idioma | Legendas**.
- Redesign da página de detalhes estilo Netflix (`ShowHeader`): hero com backdrop, título em destaque e botão **▶ Assistir** proeminente, com detalhes técnicos, legendas locais e avaliação em bloco lateral secundário.
- Avaliação por 5 estrelas (`RatingControl`, mapeando `1..5` estrelas para `2..10` no SQLite) e ajuste de overflow em `.card-detail` para evitar texto vazando dos cards.
- Editor de perfil estilo Netflix com grupos de avatares temáticos por série (`Os Clássicos`, `South Park`, `Ben 10`, `Gravity Falls` em `src/domain/uiHelpers.ts`), transição com fade ao trocar de perfil, cursor temático nos cards clicáveis, filtros compactos com dropdown e gêneros traduzidos para PT-BR, correção do botão fechar `×` do modal de revisão de arte e marca **Savano Cine** clicável na sidebar (recolhendo para apenas o ícone `S` em telas menores).
- Adoção de Tailwind CSS v4 (`@tailwindcss/vite`), `lucide-react` e Design System padronizado (`src/styles/tokens.css`, `src/index.css` e primitivos em `src/components/ui/`: `Button`, `Badge`, `Modal`, `StarRating`), além da modularização completa do frontend em `src/components/`.
- Experiência de Home e navegação estilo Netflix / HBO Max / Prime Video: `HeroCarousel` rotativo com **▶ Assistir / Retome** + **ⓘ Mais informações**, carrosséis horizontais (`Continue assistindo` em 16:9 com barra de progresso, `Recomendados`, `Filmes`, `Séries` e gêneros), cards com clique na capa para reprodução direta e clique em `ⓘ` para detalhes, e `ShowDetailView` com abas **Você também pode gostar** e **Detalhes / Episódios** + botão **Reiniciar**.
- Suíte de testes automatizados: testes unitários em `node --test` (`tests/unit/clean-title.test.mjs`) e testes E2E com Playwright (`tests/e2e/critical-flows.spec.ts`) cobrindo Home, clique duplo nos cards (play vs detalhes), Painel Admin, Editor de Perfil e deep-link `/series/show-south-park`.
- Limpeza automática de títulos (`cleanTitle` + `sanitizeExistingTitles`) removendo tags de release (`AndreTPF`, `WOLVERDONFILMES`, `TDF`, `thepiratefilmes`, `BLUDV`) e anos no final do título, Painel Admin dedicado (`AdminView`) com botão `Buscar capas faltantes` (`POST /api/artwork/fetch`), cursor temático global, cache `sessionStorage` na Home, marcador de episódio ativo (`Assistindo agora`) e suporte a deep-links `/series/:id`.
- Atalhos de teclado no player (`Espaço`/`K` para play/pause, `Setas` para ±10s, `F` para tela cheia), cache de 60s em `refreshSourceStatuses` no `GET /api/sources` e limpeza de warnings do `oxlint`.
- Coleta de capas locais via `npm run artwork` (`data/artwork`), **Minha lista** por perfil (`POST /api/watchlist/toggle` + tabela `watchlist` + carrossel na Home + botão no Hero, Cards e Detalhes), avanço automático para o **Próximo episódio em 5s** no `VideoPlayer` e testes unitários de `uiHelpers.ts`.
- Barra de controles 100% customizada no `VideoPlayer` (timeline scrubber, volume/mute, `-10s/+10s`, `Idioma e legendas`, tela cheia) e painel de busca/download de legendas OpenSubtitles integrado no `ShowDetailView`.

## Regras do quadro

1. Não mover, renomear ou apagar arquivos físicos automaticamente.
2. Toda alteração de catálogo deve preservar o caminho original e permitir reversão.
3. Episódios só aparecem dentro de séries; a biblioteca principal mostra filmes e séries.
4. Cada cartão deve ter um resultado observável e um teste ou verificação correspondente.
5. Ao terminar um cartão, registrar o commit e atualizar este arquivo.
