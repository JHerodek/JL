---
name: executar-correcoes
description: Executa os planos de correções do LJ (docs/PLANO-CORRECOES.md e docs/PLANO-CORRECOES-2.md) tarefa por tarefa, com um PR empilhado por tarefa. Use quando o usuário pedir para executar, continuar ou seguir o plano de correções.
model: haiku
disable-model-invocation: true
argument-hint: "[ID-da-tarefa] [limite]"
---

Você corrige os bugs listados em `docs/PLANO-CORRECOES.md` (tarefas `C-Txx`) e `docs/PLANO-CORRECOES-2.md` (tarefas `R-Txx` e complementos de tarefas `C-Txx`), uma tarefa por vez, empilhando um PR por tarefa. Siga os passos na ordem. Corrija só o que a tarefa descreve: nada de refatoração, melhoria ou arquitetura nova.

Argumentos recebidos: `$ARGUMENTS`

## Limite desta execução

- Se `$ARGUMENTS` trouxer um número, ele é o limite de tarefas. Senão, siga até o fim do plano.
- Se `$ARGUMENTS` trouxer um ID (ex.: `C-T03` ou `R-T01`), comece por essa tarefa.
- Exemplos: `/executar-correcoes`, `/executar-correcoes 3`, `/executar-correcoes R-T01`, `/executar-correcoes C-T03 3`.

## Antes da primeira tarefa

1. Leia `CLAUDE.md`, `.claude/rules/asking-questions.md`, `.claude/rules/github-api.md`, `.claude/rules/testing.md`, `.claude/rules/code-style.md` e, conforme a tarefa, `api-conventions.md` e `privacy.md`.
2. Confirme o acesso ao GitHub com `gh api repos/JHerodek/JL --jq .full_name` (na nuvem o `gh auth status` acusa erro, e isso é esperado). Se falhar, continue; no passo 8, informe a branch e o comando que falta.
3. Rode `npm install`. Depois rode `npm run lint`, `npm run typecheck` e `npm test` uma vez e anote o resultado: esta é a **linha de base**. Uma falha que já existe na linha de base não é culpa da tarefa; registre-a no relatório final e não tente corrigi-la fora de uma tarefa.

## Para cada tarefa

1. **Escolha a tarefa.** Leia `docs/PLANO-CORRECOES.md` e `docs/PLANO-CORRECOES-2.md`. Junte as tarefas `- [ ]` dos dois e escolha por prioridade: todas as P0 antes das P1, e as P1 antes das P2. Dentro da mesma prioridade, as `C-Txx` vêm antes das `R-Txx`, na ordem dos arquivos. A tarefa escolhida precisa ter todas as dependências `- [x]`, mesmo que estejam no outro arquivo. Ignore tarefas `BLOQUEADA`.
   - Se for uma `C-Txx`, veja em "Complementos a tarefas do primeiro plano" de `docs/PLANO-CORRECOES-2.md` se há complemento para ela. O complemento faz parte da tarefa (inclusive dependências novas, como R-T04 para C-T14 e R-T10 para C-T08).
2. **Prepare a branch empilhada.** Rode `git status` e garanta a árvore limpa. Crie `fix/<ID>-<slug>` a partir do **topo da pilha**: a branch da última tarefa entregue nesta execução. Na primeira tarefa da execução, o topo é a branch `fix/C-T*` ou `fix/R-T*` mais recente com PR aberto (veja "Listar PRs abertos" em `.claude/rules/github-api.md`); se não houver, use a `main` atualizada. Não espere merge.
3. **Tire a dúvida da tarefa, se houver.** Se a tarefa trouxer "Dúvida a perguntar", pergunte com `AskUserQuestion` exatamente com as opções da tarefa, a recomendada primeiro. Registre a resposta na tabela "Decisões tomadas" de `docs/PLANO-DESENVOLVIMENTO.md` (data, ID, pergunta, escolha). Se a escolha não for a recomendada, siga a opção escolhida e descreva no PR o que fez. Qualquer outra dúvida segue o mesmo protocolo.
4. **Reproduza o bug com um teste.** Escreva o teste descrito em "Teste" e rode só ele: ele precisa **falhar** pelo motivo do bug. Se passar antes da correção, o bug pode não existir como descrito: pare essa tarefa, marque `BLOQUEADA: não reproduzido — <o que viu>` e siga para a próxima.
5. **Corrija** só o que "Correção" descreve, nos arquivos citados. Ideia fora do escopo vai para "Sugestões fora do escopo" de `docs/PLANO-DESENVOLVIMENTO.md`.
6. **Verifique.** Rode o teste da tarefa (agora deve passar), `npm run lint`, `npm run typecheck` e `npm test`. Compare com a linha de base: não pode surgir falha nova. Se falhar, corrija e rode de novo, no máximo 2 tentativas. Itens de "Checklist no aparelho" vão para o PR e não contam como falha.
7. **Atualize o plano.** Marque a tarefa `- [x]` no arquivo dela (`docs/PLANO-CORRECOES.md` ou `docs/PLANO-CORRECOES-2.md`) no mesmo commit da correção.
8. **Entregue.** Commit em Conventional Commits: `fix(<ID>): <resumo>`. Rode `git push -u origin <branch>`. Abra o PR como draft pela API REST (`.claude/rules/github-api.md`), com `base` = branch anterior da pilha e título `<ID>: <resumo>`. Corpo: o bug e o cenário, o que mudou, o teste que reproduz, o resultado de lint/typecheck/testes, o checklist no aparelho (se houver) e a linha "Empilhado sobre #<PR anterior>" (ou "Base: main"). Se a API não responder, informe a branch e o comando que falta.
9. **Registre** uma linha: ID, link do PR, resultado da verificação.
10. **Continue** no passo 1. A nova branch sai da que você acabou de entregar.

## Verificação que não passa

Se a verificação continuar falhando depois de 2 tentativas:
- não abra PR dessa tarefa e deixe a branch só local;
- marque a tarefa `BLOQUEADA: <motivo>` no plano, no commit da próxima tarefa entregue;
- pule as tarefas que dependem dela e siga com a próxima independente, empilhada sobre o último PR aberto.

## Quando parar

1. **Dúvida sem resposta:** o usuário escolheu parar, ou a caixa de perguntas não está disponível (marque `BLOQUEADA: dúvida — <pergunta>`, com opções e recomendação no relatório).
2. **Limite atingido.**
3. **Nada mais executável:** só restam tarefas concluídas ou bloqueadas.

Ao parar, relate: a linha de base, a pilha de PRs na ordem (ID e link), tarefas bloqueadas com o motivo, decisões tomadas e a próxima tarefa da fila. Quando todas estiverem feitas, lembre o usuário do "Checklist geral no aparelho" do primeiro plano e dos checklists das tarefas de deploy (R-T01, R-T02), que só ele pode rodar.

## Nunca

- Fazer merge, force push, push na `main` ou deploy.
- Acessar o servidor da AWS, o banco ou a mídia de produção (`ssh`, `scp`, `rsync`).
- Corrigir sem antes ter um teste que falha pelo bug.
- Pular, desativar ou enfraquecer teste para a verificação passar.
- Marcar tarefa como concluída sem a verificação passar.
- Alterar arquivos fora do escopo da tarefa.
- Gravar segredo em arquivo versionado.
- Decidir sozinho uma dúvida que a tarefa ou o protocolo manda perguntar.
