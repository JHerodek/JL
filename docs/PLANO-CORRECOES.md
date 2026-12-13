# Plano de correções: LJ

Correções da revisão de código feita em 2026-12-13 por dois agentes independentes (servidor + `packages/shared` e app). Os achados vêm de leitura do código; os marcados "confirmado" foram conferidos linha a linha. Na revisão, testes, lint e typecheck não rodaram porque não havia `node_modules`.

Há complementos para algumas tarefas deste plano e tarefas novas (`R-Txx`) em `docs/PLANO-CORRECOES-2.md`, da segunda revisão. Ao executar uma `C-Txx`, confira os complementos lá.

Execução: `/executar-correcoes` (Haiku), uma tarefa por vez, um PR draft por tarefa, empilhados. Regras de dúvidas: `.claude/rules/asking-questions.md`. Decisões vão para a tabela "Decisões tomadas" de `docs/PLANO-DESENVOLVIMENTO.md`.

## Como ler cada tarefa

- **Problema:** o que está errado e onde.
- **Cenário:** como o bug aparece para o casal.
- **Correção:** o que mudar. Não mexa em nada além disso.
- **Teste:** o teste que reproduz o bug. Escreva primeiro, veja falhar, depois corrija.
- **Checklist no aparelho:** itens que só dá para conferir no celular. Vão no corpo do PR e não contam como falha.

Prioridade: P0 impede uma função essencial ou fere a privacidade; P1 faz uma função se comportar errado; P2 é caso de borda ou robustez.

## Tarefas

### P0

- [x] **C-T01** — SOS: quem dispara não pode receber o próprio alarme (P0, confirmado, depende de: nenhuma)
  - Problema: o app abre um socket para enviar o SOS (`apps/mobile/src/sos/sos-device.ts`) e outro para receber (`apps/mobile/src/sos/sos-receiver.ts`). O servidor repassa com `socket.to(coupleRoom(...))` (`apps/server/src/realtime/gateway.ts`, eventos `sos:trigger`, `sos:location`, `sos:resolve`), que só exclui o socket que enviou. `applyIncomingSos` (`apps/mobile/src/sos/incoming-sos.ts`) não confere quem disparou.
  - Cenário: a pessoa segura o SOS e o próprio celular abre a tela cheia com alarme.
  - Correção no servidor: no `io.connection` (onde hoje faz `socket.join(coupleRoom(...))`), coloque o socket também em `userRoom(auth.userId)` (crie `userRoom` ao lado de `coupleRoom`, formato `user:<userId>`). Nos três eventos de SOS, emita com `socket.to(coupleRoom(auth.coupleId)).except(userRoom(auth.userId))`. Não mude os outros eventos.
  - Correção no app: `applyIncomingSos` recebe um quarto parâmetro `ownUserId: string` e devolve o estado sem mudança quando `alert.userId === ownUserId`. Passe o `userId` da sessão (`useSession()` em `SosOverlay.tsx`) para `useSosReceiver` e dele para `receiveSosEvent`/`applyIncomingSos`.
  - Teste: `gateway.test.ts` com três sockets (dois do usuário A, um do B): o `sos:trigger` de A chega a B e não chega ao segundo socket de A; o mesmo para `sos:location` e `sos:resolve`. `incoming-sos.test.ts`: alerta com `userId` próprio é ignorado nos três eventos.
  - Checklist no aparelho: segurar o SOS 2 s; só o celular do parceiro toca.

- [x] **C-T02** — SOS: "Estou bem" repetido deve ser sucesso (P0, confirmado, depende de: nenhuma)
  - Problema: em `gateway.ts`, `sos:resolve` devolve `{ resolved: result?.changed ?? false }`. Se o ack da primeira tentativa se perdeu mas o servidor já encerrou o alerta, a nova tentativa recebe `resolved: false`, e `sos-device.ts`/`sos-session.ts` tratam isso como falha.
  - Cenário: rede ruim no "Estou bem"; a faixa de SOS nunca some e um novo SOS devolve `'already'` até reiniciar o app.
  - Correção: o ack de `sos:resolve` passa a devolver `resolved: true` sempre que, depois da chamada, o usuário não tem alerta ativo (alerta encerrado agora, ou nenhum alerta ativo). O repasse ao parceiro continua só quando `changed` for `true`.
  - Teste: `gateway.test.ts`: dois `sos:resolve` seguidos devolvem `resolved: true` nos dois, e o parceiro recebe só um evento. `sos:resolve` sem alerta ativo devolve `resolved: true`.

