import type { ListItem, ListName } from '@lj/shared';

/** Itens do casal por id. Item apagado não fica aqui. */
export type ListsState = Readonly<Record<string, ListItem>>;

/**
 * Aplica um item que chegou do servidor (ack ou evento do parceiro). Item marcado como apagado
 * sai da lista; os demais substituem a versão anterior, pela última escrita do servidor.
 */
export function applyServerItem(state: ListsState, item: ListItem): ListsState {
  if (item.removed) {
    if (!(item.id in state)) {
      return state;
    }
    return Object.fromEntries(Object.entries(state).filter(([id]) => id !== item.id));
  }
  const previous = state[item.id];
  if (previous && previous.updatedAt > item.updatedAt) {
    return state;
  }
  return { ...state, [item.id]: item };
}

/** Itens de uma lista: pendentes primeiro, depois os marcados; dentro de cada grupo, por ordem de criação. */
export function visibleItems(state: ListsState, list: ListName): ListItem[] {
  return Object.values(state)
    .filter((item) => item.list === list)
    .sort(
      (a, b) =>
        Number(a.done) - Number(b.done) ||
        a.createdAt.localeCompare(b.createdAt) ||
        a.id.localeCompare(b.id),
    );
}
