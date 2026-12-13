import { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, View, Pressable } from 'react-native';
import { isValidIsoDate } from '@lj/shared';

import { Card } from '../../src/components/Card';
import { AgendaSection } from '../../src/agenda/AgendaSection';
import { MoodSection } from '../../src/mood/MoodSection';
import { ListsSection } from '../../src/lists/ListsSection';
import { PrimaryButton } from '../../src/components/PrimaryButton';
import { buildDailyDatesView, todayIso } from '../../src/dates/daily-dates';
import { useDates } from '../../src/dates/use-dates';
import { strings } from '../../src/strings';
import { useTheme } from '../../src/theme/ThemeProvider';
import type { Palette } from '../../src/theme/tokens';

/** Dia a dia (F6-T01): contador de dias juntos e datas especiais com contagem regressiva. */
export default function DailyScreen() {
  const { tokens } = useTheme();
  const styles = useMemo(() => makeStyles(tokens), [tokens]);
  const { dates, failed, reload, api } = useDates();
  const [startInput, setStartInput] = useState('');
  const [label, setLabel] = useState('');
  const [dateInput, setDateInput] = useState('');
  const [message, setMessage] = useState<string | undefined>(undefined);

  if (failed && !dates) {
    return (
      <View style={styles.center}>
        <Text style={styles.text}>{strings.daily.loadError}</Text>
        <PrimaryButton label={strings.daily.retry} onPress={() => void reload()} />
      </View>
    );
  }
  if (!dates) {
    return <View style={styles.center} />;
  }

  const view = buildDailyDatesView(dates, todayIso());

  async function saveStart() {
    if (!isValidIsoDate(startInput)) {
      setMessage(strings.daily.invalidDate);
      return;
    }
    try {
      await api.setStartDate(startInput);
    } catch {
      setMessage(strings.errors.generic);
      return;
    }
    setStartInput('');
    setMessage(undefined);
    await reload();
  }

  async function addSpecial() {
    if (!isValidIsoDate(dateInput) || label.trim() === '') {
      setMessage(strings.daily.invalidDate);
      return;
    }
    try {
      await api.addSpecialDate({ label: label.trim(), date: dateInput });
    } catch {
      setMessage(strings.errors.generic);
      return;
    }
    setLabel('');
    setDateInput('');
    setMessage(undefined);
    await reload();
  }

  async function remove(id: string) {
    try {
      await api.deleteSpecialDate(id);
    } catch {
      setMessage(strings.errors.generic);
      return;
    }
    await reload();
  }

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Card>
        {view.daysTogether === undefined ? (
          <Text style={styles.text}>{strings.daily.noStart}</Text>
        ) : (
          <Text style={styles.big}>{strings.daily.together(view.daysTogether)}</Text>
        )}
        <Text style={styles.label}>{strings.daily.startLabel}</Text>
        <TextInput
          value={startInput}
          onChangeText={setStartInput}
          placeholder="AAAA-MM-DD"
          placeholderTextColor={tokens.textMuted}
          autoCapitalize="none"
          style={styles.input}
        />
        <PrimaryButton label={strings.daily.saveStart} onPress={() => void saveStart()} />
      </Card>

      <Card>
        <Text style={styles.heading}>{strings.daily.specialTitle}</Text>
        {view.upcoming.length === 0 ? (
          <Text style={styles.text}>{strings.daily.empty}</Text>
        ) : (
          view.upcoming.map((item) => (
            <View key={item.id} style={styles.row}>
              <View style={styles.rowText}>
                <Text style={styles.text}>{item.label}</Text>
                <Text style={styles.label}>
                  {item.daysUntil === 0
                    ? strings.daily.today
                    : strings.daily.inDays(item.daysUntil)}
                </Text>
              </View>
              <Pressable accessibilityRole="button" onPress={() => void remove(item.id)}>
                <Text style={styles.remove}>{strings.daily.remove}</Text>
              </Pressable>
            </View>
          ))
        )}
        <Text style={styles.label}>{strings.daily.specialLabel}</Text>
        <TextInput
          accessibilityLabel={strings.daily.specialLabel}
          value={label}
          onChangeText={setLabel}
          style={styles.input}
        />
        <Text style={styles.label}>{strings.daily.specialDate}</Text>
        <TextInput
          value={dateInput}
          onChangeText={setDateInput}
          placeholder="AAAA-MM-DD"
          placeholderTextColor={tokens.textMuted}
          autoCapitalize="none"
          style={styles.input}
        />
        <PrimaryButton label={strings.daily.addSpecial} onPress={() => void addSpecial()} />
      </Card>

      <MoodSection />

      <AgendaSection />

      <ListsSection />

      {message ? <Text style={styles.error}>{message}</Text> : null}
    </ScrollView>
  );
}

function makeStyles(t: Palette) {
  return StyleSheet.create({
    container: { flex: 1, backgroundColor: t.background },
    content: { padding: 16, gap: 16 },
    center: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      gap: 12,
      padding: 24,
      backgroundColor: t.background,
    },
    text: { color: t.text, fontSize: 15 },
    big: { color: t.primary, fontSize: 22, fontWeight: '700' },
    heading: { color: t.primary, fontSize: 18, fontWeight: '600' },
    label: { color: t.textMuted, fontSize: 13 },
    error: { color: t.error, fontSize: 14 },
    input: {
      borderWidth: 1,
      borderColor: t.border,
      borderRadius: 12,
      paddingHorizontal: 12,
      paddingVertical: 10,
      color: t.text,
      backgroundColor: t.surfaceAlt,
    },
    row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    rowText: { flex: 1 },
    remove: { color: t.error, fontSize: 14 },
  });
}