- [x] **C-T03** — Pareamento: permitir recomeçar quando o código expira ou a resposta se perde (P0, confirmado, depende de: nenhuma)
  - Problema: `startPairing` (`apps/server/src/auth/pairing.ts`) recusa com 409 `COUPLE_ALREADY_EXISTS` assim que existe qualquer linha em `couples`, mesmo com o casal incompleto.
  - Cenário: o código passa dos 10 min (410), ou a resposta de `/pairing/start` se perde. Daí em diante todo `/pairing/start` dá 409 e só limpando o banco de produção dá para sair.
  - Dúvida a perguntar: "C-T03: como sair de um pareamento que não terminou?" Opções:
    - "`/pairing/start` recria o casal se ele tiver só 1 pessoa e nenhum código válido (Recomendado): cobre código expirado e resposta perdida, sem rota nova; quem criou só toca em Sair e cria de novo"
    - "Rota autenticada `POST /api/v1/pairing/code` gera um novo código para o casal incompleto: não cobre a resposta perdida, que continua exigindo limpar o banco"
  - Correção (se a recomendada): na mesma transação, se existe exatamente 1 casal com 1 pessoa e nenhum código com `used_at IS NULL` e `expires_at` no futuro, apague o casal incompleto e tudo que referencia esse casal ou essa pessoa. As FKs não têm `ON DELETE CASCADE`: apague filho antes do pai, conferindo as tabelas em `apps/server/src/db/migrations/*.sql`. Depois crie o casal novo como hoje. Casal completo (2 pessoas) ou com código ainda válido continua dando 409. Ajuste o texto de código expirado em `apps/mobile/src/strings.ts` para orientar quem criou a tocar em Sair e criar de novo.
  - Teste: `pairing.test.ts`: código expirado, depois `start` funciona e o token antigo deixa de autenticar; código válido pendente dá 409; casal completo dá 409.
  - Checklist no aparelho: criar o casal, deixar o código expirar, tocar em Sair, criar de novo e parear; ler o QR da chave nova.

- [x] **C-T04** — Localização: servidor apaga a posição ao pausar (P0, confirmado, depende de: nenhuma)
  - Problema: não existe evento para pausar. O servidor guarda a última posição (`apps/server/src/location/location.ts`) e a envia em `location:state` a cada conexão, para sempre.
  - Cenário: a pessoa pausa o compartilhamento e o parceiro continua vendo a posição antiga dela indefinidamente.
  - Dúvida a perguntar: "C-T04: o que o servidor faz com a última posição quando a pessoa pausa?" Opções:
    - "Apaga a posição e avisa o parceiro (Recomendado): nada de localização fica guardado enquanto pausado, como pede privacy.md"
    - "Mantém a posição e marca como pausada: o parceiro vê onde a pessoa estava quando pausou"
  - Correção (se a recomendada): em `packages/shared`, novo evento `locationPause: 'location:pause'` (payload vazio, validado com zod) e `locationPaused: 'location:paused'` (payload `{ userId }`). No gateway, `location:pause` apaga a linha do usuário em `locations`, responde o ack e emite `location:paused` para o parceiro. `location:update` depois da pausa volta a gravar normalmente. Logs sem coordenadas.
  - Teste: `location.test.ts` e `gateway.test.ts`: depois de `location:pause`, a linha some, o parceiro recebe `location:paused` e uma nova conexão do parceiro não recebe essa posição em `location:state`.

