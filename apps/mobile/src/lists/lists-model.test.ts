import type { ListItem } from '@lj/shared';

import { applyServerItem, visibleItems, type ListsState } from './lists-model';

const base = (overrides: Partial<ListItem>): ListItem => ({
  id: 'a',
  list: 'shopping',
  text: 'Leite',
  done: false,
  removed: false,
  createdAt: '2026-12-13T10:00:00.000Z',
  updatedAt: '2026-12-13T10:00:00.000Z',
  updatedBy: 'ana',
  ...overrides,
});

describe('listas: estado no app', () => {
  it('item novo entra e item marcado muda de versão', () => {
    let state: ListsState = {};
    state = applyServerItem(state, base({}));
    state = applyServerItem(state, base({ done: true, updatedAt: '2026-12-13T10:05:00.000Z' }));

    expect(state.a?.done).toBe(true);
  });

  it('item apagado sai da lista (remoção sincronizada)', () => {
    let state = applyServerItem({}, base({}));
    state = applyServerItem(state, base({ removed: true, updatedAt: '2026-12-13T10:06:00.000Z' }));

    expect(state).toEqual({});
  });

  it('versão mais antiga não substitui a mais nova (última escrita do servidor vence)', () => {
    const newer = applyServerItem(
      {},
      base({ text: 'Leite integral', updatedAt: '2026-12-13T10:09:00.000Z' }),
    );
    const late = applyServerItem(
      newer,
      base({ text: 'Leite', updatedAt: '2026-12-13T10:08:00.000Z' }),
    );

    expect(late.a?.text).toBe('Leite integral');
  });

  it('a lista mostra pendentes primeiro, depois os marcados, por ordem de criação', () => {
    let state: ListsState = {};
    state = applyServerItem(
      state,
      base({ id: 'b', text: 'Pão', createdAt: '2026-12-13T10:02:00.000Z' }),
    );
    state = applyServerItem(
      state,
      base({ id: 'a', text: 'Leite', createdAt: '2026-12-13T10:01:00.000Z' }),
    );
    state = applyServerItem(
      state,
      base({ id: 'c', text: 'Ovo', done: true, createdAt: '2026-12-13T10:00:00.000Z' }),
    );
    state = applyServerItem(state, base({ id: 't', list: 'tasks', text: 'Lavar' }));

    expect(visibleItems(state, 'shopping').map((item) => item.text)).toEqual([
      'Leite',
      'Pão',
      'Ovo',
    ]);
    expect(visibleItems(state, 'tasks').map((item) => item.text)).toEqual(['Lavar']);
  });
});
