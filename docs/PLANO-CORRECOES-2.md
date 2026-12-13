# Plano de correções 2: LJ

Segunda revisão de código, feita em 2026-12-13 sobre a `main` com a C-T01 já corrigida, de novo por dois agentes independentes (servidor + `packages/shared` e app). Desta vez typecheck, lint e os 401 testes rodaram e passaram. Os itens marcados "confirmado" foram conferidos no código; "provável" depende de conferência no aparelho.

Este documento complementa `docs/PLANO-CORRECOES.md`: traz tarefas novas (`R-Txx`) e complementos a tarefas `C-Txx` que ainda não foram feitas. Os dois são executados juntos por `/executar-correcoes` (Haiku). O formato das tarefas (Problema, Cenário, Correção, Teste, Checklist no aparelho, Dúvida a perguntar) é o mesmo do primeiro plano. Decisões vão para a tabela "Decisões tomadas" de `docs/PLANO-DESENVOLVIMENTO.md`.

## Complementos a tarefas do primeiro plano

Ao executar uma destas tarefas `C-Txx`, aplique também o complemento abaixo. Ele faz parte da tarefa: entra no mesmo commit, no mesmo PR e no teste.

- **C-T03 (pareamento):**
  - Texto da opção recomendada na dúvida: troque "cobre código expirado e resposta perdida" por "cobre código expirado; se a resposta se perder, basta esperar o código expirar (10 min) e criar de novo".
  - Compare `expires_at` com `now().toISOString()`, que tem o mesmo formato ISO gravado no banco.
  - Ao apagar o casal incompleto, apague também os arquivos de mídia dele no disco (`MEDIA_DIR` e a pasta da mídia da área +18).
  - Desconecte os sockets abertos com o token antigo (no gateway, `io.in(coupleRoom(<id antigo>)).disconnectSockets(true)`).
  - A mensagem do app para código expirado avisa para esperar até 10 minutos se o código ainda não tiver expirado.
- **C-T04 e C-T05 (pausa da localização):** no app, pare a tarefa de localização em segundo plano (`pauseSharing()`, que chama `stopLocationUpdatesAsync`) **antes** de emitir `location:pause`. Senão, um `location:update` já na fila grava a posição de novo logo depois da pausa. No servidor, ignore `location:update` com `takenAt` anterior ao momento da última pausa, se for simples; senão, registre o limite no PR.
- **C-T07 (desenho):** substituir tudo por `setStrokes(incoming)` apaga da tela os lotes enviados entre o `connect` e a chegada do `drawing:state`, e os segmentos do traço em andamento já tirados do `StrokeBatcher`. Guarde os ids dos traços enviados desde o último `connect` e junte de volta ao estado recebido os que ainda não vieram nele.
- **C-T08 (área +18):** depende de **R-T10** (cursor `before` no servidor). O `after` usado na sincronização tem de ser o id da última mensagem **confirmada pelo servidor**, nunca o id de um item da fila local (o servidor devolve 400 `INVALID_CURSOR`).
- **C-T12 (auto-lock):** envolva também o `authenticate()` da biometria em `holdAutoLock` (`apps/mobile/src/vault/use-vault-unlock.ts`). Em alguns aparelhos o prompt de biometria, ou o PIN no Android abaixo do 11, leva o app a `background`, e a área fecha antes de abrir. Teste: o desbloqueio passa por `holdAutoLock`. Checklist: a área abre com biometria e com PIN.
- **C-T13 (trustProxy):** use `trustProxy: 1` (confia em um salto, o Caddy) em vez de `true`.
- **C-T14 (SOS encerrado):** depende de **R-T04**. Com a linha apagada ao encerrar, o servidor não tem como reenviar o encerramento a quem estava offline; quem resolve isso é o `sos:state` da R-T04.

## Tarefas novas

### P0

- [x] **R-T01** — Deploy: a imagem Docker do servidor não compila (P0, confirmado, depende de: nenhuma)
  - Problema: em `apps/server/Dockerfile`, o estágio `build` roda `npm ci --workspace @lj/shared --workspace @lj/server`, que não instala as devDependencies da raiz, e o `typescript` só existe lá (`package.json` da raiz). Além disso, o `tsconfig.base.json` da raiz não é copiado, e `apps/server/tsconfig.json` e `packages/shared/tsconfig.json` herdam dele.
  - Cenário: `docker compose up -d --build` para no `RUN npm run build` com `tsc: not found` e, corrigido isso, `TS5083: Cannot read file '.../tsconfig.base.json'`.
  - Correção: no estágio `build`, acrescente `COPY tsconfig.base.json ./` junto dos `package.json`, e troque o `npm ci` por `npm ci --include-workspace-root --workspace @lj/shared --workspace @lj/server`. Não mude o estágio `runtime`.
  - Teste: na nuvem não há Docker. Reproduza o estágio `build` numa pasta temporária no scratchpad: copie só os arquivos que o Dockerfile copia, rode os mesmos comandos e mostre a falha antes e o build passando depois. Cole os dois resultados no PR.
  - Checklist (usuário, na máquina dele): `docker compose -f deploy/docker-compose.yml build server` termina sem erro.

