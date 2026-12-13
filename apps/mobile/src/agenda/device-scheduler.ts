import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';

import { strings } from '../strings';
import type { ReminderPlan, ReminderScheduler } from './reminders';

/** Canal dos lembretes da agenda (criado uma vez no aparelho). */
export const AGENDA_CHANNEL = 'agenda';
const KEY = 'lj.agenda.reminders.v1';

async function readMap(): Promise<Record<string, number>> {
  const raw = await AsyncStorage.getItem(KEY);
  if (!raw) {
    return {};
  }
  try {
    return JSON.parse(raw) as Record<string, number>;
  } catch {
    return {};
  }
}

async function writeMap(map: Record<string, number>): Promise<void> {
  await AsyncStorage.setItem(KEY, JSON.stringify(map));
}

/** Cria o canal dos lembretes. Seguro chamar várias vezes. */
export async function ensureAgendaChannel(): Promise<void> {
  await Notifications.setNotificationChannelAsync(AGENDA_CHANNEL, {
    name: strings.agenda.channelName,
    importance: Notifications.AndroidImportance.HIGH,
  });
}

/** Agendador real: lembrete local do expo-notifications, guardado por id do compromisso. */
export const deviceReminderScheduler: ReminderScheduler = {
  scheduled: readMap,
  async schedule(plan: ReminderPlan) {
    await Notifications.scheduleNotificationAsync({
      identifier: `agenda-${plan.id}`,
      content: { title: strings.agenda.reminderTitle, body: plan.title },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: new Date(plan.fireAt),
        channelId: AGENDA_CHANNEL,
      },
    });
    await writeMap({ ...(await readMap()), [plan.id]: plan.fireAt });
  },
  async cancel(id: string) {
    await Notifications.cancelScheduledNotificationAsync(`agenda-${id}`);
    const map = await readMap();
    await writeMap(Object.fromEntries(Object.entries(map).filter(([key]) => key !== id)));
  },
};
