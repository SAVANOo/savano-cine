# Mapeamento Exploratório Exaustivo — Savano Cine

Data do levantamento: 2026-11-22  
Objetivo: Consolidar achados técnicos reais da base de código e referências de mercado (OWASP, WCAG 2.2, 10-Foot TV UI, Jellyfin/Plex/Stremio) para orientar os próximos ciclos de evolução.

> **Status (2026-12-13):** os itens das §1–§5 foram absorvidos pelos ciclos 2–7 e estão entregues
> ou cobertos por cartões concluídos: `CINE_DB_PATH` existe (`api-server.mjs:129`), os proxies usam
> `fetchSafeWithRedirects` com validação por hop (`scripts/security-url.mjs`) e o CORS reflete apenas
> a `Origin` permitida. A §9 (Ciclo 7 — mobile sem PC) foi entregue no PR #67; o quadro
> [`docs/kanban.md`](kanban.md) não tem cartão acionável restante — só o bloqueio de validação
> P2P em aparelho arm64 permanece registrado.

---

## 1. Segurança (Hardening & Defesa em Profundidade)

| Item | Situação Atual Observada | Risco / Impacto | Ação Recomendada |
| --- | --- | --- | --- |
| **Redirect-SSRF em Proxies** | `scripts/api-server.mjs` (`http-proxy` L887, `subtitle-proxy`) usa `fetch(..., { redirect: 'follow' })` após validar apenas a URL inicial. | Um host externo pode responder `302 Location: http://127.0.0.1:4174/...` ou rede local, contornando `isPrivateHostname`. | Usar `redirect: 'manual'`, validar cada hop (`301/302/307/308`, máx. 5 hops) com `isPrivateHostname` + `net.BlockList`. |
| **DNS Rebinding em `isPrivateHostname`** | `isPrivateHostname` valida apenas a string do hostname (`localhost`, `192.168.*`), sem resolver DNS. | Domínio externo resolvendo para IP privado (`127.0.0.1` / `10.0.0.1`) passa na checagem. | Validar IP resolvido via `dns.lookup` contra `net.BlockList` (IPv4 + IPv6 mapeado `::ffff:`). |
| **CORS & Headers Defensivos** | `api-server.mjs:283` define `Access-Control-Allow-Origin: *` globalmente junto a endpoints que usam cookies (`sc_pin_ok`, `sc_profile_session`). | Superfície desnecessária se exposto via túnel público. | Refletir `Origin` apenas para allowlist (localhost / LAN / túnel ativo) e adicionar `X-Content-Type-Options: nosniff`, `Referrer-Policy: same-origin` e `X-Frame-Options: SAMEORIGIN`. |
| **Isolamento de Banco para Testes (`CINE_DB_PATH`)** | `api-server.mjs:51` e scripts apontam fixamente para `data/catalog.db`. | Testes ou scripts concorrentes escrevem no banco de produção local. | Suportar `process.env.CINE_DB_PATH` em `api-server.mjs` e nos scripts para rodar E2E em cópia temporária isolada. |

---

## 2. Acessibilidade (WCAG 2.2 & 10-Foot Smart TV UI)

| Item | Situação Atual Observada | Impacto | Ação Recomendada |
| --- | --- | --- | --- |
| **Focus Trap & ARIA em Modais** | `src/components/ui/Modal.tsx` tem `role="dialog"` e `aria-modal="true"`, mas não possui `aria-labelledby`, focus trap (`Tab`/`Shift+Tab`), `Escape` interno nem restauração de foco ao fechar. | Usuários de teclado/leitor de tela ou controle de TV escapam do modal para o fundo invisível. | Implementar focus trap, `aria-labelledby` ligado ao `<h2>`, fechamento por `Escape` e restauração de `document.activeElement` ao desmontar. |
| **Seekbar Semântica no Player** | `VideoPlayer.tsx` usa barra de progresso customizada sem `role="slider"`, `aria-valuemin`, `aria-valuemax` e `aria-valuenow`. | Leitores de tela (TalkBack/NVDA) não anunciam posição/duração nem permitem scrub acessível. | Adicionar `role="slider"`, atributos `aria-value*` e setas `ArrowLeft`/`ArrowRight` focáveis na timeline. |
| **Auto-Hide durante Foco por Teclado/TV** | Timer de `2800ms` oculta controles quando o mouse para, sem checar se o foco de teclado/D-pad está dentro dos controles. | Controles somem enquanto o usuário navega no Modo Smart TV. | Cancelar/pausar o timer sempre que `:focus-within` estiver ativo na barra de controles ou menus abertos. |
| **Ações ocultas apenas no `:hover`** | Botão `×` de remover em `AddonCarouselRow` usa `opacity-0 group-hover:opacity-100`. | Inacessível em dispositivos touch (celular/tablet) e navegação por foco. | Adicionar `group-focus-within:opacity-100` e visibilidade discreta em dispositivos touch (`pointer: coarse`), garantindo alvo mínimo `>= 24x24px` (WCAG 2.5.8). |

