# Kanban do Savano Cine

Este arquivo é o roteiro operacional do projeto. Cada mudança relevante deve mover um cartão
de coluna e terminar com um commit pequeno e verificável.

A auto-revisão do quadro acontece a cada 2 minutos e 30 segundos de trabalho contínuo,
com atualização do insight atual, riscos encontrados e próximo plano.

## Em andamento

| Prioridade | Cartão | Próxima verificação |
| --- | --- | --- |
| — | Nenhum cartão em andamento | Ciclo 4.5 concluído e validado (`oxlint` 0 warnings/errors, `vite build`, `30/30` unit, `22/22` E2E, inspeção visual desktop + mobile 375px) |

## Próximo ciclo

| Prioridade | Cartão | Resultado esperado |
| --- | --- | --- |
| P1 | **Ciclo 5 (Degrau 1) — App Android Autônomo: Frontend embutido + `SavanoCoreService` + SQLite on-device** | APK abre sem PC ligado e persiste perfis, addons e progresso localmente |
| P1 | **Ciclo 5 (Degrau 1) — Fonte Local do Celular via Android SAF (`ACTION_OPEN_DOCUMENT_TREE`)** | Selecionar pasta do aparelho/cartão SD, escanear vídeos/legendas e buscar capas em PT-BR |
| P1 | **Ciclo 5 (Degrau 1) — Player Nativo `Media3/ExoPlayer` sem transcode** | Reprodução nativa em hardware de `MKV`, `H.265/HEVC`, `AC3/EAC3` e legendas |
| P1 | **Ciclo 5 (Degrau 2) — Motor Torrent P2P em Go (`arm64`) embarcado no Android** | Streaming P2P direto no celular com cache circular `2–4 GB` e modo híbrido opcional com PC |

