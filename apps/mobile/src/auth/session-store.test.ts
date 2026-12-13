import { parseSession } from './session-store';

jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(),
  setItemAsync: jest.fn(),
  deleteItemAsync: jest.fn(),
}));

describe('parseSession', () => {
  const valid = { token: 'tok', userId: 'u1', coupleId: 'c1', name: 'Ana' };

  it('lê uma sessão completa', () => {
    expect(parseSession(JSON.stringify(valid))).toEqual(valid);
  });

  it('recusa sessão vazia, corrompida ou sem token', () => {
    expect(parseSession(null)).toBeNull();
    expect(parseSession('não é json')).toBeNull();
    expect(parseSession(JSON.stringify({ ...valid, token: '' }))).toBeNull();
    expect(parseSession(JSON.stringify({ userId: 'u1' }))).toBeNull();
  });
});
