# Experiência Mobile "Sem PC" — Diagnóstico e Plano (Ciclo 7)

> Estudo exploratório (`Rule 3.1`) a partir do uso real do APK no celular. Objetivo: tornar o
> caminho "só instalei o app" simples, previsível e diagnosticável, sem depender de PC, `.env`
> ou atalhos de teclado. Este documento é a base dos cartões `MC-*` em `docs/kanban.md`.

## 1. Resumo dos sintomas relatados

| # | Sintoma | Onde dói |
| --- | --- | --- |
| 1 | Roteiro mostra comandos de teclado (ex.: tecla `C`) e cita `.env` num app de celular | Usuário sem PC não consegue executar o passo |
| 2 | Ao instalar os addons recomendados e tocar em **PT-BR**, a tela quebra e o botão **Recarregar** entra em loop | Fluxo de configuração abandonado |
| 3 | Métricas/logs não parecem existir no uso mobile | Não há como entender a jornada real |
| 4 | Títulos aparecem na Home após instalar addons, mas "não acham fontes" | Expectativa quebrada (catálogo ≠ fonte) |
| 5 | Roteiro não marca etapas já concluídas | Retrabalho e sensação de progresso zero |
| 6 | Perfil não pede senha na criação; PIN `4321` é tratado como regra | Segurança errada no lugar errado |
| 7 | Seletor de pasta do Android parece uma galeria e termina em "Concluir" sem explicação | Passo confuso/abandonado |

## 2. Evidências no código

### 2.1 Roteiro desktop-first
- `src/components/onboarding/UnlockGuideModal.tsx:82` cita a tecla `C` e `:85` "atalhos de teclado".
- `:124-140` manda editar `.env` e copiar snippet — inacessível para quem só tem o APK.
- `:148-158` apresenta `CINE_ACCESS_PIN=4321` como passo do roteiro.
- `src/components/layout/AppFooter.tsx:35-38` sempre exibe `/`, `Ctrl+K`, `F` (inclusive no toque).
- `src/components/ui/OnboardingTour.tsx:17,24` fala em tecla `/` e "passar o mouse na borda".

### 2.2 Chaves opcionais só via `.env`
- Não existe endpoint/UI para configurar `TMDB_API_KEY`/`OPENSUBTITLES_API_KEY`; o guia só copia
  snippet (`UnlockGuideModal.tsx:16-19,124-140`). `docs/operacao.md §4.1` confirma o fluxo manual.
- No modo local (`LocalServer.kt`) também não há armazenamento de chaves.

### 2.3 PT-BR e o loop do botão de erro
- `StremioAddonsPanel.tsx` renderiza `addon.resources.map(...)` e `addon.health.status` sem
  normalização defensiva; o `PT-BR` é tanto **filtro de idioma** (`:272`) quanto **pacote de
  fontes** (`installPtBrPack`, `:131-159`), o que confunde.
- Manifestos de terceiros podem vir sem `resources`, `health`, `catalogs` ou `resolvedLanguage`.
  Um único addon malformado derruba o painel inteiro.
- `src/components/ui/ErrorBoundary.tsx:19-35` apenas engole o erro e oferece
  `window.location.reload()`. Se a causa persiste no servidor/armazenamento, o reload volta ao
  mesmo erro → "loop". Não há telemetria, nem "voltar ao início", nem reset de estado.

### 2.4 Catálogo aparece, fonte não
- `public/addons-referencia.json`: os 4 `default` são **metadados/legendas** (Cinemeta,
  OpenSubtitles, Streaming Catalogs, Anime Kitsu). Nenhuma fonte de vídeo é distribuída
  (decisão correta de `docs/addons-politica.md`).
- Consequência: a Home mostra "Em alta nos Addons" (`App.tsx` + `useOnlineCatalogDiscovery`),
  mas ao abrir o título `AddonDetailView` retorna "Nenhuma fonte reproduzível..." (`:1103`).
- No Android local, `LocalServer.kt` descarta streams só com `infoHash` quando o motor torrent
  não está ativo (`:776`). O APK **lite** da Store não tem o motor Go → muitos addons PT-BR
  (ex.: Mico-Leão Dublado) não reproduzem.
- `AddonDetailView.tsx:1060-1067`: quando o filtro PT-BR não encontra nada, ele **mostra todas**
  as fontes silenciosamente (`usedFallbackAll`). Isso parece bug para o usuário.

