import { Pressable, StyleSheet, Text } from 'react-native';

import { useTheme } from '../theme/ThemeProvider';
import { FONT_FAMILY, TYPE_SCALE } from '../theme/typography';

/** Botão principal: pílula `primary` com texto `onPrimary`. */
export function PrimaryButton({
  label,
  onPress,
  disabled = false,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
}) {
  const { tokens } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={[styles.button, { backgroundColor: tokens.primary }, disabled && styles.disabled]}
    >
      <Text style={[styles.label, { color: tokens.onPrimary }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: { paddingVertical: 14, paddingHorizontal: 24, borderRadius: 999, alignItems: 'center' },
  disabled: { opacity: 0.4 },
  label: { fontFamily: FONT_FAMILY.sansSemiBold, fontSize: TYPE_SCALE.body },
});
