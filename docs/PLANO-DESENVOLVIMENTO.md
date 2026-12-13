# Plano de desenvolvimento: LJ

> Executado tarefa por tarefa com `/executar-plano` (Haiku), um PR empilhado por tarefa. A fase final é executada com `/validar-e-limpar` (Sonnet). Dúvidas seguem `.claude/rules/asking-questions.md`.

## 1. Objetivo e escopo

**Objetivo:** MVP de um app privado para um casal (dois celulares Android), com servidor próprio numa máquina gratuita da AWS.

**Dentro do escopo**
- Pareamento dos dois aparelhos e autenticação.
- Mensagens: texto, áudio gravado, vídeo gravado e foto.
- Área +18 escondida dentro das mensagens: gesto secreto + biometria, criptografia ponta a ponta, mídia fora da galeria.
- Desenho ao vivo: o que um desenha aparece no celular do outro, inclusive num widget da tela inicial.
- Localização compartilhada.
- Dia a dia: contador de dias juntos e datas especiais, listas compartilhadas, humor/status do dia, agenda do casal.
- Notificações push.
- Botão de emergência (SOS): segurar 2 s no topo de qualquer tela envia um alerta com a localização ao vivo para o outro celular.
- Tema visual vinho e creme (`docs/DESIGN.md`), com cores invertidas na área +18.
- Script de deploy (Docker Compose + Caddy) e backup, executados manualmente pelo usuário.

**Fora do escopo**
- Pet virtual.
- iPhone e lojas de apps (Play Store, App Store). Distribuição só por APK.
- Mais de um casal, cadastro público.
- Chamadas de voz ou vídeo ao vivo (só mensagens gravadas). Está em "Sugestões fora do escopo".

## 2. Premissas e restrições

- **Prazo:** sem prazo fixo. Estimativas em dias de trabalho, sem datas.
- **Equipe:** uma pessoa (o usuário), com o Claude Code executando as tarefas na nuvem.
- **Stack:** Expo (React Native) + TypeScript; Node 22 + Fastify + Socket.IO + SQLite; monorepo npm workspaces.
- **Servidor:** máquina gratuita da AWS com ~1 GB de RAM e disco limitado. O plano gratuito da AWS para contas novas mudou em 2025 (créditos por tempo limitado). O usuário deve conferir em aws.amazon.com/free quanto tempo a máquina fica sem custo. Vídeo consome disco: limite de tamanho e compressão no aparelho.
- **Ambiente do Claude:** nuvem, sem Android SDK, emulador ou celular. O que depende do aparelho vira checklist manual no PR.
- **Dependências externas:** Firebase Cloud Messaging (gratuito) para push no Android, que exige `google-services.json` gerado pelo usuário `[PREENCHER]`. Domínio ou DNS para o HTTPS do Caddy `[PREENCHER]`.

## 3. Arquitetura e decisões técnicas

```mermaid
flowchart LR
  subgraph A[Celular A - app Expo]
    UA[Telas] --> CA[Cliente REST + Socket.IO]
    UA --> KA[Cripto +18 / chaves locais]
    WA[Widget de desenho]
  end
  subgraph B[Celular B - app Expo]
    UB[Telas] --> CB[Cliente REST + Socket.IO]
    UB --> KB[Cripto +18 / chaves locais]
    WB[Widget de desenho]
  end
  subgraph AWS[Máquina AWS - Docker Compose]
    CADDY[Caddy HTTPS] --> API[Fastify REST /api/v1]
    CADDY --> WS[Socket.IO]
    API --> DB[(SQLite)]
    WS --> DB
    API --> FS[(Mídia em disco)]
  end
  CA <--> CADDY
  CB <--> CADDY
  API --> FCM[Firebase Cloud Messaging]
  FCM --> A
  FCM --> B
```

**Decisões tomadas no setup**
- App nativo com Expo; APK gerado localmente com Gradle (`npx expo prebuild` + `./gradlew assembleRelease`), sem EAS pago.
- Servidor Node + Fastify + Socket.IO + SQLite (leve para 1 GB de RAM).
- Mídia em disco no próprio servidor, servida só por rota autenticada.
- Área +18 com criptografia ponta a ponta; o servidor só vê texto cifrado.
- Acesso à área +18 por gesto secreto + biometria do aparelho.
- Deploy manual com Docker Compose + Caddy.
- Tema vinho e creme, sem branco puro; área +18 com o tema invertido (`docs/DESIGN.md`).
- SOS: alerta para o parceiro com localização ao vivo, disparado ao segurar 2 s o botão fixo no topo de todas as telas.

**Decisões em aberto** (o Haiku pergunta ao chegar na tarefa; quem decide é o usuário)
- Biblioteca de criptografia e troca de chaves da área +18 (F3-T01).
- Biblioteca do widget Android (F4-T04).
- Histórico de localização: guardar ou só a última posição (F5-T02).
- ~~ORM/migrações do SQLite (F1-T02).~~ Decidido em F1-T02: better-sqlite3 + migrações SQL próprias (ver "Decisões tomadas").
- SOS: se ignora a pausa da localização (F5-T05) e se toca alarme mesmo no modo Não Perturbe (F5-T06).

## 4. Fases e marcos

