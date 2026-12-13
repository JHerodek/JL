/** Tamanho da página da área, o mesmo limite padrão do servidor. */
export const VAULT_PAGE_SIZE = 50;

/**
 * Busca em páginas o que vem depois de `after` (ou as últimas, sem cursor), até não haver mais.
 * Devolve o id da última mensagem vista, que vira o cursor da próxima busca. Nada é decifrado aqui.
 */
export async function fetchVaultPages<T extends { id: string }>(
  start: { after?: string },
  fetchPage: (query: { after?: string; limit: number }) => Promise<T[]>,
  onPage: (page: T[]) => void,
): Promise<string | undefined> {
  let cursor = start.after;
  for (;;) {
    const page = await fetchPage({ after: cursor, limit: VAULT_PAGE_SIZE });
    onPage(page);
    const last = page[page.length - 1];
    if (last === undefined) {
      return cursor;
    }
    cursor = last.id;
    if (page.length < VAULT_PAGE_SIZE) {
      return cursor;
    }
  }
}
