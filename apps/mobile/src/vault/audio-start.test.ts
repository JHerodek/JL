import { isAutoLockHeld } from './auto-lock-guard';
import { startAudioRecording } from './audio-start';

describe('início da gravação de áudio na área +18', () => {
  it('suspende o bloqueio automático durante o pedido de permissão e o start', async () => {
    let heldDuringStart = false;
    const recorder = {
      start: jest.fn(async () => {
        heldDuringStart = isAutoLockHeld();
        return 'started' as const;
      }),
    };

    const result = await startAudioRecording(recorder);

    expect(result).toBe('started');
    expect(heldDuringStart).toBe(true);
    expect(isAutoLockHeld()).toBe(false);
  });

  it('libera o bloqueio mesmo quando o start falha', async () => {
    const recorder = {
      start: jest.fn(() => Promise.reject(new Error('sem microfone'))),
    };

    await expect(startAudioRecording(recorder)).rejects.toThrow('sem microfone');
    expect(isAutoLockHeld()).toBe(false);
  });

  it('devolve o resultado negado sem alterar o bloqueio', async () => {
    const recorder = { start: jest.fn(async () => 'denied' as const) };

    await expect(startAudioRecording(recorder)).resolves.toBe('denied');
    expect(isAutoLockHeld()).toBe(false);
  });
});
