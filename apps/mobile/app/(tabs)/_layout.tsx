import { Redirect, Tabs } from 'expo-router';

import { useSession } from '../../src/auth/session';
import { usePushRegistration } from '../../src/push/use-push-registration';
import { strings } from '../../src/strings';

/** Abas do app. Sem sessão, volta para o pareamento. */
export default function TabsLayout() {
  const { status } = useSession();
  usePushRegistration();
  if (status !== 'signed-in') {
    return <Redirect href="/pair" />;
  }

  return (
    <Tabs screenOptions={{ headerShown: false }}>
      <Tabs.Screen name="chat" options={{ title: strings.tabs.chat }} />
      <Tabs.Screen name="daily" options={{ title: strings.tabs.daily }} />
      <Tabs.Screen name="drawing" options={{ title: strings.tabs.drawing }} />
      <Tabs.Screen name="map" options={{ title: strings.tabs.map }} />
    </Tabs>
  );
}
