import { registerPushToken, type PushDeps } from './push-registration';

function deps(overrides: Partial<PushDeps> = {}): PushDeps & { saved: string[] } {
  const saved: string[] = [];
  return {
    saved,
    requestPermission: async () => true,
    getToken: async () => 'token-fcm-ficticio',
    saveToken: async (token) => {
      saved.push(token);
    },
    ...overrides,
  };
}

describe('registerPushToken', () => {
  it('com permissão e token, envia o token ao servidor', async () => {
    const d = deps();

    await expect(registerPushToken(d)).resolves.toBe('registered');
    expect(d.saved).toEqual(['token-fcm-ficticio']);
  });

  it('sem permissão, não pega token nem envia nada', async () => {
    const d = deps({
      requestPermission: async () => false,
      getToken: async () => {
        throw new Error('não deveria pegar token');
      },
    });

    await expect(registerPushToken(d)).resolves.toBe('denied');
    expect(d.saved).toEqual([]);
  });

  it('aparelho sem token não envia nada', async () => {
    const d = deps({ getToken: async () => undefined });

    await expect(registerPushToken(d)).resolves.toBe('unavailable');
    expect(d.saved).toEqual([]);
  });

  it('falha ao enviar ao servidor devolve failed, para tentar de novo depois', async () => {
    const d = deps({
      saveToken: async () => {
        throw new Error('sem conexão');
      },
    });

    await expect(registerPushToken(d)).resolves.toBe('failed');
  });
});
