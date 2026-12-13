import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { API_URL } from '../../src/config';
import { useChat } from '../../src/chat/use-chat';
import { COMPOSER_MAX_LENGTH, draftAfterSend } from '../../src/chat/draft';
import { useSession } from '../../src/auth/session';
import { AudioMessage } from '../../src/media/AudioMessage';
import { mediaUrl } from '../../src/media/upload';
import {
  pickPhotoFromLibrary,
  recordVideo,
  takePhoto,
  type PickResult,
} from '../../src/media/picker';
import { useVoiceRecorder } from '../../src/media/use-voice-recorder';
import { useVaultUnlock } from '../../src/vault/use-vault-unlock';
import { VaultScreen } from '../../src/vault/VaultScreen';
import { VAULT_GESTURE_HOLD_MS } from '../../src/vault/unlock-state';
import { VideoMessage } from '../../src/media/VideoMessage';
import { useTheme } from '../../src/theme/ThemeProvider';
import type { Palette } from '../../src/theme/tokens';
import { strings } from '../../src/strings';
import type { ConnectionStatus } from '../../src/chat/chat-controller';

interface MediaSource {
  uri: string;
  headers?: Record<string, string>;
}

interface Row {
  key: string;
  text: string;
  mine: boolean;
  pending: boolean;
  readAt: string | null;
  media?: { kind: MediaKindForRow; source: MediaSource };
}

/** Tela de mensagens: texto, fotos e áudios, histórico, fila offline e estado da conexão. */
export default function ChatScreen() {
  const { tokens } = useTheme();
  const styles = useMemo(() => makeStyles(tokens), [tokens]);
  const { session, signOut } = useSession();
  const { state, send, sendMedia, loadOlder } = useChat();
  const recorder = useVoiceRecorder();
  const [draft, setDraft] = useState('');
  const [pickerNotice, setPickerNotice] = useState<string | undefined>(undefined);
  const listRef = useRef<FlatList<Row>>(null);

  const token = session?.token ?? '';
  const authHeaders = { authorization: `Bearer ${token}` };

  const rows: Row[] = [
    ...state.messages.map((m) => {
      const kind = m.mediaKind ?? undefined;
      return {
        key: m.id,
        text: m.text,
        mine: m.senderId === session?.userId,
        pending: false,
        readAt: m.readAt,
        ...(m.mediaId && kind
          ? {
              media: {
                kind,
                source: { uri: mediaUrl(API_URL(), m.mediaId), headers: authHeaders },
              },
            }
          : {}),
      };
    }),
    ...state.pending.map((item) => ({
      key: item.id,
      text: item.text,
      mine: true,
      pending: true,
      readAt: null,
      ...(item.media
        ? {
            media: {
              kind: kindOfMime(item.media.mimeType),
              source: { uri: item.media.uri },
            },
          }
        : {}),
    })),
  ];

  // Rola para o fim só quando chega mensagem nova no fim; carregar anteriores não mexe na posição.
  const lastKey = rows[rows.length - 1]?.key;
  useEffect(() => {
    listRef.current?.scrollToEnd({ animated: true });
  }, [lastKey]);

  async function handleSend() {
    const text = draft;
    const enqueued = await send(text);
    setDraft((current) => draftAfterSend(current, text, enqueued));
  }

  async function handlePick(pick: () => Promise<PickResult>) {
    const result = await pick();
    switch (result.kind) {
      case 'picked': {
        setPickerNotice(undefined);
        const caption = draft;
        setDraft('');
        await sendMedia(result.media, caption);
        return;
      }
      case 'denied':
        setPickerNotice(strings.chat.cameraDenied);
        return;
      case 'unsupported':
        setPickerNotice(strings.chat.photoUnsupported);
        return;
      case 'too_long':
        setPickerNotice(strings.chat.videoTooLong);
        return;
      case 'too_large':
        setPickerNotice(strings.chat.videoTooLarge);
        return;
      case 'cancelled':
        return;
    }
  }

  async function handleRecordToggle() {
    if (recorder.state.phase === 'recording') {
      const media = await recorder.stop();
      if (media) {
        setPickerNotice(undefined);
        const caption = draft;
        setDraft('');
        await sendMedia(media, caption);
      }
      return;
    }
    const started = await recorder.start();
    setPickerNotice(started === 'denied' ? strings.chat.micDenied : undefined);
  }

  const isRecording = recorder.state.phase === 'recording';
  const notice = pickerNotice ?? state.notice;
  const canSend = draft.trim() !== '';

  const vault = useVaultUnlock();

  if (vault.state === 'open') {
    return <VaultScreen onLock={vault.lock} />;
  }

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <View style={styles.header}>
        <Pressable onLongPress={vault.open} delayLongPress={VAULT_GESTURE_HOLD_MS}>
          <Text style={styles.status}>{strings.chat.title}</Text>
        </Pressable>
        <Text style={styles.status}>{statusText(state.status)}</Text>
        <Pressable accessibilityRole="button" onPress={() => void signOut()}>
          <Text style={styles.signOut}>{strings.chat.signOut}</Text>
        </Pressable>
      </View>

      {notice ? <Text style={styles.notice}>{notice}</Text> : null}

      <FlatList
        ref={listRef}
        data={rows}
        keyExtractor={(row) => row.key}
        contentContainerStyle={styles.list}
        maintainVisibleContentPosition={{ minIndexForVisible: 0 }}
        scrollEventThrottle={100}
        onScroll={(event) => {
          // Perto do topo, busca a página anterior. O controlador ignora se já estiver carregando.
          if (event.nativeEvent.contentOffset.y < 120) {
            void loadOlder();
          }
        }}
        ListHeaderComponent={
          state.loadingOlder ? <ActivityIndicator color={tokens.primary} /> : undefined
        }
        ListEmptyComponent={<Text style={styles.empty}>{strings.chat.empty}</Text>}
        renderItem={({ item }) => (
          <View style={[styles.bubble, item.mine ? styles.mine : styles.theirs]}>
            {item.media?.kind === 'image' ? (
              <Image
                accessibilityLabel={strings.chat.photoLabel}
                source={item.media.source}
                style={styles.photo}
                resizeMode="cover"
              />
            ) : null}
            {item.media?.kind === 'audio' ? <AudioMessage source={item.media.source} /> : null}
            {item.media?.kind === 'video' ? <VideoMessage source={item.media.source} /> : null}
            {item.text !== '' ? (
              <Text style={[styles.bubbleText, item.mine && styles.bubbleTextMine]}>
                {item.text}
              </Text>
            ) : null}
            {item.pending ? <Text style={styles.meta}>{strings.chat.sending}</Text> : null}
            {item.mine && !item.pending && item.readAt ? (
              <Text style={styles.meta}>{strings.chat.read}</Text>
            ) : null}
          </View>
        )}
      />

      <View style={styles.attachRow}>
        <Pressable
          accessibilityRole="button"
          style={styles.attach}
          onPress={() => void handlePick(pickPhotoFromLibrary)}
        >
          <Text style={styles.attachText}>{strings.chat.attachLibrary}</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          style={styles.attach}
          onPress={() => void handlePick(takePhoto)}
        >
          <Text style={styles.attachText}>{strings.chat.attachCamera}</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          style={styles.attach}
          onPress={() => void handlePick(recordVideo)}
        >
          <Text style={styles.attachText}>{strings.chat.attachVideo}</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          style={[styles.attach, isRecording && styles.attachActive]}
          onPress={() => void handleRecordToggle()}
        >
          <Text style={styles.attachText}>
            {isRecording ? strings.chat.stopAudio : strings.chat.attachAudio}
          </Text>
        </Pressable>
      </View>

      <View style={styles.composer}>
        <TextInput
          accessibilityLabel={strings.chat.inputLabel}
          placeholder={strings.chat.inputPlaceholder}
          style={styles.input}
          value={draft}
          onChangeText={setDraft}
          maxLength={COMPOSER_MAX_LENGTH}
          multiline
        />
        <Pressable
          accessibilityRole="button"
          disabled={!canSend}
          style={[styles.send, !canSend && styles.sendDisabled]}
          onPress={() => void handleSend()}
        >
          <Text style={styles.sendText}>{strings.chat.sendButton}</Text>
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}

