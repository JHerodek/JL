import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { ThemeProvider } from '../theme/ThemeProvider';
import { strings } from '../strings';
import { AgendaSection } from './AgendaSection';

const mockApi = {
  listAppointments: jest.fn(),
  addAppointment: jest.fn(),
  deleteAppointment: jest.fn(),
};

jest.mock('../auth/session', () => ({
  useSession: () => ({ api: mockApi }),
}));
jest.mock('expo-notifications', () => ({
  requestPermissionsAsync: jest.fn(async () => ({ granted: true })),
}));
jest.mock('./device-scheduler', () => ({
  deviceReminderScheduler: {},
  ensureAgendaChannel: jest.fn(async () => undefined),
}));
jest.mock('./reminders', () => ({
  syncReminders: jest.fn(async () => undefined),
}));

/** Renderiza e espera a primeira carga da lista (o efeito chama a API ao montar). */
async function renderAgenda() {
  await render(
    <ThemeProvider>
      <AgendaSection />
    </ThemeProvider>,
  );
  await act(async () => undefined);
}

/** Preenche o formulário com dados válidos (título, data e hora). */
async function fillValidForm() {
  await act(async () => {
    fireEvent.changeText(screen.getByLabelText(strings.agenda.titleLabel), 'Jantar');
    fireEvent.changeText(screen.getByPlaceholderText('AAAA-MM-DD'), '2030-01-10');
    fireEvent.changeText(screen.getByPlaceholderText('HH:MM'), '20:00');
  });
}

describe('agenda do casal: falhas da API', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockApi.listAppointments.mockResolvedValue({ appointments: [] });
  });

  it('adicionar com falha mostra o erro genérico e não lança', async () => {
    mockApi.addAppointment.mockRejectedValue(new Error('sem conexão'));
    await renderAgenda();
    await fillValidForm();

    await act(async () => {
      fireEvent.press(screen.getByText(strings.agenda.add));
    });

    expect(screen.getByText(strings.errors.generic)).toBeTruthy();
  });

  it('remover com falha mostra o erro genérico e não lança', async () => {
    mockApi.listAppointments.mockResolvedValue({
      appointments: [
        {
          id: 'a1',
          title: 'Dentista',
          startsAt: '2030-01-10T10:00:00.000Z',
          remindBeforeMin: 30,
        },
      ],
    });
    mockApi.deleteAppointment.mockRejectedValue(new Error('servidor fora'));
    await renderAgenda();

    await act(async () => {
      fireEvent.press(screen.getByText(strings.agenda.remove));
    });

    expect(screen.getByText(strings.errors.generic)).toBeTruthy();
  });
});
