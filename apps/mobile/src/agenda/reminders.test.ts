import type { Appointment } from '@lj/shared';

import {
  planReminders,
  syncReminders,
  type ReminderPlan,
  type ReminderScheduler,
} from './reminders';

const NOW = Date.parse('2026-12-13T12:00:00.000Z');

const appointment = (overrides: Partial<Appointment>): Appointment => ({
  id: 'jantar',
  title: 'Jantar',
  startsAt: '2026-12-13T22:00:00.000Z',
  remindBeforeMin: 30,
  createdBy: 'ana',
  ...overrides,
});

/** Agendador falso: guarda as horas em memória e registra as chamadas. */
function fakeScheduler(initial: Record<string, number> = {}) {
  const state = new Map<string, number>(Object.entries(initial));
  const calls: string[] = [];
  const scheduler: ReminderScheduler = {
    scheduled: async () => Object.fromEntries(state),
    schedule: async (plan: ReminderPlan) => {
      calls.push(`schedule:${plan.id}`);
      state.set(plan.id, plan.fireAt);
    },
    cancel: async (id: string) => {
      calls.push(`cancel:${id}`);
      state.delete(id);
    },
  };
  return { scheduler, state, calls };
}

describe('lembretes da agenda', () => {
  it('o lembrete toca X minutos antes do compromisso', () => {
    const plans = planReminders([appointment({})], NOW);
    expect(plans).toEqual([
      { id: 'jantar', fireAt: Date.parse('2026-12-13T21:30:00.000Z'), title: 'Jantar' },
    ]);
  });

  it('compromisso que já passou do horário do lembrete não agenda', () => {
    expect(planReminders([appointment({ startsAt: '2026-12-13T12:10:00.000Z' })], NOW)).toEqual([]);
  });

  it('agenda o que falta e não repete o que já está certo', async () => {
    const { scheduler, calls } = fakeScheduler();

    const first = await syncReminders([appointment({})], NOW, scheduler);
    const second = await syncReminders([appointment({})], NOW, scheduler);

    expect(first).toEqual({ scheduled: 1, cancelled: 0 });
    expect(second).toEqual({ scheduled: 0, cancelled: 0 });
    expect(calls).toEqual(['schedule:jantar']);
  });

  it('compromisso apagado tem o lembrete cancelado', async () => {
    const { scheduler, state } = fakeScheduler({ jantar: Date.parse('2026-12-13T21:30:00.000Z') });

    const result = await syncReminders([], NOW, scheduler);

    expect(result).toEqual({ scheduled: 0, cancelled: 1 });
    expect(state.size).toBe(0);
  });

  it('compromisso com novo horário troca o lembrete', async () => {
    const { scheduler, state } = fakeScheduler({ jantar: Date.parse('2026-12-13T21:30:00.000Z') });

    const result = await syncReminders(
      [appointment({ startsAt: '2026-12-13T23:00:00.000Z' })],
      NOW,
      scheduler,
    );

    expect(result).toEqual({ scheduled: 1, cancelled: 1 });
    expect(state.get('jantar')).toBe(Date.parse('2026-12-13T22:30:00.000Z'));
  });
});
