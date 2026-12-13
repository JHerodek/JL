import { useEffect, useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import MapView, { Marker, UrlTile } from 'react-native-maps';
import { useRouter } from 'expo-router';

import { useIncoming } from '../src/sos/incoming-store';
import { alertScreenStateOf } from '../src/sos/incoming-sos';
import { openDndAccessSettings } from '../src/sos/dnd-access';
import { useSosAlarm } from '../src/sos/use-sos-alarm';
import { strings } from '../src/strings';
import { useTheme } from '../src/theme/ThemeProvider';
import type { Palette } from '../src/theme/tokens';

const OSM_TILES = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';

/**
 * Tela cheia do SOS recebido: alarme, mapa com a posição de quem disparou e o horário. Quando o
 * parceiro toca em "Estou bem", a tela mostra o encerramento e o alarme para.
 */
export default function SosAlertScreen() {
  const { tokens } = useTheme();
  const router = useRouter();
  const incoming = useIncoming();
  const screen = alertScreenStateOf(incoming);
  const styles = useMemo(() => makeStyles(tokens), [tokens]);

  useSosAlarm(screen === 'active' || screen === 'updated');

  useEffect(() => {
    if (screen === 'none') {
      router.back();
    }
  }, [screen, router]);

  if (incoming.status === 'none') {
    return null;
  }

  if (incoming.status === 'ended') {
    return (
      <View style={styles.container}>
        <Text style={styles.title}>{strings.sosAlert.title}</Text>
        <Text style={styles.body}>{strings.sosAlert.ended}</Text>
        <Pressable accessibilityRole="button" onPress={() => router.back()} style={styles.button}>
          <Text style={styles.buttonText}>{strings.sosAlert.close}</Text>
        </Pressable>
      </View>
    );
  }

  const { alert } = incoming;
  const time = new Date(alert.takenAt).toLocaleTimeString('pt-BR', {
    hour: '2-digit',
    minute: '2-digit',
  });

  return (
    <View style={styles.container}>
      <Text style={styles.title}>{strings.sosAlert.title}</Text>
      <Text style={styles.body}>
        {screen === 'updated'
          ? `${strings.sosAlert.updatedAt} ${time}`
          : `${strings.sosAlert.startedAt} ${time}`}
      </Text>
      <View style={styles.map}>
        <MapView
          style={StyleSheet.absoluteFill}
          mapType="none"
          region={{
            latitude: alert.latitude,
            longitude: alert.longitude,
            latitudeDelta: 0.01,
            longitudeDelta: 0.01,
          }}
        >
          <UrlTile urlTemplate={OSM_TILES} maximumZ={19} shouldReplaceMapContent />
          <Marker
            coordinate={{ latitude: alert.latitude, longitude: alert.longitude }}
            pinColor={tokens.sos}
          />
        </MapView>
      </View>
      <Text style={styles.hint}>{strings.sosAlert.dndHint}</Text>
      <Pressable
        accessibilityRole="button"
        onPress={() => void openDndAccessSettings()}
        style={styles.secondary}
      >
        <Text style={styles.secondaryText}>{strings.sosAlert.dndButton}</Text>
      </Pressable>
      <Pressable accessibilityRole="button" onPress={() => router.back()} style={styles.button}>
        <Text style={styles.buttonText}>{strings.sosAlert.close}</Text>
      </Pressable>
    </View>
  );
}

function makeStyles(t: Palette) {
  return StyleSheet.create({
    container: { flex: 1, padding: 20, paddingTop: 56, gap: 12, backgroundColor: t.background },
    title: { fontSize: 24, fontWeight: '700', color: t.sos },
    body: { fontSize: 16, color: t.text },
    map: { flex: 1, borderRadius: 16, overflow: 'hidden', backgroundColor: t.surface },
    hint: { fontSize: 13, color: t.textMuted },
    button: {
      paddingVertical: 14,
      borderRadius: 999,
      alignItems: 'center',
      backgroundColor: t.sos,
    },
    buttonText: { fontSize: 16, fontWeight: '700', color: t.background },
    secondary: {
      paddingVertical: 12,
      borderRadius: 999,
      alignItems: 'center',
      borderWidth: 1,
      borderColor: t.border,
    },
    secondaryText: { fontSize: 15, color: t.text },
  });
}
