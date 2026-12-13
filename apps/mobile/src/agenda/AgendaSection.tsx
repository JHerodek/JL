import { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import * as Notifications from 'expo-notifications';
import { MAX_REMIND_BEFORE_MIN, type Appointment } from '@lj/shared';

import { useSession } from '../auth/session';
import { Card } from '../components/Card';
import { PrimaryButton } from '../components/PrimaryButton';
import { strings } from '../strings';
import { useTheme } from '../theme/ThemeProvider';
import type { Palette } from '../theme/tokens';
import { formatWhen, localToIso } from './agenda-time';
import { deviceReminderScheduler, ensureAgendaChannel } from './device-scheduler';
import { syncReminders } from './reminders';

/** Agenda do casal com lembretes locais em cada celular (F6-T04). */
export function AgendaSection() {
  const { tokens } = useTheme();
  const { api } = useSession();
  const styles = useMemo(() => makeStyles(tokens), [tokens]);
  const [items, setItems] = useState<Appointment[]>([]);
  const [failed, setFailed] = useState(false);
  const [title, setTitle] = useState('');
  const [date, setDate] = useState('');
  const [time, setTime] = useState('');
  const [remind, setRemind] = useState('30');
  const [message, setMessage] = useState<string | undefined>(undefined);

  const reload = useCallback(async () => {
    try {
      const { appointments } = await api.listAppointments();
      setItems(appointments);
      setFailed(false);
      // Cada celular agenda o próprio lembrete a partir da mesma lista.
      await syncReminders(appointments, Date.now(), deviceReminderScheduler);
    } catch {
      setFailed(true);
    }
  }, [api]);

  useEffect(() => {
    void ensureAgendaChannel().catch(() => undefined);
    void Notifications.requestPermissionsAsync().catch(() => undefined);
    void reload();
  }, [reload]);

  async function add() {
    const startsAt = localToIso(date, time);
    const minutes = Number(remind);
    const valid =
      title.trim() !== '' &&
      startsAt !== undefined &&
      Number.isInteger(minutes) &&
      minutes >= 0 &&
      minutes <= MAX_REMIND_BEFORE_MIN;
    if (!valid || startsAt === undefined) {
      setMessage(strings.agenda.invalid);
      return;
    }
    try {
      await api.addAppointment({ title: title.trim(), startsAt, remindBeforeMin: minutes });
    } catch {
      setMessage(strings.errors.generic);
      return;
    }
    setTitle('');
    setDate('');
    setTime('');
    setMessage(undefined);
    await reload();
  }

  async function remove(id: string) {
    try {
      await api.deleteAppointment(id);
    } catch {
      setMessage(strings.errors.generic);
      return;
    }
    await reload();
  }

  return (
    <Card>
      <Text style={styles.heading}>{strings.agenda.title}</Text>
      {failed ? <Text style={styles.error}>{strings.agenda.failed}</Text> : null}
      {items.length === 0 && !failed ? (
        <Text style={styles.muted}>{strings.agenda.empty}</Text>
      ) : null}
      {items.map((item) => (
        <View key={item.id} style={styles.row}>
          <View style={styles.rowText}>
            <Text style={styles.itemText}>{item.title}</Text>
            <Text style={styles.muted}>{formatWhen(item.startsAt)}</Text>
          </View>
          <Pressable accessibilityRole="button" onPress={() => void remove(item.id)}>
            <Text style={styles.remove}>{strings.agenda.remove}</Text>
          </Pressable>
        </View>
      ))}
      <Text style={styles.muted}>{strings.agenda.titleLabel}</Text>
      <TextInput
        accessibilityLabel={strings.agenda.titleLabel}
        value={title}
        onChangeText={setTitle}
        style={styles.input}
      />
      <Text style={styles.muted}>{strings.agenda.dateLabel}</Text>
      <TextInput
        value={date}
        onChangeText={setDate}
        placeholder="AAAA-MM-DD"
        placeholderTextColor={tokens.textMuted}
        autoCapitalize="none"
        style={styles.input}
      />
      <Text style={styles.muted}>{strings.agenda.timeLabel}</Text>
      <TextInput
        value={time}
        onChangeText={setTime}
        placeholder="HH:MM"
        placeholderTextColor={tokens.textMuted}
        autoCapitalize="none"
        style={styles.input}
      />
      <Text style={styles.muted}>{strings.agenda.remindLabel}</Text>
      <TextInput
        value={remind}
        onChangeText={setRemind}
        keyboardType="number-pad"
        style={styles.input}
      />
      {message ? <Text style={styles.error}>{message}</Text> : null}
      <PrimaryButton label={strings.agenda.add} onPress={() => void add()} />
    </Card>
  );
}

function makeStyles(t: Palette) {
  return StyleSheet.create({
    heading: { color: t.primary, fontSize: 18, fontWeight: '600' },
    muted: { color: t.textMuted, fontSize: 13 },
    error: { color: t.error, fontSize: 14 },
    row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    rowText: { flex: 1 },
    itemText: { color: t.text, fontSize: 16 },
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
