import { useEffect } from 'react';
import { AppState } from 'react-native';

import { useSession } from '../auth/session';
import { deviceReminderScheduler, ensureAgendaChannel } from './device-scheduler';
import { syncReminders } from './reminders';

/**
 * Mantém os lembretes do aparelho em dia sem depender de abrir "Dia a dia": sincroniza ao
 * montar (com sessão) e ao voltar para o primeiro plano. Assim, um compromisso criado pelo
 * parceiro também ganha lembrete neste celular.
 */
export function useAgendaReminderSync(enabled: boolean): void {
  const { api } = useSession();

  useEffect(() => {
    if (!enabled) {
      return;
    }
    const run = async (): Promise<void> => {
      try {
        await ensureAgendaChannel();
        const { appointments } = await api.listAppointments();
        await syncReminders(appointments, Date.now(), deviceReminderScheduler);
      } catch {
        // Sem aviso: a próxima abertura ou volta para o primeiro plano tenta de novo.
      }
    };

    void run();
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        void run();
      }
    });
    return () => subscription.remove();
  }, [api, enabled]);
}