- [x] **R-T02** — Deploy: o push nunca liga em produção (P0, confirmado, depende de: nenhuma)
  - Problema: o serviço `server` de `deploy/docker-compose.yml` não recebe `FCM_SERVICE_ACCOUNT_PATH` e não monta o JSON da conta de serviço. O servidor (`apps/server/src/server.ts`) então desliga o push. O `deploy/README.md` não fala do FCM.
  - Cenário: com o app fechado, o parceiro não recebe mensagens, o alarme de SOS nem a atualização do widget.
  - Correção: no serviço `server`, `environment: FCM_SERVICE_ACCOUNT_PATH: /run/secrets/fcm.json` e o volume `./fcm-service-account.json:/run/secrets/fcm.json:ro`. No `deploy/README.md`, explique como baixar o JSON da conta de serviço no Firebase, onde colocá-lo (`deploy/fcm-service-account.json`) e que ele precisa ser legível pelo usuário `node` do container. Garanta que `deploy/fcm-service-account.json` está no `.gitignore`. Nenhum segredo em arquivo versionado.
  - Teste: `docker compose config` não está disponível na nuvem; valide o YAML com `python3 -c "import yaml,sys; yaml.safe_load(open(sys.argv[1]))" deploy/docker-compose.yml` se o PyYAML existir (sem instalar dependência no projeto); senão, confira a indentação lendo o arquivo e confira o `.gitignore` com `git check-ignore deploy/fcm-service-account.json`.
  - Checklist (usuário): com o JSON no lugar, o log do servidor não mostra "Push desligado"; com o app fechado, chega push de mensagem e de SOS.

- [x] **R-T03** — Mapa: o app pode fechar ao abrir o mapa por falta de chave do Google (P0, provável, depende de: nenhuma)
  - Problema: no Android, o `react-native-maps` sempre usa o Google Maps SDK; os tiles do OSM (`UrlTile`) só são desenhados por cima. `apps/mobile/app.config.ts` não passa chave nem usa o plugin do `react-native-maps`, que tira do manifesto o item `com.google.android.geo.API_KEY` quando não recebe chave. Sem a chave, o SDK costuma fechar o app ao criar o `MapView`. Afeta `apps/mobile/app/(tabs)/map.tsx` e `apps/mobile/app/sos-alert.tsx`.
  - Cenário: abrir a aba Mapa fecha o app; chega um SOS, a tela de alerta abre com o mapa e o app de quem recebe fecha no meio da emergência.
  - Dúvida a perguntar: "R-T03: o react-native-maps exige chave do Google Maps no Android; como seguir?" Opções:
    - "Chave gratuita do Maps SDK for Android, lida de variável de ambiente no app.config.ts, mantendo os tiles do OSM (Recomendado): muda pouco código e o Maps SDK para Android não é cobrado"
    - "Trocar por @maplibre/maplibre-react-native com OSM: sem Google, mas reescreve as duas telas e acrescenta dependência nativa"
  - Correção (se a recomendada): em `app.config.ts`, acrescente o plugin `['react-native-maps', { androidGoogleMapsApiKey: process.env.GOOGLE_MAPS_ANDROID_API_KEY }]`. Acrescente `GOOGLE_MAPS_ANDROID_API_KEY=` (sem valor) ao `.env.example` com um comentário dizendo onde criar a chave e que ela deve ser restrita ao pacote `dev.lj.app`. Atualize a skill `/build-apk` (`.claude/skills/build-apk/SKILL.md`) para lembrar de definir a variável antes do build. Se a variável não estiver definida, `app.config.ts` deve avisar com `console.warn` na hora do build.
  - Teste: teste de `app.config.ts` com a variável definida e sem ela (o plugin recebe a chave; sem ela, há o aviso).
  - Checklist no aparelho: com a chave, a aba Mapa e a tela de SOS abrem e mostram o mapa.

