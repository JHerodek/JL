import { act, fireEvent, render, screen } from '@testing-library/react-native';
import type { DatesResponse } from '@lj/shared';

import { ThemeProvider } from '../theme/ThemeProvider';
import { todayIso } from './daily-dates';
import { strings } from '../strings';
import DailyScreen from '../../app/(tabs)/daily';

const mockApi = {
  setStartDate: jest.fn(),
  addSpecialDate: jest.fn(),
  deleteSpecialDate: jest.fn(),
};
let mockDates: DatesResponse;

jest.mock('./use-dates', () => ({
  useDates: () => ({
    dates: mockDates,
    failed: false,
    reload: jest.fn(async () => undefined),
    api: mockApi,
  }),
}));
// As outras seções têm as próprias chamadas de API; aqui só interessa a tela de datas.
jest.mock('../agenda/AgendaSection', () => ({ AgendaSection: () => null }));
jest.mock('../mood/MoodSection', () => ({ MoodSection: () => null }));
jest.mock('../lists/ListsSection', () => ({ ListsSection: () => null }));

/** Campo que o teste espera encontrar; falha com mensagem clara se a tela mudou. */
function requireField<T>(field: T | undefined): T {
  if (field === undefined) {
    throw new Error('campo de data não encontrado');
  }
  return field;
}

async function renderDaily() {
  await render(
    <ThemeProvider>
      <DailyScreen />
    </ThemeProvider>,
  );
}

describe('dia a dia: falhas da API não viram erro solto', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockDates = { startedOn: null, specialDates: [] };
  });

  it('salvar o dia de início com falha mostra o erro genérico', async () => {
    mockApi.setStartDate.mockRejectedValue(new Error('sem conexão'));
    await renderDaily();
    // Dois campos com o mesmo placeholder: o primeiro é o dia de início.
    const [startInput] = screen.getAllByPlaceholderText('AAAA-MM-DD');
    await act(async () => {
      fireEvent.changeText(requireField(startInput), '2020-05-10');
    });

    await act(async () => {
      fireEvent.press(screen.getByText(strings.daily.saveStart));
    });

    expect(screen.getByText(strings.errors.generic)).toBeTruthy();
  });

  it('adicionar data especial com falha mostra o erro genérico', async () => {
    mockApi.addSpecialDate.mockRejectedValue(new Error('servidor fora'));
    await renderDaily();
    // O segundo campo com esse placeholder é a data especial.
    const [, specialDateInput] = screen.getAllByPlaceholderText('AAAA-MM-DD');
    await act(async () => {
      fireEvent.changeText(screen.getByLabelText(strings.daily.specialLabel), 'Aniversário');
      fireEvent.changeText(requireField(specialDateInput), '2020-05-10');
    });

    await act(async () => {
      fireEvent.press(screen.getByText(strings.daily.addSpecial));
    });

    expect(screen.getByText(strings.errors.generic)).toBeTruthy();
  });

  it('remover data especial com falha mostra o erro genérico', async () => {
    mockDates = {
      startedOn: null,
      specialDates: [{ id: 'd1', label: 'Aniversário', date: todayIso() }],
    };
    mockApi.deleteSpecialDate.mockRejectedValue(new Error('servidor fora'));
    await renderDaily();

    await act(async () => {
      fireEvent.press(screen.getByText(strings.daily.remove));
    });

    expect(screen.getByText(strings.errors.generic)).toBeTruthy();
  });
});
