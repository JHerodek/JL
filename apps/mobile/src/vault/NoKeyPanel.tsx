import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { KeyScanner } from '../crypto/KeyScanner';
import { strings } from '../strings';
import { useTheme } from '../theme/ThemeProvider';
import type { Palette } from '../theme/tokens';

type Props = {
  /** Recebe o texto do QR. Resolve true se for a chave da área (a tela então recebe a chave). */
  onScan: (text: string) => Promise<boolean>;
  onLock: () => void;
};

/**
 * Área sem chave (o pareamento não terminou ou o QR não foi lido). Oferece ler a chave agora,
 * sem refazer o pareamento. Com a chave aceita, a tela da área recebe a chave e este painel sai.
 */
export function NoKeyPanel({ onScan, onLock }: Props) {
  const { tokens } = useTheme();
  const styles = useMemo(() => makeStyles(tokens), [tokens]);
  const [scanning, setScanning] = useState(false);

  if (scanning) {
    return (
      <View style={styles.container}>
        <KeyScanner onScan={onScan} />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <Text style={styles.notice}>{strings.vault.noKey}</Text>
      <Pressable accessibilityRole="button" onPress={() => setScanning(true)} style={styles.action}>
        <Text style={styles.button}>{strings.vault.readKey}</Text>
      </Pressable>
      <Pressable accessibilityRole="button" onPress={onLock} style={styles.action}>
        <Text style={styles.button}>{strings.vault.lock}</Text>
      </Pressable>
    </View>
  );
}

function makeStyles(t: Palette) {
  return StyleSheet.create({
    container: { flex: 1, padding: 12, gap: 12, backgroundColor: t.background },
    notice: { color: t.error },
    action: { padding: 8 },
    button: { color: t.text, fontSize: 16 },
  });
}
