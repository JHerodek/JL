import { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import MapView, { Marker, UrlTile } from 'react-native-maps';

import { useSession } from '../../src/auth/session';
import { API_URL } from '../../src/config';
import { sendLocationPauseOnce } from '../../src/location/location-send';
import { pauseSharing, resumeSharing } from '../../src/location/location-sharing';
import { isLocationPaused } from '../../src/location/location-store';
import { useLocations } from '../../src/location/use-locations';
import { markersFor, regionFor } from '../../src/location/map-positions';
import { strings } from '../../src/strings';
import { useTheme } from '../../src/theme/ThemeProvider';
import type { Palette } from '../../src/theme/tokens';

/** Modelo de mapas: OpenStreetMap, sem chave de API do Google (decisão do plano, F5-T03). */
const OSM_TILES = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';

/** Mapa com a posição dos dois, ao vivo (F5-T03), e o botão de pausar e retomar (C-T05). */
export default function MapScreen() {
  const { tokens } = useTheme();
  const { session } = useSession();
  const positions = useLocations(session?.token);
  const styles = useMemo(() => makeStyles(tokens), [tokens]);
  // undefined até ler o estado salvo no aparelho.
  const [paused, setPaused] = useState<boolean | undefined>(undefined);
  const [notice, setNotice] = useState<string | undefined>(undefined);

  useEffect(() => {
    void isLocationPaused()
      .then(setPaused)
      .catch(() => setPaused(false));
  }, []);

  const markers = useMemo(
    () => markersFor(positions, session?.userId ?? ''),
    [positions, session?.userId],
  );
  const region = useMemo(() => regionFor(markers), [markers]);

  async function toggleSharing(): Promise<void> {
    setNotice(undefined);
    try {
      if (paused) {
        const result = await resumeSharing();
        if (result === 'denied') {
          setNotice(strings.map.resumeFailed);
          return;
        }
        setPaused(false);
        return;
      }
      // Primeiro para a leitura aqui; depois pede ao servidor para apagar a última posição.
      await pauseSharing();
      setPaused(true);
      if (session && !(await sendLocationPauseOnce({ baseUrl: API_URL(), token: session.token }))) {
        setNotice(strings.map.pauseRemoteFailed);
      }
    } catch {
      setNotice(paused ? strings.map.resumeFailed : strings.map.toggleFailed);
    }
  }

  return (
    <View style={styles.container}>
      {region ? (
        <MapView style={StyleSheet.absoluteFill} mapType="none" region={region}>
          <UrlTile urlTemplate={OSM_TILES} maximumZ={19} shouldReplaceMapContent />
          {markers.map((marker) => (
            <Marker
              key={marker.userId}
              coordinate={{ latitude: marker.latitude, longitude: marker.longitude }}
              title={marker.mine ? strings.map.you : strings.map.partner}
              pinColor={marker.mine ? tokens.primary : tokens.accent}
            />
          ))}
        </MapView>
      ) : (
        <View style={styles.center}>
          <Text style={styles.text}>{strings.map.empty}</Text>
        </View>
      )}

      <View style={styles.controls}>
        {paused !== undefined ? (
          <Text style={styles.status}>
            {paused ? strings.map.statusPaused : strings.map.statusSharing}
          </Text>
        ) : null}
        <Pressable
          accessibilityRole="button"
          onPress={() => void toggleSharing()}
          style={styles.button}
        >
          <Text style={styles.buttonText}>{paused ? strings.map.resume : strings.map.pause}</Text>
        </Pressable>
        {notice !== undefined ? <Text style={styles.notice}>{notice}</Text> : null}
      </View>

      {region ? <Text style={styles.attribution}>{strings.map.attribution}</Text> : null}
    </View>
  );
}

function makeStyles(t: Palette) {
  return StyleSheet.create({
    container: { flex: 1, backgroundColor: t.background },
    center: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      padding: 24,
      backgroundColor: t.background,
    },
    text: { color: t.textMuted, textAlign: 'center' },
    // Canto superior esquerdo: o botão SOS fica no direito.
    controls: {
      position: 'absolute',
      left: 12,
      top: 12,
      maxWidth: '60%',
      padding: 10,
      borderRadius: 12,
      gap: 6,
      backgroundColor: t.surface,
    },
    status: { color: t.text, fontSize: 13 },
    button: {
      alignSelf: 'flex-start',
      paddingHorizontal: 14,
      paddingVertical: 8,
      borderRadius: 999,
      backgroundColor: t.primary,
    },
    buttonText: { color: t.surface, fontWeight: '600' },
    notice: { color: t.primary, fontSize: 12 },
    attribution: {
      position: 'absolute',
      right: 8,
      bottom: 8,
      paddingHorizontal: 6,
      paddingVertical: 2,
      color: t.textMuted,
      backgroundColor: t.surface,
      fontSize: 11,
    },
  });
}