| Fase | Objetivo | Entregáveis | Critério de aceite | Estimativa |
|---|---|---|---|---|
| F1 Fundação | Algo que roda de ponta a ponta | Monorepo, servidor com pareamento e auth, chat de texto em tempo real, tema visual, deploy | Dois clientes trocam mensagem de texto via servidor local; testes passam | ~7 dias |
| F2 Mídia e push | Mensagens ricas | Foto, áudio, vídeo, notificações | Upload e download autenticados testados; push no aparelho (checklist) | ~5 dias |
| F3 Área +18 | Espaço íntimo seguro | Cripto E2E, acesso escondido, mídia privada | Servidor só recebe texto cifrado (teste); checklist no aparelho | ~6 dias |
| F4 Desenho | Desenho ao vivo e widget | Tela de desenho, sincronização, widget | Traços chegam ao outro cliente (teste); widget no aparelho (checklist) | ~5 dias |
| F5 Localização e SOS | Localização compartilhada e emergência | Envio em segundo plano, mapa, pausa, botão SOS e alerta no outro celular | Eventos de localização e SOS testados; checklist no aparelho | ~6.5 dias |
| F6 Dia a dia | Rotina do casal | Contador e datas, listas, humor, agenda | Rotas e eventos testados | ~5 dias |
| FV Validação e limpeza | Projeto enxuto e validado | PR de limpeza com inventário | Testes, lint, typecheck e build passam como na linha de base | ~1 dia |

Estimativas aproximadas para orientar a ordem, não são compromisso.

## 5. Backlog por fase

Formato: `- [ ] ID — descrição (prioridade, estimativa, depende de)`, seguido de arquivos e critério de aceite.

### F1 — Fundação

- [x] **F1-T01** — Criar o monorepo com npm workspaces, TypeScript strict, ESLint, Prettier, Vitest e scripts raiz (P0, 1d, depende de: —)
  - Arquivos: `package.json` (workspaces `apps/*`, `packages/*`; scripts `test`, `lint`, `typecheck`, `build`), `tsconfig.base.json`, `eslint.config.mjs`, `.prettierrc`, `.env.example`, `packages/shared/` (package com `src/index.ts` e um teste), `README.md` curto.
  - Aceite: `npm install && npm run lint && npm run typecheck && npm test` passam na raiz. Atualizar a tabela "Comandos" do `CLAUDE.md` tirando "não verificados" dos comandos que agora existem.

- [x] **F1-T02** — Criar o servidor Fastify com `/health`, conexão SQLite e sistema de migrações (P0, 1d, depende de: F1-T01)
  - Arquivos: `apps/server/` (`src/app.ts`, `src/server.ts`, `src/db/`, `src/db/migrations/`), scripts `dev`, `build`, `start`, `migrate`.
  - Dúvida a perguntar: "F1-T02: como gerenciar o SQLite e as migrações?" Opções: "better-sqlite3 + migrações SQL próprias (Recomendado): mais leve, sem dependência pesada" / "Drizzle ORM + drizzle-kit: tipos gerados, mais dependências" / "Kysely + migrações do Kysely: query builder tipado, meio-termo".
  - Aceite: `npm test -w apps/server` cobre `GET /health` (200) e a aplicação das migrações num banco temporário; `npm run build -w apps/server` passa.

- [x] **F1-T03** — Pareamento dos dois aparelhos e autenticação por token (P0, 1d, depende de: F1-T02)
  - Arquivos: `apps/server/src/auth/`, migração `users`/`devices`/`tokens`, `packages/shared/src/auth.ts`.
  - Comportamento: o primeiro aparelho cria o casal e recebe um código de pareamento (uso único, expira em 10 min); o segundo entra com o código. Depois disso, novos pareamentos são recusados. Tokens aleatórios guardados como hash; rate limit nas rotas de pareamento.
  - Aceite: testes cobrem criar casal, parear o segundo, recusar o terceiro, código expirado, rota protegida sem token (401) e com token (200).

- [x] **F1-T04** — Gateway Socket.IO autenticado e mensagens de texto persistidas (P0, 1d, depende de: F1-T03)
  - Arquivos: `apps/server/src/realtime/`, `apps/server/src/messages/`, migração `messages`, `packages/shared/src/events.ts`.
  - Comportamento: `message:new` com id gerado no cliente e acknowledgement; `GET /api/v1/messages?after=<id>` para recuperar o que foi perdido; `message:read`.
  - Aceite: teste com dois `socket.io-client`: A envia e B recebe; reenvio com o mesmo id não duplica; conexão sem token é recusada.

- [x] **F1-T05** — Criar o app Expo com Expo Router, telas de pareamento e chat de texto (P0, 1.5d, depende de: F1-T04)
  - Arquivos: `apps/mobile/` (template Expo TypeScript, `app/`, `src/api/`, `src/realtime/`, `src/strings.ts`), jest-expo configurado.
  - Nome exibido no celular: **LJ** (`expo.name`).
  - Ícone e splash: usar `assets/brand/` (ver `assets/brand/README.md`): `icon.png`, `adaptive-icon.png` com fundo `#FFFFFF` e `splash-icon.png`, copiados para `apps/mobile/assets/` e referenciados no `app.config.ts`.
  - Comportamento: parear, guardar o token em `expo-secure-store`, abas (Mensagens, Dia a dia, Desenho, Mapa, com as não implementadas vazias), chat de texto com fila offline e reconexão.
  - Aceite: `npm test -w apps/mobile` cobre a fila offline e o cliente de API; `npm run typecheck` passa. Checklist manual no PR: parear dois aparelhos e trocar mensagens.

