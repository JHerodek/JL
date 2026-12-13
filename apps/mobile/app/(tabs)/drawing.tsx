import { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { useTheme } from '../../src/theme/ThemeProvider';
import type { Palette } from '../../src/theme/tokens';
import { strings } from '../../src/strings';

/** Desenho ao vivo: ainda não implementado (F4). */
export default function DrawingScreen() {
  const { tokens } = useTheme();
  const styles = useMemo(() => makeStyles(tokens), [tokens]);
  return (
    <View style={styles.center}>
      <Text style={styles.text}>{strings.comingSoon}</Text>
    </View>
  );
}

function makeStyles(t: Palette) {
  return StyleSheet.create({
    center: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: t.background,
    },
    text: { color: t.textMuted },
  });
}
