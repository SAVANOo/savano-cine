# Auditoria & Curadoria de Addons Stremio — Savano Cine

Este documento registra os testes práticos realizados manualmente em **27 addons** (26 instalados/avaliados no banco + `FastCine` avaliado como candidato), detalhando os **benefícios**, **métricas reais de resposta**, **motivos de escolha** dos 8 addons mantidos e **motivos de recusa/remoção** dos 19 addons descartados.

---

## Metodologia de Teste Prático

Cada addon foi testado diretamente via HTTP (com `User-Agent` de navegador moderno para evitar falsos bloqueios `403`) em:

1. **Manifesto (`/manifest.json`):** disponibilidade, recursos declarados (`catalog`, `meta`, `stream`, `subtitles`), tipos suportados e exigência de login/configuração externa (`configurationRequired`).
2. **4 Títulos de Referência (Streams):**
   - *Homem-Aranha: No Aranhaverso* (`movie/tt4633694`)
   - *A Origem* (`movie/tt1375666`)
   - *Duna: Parte Dois* (`movie/tt15239678`)
   - *Breaking Bad S01E01* (`series/tt0903747:1:1`) + *The Last of Us S01E01* (`series/tt3581920:1:1`) para validação adicional de séries.
3. **Alcançabilidade Real do Vídeo (`Range: bytes=0-511`):** verificação se o URL retornado entrega `200`/`206 Partial Content` e `Content-Type` válido (`video/mp4`, `application/vnd.apple.mpegurl`), sem redirecionar para páginas HTML ou paywalls.
4. **Catálogos e Legendas:** inspeção de amostras reais dos catálogos e busca de legendas PT-BR.

---

## 1. Os 8 Addons Aprovados e Mantidos

Estes 8 addons formam uma base enxuta, rápida, sem spam e com cobertura completa para **PT-BR Dublado/Legendado**, **4K/Global**, **Legendas**, **Animes** e **Catálogos**.

| Addon | Papel | Idioma | Latência Média | Status & Veredito |
| :--- | :--- | :--- | :--- | :--- |
| **FenixFlix** | Streams HTTP 4K/1080p + Catálogo PT-BR | `pt-br` | ~200ms (manifest), 0.4s–6.7s (stream) | **Principal fonte HTTP PT-BR** (requer `User-Agent` de navegador) |
| **King Cine** | Streams HTTP 1080p Dublado/Leg | `pt-br` | ~60ms–306ms | **Fonte HTTP PT-BR ultra-rápida** para filmes e séries populares |
| **Mico-Leão Dublado** | Torrents Dublado/Dual Áudio | `pt-br` | ~44ms–121ms | **Melhor fonte Torrent PT-BR** para filmes |
| **TorrentsDB** | Torrents Globais 4K/1080p/Séries | `multi` | ~224ms–330ms | **Melhor cobertura global** com muitos seeds (`👤`) e séries completas |
| **OpenSubtitles v3** | Legendas externas multi-idioma | `multi` | ~166ms | **Principal fonte de legendas PT-BR** (12+ legendas PT em filmes populares) |
| **Cinemeta** | Catálogo base e metadados IMDb | `multi` | ~509ms | **Esqueleto de metadados** (episódios, pôsteres, fallback) |
| **Streaming Catalogs** | Catálogos por streaming (Netflix, etc.) | `multi` | ~195ms | **Descoberta rápida** (97 itens em ~200ms, traduzidos para PT-BR pelo backend) |
| **Anime Kitsu** | Catálogo e metadados de animes | `multi` | ~301ms | **Cobertura dedicada de animes** (`kitsu:*`) |

### Detalhes Individuais dos Aprovados

1. **FenixFlix** (`https://fenixflix.fenixhub.online/manifest.json`)
   - **Benefícios:** Retorna streams HTTP diretos (`206 Partial Content`, `Accept-Ranges: bytes`, MP4 até 5.2 GB / 4K) 100% em PT-BR Dublado/Dual Áudio, além de catálogos nativos já em português (*Homem-Aranha: Um Novo Dia*, *A Odisseia*, *Esqueceram de Mim*). Nos testes entregou: Aranhaverso (`17` streams HTTP PT), A Origem (`10`), Duna 2 (`15`) e Breaking Bad (`2`).
   - **Motivo da escolha:** Maior acervo HTTP direto em português sem depender de seeds P2P.
   - **Cuidado aplicado:** Bloqueia chamadas sem `User-Agent` de navegador (`403`). O `stremio-addons.mjs` passou a enviar `User-Agent` Chrome em todas as requisições.

