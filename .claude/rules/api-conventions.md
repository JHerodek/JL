---
paths:
  - "apps/server/**"
  - "packages/shared/**"
  - "apps/mobile/src/api/**"
---
# Convenções de API

Convenções propostas no setup (deduzidas, não confirmadas pelo código). Ajuste se a implementação pedir.

## REST

- Prefixo `/api/v1`. JSON em `camelCase`. Datas em ISO 8601 UTC.
- Autenticação: `Authorization: Bearer <token>` em toda rota, exceto `POST /api/v1/pairing/*` e `GET /health`.
- Erro: status HTTP adequado e corpo `{ "error": { "code": "SNAKE_CASE_CODE", "message": "texto em inglês" } }`.
- Validação de entrada com os esquemas zod de `packages/shared`; erro de validação devolve `400` com `code: "VALIDATION_ERROR"`.
- Mídia: upload `multipart/form-data`; download só por rota autenticada (`GET /api/v1/media/:id`). Nunca servir a pasta de uploads como estática.

## Socket.IO

- Autenticação no handshake (`auth.token`); conexão sem token válido é recusada.
- Eventos `dominio:acao` em minúsculas: `message:new`, `message:read`, `drawing:stroke`, `drawing:clear`, `location:update`, `mood:update`, `list:item-updated`.
- Todo payload é validado com zod nos dois lados. Os nomes ficam como constantes em `packages/shared`.
- Use acknowledgement (callback) em eventos que gravam dados, para o app saber quando reenviar.
- O servidor só repassa e persiste; não interpreta conteúdo cifrado da área +18.