- [x] **F1-T06** — Deploy: Dockerfile do servidor, Docker Compose, Caddyfile, scripts de deploy e backup e guia (P1, 0.5d, depende de: F1-T02)
  - Arquivos: `apps/server/Dockerfile`, `deploy/docker-compose.yml`, `deploy/Caddyfile`, `deploy/backup.sh`, `deploy/README.md` (passo a passo para o usuário criar a máquina, abrir portas 80/443, configurar DNS e rodar).
  - Restrição: o Claude não executa nada no servidor. Volume persistente para `data/` (SQLite e mídia); porta do Node não exposta.
  - Aceite: `docker compose -f deploy/docker-compose.yml config` valida (se o Docker existir no ambiente; senão, revisão no PR). `[PREENCHER]` domínio no `.env.example`.

- [x] **F1-T07** — Tema visual: tokens de cor (claro e invertido), fontes e componentes base (P0, 1d, depende de: F1-T05)
  - Arquivos: `apps/mobile/src/theme/` (tokens, `ThemeProvider` com tema `light` e `inverted`), `apps/mobile/src/components/` (`Header`, `Card`, `Chip`, `PrimaryButton`, `Fab`, `MessageBubble`, `TabBar`), fontes Lora e Inter, telas da F1-T05 adaptadas.
  - Especificação: `docs/DESIGN.md` seções 1 a 3. O cabeçalho já reserva o lugar do botão SOS (o botão em si é F5-T05).
  - Aceite: teste que nenhum token do tema é `#FFFFFF`; teste de contraste mínimo 4.5:1 de `text`/`background` e `onPrimary`/`primary` nos dois temas; teste do `ThemeProvider` trocando para `inverted`; `npm run typecheck` passa. Checklist: telas de pareamento e chat com o tema no aparelho.

### F2 — Mídia e push

- [x] **F2-T01** — Upload e download autenticados de mídia no servidor (P0, 1d, depende de: F1-T04)
  - Arquivos: `apps/server/src/media/`, migração `media`.
  - Comportamento: `POST /api/v1/media` (multipart, limite de tamanho por tipo, nome gerado pelo servidor), `GET /api/v1/media/:id` com auth e suporte a `Range` (vídeo).
  - Aceite: testes cobrem upload válido, tipo recusado, tamanho excedido, download sem token (401) e com `Range` (206).

- [x] **F2-T02** — Mensagens de foto no app (P1, 1d, depende de: F2-T01, F1-T05, F1-T07)
  - Arquivos: `apps/mobile/src/media/`, tela de chat.
  - Aceite: teste da fila de upload; checklist: enviar foto da câmera e da galeria.

- [x] **F2-T03** — Mensagens de áudio gravado (P0, 1d, depende de: F2-T01, F1-T05, F1-T07)
  - Arquivos: `apps/mobile/src/media/audio*`.
  - Aceite: teste do estado do gravador e do player (com mocks); checklist: gravar, enviar e ouvir.

- [x] **F2-T04** — Mensagens de vídeo gravado com compressão no aparelho (P0, 1d, depende de: F2-T01, F1-T05, F1-T07)
  - Arquivos: `apps/mobile/src/media/video*`.
  - Dúvida a perguntar: "F2-T04: qual limite de duração do vídeo?" Opções: "60 s e compressão média (Recomendado): poupa o disco da AWS" / "3 min e compressão média" / "Sem limite, só compressão".
  - Aceite: teste da validação de tamanho e duração; checklist: gravar, enviar e assistir com streaming.

- [x] **F2-T05** — Notificações push via Firebase Cloud Messaging (P1, 1d, depende de: F1-T04, F1-T05)
  - Arquivos: `apps/server/src/push/`, `apps/mobile/src/push/`, `app.config.ts` (plugin de notificações).
  - Pré-requisito `[PREENCHER]`: o usuário cria o projeto no Firebase e fornece `google-services.json` (fora do git) e a credencial do servidor por variável de ambiente.
  - Aceite: teste do servidor com o envio mockado (notificação de texto mostra o remetente; de mídia, o tipo; nunca conteúdo +18); checklist no aparelho.

### F3 — Área +18 escondida

- [x] **F3-T01** — Módulo de criptografia ponta a ponta e troca de chaves no pareamento (P0, 2d, depende de: F1-T03, F1-T05).
  - Arquivos: `apps/mobile/src/crypto/`, `packages/shared/src/crypto-envelope.ts` (formato do envelope cifrado).
  - Dúvida a perguntar: "F3-T01: como fazer a criptografia da área +18?" Opções: "libsodium (react-native-libsodium) com chave do casal trocada por QR code presencial (Recomendado): algoritmos maduros e a chave nunca passa pelo servidor" / "libsodium com troca de chaves públicas pelo servidor: mais prático, mas depende de confiar no servidor na troca" / "@noble/ciphers em JS puro: sem módulo nativo, mais lento para vídeo".
  - Aceite: testes de ida e volta para texto e arquivo; teste que falha se o payload enviado contiver o texto puro. Chave guardada só em `expo-secure-store`.

- [x] **F3-T02** — Servidor: canal +18 que guarda e repassa só envelopes cifrados (P0, 1d, depende de: F3-T01, F2-T01)
  - Arquivos: `apps/server/src/vault/`, migração `vault_messages`.
  - Aceite: testes garantem que o servidor rejeita payload sem o formato de envelope e não expõe nada além de metadados mínimos; push dessa área é genérico.

