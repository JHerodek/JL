import { useEffect, useMemo, useRef, useState } from 'react';
import { FlatList, Image, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { usePreventScreenCapture } from 'expo-screen-capture';
import { SOCKET_EVENTS, socketAckSchema, vaultMessageSchema, type VaultMessage } from '@lj/shared';

import { API_URL } from '../config';
import { ThemeProvider, useTheme } from '../theme/ThemeProvider';
import type { Palette } from '../theme/tokens';
import { useSession } from '../auth/session';
import { createVaultCipher, type SodiumCore } from '../crypto/cipher';
import { expoSecretStore } from '../crypto/expo-secret-store';
import { createVaultKeyStore } from '../crypto/key-store';
import { loadSodium } from '../crypto/vault-sodium';
import { pickPhotoFromLibrary } from '../media/picker';
import { openRealtime, type RealtimeSocket } from '../chat/realtime';
import { newId } from '../lib/uuid';
import { strings } from '../strings';
import { downloadVaultMedia, listVaultMessages, uploadVaultMedia } from './vault-api';
import {
  openVaultMessage,
  openVaultPhoto,
  photoDataUri,
  sealVaultPhoto,
  sealVaultPhotoMessage,
  sealVaultText,
} from './vault-flow';
import type { VaultPayload, VaultPhotoMimeType } from './vault-payload';
import { holdAutoLock } from './auto-lock-guard';
import { withPhotoBytes } from './photo-source';
import { devicePhotoSource } from './photo-source.device';

interface VaultItem {
  id: string;
  mine: boolean;
  createdAt: string;
  payload: VaultPayload;
}

/**
 * Tela da área +18 (F3-T04). Mensagens e fotos ficam cifradas no servidor; aqui são abertas
 * só em memória. Tela com FLAG_SECURE: sem print e sem preview nos recentes. Usa o tema
 * invertido (DESIGN.md seção 4) só dentro da área.
 */
export function VaultScreen({ onLock }: { onLock: () => void }) {
  return (
    <ThemeProvider theme="inverted">
      <VaultContent onLock={onLock} />
    </ThemeProvider>
  );
}

function VaultContent({ onLock }: { onLock: () => void }) {
  usePreventScreenCapture();
  const { tokens } = useTheme();
  const styles = useMemo(() => makeStyles(tokens), [tokens]);
  const { session } = useSession();
  const token = session?.token ?? null;
  const userId = session?.userId ?? null;
  const baseUrl = API_URL();

  const [sodium, setSodium] = useState<SodiumCore | null>(null);
  const [key, setKey] = useState<Uint8Array | null | undefined>(undefined);
  const [items, setItems] = useState<VaultItem[]>([]);
  const [photos, setPhotos] = useState<Record<string, string>>({});
  const [draft, setDraft] = useState('');
  const [notice, setNotice] = useState<string | null>(null);
  const socketRef = useRef<RealtimeSocket | null>(null);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const loaded = await loadSodium();
      const storedKey = await createVaultKeyStore(expoSecretStore, loaded).load();
      if (!cancelled) {
        setSodium(loaded);
        setKey(storedKey ?? null);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!sodium || !key || !token || !userId) {
      return;
    }
    const cipher = createVaultCipher(sodium);
    const apiOptions = { baseUrl, token };
    const toItem = (message: VaultMessage): VaultItem | undefined => {
      const payload = openVaultMessage(cipher, key, message.envelope);
      if (!payload) {
        return undefined;
      }
      return {
        id: message.id,
        mine: message.senderId === userId,
        createdAt: message.createdAt,
        payload,
      };
    };

    const socket = openRealtime(baseUrl, token);
    socketRef.current = socket;
    socket.on(SOCKET_EVENTS.vaultNew, (raw?: unknown) => {
      const parsed = vaultMessageSchema.safeParse(raw);
      const item = parsed.success ? toItem(parsed.data) : undefined;
      if (item) {
        setItems((current) => mergeItems(current, [item]));
      }
    });

    listVaultMessages(apiOptions).then(
      (messages) => {
        const opened = messages.map(toItem).filter((item): item is VaultItem => item !== undefined);
        setItems((current) => mergeItems(current, opened));
      },
      () => setNotice(strings.vault.loadFailed),
    );

    return () => {
      socket.disconnect();
      socketRef.current = null;
    };
  }, [sodium, key, token, userId, baseUrl]);

  // Abre as fotos que ainda não estão em memória, uma vez por id.
  useEffect(() => {
    if (!sodium || !key || !token) {
      return;
    }
    const cipher = createVaultCipher(sodium);
    for (const item of items) {
      if (item.payload.type !== 'photo' || photos[item.id]) {
        continue;
      }
      const photo = item.payload;
      downloadVaultMedia({ baseUrl, token }, photo.mediaId)
        .then((ciphertext) => openVaultPhoto(cipher, sodium, key, photo, ciphertext))
        .then((bytes) => {
          const uri = photoDataUri(sodium, photo.mimeType, bytes);
          setPhotos((current) => ({ ...current, [item.id]: uri }));
        })
        .catch(() => setNotice(strings.vault.photoFailed));
    }
  }, [items, photos, sodium, key, token, baseUrl]);

  async function sendText() {
    const text = draft.trim();
    if (!text || !sodium || !key || !token) {
      return;
    }
    const cipher = createVaultCipher(sodium);
    await emit(sealVaultText(cipher, key, text), text.length > 0);
    setDraft('');
  }

  async function sendPhoto() {
    if (!sodium || !key || !token) {
      return;
    }
    const picked = await holdAutoLock(() => pickPhotoFromLibrary());
    if (picked.kind !== 'picked') {
      if (picked.kind !== 'cancelled') {
        setNotice(strings.vault.sendFailed);
      }
      return;
    }
    try {
      const cipher = createVaultCipher(sodium);
      const mimeType = picked.media.mimeType as VaultPhotoMimeType;
      // A cópia do seletor é apagada do cache logo depois de cifrada, mesmo se algo falhar.
      const message = await withPhotoBytes(picked.media.uri, devicePhotoSource, async (bytes) => {
        const sealed = sealVaultPhoto(cipher, sodium, key, bytes);
        const { id: mediaId } = await uploadVaultMedia({ baseUrl, token }, sealed.ciphertext);
        return sealVaultPhotoMessage(cipher, key, { mediaId, nonce: sealed.nonce, mimeType });
      });
      await emit(message, true);
    } catch {
      setNotice(strings.vault.sendFailed);
    }
  }

  async function emit(envelope: ReturnType<typeof sealVaultText>, ok: boolean) {
    const socket = socketRef.current;
    if (!socket || !ok) {
      setNotice(strings.vault.sendFailed);
      return;
    }
    try {
      const ack = socketAckSchema.parse(
        await socket.emitWithAck(SOCKET_EVENTS.vaultNew, { id: newId(), envelope }),
      );
      if (!('data' in ack)) {
        setNotice(strings.vault.sendFailed);
        return;
      }
      const message = vaultMessageSchema.parse(ack.data);
      const payload = key
        ? openVaultMessage(createVaultCipher(sodium as SodiumCore), key, message.envelope)
        : undefined;
      if (payload) {
        setItems((current) =>
          mergeItems(current, [
            { id: message.id, mine: true, createdAt: message.createdAt, payload },
          ]),
        );
      }
      setNotice(null);
    } catch {
      setNotice(strings.vault.sendFailed);
    }
  }

  if (key === null) {
    return (
      <View style={styles.container}>
        <Text style={styles.notice}>{strings.vault.noKey}</Text>
        <Pressable accessibilityRole="button" onPress={onLock} style={styles.attach}>
          <Text style={styles.button}>{strings.vault.lock}</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Pressable accessibilityRole="button" onPress={onLock}>
          <Text style={styles.button}>{strings.vault.lock}</Text>
        </Pressable>
      </View>

      {notice ? <Text style={styles.notice}>{notice}</Text> : null}

      <FlatList
        data={items}
        keyExtractor={(item) => item.id}
        ListEmptyComponent={<Text style={styles.empty}>{strings.vault.empty}</Text>}
        renderItem={({ item }) => (
          <View style={[styles.bubble, item.mine ? styles.mine : styles.theirs]}>
            {item.payload.type === 'text' ? (
              <Text style={styles.text}>{item.payload.text}</Text>
            ) : photos[item.id] ? (
              <Image
                accessibilityLabel={strings.vault.photoLabel}
                source={{ uri: photos[item.id] }}
                style={styles.photo}
                resizeMode="cover"
              />
            ) : (
              <Text style={styles.text}>{strings.vault.photoLabel}</Text>
            )}
          </View>
        )}
      />

      <View style={styles.composer}>
        <Pressable
          accessibilityRole="button"
          onPress={() => void sendPhoto()}
          style={styles.attach}
        >
          <Text style={styles.button}>{strings.vault.attachPhoto}</Text>
        </Pressable>
        <TextInput
          accessibilityLabel={strings.vault.inputLabel}
          style={styles.input}
          value={draft}
          onChangeText={setDraft}
        />
        <Pressable accessibilityRole="button" onPress={() => void sendText()} style={styles.attach}>
          <Text style={styles.button}>{strings.vault.send}</Text>
        </Pressable>
      </View>
    </View>
  );
}