---

## 3. Design, UX & Arquitetura de Frontend

| Item | Situação Atual Observada | Ação Recomendada |
| --- | --- | --- |
| **Unificação de Fluxo Online (`AddonStreamModal.tsx`)** | `AddonStreamModal.tsx` (522 linhas) ainda é usado em `OnlineCatalogView.tsx:410` e `ShowDetailView.tsx:632`, duplicando lógica antiga sem `scoreAddonStream`, `http-proxy` ou paginação. | Direcionar esses dois pontos para `AddonDetailView` e remover `AddonStreamModal.tsx` (mantendo apenas o tipo `AddonMetaSummary` em `domain/`). |
| **Remover do *Continue assistindo (Local)*** | Apenas *Continue assistindo (Online)* possui botão `×` para remover títulos abandonados. | Adicionar `DELETE /api/progress` na API e botão `×` discreto nos cards de *Continue assistindo* local. |
| **Decomposição de Arquivos Grandes** | `VideoPlayer.tsx` (2030 linhas), `App.tsx` (1954 linhas) e `AddonDetailView.tsx` (1176 linhas) concentram muitos sub-componentes. | Extrair `useSearchHistory`, `useUrlNavigation`, `PlayerOptionsMenu`, `PlayerRemotePopover` e `StreamSourceList` para melhorar legibilidade e manutenção. |
| **Navegação por Teclado em Dropdowns** | Dropdown de histórico de busca (`#sc-search-input`) e menu *Opções* do player dependem de clique. | Suportar `ArrowDown`/`ArrowUp`/`Enter`/`Escape` no histórico de busca e nos popovers do player. |

---

## 4. Performance & Otimização

| Item | Situação Atual Observada | Ação Recomendada |
| --- | --- | --- |
| **ETag / `304 Not Modified` em `/api/catalog`** | `/api/catalog` envia todo o JSON a cada troca de perfil ou F5 (mesmo comprimido com gzip). | Gerar ETag por `(profileId, catalogVersion)` e responder `304 Not Modified` quando inalterado. |
| **Transcode com Aceleração por Hardware** | `ffmpeg` em `torrent-stream.mjs` e `api-server.mjs` usa transcode por CPU (`libx264 ultrafast`). | Detectar GPU (`h264_nvenc`, `h264_qsv`, `h264_amf`) no startup (`/api/player/capabilities`) e usar quando disponível com fallback automático para CPU. |
| **Cache em Disco / Proxy de Capas Externas** | Capas externas dos addons vêm direto de CDNs terceiros (alguns lentos ou instáveis no 4G). | Cache opcional leve em disco (`data/artwork/cache/`) com TTL e `Cache-Control: public, max-age=86400`. |
| **Trickplay / Sprites na Timeline Online** | Miniaturas da timeline existem para mídia local, mas não para streams HTTP/Torrent. | Gerar sprite/thumbnail sob demanda quando houver seek em stream HTTP estável. |

---

## 5. Features & Streaming

| Item | Descrição & Valor |
| --- | --- |
| **Integração Opcional com Debrid (Real-Debrid / TorBox / AllDebrid)** | Campo de API Token opcional no Admin/Addons: converte qualquer `infoHash` (inclusive 0 seeds ou 4K 50GB) em link HTTP CDN direto com início em `< 1s`. |
| **Auto-Skip de Abertura & Auto-Play Próximo Episódio** | Preferência por perfil para pular abertura automaticamente ou avançar para o próximo episódio sem clique. |
| **Botão "Reproduzir em App Externo" (VLC / MX Player)** | Link/intent `vlc://` ou `intent://` no player mobile/desktop para streams H.265/AC3 pesados sem transcode. |
| **Perfis com Preferência de Áudio/Legenda Persistida** | Configuração explícita por perfil (*Dublado primeiro* vs *Legendado original + 2ª legenda de estudo*). |

---

## 6. Ciclo 2 — Expansão de Experiência, Design Craft & Produto (2026-12-10)

