import { useCallback, useReducer } from 'react';
import {
  RecordingPresets,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
  useAudioRecorder,
} from 'expo-audio';

import type { LocalMedia } from '../outbox/outbox';
import {
  audioMediaFromRecording,
  recordingOutcome,
  reduceRecording,
  type RecordingState,
} from './audio-state';

export type StartResult = 'started' | 'denied';

export interface VoiceRecorder {
  state: RecordingState;
  start(): Promise<StartResult>;
  /** Para e devolve o áudio para enviar, ou undefined se a gravação foi descartada. */
  stop(): Promise<LocalMedia | undefined>;
  /** Para a gravação sem aproveitar nada e devolve o endereço do arquivo parcial, para ser apagado. */
  discard(): Promise<string | undefined>;
}

/** Gravação de áudio do chat, com o estado da gravação em `audio-state.ts`. */
export function useVoiceRecorder(): VoiceRecorder {
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const [state, dispatch] = useReducer(reduceRecording, { phase: 'idle' });

  const start = useCallback(async (): Promise<StartResult> => {
    const permission = await requestRecordingPermissionsAsync();
    if (!permission.granted) {
      return 'denied';
    }
    await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
    await recorder.prepareToRecordAsync();
    recorder.record();
    dispatch({ type: 'start', at: Date.now() });
    return 'started';
  }, [recorder]);

  const stop = useCallback(async (): Promise<LocalMedia | undefined> => {
    const startedAt = state.phase === 'recording' ? state.startedAt : Date.now();
    const durationMs = Date.now() - startedAt;
    await recorder.stop();
    await setAudioModeAsync({ allowsRecording: false });
    dispatch({ type: 'stop' });

    const outcome = recordingOutcome(durationMs, recorder.uri);
    if (outcome.kind === 'discard' || !recorder.uri) {
      return undefined;
    }
    return audioMediaFromRecording(recorder.uri);
  }, [recorder, state]);

  const discard = useCallback(async (): Promise<string | undefined> => {
    const partialUri = recorder.uri ?? undefined;
    await recorder.stop();
    await setAudioModeAsync({ allowsRecording: false });
    dispatch({ type: 'stop' });
    return partialUri;
  }, [recorder]);

  return { state, start, stop, discard };
}
