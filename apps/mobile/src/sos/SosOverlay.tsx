import { useEffect, useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';

import { useSession } from '../auth/session';
import { SosBanner } from './SosBanner';
import { SosButton } from './SosButton';
import { ensureSosAlarmChannel } from './sos-alarm-channel';
import { useIncoming } from './incoming-store';
import { useSosReceiver } from './sos-receiver';
import { useSosState } from './use-sos';
import { strings } from '../strings';

/**
 * Camada do SOS por cima de todas as telas: o botão no canto superior direito e, com alerta
 * ativo, a faixa do topo no lugar dele. Também recebe os SOS do parceiro e abre a tela de alerta.
 */
export function SosOverlay() {
  const insets = useSafeAreaInsets();
  const state = useSosState();
  const { session } = useSession();
  const incoming = useIncoming();
  const router = useRouter();
  const openedFor = useRef<string | undefined>(undefined);
  const showBanner = state.status === 'active' || state.error !== undefined;

  useSosReceiver(session?.token, session?.userId);

  useEffect(() => {
    void ensureSosAlarmChannel(strings.sosAlert.channelName).catch(() => undefined);
  }, []);

  // Abre a tela cheia uma vez por alerta. Fechar a tela não reabre o mesmo alerta.
  useEffect(() => {
    if (incoming.status === 'ringing' && openedFor.current !== incoming.alert.id) {
      openedFor.current = incoming.alert.id;
      router.push('/sos-alert');
    }
  }, [incoming, router]);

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