- [x] **F3-T03** — Acesso escondido: gesto secreto na tela de mensagens + biometria (P0, 1d, depende de: F1-T05)
  - Arquivos: `apps/mobile/src/vault/unlock*`, tela de mensagens.
  - Dúvida a perguntar: "F3-T03: qual gesto abre a área escondida?" Opções: "Pressionar e segurar o título da conversa por 2 s (Recomendado): invisível e difícil de acionar sem querer" / "Toque triplo no avatar" / "Desenhar um padrão no fundo do chat".
  - Aceite: teste da máquina de estados (fechada → biometria → aberta → fecha ao ir para segundo plano); checklist no aparelho.

- [x] **F3-T04** — Tela da área +18 com texto e mídia cifrados, FLAG_SECURE e cache privado (P0, 2d, depende de: F3-T02, F3-T03, F2-T02, F2-T03, F2-T04, F1-T07) Concluída no escopo texto e foto cifrados; áudio e vídeo da área ficam em F3-T05 e a fila offline em F3-T06.
  - Arquivos: `apps/mobile/app/(vault)/`, `apps/mobile/src/vault/`.
  - Visual: tema invertido (`docs/DESIGN.md` seção 4) aplicado só nas telas da área.
  - Aceite: testes garantem que nada é salvo via `MediaLibrary` e que o cache é apagado ao fechar; revisão do `privacy-auditor` no PR; teste que as telas da área usam o tema `inverted` e voltam ao `light` ao sair; checklist: print bloqueado, sem preview nos recentes, sem preview na notificação.

- [x] **F3-T05** — Áudio e vídeo da área +18 cifrados, com a mesma regra de mídia da F3-T04 (P0, 1.5d, depende de: F3-T04, F2-T03, F2-T04)
  - Arquivos: `apps/mobile/src/vault/`, `apps/server/src/vault/`, `packages/shared/src/vault.ts`.
  - Aceite: teste de ida e volta da mídia cifrada; teste de que o servidor só guarda bytes opacos; limite de tamanho igual ao da mídia comum; nada vai para a galeria; checklist no aparelho com gravação e reprodução dentro da área.

- [x] **F3-T06** — Fila offline cifrada da área: mensagens sem conexão guardadas cifradas no aparelho e reenviadas ao reconectar (P1, 1d, depende de: F3-T04)
  - Arquivos: `apps/mobile/src/vault/`, `apps/mobile/src/crypto/`.
  - Aceite: teste de que a fila no aparelho guarda só envelopes cifrados; teste de reenvio sem duplicar (usa o id da mensagem, já idempotente no servidor); nada em texto claro no armazenamento; checklist no aparelho com modo avião.

- [x] **F3-T07** — Hardening de privacidade: overlay ao ir para o segundo plano, URLs de mídia fora dos logs de acesso e formato seguro do log de erro 500 (P1, 1d, depende de: F3-T04)
  - Arquivos: `apps/mobile/src/vault/`, `apps/server/src/app.ts`, `apps/server/src/`.
  - Aceite: `privacy-auditor` revisa o PR; teste de que o log de acesso não contém caminho de mídia nem cursor; teste de que o erro 500 não grava o objeto de erro inteiro; checklist no aparelho com os recentes.

### F4 — Desenho ao vivo

- [x] **F4-T01** — Servidor: eventos de desenho e persistência do último desenho (P0, 1d, depende de: F1-T04)
  - Arquivos: `apps/server/src/drawing/`, migração `drawings`, eventos `drawing:stroke` e `drawing:clear` em `packages/shared`.
  - Aceite: teste com dois clientes: lote de traços chega ao outro; quem conecta depois recebe o estado atual.

- [x] **F4-T02** — Tela de desenho com Skia, envio em lotes e recepção ao vivo (P0, 1.5d, depende de: F4-T01, F1-T05, F1-T07)
  - Arquivos: `apps/mobile/app/(tabs)/drawing.tsx`, `apps/mobile/src/drawing/`.
  - Aceite: teste do agrupamento de pontos em lotes (throttle); checklist: desenhar num celular e ver no outro.

- [x] **F4-T03** — Gerar imagem do desenho atual para o widget (P1, 0.5d, depende de: F4-T02)
  - Arquivos: `apps/mobile/src/drawing/snapshot*`.
  - Aceite: teste da função que gera o PNG a partir dos traços (com mock do Skia).

- [x] **F4-T04** — Widget Android na tela inicial mostrando o último desenho do outro (P1, 2d, depende de: F4-T03, F2-T05) Código pronto: com o app fechado, um push silencioso de dados (`kind: drawing`) acorda a tarefa em segundo plano, que busca o desenho e atualiza o widget; a validação no aparelho é checklist manual no PR.
  - Arquivos: `apps/mobile/src/widget/`, config plugin no `app.config.ts`.
  - Dúvida a perguntar: "F4-T04: como implementar o widget Android?" Opções: "Biblioteca react-native-android-widget com config plugin do Expo (Recomendado): widget em JSX, sem código nativo próprio; confirmar compatibilidade com a versão do Expo" / "Módulo nativo próprio em Kotlin (Expo Modules API): controle total, mais trabalho" / "Sem widget; só notificação com a imagem".
  - Atualização do widget: push silencioso ou tarefa em segundo plano quando chega desenho novo.
  - Aceite: `npm run typecheck` e testes passam; checklist: o widget atualiza com o app fechado.

### F5 — Localização compartilhada e SOS

