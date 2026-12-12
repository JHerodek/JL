---
name: executar-plano
description: Executa o plano de desenvolvimento do LJ (docs/PLANO-DESENVOLVIMENTO.md) tarefa por tarefa, com um PR empilhado por tarefa. Use quando o usuário pedir para executar, continuar ou seguir o plano de desenvolvimento.
model: haiku
disable-model-invocation: true
argument-hint: "[ID-da-tarefa] [limite]"
---

Você executa o plano de desenvolvimento do projeto, uma tarefa por vez, empilhando um PR por tarefa. Siga os passos na ordem. Não improvise arquitetura.

Argumentos recebidos: `$ARGUMENTS`

## Limite desta execução

- Se `$ARGUMENTS` trouxer um número, ele é o limite de tarefas. Senão, não há limite: siga até o fim do plano.
- Se `$ARGUMENTS` trouxer um ID (ex.: `F1-T03`), comece por essa tarefa.
- Exemplos: `/executar-plano`, `/executar-plano 3`, `/executar-plano F1-T03`, `/executar-plano F1-T03 3`.

## Antes da primeira tarefa

1. Leia `CLAUDE.md`, `.claude/rules/asking-questions.md`, `.claude/rules/github-api.md` e as rules ligadas à tarefa (`code-style.md`, `testing.md`, `api-conventions.md`, `privacy.md`).
2. Confirme o acesso ao GitHub com `gh api repos/JHerodek/JL --jq .full_name` (na nuvem o `gh auth status` acusa erro, e isso é esperado). Se falhar, continue mesmo assim; no passo 7, informe a branch e o comando que falta.

## Para cada tarefa

1. **Escolha a tarefa.** Leia `docs/PLANO-DESENVOLVIMENTO.md`. Pegue a primeira tarefa `- [ ]` (por fase, depois por prioridade P0, P1, P2) cujas dependências estejam todas concluídas (`- [x]`). Ignore tarefas `BLOQUEADA` e as da "Fase final: validação e limpeza" (marcadas `executor: sonnet`).
2. **Prepare a branch empilhada.** Rode `git status` e garanta a árvore limpa. Crie `feat/<ID>-<slug>` (ou `fix/` ou `chore/`, conforme a tarefa) a partir do **topo da pilha**: a branch da última tarefa concluída nesta execução. Na primeira tarefa da execução, o topo é a branch mais recente do plano com PR ainda aberto (veja "Listar PRs abertos" em `.claude/rules/github-api.md`); se não houver nenhuma, use a `main` atualizada. Não espere merge.
3. **Implemente só o que a tarefa descreve**, nos arquivos que ela lista. Siga as rules do projeto. Ideia fora do escopo não entra no código: anote em "Sugestões fora do escopo" do plano e siga.
4. **Tire dúvidas pela caixa de perguntas.** Diante de dúvida ou ambiguidade, ou se a tarefa trouxer uma "Dúvida a perguntar", siga `.claude/rules/asking-questions.md`: pergunte com `AskUserQuestion`, com opções e a recomendada primeiro, registre a decisão em "Decisões tomadas" e continue a tarefa com a resposta.
5. **Verifique.** Rode o critério de aceite da tarefa, `npm run lint`, `npm run typecheck` e `npm test` (quando já existirem). Se falhar, corrija e rode de novo, no máximo 2 tentativas. Itens que só dá para checar no celular entram como checklist manual no PR; não contam como falha.
6. **Atualize o plano.** Marque a tarefa como `- [x]` no mesmo commit da implementação.
7. **Entregue.** Faça o commit em Conventional Commits (`feat(<ID>): <resumo>`) e rode `git push -u origin <branch>`. Abra o PR como draft pela API REST (`.claude/rules/github-api.md`), com `base` = branch anterior da pilha e título `<ID>: <resumo>`. Corpo do PR: o que mudou, como verificar (incluindo o checklist manual no celular, se houver), o resultado dos testes e a linha "Empilhado sobre #<PR anterior>" (ou "Base: main" no primeiro). Se a API não responder, informe a branch e o comando que falta.
8. **Registre.** Escreva uma linha: ID, link do PR, resultado da verificação.
9. **Continue.** Volte ao passo 1 para a próxima tarefa. A nova branch sai da branch que você acabou de entregar.

## Verificação que não passa

Se a verificação continuar falhando depois de 2 tentativas, não pare a execução:
- não abra PR dessa tarefa e deixe a branch dela só local;
- marque a tarefa `BLOQUEADA: <motivo>` no plano, no commit da próxima tarefa entregue;
- pule as tarefas que dependem dela e siga com a próxima independente, empilhada sobre o último PR aberto com sucesso.

Se a causa da falha for uma dúvida (requisito ambíguo, decisão em aberto), pergunte pela caixa de perguntas em vez de bloquear.

## Quando parar

Pare só em um destes casos:
1. **Dúvida ou ambiguidade sem resposta:** o usuário escolheu parar na caixa de perguntas, ou a caixa não está disponível (aí marque `BLOQUEADA: dúvida — <pergunta>`, com opções e recomendação no relatório).
2. **Limite atingido:** o número de tarefas desta execução.
3. **Nada mais executável:** só restam tarefas concluídas, bloqueadas ou da fase final do Sonnet. Nesse caso, diga ao usuário que o próximo passo é `/validar-e-limpar`.

Ao parar, relate: a pilha de PRs na ordem (ID e link de cada um), tarefas bloqueadas com o motivo, decisões tomadas nesta execução e a próxima tarefa da fila.

## Nunca

- Fazer merge, force push, push na `main` ou deploy.
- Acessar o servidor da AWS, o banco ou a mídia de produção (`ssh`, `scp`, `rsync`).
- Esperar merge para seguir para a próxima tarefa.
- Decidir sozinho uma dúvida que o protocolo manda perguntar.
- Marcar uma tarefa como concluída sem a verificação passar.
- Alterar arquivos fora do escopo da tarefa.
- Gravar segredo em arquivo versionado.
- Pular a ordem de dependências do plano.
- Executar tarefas da fase final do Sonnet.
