import { StyleSheet, Text, View } from 'react-native';

import { useTheme } from '../theme/ThemeProvider';
import { FONT_FAMILY, TYPE_SCALE } from '../theme/typography';

/**
 * Bolha de mensagem: enviada em `primary`/`onPrimary`; recebida em `surfaceAlt`/`text`;
 * raio 18 (DESIGN.md seção 3).
 */
export function MessageBubble({ text, mine }: { text: string; mine: boolean }) {
  const { tokens } = useTheme();
  return (
    <View
      style={[
        styles.bubble,
        mine ? styles.mine : styles.theirs,
        { backgroundColor: mine ? tokens.primary : tokens.surfaceAlt },
      ]}
    >
      <Text
        style={{
          color: mine ? tokens.onPrimary : tokens.text,
          fontFamily: FONT_FAMILY.sans,
          fontSize: TYPE_SCALE.body,
        }}
      >
        {text}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  bubble: {
    maxWidth: '80%',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 18,
    marginVertical: 4,
  },
  mine: { alignSelf: 'flex-end' },
  theirs: { alignSelf: 'flex-start' },
});
