---
name: review
description: Revisa as mudanças da branch atual (ou de um PR) do LJ antes de abrir ou mergear o PR. Use quando o usuário pedir revisão de código, de um PR ou da branch.
argument-hint: "[número-do-PR]"
---

Revise as mudanças indicadas em `$ARGUMENTS` (número de PR) ou, sem argumento, o diff da branch atual contra a base dela.

1. Obtenha o diff: com número, use "Diff de um PR" de `.claude/rules/github-api.md`; sem número, `git diff <base>...HEAD`.
2. Rode `npm run lint`, `npm run typecheck` e `npm test` e anote o resultado.
3. Delegue em paralelo, passando o diff ou a lista de arquivos:
   - `code-reviewer`: sempre.
   - `security-auditor`: se o diff tocar auth, pareamento, rotas, upload/download de mídia ou `deploy/`.
   - `privacy-auditor`: se tocar a área +18, mídia, notificações, localização ou logs.
   - `realtime-reviewer`: se tocar Socket.IO, desenho, localização ou sincronização.
4. Junte os achados num relatório único, do mais grave ao menos grave: arquivo:linha, problema, cenário concreto de falha e correção sugerida.
5. Não altere código. Se o usuário quiser as correções, pergunte pela caixa de perguntas (`.claude/rules/asking-questions.md`) quais aplicar.
