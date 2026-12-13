import type { StartResult, VoiceRecorder } from '../media/use-voice-recorder';
import { holdAutoLock } from './auto-lock-guard';

/**
 * Começa a gravação de áudio com o bloqueio automático da área suspenso. O pedido de permissão
 * do microfone tira o app do primeiro plano, como o seletor de foto; sem a suspensão a área
 * fecharia na primeira gravação.
 */
export function startAudioRecording(recorder: Pick<VoiceRecorder, 'start'>): Promise<StartResult> {
  return holdAutoLock(() => recorder.start());
}
