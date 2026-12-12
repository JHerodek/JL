import { useEffect, useRef, useState } from 'react';
import {
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { useChat } from '../../src/chat/use-chat';
import { useSession } from '../../src/auth/session';
import { strings } from '../../src/strings';
import type { ConnectionStatus } from '../../src/chat/chat-controller';

interface Row {
  key: string;
  text: string;
  mine: boolean;
  pending: boolean;
  readAt: string | null;
}

/** Tela de mensagens de texto: histórico, fila offline e estado da conexão. */
export default function ChatScreen() {
  const { session, signOut } = useSession();
  const { state, send } = useChat();
  const [draft, setDraft] = useState('');
  const listRef = useRef<FlatList<Row>>(null);

  const rows: Row[] = [
    ...state.messages.map((m) => ({
      key: m.id,
      text: m.text,
      mine: m.senderId === session?.userId,
      pending: false,
      readAt: m.readAt,
    })),
    ...state.pending.map((item) => ({
      key: item.id,
      text: item.text,
      mine: true,
      pending: true,
      readAt: null,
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

      {state.notice ? <Text style={styles.notice}>{state.notice}</Text> : null}

      <FlatList
        ref={listRef}
        data={rows}
        keyExtractor={(row) => row.key}
        contentContainerStyle={styles.list}
        ListEmptyComponent={<Text style={styles.empty}>{strings.chat.empty}</Text>}
        renderItem={({ item }) => (
          <View style={[styles.bubble, item.mine ? styles.mine : styles.theirs]}>
            <Text style={styles.bubbleText}>{item.text}</Text>
            {item.pending ? <Text style={styles.meta}>{strings.chat.sending}</Text> : null}
            {item.mine && !item.pending && item.readAt ? (
              <Text style={styles.meta}>{strings.chat.read}</Text>
            ) : null}
          </View>
        )}
      />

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
          disabled={draft.trim() === ''}
          style={[styles.send, draft.trim() === '' && styles.sendDisabled]}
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
  bubble: { maxWidth: '80%', padding: 10, borderRadius: 12 },
  mine: { alignSelf: 'flex-end', backgroundColor: '#E3EEFF' },
  theirs: { alignSelf: 'flex-start', backgroundColor: '#F1F1F3' },
  bubbleText: { fontSize: 16, color: '#1F1F1F' },
  meta: { fontSize: 12, color: '#4A4A4F', marginTop: 4 },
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
