import { Pressable, StyleSheet, Text } from 'react-native';

import { useTheme } from '../theme/ThemeProvider';
import { FONT_FAMILY, TYPE_SCALE } from '../theme/typography';

/** Chip (humor, filtros): pílula em `surfaceAlt`; selecionado em `primary`/`onPrimary`. */
export function Chip({
  label,
  selected = false,
  onPress,
}: {
  label: string;
  selected?: boolean;
  onPress: () => void;
}) {
  const { tokens } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={[styles.chip, { backgroundColor: selected ? tokens.primary : tokens.surfaceAlt }]}
    >
      <Text style={[styles.label, { color: selected ? tokens.onPrimary : tokens.text }]}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  chip: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999 },
  label: { fontFamily: FONT_FAMILY.sansSemiBold, fontSize: TYPE_SCALE.caption + 1 },
});
