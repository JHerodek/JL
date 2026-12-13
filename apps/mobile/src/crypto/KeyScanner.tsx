import { CameraView, useCameraPermissions } from 'expo-camera';
import { useState } from 'react';
import { Button, Text, View } from 'react-native';

import { strings } from '../strings';

type ScannerProps = {
  /** Recebe o texto lido. Resolve true se for uma chave válida; false faz a tela pedir de novo. */
  onScan: (text: string) => Promise<boolean>;
};

/** Lê o QR do outro celular com a câmera. Só aceita o formato da chave (validado por onScan). */
export function KeyScanner({ onScan }: ScannerProps) {
  const [permission, requestPermission] = useCameraPermissions();
  const [invalid, setInvalid] = useState(false);
  const [done, setDone] = useState(false);

  if (!permission) {
    return null;
  }
  if (!permission.granted) {
    return (
      <View>
        <Text>{strings.vaultKey.permissionNeeded}</Text>
        <Button
          title={strings.vaultKey.permissionButton}
          onPress={() => void requestPermission()}
        />
      </View>
    );
  }

  return (
    <View>
      <Text>{strings.vaultKey.scanTitle}</Text>
      <Text>{strings.vaultKey.scanHint}</Text>
      {invalid ? <Text>{strings.vaultKey.invalidCode}</Text> : null}
      <CameraView
        style={{ width: 260, height: 260 }}
        barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
        onBarcodeScanned={
          done
            ? undefined
            : ({ data }) => {
                setDone(true);
                void onScan(data).then((accepted) => {
                  setInvalid(!accepted);
                  setDone(accepted);
                });
              }
        }
      />
    </View>
  );
}
