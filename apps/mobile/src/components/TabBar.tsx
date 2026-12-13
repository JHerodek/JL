import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useTheme } from '../theme/ThemeProvider';
import { FONT_FAMILY, TYPE_SCALE } from '../theme/typography';

export interface TabItem {
  key: string;
  label: string;
}

/**
 * Barra de abas: superfície creme; a aba ativa em `primary` com um ponto abaixo
 * (DESIGN.md seção 3). Os ícones de traço entram quando houver biblioteca de ícones.
 */
export function TabBar({
  items,
  activeKey,
  onSelect,
}: {
  items: TabItem[];
  activeKey: string;
  onSelect: (key: string) => void;
}) {
  const { tokens } = useTheme();
  return (
    <View style={[styles.bar, { backgroundColor: tokens.surface, borderTopColor: tokens.border }]}>
      {items.map((item) => {
        const active = item.key === activeKey;
        return (
          <Pressable
            key={item.key}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            onPress={() => onSelect(item.key)}
            style={styles.tab}
          >
            <Text style={[styles.label, { color: active ? tokens.primary : tokens.textMuted }]}>
              {item.label}
            </Text>
            <View
              style={[styles.dot, { backgroundColor: active ? tokens.primary : 'transparent' }]}
            />
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', borderTopWidth: 1, paddingBottom: 8, paddingTop: 10 },
  tab: { flex: 1, alignItems: 'center', gap: 4 },
  label: { fontFamily: FONT_FAMILY.sansSemiBold, fontSize: TYPE_SCALE.caption + 1 },
  dot: { width: 4, height: 4, borderRadius: 2 },
});
