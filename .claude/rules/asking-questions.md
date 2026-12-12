# Protocolo de dúvidas

Vale para qualquer sessão, skill ou agente do projeto. As skills `executar-plano` e `validar-e-limpar` seguem este arquivo.

## 1. Quando perguntar

- O requisito é ambíguo ou contraditório.
- Uma decisão técnica em aberto muda a arquitetura, os dados ou a interface.
- A tarefa exige mexer fora do próprio escopo.
- A tarefa toca segredo, produção ou dados reais do casal.
- Um item de limpeza não tem remoção comprovadamente segura.

O que dá para descobrir lendo o código, os testes ou o plano **não** vira pergunta.

## 2. Como perguntar

Sempre com a ferramenta `AskUserQuestion`, nunca em texto corrido no chat.

- Até 4 perguntas por chamada, um assunto por pergunta, com o ID da tarefa no texto (ex.: "F2-T04: qual formato de data a API deve devolver?").
- De 2 a 4 opções concretas, cada uma com descrição de uma linha que diga a consequência.
- A opção recomendada vem **primeiro**, com "(Recomendado)", e a descrição diz o porquê (evidência no código, padrão do projeto, menor risco).
- Não crie a opção "Outro": a ferramenta já oferece.

## 3. Depois da resposta

Registre a decisão na tabela "Decisões tomadas" de `docs/PLANO-DESENVOLVIMENTO.md` (data, ID da tarefa, pergunta, escolha), no commit da tarefa, para que nenhuma tarefa futura pergunte de novo. Depois continue a execução.

## 4. Sub-agentes

Sub-agentes **não** têm acesso ao `AskUserQuestion`. Se a tarefa estiver rodando num sub-agente, ele não decide sozinho: interrompe e devolve a dúvida já estruturada (pergunta, opções, recomendada e motivo). Quem o chamou faz a pergunta e retoma a tarefa com a resposta.

## 5. Sem usuário disponível (CI ou execução sem interface)

Não chute. Marque a tarefa `BLOQUEADA: dúvida — <pergunta>` no plano e liste a pergunta, já com opções e recomendação, no relatório final.
