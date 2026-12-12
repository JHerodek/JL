import { StyleSheet, Text, View } from 'react-native';

import { strings } from '../../src/strings';

/** Dia a dia: ainda não implementado (F6). */
export default function DailyScreen() {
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
