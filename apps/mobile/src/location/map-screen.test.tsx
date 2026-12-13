import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { ThemeProvider } from '../theme/ThemeProvider';
import { strings } from '../strings';
import MapScreen from '../../app/(tabs)/map';

const mockLocations = jest.fn();
const mockPause = jest.fn();
const mockResume = jest.fn();
const mockIsPaused = jest.fn();
const mockSendPause = jest.fn();

jest.mock('../config', () => ({ API_URL: () => 'http://servidor.teste' }));
jest.mock('./location-sharing', () => ({
  pauseSharing: () => mockPause(),
  resumeSharing: () => mockResume(),
}));
jest.mock('./location-store', () => ({
  isLocationPaused: () => mockIsPaused(),
}));
jest.mock('./location-send', () => ({
  sendLocationPauseOnce: (session: unknown) => mockSendPause(session),
}));

jest.mock('../auth/session', () => ({
  useSession: () => ({ session: { token: 't', userId: 'ana' } }),
}));
jest.mock('./use-locations', () => ({
  useLocations: (token: string | undefined) => mockLocations(token),
}));
jest.mock('react-native-maps', () => {
  const React = jest.requireActual<typeof import('react')>('react');
  const { View, Text } = jest.requireActual<typeof import('react-native')>('react-native');
  const MapView = ({ children }: { children: React.ReactNode }) =>
    React.createElement(View, { testID: 'map' }, children);
  const Marker = ({ title }: { title: string }) => React.createElement(Text, null, title);
  const UrlTile = () => null;
  return { __esModule: true, default: MapView, Marker, UrlTile };
});

const ana = {
  userId: 'ana',
  latitude: -23.55,
  longitude: -46.63,
  takenAt: '2026-12-13T10:00:00.000Z',
};
const joao = {
  userId: 'joao',
  latitude: -23.56,
  longitude: -46.64,
  takenAt: '2026-12-13T10:05:00.000Z',
};

describe('tela do mapa', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockIsPaused.mockResolvedValue(false);
  });

  it('sem posições, mostra a mensagem de espera e não desenha o mapa', async () => {
    mockLocations.mockReturnValue({});
    await render(
      <ThemeProvider>
        <MapScreen />
      </ThemeProvider>,
    );

    expect(screen.getByText(strings.map.empty)).toBeTruthy();
    expect(screen.queryByTestId('map')).toBeNull();
  });

  it('com as duas posições, mostra o mapa com um marcador para cada pessoa e a atribuição', async () => {
    mockLocations.mockReturnValue({ ana, joao });
    await render(
      <ThemeProvider>
        <MapScreen />
      </ThemeProvider>,
    );

    expect(screen.getByTestId('map')).toBeTruthy();
    expect(screen.getByText(strings.map.attribution)).toBeTruthy();
    expect(screen.getByText(strings.map.you)).toBeTruthy();
    expect(screen.getByText(strings.map.partner)).toBeTruthy();
  });

  describe('pausar e retomar', () => {
    beforeEach(() => {
      mockLocations.mockReturnValue({ ana, joao });
      mockIsPaused.mockResolvedValue(false);
      mockPause.mockResolvedValue(undefined);
      mockResume.mockResolvedValue('started');
      mockSendPause.mockResolvedValue(true);
    });

    it('pausar para a leitura local, avisa o servidor e mostra o estado pausado', async () => {
      await render(
        <ThemeProvider>
          <MapScreen />
        </ThemeProvider>,
      );
      expect(await screen.findByText(strings.map.statusSharing)).toBeTruthy();

      await act(async () => {
        fireEvent.press(screen.getByText(strings.map.pause));
      });

      expect(mockPause).toHaveBeenCalledTimes(1);
      expect(mockSendPause).toHaveBeenCalledWith({ baseUrl: 'http://servidor.teste', token: 't' });
      expect(screen.getByText(strings.map.statusPaused)).toBeTruthy();
      expect(screen.getByText(strings.map.resume)).toBeTruthy();
    });

    it('com o servidor fora do ar, pausa aqui e avisa que a última posição pode continuar visível', async () => {
      mockSendPause.mockResolvedValue(false);
      await render(
        <ThemeProvider>
          <MapScreen />
        </ThemeProvider>,
      );

      await act(async () => {
        fireEvent.press(screen.getByText(strings.map.pause));
      });

      expect(mockPause).toHaveBeenCalledTimes(1);
      expect(screen.getByText(strings.map.pauseRemoteFailed)).toBeTruthy();
    });

    it('quem já está pausado vê o botão de retomar e, ao tocar, chama retomar', async () => {
      mockIsPaused.mockResolvedValue(true);
      await render(
        <ThemeProvider>
          <MapScreen />
        </ThemeProvider>,
      );
      expect(await screen.findByText(strings.map.resume)).toBeTruthy();

      await act(async () => {
        fireEvent.press(screen.getByText(strings.map.resume));
      });

      expect(mockResume).toHaveBeenCalledTimes(1);
      expect(mockSendPause).not.toHaveBeenCalled();
      expect(screen.getByText(strings.map.pause)).toBeTruthy();
    });

    it('sem permissão para retomar, mostra o aviso e continua pausado', async () => {
      mockIsPaused.mockResolvedValue(true);
      mockResume.mockResolvedValue('denied');
      await render(
        <ThemeProvider>
          <MapScreen />
        </ThemeProvider>,
      );

      await act(async () => {
        fireEvent.press(await screen.findByText(strings.map.resume));
      });

      expect(screen.getByText(strings.map.resumeFailed)).toBeTruthy();
      expect(screen.getByText(strings.map.statusPaused)).toBeTruthy();
    });

    it('o botão aparece também sem nenhuma posição, para pausar antes de qualquer envio', async () => {
      mockLocations.mockReturnValue({});
      await render(
        <ThemeProvider>
          <MapScreen />
        </ThemeProvider>,
      );

      expect(screen.getByText(strings.map.empty)).toBeTruthy();
      expect(screen.getByText(strings.map.pause)).toBeTruthy();
    });
  });
});
