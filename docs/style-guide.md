# Style Guide — Savano Cine (`Rule 3.12` & `Rule 8.0`)

Documento oficial do sistema visual aprovado em [design-preview.html](file:///C:/Users/savio/Desktop/Geral/Estudos%20Sávio/Projetos%20de%20programação/savano-cine/docs/design-preview.html).

---

## 1. Tipografia Aprovada (Auto-hospedada)

- **Display / Títulos (`--sc-font-display`):** `Space Grotesk` (`500`, `600`, `700`) auto-hospedada em `public/fonts/space-grotesk-*.woff2` (licença **SIL OFL 1.1**).
- **Corpo / UI (`--sc-font-sans`):** `Plus Jakarta Sans` (`400`, `500`, `600`, `700`) auto-hospedada em `public/fonts/plus-jakarta-sans-*.woff2` (licença **SIL OFL 1.1**).
- **Métricas / Timers / Latências (`--sc-font-mono`):** `JetBrains Mono` (`500`, `600`) auto-hospedada em `public/fonts/jetbrains-mono-*.woff2` (licença **SIL OFL 1.1**) com `font-variant-numeric: tabular-nums`.
- **Carregamento offline:** `src/styles/fonts.css` declara `@font-face` com `font-display: swap` e `index.html` faz `preload` dos pesos principais (`plus-jakarta-sans-400.woff2` e `space-grotesk-700.woff2`) sem nenhuma dependência de CDN externo.
- **Regra numérica:** todo contador, nota, duração, progresso `%`, timer de player e latência P95 deve aplicar `tabular-nums`.

---

## 2. Paletas Preservadas & Tokens Semânticos

### Noir Âmbar (Padrão)
- `--sc-bg-canvas`: `#090a0d`
- `--sc-bg-elevated`: `#12141a`
- `--sc-bg-surface`: `#15181e`
- `--sc-bg-surface-hover`: `#1d212b`
- `--sc-text-primary`: `#fafaf9`
- `--sc-text-secondary`: `#b8b5b0`
- `--sc-text-muted`: `#8a8680`
- `--sc-accent`: `#f59e0b` · `--sc-accent-hover`: `#fbbf24` · `--sc-accent-ink`: `#090a0d` (contraste `9.7:1` WCAG AA/AAA)
- `--sc-gold`: `#f43f5e` · `--sc-success`: `#22c55e`

### Claro (`[data-theme="light"]`)
- `--sc-bg-canvas`: `#f3f4f8`
- `--sc-bg-elevated`: `#ffffff`
- `--sc-bg-surface`: `#e7eaf2`
- `--sc-bg-surface-hover`: `#dce1ec`
- `--sc-text-primary`: `#11131a`
- `--sc-text-secondary`: `#434a5c`
- `--sc-text-muted`: `#666e82`
- `--sc-accent`: `#d97706` · `--sc-accent-hover`: `#b45309` · `--sc-accent-ink`: `#090a0d` (contraste `6.8:1` WCAG AA)

### Momolada (`[data-theme="momolada"]` — exclusivo perfil Convidado/Família)
- `--sc-bg-canvas`: `#ffeaf4`
- `--sc-bg-elevated`: `#fff6fb`
- `--sc-bg-surface`: `#ffd6ea`
- `--sc-bg-surface-hover`: `#ffc2e0`
- `--sc-text-primary`: `#3d0c27`
- `--sc-text-secondary`: `#74264f`
- `--sc-text-muted`: `#9e4d78`
- `--sc-accent`: `#e11d74` · `--sc-accent-hover`: `#be185d` · `--sc-accent-ink`: `#ffffff` (contraste `4.75:1` WCAG AA)

> **Regra de Ouro de Temas:** é proibido usar `text-white`, `bg-black/*`, `bg-neutral-*` ou `border-white/*` fora de superfícies explicitamente marcadas com `data-dark-surface="true"` (ex.: backdrop do Hero ou Player fullscreen).

---

## 3. Geometria Concêntrica & Acessibilidade (`Rule 5.4` & `Rule 8.3`)

- **Raios concêntricos:** `radiusExterno = radiusInterno + padding` (ex.: card `16px` com `8px` de padding usa pôster interno de `8px`; container `20px` com `10px` de padding usa bloco interno de `10px`).
- **Escala de raios:** `--sc-radius-sm: 6px`, `--sc-radius-md: 10px`, `--sc-radius-lg: 16px`, `--sc-radius-xl: 20px`.
- **Alvos de toque/clique:** mínimo `44x44px` em mobile/touch (e `>= 48px` no `RemoteControlView`).
- **Foco e teclado:** anel `:focus-visible` único e nítido; navegação completa por `Tab`, `Enter`, `Escape` e setas; suporte a `[data-tv="true"]`.

---

## 4. Assinatura da Marca & Lista Anti-AI-Slop (`Rule 5.8` & `Rule 8.3`)

- **Loading único:** `SavanoLoader` com `SavanoLogo` animado (desenho de traço `sc-snake-crawl`), **sem** `animate-ping` e **sem** `animate-spin` genérico em botões/painéis.
- **Proibido em toda a UI:**
  1. Emojis em abas, botões, chips ou filtros (substituir por SVGs modelados e movimento tátil).
  2. Gradientes roxos/violetas gratuitos.
  3. Grids simétricos de 3 cards iguais para KPIs/recursos.
  4. *Eyebrows* em caixa alta acima de todo título sem necessidade real.
  5. Ícones pulsantes, brilho neon, spam de ícones Lucide e textos hardcoded escuros.

---

## 5. Hierarquia de CTA, Rodapé Funcional & Microinterações (`Rule 8.5`)

- **Sistema de CTA (`src/components/ui/Button.tsx`):**
  - `primary` (`--sc-accent` / `--sc-accent-ink`) ou `light` (em superfícies escuras de Hero) para a ação principal única da tela (`Assistir`, `Entrar`).
  - `secondary` e `ghost` para ações complementares (`Minha lista` com `aria-pressed`, `Mais informações`).
  - Transições restritas a `transform`, `background-color`, `border-color`, `color`, `opacity` (`150ms`, `cubic-bezier(.2,.8,.2,1)`), `active:scale-[0.98]` e `motion-reduce:transition-none`.
- **Rodapé Funcional (`src/components/layout/AppFooter.tsx`):** versão do app (`__APP_VERSION__`), contagem real de fontes online (`online/total`) e atalhos de teclado verificados (`/`, `Ctrl K`, `F`).
- **Abertura Cinematográfica (`ProfileGate.tsx` & `src/index.css`):** facho de luz CSS puro (`.sc-cinema-beam`) usando apenas `transform` e `opacity`, desabilitado automaticamente em `prefers-reduced-motion: reduce`.
