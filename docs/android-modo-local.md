# Android — Modo Local (sem PC)

A partir desta versão o APK tem dois modos de operação, escolhidos na tela inicial:

| Modo | O que abre | O que **não** tem |
| --- | --- | --- |
| **Servidor no PC** (padrão anterior) | Tudo: acervo do PC/HD, torrents, transcode, Assistir Junto, Controle Remoto, Admin | Depende de PC ligado e mesma rede/túnel |
| **Modo local** (novo) | App completo de navegação: addons (catálogo, metadados, legendas), perfis com senha, progresso, Me Surpreenda online, diagnóstico | Acervo do PC, torrents (`infoHash`), transcode FFmpeg, Assistir Junto, Controle Remoto, Admin, Comunidade, Debrid, downloads |

## Matriz de capacidades (v2.5+)

| Recurso | Modo local | Precisa do PC |
| --- | --- | --- |
| Catálogo/metadados dos addons | Sim | — |
| Streams HTTP/HLS dos addons (com headers) | Sim (proxy local) | — |
| Legendas de addons (SRT→VTT/download) | Sim | — |
| Galeria (MediaStore) e pasta SAF | Sim | — |
| Progresso, Minha Lista, notas e perfis com senha | Sim (SQLite) | — |
| Telemetria/diagnóstico no aparelho | Sim (SQLite + exportar) | — |
| Transcode/FFmpeg | Não | Sim |
| Torrent P2P | Só build **full** (motor Go) | Sim no APK lite |
| Admin, Comunidade, Assistir Junto, Controle Remoto | Não (botões ocultos) | Sim |
| Chaves TMDB/OpenSubtitles | Não se aplica | Sim |

O servidor local escuta **somente em 127.0.0.1** e exige um token de handshake (cookie/header/query)
gerado por instalação; um aparelho na mesma Wi-Fi não consegue ler o acervo nem instalar addons.
A porta tenta 4174–4178 e a porta/token são propagados ao player nativo.

## Como funciona

1. **Frontend embutido:** a task Gradle `copyWebDist` copia `../dist` para `android/app/src/main/assets/www` a cada build. Rode `npm run build` antes de montar o APK (o `release-android.ps1` já faz isso).
2. **Servidor local em Kotlin** (`LocalServer.kt`, NanoHTTPD em `127.0.0.1:4174`):
   - serve o frontend dos assets (com fallback SPA para rotas como `/series/...`);
   - responde o subconjunto da API que não depende do PC;
   - faz **proxy** dos addons (`/catalog`, `/meta`, `/stream`, `/subtitles`) resolvendo CORS e passando User-Agent;
   - filtra streams que só têm `infoHash` (torrent) para não oferecer fonte que o modo local não reproduz.
3. **Persistência on-device** (`LocalStore.kt`, SQLite): perfis (com senha PBKDF2 e `isKids`), addons instalados, progresso de reprodução, telemetria/diagnóstico e cache de catálogo/meta (DB v2).
4. **Cache de capas** (`/api/artwork-proxy`): disco em `cacheDir/artwork-cache` (TTL de 30 dias, teto de 128 MB com evicção LRU) + LRU em memória (64 itens, 4 MB/item) e bloqueio de hosts privados.
5. **PIN do túnel:** no modo local `/api/auth/pin` responde `{ required: false, source: "none", mode: "local" }` — o servidor escuta só em `127.0.0.1` e exige token de handshake. O `CINE_ACCESS_PIN` só vale no servidor do PC/túnel e pode ser definido dentro do app (roteiro → **6. Túnel e PIN**), com confirmação explícita de risco para desativar ou manter o `4321`.

## Endpoints implementados no modo local

`/api/health`, `/api/auth/pin`, `/api/android/version`, `/api/player/capabilities`,
`/api/sources`, `/api/library` (MediaStore + pasta SAF do aparelho), `/api/library/scan`,
`/api/saf/status`, `/api/saf/forget`, `/api/review`, `/api/artwork/candidates`,
`/api/artwork-proxy` (cache em disco), `/api/catalog/history`, `/api/catalog/refresh`,
`/api/telemetry/events` (GET/POST/DELETE), `/api/telemetry/summary`, `/api/session`,
`/api/session/profile`, `/api/config/keys/status`, `/api/recommendations`,
`/api/discover/surprise`, `/api/social/feed`, `/api/episode-ratings`,
`/api/profiles` (+`/:id`, `/:id/tour`, `/:id/unlock`), `/api/watchlist` (+`toggle`, `seen-episodes`),
`/api/progress` (+`season`), `/api/rating`, `/api/media/:id/*`,
`/api/addons` (+`/:id`, `/:id/upgrade`, `/:id/catalog`, `/:id/meta`),
`/api/addons/referencia`, `/api/addons/search`, `/api/addons/fallback-meta`,
`/api/addons/streams`, `/api/addons/subtitles`, `/api/addons/progress`, `/api/addons/downloads`,
`/api/addons/http-proxy`, `/api/addons/http-transcode`, `/api/addons/subtitle-proxy`,
`/api/addons/torrent-info|torrent-prepare|torrent-status` (build full), `/api/addons/download-local`.

Endpoints que exigem PC respondem `501` com mensagem explicativa (Admin, Assistir Junto,
Controle Remoto, Debrid, Comunidade e download para o acervo); no app esses atalhos ficam ocultos
quando `mode === 'android-local'` (gating por capacidade).

## Validação (Rule 1.7)