- [x] **R-T04** — SOS: o alarme continua tocando se o "Estou bem" chegou durante uma queda de conexão (P0, confirmado, depende de: nenhuma)
  - Problema: ao conectar (`apps/server/src/realtime/gateway.ts`, laço que emite `sos:trigger` para cada alerta ativo do parceiro), o servidor só manda alertas ativos. Nunca diz "não há mais alerta". O app (`apps/mobile/src/sos/incoming-sos.ts`, `incoming-store.ts`) não zera o estado ao reconectar, e o `sos:resolve` perdido nunca é reenviado.
  - Cenário: queda de rede durante o SOS; o parceiro toca "Estou bem"; ao reconectar, a tela cheia continua com o alarme até o app ser reiniciado.
  - Correção:
    - Em `packages/shared`: evento `sosState: 'sos:state'` com payload `{ alerts: SosAlert[] }` e esquema zod.
    - No gateway: ao conectar, troque o laço por um único `socket.emit(SOCKET_EVENTS.sosState, { alerts })` com os alertas ativos do parceiro, mesmo com a lista vazia.
    - No app: `applyIncomingSos` aceita o evento `'state'`. Se o estado for `ringing` e o id do alerta não estiver na lista, vira `ended`. Se o estado for `none` e houver alerta na lista (de outra pessoa), vira `ringing`. Continue ignorando alertas do próprio usuário (C-T01). `useSosReceiver` passa a ouvir `sos:state`.
  - Teste: `gateway.test.ts`: conexão sem alerta recebe `sos:state` com lista vazia; com alerta ativo do parceiro, recebe a lista com ele. `incoming-sos.test.ts`: `ringing` + estado vazio vira `ended`; `none` + alerta vira `ringing`; alerta próprio é ignorado.

- [x] **R-T05** — SOS: o alarme não fura o Não Perturbe (P0, confirmado, depende de: nenhuma)
  - Problema: `apps/mobile/app.config.ts` não declara `android.permission.ACCESS_NOTIFICATION_POLICY`, e nenhum pacote instalado a declara. Sem ela, o Android não lista o LJ em "Acesso ao Não Perturbe", então `openDndAccessSettings` (`apps/mobile/src/sos/dnd-access.ts`) abre uma lista sem o app, e o `bypassDnd` do canal de alarme nunca vale. Fere a decisão da F5-T06.
  - Correção: em `app.config.ts`, `android.permissions: ['android.permission.ACCESS_NOTIFICATION_POLICY']`. Não remova as permissões que os plugins já acrescentam.
  - Teste: teste de `app.config.ts`: a permissão está na lista.
  - Checklist no aparelho: o LJ aparece em "Acesso ao Não Perturbe"; com o acesso dado e o celular em Não Perturbe, o push de SOS toca.

### P1

- [ ] **R-T06** — Servidor: rota para o aparelho apagar o próprio token de push (P1, confirmado, depende de: nenhuma)
  - Problema: só existe `PUT /api/v1/devices/push-token` (`apps/server/src/push/routes.ts`). Ao sair, o aparelho continua recebendo push do casal.
  - Correção: `DELETE /api/v1/devices/push-token`, autenticada com o mesmo `requireAuth`, que apaga a linha de `push_tokens` do aparelho do token usado. Responde 204, também quando não havia token. Caminho e cliente no app (`apps/mobile/src/api/endpoints.ts`).
  - Teste: `routes.test.ts`: sem token, 401; com token, a linha some e a resposta é 204; chamada repetida também dá 204.

- [ ] **R-T07** — App: "Sair" deixa localização, push e lembretes ligados (P1, confirmado, depende de: R-T06)
  - Problema: `signOut` (`apps/mobile/src/auth/session.tsx`) só apaga a sessão. A tarefa de localização em segundo plano continua (notificação fixa e GPS ligado), o token de push continua no servidor e os lembretes da agenda continuam agendados.
  - Cenário: a pessoa toca em Sair e o celular segue com a notificação de localização, gastando bateria, e recebendo push do casal.
  - Correção: no `signOut`, nesta ordem, cada passo com o erro capturado sem impedir os seguintes:
    1. Chamar `DELETE /devices/push-token` (R-T06) enquanto o token ainda existe.
    2. Parar a tarefa de localização se estiver rodando (`pauseSharing()` de `apps/mobile/src/location/location-sharing.ts`).
    3. Cancelar as notificações agendadas da agenda e apagar o que estiver guardado sobre elas (veja `apps/mobile/src/agenda/reminders.ts` e `device-scheduler.ts`).
    4. `clearSession()`.
  - Teste: com dependências falsas, `signOut` chama os quatro passos na ordem, e uma falha num passo não impede os seguintes.
  - Checklist no aparelho: depois de Sair, a notificação de localização some e não chega mais push.

