import type { Appointment } from '@lj/shared';

const MS_PER_MIN = 60_000;

/** Um lembrete que deve existir: o id do compromisso, a hora de tocar e o texto. */
export interface ReminderPlan {
  id: string;
  fireAt: number;
  title: string;
}

/** Quem agenda os lembretes no aparelho. Recebe e devolve horas em milissegundos. */
export interface ReminderScheduler {
  /** Lembretes já agendados: id do compromisso -> hora de tocar. */
  scheduled(): Promise<Record<string, number>>;
  schedule(plan: ReminderPlan): Promise<void>;
  cancel(id: string): Promise<void>;
}

/** Lembretes que ainda vão tocar (hora de tocar no futuro). */
export function planReminders(appointments: readonly Appointment[], now: number): ReminderPlan[] {
  return appointments
    .map((appointment) => ({
      id: appointment.id,
      fireAt: Date.parse(appointment.startsAt) - appointment.remindBeforeMin * MS_PER_MIN,
      title: appointment.title,
    }))
    .filter((plan) => plan.fireAt > now);
}

/**
 * Deixa os lembretes do aparelho iguais aos compromissos: agenda o que falta, troca o que mudou
 * de hora e cancela o que foi apagado ou já passou. Não mexe no que já está certo.
 */
export async function syncReminders(
  appointments: readonly Appointment[],
  now: number,
  scheduler: ReminderScheduler,
): Promise<{ scheduled: number; cancelled: number }> {
  const wanted = planReminders(appointments, now);
  const wantedIds = new Set(wanted.map((plan) => plan.id));
  const current = await scheduler.scheduled();
  let scheduled = 0;
  let cancelled = 0;

  for (const id of Object.keys(current)) {
    if (!wantedIds.has(id)) {
      await scheduler.cancel(id);
      cancelled += 1;
    }
  }
  for (const plan of wanted) {
    if (current[plan.id] === plan.fireAt) {
      continue;
    }
    if (plan.id in current) {
      await scheduler.cancel(plan.id);
      cancelled += 1;
    }
    await scheduler.schedule(plan);
    scheduled += 1;
  }
  return { scheduled, cancelled };
}
