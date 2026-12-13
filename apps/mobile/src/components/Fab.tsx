import { Pressable, StyleSheet, Text, type ViewStyle } from 'react-native';

import { useTheme } from '../theme/ThemeProvider';
import { FONT_FAMILY } from '../theme/typography';

/** Botão flutuante: círculo `primary` de 56 px, no canto inferior direito por padrão. */
export function Fab({
  accessibilityLabel,
  onPress,
  style,
}: {
  accessibilityLabel: string;
  onPress: () => void;
  style?: ViewStyle;
}) {
  const { tokens } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      style={[styles.fab, { backgroundColor: tokens.primary }, style]}
    >
      <Text style={[styles.plus, { color: tokens.onPrimary }]}>+</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  fab: {
    position: 'absolute',
    right: 20,
    bottom: 24,
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 4,
  },
  plus: { fontFamily: FONT_FAMILY.sansSemiBold, fontSize: 28, lineHeight: 32 },
});