- [x] **C-T05** — Localização: botão de pausar e retomar no app (P0, confirmado, depende de: C-T04)
  - Problema: `pauseSharing`/`resumeSharing` (`apps/mobile/src/location/location-sharing.ts`) não são usados em nenhuma tela. O aceite da F5-T01 pedia o ícone de pausa.
  - Correção: na tela `apps/mobile/app/(tabs)/map.tsx`, um botão que alterna pausar/retomar e mostra o estado atual (pausado ou compartilhando). Ao pausar: chame `pauseSharing()` e emita `location:pause` (C-T04). Ao retomar: `resumeSharing()`. Ao receber `location:paused` do parceiro, tire o marcador dele do mapa. Textos em `apps/mobile/src/strings.ts`; cores dos tokens de `apps/mobile/src/theme/` (`docs/DESIGN.md`). O SOS continua ignorando a pausa (decisão da F5-T05).
  - Teste: componente do mapa: o botão chama pausar e retomar e mostra o estado; `location:paused` remove o marcador do parceiro.
  - Checklist no aparelho: pausar, conferir que o parceiro deixa de ver a posição; retomar e conferir que ela volta; com pausa ativa, o SOS ainda envia posição.

- [x] **C-T06** — Área +18: apagar de fato o arquivo temporário sem cifra (P0, provável, depende de: nenhuma)
  - Problema: `apps/mobile/src/vault/photo-source.device.ts` importa `deleteAsync` de `expo-file-system` (versão 58). Desde o SDK 54 essa API antiga só existe em `expo-file-system/legacy`; no pacote principal ela falha. O erro é engolido em `apps/mobile/src/vault/photo-source.ts` com `.catch(() => undefined)`.
  - Cenário: foto, áudio ou vídeo da área ficam sem cifra no cache do app depois do envio.
  - Correção: use a API nova, como em `apps/mobile/src/vault/private-files.device.ts`: `const file = new File(uri); if (file.exists) file.delete();`. Em `photo-source.ts`, troque o `.catch(() => undefined)` por um log técnico sem a URI nem o conteúdo (ex.: `'vault temp file cleanup failed'`), sem interromper o envio.
  - Teste: `photo-source` com o fake de remoção falhando: o envio termina e o log é chamado. Rode `npm run typecheck`.
  - Checklist no aparelho: enviar foto, áudio e vídeo na área e conferir que o arquivo de origem some do cache.

### P1

- [x] **C-T07** — Desenho: o estado do servidor substitui o local ao reconectar (P1, confirmado, depende de: nenhuma)
  - Problema: em `apps/mobile/app/(tabs)/drawing.tsx`, o handler de `drawing:state` faz `setStrokes((current) => mergeStrokes(current, incoming))`.
  - Cenário: o parceiro limpa o desenho enquanto estou offline; ao reconectar, meus traços antigos continuam na tela e no widget.
  - Correção: no `drawing:state`, substitua: `setStrokes(incoming)`. Se houver traço ainda sendo desenhado (no `StrokeBatcher`), mantenha só ele por cima. Atualize o widget com o estado novo.
  - Teste: lógica de estado: `drawing:state` sem traços depois de traços locais resulta em tela vazia.

- [x] **C-T08** — Área +18: buscar o que chegou durante a queda e paginar (P1, depende de: nenhuma)
  - Problema: `apps/mobile/src/vault/VaultScreen.tsx` no `connect` só esvazia a fila; `listVaultMessages` (`apps/mobile/src/vault/vault-api.ts`) chama `GET /vault/messages` sem `after` e sem paginar, então só chegam as últimas 50. O servidor já aceita `after`.
  - Correção: espelhe o chat (`apps/mobile/src/chat/chat-controller.ts`, `syncAfterLast` e a paginação de `loadLatest`): no `connect`, busque com `after=<id da última mensagem>` até não vir mais nada; ao rolar para cima, carregue as anteriores. Tudo continua cifrado até a decifração no aparelho.
  - Teste: com API falsa, reconectar busca com `after` e junta sem duplicar; mais de 50 mensagens aparecem com paginação.

