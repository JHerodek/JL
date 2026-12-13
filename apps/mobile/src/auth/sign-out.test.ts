import { runSignOut, type SignOutSteps } from './sign-out';

function fakeSteps(failing?: keyof SignOutSteps): { steps: SignOutSteps; calls: string[] } {
  const calls: string[] = [];
  const step = (name: keyof SignOutSteps) => async () => {
    calls.push(name);
    if (name === failing) {
      throw new Error('falha de teste');
    }
  };
  return {
    calls,
    steps: {
      deletePushToken: step('deletePushToken'),
      stopLocationSharing: step('stopLocationSharing'),
      cancelReminders: step('cancelReminders'),
      clearSession: step('clearSession'),
    },
  };
}

describe('runSignOut', () => {
  it('faz os quatro passos na ordem: push, localização, lembretes e sessão', async () => {
    const { steps, calls } = fakeSteps();

    await runSignOut(steps, () => undefined);

    expect(calls).toEqual([
      'deletePushToken',
      'stopLocationSharing',
      'cancelReminders',
      'clearSession',
    ]);
  });

  it.each<keyof SignOutSteps>(['deletePushToken', 'stopLocationSharing', 'cancelReminders'])(
    'uma falha em %s não impede os passos seguintes e registra o erro sem conteúdo',
    async (failing) => {
      const { steps, calls } = fakeSteps(failing);
      const log = jest.fn();

      await runSignOut(steps, log);

      expect(calls).toEqual([
        'deletePushToken',
        'stopLocationSharing',
        'cancelReminders',
        'clearSession',
      ]);
      expect(log).toHaveBeenCalledTimes(1);
      expect(log.mock.calls[0]?.[0]).toMatch(/^sign-out: /);
    },
  );

  it('uma falha ao limpar a sessão também é capturada', async () => {
    const { steps, calls } = fakeSteps('clearSession');
    const log = jest.fn();

    await expect(runSignOut(steps, log)).resolves.toBeUndefined();

    expect(calls[calls.length - 1]).toBe('clearSession');
    expect(log).toHaveBeenCalledTimes(1);
  });
});
