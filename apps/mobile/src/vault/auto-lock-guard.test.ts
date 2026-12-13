import { holdAutoLock, isAutoLockHeld } from './auto-lock-guard';

describe('suspensão do bloqueio automático (seletor de foto)', () => {
  it('fica suspensa só durante a operação e volta ao normal depois', async () => {
    expect(isAutoLockHeld()).toBe(false);
    const result = await holdAutoLock(async () => {
      expect(isAutoLockHeld()).toBe(true);
      return 'ok';
    });
    expect(result).toBe('ok');
    expect(isAutoLockHeld()).toBe(false);
  });

  it('libera mesmo quando a operação falha', async () => {
    await expect(holdAutoLock(() => Promise.reject(new Error('cancelado')))).rejects.toThrow(
      'cancelado',
    );
    expect(isAutoLockHeld()).toBe(false);
  });
});