- [x] **F5-T01** — Envio de localização em segundo plano, com pausa (P0, 1.5d, depende de: F1-T05)
  - Arquivos: `apps/mobile/src/location/` (`expo-location` + `expo-task-manager`), permissões no `app.config.ts`.
  - Aceite: teste da lógica que só envia quando a posição muda além de um limiar ou passa um intervalo; checklist: permissão "sempre", ícone de pausa, consumo de bateria aceitável num dia.

- [x] **F5-T02** — Servidor: receber e repassar localização (P0, 0.5d, depende de: F1-T04)
  - Arquivos: `apps/server/src/location/`, evento `location:update`.
  - Dúvida a perguntar: "F5-T02: o servidor guarda histórico de localização?" Opções: "Só a última posição de cada um (Recomendado): menos dado sensível guardado" / "Histórico das últimas 24 h" / "Histórico completo".
  - Aceite: testes do repasse e do armazenamento conforme a decisão; logs sem coordenadas.

- [x] **F5-T03** — Tela de mapa com a posição dos dois (P1, 1d, depende de: F5-T01, F5-T02, F1-T07)
  - Arquivos: `apps/mobile/app/(tabs)/map.tsx`.
  - Dúvida a perguntar: "F5-T03: qual mapa usar?" Opções: "react-native-maps com OpenStreetMap (Recomendado): sem chave de API do Google" / "react-native-maps com Google Maps: visual familiar, exige chave de API no Google Cloud".
  - Aceite: teste do componente com posições mockadas; checklist no aparelho.

- [x] **F5-T04** — Servidor: eventos de SOS e push de alta prioridade (P0, 1d, depende de: F5-T02, F2-T05)
  - Arquivos: `apps/server/src/sos/`, migração `sos_alerts`, eventos `sos:trigger`, `sos:location`, `sos:resolve` em `packages/shared`.
  - Comportamento: `sos:trigger` (com localização) cria um alerta ativo e envia ao parceiro um evento Socket.IO e um push FCM de prioridade alta; `sos:location` repassa a posição atualizada; `sos:resolve` ("Estou bem") encerra o alerta e avisa o parceiro. Um alerta ativo por pessoa; disparo repetido não duplica.
  - Aceite: testes com dois clientes cobrindo disparo, repasse de localização, encerramento, disparo duplicado e push mockado com prioridade alta; logs sem coordenadas.

- [x] **F5-T05** — App: botão SOS fixo no cabeçalho (segurar 2 s) e envio da localização ao vivo (P0, 1d, depende de: F5-T04, F5-T01, F1-T07)
  - Arquivos: `apps/mobile/src/sos/` (`SosButton`, estado do alerta), `Header` do tema.
  - Especificação: `docs/DESIGN.md` seção 5. Botão em todas as telas, inclusive na área +18; anel de progresso de 2 s; vibração; faixa "SOS enviado" com "Estou bem". Após o disparo, envia a localização a cada 15 s por até 30 min ou até "Estou bem".
  - Dúvida a perguntar: "F5-T05: o SOS envia a localização mesmo se o compartilhamento estiver pausado?" Opções: "Sim, o SOS ignora a pausa (Recomendado): numa emergência a posição é o que importa" / "Não, respeita a pausa e envia só o alerta".
  - Aceite: testes do gesto (soltar antes de 2 s não dispara; 2 s dispara uma vez), do intervalo de envio e do encerramento; checklist: segurar o botão em várias telas, inclusive na área +18.

- [x] **F5-T06** — App: receber o SOS com alarme em tela cheia e mapa ao vivo (P0, 1.5d, depende de: F5-T05, F5-T03) Concluída no código: com o app aberto, o alarme toca em loop, vibra e abre a tela cheia com o mapa; testes cobrem os três estados. Com o app fechado, a tela cheia nativa fica como item de checklist no aparelho (ver decisão de 2026-12-13).
  - Arquivos: `apps/mobile/src/sos/receiver*`, canal de notificação de alarme no `app.config.ts`, tela `app/sos-alert.tsx`.
  - Comportamento: notificação de alta prioridade com som de alarme mesmo no silencioso, vibração contínua e abertura em tela cheia; tela com mapa e posição ao vivo, horário do disparo e aviso quando o parceiro tocar "Estou bem".
  - Dúvida a perguntar: "F5-T06: o alarme do SOS deve tocar mesmo com o celular em Não Perturbe?" Opções: "Sim, pedindo a permissão de acesso ao Não Perturbe na configuração (Recomendado): emergência não pode ser silenciada" / "Não, só toca se o celular não estiver em Não Perturbe".
  - Aceite: teste do tratamento do evento e do estado da tela (ativo, atualizado, encerrado); checklist: com o app fechado e o celular no silencioso, o alarme toca e a tela abre.

### F6 — Dia a dia

- [x] **F6-T01** — Contador de dias juntos e datas especiais com contagem regressiva (P1, 1d, depende de: F1-T05, F1-T07)
  - Arquivos: `apps/server/src/dates/`, `apps/mobile/app/(tabs)/daily/`.
  - `[PREENCHER]` data de início do relacionamento (configurada no app, não no código).
  - Aceite: testes do cálculo de dias e da próxima data (inclusive anos bissextos e datas anuais).

- [x] **F6-T02** — Listas compartilhadas (compras e tarefas) em tempo real (P1, 1.5d, depende de: F1-T04, F1-T05, F1-T07)
  - Arquivos: `apps/server/src/lists/`, `apps/mobile/src/lists/`.
  - Aceite: testes com dois clientes: item criado, marcado e removido sincroniza; edição simultânea resolve por última escrita com timestamp do servidor.

