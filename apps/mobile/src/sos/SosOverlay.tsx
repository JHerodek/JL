import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { SosBanner } from './SosBanner';
import { SosButton } from './SosButton';
import { useSosState } from './use-sos';

/**
 * Camada do SOS por cima de todas as telas: o botão no canto superior direito e, com alerta
 * ativo, a faixa do topo no lugar dele.
 */
export function SosOverlay() {
  const insets = useSafeAreaInsets();
  const state = useSosState();
  const showBanner = state.status === 'active' || state.error !== undefined;

  return (
    <View pointerEvents="box-none" style={StyleSheet.absoluteFill}>
      {showBanner ? (
        <View style={[styles.top, { paddingTop: insets.top }]}>
          <SosBanner />
        </View>
      ) : (
        <View style={[styles.button, { top: insets.top + 12 }]}>
          <SosButton />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  top: { position: 'absolute', top: 0, left: 0, right: 0 },
  button: { position: 'absolute', right: 16 },
});
