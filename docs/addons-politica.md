# Política de Addons — Savano Cine

Este documento define o que o projeto **distribui** e o que fica **sob responsabilidade de quem instala**. Ele existe para manter o Savano Cine como um aplicativo pessoal de catálogo/player, e não como um distribuidor de conteúdo.

## 1. O que o projeto distribui

- O **aplicativo** (frontend, servidor local e APK) e seus **componentes técnicos**: catálogo local do usuário, player, legendas, recomendações, acessibilidade.
- Uma **lista de referência de addons de metadados e legendas** (`public/addons-referencia.json`): Cinemeta, OpenSubtitles v3, Streaming Catalogs e Anime Kitsu.
  - Esses addons fornecem **catálogo/sinopse** e **legendas** — não entregam arquivos de vídeo protegidos.

## 2. O que o projeto NÃO distribui

- **Nenhum addon de fonte de vídeo** (stream/torrent) na lista de referência versionada.
- **Nenhum link de conteúdo**, torrent, chave ou credencial de terceiros.
- **Nenhuma lista de referência pessoal**: arquivos em `data/` são ignorados pelo git.

## 3. Listas pessoais (não distribuídas)

Quem administra uma instalação pode manter a própria curadoria em:

```
data/addons-referencia.local.json
```

- `data/` está no `.gitignore` → **não vai para o repositório nem para release**.
- Entradas pessoais são somadas à lista pública, sem substituir os padrões.
- Alternativa para quem publica um feed próprio: `CINE_ADDONS_FEED_URL` (ver `docs/operacao.md` §4.2). Esse feed é responsabilidade de quem o publica.

## 4. Responsabilidade de quem instala

1. Addons são **serviços de terceiros**: o Savano Cine apenas faz requisições HTTP assinadas pelo usuário e exibe o que eles retornam.
2. Cabe ao usuário garantir que tem **direito de acesso** ao conteúdo que reproduz (acervo próprio, serviços assinados, conteúdo livre).
3. O app **não contorna DRM** nem autenticação de serviços pagos e não hospeda arquivos de mídia.
4. Ao instalar um addon manualmente, o usuário assume a origem e o uso desse addon.

## 5. Diretrizes de engenharia (para contribuições)

- PRs **não devem** adicionar addons de fonte de vídeo, URLs de conteúdo, chaves de API ou dados de catálogo ao repositório ou aos assets do APK.
- A lista pública aceita apenas entradas com `category: "metadata"` ou `"subtitles"`.
- Qualquer feed remoto passa por validação (`http(s)` apenas, dedupe, teto de 40, bloqueio de rede privada) antes de ser exibido.
- A interface deve informar que addons são de terceiros e permitir **remover/desativar** a qualquer momento (já disponível na aba Addons).

## 6. Se houver notificação de titular de direitos

1. Remover a entrada da lista pública (ou do feed remoto) imediatamente.
2. Registrar a remoção em `docs/kanban.md` e, se aplicável, no changelog da release.
3. Responder ao contato indicando que o projeto não hospeda conteúdo e que a entrada era apenas uma referência a um serviço de terceiros.
