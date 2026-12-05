# KLIEEN Design Kit

Referência visual local do design system **"The Curated Precision"** — cores, tipografia, componentes e paletas de landing.

**Não faz parte do app Next.js.** Use ao criar materiais externos (HTML, slides, e-mails, protótipos).

## Como abrir

1. **Duplo-clique** em `index.html` no navegador, ou
2. Servidor local na pasta:
   ```bash
   npx serve design-kit
   ```

## Arquivos

| Arquivo     | Função                                      |
|-------------|---------------------------------------------|
| `index.html`| Estrutura da página                         |
| `styles.css`| Tokens CSS + layout                         |
| `tokens.js` | Dados (cores, landing, componentes)         |
| `app.js`    | Render, cópia, dark mode, busca             |

## Manutenção

Ao alterar o design system no app, sincronize os valores em:

- `tokens.js` ← espelha `src/app/globals.css` e `src/lib/landing-palettes.ts`
- `styles.css` ← variáveis `:root` / `.dark`

Fonte de verdade: [`src/app/globals.css`](../src/app/globals.css)

## Funcionalidades

- Toggle **claro / escuro** (persiste em `localStorage`)
- **Copiar** hex, CSS var, classes Tailwind
- **Busca** global por nome de token ou cor
- Paletas de **landing pública** (12 presets)
- Playground de **botões, inputs, cards e chips**
