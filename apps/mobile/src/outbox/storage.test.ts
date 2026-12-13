import { parseOutbox } from './storage';

jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: { getItem: jest.fn(), setItem: jest.fn() },
}));

describe('parseOutbox', () => {
  it('devolve a fila guardada', () => {
    const raw = JSON.stringify([{ id: 'a', text: 'oi', createdAt: '2026-12-12T12:00:00.000Z' }]);

    expect(parseOutbox(raw)).toEqual([
      { id: 'a', text: 'oi', createdAt: '2026-12-12T12:00:00.000Z' },
    ]);
  });

  it('trata dado ausente ou corrompido como fila vazia', () => {
    expect(parseOutbox(null)).toEqual([]);
    expect(parseOutbox('{não é json')).toEqual([]);
    expect(parseOutbox('{"a":1}')).toEqual([]);
  });

  it('ignora itens incompletos sem derrubar os válidos', () => {
    const raw = JSON.stringify([{ id: 'a', text: 'ok', createdAt: 'x' }, { id: 'b' }, 'lixo']);

    expect(parseOutbox(raw).map((item) => item.id)).toEqual(['a']);
  });
});
