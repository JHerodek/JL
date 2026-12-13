import { Text } from 'react-native';
import { render } from '@testing-library/react-native';

import { ThemeProvider, useTheme } from './ThemeProvider';
import { PALETTES } from './tokens';

function Probe() {
  const { name, tokens } = useTheme();
  return <Text testID="probe">{`${name}|${tokens.background}`}</Text>;
}

describe('ThemeProvider', () => {
  it('usa o tema claro por padrão', async () => {
    const screen = await render(
      <ThemeProvider>
        <Probe />
      </ThemeProvider>,
    );
    expect(screen.getByTestId('probe').props.children).toBe(`light|${PALETTES.light.background}`);
  });

  it('troca para o tema invertido quando pedido', async () => {
    const screen = await render(
      <ThemeProvider theme="inverted">
        <Probe />
      </ThemeProvider>,
    );
    expect(screen.getByTestId('probe').props.children).toBe(
      `inverted|${PALETTES.inverted.background}`,
    );
  });

  it('troca ao re-renderizar com outro tema', async () => {
    const screen = await render(
      <ThemeProvider theme="light">
        <Probe />
      </ThemeProvider>,
    );
    await screen.rerender(
      <ThemeProvider theme="inverted">
        <Probe />
      </ThemeProvider>,
    );
    expect(screen.getByTestId('probe').props.children).toBe(
      `inverted|${PALETTES.inverted.background}`,
    );
  });
});
