import { useEffect } from 'react';
import { Vibration } from 'react-native';
import { createAudioPlayer, setAudioModeAsync } from 'expo-audio';

import alarmSound from '../../assets/sounds/sos-alarm.wav';

const VIBRATION_PATTERN = [0, 800, 400];

/**
 * Toca o alarme em loop e vibra enquanto `ringing` for verdadeiro. Toca mesmo no modo silencioso
 * (DESIGN.md seção 5). Para ao sair da tela ou quando o alerta é encerrado.
 */
export function useSosAlarm(ringing: boolean): void {
  useEffect(() => {
    if (!ringing) {
      return;
    }
    void setAudioModeAsync({ playsInSilentMode: true }).catch(() => undefined);
    const player = createAudioPlayer(alarmSound);
    player.loop = true;
    player.play();
    Vibration.vibrate(VIBRATION_PATTERN, true);
    return () => {
      Vibration.cancel();
      player.pause();
      player.remove();
    };
  }, [ringing]);
}