### 2.5 Perfis, senha e PIN
- `ProfileModal.tsx:107-128` já permite senha opcional, mas no modo local:
  - `LocalStore.kt:20-38` não tem coluna de senha (só `id`, `name`, `avatar_key`, `is_admin`);
  - `/api/profiles` no `LocalServer.kt:212-216` ignora `password`;
  - `/api/profiles/:id/unlock` responde sempre `ok` (`:176-177`).
- Ou seja: no celular a senha de perfil é decorativa. O `4321` (`api-server.mjs:96-100`) é o PIN
  do **servidor/túnel**, não do perfil, e virou padrão inseguro.
- `ConnectActivity.kt:143` usa um IP de LAN fixo como padrão e trata o modo local como secundário.

### 2.6 Telemetria/logs no mobile
- Existe telemetria rica no web/PC (`src/domain/telemetry.ts`, `scripts/routes/telemetry-routes.mjs`,
  `TelemetryDashboard.tsx`) com funil, cliques repetidos e saúde do player.
- No Android local, `LocalServer.kt:169` responde `200 {ok:true}` e **descarta** os eventos.
  O painel de telemetria é exclusivo do Admin (PC). `ErrorBoundary` não reporta nada.
- Conclusão: hoje **não** há como enxergar a experiência do usuário mobile.

### 2.7 SAF "parecendo galeria"
- `MainActivity.kt:81-96` abre `ACTION_OPEN_DOCUMENT_TREE` sem explicar o seletor do Android.
- A UI só tem o botão "Escolher pasta do celular" (`App.tsx:1885-1892`); não há pré-explicador,
  estado de sucesso claro, nem CTA principal para o caminho mais simples (MediaStore/galeria).

## 3. Direção de produto

**Princípio:** o celular é o produto principal; PC/túnel é modo avançado.

1. **Local-first na entrada:** "Usar no celular" primário; servidor/túnel em "Avançado".
2. **Roteiro vivo com checkpoints reais** (calculados do estado, não "clicados"):
   addons → fonte de vídeo → pasta/galeria → chaves opcionais → proteção do perfil.
   Cada etapa concluída fica verde e o roteiro abre já na primeira pendente.
3. **Copy adaptada ao toque:** nada de tecla/mouse/`.env` para quem está no APK.
4. **BYOK in-app:** colar a chave, salvar mascarada e criptografada; nunca devolver o valor.
5. **Separar catálogo de fonte:** card avisa quando o título é só metadado; CTA para instalar
   uma fonte HTTP; explicar torrent no APK lite.
6. **Senha de perfil real** e PIN do servidor opcional (só faz sentido com túnel exposto).
7. **Diagnóstico embutido:** telemetria/erros no SQLite on-device + exportar/compartilhar,
   com opt-in para envio remoto. Sem conteúdo, sem chaves.

## 4. Mudanças propostas (por frente)

### A. Entrada e navegação mobile
- `ConnectActivity`: modo local como CTA primário; servidor atrás de "Avançado"; remover IP fixo;
  lembrar último modo; explicar em 1 linha o que cada modo entrega.
- Rodapé/tour/preferências: em `pointer: coarse`, ocultar atalhos de teclado e trocar por gestos.
- Alvos de toque ≥ 44px e revisão de densidade em 375×812.

### B. Roteiro com checkpoints
- Modelo de estado (por perfil + por instalação):
  `hasMetadataAddons`, `hasStreamSource`, `hasLocalFolderOrMedia`, `hasOptionalKeys`,
  `hasProfileProtection`.
- Persistir conclusão no servidor **e** no `localStorage` (offline), reconciliando no boot.
- Abrir automaticamente na primeira etapa pendente; permitir "pular por agora".
- Em modo local, substituir passos de `.env`/túnel por equivalentes do aparelho.

### C. Chaves in-app (BYOK)
- Endpoints: `GET /api/config/keys/status` (booleanos), `PUT /api/config/keys` (set/clear),
  nunca `GET` do valor.
- Web/PC: criptografar com chave do servidor (arquivo com permissão restrita) ou manter `.env`
  como fallback; Android: `EncryptedSharedPreferences`/Keystore + SQLite.