- [x] **F6-T03** — Humor/status do dia (P2, 0.5d, depende de: F1-T04, F1-T05, F1-T07)
  - Arquivos: `apps/server/src/mood/`, `apps/mobile/src/mood/`.
  - Aceite: teste do evento `mood:update` e da exibição do humor do outro.

- [x] **F6-T04** — Agenda do casal com lembretes (P1, 1.5d, depende de: F2-T05, F1-T05, F1-T07)
  - Arquivos: `apps/server/src/agenda/`, `apps/mobile/src/agenda/`.
  - Aceite: testes de CRUD de compromissos e do agendamento de lembrete local (`expo-notifications`, mockado); checklist: lembrete toca nos dois celulares.

### Fase final: validação e limpeza (`executor: sonnet`)

Executada por `/validar-e-limpar`. Todas as tarefas abaixo dependem de **todas** as tarefas F1 a F6.

- [x] **FV-T01** — Validação inicial (linha de base) (P0, depende de: F1-T01 … F6-T04)
  - Aceite: resultado de `npm run lint`, `npm run typecheck`, `npm test` e `npm run build -w apps/server` registrado no PR.
- [x] **FV-T02** — Remover código morto: arquivos, funções, exports, dependências, rotas e eventos sem uso (P1, depende de: FV-T01)
  - Aceite: validações passam como na linha de base.
- [x] **FV-T03** — Remover ou atualizar documentos obsoletos ou duplicados (P2, depende de: FV-T01)
  - Aceite: nenhum doc descreve código inexistente; validações passam.
- [x] **FV-T04** — Migração reversível removendo tabelas, colunas e índices sem uso (P2, depende de: FV-T01)
  - Aceite: migração com `up` e `down` testada em banco temporário; instruções de backup e aplicação no PR. Nada aplicado em produção.
- [x] **FV-T05** — Organizar pastas, nomes e arquivos (P2, depende de: FV-T02)
  - Aceite: nomes conforme `.claude/rules/code-style.md`; validações passam.
- [x] **FV-T06** — Validação final comparada com a linha de base (P0, depende de: FV-T02, FV-T03, FV-T04, FV-T05)
  - Aceite: tudo que passava na FV-T01 continua passando; PR com inventário aberto.

## 6. Decisões tomadas

Preenchida durante a execução, conforme `.claude/rules/asking-questions.md`.