- [ ] **R-T08** — Área +18: cada foto é baixada e decifrada várias vezes (P1, confirmado, depende de: nenhuma)
  - Problema: o efeito em `apps/mobile/src/vault/VaultScreen.tsx` ("Abre as fotos que ainda não estão em memória") depende de `[items, opened]` e começa um download para toda foto ainda ausente de `opened`, inclusive as que já estão baixando. Cada foto que termina dispara de novo as pendentes (cerca de N²/2 downloads de até 10 MB). Uma foto com falha é baixada de novo a cada mudança, e o resultado é aplicado mesmo depois de desmontar.
  - Correção: um `useRef<Set<string>>` com os ids em andamento ou que falharam; pule esses ids. Ignore o resultado depois do unmount (flag no cleanup do efeito ou ref de montado).
  - Teste: com API falsa, 3 fotos geram exatamente 3 downloads, mesmo com as fotos terminando uma a uma; uma foto que falha não é baixada de novo.

- [ ] **R-T09** — Área +18: arquivos sem cifra podem ficar no cache (P1, provável, depende de: C-T06)
  - Problema:
    - Se a área fecha durante uma gravação de áudio (tela bloqueada, app em segundo plano), o componente desmonta e o `.m4a` parcial fica no cache sem cifra; ninguém para o gravador nem apaga o arquivo (`apps/mobile/src/vault/VaultScreen.tsx`).
    - Áudio e vídeo decifrados ficam em `Paths.cache` (`apps/mobile/src/vault/private-files.device.ts`), registrados só em memória. Se o processo morre com a área aberta, `clear()` não roda e os arquivos ficam decifrados no cache.
  - Correção: grave os arquivos decifrados numa subpasta própria (`Paths.cache` + `lj-vault/`) e apague a subpasta inteira ao abrir e ao fechar a área. No unmount com gravação em andamento, pare o gravador e apague o arquivo dele. Não mude a gravação fora da área.
  - Teste: com o sink falso, abrir a área limpa a subpasta; desmontar com gravação ativa para e apaga o arquivo.
  - Checklist no aparelho: forçar o fechamento do app com um vídeo da área aberto; ao abrir de novo, a subpasta está vazia.

- [ ] **R-T10** — Servidor: buscar mensagens anteriores com cursor `before` (P1, confirmado, depende de: nenhuma)
  - Problema: as queries de listagem (`packages/shared/src/messages.ts` e `packages/shared/src/vault.ts`) só aceitam `after`. Sem ele, o servidor devolve as últimas `limit` (máximo 100) e não há como buscar o que veio antes (`apps/server/src/messages/messages.ts` e `apps/server/src/vault/vault.ts`).
  - Cenário: o histórico mais antigo do chat e da área +18 fica inacessível.
  - Correção: `before: z.uuid().optional()` nos dois esquemas de query, recusando `after` e `before` juntos com `VALIDATION_ERROR`. Com `before`, `WHERE seq < <seq do cursor> ORDER BY seq DESC LIMIT ?` e devolva em ordem crescente. Cursor desconhecido dá 400 `INVALID_CURSOR`, como o `after`.
  - Teste: `messages.test.ts` e o teste equivalente da área: 120 mensagens; a última página, depois `before` do primeiro id dela, traz as anteriores sem repetir; `after` e `before` juntos dão 400.

- [ ] **R-T11** — Chat: carregar mensagens anteriores ao rolar para cima (P1, confirmado, depende de: R-T10)
  - Problema: o chat (`apps/mobile/src/chat/chat-controller.ts` e a tela `apps/mobile/app/(tabs)/chat.tsx`) só mostra a última página.
  - Correção: ao chegar ao topo da lista, buscar com `before=<id da mensagem mais antiga confirmada>` e juntar sem duplicar. Pare quando a resposta vier com menos itens que o `limit`. Indicador de carregamento conforme `docs/DESIGN.md`.
  - Teste: com API falsa, carregar anteriores junta na ordem certa, não duplica e para no fim.