- [x] **C-T09** — Chat: fila de envio não pode parar para sempre (P1, depende de: nenhuma)
  - Problema 1: em `apps/mobile/src/outbox/outbox.ts`, um resultado `retry` (timeout do ack, 5xx, upload falho) encerra o `flush` e nada agenda nova tentativa.
  - Problema 2: a fila guarda a URI do cache do arquivo de mídia. Se o arquivo sumir, o upload (`apps/mobile/src/media/upload.ts`) dá sempre `retry`, e o primeiro item bloqueia todos os seguintes.
  - Correção: depois de um `retry`, agende novo `flush` com backoff (ex.: 2 s, 4 s, 8 s... até 60 s), cancelado ao desmontar ou ao reconectar. Antes do upload, se o arquivo não existir, trate como `rejected` (a mensagem sai da fila e aparece como falha na tela).
  - Teste: `outbox.test.ts` com relógio falso: `retry` agenda nova tentativa e envia depois; arquivo inexistente vira `rejected` e o próximo item é enviado.

- [x] **C-T10** — Chat: marcar como lidas as mensagens que chegaram por REST (P1, depende de: nenhuma)
  - Problema: em `apps/mobile/src/chat/chat-controller.ts`, `message:read` só é emitido em `onIncoming`. Mensagens buscadas por `loadLatest` ou `syncAfterLast` nunca são marcadas.
  - Correção: depois de juntar as mensagens dessas buscas, emita `message:read` para as do parceiro com `readAt === null`, com a mesma regra já usada em `onIncoming`. Não mude a regra de quando a tela conta como "vista".
  - Teste: `loadLatest` e `syncAfterLast` com mensagens do parceiro não lidas emitem `message:read`; as próprias e as já lidas não.

- [x] **C-T11** — Área +18: recuperar a chave depois do pareamento (P1, depende de: nenhuma)
  - Problema: em `apps/mobile/app/pair.tsx`, quem entra grava a sessão antes de ler o QR da chave. Se o app fechar ou o QR não for lido, a área mostra `noKey` (`apps/mobile/src/vault/VaultScreen.tsx`) e não existe como ler a chave depois. Quem criou só vê o QR uma vez.
  - Dúvida a perguntar: "C-T11: como recuperar a chave da área +18 depois do pareamento?" Opções:
    - "Na própria área, depois da biometria: quem não tem a chave vê 'Ler chave'; quem tem vê 'Mostrar chave' (Recomendado): usa o acesso secreto e a biometria que já existem, com FLAG_SECURE"
    - "Só no pareamento; para recuperar, parear de novo do zero"
  - Correção (se a recomendada): no estado `noKey`, botão para ler o QR (reaproveite o leitor do `pair.tsx`). Com a área aberta, opção discreta para mostrar o QR da chave (reaproveite o componente do `pair.tsx`). Nenhum texto fora da área. A chave continua só no SecureStore.
  - Teste: estado `noKey` mostra a leitura; leitura válida grava a chave e abre a área; QR inválido mostra erro.
  - Checklist no aparelho: ler a chave pelo caminho novo e trocar mensagens cifradas nos dois sentidos.

### P2

- [x] **C-T12** — Área +18: não fechar durante o pedido de permissão do microfone (P2, verificar no aparelho, depende de: nenhuma)
  - Problema: em `apps/mobile/src/vault/VaultScreen.tsx`, a gravação de áudio não está dentro de `holdAutoLock` (`auto-lock-guard.ts`), ao contrário de foto e vídeo. No Android, a caixa de permissão manda o app para `background` e a área fecha.
  - Correção: envolva o pedido de permissão e o `recorder.start()` em `holdAutoLock`, como já é feito para foto e vídeo.
  - Teste: o fluxo de gravação passa por `holdAutoLock`.
  - Checklist no aparelho: primeira gravação de áudio na área (com a permissão ainda não dada) não fecha a área; a biometria abre a área sem voltar para fechada.

- [x] **C-T13** — Servidor: limite do pareamento por IP real (P2, confirmado, depende de: nenhuma)
  - Problema: o servidor roda atrás do Caddy e `Fastify(...)` em `apps/server/src/app.ts` não tem `trustProxy`; `request.ip` é sempre o IP do Caddy, então o limite de 10 tentativas por minuto vale para todos juntos.
  - Correção: `trustProxy: true` no `Fastify(...)`. É seguro porque a porta 3000 só fica exposta na rede interna do Compose (`deploy/docker-compose.yml` usa `expose`, não `ports`).
  - Teste: `app.test.ts`: requisições com `X-Forwarded-For` diferentes têm limites separados.