/** Junta mensagens sem repetir o mesmo id e mantém a ordem de chegada. */
function mergeItems(current: VaultItem[], incoming: VaultItem[]): VaultItem[] {
  const seen = new Set(current.map((item) => item.id));
  const fresh = incoming.filter((item) => !seen.has(item.id));
  return fresh.length === 0 ? current : [...current, ...fresh];
}

function makeStyles(t: Palette) {
  return StyleSheet.create({
    container: { flex: 1, padding: 12, gap: 8, backgroundColor: t.background },
    header: { flexDirection: 'row', justifyContent: 'flex-end' },
    button: { color: t.text, fontSize: 16 },
    notice: { color: t.error },
    empty: { color: t.textMuted, textAlign: 'center', marginTop: 24 },
    bubble: { padding: 10, borderRadius: 12, marginVertical: 4, maxWidth: '80%' },
    mine: { alignSelf: 'flex-end', backgroundColor: t.surfaceAlt },
    theirs: { alignSelf: 'flex-start', backgroundColor: t.surface },
    text: { color: t.text },
    photo: { width: 220, height: 220, borderRadius: 8 },
    composer: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    attach: { padding: 8 },
    input: {
      flex: 1,
      borderWidth: 1,
      borderColor: t.border,
      borderRadius: 8,
      padding: 10,
      fontSize: 16,
      color: t.text,
    },
  });
}
