import { act, renderHook } from '@testing-library/react-native';
import { AppState, type AppStateStatus } from 'react-native';

import { useAgendaReminderSync } from './use-agenda-reminder-sync';
import { syncReminders } from './reminders';
import { ensureAgendaChannel } from './device-scheduler';

const mockApi = { listAppointments: jest.fn() };

jest.mock('../auth/session', () => ({
  useSession: () => ({ api: mockApi }),
}));
jest.mock('./device-scheduler', () => ({
  deviceReminderScheduler: {},
  ensureAgendaChannel: jest.fn(async () => undefined),
}));
jest.mock('./reminders', () => ({
  syncReminders: jest.fn(async () => undefined),
}));

/** Dispara a mudança de estado do app (primeiro plano, segundo plano). */
function changeAppState(next: AppStateStatus) {
  const listeners = (AppState.addEventListener as jest.Mock).mock.calls.map(
    ([, listener]: [string, (state: AppStateStatus) => void]) => listener,
  );
  for (const listener of listeners) {
    listener(next);
  }
}

describe('lembretes da agenda: sincronização ao abrir o app (R-T18)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockApi.listAppointments.mockResolvedValue({ appointments: [] });
    jest.spyOn(AppState, 'addEventListener');
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('ao montar, garante o canal e sincroniza os lembretes com a lista do servidor', async () => {
    await act(async () => {
      renderHook(() => useAgendaReminderSync(true));
    });

    expect(ensureAgendaChannel).toHaveBeenCalled();
    expect(mockApi.listAppointments).toHaveBeenCalledTimes(1);
    expect(syncReminders).toHaveBeenCalledTimes(1);
  });

  it('ao voltar para o primeiro plano, sincroniza de novo (compromisso criado pelo parceiro)', async () => {
    await act(async () => {
      renderHook(() => useAgendaReminderSync(true));
    });
    await act(async () => {
      changeAppState('background');
    });
    expect(syncReminders).toHaveBeenCalledTimes(1);

    await act(async () => {
      changeAppState('active');
    });

    expect(syncReminders).toHaveBeenCalledTimes(2);
  });

  it('sem sessão (enabled=false), não chama a API nem agenda nada', async () => {
    await act(async () => {
      renderHook(() => useAgendaReminderSync(false));
    });

    expect(mockApi.listAppointments).not.toHaveBeenCalled();
    expect(syncReminders).not.toHaveBeenCalled();
  });

  it('falha da API não lança erro', async () => {
    mockApi.listAppointments.mockRejectedValueOnce(new Error('sem rede'));
    await act(async () => {
      renderHook(() => useAgendaReminderSync(true));
    });
    expect(syncReminders).not.toHaveBeenCalled();
  });
});