2. **King Cine** (`https://cf2d369ae40b-ivadz-piloto.baby-beamup.club/manifest.json`)
   - **Benefícios:** Extremamente rápido (`99ms–306ms` em filmes). Entregou `9/10` streams HTTP PT-BR em Aranhaverso, `7/8` em A Origem, `10/11` em Duna 2 e `6` em *The Last of Us S01E01*, servindo `video/mp4` real via proxy.
   - **Limitação conhecida:** Inclui 1 card informativo de Discord sem URL de vídeo (já filtrado pelo anti-spam do `stremio-addons.mjs`) e séries mais antigas podem ter menos cobertura.

3. **Mico-Leão Dublado** (`https://27a5b2bfe3c0-stremio-brazilian-addon.baby-beamup.club/manifest.json`)
   - **Benefícios:** Resposta em `44ms–121ms`. Entregou `12` torrents dublados/dual áudio para Aranhaverso e `2` para A Origem.
   - **Limitação conhecida:** Cobre apenas `movie` (já isolado pelo filtro `addon.types.includes(type)` para não ser consultado em séries).

4. **TorrentsDB** (`https://torrentsdb.com/manifest.json`)
   - **Benefícios:** Resposta consistente (`224ms–330ms`), alto volume de torrents com seeders (`50` em Aranhaverso, `117` em A Origem, `215` em Duna 2, `43` em Breaking Bad), ótimo para 4K/1080p em inglês + legenda PT-BR ou Dual Áudio.
   - **Cuidado aplicado:** Streams russos com tag `Dub + Original (Eng) + Sub (Rus Eng)` antes eram confundidos com PT-BR pelo regex `\bDUB\b`. Corrigido em `src/domain/streamLanguages.ts`.

5. **OpenSubtitles v3** (`https://opensubtitles-v3.strem.io/manifest.json`)
   - **Benefícios:** `95` legendas no teste (`12` em português/PT-BR) em `166ms`. Essencial para quem assiste áudio original em inglês via TorrentsDB.

6. **Cinemeta** (`https://v3-cinemeta.strem.io/manifest.json`)
   - **Benefícios:** Provedor padrão confiável de metadados, lista de episódios (`videos[]`) e IDs IMDb (`tt*`). Títulos e sinopses são traduzidos e cacheados em PT-BR pelo Savano Cine.

7. **Streaming Catalogs** (`https://7a82163c306e-stremio-netflix-catalog-addon.baby-beamup.club/manifest.json`)
   - **Benefícios:** Catálogo rico (`97` títulos em ~195ms) organizado por plataformas de streaming. Títulos traduzidos automaticamente para PT-BR via `stremio_title_cache`.

8. **Anime Kitsu** (`https://anime-kitsu.strem.fun/manifest.json`)
   - **Benefícios:** Catálogo e metadados dedicados para animes (`kitsu:*`), rápido (`~301ms`) e estável.

---

## 2. Os 19 Addons Recusados / Removidos

Todos os addons abaixo foram removidos do banco ativo e dos presets por apresentarem **falha técnica**, **conteúdo falso/errado**, **paywall/spam**, **timeout recorrente** ou **poluição de idioma**.

