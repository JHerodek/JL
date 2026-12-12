import { StyleSheet, Text, View } from 'react-native';

import { strings } from '../../src/strings';

/** Desenho ao vivo: ainda não implementado (F4). */
export default function DrawingScreen() {
  return (
    <View style={styles.center}>
      <Text style={styles.text}>{strings.comingSoon}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#FFFFFF' },
  text: { color: '#4A4A4F' },
});