- [x] **C-T14** — SOS: não guardar coordenadas de alertas encerrados (P2, confirmado, depende de: C-T02)
  - Problema: `resolveSos` (`apps/server/src/sos/sos.ts`) só muda o status; latitude e longitude ficam gravadas para sempre, formando histórico de posições, contra `privacy.md`.
  - Dúvida a perguntar: "C-T14: o que fazer com o alerta de SOS ao ser encerrado?" Opções:
    - "Apagar a linha ao encerrar, devolvendo o alerta montado em memória (Recomendado): nenhuma coordenada fica guardada e não precisa de migração"
    - "Manter a linha sem coordenadas: exige migração para tornar latitude e longitude opcionais"
  - Correção (se a recomendada): em `resolveSos`, leia o alerta ativo, apague a linha e devolva `{ ...active, status: 'resolved' }`. Confira que nada no servidor lê alertas encerrados.
  - Teste: `sos.test.ts`: depois de encerrar, nenhuma linha do usuário em `sos_alerts`; o retorno tem `status: 'resolved'`.

- [x] **C-T15** — Push: não apagar token recém-registrado (P2, depende de: nenhuma)
  - Problema: em `apps/server/src/push/notify.ts`, depois de `UNREGISTERED` o servidor faz `DELETE FROM push_tokens WHERE device_id = ?` sem conferir o token.
  - Correção: `DELETE FROM push_tokens WHERE device_id = ? AND token = ?`, com o token que foi usado no envio (nos dois pontos do arquivo).
  - Teste: `notify.test.ts`: o token foi trocado durante o envio; depois de `UNREGISTERED`, o token novo continua gravado.

- [x] **C-T16** — SOS: recriar o socket quando o token muda (P2, confirmado, depende de: C-T01)
  - Problema: em `apps/mobile/src/sos/sos-device.ts`, o socket é global e criado com o token da primeira sessão (`socket ??= ...`). Depois de Sair e parear de novo, o SOS usa o token antigo e a conexão é recusada.
  - Correção: guarde o token junto do socket; se o token da sessão for diferente, desconecte o socket antigo e crie outro. Ao sair da sessão, desconecte.
  - Teste: com `openRealtime` falso, trocar o token cria um socket novo e desconecta o antigo.

- [x] **C-T17** — Chat: não perder o texto digitado (P2, depende de: nenhuma)
  - Problema: o rascunho é limpo antes do envio. Se o `controller` ainda é `null` (`apps/mobile/src/chat/use-chat.ts`) ou o texto passa de 2000 caracteres (o servidor recusa com `VALIDATION_ERROR`), o texto se perde.
  - Correção: só limpe o rascunho depois que a mensagem entrar na fila; com `controller` nulo, não limpe. No `TextInput`, `maxLength` com o limite do esquema de `packages/shared` (não repita o número 2000 no app).
  - Teste: enviar com `controller` nulo mantém o texto; o `TextInput` tem `maxLength` igual ao limite do esquema.

- [x] **C-T18** — App: tratar promises rejeitadas (P2, depende de: nenhuma)
  - Problema: promises sem `catch`: `saveStart`, `addSpecial` e `remove` em `apps/mobile/app/(tabs)/daily.tsx`; `add` e `remove` em `apps/mobile/src/agenda/AgendaSection.tsx`; `void deps.publish(png)` em `apps/mobile/src/widget/widget-updater.ts`.
  - Correção: nas telas, capture o erro e mostre a mensagem de erro já usada no projeto (`strings.ts`); no widget, log técnico sem conteúdo.
  - Teste: com API falsa que falha, a tela mostra o erro e não lança.

## Checklist geral no aparelho (depois de todas as tarefas)

- O alarme de SOS toca com o celular no silencioso (`playsInSilentMode` só vale no iOS).
- O reenvio da posição do SOS a cada 15 s continua com a tela bloqueada.
- O widget atualiza quando o desenho muda com o app aberto em outra aba.
- O botão SOS não cobre o "Sair" do cabeçalho do chat.
