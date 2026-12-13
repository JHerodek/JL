import { useEffect, useRef, useState } from 'react';
import {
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
import { VAULT_GESTURE_HOLD_MS } from '../../src/vault/unlock-state';
import { VideoMessage } from '../../src/media/VideoMessage';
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
  const { session, signOut } = useSession();
  const { state, send, sendMedia } = useChat();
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

  useEffect(() => {
    listRef.current?.scrollToEnd({ animated: true });
  }, [rows.length]);

  async function handleSend() {
    const text = draft;
    setDraft('');
    await send(text);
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
    return (
      <View style={styles.container}>
        <Text style={styles.status}>{strings.vault.placeholder}</Text>
        <Pressable accessibilityRole="button" onPress={vault.lock}>
          <Text style={styles.signOut}>{strings.vault.lock}</Text>
        </Pressable>
      </View>
    );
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
            {item.text !== '' ? <Text style={styles.bubbleText}>{item.text}</Text> : null}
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

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#FFFFFF' },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 12,
  },
  status: { color: '#4A4A4F', flexShrink: 1 },
  signOut: { color: '#1F1F1F', fontWeight: '600' },
  notice: { color: '#B3261E', paddingHorizontal: 12 },
  list: { padding: 12, gap: 8, flexGrow: 1, justifyContent: 'flex-end' },
  empty: { textAlign: 'center', color: '#4A4A4F', marginTop: 40 },
  bubble: { maxWidth: '80%', padding: 10, borderRadius: 12, gap: 6 },
  mine: { alignSelf: 'flex-end', backgroundColor: '#E3EEFF' },
  theirs: { alignSelf: 'flex-start', backgroundColor: '#F1F1F3' },
  photo: { width: 220, height: 220, borderRadius: 8, backgroundColor: '#E0E0E4' },
  bubbleText: { fontSize: 16, color: '#1F1F1F' },
  meta: { fontSize: 12, color: '#4A4A4F' },
  attachRow: { flexDirection: 'row', gap: 8, paddingHorizontal: 12, flexWrap: 'wrap' },
  attach: {
    borderWidth: 1,
    borderColor: '#D0D0D4',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  attachActive: { borderColor: '#B3261E' },
  attachText: { color: '#1F1F1F' },
  composer: { flexDirection: 'row', gap: 8, padding: 12, alignItems: 'flex-end' },
  input: {
    flex: 1,
    borderWidth: 1,
    borderColor: '#D0D0D4',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 16,
    maxHeight: 120,
    color: '#1F1F1F',
  },
  send: { backgroundColor: '#1F1F1F', borderRadius: 8, paddingHorizontal: 16, paddingVertical: 12 },
  sendDisabled: { opacity: 0.4 },
  sendText: { color: '#FFFFFF', fontWeight: '600' },
});