```bash
npm run build
cd android
# Gradle 9.2.1 no PATH (ou o wrapper do Android Studio); o CI roda o mesmo comando
gradle :app:assembleDebug
adb install -r app/build/outputs/apk/debug/app-debug.apk
adb shell am start -n com.savanocine.app/.ConnectActivity
# na tela: "Abrir sem PC (modo local)"
```

Verificado no AVD `Medium_Phone_API_37.0`: boot sem PC, perfil semeado no SQLite,
banner do roteiro, instalação de addon de referência, catálogo online com capas e
páginas de detalhe com episódios.

## Validação runtime no emulador (2026-12-13)

AVD `Savano_ATD_35` (Android 15, x86_64, AOSP ATD), APK debug, modo local sem PC:

| Fluxo | Resultado |
| --- | --- |
| Boot local + tela de perfis | OK |
| `/api/health` sem token | `401` |
| `/api/health` com token do app | `200` (`mode: android-local`) |
| `/api/media/...` com `Range` | `206` + `Content-Range` |
| Escanear galeria (MediaStore) | 1 vídeo listado |
| Player HTML5 (vídeo local) | `readyState=4`, reproduzindo |
| Progresso local | `POST /api/progress` → `GET` 3/6 → `progress: 50` |
| Instalar recomendados | 4/4 (Cinemeta, OpenSubtitles, Streaming Catalogs, Anime Kitsu) |
| Filtro PT-BR no painel de addons | sem crash |
| Toggle e idioma do addon | persistem no SQLite |
| Proxy HTTP/HLS com `Range` | `206` (`video/mp4`) |
| Proxy de legenda (OpenSubtitles) | `200` `text/vtt` |
| Perfil com senha | unlock `401`/`200`; admin não pode ser excluído |
| Deep link `savanocine://connect?server=` | abre `ConnectActivity` preenchida |
| Diálogo do SAF | pré-explicador exibido antes do seletor |

Também foram adicionados ao SDK local o `emulator` e a imagem `system-images;android-35;aosp_atd;x86_64`,
e `platform-tools`/`emulator`/`ANDROID_SDK_ROOT` foram gravados no ambiente do usuário.

## Catálogo do aparelho (Fase 3a, MediaStore)

No modo local o app lê os **vídeos do próprio aparelho** via `MediaStore` (sem PC e sem escolher pasta):

- Permissão `READ_MEDIA_VIDEO` (Android 13+) / `READ_EXTERNAL_STORAGE` (até Android 12) pedida ao abrir o modo local.
- Títulos limpos com as mesmas heurísticas do app web (`cleanTitle`): remove `1080p`, `BluRay`, sites, etc.
- Detecção simples de episódio (`S01E02`, `1x02`, `T1E2`) para encadear "próximo episódio".
- Streaming em `/api/media/<id>` com **HTTP Range** (`206 Partial Content`), então seek funciona no player.
- O botão **Escanear vídeos do aparelho** aparece na Home quando o catálogo local está vazio; `/api/library/scan` apenas reconsulta o MediaStore.

## Pasta escolhida pelo usuário (Fase 3b, SAF)

Botão **Escolher pasta do celular** no Acervo Local (modo local) abre o seletor nativo (`ACTION_OPEN_DOCUMENT_TREE`):

- A permissão é **persistida** (`takePersistableUriPermission`); o app reabre a pasta depois de reiniciar.
- Indexação **recursiva** de vídeos (`mp4`, `mkv`, `webm`, `avi`, `mov`, `m4v`, `ts`/`m2ts`) e legendas (`.srt`/`.vtt`).
- **Legendas vizinhas** do arquivo são pareadas pelo nome (`Filme.pt-br.srt`), convertidas de SRT para WebVTT no aparelho e **pré-selecionadas** ao dar play.
- Streaming em `/api/media/saf-<token>` com **HTTP Range**; a legenda sai em `/api/media/<id>/subtitle?file=<token>`.
- Quando a pasta e a galeria têm o mesmo título, a entrada da **pasta vence** (tem legenda/label melhores).
- Se o acesso for revogado (desinstalar/reinstalar, cartão removido), o app **descarta** a pasta e volta a mostrar o botão de escolher.

## Player nativo Media3/ExoPlayer (Fase 4)

No player da interface, o menu **Opções (⚙)** tem **Player nativo (MKV/HEVC)**:

- Abre `NativePlayerActivity` (Media3 1.5) com controle nativo, seek ±5/15s e legendas.
- Serve para codecs que o WebView não garante: **MKV, HEVC/H.265, AC3/EAC3** (decodificação por hardware quando o aparelho suporta).
- Recebe URL absoluta (o bridge resolve caminhos relativos para `127.0.0.1:4174`), posição inicial e legenda (aceita VTT direto ou o endpoint `/tracks`, escolhendo PT-BR).
- Salva progresso a cada 15s e ao pausar/sair (`/api/addons/progress` → SQLite local).
- Erros de codec aparecem como texto no topo com sugestão de voltar ao player da interface.

### Limites conhecidos (próximas fases)

- **Pastas remotas/SMB**: só armazenamento local (SAF do provedor padrão).
- **Capas**: sem metadados embutidos, o card usa o pôster tipográfico (título + ano).
- **Capas**: sem metadados embutidos, o card usa o pôster tipográfico (título + ano).
- **Sem torrent on-device**: motor P2P (Fase 5) ou usar o PC.
- **Codecs**: reprodução depende do WebView; MKV/HEVC/AC3 pesados pedem ExoPlayer (Fase 4).
- **Assistir Junto / Controle Remoto**: exigem o servidor Node.
