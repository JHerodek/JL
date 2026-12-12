import { StyleSheet, Text, View } from 'react-native';

import { strings } from '../../src/strings';

/** Mapa com a posição dos dois: ainda não implementado (F5). */
export default function MapScreen() {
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
