import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { Redirect } from 'expo-router';

import { useSession } from '../src/auth/session';

/** Entrada do app: sem sessão vai para o pareamento; com sessão vai para o chat. */
export default function Index() {
  const { status } = useSession();

  if (status === 'loading') {
    return (
      <View style={styles.center}>
        <ActivityIndicator />
      </View>
    );
  }
  if (status === 'signed-in') {
    return <Redirect href="/(tabs)/chat" />;
  }
  return <Redirect href="/pair" />;
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});
