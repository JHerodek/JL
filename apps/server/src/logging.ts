/**
 * Formato dos logs do servidor (privacy.md): só metadados técnicos. Nada de URL com id de mídia
 * ou cursor, nada de corpo, nada de objeto de erro inteiro (ele pode carregar texto de SQL ou de
 * mensagem).
 */

/** Requisição como o log de acesso a vê. Usa o padrão da rota, não a URL real. */
export function serializeRequest(request: { method: string; routeOptions?: { url?: string } }): {
  method: string;
  route: string;
} {
  return {
    method: request.method,
    route: request.routeOptions?.url ?? '(rota não encontrada)',
  };
}

/** Erro reduzido a tipo e código. A mensagem e a pilha ficam de fora. */
export function serializeError(error: unknown): { type: string; code?: string } {
  if (typeof error !== 'object' || error === null) {
    return { type: 'desconhecido' };
  }
  const name = 'name' in error && typeof error.name === 'string' ? error.name : 'Error';
  const code = 'code' in error && typeof error.code === 'string' ? error.code : undefined;
  return code === undefined ? { type: name } : { type: name, code };
}
