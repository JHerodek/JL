import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { LIST_NAMES, type ListChange, type ListItem, type ListName } from '@lj/shared';

import { useSession } from '../auth/session';
import { Card } from '../components/Card';
import { PrimaryButton } from '../components/PrimaryButton';
import { newId } from '../lib/uuid';
import { strings } from '../strings';
import { useTheme } from '../theme/ThemeProvider';
import type { Palette } from '../theme/tokens';
import { visibleItems, type ListsState } from './lists-model';
import { useLists } from './use-lists';

/** Compras e tarefas do casal, em tempo real (F6-T02). */
export function ListsSection() {
  const { session } = useSession();
  const { items, send } = useLists(session?.token);
  const [failed, setFailed] = useState(false);

  /** Devolve se o servidor confirmou; o campo de texto só é limpo nesse caso. */
  async function run(change: ListChange): Promise<boolean> {
    const ok = await send(change);
    setFailed(!ok);
    return ok;
  }

  return (
    <>
      {LIST_NAMES.map((list) => (
        <ListCard key={list} list={list} items={items} onChange={run} />
      ))}
      {failed ? <FailedNotice /> : null}
    </>
  );
}

function FailedNotice() {
  const { tokens } = useTheme();
  return <Text style={{ color: tokens.error, fontSize: 14 }}>{strings.lists.failed}</Text>;
}

/** Uma lista (compras ou tarefas). Fica fora de `ListsSection` para não perder o texto digitado. */
function ListCard({
  list,
  items,
  onChange,
}: {
  list: ListName;
  items: ListsState;
  onChange: (change: ListChange) => Promise<boolean>;
}) {
  const { tokens } = useTheme();
  const styles = useMemo(() => makeStyles(tokens), [tokens]);
  const [text, setText] = useState('');
  const rows: ListItem[] = visibleItems(items, list);

  async function add() {
    const trimmed = text.trim();
    if (trimmed === '') {
      return;
    }
    // Se o envio falhar, o texto fica no campo para tentar de novo sem digitar outra vez.
    const ok = await onChange({ id: newId(), list, text: trimmed });
    if (ok) {
      setText('');
    }
  }

  return (
    <Card>
      <Text style={styles.heading}>{strings.lists.title[list]}</Text>
      {rows.length === 0 ? <Text style={styles.muted}>{strings.lists.empty}</Text> : null}
      {rows.map((item) => (
        <View key={item.id} style={styles.row}>
          <Pressable
            accessibilityRole="checkbox"
            accessibilityState={{ checked: item.done }}
            accessibilityLabel={item.text}
            onPress={() => void onChange({ id: item.id, list, done: !item.done })}
            style={styles.checkbox}
          >
            <Text style={styles.checkText}>{item.done ? '☑' : '☐'}</Text>
          </Pressable>
          <Text style={[styles.itemText, item.done && styles.done]}>{item.text}</Text>
          <Pressable
            accessibilityRole="button"
            onPress={() => void onChange({ id: item.id, list, removed: true })}
          >
            <Text style={styles.remove}>{strings.lists.remove}</Text>
          </Pressable>
        </View>
      ))}
      <TextInput
        value={text}
        onChangeText={setText}
        placeholder={strings.lists.placeholder[list]}
        placeholderTextColor={tokens.textMuted}
        style={styles.input}
        onSubmitEditing={() => void add()}
      />
      <PrimaryButton label={strings.lists.add} onPress={() => void add()} />
    </Card>
  );
}

function makeStyles(t: Palette) {
  return StyleSheet.create({
    heading: { color: t.primary, fontSize: 18, fontWeight: '600' },
    muted: { color: t.textMuted, fontSize: 14 },
    row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    checkbox: { padding: 4 },
    checkText: { color: t.primary, fontSize: 18 },
    itemText: { flex: 1, color: t.text, fontSize: 16 },
    done: { color: t.textMuted, textDecorationLine: 'line-through' },
    remove: { color: t.error, fontSize: 14 },
    input: {
      borderWidth: 1,
      borderColor: t.border,
      borderRadius: 12,
      paddingHorizontal: 12,
      paddingVertical: 10,
      color: t.text,
      backgroundColor: t.surfaceAlt,
    },
  });
}
