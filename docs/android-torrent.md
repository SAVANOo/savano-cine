# Android — Motor Torrent On-Device (Fase 5, build opcional)

O Savano Cine pode embarcar um motor BitTorrent em **Go** (`android/torrent-engine`) para tocar
streams P2P sem o PC. Ele é **opcional no build**, porque adiciona ~40 MB ao APK (uma única ABI).

| Build | AAR presente? | Tamanho aprox. | Torrents |
| --- | --- | --- | --- |
| **lite** (padrão do release) | não | ~2,7 MB | ❌ (`capabilities.torrent = false`) |
| **full** | sim | ~45 MB (arm64) | ✅ |

## Como gerar o build full

```bash
# 1) Toolchain (uma vez): Go >= 1.22 + gomobile
go install golang.org/x/mobile/cmd/gomobile@latest
gomobile init

# 2) Variáveis de ambiente
#    ANDROID_HOME e ANDROID_NDK_HOME apontando para o SDK/NDK instalados

# 3) Build do AAR (gera android/app/libs/torrentengine.aar + jniLibs/libc++_shared.so)
npm run android:torrent-aar

# 4) APK (o Gradle inclui o AAR automaticamente quando ele existe)
cd android && gradle :app:assembleRelease
```

> `GOFLAGS=-ldflags=-checklinkname=0` é aplicado pelo script: o `gomobile` atual ainda referencia
> `net.zoneCache` (anet), que o Go 1.25+ rejeita no linker. `android/app/libs/*.aar` e
> `android/app/src/main/jniLibs/` são **gitignored** (artefatos de build).

## Arquitetura

- **Go (`engine/engine.go`)** — `anacrolix/torrent` com storage em disco:
  - `Start(cacheDir, port, maxCacheBytes)`, `Stop()`, `Port()`
  - `Add(infoHash|magnet)` (45 s para metadados), `Status(key)` (peers, velocidade, progresso)
  - `StreamURL(key, fileIdx)` e `FilesJSON(key)` (season packs)
  - servidor HTTP loopback com **Range** (`http.ServeContent`) e *readahead* de 24 MB
  - **cache circular**: poda por LRU quando passa de `maxCacheBytes` (padrão 3 GB)
- **Kotlin (`TorrentBridge.kt`)** — fachada por **reflexão** (o app compila com e sem o AAR).
- **API local** — mesmos contratos do servidor no PC:
  - `POST /api/addons/torrent-prepare` → `{ key, streamUrl, files }`
  - `GET /api/addons/torrent-stream?infoHash&fileIdx` → `302` para o loopback do motor (Range preservado)
  - `GET /api/addons/torrent-status?infoHash` → `numPeers`, `downloadSpeed`, `progress`, bytes
  - `GET /api/addons/torrent-info?infoHash` → arquivos do pack
- Streams de addons com `infoHash` passam a ser oferecidos no modo local quando o motor está ativo.

## Status de validação

| Item | Resultado |
| --- | --- |
| `go build` / `go vet` do motor | ✅ |
| `gomobile bind` (arm64 + amd64) | ✅ AAR gerado; `libgojni.so` presente nas duas ABIs |
| Carga da lib nativa + `Engine.start` no AVD | ✅ `capabilities.torrent = true` (porta loopback ativa) |
| Sessão P2P completa (metadados + peers + streaming) | ⚠️ **não validada nesta máquina**: o AVD `Medium_Phone_API_37.0` reinicia com o motor ativo (memória/instabilidade do emulador). Precisa de aparelho **arm64** em Wi-Fi para fechar a verificação (`Rule 1.7`). |

Por isso a release padrão continua **lite**; o build **full** fica disponível para quem quiser
testar/validar em aparelho real — quando validado, vira uma variante oficial da Savano Store.
