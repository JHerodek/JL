import type { LocalMedia } from '../outbox/outbox';

/** Gravações mais curtas que isso são descartadas (toque acidental no botão). */
export const MIN_RECORDING_MS = 800;

/** Fases da gravação: só uma gravação por vez. */
export type RecordingState = { phase: 'idle' } | { phase: 'recording'; startedAt: number };

export type RecordingEvent = { type: 'start'; at: number } | { type: 'stop' };

export function reduceRecording(state: RecordingState, event: RecordingEvent): RecordingState {
  if (event.type === 'start') {
    return state.phase === 'idle' ? { phase: 'recording', startedAt: event.at } : state;
  }
  return { phase: 'idle' };
}

export type RecordingOutcome = { kind: 'send' } | { kind: 'discard' };

/** Decide se a gravação que acabou vai para a fila ou é descartada. */
export function recordingOutcome(durationMs: number, uri: string | null): RecordingOutcome {
  if (!uri || durationMs < MIN_RECORDING_MS) {
    return { kind: 'discard' };
  }
  return { kind: 'send' };
}

/** Áudio gravado no aparelho, pronto para a fila. AAC em contêiner MP4 (audio/mp4). */
export function audioMediaFromRecording(uri: string): LocalMedia {
  return { uri, mimeType: 'audio/mp4', name: 'audio.m4a' };
}

/** Reprodução de um áudio da conversa. */
export type PlaybackPhase = 'idle' | 'playing' | 'paused';

export type PlaybackEvent = { type: 'play' } | { type: 'pause' } | { type: 'finished' };

export function reducePlayback(phase: PlaybackPhase, event: PlaybackEvent): PlaybackPhase {
  switch (event.type) {
    case 'play':
      return 'playing';
    case 'pause':
      return phase === 'playing' ? 'paused' : phase;
    case 'finished':
      return 'idle';
  }
}
