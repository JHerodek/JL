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
import { mediaUrl } from '../../src/media/upload';
import { pickPhotoFromLibrary, takePhoto, type PickResult } from '../../src/media/picker';
import { strings } from '../../src/strings';
import type { ConnectionStatus } from '../../src/chat/chat-controller';

interface ImageSource {
  uri: string;
  headers?: Record<string, string>;
}

interface Row {
  key: string;
  text: string;
  mine: boolean;
  pending: boolean;
  readAt: string | null;
  image?: ImageSource;
}

/** Tela de mensagens: texto e fotos, histórico, fila offline e estado da conexão. */
export default function ChatScreen() {
  const { session, signOut } = useSession();
  const { state, send, sendPhoto } = useChat();
  const [draft, setDraft] = useState('');
  const [pickerNotice, setPickerNotice] = useState<string | undefined>(undefined);
  const listRef = useRef<FlatList<Row>>(null);

  const token = session?.token ?? '';
  const authHeaders = { authorization: `Bearer ${token}` };

  const rows: Row[] = [
    ...state.messages.map((m) => ({
      key: m.id,
      text: m.text,
      mine: m.senderId === session?.userId,
      pending: false,
      readAt: m.readAt,
      ...(m.mediaId
        ? { image: { uri: mediaUrl(API_URL(), m.mediaId), headers: authHeaders } }
        : {}),
    })),
    ...state.pending.map((item) => ({
      key: item.id,
      text: item.text,
      mine: true,
      pending: true,
      readAt: null,
      ...(item.media ? { image: { uri: item.media.uri } } : {}),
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
      case 'picked':
        setPickerNotice(undefined);
        await sendPhoto(result.media, draft);
        setDraft('');
        return;
      case 'denied':
        setPickerNotice(strings.chat.cameraDenied);
        return;
      case 'unsupported':
        setPickerNotice(strings.chat.photoUnsupported);
        return;
      case 'cancelled':
        return;
    }
  }

  const notice = pickerNotice ?? state.notice;
  const canSend = draft.trim() !== '';

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <View style={styles.header}>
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
            {item.image ? (
              <Image
                accessibilityLabel={strings.chat.photoLabel}
                source={item.image}
                style={styles.photo}
                resizeMode="cover"
              />
            ) : null}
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
  attachRow: { flexDirection: 'row', gap: 8, paddingHorizontal: 12 },
  attach: {
    borderWidth: 1,
    borderColor: '#D0D0D4',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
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