### A. Descoberta & "Me Surpreenda"
- **Histórico de Sorteios na Sessão:** trilha visual dos últimos títulos sorteados na Roleta para comparar e voltar sem perder um achado ao clicar em "Girar de novo".
- **Ações Diretas nos Resultados:** botão **"Salvar na Minha Lista"** direto no card vencedor da Roleta e no campeão da Batalha 1v1.
- **Filtros Avançados em `GET /api/discover/surprise`:** suporte a **década/ano** (Anos 80/90, 2000s, Recentes), **duração máxima** (para sessões curtas `< 100 min`), **nota mínima** e exclusão de títulos já rejeitados na sessão.
- **Modo "Sessão em Grupo":** combinar preferências/temas de 2 perfis da casa para achar o meio-termo ideal para assistir juntos.

### B. Home, Catálogo & Navegação
- **Atalhos Rápidos de Contexto na Home:** chips discretos ("Para ver hoje", "Curtos", "Recém-adicionados", "Clássicos") sem sair da Home.
- **Sagas & Coleções Enriquecidas:** ordem cronológica automática dentro das sagas (*Homem-Aranha*, *Nárnia*, *Maze Runner*, etc.) com indicador visual de quantos filmes da saga já foram assistidos.
- **Comparador de Versões:** quando um filme tem múltiplas versões locais (`720p` / `1080p` / `4K` / Dublado / Legendado), exibir resumo claro de codec/idioma antes do play.

### C. Comunidade & Perfis
- **Ação Direta em Indicações (`SocialFeedView`):** botão **"+ Minha Lista"** e **"Assistir agora"** direto nos cards de *Indicados para você*.
- **Filtros no Diário da Comunidade:** alternar entre *Tudo*, *Minhas avaliações*, *Indicações para mim* e busca por título.
- **Estatísticas Visuais de Perfil:** gênero favorito, total de horas assistidas (`tabular-nums`) e últimas conquistas da casa.

### D. Player, Watch Party & Controle Remoto
- **Seek Direto no `RemoteControlView`:** exibir pôster do título em reprodução + slider de timeline interativa no celular (hoje apenas `±10s`) e seletor rápido de faixa de áudio/legenda pelo celular.
- **Watch Party Aprimorado:** reações rápidas sincronizadas, indicador de quem está na sala e envio de convite rápido entre perfis.
- **Player Audio/Legenda Inteligente:** pré-seleção automática por perfil (ex.: *sempre PT-BR dublado* para Kids/Convidado, *original + legenda PT-BR* para Admin).

### E. Arquitetura, Acessibilidade (`Rule 5.4` / `Rule 8.4`) & Android
- **Auditoria `@axe-core/playwright`:** suíte automatizada garantindo contraste WCAG AA (`>= 4.5:1`) e zero violações nos 3 temas (*Noir Âmbar*, *Claro*, *Momolada*) e em `375x812`.
- **Varredura Final de Cores Hardcoded & Monolitos:** eliminar as 6 ocorrências restantes em `App.tsx`, validar `AdminView` / `ShowDetailView` / `CatalogModals` no tema Claro/Momolada e extrair subcomponentes de `VideoPlayer.tsx`, `App.tsx`, `AddonDetailView.tsx` e `AdminView.tsx`.
- **Code-Splitting Vite:** configurar `manualChunks` em `vite.config.ts` para separar `hls.js` (`586 kB`) e reduzir o bundle inicial.
- **Mídia & Docs Atualizados:** regenerar screenshots oficiais (`docs/media/*.png` e `demo.webm`) refletindo a nova UI.
- **App Android (`Rule 1.0` / `Rule 2.0`):** atalho de reconexão rápida com último servidor conhecido, suporte a deep-link de Controle Remoto direto no app e publicação de nova release APK com os layouts Noir Âmbar atualizados.

## Ciclo 3 — Cache Multi-GB, Seek Instantâneo, Auditoria & Segregação de Fontes por Idioma (2026-12-10)

