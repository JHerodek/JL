import { Redirect, Tabs } from 'expo-router';
import { View } from 'react-native';

import { useSession } from '../../src/auth/session';
import { useAgendaReminderSync } from '../../src/agenda/use-agenda-reminder-sync';
import { usePushRegistration } from '../../src/push/use-push-registration';
import { useLocationSharing } from '../../src/location/use-location-sharing';
import { strings } from '../../src/strings';
import { TabBar } from '../../src/components/TabBar';
import { SosOverlay } from '../../src/sos/SosOverlay';

/** Abas do app. Sem sessão, volta para o pareamento. */
export default function TabsLayout() {
  const { status } = useSession();
  usePushRegistration();
  useLocationSharing(status === 'signed-in');
  useAgendaReminderSync(status === 'signed-in');
  if (status !== 'signed-in') {
    return <Redirect href="/pair" />;
  }

  return (
    <View style={{ flex: 1 }}>
      <Tabs
        screenOptions={{ headerShown: false }}
        tabBar={({ state, descriptors }) => (
          <TabBar
            items={[
              { key: 'chat', label: strings.tabs.chat },
              { key: 'daily', label: strings.tabs.daily },
              { key: 'drawing', label: strings.tabs.drawing },
              { key: 'map', label: strings.tabs.map },
            ]}
            activeKey={state.routes[state.index]?.name ?? 'chat'}
            onSelect={(key) => {
              const active = state.routes[state.index];
              if (active) {
                descriptors[active.key]?.navigation.navigate(key);
              }
            }}
          />
        )}
      >
        <Tabs.Screen name="chat" options={{ title: strings.tabs.chat }} />
        <Tabs.Screen name="daily" options={{ title: strings.tabs.daily }} />
        <Tabs.Screen name="drawing" options={{ title: strings.tabs.drawing }} />
        <Tabs.Screen name="map" options={{ title: strings.tabs.map }} />
      </Tabs>
      <SosOverlay />
    </View>
  );
}
