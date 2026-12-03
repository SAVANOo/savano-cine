# Código Limpo & Arquitetura — Ecossistema Savano

**Escopo:** Todos os repositórios do ecossistema Savano (`core`).

## Rule 6.0 — Código Limpo, Nomenclatura & Arquitetura

- **Rule 6.1 — Código Autoexplicativo Sem Comentários Redundantes:** Escrever código com nomes claros e precisos de variáveis, funções e módulos que dispensem comentários explicando **o quê** o código faz. Comentar apenas o **porquê** de decisões não óbvias, workarounds ou invariantes de domínio; nunca deixar código comentado ou comentários narrando passo a passo.
- **Rule 6.2 — Funções Coesas & Aninhamento Raso:** Manter funções pequenas, com responsabilidade única e retornos antecipados (*early returns*), evitando blocos `if/else` profundamente aninhados.
- **Rule 6.3 — Zero Duplicação de Lógica:** Ao identificar dois blocos equivalentes, extrair um helper compartilhado ou parametrizar a variação por tabela/mapeamento, evitando copiar e colar regras de negócio.
- **Rule 6.4 — Separação Clara de Camadas:** Isolar domínio/regras de negócio, acesso a dados/CLI/rede (infraestrutura) e camada de apresentação (UI/rotas), impedindo que componentes visuais ou handlers HTTP contenham lógica de persistência ou shell diretamente.
- **Rule 6.5 — Tratamento Uniforme de Variantes:** Preferir dicionários, mapas de configuração ou fluxos únicos parametrizados em vez de cadeias extensas de `if/elif/switch` para tratar tipos, formatos ou alvos semelhantes.
