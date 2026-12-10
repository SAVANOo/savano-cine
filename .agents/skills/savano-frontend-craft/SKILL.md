---
name: savano-frontend-craft
description: Sistema completo de UI/UX em 4 fases para entregar interfaces com acabamento manual e zero visual genérico de IA (Rule 8.0): extração de DNA visual, blocos reais de componentes, engenharia de design, lista de proibições anti-AI-slop e ciclo de refinamento em navegador real.
---

# Savano Frontend Craft Skill

Use esta skill sempre que for criar novas interfaces, landing pages, dashboards, extensões ou realizar redesigns/revisões visuais (`Rule 8.0` e `Rule 3.12`).

**Princípio central:** Nunca peça ao agente que invente senso estético a partir de uma tela em branco. Bom frontend nasce de **referências reais + código real de componentes + regras rígidas contra lixo de IA + ciclo de refinamento no navegador**.

---

## Fase 1 — Extrair o DNA Visual (Antes de Codar)

Antes de escrever componentes, defina a direção visual com base em referências concretas e consolide em `docs/design-preview.html` (`Rule 3.12`) e `docs/style-guide.md`:

- **Fontes de referência:**
  - `inspora.design` — sites, logotipos e ícones de aplicativos selecionados.
  - `uizze.com` — referências de aplicativos reais, fontes e ícones curados para agentes de programação.
- **Extração de referência:**
  - Inspirado na skill `extract-taste` (`@Ibelick`): ao receber uma URL ou screenshot de referência, extraia e documente em tela interativa local (`docs/design-preview.html`) a escala tipográfica, família de fontes, tokens de cor/superfície, espaçamento, estrutura de layout, estados dos componentes e curvas de animação antes de codar a aplicação.

---

## Fase 2 — Construir com Blocos Reais de Componentes

Quando o agente trabalha sobre código real de componentes, editar e integrar ao design system torna-se determinístico:

- **Base estrutural limpa:** `shadcn/ui` (primitivos acessíveis, variantes via CVA, tokens CSS).
- **Blocos modernos de UI:** `beautifului.dev`, `beui.dev`, `rareui.com`.
- **Dashboards e visualização de dados:** `paneloui.com` (componentes, páginas e gráficos em React + Tailwind).
- **Telas de produto IA / SaaS:** `affectui.com` (telas React prontas para adaptação).
- **Microinterações e movimento:** `transitions.dev` (transições, spring physics e feedback tátil).

**Regra prática:** Adapte os blocos escolhidos aos tokens do projeto (`docs/style-guide.md`) em vez de misturar estilos incompatíveis.

---

## Fase 3 — Engenharia de Design & Lista Rígida Anti-AI-Slop

### Referências de Engenharia de Design & Acessibilidade
- **Direção de arte e verificação visual:** padrões inspirados em `taste-skill` (`@LexnLin`) e `impeccable` (`@pbakaus`).
- **Acabamento geométrico e óptico (`make-interfaces-feel-better` / `@jakubkrehel`):**
  - **Raios concêntricos:** `radiusExterno = radiusInterno + padding` (evite cantos internos e externos com o mesmo raio quando aninhados).
  - **Alinhamento óptico:** ajuste ícones assimétricos (ex.: play triangles, setas) visualmente em vez de confiar só no bounding box.
  - **Números tabulares:** aplique `font-variant-numeric: tabular-nums` em contadores, tabelas, preços, timers e métricas para evitar trepidação.
- **Animação e microinterações (`@emilkowalski`):**
  - Prefira `transform` e `opacity` (GPU-composited); evite animar `width`/`height`/`top`/`left`.
  - Respeite `prefers-reduced-motion`.
  - Use a assinatura animada da marca (`Rule 5.8`) em splashes e estados de loading/reconexão em vez de spinners genéricos.
- **Acessibilidade e teclado (`web-interface-guidelines` / `@vercel` & `Rule 5.4`):**
  - Contraste mínimo WCAG AA (`4.5:1`).
  - Navegação completa por teclado (`Tab`, `Enter`, `Escape`, setas em menus/listas).
  - Anéis de foco (`focus-visible`) nítidos e consistentes.
  - Áreas de toque/clique mínimas adequadas (`>= 44x44px` em mobile / alvos confortáveis em desktop).

### Lista Rígida de Proibições (Anti-AI-Slop — `@hewarsaber`)
Rejeite e remova imediatamente qualquer ocorrência destes padrões na UI:
1. Gradientes roxos/violetas gratuitos de fundo ou texto.
2. Grade simétrica clichê de **3 cards de recursos** iguais lado a lado.
3. Texto de rótulo/eyebrow em caixa alta acima de todo título sem necessidade real.
4. Ícones pulsantes (`animate-pulse` decorativo) ou indicadores falsos de "ao vivo".
5. Textos com brilho/glow neon.
6. Emojis usados como ícones de interface, abas, botões ou títulos (`Rule 3.12`).
7. Spam de ícones Lucide decorativos em cada item, parágrafo ou card.
8. Dashboards falsos/mockados genéricos na seção hero que não representam o produto real.
9. Paredes de texto sem hierarquia visual ou escaneabilidade.
10. Nomes fictícios clichês de IA em exemplos/depoimentos (como *Sarah Chen*, *Marcus Chen*, *Elena Vance*, *Acme Corp*).

---

## Fase 4 — Teste sob Pressão & Refinamento em Navegador Real

Antes de concluir qualquer entrega de frontend (`Rule 5.6` e `Rule 8.4`), execute o ciclo de 5 etapas (inspirado em `aiforui.dev/polish` / `@emilkowalski`):

1. **Quebrar com dados extremos:** Teste títulos muito longos, nomes sem espaços, listas vazias (`empty state`), 1 item vs. 100+ itens, valores numéricos `0`, negativos e muito altos (`overflow`, `truncate`, `line-clamp`).
2. **Eliminar saltos de layout (CLS):** Garanta dimensões reservadas para imagens, skeletons proporcionais (`Rule 5.7`), carregamento de fontes sem flash disruptivo e ausência de deslocamento quando dados assíncronos chegam.
3. **Avaliar a experiência mobile:** Inspecione em viewports estreitos (ex.: `375x812`), verifique scroll horizontal indesejado, áreas de toque e comportamento de teclado/modais.
4. **Revisar animações:** Verifique se transições têm duração curta (`150ms–300ms` para UI), easing natural e não bloqueiam cliques rápidos.
5. **Corrigir arestas ásperas com screenshots reais:** Abra a aplicação em navegador real, capture screenshots de **cada estado** (inicial, carregando, vazio, erro, preenchido, hover/focus, mobile) e corrija todas as falhas visuais antes de abrir PR ou publicar.
