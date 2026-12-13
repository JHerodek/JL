import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useAudioPlayer, useAudioPlayerStatus, type AudioSource } from 'expo-audio';
import { useEffect, useMemo, useReducer } from 'react';

import { strings } from '../strings';
import { useTheme } from '../theme/ThemeProvider';
import type { Palette } from '../theme/tokens';
import { reducePlayback, type PlaybackPhase } from './audio-state';

/** Mensagem de áudio: toca e pausa. Não baixa nada até o toque, e ao terminar volta ao início. */
export function AudioMessage({ source }: { source: AudioSource }) {
  const { tokens } = useTheme();
  const styles = useMemo(() => makeStyles(tokens), [tokens]);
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

function makeStyles(t: Palette) {
  return StyleSheet.create({
    row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    button: {
      backgroundColor: t.primary,
      borderRadius: 8,
      paddingHorizontal: 12,
      paddingVertical: 8,
    },
    buttonText: { color: t.onPrimary, fontWeight: '600' },
    label: { color: t.textMuted },
  });
}
