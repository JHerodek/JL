import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, Vibration, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';

import { useTheme } from '../theme/ThemeProvider';
import { FONT_FAMILY } from '../theme/typography';
import { strings } from '../strings';
import { createHoldController } from './hold-controller';
import { sosSession } from './sos-device';

const SIZE = 44;
const STROKE = 3;
const RADIUS = (SIZE - STROKE) / 2;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

/**
 * Botão SOS do cabeçalho: segurar 2 s dispara; soltar antes cancela. O anel mostra o progresso
 * do toque (DESIGN.md seção 5).
 */
export function SosButton() {
  const { tokens } = useTheme();
  const [progress, setProgress] = useState(0);
  const controller = useMemo(
    () =>
      createHoldController({
        now: () => Date.now(),
        setTimer: (callback, ms) => setTimeout(callback, ms),
        clearTimer: (handle) => clearTimeout(handle as ReturnType<typeof setTimeout>),
        onProgress: setProgress,
        onFire: () => {
          void sosSession.trigger();
        },
        vibrate: () => Vibration.vibrate([0, 80, 60, 80]),
      }),
    [],
  );

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={strings.sos.button}
      accessibilityHint={strings.sos.hint}
      onPressIn={() => controller.press()}
      onPressOut={() => controller.release()}
      style={styles.button}
    >
      <Svg width={SIZE} height={SIZE} style={StyleSheet.absoluteFill}>
        <Circle
          cx={SIZE / 2}
          cy={SIZE / 2}
          r={RADIUS}
          stroke={tokens.sos}
          strokeOpacity={0.25}
          strokeWidth={STROKE}
          fill="none"
        />
        <Circle
          cx={SIZE / 2}
          cy={SIZE / 2}
          r={RADIUS}
          stroke={tokens.sos}
          strokeWidth={STROKE}
          fill="none"
          strokeDasharray={`${CIRCUMFERENCE} ${CIRCUMFERENCE}`}
          strokeDashoffset={CIRCUMFERENCE * (1 - progress)}
          transform={`rotate(-90 ${SIZE / 2} ${SIZE / 2})`}
        />
      </Svg>
      <View style={styles.label}>
        <Text style={[styles.text, { color: tokens.sos }]}>{strings.sos.button}</Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: { width: SIZE, height: SIZE, alignItems: 'center', justifyContent: 'center' },
  label: { position: 'absolute', alignItems: 'center', justifyContent: 'center' },
  text: { fontFamily: FONT_FAMILY.sans, fontSize: 11, fontWeight: '700' },
});
