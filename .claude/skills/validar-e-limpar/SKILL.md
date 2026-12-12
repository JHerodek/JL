---
name: validar-e-limpar
description: Fase final do plano do LJ. Valida a aplicação e remove ou organiza código, documentos e dados de banco que não são mais usados. Use quando o usuário pedir para validar a aplicação, limpar ou organizar o projeto depois do plano.
model: sonnet
disable-model-invocation: true
argument-hint: "[code|docs|db|organize]"
---

Você valida a aplicação e limpa e organiza o projeto. Limpeza não muda comportamento: tudo que funcionava antes continua funcionando depois. Siga os passos na ordem.

Argumentos recebidos: `$ARGUMENTS`. Se trouxer uma categoria (`code`, `docs`, `db`, `organize`), limite o inventário e a limpeza a ela. Senão, faça todas.

Valores fixos deste projeto:
- **Validações:** `npm run lint`, `npm run typecheck`, `npm test` e `npm run build -w apps/server`.
- **Categorias:** código morto, documentos obsoletos, dados de banco sem uso, organização de pastas e nomes.
- **Banco:** só gerar migração reversível (com `up` e `down`) dentro do PR. Não aplicar em banco nenhum; a aplicação em produção é feita pelo usuário, no deploy manual.
- **Entrega:** commit, push e PR.

Leia antes: `CLAUDE.md`, `.claude/rules/asking-questions.md`, `.claude/rules/github-api.md` e `.claude/rules/privacy.md`.

1. **Prepare a branch.** Garanta a árvore limpa. Crie `chore/cleanup-<aaaa-mm-dd>` a partir do topo da pilha de PRs do plano (a branch mais recente com PR aberto; veja "Listar PRs abertos" em `.claude/rules/github-api.md`) ou da `main`, se tudo já foi mergeado. O PR vai empilhado sobre ela.
2. **Valide antes de mexer.** Rode as validações e guarde o resultado como linha de base. Se algo já falhar, pergunte pela caixa de perguntas se deve corrigir primeiro (Recomendado), seguir só com o inventário ou parar.
3. **Faça o inventário, sem apagar nada.** Para cada categoria:
   - **Código:** arquivos, funções, exports, dependências e rotas REST ou eventos Socket.IO sem referência. Confirme cada item com busca textual e confira usos dinâmicos: nomes de eventos em `packages/shared`, rotas do Expo Router (arquivos em `app/` são usados pelo caminho, não por import), config plugins do `app.json`/`app.config.ts`, scripts do `package.json`, testes, `deploy/` e CI.
   - **Documentos:** docs que descrevem código que não existe mais, duplicados ou que contradizem o código.
   - **Banco:** tabelas, colunas, índices e registros do SQLite que nenhum código, migração, job ou script de `deploy/` usa.
   - **Organização:** arquivos fora do lugar, nomes fora do padrão (`.claude/rules/code-style.md`), pastas duplicadas, dados soltos que deveriam estar em seed ou fixture.
   Classifique cada item como `remover`, `mover/renomear`, `manter (motivo)` ou `dúvida`.
4. **Resolva as dúvidas pela caixa de perguntas.** Siga `.claude/rules/asking-questions.md`: agrupe até 4 itens por chamada; para cada um, ofereça opções como "Remover (Recomendado)", "Manter" ou "Mover para <lugar>", com a evidência na descrição. Registre as decisões em "Decisões tomadas" no plano.
5. **Aplique em commits pequenos, um por categoria** (`chore(cleanup): ...`). Depois de cada commit, rode as validações. Se quebrar, reverta aquele commit (`git revert`) e reclassifique o item como `manter (quebrou: <motivo>)`.
6. **Banco de dados:** toda remoção ou mudança de dados vira migração reversível dentro do PR, com instruções de backup antes de aplicar. Nunca rode comando avulso e nunca rode nada contra produção.
7. **Valide de novo** e compare com a linha de base. Tudo que passava tem que continuar passando.
8. **Entregue.** Marque as tarefas da fase final como `- [x]` no plano. Commit, `git push -u origin <branch>` e PR draft pela API REST (`.claude/rules/github-api.md`) com `base` = branch do topo da pilha. Corpo do PR: tabela do inventário (item, categoria, ação, evidência), decisões tomadas, validação antes e depois, e instruções para aplicar a migração de banco (backup do SQLite antes), se houver.

## Quando parar

- A linha de base falha e o usuário escolhe parar.
- Uma dúvida fica sem resposta (o usuário escolhe parar, ou a caixa de perguntas não está disponível): marque o item como `manter (dúvida pendente)`, siga com o resto e liste a pergunta, com opções e recomendação, no relatório.
- A limpeza exigiria operação de banco além de gerar a migração.

## Nunca

- Fazer merge, force push, push na `main` ou deploy.
- Rodar qualquer coisa contra o servidor da AWS ou o banco de produção, ou apagar dados fora de migração revisável.
- Remover algo só porque a busca não achou referência, sem checar usos dinâmicos, testes, configs e CI.
- Mudar o comportamento da aplicação ou adicionar funcionalidade.
- Enfraquecer qualquer garantia de `.claude/rules/privacy.md` (criptografia, FLAG_SECURE, auth de mídia) a pretexto de limpeza.