### 1. Por que o streaming comercial carrega a timeline inteira vs. P2P/Transcode
- **Streaming comercial (DASH/HLS segmentado):** o vídeo já está pré-segmentado em blocos independentes de ~2–6s com tabela de índices (CDN HTTP Range), permitindo pular para qualquer minuto sem baixar os blocos intermediários.
- **Torrent + Transcode sem índice:** o FFmpeg recebia `pipe:0` sem seekability e aplicava `-ss` após `-i`, obrigando decodificação sequencial a partir do byte 0. Além disso, o cache do torrent era apagado no `DELETE` ao fechar o player.
- **Solução implementada:**
  - Cache persistente em disco em `data/torrent-cache/` (limite configurável de 1–100 GB, padrão 15 GB, com eviction LRU e limpeza manual no Admin).
  - Priorização de início + últimos 2 MB (`moov` em MP4 e `Cues` em MKV) + servidor loopback HTTP Range (`127.0.0.1`) que serve diretamente do disco quando 100% em cache.
  - Fast input seeking (`-ss` antes de `-i`) tanto no torrent quanto em `/api/addons/http-transcode` (`-c:v copy` quando H.264) e commit-on-release na timeline do `VideoPlayer.tsx`.

### 2. Auditoria de Addons Stremio & Segregação de Idiomas
- **Diagnóstico:** `User-Agent` ausente causava HTTP `403` no **FenixFlix**; addons `tv`-only geravam HTTP `500` em consultas de filmes; `\bDUB\b` classificava torrents russos (`Dub + Original + Sub (Rus Eng)`) como `'🇧🇷 Dublado'`.
- **Expansão PT-BR verificada:** adicionados presets e suporte a **FenixFlix** (HTTP 206 4K/1080p PT-BR), **King Cine** (HTTP 206 1080p PT-BR), **Kydra Web** (HTTP 4K/1080p PT-BR), **FastCine** (HTTP PT-BR) e **VipTorrent**, além de segregação por idioma (`PT-BR Dublado`, `PT-BR + Leg`, `Inglês`, `Espanhol`, `Todas`) no `AddonDetailView`, `ProfileSettingsModal`, `StremioAddonsPanel` e `VideoPlayer`.

---

## Ciclo 4 — Identidade Cinematográfica "Cabine 35mm Savano" & Motion Craft (2026-12-11)

### 1. Diagnóstico das 4 Causas Raiz do Visual Estático
1. **Ausência de motor de física:** transições CSS simples (`duration-200`, `hover:scale-105`) sem *spring physics*, gestos com inércia ou transições de elemento compartilhado (`layoutId`).
2. **Silhueta de painel SaaS:** barra lateral fixa de `256px` competindo com o catálogo e prendendo o Hero em um card em vez de dominar a tela.
3. **Player genérico:** controles baseados em `<input type="range">` nativo e botões redondos idênticos, sem silhueta arquitetural proprietária.
4. **Descoberta em formato formulário:** *Me Surpreenda* com selects visíveis em destaque e modos sem profundidade 3D, chaveamento vivo ou recompensa tátil.

### 2. Arquitetura de Movimento & Materialidade
- **Dependências:** `motion`, `embla-carousel-react`, `@number-flow/react`, `cmdk`, `canvas-confetti` (com chunks dedicados em `vite.config.ts` e `<MotionConfig reducedMotion="user">` na raiz).
- **Utilitários próprios:** `src/domain/motionPresets.ts` (`SPRING_TACTILE`, `SPRING_CINEMATIC`, `SPRING_HEAVY`), `src/domain/ambientColor.ts` (extração Canvas `16x16` com cache e fallback seguro para *Ambilight*), `src/domain/soundFx.ts` (sintetizador Web Audio API 0 KB para *ticks* mecânicos de projetor 35mm, flip e fanfarra com toggle de mute).
- **Identidade "Cabine 35mm Savano":** Topbar flutuante translúcida + Menu de Cabine + `Ctrl+K` (`cmdk`), Hero *edge-to-edge* com Ken Burns + Ambilight, carrosséis Embla + cards 3D especulares, Player com timeline elástica (`CinemaScrubber`), dock flutuante (`CinemaDock`), intervalo editorial (`PauseIntermissionOverlay`), miniplayer magnético nos 4 cantos e *Me Surpreenda* em 4 modos (Projetor 35mm 3D, Baralho Magnético com flip 180°, Arena Eliminatória com bracket e Envelopes de Sessão Secreta).

---

## Ciclo 5 — App Android Autônomo (Zero Servidor no PC) em 2 Degraus

### 1. Objetivo & Restrições Técnicas
Permitir que o usuário utilize o app Android apenas configurando addons e/ou apontando uma pasta local do próprio aparelho, sem depender do servidor rodando no PC (mantendo conexão ao PC como modo híbrido opcional para acessar HDs externos).