| Data | ID da tarefa | Pergunta | Escolha |
|---|---|---|---|
| 2026-12-12 | F1-T01 | Em qual branch publicar cada tarefa? | `feat/<ID>-<slug>` empilhada, uma branch e um PR draft por tarefa |
| 2026-12-12 | F1-T02 | Como gerenciar o SQLite e as migrações do servidor? | better-sqlite3 + migrações SQL próprias (arquivos `.sql` numerados, sem ORM) |
| 2026-12-13 | F2-T02 | Como guardar a foto na mensagem? | Coluna `media_id` opcional na mensagem (migração 0005), reaproveitando ordem, cursor e reenvio do texto |
| 2026-12-13 | F2-T02 | A foto pode ter legenda? | Sim, legenda opcional; mensagem sem texto e sem foto continua recusada |
| 2026-12-13 | F2-T04 | Qual limite de duração do vídeo gravado? | 60 s e compressão média (Recomendado) |
| 2026-12-13 | F2-T04 | Como comprimir o vídeo no Android? | Câmera do sistema, sem compressão no app (o seletor só comprime no iOS; o app é só Android). Limite de tamanho do servidor (50 MB) continua valendo |
| 2026-12-13 | F2-T05 | Como o servidor envia push pelo FCM? | FCM HTTP v1 com fetch e conta de serviço (sem firebase-admin), para manter o servidor leve |
| 2026-12-13 | F3-T01 | Como fazer a criptografia da área +18? | libsodium (react-native-libsodium) com chave do casal trocada por QR code presencial; a chave nunca passa pelo servidor |
| 2026-12-13 | F3-T01 | Qual biblioteca gera e lê o QR da chave? | Tomada pelo Claude na recomendação, sem resposta do usuário (sessão sem usuário disponível): `react-native-qrcode-svg` + `react-native-svg` para mostrar e `expo-camera` para ler. Confirmar no aparelho; `expo install` não rodou na nuvem (sem acesso ao api.expo.dev), versões fixadas pela linha 58 do npm |
| 2026-12-13 | F3-T01 | Onde o QR da chave é mostrado e lido? | No pareamento: o celular que cria mostra o QR; o que entra lê o QR antes de sair da tela |
| 2026-12-13 | F3-T04 | Como a mídia da área +18 é enviada cifrada? | Endpoint próprio da área (`/api/v1/vault/media`), com bytes opacos cifrados e armazenamento separado da mídia comum |
| 2026-12-13 | F3-T03 | Qual gesto abre a área escondida? | Pressionar e segurar o título da conversa por 2 s |
| 2026-12-13 | F1-T07 | Para onde aponta o PR #22 (tema)? | Base trocada para `main`, pois a pilha F1 a F3 já foi mergeada (#21) |
| 2026-12-13 | F3-T04 | O seletor de foto fecha a área no meio do envio? | Não: o bloqueio automático fica suspenso só enquanto o seletor está aberto; ao sair do app de vez, a área fecha |
| 2026-12-13 | F3-T05 | Áudio e vídeo da área entram como? | Tarefa nova (F3-T05), depois da F3-T04 e sem mexer nela |
| 2026-12-13 | F3-T06 | A fila offline da área entra como? | Tarefa F3-T06: fila local cifrada e reenvio ao reconectar |
| 2026-12-13 | F1-T07 | A tela da área usa o tema invertido agora? | Sim, neste PR; `#FFFFFF` e demais cores fixas saíram de `VaultScreen.tsx` |
| 2026-12-13 | F1-T07 | Qual texto a notificação comum mostra? | "Nova mensagem" para todos os tipos, sem nome, tipo nem conteúdo (privacy.md) |
| 2026-12-13 | F3-T07 | O que fazer com os achados de privacidade não bloqueantes? | Tarefa F3-T07 de hardening: overlay no segundo plano, URLs de mídia fora dos logs e log de erro 500 |
| 2026-12-13 | F3-T05 | Como tocar áudio e vídeo da área (o player precisa de arquivo)? | Decifrado sob demanda num arquivo temporário privado do cache, apagado ao sair da área (privacy.md); limite de tamanho por tipo no servidor (`?kind=`), igual à mídia comum |
| 2026-12-13 | F4-T04 | Como implementar o widget Android? | `react-native-android-widget` 0.26.1 (fixada) com config plugin do Expo; peer `expo >= 54`, confirmar no aparelho |
| 2026-12-13 | F5-T02 | O servidor guarda histórico de localização? | Só a última posição de cada um (uma linha por pessoa, sobrescrita a cada envio) |
| 2026-12-13 | F5-T05 | O SOS envia a localização mesmo se o compartilhamento estiver pausado? | Sim, o SOS ignora a pausa (a pausa continua valendo para a localização comum) |
| 2026-12-13 | F4-T04 | Como o widget atualiza com o app fechado? | Push silencioso de dados (Recomendado): aviso sem notificação, janela de 3 s para agrupar traços, tarefa em segundo plano que busca o desenho e renderiza com a proporção salva |
| 2026-12-13 | F5-T03 | Qual mapa usar na tela de localização dos dois? | react-native-maps com OpenStreetMap (sem chave de API do Google) |
| 2026-12-13 | F5-T06 | O alarme do SOS deve tocar mesmo com o celular em Não Perturbe? | Sim, pedindo a permissão de acesso ao Não Perturbe (canal de alarme com permissão para furar o modo) |
| 2026-12-13 | F6-T01 | Como contar os dias juntos e as datas especiais? | Dia de início e datas especiais guardados no servidor (os dois celulares veem a mesma lista); dia do início conta como 0; data especial repete todo ano; 29/fev em ano comum cai em 1/mar. Tomada pelo Claude na implementação, sem pergunta; revisar se preferirem outra regra |
| 2026-12-13 | F6-T02 | Como apagar e resolver edições simultâneas nas listas? | Apagar marca o item como removido (sincroniza a remoção); cada campo tem última escrita vence pelo horário do servidor. Tomada pelo Claude na implementação, sem pergunta |
| 2026-12-13 | F6-T04 | Como disparar o lembrete da agenda? | Lembrete local em cada celular (expo-notifications), agendado a partir da lista do servidor ao abrir a aba de dia a dia; não usa push. Tomada pelo Claude na implementação, sem pergunta |
| 2026-12-13 | F6-T03 | Quais humores existem e como o parceiro os vê? | Seis opções fixas (Feliz, Tranquilo(a), Cansado(a), Triste, Animado(a), Estressado(a)); última escolha de cada um, sem histórico; tocar de novo limpa. Tomada pelo Claude na implementação, sem pergunta |
| 2026-12-13 | F1-T07 | `#FFFFFF` do `AudioMessage.tsx` (F2)? | Corrigido agora, trocado pelas cores do tema |
| 2026-12-13 | F5-T06 | A F5-T06 fecha agora, com a tela cheia nativa com o app fechado como checklist no aparelho? | Sim, marcada como concluída: o critério de código é coberto pelos testes; a tela cheia com app fechado é checada no aparelho |
| 2026-12-13 | FV-T02 | Remover `components/Header.tsx`, sem nenhum uso? | Remover |
| 2026-12-13 | FV-T04 | Remover a tabela `app_meta`, sem uso no código? | Manter (custo zero; sem migração) |
| 2026-12-13 | C-T03 | Como sair de um pareamento que não terminou (código expirado ou resposta perdida)? | `/pairing/start` recria o casal se ele tiver só 1 pessoa e nenhum código válido (Recomendado) |
| 2026-12-13 | C-T04 | O que o servidor faz com a última posição quando a pessoa pausa? | Apaga a posição e avisa o parceiro com `location:paused` (Recomendado), sem guardar nada enquanto pausado |
| 2026-12-13 | C-T08 | A área +18 precisa carregar mensagens antigas ao rolar para cima, além de buscar o que chegou na queda? | Só sincronizar a queda (Recomendado): busca em páginas depois do cursor, sem limite de 50 e sem mudar a API; igual ao chat, que também não rola para trás |
| 2026-12-13 | C-T11 | Como recuperar a chave da área +18 depois do pareamento? | Na própria área, depois da biometria: sem chave, botão 'Ler chave'; com chave, botão 'Chave' mostra o QR (Recomendado), com FLAG_SECURE e a chave só no SecureStore |
| 2026-12-13 | C-T14 | O que fazer com o alerta de SOS ao ser encerrado? | Apagar a linha ao encerrar, devolvendo o alerta montado em memória (Recomendado): nenhuma coordenada fica guardada e não precisa de migração |
| 2026-12-13 | R-T03 | O react-native-maps exige chave do Google Maps no Android; como seguir? | Chave do Maps SDK for Android lida de `GOOGLE_MAPS_ANDROID_API_KEY` no app.config.ts, mantendo os tiles do OSM (Recomendado) |

