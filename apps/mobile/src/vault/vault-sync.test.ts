import { fetchVaultPages, VAULT_PAGE_SIZE } from './vault-sync';

interface Row {
  id: string;
}

/** Servidor falso: a lista em ordem, com `after` e `limit` como a rota real (sem `after`, as últimas). */
function fakeServer(count: number) {
  const all: Row[] = Array.from({ length: count }, (_, index) => ({ id: `m${index + 1}` }));
  const calls: Array<{ after?: string; limit: number }> = [];
  const fetchPage = async (query: { after?: string; limit: number }): Promise<Row[]> => {
    calls.push(query);
    const start =
      query.after === undefined
        ? Math.max(0, all.length - query.limit)
        : all.findIndex((row) => row.id === query.after) + 1;
    return all.slice(start, start + query.limit);
  };
  return { all, calls, fetchPage };
}

describe('sincronização da área +18 depois de uma queda', () => {
  it('busca tudo que veio depois do cursor, em páginas, sem limite de 50', async () => {
    const server = fakeServer(120);
    const received: Row[] = [];

    const last = await fetchVaultPages({ after: 'm30' }, server.fetchPage, (page) =>
      received.push(...page),
    );

    expect(received.map((row) => row.id)).toEqual(server.all.slice(30).map((row) => row.id));
    expect(last).toBe('m120');
    expect(server.calls).toEqual([
      { after: 'm30', limit: VAULT_PAGE_SIZE },
      { after: 'm80', limit: VAULT_PAGE_SIZE },
    ]);
  });

  it('sem cursor, pega as últimas e segue para a frente sem repetir', async () => {
    const server = fakeServer(120);
    const received: Row[] = [];

    const last = await fetchVaultPages({}, server.fetchPage, (page) => received.push(...page));

    expect(received.map((row) => row.id)).toEqual(server.all.slice(70).map((row) => row.id));
    expect(last).toBe('m120');
  });

  it('sem nada novo, devolve o cursor que já havia e não repete a busca', async () => {
    const server = fakeServer(120);
    const pages: Row[][] = [];

    const last = await fetchVaultPages({ after: 'm120' }, server.fetchPage, (page) =>
      pages.push(page),
    );

    expect(last).toBe('m120');
    expect(pages).toEqual([[]]);
    expect(server.calls).toHaveLength(1);
  });

  it('falha de rede no meio propaga o erro, para quem chamou mostrar o aviso', async () => {
    let count = 0;
    const failing = async (): Promise<Row[]> => {
      count += 1;
      if (count === 2) {
        throw new Error('sem conexão');
      }
      return Array.from({ length: VAULT_PAGE_SIZE }, (_, index) => ({ id: `x${count}-${index}` }));
    };

    await expect(fetchVaultPages({}, failing, () => undefined)).rejects.toThrow('sem conexão');
  });
});