### 2. Estratégia em 2 Degraus
| Degrau | Escopo Técnico | Esforço Estimado | Impacto no APK |
| --- | --- | --- | --- |
| **Degrau 1 — Autônomo Leve** | Frontend `dist/` embutido nos assets do APK + `SavanoCoreService` local em `127.0.0.1:4174` + SQLite on-device + Proxy HTTP sem CORS para addons HTTP/HLS + Pasta local do celular via Android SAF (`ACTION_OPEN_DOCUMENT_TREE`) + Player nativo `Media3/ExoPlayer` (decodificação hardware de `MKV`/`HEVC`/`AC3`/`EAC3`/legendas sem transcode FFmpeg) + Debrid opcional | ~1,5 a 2 semanas | ~20 MB |
| **Degrau 2 — Motor Torrent P2P On-Device** | Motor BitTorrent nativo em Go (`anacrolix/torrent` compilado para `arm64`) embarcado no `SavanoCoreService`, expondo `/api/addons/torrent-stream`, `/torrent-prepare` e `/torrent-status` com cache circular configurável (`2–4 GB`) | +1,5 a 2 semanas | ~50 MB |


---

## 7. Motor de Recomendação Personalizada Multi-Sinal + MMR (2026-12-11)
- **Vetor de Gosto do Perfil (`scripts/recommendations-engine.mjs`):** combina `ratings` (`>= 7` positivo, `<= 4` negativo), `watch_progress` com decaimento temporal exponencial (30 dias), `watchlist` e indicações recebidas na Comunidade (`+8`), calculando similaridade cosseno em gêneros (peso 3), década (peso 1) e tokens de sinopse (peso 0.5).
- **Diversidade MMR (`λ = 0.62`):** evita fileiras repetitivas da mesma franquia/gênero e equilibra Acervo Local (com selo `HardDrive` de disponibilidade local) e catálogos Online do Cinemeta/Addons PT-BR em uma única fila fixa logo após *Em alta*.


---

## 8. Frente Frontend Craft — Referências de Acabamento (2026-12-11)

Referências a incorporar (`Rule 8.5` do playbook): `motionsites.ai` / MotionSites Studio (movimento cinematográfico), `cta.gallery` (CTAs), `fontshare.com` (tipografia), `footer.design` (rodapé), `60fps.design` (microinterações).

| Achado no código | Situação | Oportunidade |
| --- | --- | --- |
| `index.html` carrega `Outfit`, `Instrument Sans` e `JetBrains Mono` via `fonts.googleapis.com` | Dependência externa em runtime; incompatível com o APK autônomo offline (Ciclo 5) | Auto-hospedar `woff2` (candidatas Fontshare em `public/fonts/`, comparadas em `docs/design-preview.html` §6.1) |
| Não há `<footer>` em `src/components` | Fim de página sem fechamento | Rodapé funcional: versão, status de addons/servidor, atalhos |
| CTAs (`Assistir`, `Minha lista`, `Entrar`) estilizados por componente | Sem hierarquia única | Sistema de CTA em `components/ui` |
| Hover/press em `Cards`, `HeroCarousel`, `CinemaDock` | Sem auditoria de timing/easing | Catálogo guiado por `60fps.design` |
| Seleção de perfil / hero | Sem abertura cinematográfica | Protótipo leve em CSS; WebGL só se o orçamento em TV permitir |

**Riscos:** performance em Android TV, `prefers-reduced-motion`, licença das fontes (SIL OFL 1.1 registrada em `docs/style-guide.md`), prompt injection em prompts de terceiros, vazamento de dados para editores online. Cartões `FC-1…FC-7` em `docs/kanban.md`.

### Auditoria de Microinterações (`FC-3` · ref. `60fps.design`)

| Componente | Padrão Atual Observado | Alvo / Ação |
| --- | --- | --- |
| `Button.tsx` | `transition-[transform,background-color,border-color,color,opacity] duration-150 ease-[cubic-bezier(.2,.8,.2,1)] active:scale-[0.98] motion-reduce:transition-none` | Conforme (`150ms`, GPU-composited) |
| `MediaCard.tsx` | `SPRING_TACTILE` (`motion`) para lift/tilt + menu contextual via `Escape` | Conforme (`transform`/`opacity`) |
| `HeroCarousel.tsx` | `SPRING_CINEMATIC` + indicador de progresso via `scaleX` com `transformOrigin: 'left'`; pills usam `w-8`/`w-2.5` (`transition-all`) | Manter `scaleX` na barra ativa; evitar `transition-all` em futuras revisões de pills |
| `CinemaDock.tsx` | `SPRING_TACTILE` nos botões de transporte e slider 0–300% | Conforme (`transform`/`opacity`) |
| `PlayerTrackMenu.tsx` | Popover duas colunas com toggle direto sem animação bloqueante | Conforme (`<= 200ms`) |
| `Sidebar.tsx` | `SPRING_TACTILE` nas abas + `transition-all duration-300` no header sticky | Manter `SPRING_TACTILE`; restringir `transition-all` para `transition-colors` em futuras refatorações |
| `ProfileGate.tsx` | `STAGGER_CONTAINER` / `SPRING_TACTILE` + `.sc-cinema-beam` (`transform`/`opacity`) | Conforme e protegido por `prefers-reduced-motion` |

