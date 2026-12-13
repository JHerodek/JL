import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useAudioPlayer, useAudioPlayerStatus, type AudioSource } from 'expo-audio';
import { useEffect, useReducer } from 'react';

import { strings } from '../strings';
import { reducePlayback, type PlaybackPhase } from './audio-state';

/** Mensagem de áudio: toca e pausa. Não baixa nada até o toque, e ao terminar volta ao início. */
export function AudioMessage({ source }: { source: AudioSource }) {
  const player = useAudioPlayer(source);
  const status = useAudioPlayerStatus(player);
  const [phase, dispatch] = useReducer(reducePlayback, 'idle' as PlaybackPhase);

  useEffect(() => {
    if (status.didJustFinish) {
      dispatch({ type: 'finished' });
    }
  }, [status.didJustFinish]);

  function toggle() {
    if (phase === 'playing') {
      player.pause();
      dispatch({ type: 'pause' });
      return;
    }
    if (phase === 'idle') {
      void player.seekTo(0);
    }
    player.play();
    dispatch({ type: 'play' });
  }

  return (
    <View style={styles.row}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={phase === 'playing' ? strings.chat.pauseAudio : strings.chat.playAudio}
        onPress={toggle}
        style={styles.button}
      >
        <Text style={styles.buttonText}>
          {phase === 'playing' ? strings.chat.pauseAudio : strings.chat.playAudio}
        </Text>
      </Pressable>
      <Text style={styles.label}>{strings.chat.audioLabel}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  button: {
    backgroundColor: '#1F1F1F',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  buttonText: { color: '#FFFFFF', fontWeight: '600' },
  label: { color: '#4A4A4F' },
});