- UI: campo mascarado, botão "Testar chave", status "configurada/ inválida", remover.
- Auditoria de segurança (`Rule 4.0`): sem log do segredo, sem telemetria do valor, sem export.

### D. Robustez do PT-BR e do ErrorBoundary
- Normalizador único de addon no cliente (arrays default `[]`, `health` default `unknown`).
- `ErrorBoundary` por painel (Addons, Roteiro, Player) + boundary global.
- Fallback do boundary: "Voltar ao início" (limpa navegação/estado), "Tentar novamente" com
  limite (não recarregar em loop), "Copiar diagnóstico".
- Reportar erro para telemetria/log com `componentStack` sanitizado.
- Separar na UI "Idioma das fontes" (filtro) de "Pacote PT-BR" (instalação).
- Remover o fallback silencioso `usedFallbackAll`: mostrar "0 fontes em PT-BR" + CTA "ver todas".

### E. Catálogo × fonte
- Enriquecer metadados do card com `hasPlayableSource` (cache curto por `type:id`).
- Badge "Só catálogo / sem fonte" e CTA "Instalar fonte HTTP PT-BR" (lista manual do usuário,
  respeitando a política de não distribuir addons de vídeo).
- No modo local, mensagem específica: "Esta fonte é torrent; o APK lite não reproduz P2P.
  Use uma fonte HTTP ou o APK full."
- Onboarding deve deixar explícito: addons de metadados **não** trazem filmes.

### F. Perfis e segurança
- Migração `LocalStore` (DB_VERSION 2) com `passcode_hash`/`passcode_salt`.
- Hash forte (PBKDF2-HMAC-SHA256 com custo explícito ou Argon2 se disponível) no servidor **e**
  no Android; nunca texto puro.
- Criação de perfil pede senha opcional com confirmação; primeiro perfil do modo local entra
  num mini-onboarding "proteja este perfil".
- `/api/profiles/:id/unlock` valida de verdade no local; rate-limit simples.
- `CINE_ACCESS_PIN`: padrão **desligado** no modo local; em túnel, exigir configuração explícita
  ou confirmar risco. Remover `4321` do roteiro.
- Deixar claro: senha de perfil ≠ PIN de acesso remoto.

