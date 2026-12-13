# LJ

App privado de casal (só dois usuários, sem fins comerciais): dia a dia compartilhado, mensagens com texto, áudio, vídeo e foto, área +18 escondida nas mensagens, desenho ao vivo que aparece no celular do outro (inclusive em widget) e localização compartilhada. App Android (Expo) instalado por APK; servidor próprio numa máquina gratuita da AWS intermedia tudo.

## Stack

- **App:** Expo (React Native) + TypeScript strict, Expo Router. Só Android; APK release gerado localmente com Gradle e instalado manualmente. Sem EAS pago e sem loja.
- **Servidor:** Node 22 + Fastify + Socket.IO + SQLite (máquina AWS com ~1 GB de RAM: evite dependências pesadas).
- **Compartilhado:** `packages/shared` com tipos, esquemas (zod) e nomes de eventos usados pelo app e pelo servidor.
- **Deploy:** Docker Compose + Caddy (HTTPS), executado **manualmente** pelo usuário. O Claude nunca acessa o servidor.

## Comandos

Verificados: instalar, testes, lint, tipos, formatação, servidor (dev, build, start, migrações) e app (testes e typecheck; abrir no celular é checklist manual). O deploy chega em F1-T06; até lá, o comando de deploy não existe.

| Ação | Comando |
|---|---|
| Instalar | `npm install` |
| Servidor (dev) | `npm run dev -w apps/server` |
| Migrações do servidor | `npm run migrate -w apps/server` |
| App (dev) | `npm run start -w apps/mobile` (precisa de `EXPO_PUBLIC_API_URL`, ver `.env.example`) |
| Testes | `npm test` (Vitest no servidor, jest-expo no app) |
| Lint | `npm run lint` |
| Tipos | `npm run typecheck` |
| Formatação | `npm run format:check` |
| Build do servidor | `npm run build -w apps/server` |
| APK | só fora da nuvem; veja a skill `/build-apk` |

## Mapa da arquitetura (planejado)

```
apps/mobile/     Expo: telas (app/), componentes, cliente REST + Socket.IO, criptografia da área +18, widget
apps/server/     Fastify: rotas REST /api/v1, gateway Socket.IO, SQLite (migrações), armazenamento de mídia em disco
packages/shared/ tipos, esquemas zod e nomes de eventos
deploy/          docker-compose, Caddyfile, script de deploy e backup (rodados só pelo usuário)
docs/            plano de desenvolvimento
```

## Ambiente do Claude

- Roda na nuvem (web), sem Android SDK, emulador ou celular. Não tente gerar APK nem rodar o app no aparelho: deixe isso em checklist para o usuário.
- Repositório: `JHerodek/JL` (privado). Na nuvem, GitHub só pela API REST (`gh api`); `gh pr create` e afins falham. Veja `.claude/rules/github-api.md`.

## Regras invioláveis

- Toda dúvida sobre o projeto é feita pela caixa de perguntas (`AskUserQuestion`), com opções e uma recomendada; veja `.claude/rules/asking-questions.md`.
- Nunca acessar o servidor de produção nem o banco ou a mídia reais (sem `ssh`, `scp` ou `rsync` para a AWS). Deploy e migração em produção são sempre manuais e feitos pelo usuário.
- Segredos nunca entram em arquivo versionado: só variáveis de ambiente (`.env` fora do git, `.env.example` com nomes e sem valores).
- Área +18: criptografia ponta a ponta, mídia nunca na galeria, sem preview em notificação. Detalhes em `.claude/rules/privacy.md`.
- Todo endpoint REST, evento Socket.IO e download de mídia exige autenticação do casal. Não existe cadastro público nem suporte a mais de um casal.
- Fora do escopo: pet virtual, iPhone, lojas de apps, multi-casal. Ideias novas vão para "Sugestões fora do escopo" no plano.
- Nunca fazer merge, force push, push na `main` ou deploy.

## Regras detalhadas

- `.claude/rules/code-style.md`: estilo e nomes
- `.claude/rules/testing.md`: testes
- `.claude/rules/api-conventions.md`: REST e eventos Socket.IO
- `.claude/rules/privacy.md`: privacidade, área +18 e localização
- `.claude/rules/asking-questions.md`: protocolo de dúvidas
- `.claude/rules/github-api.md`: PRs e issues pela API REST

## Git

- Conventional Commits (`feat:`, `fix:`, `chore:`, `docs:`, `refactor:`, `test:`), com o ID da tarefa no escopo quando houver: `feat(F1-T03): ...`.
- Branches `feat/<ID>-<slug>`, `fix/<ID>-<slug>` ou `chore/<slug>`. Branch principal: `main`.
- Idiomas: documentação em português do Brasil; código, nomes de arquivos e identificadores em inglês.

## Plano de desenvolvimento

O plano está em `docs/PLANO-DESENVOLVIMENTO.md`. Para executar tarefas do plano, use `/executar-plano` (Haiku): ele cumpre uma tarefa por vez, empilha um PR por tarefa e segue para a próxima, parando só por dúvida ou ao atingir o limite do comando. Ao final, use `/validar-e-limpar` (Sonnet) para validar a aplicação e limpar o que não é mais usado. Ao concluir qualquer tarefa do plano, marque-a `- [x]`.

Correções da revisão de código ficam em `docs/PLANO-CORRECOES.md` (tarefas `C-Txx`) e `docs/PLANO-CORRECOES-2.md` (tarefas `R-Txx` e complementos das `C-Txx`) e são executadas com `/executar-correcoes` (Haiku): uma tarefa por vez, com teste que reproduz o bug antes da correção e um PR empilhado por tarefa.
