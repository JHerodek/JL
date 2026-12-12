# Estilo de código

O estilo é imposto pelas ferramentas: ESLint (`eslint.config.*`), Prettier (`.prettierrc`) e `tsconfig` com `strict: true`. Rode `npm run lint` e `npm run typecheck` em vez de formatar à mão. As configs são criadas em F1-T01.

O que as ferramentas não cobrem:

- TypeScript em tudo, sem `any` (use `unknown` e esquemas zod nas bordas: corpo REST, payload Socket.IO, dados descriptografados).
- Tipos e nomes de eventos compartilhados entre app e servidor ficam em `packages/shared`, nunca duplicados.
- Nomes: arquivos `kebab-case.ts`, componentes React `PascalCase.tsx`, telas do Expo Router conforme a convenção de rotas (`app/(tabs)/chat.tsx`).
- Código, identificadores e mensagens de log em inglês; textos da interface em português do Brasil, centralizados num arquivo de strings.
- Servidor leve: a máquina tem ~1 GB de RAM. Antes de adicionar uma dependência pesada (ORM completo, transcodificação de vídeo no servidor), pergunte.
- Sem estado global mutável no servidor além do gateway Socket.IO; o estado durável fica no SQLite.
- Interface: cores, fontes e componentes seguem `docs/DESIGN.md` (tokens em `apps/mobile/src/theme/`, nunca cor solta em componente, nunca branco puro). A área +18 usa o tema invertido.
