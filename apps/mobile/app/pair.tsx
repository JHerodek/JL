import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import { usePreventScreenCapture } from 'expo-screen-capture';

import { createApiClient } from '../src/api/client';
import { createEndpoints } from '../src/api/endpoints';
import { userMessage } from '../src/api/errors';
import { API_URL } from '../src/config';
import { useSession } from '../src/auth/session';
import { useTheme } from '../src/theme/ThemeProvider';
import type { Palette } from '../src/theme/tokens';
import { strings } from '../src/strings';
import { KeyQrCode } from '../src/crypto/KeyQrCode';
import { KeyScanner } from '../src/crypto/KeyScanner';
import { expoSecretStore } from '../src/crypto/expo-secret-store';
import { encodeKeyPayload } from '../src/crypto/key-exchange';
import { acceptScannedVaultKey, loadOrCreateVaultKey } from '../src/crypto/vault-key';
import { loadSodium } from '../src/crypto/vault-sodium';

type Mode = 'create' | 'join';

/**
 * Pareamento: o primeiro aparelho cria o casal e mostra o código; o segundo digita o código.
 */
export default function PairScreen() {
  const { tokens } = useTheme();
  const styles = useMemo(() => makeStyles(tokens), [tokens]);
  const router = useRouter();
  // O QR de configuração carrega a chave da área: sem print nem preview nos recentes.
  usePreventScreenCapture();
  const { signInWithToken } = useSession();
  const [mode, setMode] = useState<Mode>('create');
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [createdCode, setCreatedCode] = useState<string | null>(null);
  const [vaultQr, setVaultQr] = useState<string | null>(null);
  const [awaitingKey, setAwaitingKey] = useState(false);

  const endpoints = createEndpoints(
    createApiClient({ baseUrl: API_URL(), getToken: async () => null }),
  );

  async function handleCreate() {
    setBusy(true);
    setError(null);
    try {
      const result = await endpoints.startPairing({ name: name.trim() });
      await signInWithToken(result.token);
      const sodium = await loadSodium();
      const key = await loadOrCreateVaultKey(expoSecretStore, sodium);
      setVaultQr(encodeKeyPayload(sodium, key));
      setCreatedCode(result.pairingCode);
    } catch (caught) {
      setError(userMessage(caught));
    } finally {
      setBusy(false);
    }
  }

  async function handleJoin() {
    setBusy(true);
    setError(null);
    try {
      const result = await endpoints.joinPairing({ code: code.trim(), name: name.trim() });
      await signInWithToken(result.token);
      setAwaitingKey(true);
    } catch (caught) {
      setError(userMessage(caught));
    } finally {
      setBusy(false);
    }
  }

  async function handleScannedKey(text: string): Promise<boolean> {
    const sodium = await loadSodium();
    const accepted = await acceptScannedVaultKey(expoSecretStore, sodium, text);
    if (accepted) {
      router.replace('/(tabs)/chat');
    }
    return accepted;
  }

  if (awaitingKey) {
    return (
      <View style={styles.container}>
        <KeyScanner onScan={handleScannedKey} />
      </View>
    );
  }

  if (createdCode) {
    return (
      <View style={styles.container}>
        <Text style={styles.title}>{strings.pair.codeTitle}</Text>
        <Text selectable style={styles.code}>
          {createdCode}
        </Text>
        <Text style={styles.hint}>{strings.pair.codeHint}</Text>
        {vaultQr ? <KeyQrCode value={vaultQr} /> : null}
        <Pressable
          accessibilityRole="button"
          style={styles.button}
          onPress={() => router.replace('/(tabs)/chat')}
        >
          <Text style={styles.buttonText}>{strings.pair.continueButton}</Text>
        </Pressable>
      </View>
    );
  }

  const canSubmit = !busy && name.trim() !== '' && (mode === 'create' || code.trim() !== '');

  return (
    <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
      <Text style={styles.title}>{strings.pair.title}</Text>

      <View style={styles.tabs}>
        {(['create', 'join'] as const).map((option) => (
          <Pressable
            key={option}
            accessibilityRole="tab"
            accessibilityState={{ selected: mode === option }}
            style={[styles.tab, mode === option && styles.tabActive]}
            onPress={() => {
              setMode(option);
              setError(null);
            }}
          >
            <Text style={[styles.tabText, mode === option && styles.tabTextActive]}>
              {option === 'create' ? strings.pair.createTab : strings.pair.joinTab}
            </Text>
          </Pressable>
        ))}
      </View>

      <Text style={styles.label}>{strings.pair.nameLabel}</Text>
      <TextInput
        accessibilityLabel={strings.pair.nameLabel}
        style={styles.input}
        value={name}
        onChangeText={setName}
        maxLength={40}
        autoCapitalize="words"
      />

      {mode === 'join' ? (
        <>
          <Text style={styles.label}>{strings.pair.codeLabel}</Text>
          <TextInput
            accessibilityLabel={strings.pair.codeLabel}
            style={styles.input}
            value={code}
            onChangeText={(value) => setCode(value.replace(/\D/g, '').slice(0, 6))}
            keyboardType="number-pad"
            maxLength={6}
          />
        </>
      ) : null}

      {error ? <Text style={styles.error}>{error}</Text> : null}

      <Pressable
        accessibilityRole="button"
        disabled={!canSubmit}
        style={[styles.button, !canSubmit && styles.buttonDisabled]}
        onPress={mode === 'create' ? handleCreate : handleJoin}
      >
        <Text style={styles.buttonText}>
          {busy
            ? strings.pair.working
            : mode === 'create'
              ? strings.pair.createButton
              : strings.pair.joinButton}
        </Text>
      </Pressable>
    </ScrollView>
  );
}

function makeStyles(t: Palette) {
  return StyleSheet.create({
    container: {
      flexGrow: 1,
      padding: 24,
      gap: 12,
      justifyContent: 'center',
      backgroundColor: t.background,
    },
    title: { fontSize: 22, fontWeight: '600', color: t.text, textAlign: 'center' },
    tabs: { flexDirection: 'row', gap: 8, marginBottom: 8 },
    tab: {
      flex: 1,
      paddingVertical: 10,
      borderRadius: 8,
      borderWidth: 1,
      borderColor: t.border,
      alignItems: 'center',
    },
    tabActive: { borderColor: t.primary, backgroundColor: t.primary },
    tabText: { color: t.text },
    tabTextActive: { color: t.onPrimary },
    label: { color: t.textMuted, marginTop: 4 },
    input: {
      borderWidth: 1,
      borderColor: t.border,
      borderRadius: 8,
      padding: 12,
      fontSize: 16,
      color: t.text,
    },
    error: { color: t.error },
    button: {
      backgroundColor: t.primary,
      borderRadius: 8,
      padding: 14,
      alignItems: 'center',
      marginTop: 8,
    },
    buttonDisabled: { opacity: 0.4 },
    buttonText: { color: t.onPrimary, fontSize: 16, fontWeight: '600' },
    code: {
      fontSize: 40,
      fontWeight: '700',
      letterSpacing: 6,
      textAlign: 'center',
      color: t.text,
    },
    hint: { color: t.textMuted, textAlign: 'center' },
  });
}
