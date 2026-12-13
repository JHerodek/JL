import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { strings } from '../strings';
import { ThemeProvider } from '../theme/ThemeProvider';
import { NoKeyPanel } from './NoKeyPanel';

const mockScanner = jest.fn<null, [unknown]>(() => null);

jest.mock('../crypto/KeyScanner', () => ({
  KeyScanner: (props: unknown) => mockScanner(props),
}));

/** Props que o leitor recebeu na última renderização. */
function lastScannerProps(): { onScan: (text: string) => Promise<boolean> } {
  const calls = mockScanner.mock.calls;
  const last = calls[calls.length - 1];
  if (!last) {
    throw new Error('o leitor não foi aberto');
  }
  return last[0] as { onScan: (text: string) => Promise<boolean> };
}

async function renderPanel(onScan: (text: string) => Promise<boolean>, onLock = jest.fn()) {
  return await render(
    <ThemeProvider>
      <NoKeyPanel onScan={onScan} onLock={onLock} />
    </ThemeProvider>,
  );
}

describe('área sem chave', () => {
  beforeEach(() => {
    mockScanner.mockClear();
  });

  it('mostra o aviso e o botão de ler a chave, sem abrir o leitor', async () => {
    await renderPanel(jest.fn(async () => true));

    expect(screen.getByText(strings.vault.noKey)).toBeTruthy();
    expect(screen.getByText(strings.vault.readKey)).toBeTruthy();
    expect(mockScanner).not.toHaveBeenCalled();
  });

  it('ao tocar em ler a chave, abre o leitor e entrega o texto lido', async () => {
    const onScan = jest.fn(async () => true);
    await renderPanel(onScan);

    await act(async () => {
      fireEvent.press(screen.getByText(strings.vault.readKey));
    });
    await lastScannerProps().onScan('lj-vault-key:v1:fake');

    expect(onScan).toHaveBeenCalledWith('lj-vault-key:v1:fake');
    expect(screen.queryByText(strings.vault.readKey)).toBeNull();
  });

  it('QR de outro formato é recusado e o leitor continua aberto para tentar de novo', async () => {
    const onScan = jest.fn(async () => false);
    await renderPanel(onScan);

    await act(async () => {
      fireEvent.press(screen.getByText(strings.vault.readKey));
    });
    const accepted = await lastScannerProps().onScan('um-qr-qualquer');

    expect(accepted).toBe(false);
    expect(screen.queryByText(strings.vault.readKey)).toBeNull();
    expect(mockScanner).toHaveBeenCalled();
  });

  it('o botão Fechar continua saindo da área', async () => {
    const onLock = jest.fn();
    await renderPanel(
      jest.fn(async () => true),
      onLock,
    );

    fireEvent.press(screen.getByText(strings.vault.lock));

    expect(onLock).toHaveBeenCalledTimes(1);
  });
});
