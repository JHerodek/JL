---
name: fix-issue
description: Corrige uma issue do GitHub do LJ, com branch, teste que reproduz o bug e PR. Use quando o usuário pedir para corrigir uma issue ou um bug identificado por número.
argument-hint: "<número-da-issue>"
---

Corrija a issue `$ARGUMENTS`.

1. Leia a issue com "Ler uma issue" de `.claude/rules/github-api.md`. Se o comportamento esperado não estiver claro, pergunte pela caixa de perguntas (`.claude/rules/asking-questions.md`).
2. Crie `fix/issue-$ARGUMENTS-<slug>` a partir da `main` atualizada.
3. Escreva primeiro um teste que reproduz o bug e confirme que ele falha.
4. Corrija com a menor mudança possível, seguindo as rules do projeto.
5. Rode o teste novo, `npm run lint`, `npm run typecheck` e `npm test`.
6. Commit `fix: <resumo> (#$ARGUMENTS)`, `git push -u origin <branch>` e abra o PR draft pela API REST (`.claude/rules/github-api.md`), base `main`, com "Closes #$ARGUMENTS", a causa, a correção e como verificar (inclua o checklist no celular se o bug for de aparelho).
7. Nunca faça merge, force push, push na `main` ou deploy.
