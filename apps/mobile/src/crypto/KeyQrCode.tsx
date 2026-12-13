import { Text, View } from 'react-native';
import QRCode from 'react-native-qrcode-svg';

import { strings } from '../strings';

/** Mostra o QR com a chave do casal para o outro celular ler presencialmente. */
export function KeyQrCode({ value }: { value: string }) {
  return (
    <View accessibilityRole="image" accessibilityLabel={strings.vaultKey.qrTitle}>
      <Text>{strings.vaultKey.qrTitle}</Text>
      <QRCode value={value} size={220} />
      <Text>{strings.vaultKey.qrHint}</Text>
    </View>
  );
}