- [ ] **R-T12** — Chat: mensagens fora de ordem quando chegam durante o carregamento (P1, provável, depende de: nenhuma)
  - Problema: `mergeServerMessages` (`apps/mobile/src/chat/chat-controller.ts`) só junta no fim, sem ordenar. Uma mensagem que chega por socket enquanto `loadLatest` ou `syncAfterLast` está em andamento entra antes das mais antigas vindas pelo REST, e o "último" usado como cursor fica errado.
  - Correção: depois de juntar, ordene por `createdAt` e depois por `id`. O cursor do `syncAfterLast` passa a ser a última mensagem confirmada nessa ordem. Itens da fila local (ainda não confirmados) continuam no fim.
  - Teste: mensagem por socket durante um `loadLatest` pendente; depois do merge, a ordem é cronológica e o cursor é o da mensagem mais nova.

### P2

- [ ] **R-T13** — Servidor: mídia da área +18 inteira na memória (P2, provável, depende de: nenhuma)
  - Problema: o upload da área (`apps/server/src/vault/media-routes.ts`) junta o arquivo inteiro num Buffer (até cerca de 50 MB, mais a cópia da concatenação), e o download (`apps/server/src/vault/media.ts`) usa `readFileSync`. Na máquina de 1 GB, dois vídeos ao mesmo tempo podem estourar a memória.
  - Correção: no upload, grave o stream direto no arquivo final (via arquivo temporário e `rename`), contando os bytes e abortando acima do limite; no download, `createReadStream`, mantendo o suporte a `Range` se já existir. Mesmo comportamento externo: status, cabeçalhos e limites.
  - Teste: os testes atuais da mídia da área continuam passando; upload acima do limite dá o mesmo erro de hoje e não deixa arquivo parcial.

- [ ] **R-T14** — Listas: o texto some quando o envio falha (P2, confirmado, depende de: nenhuma)
  - Problema: `apps/mobile/src/lists/ListsSection.tsx` limpa o campo antes de saber se `send` deu certo. Sem conexão o texto some; se o ack só deu timeout, digitar de novo cria um item duplicado.
  - Correção: limpe o campo só quando o envio der certo; em falha, mantenha o texto e mostre o erro já usado no projeto (`strings.ts`).
  - Teste: com `send` falhando, o texto continua no campo.

- [ ] **R-T15** — Desenho: traço deslocado quando começa sobre o texto de dica (P2, confirmado, depende de: nenhuma)
  - Problema: em `apps/mobile/app/(tabs)/drawing.tsx`, `locationX/locationY` vêm relativos ao elemento tocado. Começar o traço em cima do `<Text>` de dica, centralizado, desloca o desenho.
  - Correção: `pointerEvents="none"` no texto de dica (e em qualquer outro elemento decorativo sobre a área de desenho).
  - Teste: o texto de dica tem `pointerEvents="none"`.

- [ ] **R-T16** — Widget: não tenta de novo depois de falhar (P2, confirmado, depende de: nenhuma)
  - Problema: em `apps/mobile/src/widget/widget-updater.ts`, `lastKey` é gravado antes de `publish` terminar. Se `publish` falhar, o mesmo desenho nunca é publicado de novo.
  - Correção: grave `lastKey` só depois de `publish` dar certo. Em falha, log técnico sem conteúdo (combina com a C-T18; se ela já tiver sido feita, só ajuste a ordem).
  - Teste: `publish` falha uma vez; a próxima atualização com o mesmo desenho tenta publicar de novo.

- [ ] **R-T17** — Chat: "Lido" desatualizado depois de reconectar (P2, confirmado, depende de: nenhuma)
  - Problema: um `message:read` perdido durante a queda não é recuperado. `syncAfterLast` só traz mensagens mais novas, então o `readAt` das já carregadas fica velho até reiniciar o app.
  - Correção: no reconectar, além do `syncAfterLast`, busque de novo a última página e atualize `readAt` das mensagens que já estão na tela, juntando por id.
  - Teste: mensagem própria sem `readAt`; ao reconectar, a última página traz `readAt` e a tela passa a mostrar "Lido".

- [ ] **R-T18** — Agenda: lembrete de compromisso do parceiro só é agendado ao abrir "Dia a dia" (P2, confirmado, depende de: nenhuma)
  - Problema: `apps/mobile/src/agenda/AgendaSection.tsx` só sincroniza os lembretes ao montar. Um compromisso criado pelo parceiro só ganha lembrete neste celular se a pessoa abrir a aba antes da hora.
  - Correção: sincronize os lembretes também ao abrir o app e ao voltar para o primeiro plano, no `apps/mobile/app/(tabs)/_layout.tsx`, reaproveitando a mesma função de sincronização.
  - Teste: montar o layout das abas chama a sincronização dos lembretes.
  - Checklist no aparelho: o parceiro cria um compromisso; sem abrir "Dia a dia", o lembrete toca na hora.
