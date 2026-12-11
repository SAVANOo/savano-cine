---
name: cinema-motion-system
description: Gramática proprietária de movimento, física de molas, Ambilight seguro, micro-áudio tátil e materialidade 35mm do Savano Cine ("Cabine 35mm Savano").
---

# Cinema Motion System — Savano Cine

Use esta skill sempre que implementar ou revisar animações, transições, halos de cor e microinterações no Savano Cine.

## 1. Presets de Mola (`src/domain/motionPresets.ts`)
- **`SPRING_TACTILE`** (`stiffness: 420, damping: 32, mass: 0.8`): botões, cartuchos de tema, pílulas `layoutId`, menus de contexto e tilt 3D.
- **`SPRING_CINEMATIC`** (`stiffness: 240, damping: 28, mass: 1`): transições de cards no baralho, entrada do Hero, modais e painéis da Cabine.
- **`SPRING_HEAVY`** (`stiffness: 170, damping: 22, mass: 1.2`): miniplayer magnético, aberturas de palco e movimentos de câmera/parallax.
- **`EASE_CINEMA`** (`[0.22, 1, 0.36, 1]`): curvas CSS/Motion sem rebote para fades de backdrop e progressos lineares.

## 2. Ambilight Seguro nos 3 Temas (`src/domain/ambientColor.ts`)
- Extrair cor dominante via Canvas `16x16` com `crossOrigin="anonymous"`, cache em memória e `try/catch` silencioso para CORS.
- Aplicar a cor extraída apenas em halos radiais de baixa opacidade (`0.14`–`0.28`) atrás de superfícies `[data-dark-surface="true"]` ou em blur difuso de fundo.
- Nunca usar a cor extraída diretamente como cor de texto ou fundo sólido de botões; garantir contraste WCAG AA (`>= 4.5:1`) em *Noir Âmbar*, *Claro* e *Momolada*.

## 3. Micro-Áudio Tátil (`src/domain/soundFx.ts`)
- Sintetizar efeitos curtos exclusivamente via **Web Audio API** (zero arquivos MP3/WAV no bundle).
- Todo som deve respeitar `isSoundEnabled()` (`localStorage`) e `prefers-reduced-motion`.
- Envolver toda criação/uso de `AudioContext` em `try/catch` silencioso para nunca quebrar em headless browsers ou antes de gesto do usuário.

## 4. Materialidade 35mm & Regras Anti-AI-Slop (`Rule 8.3` & `Rule 3.5`)
- Granulação sutil (`sc-film-grain`) com `pointer-events: none`, opacidade `<= 0.025` no tema escuro e `<= 0.012` nos temas claros.
- **Zero** gradientes roxos gratuitos, **zero** emojis em botões/abas, **zero** `animate-ping`/`animate-pulse` decorativos, **zero** `animate-spin` genérico em botões.
- **Identidade Limpa (`Rule 3.5`):** nunca citar marcas de concorrentes em código, comentários ou documentação.
- Sempre envolver a raiz com `<MotionConfig reducedMotion="user">` e desabilitar tilt 3D em dispositivos touch (`pointer: coarse`).
