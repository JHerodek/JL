import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AppState,
  FlatList,
  Image,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { usePreventScreenCapture } from 'expo-screen-capture';
import {
  SOCKET_EVENTS,
  vaultMessageSchema,
  type CryptoEnvelope,
  type MediaKind,
  type VaultMessage,
} from '@lj/shared';

import { API_URL } from '../config';
import { ThemeProvider, useTheme } from '../theme/ThemeProvider';
import type { Palette } from '../theme/tokens';
import { useSession } from '../auth/session';
import { createVaultCipher, type SodiumCore } from '../crypto/cipher';
import { expoSecretStore } from '../crypto/expo-secret-store';
import { createVaultKeyStore } from '../crypto/key-store';
import { KeyQrCode } from '../crypto/KeyQrCode';
import { encodeKeyPayload } from '../crypto/key-exchange';
import { acceptScannedVaultKey } from '../crypto/vault-key';
import { loadSodium } from '../crypto/vault-sodium';
import { AudioMessage } from '../media/AudioMessage';
import { VideoMessage } from '../media/VideoMessage';
import { pickPhotoFromLibrary, recordVideo, type PickResult } from '../media/picker';
import { useVoiceRecorder } from '../media/use-voice-recorder';
import type { LocalMedia } from '../outbox/outbox';
import { openRealtime, type RealtimeSocket } from '../chat/realtime';
import { newId } from '../lib/uuid';
import { strings } from '../strings';
import { downloadVaultMedia, listVaultMessages, uploadVaultMedia } from './vault-api';
import { fetchVaultPages } from './vault-sync';
import { devicePrivateFileSink } from './private-files.device';
import { discardOnLeave } from './leave-recording';
import { sendQueuedEnvelope } from './vault-send';
import { createVaultQueueStorage } from './vault-queue.storage';
import { VaultQueue } from './vault-queue';
import { createPrivateFiles } from './private-files';
import { sealAttachment } from './vault-attachments';
import { openVaultMedia, openVaultMessage, photoDataUri, sealVaultText } from './vault-flow';
import type { VaultPayload } from './vault-payload';
import { createPhotoLoader, type PhotoLoader } from './photo-loader';
import { holdAutoLock } from './auto-lock-guard';
import { startAudioRecording } from './audio-start';
import { devicePhotoSource } from './photo-source.device';
import { NoKeyPanel } from './NoKeyPanel';
import { shouldCover } from './privacy-cover';

type VaultPhotoPayload = Extract<VaultPayload, { type: 'photo' }>;

interface VaultItem {
  id: string;
  mine: boolean;
  createdAt: string;
  payload: VaultPayload;
}

/** Extensão do arquivo temporário de reprodução, pelo MIME da mídia. */
const EXTENSION_BY_MIME: Readonly<Record<string, string>> = {
  'audio/mp4': 'm4a',
  'audio/aac': 'aac',
  'audio/ogg': 'ogg',
  'video/mp4': 'mp4',
  'video/webm': 'webm',
};

