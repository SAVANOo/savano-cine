# Frontend Design, Anti-AI-Slop & Polish

**Escopo:** Interfaces web, extensões e telas/previews HTML de todos os repositórios do ecossistema Savano.

> **Skill sob demanda:** Ao iniciar novas telas, redesigns ou revisões de UI/UX, carregue `savano-frontend-craft` (`.claude/skills/savano-frontend-craft/` ou `.agents/skills/savano-frontend-craft/`) para o catálogo completo de referências, bibliotecas e checklists detalhados (`Rule 0.5`).

## Rule 8.0 — Sistema de UI/UX em 4 Fases

- **Rule 8.1 — Fase 1: Extrair DNA Visual Antes de Codar:** Nunca partir de uma tela em branco nem pedir ao agente que invente senso estético do zero. Antes de implementar UI, extrair tipografia, paleta, hierarquia de layout, componentes e animações de referências reais (`inspora.design`, `uizze.com`, skill `extract-taste`) e validar variantes no navegador via `docs/design-preview.html` (`Rule 3.12`).
- **Rule 8.2 — Fase 2: Construir com Blocos Reais de Componentes:** Priorizar código real e composto de bibliotecas e blocos modernos (`shadcn/ui`, `beautifului.dev`, `beui.dev`, `rareui.com`, `paneloui.com`, `affectui.com`, `transitions.dev`) integrados aos tokens do projeto, evitando gerar CSS/markup ad-hoc frágil do zero.
- **Rule 8.3 — Fase 3: Proibição de Lixo de IA (AI Slop) & Engenharia de Design:**
  - **Proibido na UI:** gradientes roxos gratuitos, grade simétrica clichê de 3 cards de recursos, eyebrow/rótulo acima de todo título, ícones pulsantes, texto com brilho/glow, emojis em botões/abas/títulos, spam de ícones Lucide decorativos, dashboards falsos na seção hero, paredes de texto e nomes fictícios clichês (ex.: *Sarah Chen*, *Marcus Chen*).
  - **Obrigatório na engenharia de interface:** raios concêntricos (`border-radius` externo = interno + padding), alinhamento óptico, `tabular-nums` para números/métricas, navegação completa por teclado, anéis de foco visíveis e áreas de toque/clique adequadas (`Rule 5.4`).
- **Rule 8.4 — Fase 4: Teste sob Pressão & Refinamento em Navegador Real:** Antes de mover qualquer cartão de UI para concluído (`Rule 5.6`), executar o ciclo de refinamento em navegador real: (1) quebrar a UI com dados extremos (textos longos, vazios, números altos), (2) eliminar saltos de layout (CLS) no carregamento, (3) avaliar no viewport mobile, (4) revisar timing e fluidez das animações e (5) capturar screenshots de cada estado para corrigir falhas visuais.