type MediaKindForRow = 'image' | 'audio' | 'video';

/** Tipo de mídia que a tela mostra, a partir do MIME do arquivo local. */
function kindOfMime(mimeType: string): MediaKindForRow {
  if (mimeType.startsWith('audio/')) {
    return 'audio';
  }
  if (mimeType.startsWith('video/')) {
    return 'video';
  }
  return 'image';
}

function statusText(status: ConnectionStatus): string {
  switch (status) {
    case 'online':
      return strings.chat.online;
    case 'offline':
      return strings.chat.offline;
    default:
      return strings.chat.connecting;
  }
}

function makeStyles(t: Palette) {
  return StyleSheet.create({
    container: { flex: 1, backgroundColor: t.background },
    header: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      padding: 12,
    },
    status: { color: t.textMuted, flexShrink: 1 },
    signOut: { color: t.primary, fontWeight: '600' },
    notice: { color: t.error, paddingHorizontal: 12 },
    list: { padding: 12, gap: 8, flexGrow: 1, justifyContent: 'flex-end' },
    empty: { textAlign: 'center', color: t.textMuted, marginTop: 40 },
    bubble: { maxWidth: '80%', padding: 10, borderRadius: 12, gap: 6 },
    mine: { alignSelf: 'flex-end', backgroundColor: t.primary },
    theirs: { alignSelf: 'flex-start', backgroundColor: t.surfaceAlt },
    photo: { width: 220, height: 220, borderRadius: 8, backgroundColor: t.surfaceAlt },
    bubbleText: { fontSize: 16, color: t.text },
    bubbleTextMine: { color: t.onPrimary },
    meta: { fontSize: 12, color: t.textMuted },
    attachRow: { flexDirection: 'row', gap: 8, paddingHorizontal: 12, flexWrap: 'wrap' },
    attach: {
      borderWidth: 1,
      borderColor: t.border,
      borderRadius: 8,
      paddingHorizontal: 12,
      paddingVertical: 8,
    },
    attachActive: { borderColor: t.error },
    attachText: { color: t.text },
    composer: { flexDirection: 'row', gap: 8, padding: 12, alignItems: 'flex-end' },
    input: {
      flex: 1,
      borderWidth: 1,
      borderColor: t.border,
      borderRadius: 8,
      paddingHorizontal: 12,
      paddingVertical: 10,
      fontSize: 16,
      maxHeight: 120,
      color: t.text,
    },
    send: {
      backgroundColor: t.primary,
      borderRadius: 8,
      paddingHorizontal: 16,
      paddingVertical: 12,
    },
    sendDisabled: { opacity: 0.4 },
    sendText: { color: t.onPrimary, fontWeight: '600' },
  });
}
