import { useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { MOOD_KEYS, type MoodKey } from '@lj/shared';

import { useSession } from '../auth/session';
import { Card } from '../components/Card';
import { Chip } from '../components/Chip';
import { strings } from '../strings';
import { useTheme } from '../theme/ThemeProvider';
import type { Palette } from '../theme/tokens';
import { myMood, partnerMood } from './mood-model';
import { useMoods } from './use-moods';

/** Humor do dia: a sua escolha e a do parceiro (F6-T03). Tocar de novo na escolha limpa. */
export function MoodSection() {
  const { tokens } = useTheme();
  const { session } = useSession();
  const { moods, choose } = useMoods(session?.token);
  const styles = useMemo(() => makeStyles(tokens), [tokens]);
  const [failed, setFailed] = useState(false);

  const me = session?.userId ?? '';
  const mine = myMood(moods, me);
  const partner = partnerMood(moods, me);

  async function pick(key: MoodKey) {
    setFailed(!(await choose(key === mine ? null : key)));
  }

  return (
    <Card>
      <Text style={styles.heading}>{strings.mood.title}</Text>
      <View style={styles.chips}>
        {MOOD_KEYS.map((key) => (
          <Chip
            key={key}
            label={strings.mood.labels[key]}
            selected={mine === key}
            onPress={() => void pick(key)}
          />
        ))}
      </View>
      <Text style={styles.muted}>
        {partner ? strings.mood.partner(strings.mood.labels[partner]) : strings.mood.partnerNone}
      </Text>
      {failed ? <Text style={styles.error}>{strings.mood.failed}</Text> : null}
    </Card>
  );
}

function makeStyles(t: Palette) {
  return StyleSheet.create({
    heading: { color: t.primary, fontSize: 18, fontWeight: '600' },
    chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    muted: { color: t.textMuted, fontSize: 14 },
    error: { color: t.error, fontSize: 14 },
  });
}
