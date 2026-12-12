# Testes

- **Servidor (`apps/server`):** Vitest. Testes ao lado do código (`*.test.ts`). Rotas testadas com `fastify.inject`, eventos Socket.IO com `socket.io-client` contra um servidor iniciado no teste. SQLite em memória (`:memory:`) ou em arquivo temporário; nunca dados reais.
- **App (`apps/mobile`):** jest-expo + React Native Testing Library. Foque em lógica (criptografia, fila offline, estado de sincronização) e em componentes com regra; não teste estilos.
- **Compartilhado (`packages/shared`):** Vitest para esquemas e utilitários.
- Sem meta rígida de cobertura. Toda regra de negócio, todo evento em tempo real e toda rota de autenticação ou mídia têm teste.
- Criptografia da área +18: teste de ida e volta (cifrar e decifrar) e teste que garante que o servidor só recebe texto cifrado.
- O Claude roda na nuvem, sem emulador: comportamento que só aparece no aparelho (widget, localização em segundo plano, biometria, câmera) vira item de checklist manual no PR.
- Comando único: `npm test` na raiz roda tudo.
