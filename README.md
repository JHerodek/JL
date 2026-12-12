# LJ

App privado de casal: mensagens, desenho ao vivo, localização e área +18 com criptografia ponta a ponta. Só para dois usuários, sem fins comerciais. Plano e regras em `docs/PLANO-DESENVOLVIMENTO.md` e `CLAUDE.md`.

## Estrutura

- `apps/` — app Expo e servidor Fastify (criados nas próximas tarefas).
- `packages/shared/` — tipos, esquemas zod e nomes de eventos usados pelos dois.
- `deploy/` — Docker Compose, Caddy e scripts de deploy e backup (criados em F1-T06).
- `docs/` — plano de desenvolvimento.

## Comandos

Rodar na raiz do repositório:

```bash
npm install
npm test
npm run lint
npm run typecheck
npm run format:check
```

`npm run build` roda o build de cada workspace que tiver o script.
