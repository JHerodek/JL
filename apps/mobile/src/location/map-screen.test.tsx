import { render, screen } from '@testing-library/react-native';

import { ThemeProvider } from '../theme/ThemeProvider';
import { strings } from '../strings';
import MapScreen from '../../app/(tabs)/map';

const mockLocations = jest.fn();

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
});