| Addon | Problema Concreto Observado | Motivo da Recusa |
| :--- | :--- | :--- |
| **Torrentio** | `ENOTFOUND` no DNS (`torrentio.strem.fun`) | Domínio inacessível/fora do ar; substituído pelo **TorrentsDB**. |
| **Iracemaflix** | `TimeoutError` (>8s) no manifesto e streams | Servidor offline no Beamup. |
| **ThePirateBay Catalog** | HTTP `500` em 4/4 buscas de stream; catálogo retorna `"No results returned"` | Quebrado no servidor remoto. |
| **Brazuca Torrents** | HTTP `429 Too Many Requests` em 4/4 testes | Rate-limit permanente no endpoint compartilhado do Beamup, impedindo qualquer uso prático. |
| **BeTor v3 Oficial** | `0` streams em 4/4 títulos testados (Aranhaverso, A Origem, Duna 2, Breaking Bad) | Base vazia/inativa nos testes. |
| **LegendasBR** | `0` legendas em 3/3 títulos testados (Aranhaverso, A Origem, Breaking Bad) | Endpoint responde `200` vazio; substituído pelo **OpenSubtitles v3**. |
| **BestCine** | `resources: []`, `configurationRequired: true` | Exige login com conta Google em domínio externo para gerar token pessoal. |
| **Nyaa Anime BR** | `resources: []`, `configurationRequired: true` | Exige `userToken` externo para funcionar. |
| **ZinTV BR** | Streams retornam apenas card de doação `💸 LivePix / APOIE O CANAL` (`0` reproduzíveis) | Spam sem mídia real nos títulos padrão; catálogo mistura aviso de doação com domínio público. |
| **Rede Canais TV** | HTTP `500` ao abrir catálogo | Addon `tv`-only instável quebrando no backend remoto. |
| **Estações de rádios - Brasil** | HTTP `500` no catálogo (`radiobr-nuvio.onrender.com`) | Apenas áudio/rádio e retornando erro 500. |
| **Archive.org** | Para *A Origem* (`tt1375666`), retornou um vídeo de **15 MB** intitulado `"Inception - Film Review"` | Traz reviews/clipes aleatórios do Internet Archive como se fossem o filme completo. |
| **Hyper** | Apenas `480P` em inglês + link de paywall `"✨ $3/Month • Go Premium"`, `0` fontes PT-BR | Baixa resolução + upsell pago sem conteúdo em português. |
| **Peerflix** | `0` fontes PT-BR em 51 streams (100% Espanhol/Castellano + Inglês) | Focado no mercado espanhol; poluía os resultados do usuário brasileiro. |
| **Absolute Cinema** | Timeout (>8.5s) em 3/4 títulos (Aranhaverso, A Origem, Breaking Bad); 55 catálogos pesados de anime chinês | Muito lento e instável, derrubando o tempo de resposta da busca. |
| **Kydra Web** | `TimeoutError` (>8s) já no `/manifest.json` em instância gratuita do Render | Cold-start/instabilidade severa no Render; removido para não travar a abertura de detalhes. |
| **VipTorrent** | Catálogos cheios de títulos em vietnamita/turco (*"Avengers: Ngày Tận Thế"*) e streams majoritariamente `🇬🇧`/multi sem vantagem sobre TorrentsDB | Polui o acervo/busca com idiomas não solicitados; o **TorrentsDB** já cobre torrents globais com menor ruído. |
| **TMDB Addon** | Endpoint configurado em `pt-BR` deu `TimeoutError` (>10s) tanto na busca quanto no catálogo popular | Instância pública lenta/sobrecarregada; substituído pela estratégia nativa de tradução + IMDb PT-BR. |
| **FastCine** | `TimeoutError` ao instalar manifesto e HTTP `429` ao tentar abrir o stream | Instável / bloqueando proxy de vídeo com `429`. |

---

## 3. Estratégia de Busca & Títulos em PT-BR

Como os catálogos públicos mais rápidos (`Cinemeta`, `Streaming Catalogs`) respondem em inglês e o `TMDB Addon` público sofre com timeouts em `pt-BR`, o Savano Cine implementa localização nativa no backend (`scripts/stremio-addons.mjs`):

1. **Busca em Português (`searchAddonFallback`):**
   - Consulta em paralelo o **IMDb Autosuggest** (que reconhece nativamente títulos oficiais brasileiros como *"A Origem"*, *"Poderoso Chefão"*, *"De Volta para o Futuro"*, *"Homem-Aranha"*, *"Vingadores Ultimato"*) e traduz termos/assuntos PT→EN para consultar o `Cinemeta` (ex.: *"viagem no tempo"* -> *"time travel"*).
2. **Tradução e Cache Persistente de Títulos (`stremio_title_cache`):**
   - Títulos vindos de catálogos em inglês (`Cinemeta`, `Streaming Catalogs`) são traduzidos em lote (`1` requisição por página de catálogo) e salvos permanentemente no SQLite (`stremio_title_cache`, TTL 30 dias), mantendo `originalName` internamente para que buscas em português **ou** inglês sempre encontrem o título.
3. **Me Surpreenda (`scripts/discover-surprise.mjs`):**
   - Corrigido o bug que lia `addon.manifest?.catalogs` (vazio) em vez de `addon.catalogs`, priorizando catálogos PT-BR (`FenixFlix`) + `Streaming Catalogs` + `Cinemeta` com todos os títulos localizados para PT-BR.

---

## Recomendações de Manutenção

- Sempre que adicionar um novo addon pela aba **Addons (Stremio)**, configure o seletor de **Idioma da fonte** (`PT-BR`, `Multi`, `Inglês`, `Espanhol`) no card do addon.
- Se um addon começar a retornar `429`, `500` ou timeouts recorrentes, o badge de saúde do painel sinalizará **Lento** ou **Instável** — recomenda-se pausá-lo ou removê-lo para manter a busca abaixo de 2 segundos.