| Prioridade | Cartão | Resultado esperado |
| --- | --- | --- |
| P0 | **Player — Horário estimado de término, tempo ajustado à velocidade e relógio opcional (`stremio-web v6.2.0`)** | Seek bar exibe *"Termina às HH:MM"* considerando velocidade (`0.75x–2x`), `tabular-nums` e relógio discreto opcional em fullscreen |
| P0 | **Player — Debounce progressivo de seek no teclado (`v5.0.0-beta.39`)** | Segurar `←`/`→` acumula o salto antes de disparar seek no transcode/torrent, evitando múltiplos restarts |
| P0 | **Player — Persistência de áudio, legenda e delay entre episódios (`v5.0.0-beta.40`)** | Ao avançar episódio (binge-watching), manter idioma de áudio, idioma de legenda e offset de sincronização |
| P0 | **Player — Integração `navigator.mediaSession` nativa (`v5.0.0-beta.38`)** | Suporte a teclas multimídia do teclado e pausa automática/controle via fones Bluetooth |
| P0 | **Legendas — Filtro de idiomas, posição vertical, negrito e menu mobile (`v6.2.0` / `v5.2.0`)** | Ocultar idiomas secundários no seletor, configurar altura vertical/negrito e manter legenda acima dos controles |
| P1 | **Player — Painel de Estatísticas do Stream (`Hold D` / botão Qualidade) (`v6.2.0`)** | Exibir peers torrent, velocidade de download, buffer, codec e resolução em tempo real |
| P1 | **Player — Escala/Zoom de vídeo (`Contain`/`Cover`/`Fill`) + atalho (`v5.0.0-beta.40`)** | Alternar proporção na tela com persistência por perfil |
| P1 | **Player — Drag & Drop de legenda local (`.srt`/`.vtt`) + Blur anti-spoiler no Próximo Episódio (`v6.1.3`)** | Arrastar arquivo de legenda sobre o player aplica na hora; miniatura do próximo episódio fica borrada se não assistido |
| P1 | **Detalhes — Scroll automático para episódio em progresso & memória por temporada (`v6.1.3`)** | Abrir série rola até o episódio atual; trocar temporada volta ao topo |
| P1 | **Cards — Menu de contexto (clique direito / toque longo) no `MediaCard` (`v6.1.3`)** | Clique direito abre menu rápido (*Assistir*, *Detalhes*, *Minha lista*, *Remover de Continue*, *Indicar*) |
| P1 | **Addons — Botão Atualizar Manifesto (`Upgrade`) & avisos de fonte/addon offline (`v6.1.3`)** | Atualizar manifestos Stremio instalados com 1 clique e feedback claro de offline |
| P1 | **App & PWA — Botão "Instalar App" (`beforeinstallprompt`) + `env(safe-area-inset-*)` (`v5.1.0`)** | Instalação PWA guiada na Sidebar e respeito a notch/barras do sistema no mobile |
| P1 | **Calendário — Aba de Lançamentos & Próximos Episódios (`v5.0.0-beta.42`)** | Calendário visual com próximos episódios das séries acompanhadas pelo perfil |
| P0 | **Player — Segurar `Espaço` / toque longo para acelerar `2x` temporariamente (`v5.0.0-beta.32`)** | Segurar Espaço ou toque longo acelera para `2x` e restaura a velocidade anterior ao soltar |
| P0 | **Player — Atalhos `Shift+N` (próximo ep.), `M` (mudo), `C` (legenda) e guia de atalhos (`v5.0.0-beta.32`)** | Novos atalhos de teclado + popover/modal listando todos os atalhos disponíveis |
| P1 | **Séries — Marcar temporada inteira como assistida (`v5.0.0-beta.19`)** | Botão por temporada em `ShowDetailView` e `AddonDetailView` para marcar/desmarcar todos os episódios de uma vez |
| P1 | **Player — Pausar ao minimizar/trocar de aba + menu de contexto com "Copiar link do stream" (`v5.0.0-beta.21`/`30`)** | Opção por perfil para pausar ao ocultar janela + clique direito no player com copiar URL |
| P1 | **Perfil — Tela/Modal dedicado de Preferências (`Settings`) (`v5.1.0`)** | Centralizar preferências do perfil (áudio/legenda padrão, auto-skip, pausar ao minimizar, escala de vídeo, tema e Smart TV) |
| P1 | **Navegação — Busca por teclado em dropdowns & página `404 NotFound` amigável (`v6.1.3`)** | Digitar para filtrar menus longos (gêneros/idiomas/addons) e rota fallback limpa com retorno para a Home |
| P1 | **Player — Indicador de buffer na seek bar & volume pela roda do mouse (`v5.0.0-alpha25`)** | Barra de progresso mostra camada de buffer pré-carregado + scroll do mouse sobre o vídeo ajusta volume com toast |
| P1 | **Player — Tempo configurável do popup Próximo Episódio (`v5.0.0-beta.3`)** | Preferência do perfil para exibir o card de próximo episódio nos últimos `15s`, `30s`, `60s` ou `90s` |
| P1 | **Legendas — Parâmetros `videoHash`/`videoSize` na busca OpenSubtitles (`v5.0.0-alpha23`)** | Enviar tamanho/hash do arquivo local na consulta para casar legendas exatamente sincronizadas com o release |
| P1 | **Biblioteca — Notificações e selo de "Novo episódio" em séries acompanhadas (`v5.0.0-alpha25`)** | Toggle por série na Minha Lista para avisar quando houver episódio novo no catálogo/addons |
| P2 | **Calendário — Exportação / assinatura `.ics` de lançamentos (`v5.0.0-alpha23`)** | Endpoint `/api/calendar.ics` para assinar estreias de episódios no Google/Apple Calendar |
| P0 | **Legendas — Higienizar tags ASS/SSA (`{\an8}`, `{\pos}`) & nome completo do arquivo (`Issue #1554` / `#2011`)** | Remover/interpretar tags `{...}` em legendas para não vazar texto cru e exibir nome completo do release da legenda |
| P1 | **Player — Navegação por capítulos embutidos na timeline (`PR #1640`)** | Extrair capítulos via `ffprobe -show_chapters`, marcar divisões na seek bar e permitir pular entre capítulos |
| P1 | **Player — Formato/canais no menu de áudio, delay por dispositivo & Force Stereo Downmix (`PR #1590`, `#1603`, `Issue #1299`)** | Exibir `5.1`/`2.0`/codec nas faixas, ajustar delay de áudio (`ms`) e downmix Stereo para falas baixas em 5.1 |
| P1 | **Addons — Ordenação por tamanho/seeds, Auto-Play na melhor fonte & season-pack torrent (`#2029`, `#2025`, `#2007`)** | Ordenar streams por tamanho (`GB`)/seeds/idioma, auto-seleção configurável e listar episódios de torrents pack |
| P1 | **Séries — Nota por episódio na lista de temporadas & opção de ocultar notas (`Issue #1624`, `#2002`)** | Exibir nota individual por episódio nos detalhes e toggle nas Preferências para ocultar notas/spoilers |
| P1 | **Downloads — Reconstruir painel com pôster, título e botão "Assistir offline" (`PR #1642`)** | Exibir capa, título, tamanho em disco e play direto dos downloads concluídos em `DownloadsPanel` |
| P1 | **Legendas — Preferência entre legendas de addons vs. embutidas (`Issue #1509`)** | Toggle nas Preferências do Perfil para priorizar legendas externas (PT-BR) ou faixas embutidas |
| P2 | **Home & UX — Densidade de cards configurável, título de aba dinâmico & perfil padrão na TV (`Issue #1394`, `#2027`, `#2028`)** | Escolher densidade (*Compacto*/*Padrão*/*Conforto*), atualizar `document.title` com o vídeo atual e auto-entrar no perfil na Smart TV |
| P2 | **Player — Remapeamento de atalhos de teclado nas Preferências (`Issue #1332`)** | Permitir personalizar teclas de play/pause, seek, legenda e tela cheia por perfil |
| P2 | **TV ao Vivo — Suporte a Guia de Programação (EPG) em catálogos `tv` (`v5.0.0-beta.40`)** | Exibir programa atual/próximo quando o addon Stremio fornecer metadados EPG |
| P2 | **Modularização estrutural adicional (`App.tsx`, `VideoPlayer.tsx`, `AdminView.tsx`, `AddonDetailView.tsx`)** | Extração em subarquivos menores sem alteração de comportamento |
| P2 | **Ciclo 2 Backlog — Seek no Remote, Sessão em Grupo (`Me Surpreenda`), Sagas e `@axe-core/playwright`** | Itens complementares de [backlog-exploratorio.md](file:///C:/Users/savio/Desktop/Geral/Estudos%20Sávio/Projetos%20de%20programação/savano-cine/docs/backlog-exploratorio.md) |

---

## Frente Frontend Craft — Adaptação com Referências Externas (`Rule 8.5` / `Rule 3.12`)

> Origem: estudo em `docs/backlog-exploratorio.md` §8. **Nenhum arquivo de UI é alterado antes da aprovação explícita do `docs/design-preview.html` atualizado (`Rule 3.12`).**

| Prioridade | Cartão | Resultado esperado |
| --- | --- | --- |
| P0 | **FC-1 — Preview de aprovação:** atualizar `docs/design-preview.html` com variantes de fonte (`fontshare.com`), CTAs (`cta.gallery`), rodapé (`footer.design`), microinterações (`60fps.design`) e hero/splash (`motionsites.ai`) | **Concluído:** aprovado pelo usuário (`Space Grotesk + Plus Jakarta Sans` + CTA/rodapé/microinterações/hero CSS) e consolidado em `docs/style-guide.md` |
| P0 | **FC-2 — Tipografia auto-hospedada:** avaliar par Fontshare para display/UI e remover `fonts.googleapis.com` do `index.html`, empacotando `woff2` em `public/fonts/` | **Concluído:** `Space Grotesk`, `Plus Jakarta Sans` e `JetBrains Mono` em `public/fonts/*.woff2`, `src/styles/fonts.css`, `preload` no `index.html`, licença SIL OFL 1.1 em `docs/style-guide.md` |
| P1 | **FC-3 — Auditoria de microinterações:** catalogar hover/press/foco de `Cards`, `HeroCarousel`, `CinemaDock`, `PlayerTrackMenu` e `Sidebar` contra `60fps.design` | **Concluído:** tabela de auditoria registrada em `docs/backlog-exploratorio.md` §8 e `Button.tsx` ajustado para `150ms` GPU-composited + `motion-reduce` |
| P1 | **FC-4 — Sistema de CTA:** hierarquia primário/secundário/fantasma para `Assistir`, `Minha lista`, `Instalar addon` e `Entrar` (`ProfileGate`/`PinGate`) | **Concluído:** `Button.tsx` com easing `cubic-bezier(.2,.8,.2,1)` e alvos `>= 44px`, `PinGate.tsx` usando `variant="primary"` + `aria-busy`, `HeroCarousel.tsx` com `aria-pressed` |
| P1 | **FC-5 — Rodapé funcional:** hoje não existe `<footer>`; projetar área de rodapé (versão, estado do servidor/addons, atalhos de teclado, link de ajuda) em Configurações/Home | **Concluído:** `AppFooter.tsx` integrado no `App.tsx` com `__APP_VERSION__`, contagem real de fontes online e atalhos (`/`, `Ctrl K`, `F`) |
| P2 | **FC-6 — Splash/hero cinematográfico:** protótipo de abertura (seleção de perfil e hero) inspirado em `motionsites.ai`, sem WebGL pesado | **Concluído:** `.sc-cinema-beam` CSS puro em `ProfileGate.tsx` + `src/index.css` com `prefers-reduced-motion: reduce` |
| P2 | **FC-7 — Fase 4 e fechamento:** ciclo de pressão em navegador real (títulos longos, vazio, 100+ itens, 375px, TV 1080p) com screenshots por estado | **Concluído:** `oxlint` 0 warnings/0 errors, `tsc -b && vite build`, `30/30` unit, `22/22` E2E e inspeção visual desktop (1366×860) + mobile (375×812) |

**Dependências:** FC-1 → (FC-2, FC-4, FC-5, FC-6) → FC-3 em paralelo → FC-7. Prompts e templates de terceiros (`MotionSites`) são entrada não confiável (`Rule 8.6`); não enviar capas, perfis ou dados do acervo ao `MotionSites Studio`.

## Plano Técnico de Implementação (36 Cartões do Próximo Ciclo)

### Onda 1 — Player, Áudio & Atalhos (P0 + P1 de Reprodução)
1. **Horário estimado de término, tempo ajustado à velocidade e relógio opcional (`VideoPlayer.tsx`):**
   - Calcular `remainingSec = Math.max(0, (duration - currentTime) / playbackRate)` e `finishAt = new Date(Date.now() + remainingSec * 1000)` formatado com `sc-tabular`.
   - Adicionar toggle *"Relógio em tela cheia"* nas opções do player exibindo `HH:MM` discreto no topo direito quando `isFullscreen === true`.
   - *Verificação:* E2E no player alterando velocidade para `2x` e checando atualização do tempo restante.
2. **Debounce progressivo de seek no teclado (`VideoPlayer.tsx`):**
   - Manter `pendingSeekDeltaRef` + timer de `280ms` ao segurar `ArrowLeft`/`ArrowRight`, exibindo toast acumulado (`+30s »`) e chamando `seekTo` apenas no flush/keyup para evitar restarts sucessivos em transcode/torrent.
3. **Persistência de áudio, legenda e delay entre episódios (`VideoPlayer.tsx`, `localStorage` / perfil):**
   - Salvar `{ preferredAudioLang, preferredSubLang, subOffsetSec }` por `(profileId, showId)` e globalmente por perfil; ao disparar `onPlayNext`, aplicar automaticamente a faixa correspondente no próximo episódio.
4. **`navigator.mediaSession` nativa (`VideoPlayer.tsx`):**
   - Registrar `navigator.mediaSession.metadata` (`title`, `artist: showTitle`, `artwork`) e action handlers (`play`, `pause`, `seekbackward`, `seekforward`, `nexttrack`) com cleanup ao desmontar.
5. **Segurar `Espaço` / toque longo para `2x` temporário (`VideoPlayer.tsx`):**
   - Em `keydown` (`Space` com `e.repeat`) ou `pointerdown` prolongado (`> 350ms`) sobre o vídeo, guardar `prevRateRef`, aplicar `2.0x` com badge discreto `2x` e restaurar `prevRateRef` em `keyup`/`pointerup`.
6. **Atalhos `Shift+N`, `M`, `C` e guia de atalhos (`VideoPlayer.tsx`):**
   - Mapear `Shift+N` (`onPlayNext`), `M` (`toggleMute`), `C` (alternar última legenda ativa) e botão **"Atalhos (?)"** abrindo `<Modal>` limpo listando todas as teclas.
7. **Painel de Estatísticas do Stream (`Hold D` / botão Qualidade) (`VideoPlayer.tsx`, `/api/addons/torrent-status`):**
   - Ler `video.getVideoPlaybackQuality()`, dimensões `videoWidth x videoHeight`, buffer (`video.buffered`) e polling leve de `/api/addons/torrent-status` (peers, velocidade KB/s) exibidos com `sc-mono`.
8. **Escala/Zoom de vídeo (`Contain` / `Cover` / `Fill`) (`VideoPlayer.tsx`):**
   - Alternar classe `object-contain` / `object-cover` / `object-fill` no `<video>` com atalho `Z` e persistência por perfil.
9. **Pausar ao minimizar + menu de contexto (`VideoPlayer.tsx`):**
   - Listener `visibilitychange` (pausar quando `document.hidden && pauseOnBlur`) e `onContextMenu` customizado no container do vídeo com *"Copiar link do stream"*, *"Alternar escala"* e *"Estatísticas"*.
10. **Indicador de buffer na seek bar & volume no scroll (`VideoPlayer.tsx`):**
    - Renderizar barra secundária `bufferedPct` (`bg-white/30`) atrás do progresso âmbar e handler `onWheel` ajustando volume (`±5%`) com toast.
11. **Tempo configurável do popup Próximo Episódio (`VideoPlayer.tsx`, Preferências):**
    - Ler `nextEpisodeTriggerSec` (`15 | 30 | 60 | 90`, padrão `30s`) antes do fim para exibir o card de próximo episódio.
12. **Capítulos embutidos na timeline (`scripts/api-server.mjs`, `VideoPlayer.tsx`):**
    - Em `/api/media/:id/tracks`, executar `ffprobe -show_chapters -print_format json` e retornar `chapters: [{ title, startSec, endSec }]`; renderizar marcadores na seek bar e botões *"Capítulo anterior/próximo"*.
13. **Formato/canais no menu de áudio, delay por dispositivo & Force Stereo Downmix (`PlayerTrackMenu.tsx`, `VideoPlayer.tsx`, `api-server.mjs`):**
    - Exibir `channels` (`5.1`, `2.0`), `codec` (`aac`, `ac3`, `eac3`) retornados pelo `ffprobe`; adicionar `DelayNode` via Web Audio API (`-500ms..+500ms`) e `ChannelMerger/Splitter` para downmix Stereo (`channelCount = 2`).
14. **Remapeamento de atalhos de teclado (`PlayerTrackMenu.tsx` / Preferências):**
    - Mapa `{ playPause, seekBack, seekForward, toggleSub, toggleMute, nextEp, fullscreen }` salvo em `localStorage` por perfil com botão *"Restaurar padrão"*.

### Onda 2 — Legendas (P0 + P1)
15. **Higienizar tags ASS/SSA (`{\an8}`, `{\pos}`) & nome completo do arquivo (`src/domain/vttParser.ts`, `PlayerTrackMenu.tsx`, `AddonDetailView.tsx`):**
    - Em `vttParser.ts`, remover tags `\{\\[^}]+\}` ao parsear cues (e interpretar `{\an8}` como alinhamento superior opcional) + teste unitário em `vttParser.test.mjs`; exibir `sub.label` completo em tooltip/linha quebrável no seletor.
16. **Filtro de idiomas, posição vertical, negrito e menu mobile (`PlayerTrackMenu.tsx`, `VideoPlayer.tsx`):**
    - Persistir `subtitleBold`, `subtitleBottomOffsetPx` e `preferredSubLanguages[]` (para ocultar idiomas irrelevantes no menu); ajustar `bottom` dinâmico da legenda quando a barra de controles estiver visível.
17. **Drag & Drop de legenda local + Blur anti-spoiler (`VideoPlayer.tsx`):**
    - `onDragOver`/`onDrop` aceitando `.srt`/`.vtt` convertidos em `Blob URL` via `vttParser`; no popup de Próximo Episódio, aplicar `blur-md` na thumbnail quando `nextEpisode.progress < 90`.
18. **Preferência entre legendas de addons vs. embutidas (`VideoPlayer.tsx`, `AddonDetailView.tsx`):**
    - Flag `preferExternalSubtitles` por perfil: ao iniciar stream, selecionar automaticamente legenda PT-BR externa antes da embutida quando habilitado.
19. **Parâmetros `videoHash`/`videoSize` na busca OpenSubtitles (`scripts/api-server.mjs`):**
    - Calcular `statSync(filePath).size` e hash OpenSubtitles (`64KB` início + fim) no endpoint `/api/media/:id/subtitles/search` para enviar `moviebytesize` e `moviehash`.

### Onda 3 — Detalhes, Cards, Séries & Downloads (P1)
20. **Scroll automático para episódio em progresso & memória por temporada (`ShowDetailView.tsx`, `AddonDetailView.tsx`):**
    - Usar `ref` no episódio ativo (`resume` / em andamento) com `scrollIntoView({ block: 'nearest' })` ao abrir, e `scrollTo({ top: 0 })` na lista ao trocar de temporada.
21. **Marcar temporada inteira como assistida (`ShowDetailView.tsx`, `scripts/api-server.mjs`):**
    - Novo endpoint `POST /api/progress/season` marcando/desmarcando todos os episódios da temporada para o `profileId` e botão na barra de cada temporada.
22. **Nota por episódio & opção de ocultar notas (`ShowDetailView.tsx`, `AddonDetailView.tsx`, Preferências):**
    - Exibir `episode.rating` (quando disponível no metadata TMDB/Cinemeta) com `sc-tabular`, e toggle `hideRatings` nas Preferências para evitar spoilers.
23. **Menu de contexto no `MediaCard` (`MediaCard.tsx`):**
    - `onContextMenu` abrindo popover posicionado dentro da viewport com *Assistir*, *Detalhes*, *Minha lista*, *Remover de Continue assistindo* e *Indicar na Comunidade*, fechando com `Escape` ou clique fora.
24. **Biblioteca — Notificações e selo de "Novo episódio" (`scripts/api-server.mjs`, `MediaCard.tsx`, `ShowDetailView.tsx`):**
    - Armazenar `lastSeenEpisodeCount` na tabela `watchlist` e comparar com contagem atual (local/addon) exibindo badge discreto *"Novo ep."* quando aumentar.
25. **Downloads reconstruído com pôster, título e "Assistir offline" (`DownloadsPanel.tsx`, `scripts/api-server.mjs`):**
    - Persistir `poster` e `filePath` nos registros de download concluído, renderizar capa + tamanho em MB/GB (`sc-tabular`) e botão **"Assistir agora"** direto no painel.

### Onda 4 — Addons, Calendário & TV ao Vivo (P1 + P2)
26. **Addons — Botão Atualizar Manifesto (`Upgrade`) & avisos offline (`StremioAddonsPanel.tsx`, `scripts/stremio-addons.mjs`):**
    - Endpoint `POST /api/addons/:id/upgrade` re-baixando `manifest.json` para atualizar versão/catálogos e banner claro quando addon/fonte estiver offline.
27. **Addons — Ordenação por tamanho/seeds, Auto-Play na melhor fonte & season-pack (`AddonDetailView.tsx`, `scripts/stremio-addons.mjs`):**
    - Parser de tamanho (`GB`/`MB`) e seeds (`👤`) no título do stream para ordenação; flag `autoPlayBestStream` por perfil; listar múltiplos arquivos de vídeo quando torrent retornar `files[]`.
28. **Calendário de Lançamentos & Assinatura `.ics` (`src/components/calendar/CalendarView.tsx`, `scripts/api-server.mjs`):**
    - Nova rota/aba **Calendário** na `Sidebar` agregando próximos episódios das séries em `watchlist`/`Continue assistindo` (via Cinemeta/TVMaze) e endpoint `GET /api/calendar.ics` gerando `VCALENDAR` válido.
29. **TV ao Vivo — Suporte a EPG (`OnlineCatalogView.tsx`, `AddonDetailView.tsx`):**
    - Quando `meta.videos` ou catálogo `tv` trouxer horários `released`/programa atual, exibir grade resumida *"No ar agora"* e *"A seguir"*.

### Onda 5 — Preferências, PWA, Navegação, Arquitetura & Qualidade (P1 + P2)
30. **Tela/Modal dedicado de Preferências (`ProfileSettingsModal.tsx`):**
    - Unificar configurações por perfil (áudio/legenda padrão, auto-skip, pausar ao minimizar, escala padrão, tema, Smart TV, ocultar notas e atalhos) acessível pela `Sidebar`.
31. **Botão "Instalar App" (PWA) + `env(safe-area-inset-*)` (`Sidebar.tsx`, `index.css`):**
    - Capturar `beforeinstallprompt` exibindo botão na `Sidebar` quando instalável e aplicar `padding-top/bottom: env(safe-area-inset-*)` no shell/player mobile.
32. **Busca por teclado em dropdowns & `404 NotFound` (`App.tsx`):**
    - Suporte a `typeahead` / filtro por texto em seletores longos e tela amigável para rotas desconhecidas com botão **"Voltar para o Início"**.
33. **Home & UX — Densidade configurável, `document.title` dinâmico & perfil padrão TV (`App.tsx`, `Sidebar.tsx`):**
    - Toggle de densidade (`grid-cols-*`), atualizar `document.title` durante reprodução e auto-entrar no último perfil quando `data-tv="true"`.
34. **Modularização estrutural adicional (`App.tsx`, `VideoPlayer.tsx`, `AdminView.tsx`, `AddonDetailView.tsx`):**
    - Extrair `HomeView`, `PlayerTransportBar`, `WatchPartyPanel` e abas do Admin em arquivos menores mantendo 100% dos testes passando.
35. **Ciclo 2 Backlog (`RemoteControlView`, `SurprisePickerView`, Sagas & `@axe-core/playwright`):**
    - Exibir pôster no controle remoto, modo *"Sessão em Grupo"* combinando 2 perfis no Me Surpreenda, progresso de Sagas e suíte `@axe-core/playwright` nos 3 temas + `375x812`.
36. **Release Android incremental (`Rule 1.0` / `Rule 2.0`):**
    - Ao fechar cada bloco relevante, validar `lint`, `build`, `test:unit`, `test:e2e:isolated`, incrementar `versionName`/`versionCode`, testar APK em aparelho/emulador (`Rule 1.7`) e publicar na Savano Store.

## Concluído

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
