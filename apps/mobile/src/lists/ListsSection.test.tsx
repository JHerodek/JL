import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { strings } from '../strings';
import { ThemeProvider } from '../theme/ThemeProvider';
import { ListsSection } from './ListsSection';

const mockSend = jest.fn<Promise<boolean>, [unknown]>();

jest.mock('../auth/session', () => ({
  useSession: () => ({ session: { token: 'token-de-teste' } }),
}));
jest.mock('./use-lists', () => ({
  useLists: () => ({ items: {}, send: mockSend }),
}));

async function renderLists() {
  await render(
    <ThemeProvider>
      <ListsSection />
    </ThemeProvider>,
  );
  await act(async () => undefined);
}

/** Digita no campo de compras e toca em Adicionar (a primeira lista da tela). */
async function addShoppingItem(text: string) {
  await act(async () => {
    fireEvent.changeText(screen.getByPlaceholderText(strings.lists.placeholder.shopping), text);
  });
  const [addButton] = screen.getAllByText(strings.lists.add);
  if (!addButton) {
    throw new Error('botão Adicionar não encontrado');
  }
  await act(async () => {
    fireEvent.press(addButton);
  });
}

describe('listas: o texto não some quando o envio falha (R-T14)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('com o envio falhando, o texto continua no campo e aparece o erro', async () => {
    mockSend.mockResolvedValue(false);
    await renderLists();

    await addShoppingItem('Leite');

    expect(screen.getByPlaceholderText(strings.lists.placeholder.shopping).props.value).toBe(
      'Leite',
    );
    expect(screen.getByText(strings.lists.failed)).toBeTruthy();
  });

  it('com o envio confirmado, o campo é limpo', async () => {
    mockSend.mockResolvedValue(true);
    await renderLists();

    await addShoppingItem('Pão');

    expect(screen.getByPlaceholderText(strings.lists.placeholder.shopping).props.value).toBe('');
    expect(screen.queryByText(strings.lists.failed)).toBeNull();
  });
});