---

## 9. Ciclo 7 — Experiência Mobile "Sem PC" (2026-12-13, `Rule 3.1`)

**Origem:** uso real do APK no celular (sem PC). Diagnóstico completo em
[`docs/experiencia-mobile-sem-pc.md`](experiencia-mobile-sem-pc.md).

### 9.1 Achados que justificam o ciclo

| Achado | Evidência | Impacto |
| --- | --- | --- |
| Roteiro desktop-first (tecla `C`, `.env`, `Ctrl+K`) | `UnlockGuideModal.tsx:82-158`, `AppFooter.tsx:35-38`, `OnboardingTour.tsx:17,24` | Usuário mobile não consegue concluir os passos |
| Chaves opcionais só via `.env` | `UnlockGuideModal.tsx:16-19,124-140`; sem endpoint/UI de configuração | Recurso inacessível no APK |
| PT-BR derruba o painel e "Recarregar" faz loop | `StremioAddonsPanel.tsx` sem normalização defensiva; `ErrorBoundary.tsx:19-35` só recarrega | Abandono no meio da configuração |
| Catálogo aparece sem fonte | `public/addons-referencia.json` só tem metadados/legendas; `AddonDetailView.tsx:1103`; `LocalServer.kt:776` descarta torrent no APK lite | Expectativa quebrada: "não acha fontes" |
| Roteiro sem checkpoints | `UnlockGuideModal` só mostra contagem de addons; nenhum estado de etapa | Retrabalho e sensação de progresso zero |
| Senha de perfil decorativa no modo local | `LocalStore.kt:20-38` sem coluna de senha; `/api/profiles` ignora `password`; `unlock` sempre `ok` | Segurança falsa; PIN `4321` no lugar errado |
| Métricas mobile descartadas | `LocalServer.kt:169` responde `ok` sem persistir; painel só no Admin do PC | Impossível entender a jornada real |
| Seletor SAF sem explicação | `MainActivity.kt:81-96`; botão único em `App.tsx:1885-1892` | Passo "galeria → Concluir" confuso |
| Entrada PC-first | `ConnectActivity.kt:143` (IP fixo) e layout com servidor em destaque | O app parece exigir PC |

### 9.2 Decisões de produto

1. **Local-first:** celular é o caminho principal; PC/túnel é "Avançado".
2. **Roteiro com checkpoints calculados do estado** (addons de metadados, fonte de vídeo,
   pasta/galeria, chaves, proteção do perfil), com etapa concluída em verde e abertura na
   primeira pendente.
3. **BYOK in-app mascarado/criptografado** (sem `.env` no mobile), com status e teste de chave.
4. **Separar catálogo de fonte:** badge "sem fonte", CTA para instalar fonte HTTP (curadoria
   pessoal, respeitando `docs/addons-politica.md`) e aviso de torrent no APK lite.
5. **Senha de perfil real** (hash + migração local) e **PIN `4321` opcional** (só para túnel).
6. **Diagnóstico embutido:** telemetria/erros no SQLite on-device + exportar/compartilhar,
   com opt-in para envio remoto.
7. **SAF humanizado:** pré-explicador do seletor Android, MediaStore como caminho primário e
   estado de sucesso com trocar/remover pasta.

### 9.3 Cartões

`MC-01…MC-12` em [`docs/kanban.md`](kanban.md) (P0: MC-01 a MC-06; P1: MC-07 a MC-10;
P2: MC-11 e MC-12).

### 9.4 Auditoria proativa (além dos sintomas)

A varredura adicional encontrou bugs de paridade no modo local, riscos de segurança
(servidor local exposto na rede, bridge JS em modo remoto, sessão de perfil forjável) e
dívidas de engenharia. Detalhes e evidências em
[`docs/experiencia-mobile-sem-pc.md`](experiencia-mobile-sem-pc.md) §7; cartões `MC-13…MC-30`
no mesmo quadro.