### G. Pasta/galeria (SAF)
- Pré-explicador do seletor do Android em 3 passos ("abre os Arquivos → escolha a pasta →
  toque em Usar esta pasta/Permitir").
- Primário: "Escanear vídeos do aparelho" (MediaStore). Secundário: "Escolher pasta específica".
- Estado de sucesso com nome da pasta, contagem de vídeos/legendas e ações "Trocar" / "Remover".
- Em caso de permissão revogada, explicar e oferecer reescolher.

### H. Telemetria e diagnóstico mobile
- Persistir eventos no SQLite local (tabela `telemetry_events` + `error_reports`).
- Painel "Diagnóstico" acessível pelo app (não só Admin): funil do roteiro, falhas de fonte,
  erros de boundary, tempo de SAF, versão do APK, modo (local/remoto).
- Exportar/compartilhar JSON; opcionalmente enviar ao servidor quando configurado (opt-in).
- Eventos mínimos: `guide_step_view`, `guide_step_complete`, `addon_install_result`,
  `stream_query_result` (com `zeroSources`), `error_boundary`, `saf_pick_result`,
  `profile_password_set`, `key_save_result`.
- Privacidade: sem títulos assistidos além do necessário, sem IP, sem chaves.

## 5. Priorização

| Prioridade | Cartões | Por quê |
| --- | --- | --- |
| P0 | MC-01, MC-02, MC-03, MC-04, MC-05, MC-06 | Destravam o uso "sem PC" e o loop de erro |
| P1 | MC-07, MC-08, MC-09, MC-10 | Segurança correta, SAF humano e visibilidade |
| P2 | MC-11, MC-12 | Polimento e regressão automatizada |

## 6. Critérios de aceite transversais

- `npm run lint`, `npm run build`, `npm run test:unit` verdes.
- E2E em `375×812`: roteiro com checkpoints, PT-BR sem crash, zero fontes com CTA, senha de
  perfil no modo local.
- Nenhum segredo em log/telemetria/exportação.
- `docs/android-modo-local.md` e `docs/operacao.md` atualizados.
- APK: migração de banco sem perda de perfis/progresso; smoke test no AVD (`Rule 1.7`).

---

## 7. Auditoria proativa — casos adicionais (2026-12-13)

> Além dos sintomas relatados, a varredura do modo local, do WebView e da API encontrou os
> casos abaixo. Todos foram confirmados no código; nenhum foi reproduzido em aparelho nesta
> rodada.

### 7.1 Bugs funcionais confirmados no modo local

| # | Sintoma | Causa / evidência | Correção |
| --- | --- | --- | --- |
| 1 | Ativar/Pausar e trocar idioma do addon não faz nada | O frontend envia `PATCH /api/addons/:id` (`StremioAddonsPanel.tsx:116-127,365`), mas o `LocalServer` só trata `upgrade` e `DELETE` (`LocalServer.kt:315-325`) | Implementar `PATCH` + colunas `enabled`/`language_tag` no SQLite |
| 2 | Legendas dos addons não carregam | O frontend sempre usa `/api/addons/subtitle-proxy` (`AddonDetailView.tsx:358,618,1058`), que não existe no Kotlin | Implementar proxy de legenda com conversão SRT→VTT, Range e download |
| 3 | Streams HTTP com `proxyHeaders`, HLS e `notWebReady` falham | `buildStreamPlaybackUrl` gera `/api/addons/http-proxy` ou `/http-transcode` (`AddonDetailView.tsx:64-80`), ausentes no Kotlin | Proxy HTTP local com headers, Range e reescrita de playlist HLS; marcar transcode como indisponível |
| 4 | “Continue assistindo” de vídeos do celular nunca avança | `VideoPlayer.tsx:705` grava em `/api/progress`; o `LocalServer` responde `ok` sem persistir (`LocalServer.kt:692-704`) e a biblioteca sempre devolve `progress: 0` | Mapear `/api/progress` para `LocalStore` e mesclar progresso em `/api/library` |
| 5 | Progresso do player nativo não aparece no player web | Web grava `media.url.slice(0,240)` (`VideoPlayer.tsx:696`); nativo grava URL absoluta (`MainActivity.kt:103-113`) | Unificar `mediaKey` e passar a chave canônica ao ExoPlayer |
| 6 | Porta alternativa do modo local nunca é usada | `startLocal` incrementa `candidate` mas chama `start()` na mesma instância presa em `DEFAULT_PORT` (`LocalServer.kt:875-887`) | Instanciar `NanoHTTPD` por porta ou tratar colisão de verdade |
| 7 | Player nativo perde legenda/progresso quando a porta muda | `NativePlayerActivity.kt:115,144,178` usa `LocalServer.DEFAULT_PORT` fixo | Passar a porta ativa por Intent/extra |
| 8 | Editar perfil duplica; Infantil/senha são ignorados | `ProfileModal` sempre faz `POST /api/profiles` (`:36-48`); o Kotlin sempre cria novo perfil (`LocalServer.kt:212-216`); `LocalStore` não tem `is_kids`/`passcode_hash` | POST com `id` deve atualizar; migrar schema e validar senha de verdade |
| 9 | É possível apagar o único perfil admin no modo local | `LocalStore.deleteProfile` só impede apagar o último (`:129-135`); o Node proíbe admin | Bloquear exclusão de admin e manter ao menos um |
| 10 | Negar permissão de vídeos deixa o usuário sem saída | `deviceLibraryAvailable` fica `false` e esconde o botão de escanear (`App.tsx:1994`); não há intent para configurações (`App.tsx:631-639`) | Mostrar CTA “Abrir configurações” e permitir re-solicitar |
| 11 | Home sem PC fica quase vazia | `heroItems` usa só o catálogo local (`App.tsx:1094-1110`); o online aparece apenas em fileira | Usar trending/recomendações online como hero quando não houver acervo local |
| 12 | Minha Lista, notas, Social, Me Surpreenda e “marcar temporada” falham ou ficam vazios | Stubs em `LocalServer.kt:169-208`; `/api/rating` e `/api/social/reviews` e `/api/progress/season` não existem no Kotlin | Persistir no SQLite ou ocultar com aviso “exige PC” |
| 13 | Admin, Debrid, fontes, Controle Remoto e Watch Party aparecem e quebram | Rotas respondem `501` (`LocalServer.kt:326-339`), mas a UI não consulta capacidade | Gate por `capabilities.mode` e esconder/desabilitar com explicação |
| 14 | Link “abrir no app” do túnel/QR não abre o app | `AndroidManifest.xml` não tem intent-filter `savanocine://`; `AdminView.tsx:409` gera o link; `MainActivity` não tem `onNewIntent` | Adicionar deep link + QR com o schema e tratar no `ConnectActivity` |
| 15 | Busca no modo local ignora os addons | `proxySearch` consulta apenas Cinemeta (`LocalServer.kt:748-755`) | Consultar catálogos instalados (mesmo pipeline do `/api/addons/search` do Node) |
| 16 | Tour de onboarding não destaca nada no celular | Os seletores `data-tour` só existem na topbar desktop (`Sidebar.tsx:607`), oculta em `lg:hidden`; drawer mobile não tem os atributos | Seletores responsivos ou tour específico mobile |
| 17 | Conteúdo pode ficar sob status/navigation bar no Android 15 | `index.html` sem `viewport-fit=cover`; `body` usa `env(safe-area-inset-*)` (`index.css:95-96`) que fica 0; targetSdk 35 | Adicionar viewport-fit, tratar insets nativos e testar Android 15 |
| 18 | Catálogo do aparelho pode travar com muitos vídeos | `DeviceLibrary.libraryItems` chama `nextEpisodeSibling` → `queryVideos()` para cada item (`DeviceLibrary.kt:100-140`), O(n²) no MediaStore | Consultar uma vez e montar índice em memória |
| 19 | Acervo SAF reindexa a árvore inteira a cada `/api/library` | `SafLibrary.index()` recursivo por request (`SafLibrary.kt:114-120,168`) | Cache com invalidação por evento de pasta |
| 20 | Cache de capas pode consumir ~256 MB | LRU de 64 itens × 4 MB (`LocalServer.kt:899-900`) | Limite por bytes totais + cache em disco |
| 21 | Abrir um título pode demorar dezenas de segundos | `proxyStreams` consulta addons em série com timeout de 8 s cada (`LocalServer.kt:757-790`) | Paralelizar com deadline global e circuit breaker por addon |
| 22 | Spinners infinitos em rede instável | Quase todo `fetch` do frontend não tem timeout (só `ShowDetailView` usa `AbortController`) | Helper `fetchWithTimeout` + retry/backoff + estado offline |
| 23 | Player nativo pode ANR ao abrir com legenda | `resolveSubtitle` faz HTTP na main thread no `onCreate` (`NativePlayerActivity.kt:96-150`) | Mover para IO e mostrar loading |
| 24 | Abertura do app pode travar no modo local | `TorrentBridge.start()` roda na main thread (`MainActivity.kt:142`) | Iniciar em background e de forma lazy |

### 7.2 Segurança e privacidade (achados proativos)

| # | Risco | Evidência | Correção |
| --- | --- | --- | --- |
| S1 | **Servidor local exposto na rede sem autenticação** | `LocalServer` herda `NanoHTTPD(port)` (`:21`), que faz bind em todas as interfaces; não há token/Origin/CSRF | Bind em `127.0.0.1`, token local no handshake e validação de `Origin` |
| S2 | **Bridge JS exposta em modo remoto** | `addJavascriptInterface` sempre ativo (`MainActivity.kt:175`); não há `shouldOverrideUrlLoading`/`onCreateWindow`; `openNativePlayer` aceita URL arbitrária | Expor bridge só para origem `127.0.0.1`, validar URLs e abrir links externos no navegador |
| S3 | **SSRF no proxy de capas e instalação de addon** | `PRIVATE_HOSTS` cobre só `192.168.0.0`/`10.0.0.0` e não resolve DNS (`LocalServer.kt:900`); `installAddon` aceita qualquer `http(s)` (`:350`) | Resolver DNS + `net.BlockList` (IPv4/IPv6/172.16-31) e allowlist de esquema/host |
| S4 | **Cookies e conteúdo misto permissivos** | `allowFileAccess=true`, `MIXED_CONTENT_COMPATIBILITY_MODE`, cookies de terceiros e `usesCleartextTraffic=true` (`MainActivity.kt:163-175`; manifest) | Restringir ao necessário; desligar arquivo/mixed/third-party |
| S5 | **Sessão de perfil forjável → acesso admin** | `App.tsx:263` grava `sc_profile_session` no cliente; `api-server.mjs:211-229` confia no cookie e, sem cookie, `requireAdmin` libera | Token de sessão assinado (HMAC) emitido no servidor após unlock |
| S6 | **Hash de senha de perfil fraco** | SHA-256 com `profileId` conhecido (`api-server.mjs:278-280`), sem salt/custo; PIN de 4 dígitos é trivial | `scrypt`/Argon2id + salt por perfil + rate limit |
| S7 | **PIN padrão `4321` em túnel público** | `api-server.mjs:96-100`; `.env.example:17-18` | Sem PIN por padrão no local; em túnel exigir configuração ou desativar com aviso |
| S8 | **Telemetria captura rótulos/títulos clicados** | `telemetry.ts:164-180` lê `textContent`/`aria-label` | Sanitizar, excluir títulos e oferecer opt-out/consentimento |
| S9 | **Segredos em texto puro no aparelho** | Manifestos/URLs de addon no SQLite e URL do túnel em SharedPreferences | Criptografar com Android Keystore/EncryptedSharedPreferences |
| S10 | **Perfil Infantil não bloqueia catálogo online** | `App.tsx:968-976` filtra só o catálogo local; buscas/addons não filtram | Filtro de conteúdo por perfil também em busca, detalhe e streams |

### 7.3 Engenharia, produto e documentação

| # | Achado | Evidência | Ação |
| --- | --- | --- | --- |
| E1 | Nenhum teste/build Android no CI | `.github/workflows/` ausente para Gradle; testes só Node | Job de lint, compilação debug e testes Kotlin no CI |
| E2 | Script de release depende de caminho local | `scripts/release-android.ps1:11` fixa o Gradle do usuário `savio` | Detectar Gradle/ANDROID_HOME e falhar com mensagem clara |
| E3 | Documentação contraditória | `docs/kanban.md:44` diz Android v2.3.0 bloqueado, mas `:61` registra v2.5.0 publicada | Consolidar status real no topo do quadro |
| E4 | Política vs código | `docs/addons-politica.md §5` proíbe URLs de addons de vídeo no repo, mas `StremioAddonsPanel.tsx:131-159,207-215` mantém pacote/presets com URLs | Mover para feed pessoal (`data/`) ou remover do código |
| E5 | “Modo local completo” não corresponde ao entregue | `docs/android-modo-local.md` promete app completo; várias rotas são stubs | Publicar matriz de capacidades por modo |
| E6 | Sem cache offline de catálogo/metadados | `fetchJson` sempre vai à rede (`LocalServer.kt:846`) | Cache SQLite com TTL e fallback offline |
| E7 | Android 14+ acesso parcial a mídia não tratado | Só `READ_MEDIA_VIDEO`/`READ_EXTERNAL_STORAGE` no manifest | Tratar `READ_MEDIA_VISUAL_USER_SELECTED` e re-solicitar |
| E8 | Sem como trocar de modo local ↔ PC depois de entrar | Só o overlay offline tem “trocar servidor” (`MainActivity.kt:257-268`) | Configuração “Modo de conexão” no app |
| E9 | Sem PiP/notificação/MediaSession no player | `NativePlayerActivity` sem MediaSession; WebView sem PiP | Cartão de paridade de reprodução mobile |

### 7.4 Prioridade dos novos cartões

| Prioridade | Cartões | Motivo |
| --- | --- | --- |
| P0 | MC-13, MC-14, MC-15, MC-16, MC-17, MC-18, MC-19, MC-20, MC-26 | Segurança do servidor local, streams/legendas, progresso e sessão |
| P1 | MC-21, MC-22, MC-23, MC-24, MC-25, MC-27, MC-28, MC-29 | Recuperação de permissão, gating, resiliência, performance, deep link, testes |
| P2 | MC-30 | Política, docs e release |

## 8. Ordem de execução recomendada

1. **Conter risco:** MC-13 (loopback/auth), MC-14 (WebView), MC-26 (sessão/hash).
2. **Fazer o modo local funcionar de verdade:** MC-15, MC-16, MC-17, MC-18, MC-19, MC-20.
3. **Reduzir frustração:** MC-21, MC-22, MC-23, MC-27, MC-28.
4. **Escalar qualidade:** MC-24, MC-25, MC-29, MC-30.

