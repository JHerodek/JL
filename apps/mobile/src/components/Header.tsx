import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { useTheme } from '../theme/ThemeProvider';
import { FONT_FAMILY, TYPE_SCALE } from '../theme/typography';

/**
 * Cabeçalho: título serifado à esquerda (cor `primary`), subtítulo embaixo e um espaço à
 * direita. O botão SOS entra nesse espaço (F5-T05); aqui ele só fica reservado.
 */
export function Header({
  title,
  subtitle,
  right,
}: {
  title: string;
  subtitle?: string;
  right?: ReactNode;
}) {
  const { tokens } = useTheme();
  return (
    <View style={[styles.header, { backgroundColor: tokens.background }]}>
      <View style={styles.titles}>
        <Text style={[styles.title, { color: tokens.primary }]}>{title}</Text>
        {subtitle ? (
          <Text style={[styles.subtitle, { color: tokens.textMuted }]}>{subtitle}</Text>
        ) : null}
      </View>
      <View style={styles.right}>{right}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 14,
  },
  titles: { flex: 1 },
  title: { fontFamily: FONT_FAMILY.serif, fontSize: TYPE_SCALE.title },
  subtitle: { fontFamily: FONT_FAMILY.sans, fontSize: TYPE_SCALE.caption, marginTop: 2 },
  right: { flexDirection: 'row', alignItems: 'center', gap: 8 },
});
