import {
  MIN_RECORDING_MS,
  audioMediaFromRecording,
  recordingOutcome,
  reducePlayback,
  reduceRecording,
} from './audio-state';

describe('estado da gravação', () => {
  it('só começa uma gravação quando está parado', () => {
    const started = reduceRecording({ phase: 'idle' }, { type: 'start', at: 100 });
    const again = reduceRecording(started, { type: 'start', at: 500 });

    expect(started).toEqual({ phase: 'recording', startedAt: 100 });
    expect(again).toEqual({ phase: 'recording', startedAt: 100 });
  });

  it('parar volta para parado', () => {
    const state = reduceRecording({ phase: 'recording', startedAt: 1 }, { type: 'stop' });

    expect(state).toEqual({ phase: 'idle' });
  });

  it('descarta gravação curta demais ou sem arquivo, e envia o resto', () => {
    expect(recordingOutcome(MIN_RECORDING_MS - 1, 'file:///a.m4a')).toEqual({ kind: 'discard' });
    expect(recordingOutcome(MIN_RECORDING_MS, null)).toEqual({ kind: 'discard' });
    expect(recordingOutcome(MIN_RECORDING_MS, 'file:///a.m4a')).toEqual({ kind: 'send' });
  });

  it('monta a mídia de áudio como MP4 (audio/mp4)', () => {
    expect(audioMediaFromRecording('file:///a.m4a')).toEqual({
      uri: 'file:///a.m4a',
      mimeType: 'audio/mp4',
      name: 'audio.m4a',
    });
  });
});

describe('estado da reprodução', () => {
  it('toca, pausa e retoma', () => {
    const playing = reducePlayback('idle', { type: 'play' });
    const paused = reducePlayback(playing, { type: 'pause' });
    const resumed = reducePlayback(paused, { type: 'play' });

    expect(playing).toBe('playing');
    expect(paused).toBe('paused');
    expect(resumed).toBe('playing');
  });

  it('pausar sem estar tocando não muda nada', () => {
    expect(reducePlayback('idle', { type: 'pause' })).toBe('idle');
  });

  it('ao terminar, volta para parado para tocar do começo', () => {
    expect(reducePlayback('playing', { type: 'finished' })).toBe('idle');
  });
});
