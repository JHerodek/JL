# LJ

App privado de casal: mensagens, desenho ao vivo, localização e área +18 com criptografia ponta a ponta. Só para dois usuários, sem fins comerciais. Plano e regras em `docs/PLANO-DESENVOLVIMENTO.md` e `CLAUDE.md`.

## Estrutura

- `apps/mobile/` — app Expo (Android).
- `apps/server/` — servidor Fastify, Socket.IO e SQLite.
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

### Servidor

```bash
npm run dev -w apps/server      # servidor em modo de desenvolvimento
npm run migrate -w apps/server  # aplica as migrações no DATABASE_PATH
```

### App

```bash
EXPO_PUBLIC_API_URL=http://192.168.0.10:3000 npm run start -w apps/mobile
```

O app não roda no navegador nem no emulador desta sessão: o teste no celular é checklist manual no PR, com o APK gerado localmente.