## 7. Estratégia de testes

| Fase | O que testar | Tipo |
|---|---|---|
| F1 | Migrações, pareamento, auth, eventos de mensagem, fila offline, tokens do tema e contraste | Unidade e integração (Vitest + socket.io-client; jest-expo) |
| F2 | Upload, download com Range, limites, push mockado | Integração no servidor; unidade no app |
| F3 | Ida e volta da criptografia, servidor só com envelope cifrado, máquina de estados do desbloqueio | Unidade e integração |
| F4 | Lotes de traços, estado para quem conecta depois, snapshot | Integração e unidade |
| F5 | Limiar de envio, repasse, armazenamento; gesto de 2 s, eventos e push do SOS | Unidade e integração |
| F6 | Datas, sincronização de listas, agenda | Unidade e integração |

- Sem meta rígida de cobertura; toda regra de negócio, todo evento em tempo real e toda rota de auth ou mídia tem teste.
- O que depende do aparelho (widget, biometria, câmera, localização em segundo plano, FLAG_SECURE) vira checklist manual no PR, executado pelo usuário com o APK.

## 8. Riscos e mitigação

| Risco | Impacto | Probabilidade | Plano de ação |
|---|---|---|---|
| Fim do período gratuito da AWS | Médio | Alta | Conferir as regras atuais; servidor leve e portável (Docker) para trocar de máquina fácil |
| Disco da AWS cheio por vídeos | Alto | Média | Limite de duração, compressão no aparelho, alerta de uso de disco no `/health` |
| Perda de dados no servidor | Alto | Média | `deploy/backup.sh` com cópia periódica do SQLite e da mídia para fora da máquina |
| Perda da chave da área +18 (troca de celular ou reinstalação) | Alto | Média | Processo de recuperação definido em F3-T01 (ex.: reparear por QR com o outro aparelho) |
| Android mata a localização ou o widget em segundo plano | Médio | Alta | Serviço em primeiro plano com notificação; orientar a desligar a otimização de bateria |
| Biblioteca nativa incompatível com a versão do Expo | Médio | Média | Conferir compatibilidade antes de adotar; perguntar alternativas na tarefa |
| Claude sem aparelho não detecta bugs de dispositivo | Médio | Alta | Checklist manual em todo PR que toca recursos do aparelho |
| Pilha de PRs: mudança num PR de baixo exige rebase dos de cima | Médio | Alta | Revisar e mergear de baixo para cima; PRs pequenos; corrigir na branch de baixo e rebasear a pilha |
| Limpeza remover algo ainda usado (rota do Expo Router, evento por nome) | Alto | Média | Checar usos dinâmicos; um commit por categoria com validação e revert |
| Vazamento de conteúdo íntimo (logs, galeria, notificação) | Alto | Baixa | `.claude/rules/privacy.md` + revisão do `privacy-auditor` nos PRs sensíveis |
| SOS não tocar no outro celular (Android restringe tela cheia e alarme em apps instalados por APK) | Alto | Média | Canal de alarme, permissões concedidas manualmente na instalação e checklist com o app fechado e no silencioso |
| SOS disparado sem querer | Médio | Média | Segurar 2 s com anel de progresso e vibração; botão "Estou bem" encerra na hora |

## 9. Definição de pronto

Uma tarefa está pronta quando:
- implementa só o que a tarefa descreve;
- o critério de aceite, `npm run lint`, `npm run typecheck` e `npm test` passam;
- a tarefa está marcada `- [x]` no mesmo commit;
- o PR foi aberto como draft, empilhado sobre o PR da tarefa anterior, com o que mudou, como verificar e o checklist manual no aparelho, quando houver;
- nenhum segredo foi versionado e as regras de `.claude/rules/privacy.md` são respeitadas.

## 10. Cronograma

Sem prazo fixo: a ordem vale, as datas não.

| Fase | Estimativa (dias de trabalho) | Semanas aproximadas |
|---|---|---|
| F1 Fundação | ~7 | 1 a 2 |
| F2 Mídia e push | ~5 | 2 a 3 |
| F3 Área +18 | ~6 | 3 a 4 |
| F4 Desenho | ~5 | 4 a 5 |
| F5 Localização e SOS | ~6.5 | 5 a 7 |
| F6 Dia a dia | ~5 | 7 a 8 |
| FV Validação e limpeza | ~1 | 8 |

## 11. Próximos passos

1. **Antes de tudo (usuário):** autenticar o `gh` na sessão (o repositório `JHerodek/JL` já existe).
2. F1-T01: monorepo e ferramentas.
3. F1-T02: servidor com SQLite e migrações.
4. F1-T03: pareamento e autenticação.
5. F1-T04: Socket.IO e mensagens de texto.

## Sugestões fora do escopo

- Chamadas de voz e vídeo ao vivo (WebRTC + servidor TURN; exigiria mais banda que a máquina gratuita).
- Versão para iPhone.
- Galeria de memórias (fotos marcadas como favoritas numa linha do tempo).
- Itens vistos nas telas de referência do tema e não pedidos: lista de desejos, álbum secreto separado, botão "Enviar carinho", nível de bateria no mapa, "Avisar que cheguei".
