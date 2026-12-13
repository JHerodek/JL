import { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import MapView, { Marker, UrlTile } from 'react-native-maps';

import { useSession } from '../../src/auth/session';
import { useLocations } from '../../src/location/use-locations';
import { markersFor, regionFor } from '../../src/location/map-positions';
import { strings } from '../../src/strings';
import { useTheme } from '../../src/theme/ThemeProvider';
import type { Palette } from '../../src/theme/tokens';

/** Modelo de mapas: OpenStreetMap, sem chave de API do Google (decisão do plano, F5-T03). */
const OSM_TILES = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';

/** Mapa com a posição dos dois, ao vivo (F5-T03). */
export default function MapScreen() {
  const { tokens } = useTheme();
  const { session } = useSession();
  const positions = useLocations(session?.token);
  const styles = useMemo(() => makeStyles(tokens), [tokens]);

  const markers = useMemo(
    () => markersFor(positions, session?.userId ?? ''),
    [positions, session?.userId],
  );
  const region = useMemo(() => regionFor(markers), [markers]);

  if (!region) {
    return (
      <View style={styles.center}>
        <Text style={styles.text}>{strings.map.empty}</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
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
      <Text style={styles.attribution}>{strings.map.attribution}</Text>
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