/**
 * Tela da área +18 (F3-T04 e F3-T05). Mensagens e mídia ficam cifradas no servidor; aqui são
 * abertas só em memória, exceto áudio e vídeo, que o player precisa ler de um arquivo: esses
 * ficam no cache privado e são apagados ao sair da área. Tela com FLAG_SECURE: sem print e sem
 * preview nos recentes. Usa o tema invertido (DESIGN.md seção 4) só dentro da área.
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
  /** Foto como data URI, e áudio/vídeo como endereço do arquivo temporário, por id da mensagem. */
  const [opened, setOpened] = useState<Record<string, string>>({});
  const [draft, setDraft] = useState('');
  const [notice, setNotice] = useState<string | null>(null);
  const socketRef = useRef<RealtimeSocket | null>(null);
  const queueRef = useRef<VaultQueue | null>(null);
  /** Última mensagem vinda da API. Só as páginas da API avançam o cursor; o tempo real não. */
  const cursorRef = useRef<string | undefined>(undefined);
  const privateFiles = useRef(createPrivateFiles(devicePrivateFileSink)).current;
  const recorder = useVoiceRecorder();
  // Refs para o efeito de saída ler o gravador e o estado mais recentes.
  const recorderRef = useRef(recorder);
  recorderRef.current = recorder;
  const recordingRef = useRef(false);
  recordingRef.current = recorder.state.phase === 'recording';
  const [covered, setCovered] = useState(false);
  const [showKey, setShowKey] = useState(false);

  // Fora do primeiro plano a tela vira só o fundo (privacy-cover.ts).
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      setCovered(shouldCover(state));
    });
    return () => subscription.remove();
  }, []);

  // Ao abrir e ao sair da área (fechar, bloquear ou ir para segundo plano), apaga os temporários.
  // Saindo com gravação em andamento, para o gravador e apaga o arquivo parcial sem cifra.
  useEffect(() => {
    void privateFiles.clear();
    return () => {
      void discardOnLeave(
        recordingRef.current,
        () => recorderRef.current.discard(),
        (uri) => devicePrivateFileSink.remove(uri),
      ).finally(() => privateFiles.clear());
    };
  }, [privateFiles]);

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

    cursorRef.current = undefined;
    const syncVault = () =>
      fetchVaultPages(
        { after: cursorRef.current },
        (query) => listVaultMessages(apiOptions, query),
        (page) => {
          const opened = page.map(toItem).filter((item): item is VaultItem => item !== undefined);
          setItems((current) => mergeItems(current, opened));
        },
      ).then((last) => {
        cursorRef.current = last;
      });

    const socket = openRealtime(baseUrl, token);
    socketRef.current = socket;
    socket.on(SOCKET_EVENTS.vaultNew, (raw?: unknown) => {
      const parsed = vaultMessageSchema.safeParse(raw);
      const item = parsed.success ? toItem(parsed.data) : undefined;
      if (item) {
        setItems((current) => mergeItems(current, [item]));
      }
    });

    const queue = new VaultQueue({
      store: createVaultQueueStorage(userId),
      send: (queued) => sendQueuedEnvelope(socketRef.current, queued),
    });
    queueRef.current = queue;
    // Ao (re)conectar: primeiro busca o que chegou na queda, depois envia a fila.
    socket.on('connect', () => {
      void syncVault()
        .catch(() => setNotice(strings.vault.loadFailed))
        .then(() => flushQueue());
    });
    void queue.load().then(() => flushQueue());

    void syncVault().catch(() => setNotice(strings.vault.loadFailed));

    return () => {
      socket.disconnect();
      socketRef.current = null;
      queueRef.current = null;
    };
  }, [sodium, key, token, userId, baseUrl]);

  // Um carregador de fotos por sessão da área: cada foto baixa uma vez (ver photo-loader.ts).
  const photoLoaderRef = useRef<PhotoLoader<VaultPhotoPayload> | null>(null);
  useEffect(() => {
    if (!sodium || !key || !token) {
      return;
    }
    const cipher = createVaultCipher(sodium);
    const loader = createPhotoLoader<VaultPhotoPayload>({
      download: (mediaId) => downloadVaultMedia({ baseUrl, token }, mediaId),
      open: async (photo, ciphertext) =>
        photoDataUri(
          sodium,
          photo.mimeType,
          openVaultMedia(cipher, sodium, key, photo, ciphertext),
        ),
      onOpened: (id, uri) => setOpened((current) => ({ ...current, [id]: uri })),
      onFailed: () => setNotice(strings.vault.photoFailed),
    });
    photoLoaderRef.current = loader;
    return () => {
      loader.dispose();
      photoLoaderRef.current = null;
    };
  }, [sodium, key, token, baseUrl]);

  useEffect(() => {
    const photos = items.flatMap((item) =>
      item.payload.type === 'photo' ? [{ id: item.id, photo: item.payload }] : [],
    );
    photoLoaderRef.current?.request(photos);
  }, [items, sodium, key, token, baseUrl]);

  async function sendText() {
    const text = draft.trim();
    if (!text || !sodium || !key || !token) {
      return;
    }
    const cipher = createVaultCipher(sodium);
    await emit(sealVaultText(cipher, key, text));
    setDraft('');
  }

  /** Cifra e envia um arquivo do aparelho. A cópia do cache é apagada depois. */
  async function sendMedia(media: LocalMedia, kind: MediaKind) {
    if (!sodium || !key || !token) {
      return;
    }
    try {
      const envelope = await sealAttachment(
        {
          cipher: createVaultCipher(sodium),
          sodium,
          key,
          source: devicePhotoSource,
          upload: (ciphertext, mediaKind) =>
            uploadVaultMedia({ baseUrl, token }, ciphertext, mediaKind),
        },
        media,
        kind,
      );
      if (!envelope) {
        setNotice(strings.vault.sendFailed);
        return;
      }
      await emit(envelope);
    } catch {
      setNotice(strings.vault.sendFailed);
    }
  }

  async function sendPhoto() {
    const picked = await holdAutoLock(() => pickPhotoFromLibrary());
    if (picked.kind === 'picked') {
      await sendMedia(picked.media, 'image');
    } else if (picked.kind !== 'cancelled') {
      setNotice(strings.vault.sendFailed);
    }
  }

  async function toggleAudio() {
    if (recorder.state.phase !== 'recording') {
      const started = await startAudioRecording(recorder);
      if (started === 'denied') {
        setNotice(strings.vault.micDenied);
      }
      return;
    }
    const media = await recorder.stop();
    if (media) {
      await sendMedia(media, 'audio');
    }
  }

  async function sendVideo() {
    const picked: PickResult = await holdAutoLock(() => recordVideo());
    if (picked.kind === 'picked') {
      await sendMedia(picked.media, 'video');
    } else if (picked.kind === 'too_long') {
      setNotice(strings.vault.videoTooLong);
    } else if (picked.kind === 'too_large') {
      setNotice(strings.vault.videoTooLarge);
    } else if (picked.kind !== 'cancelled') {
      setNotice(strings.vault.sendFailed);
    }
  }

  /** Baixa e decifra um áudio ou vídeo, e grava num arquivo temporário privado para o player. */
  async function openFile(item: VaultItem) {
    const attachment = item.payload;
    if (!sodium || !key || !token) {
      return;
    }
    if (attachment.type !== 'audio' && attachment.type !== 'video') {
      return;
    }
    const extension = EXTENSION_BY_MIME[attachment.mimeType] ?? 'bin';
    try {
      const cipher = createVaultCipher(sodium);
      const ciphertext = await downloadVaultMedia({ baseUrl, token }, attachment.mediaId);
      const bytes = openVaultMedia(cipher, sodium, key, attachment, ciphertext);
      const uri = await privateFiles.save(`lj-vault-${newId()}.${extension}`, bytes);
      setOpened((current) => ({ ...current, [item.id]: uri }));
    } catch {
      setNotice(strings.vault.mediaFailed);
    }
  }

  /**
   * Guarda o envelope na fila e tenta enviar. Sem conexão a mensagem fica no aparelho, cifrada,
   * e vai na próxima vez que o socket conectar (F3-T06).
   */
  async function emit(envelope: CryptoEnvelope) {
    const queue = queueRef.current;
    if (!queue) {
      setNotice(strings.vault.sendFailed);
      return;
    }
    await queue.enqueue(newId(), envelope, new Date().toISOString());
    await flushQueue();
  }

  /** Envia a fila pendente. Mensagem confirmada entra na lista; o resto fica para depois. */
  async function flushQueue() {
    const queue = queueRef.current;
    if (!queue || !sodium || !key) {
      return;
    }
    const cipher = createVaultCipher(sodium);
    await queue.flush({
      onSent: (message) => {
        const payload = openVaultMessage(cipher, key, message.envelope);
        if (payload) {
          setItems((current) =>
            mergeItems(current, [
              {
                id: message.id,
                mine: message.senderId === userId,
                createdAt: message.createdAt,
                payload,
              },
            ]),
          );
        }
      },
      onRejected: () => setNotice(strings.vault.sendFailed),
    });
    setNotice(queue.pending().length > 0 ? strings.vault.queued : null);
  }

  /** Leitura da chave do outro celular, na área sem chave: grava e carrega a chave na tela. */
  async function handleScannedKey(text: string): Promise<boolean> {
    if (!sodium) {
      return false;
    }
    const accepted = await acceptScannedVaultKey(expoSecretStore, sodium, text);
    if (accepted) {
      const stored = await createVaultKeyStore(expoSecretStore, sodium).load();
      setKey(stored ?? null);
    }
    return accepted;
  }

  if (key === null) {
    return <NoKeyPanel onScan={handleScannedKey} onLock={onLock} />;
  }

  const recording = recorder.state.phase === 'recording';

  if (covered) {
    return <View style={styles.container} />;
  }

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        {sodium && key ? (
          <Pressable
            accessibilityRole="button"
            onPress={() => setShowKey((current) => !current)}
            style={styles.attach}
          >
            <Text style={styles.button}>
              {showKey ? strings.vault.hideKey : strings.vault.showKey}
            </Text>
          </Pressable>
        ) : null}
        <Pressable accessibilityRole="button" onPress={onLock}>
          <Text style={styles.button}>{strings.vault.lock}</Text>
        </Pressable>
      </View>

      {showKey && sodium && key ? <KeyQrCode value={encodeKeyPayload(sodium, key)} /> : null}

      {notice ? <Text style={styles.notice}>{notice}</Text> : null}

      <FlatList
        data={items}
        keyExtractor={(item) => item.id}
        ListEmptyComponent={<Text style={styles.empty}>{strings.vault.empty}</Text>}
        renderItem={({ item }) => (
          <View style={[styles.bubble, item.mine ? styles.mine : styles.theirs]}>
            <VaultBubbleBody
              item={item}
              opened={opened[item.id]}
              onOpen={() => void openFile(item)}
              styles={styles}
            />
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
        <Pressable
          accessibilityRole="button"
          onPress={() => void toggleAudio()}
          style={styles.attach}
        >
          <Text style={styles.button}>
            {recording ? strings.vault.stopAudio : strings.vault.attachAudio}
          </Text>
        </Pressable>
        {recording ? <Text style={styles.notice}>{strings.vault.recording}</Text> : null}
        <Pressable
          accessibilityRole="button"
          onPress={() => void sendVideo()}
          style={styles.attach}
        >
          <Text style={styles.button}>{strings.vault.attachVideo}</Text>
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

/** Conteúdo de uma bolha: texto, foto aberta sozinha, ou áudio/vídeo que abre ao toque. */
function VaultBubbleBody({
  item,
  opened,
  onOpen,
  styles,
}: {
  item: VaultItem;
  opened: string | undefined;
  onOpen: () => void;
  styles: ReturnType<typeof makeStyles>;
}) {
  const payload = item.payload;
  if (payload.type === 'text') {
    return <Text style={styles.text}>{payload.text}</Text>;
  }
  if (payload.type === 'photo') {
    return opened ? (
      <Image
        accessibilityLabel={strings.vault.photoLabel}
        source={{ uri: opened }}
        style={styles.photo}
        resizeMode="cover"
      />
    ) : (
      <Text style={styles.text}>{strings.vault.photoLabel}</Text>
    );
  }
  if (!opened) {
    const label = payload.type === 'audio' ? strings.vault.openAudio : strings.vault.openVideo;
    return (
      <Pressable accessibilityRole="button" onPress={onOpen} style={styles.attach}>
        <Text style={styles.button}>{label}</Text>
      </Pressable>
    );
  }
  return payload.type === 'audio' ? (
    <AudioMessage source={{ uri: opened }} />
  ) : (
    <VideoMessage source={{ uri: opened }} />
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
    composer: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
    attach: { padding: 8 },
    input: {
      flexGrow: 1,
      minWidth: 120,
      borderWidth: 1,
      borderColor: t.border,
      borderRadius: 8,
      padding: 10,
      fontSize: 16,
      color: t.text,
    },
  });
}
