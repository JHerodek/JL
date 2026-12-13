import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useTheme } from '../theme/ThemeProvider';
import { FONT_FAMILY } from '../theme/typography';
import { strings } from '../strings';
import { sosSession } from './sos-device';
import { useSosState } from './use-sos';

const ERROR_TEXT = {
  'no-position': strings.sos.noPosition,
  failed: strings.sos.failed,
} as const;

/**
 * Faixa do topo enquanto há alerta: "SOS enviado" com "Estou bem". Também mostra erro do último
 * disparo até a pessoa fechar.
 */
export function SosBanner() {
  const { tokens } = useTheme();
  const state = useSosState();

  if (state.status === 'active') {
    return (
      <View style={[styles.bar, { backgroundColor: tokens.sos }]}>
        <Text style={[styles.text, { color: tokens.background }]} accessibilityLiveRegion="polite">
          {state.resolveFailed ? strings.sos.resolveFailed : strings.sos.sent}
        </Text>
        <Pressable
          accessibilityRole="button"
          onPress={() => void sosSession.resolve()}
          style={[styles.action, { borderColor: tokens.background }]}
        >
          <Text style={[styles.actionText, { color: tokens.background }]}>{strings.sos.imOk}</Text>
        </Pressable>
      </View>
    );
  }

  if (state.error) {
    return (
      <View style={[styles.bar, { backgroundColor: tokens.surfaceAlt }]}>
        <Text style={[styles.text, { color: tokens.error }]}>{ERROR_TEXT[state.error]}</Text>
        <Pressable
          accessibilityRole="button"
          onPress={() => sosSession.dismissError()}
          style={[styles.action, { borderColor: tokens.border }]}
        >
          <Text style={[styles.actionText, { color: tokens.text }]}>{strings.sos.close}</Text>
        </Pressable>
      </View>
    );
  }

  return null;
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 10,
    gap: 12,
  },
  text: { flex: 1, fontFamily: FONT_FAMILY.sans, fontSize: 14 },
  action: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6 },
  actionText: { fontFamily: FONT_FAMILY.sans, fontSize: 13, fontWeight: '600' },
});
