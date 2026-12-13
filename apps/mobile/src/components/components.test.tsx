import { fireEvent, render } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import { PALETTES } from '../theme/tokens';
import { ThemeProvider } from '../theme/ThemeProvider';
import { Chip } from './Chip';
import { Fab } from './Fab';
import { MessageBubble } from './MessageBubble';
import { PrimaryButton } from './PrimaryButton';
import { TabBar } from './TabBar';

function bg(element: { props: { style?: unknown } }): string | undefined {
  const flat = StyleSheet.flatten(element.props.style as never) as { backgroundColor?: string };
  return flat.backgroundColor;
}

describe('componentes base', () => {
  it('Chip selecionado usa primary e marca o estado', async () => {
    const onPress = jest.fn();
    const screen = await render(
      <ThemeProvider>
        <Chip label="Feliz" selected onPress={onPress} />
      </ThemeProvider>,
    );
    const chip = screen.getByRole('button', { name: 'Feliz' });
    expect(chip.props.accessibilityState).toEqual({ selected: true });
    expect(bg(chip)).toBe(PALETTES.light.primary);
    fireEvent.press(chip);
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('PrimaryButton desabilitado não dispara o toque', async () => {
    const onPress = jest.fn();
    const screen = await render(
      <ThemeProvider>
        <PrimaryButton label="Entrar" disabled onPress={onPress} />
      </ThemeProvider>,
    );
    fireEvent.press(screen.getByRole('button', { name: 'Entrar' }));
    expect(onPress).not.toHaveBeenCalled();
  });

  it('Fab tem rótulo de acessibilidade e dispara o toque', async () => {
    const onPress = jest.fn();
    const screen = await render(
      <ThemeProvider>
        <Fab accessibilityLabel="Novo item" onPress={onPress} />
      </ThemeProvider>,
    );
    fireEvent.press(screen.getByLabelText('Novo item'));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('MessageBubble enviada usa primary e recebida usa surfaceAlt', async () => {
    const screen = await render(
      <ThemeProvider>
        <MessageBubble text="oi" mine />
        <MessageBubble text="tudo bem" mine={false} />
      </ThemeProvider>,
    );
    const texts = screen.getAllByText(/oi|tudo bem/);
    const mine = texts[0]?.parent;
    const theirs = texts[1]?.parent;
    expect(bg(mine as never)).toBe(PALETTES.light.primary);
    expect(bg(theirs as never)).toBe(PALETTES.light.surfaceAlt);
  });

  it('TabBar marca a aba ativa e avisa a troca', async () => {
    const onSelect = jest.fn();
    const screen = await render(
      <ThemeProvider>
        <TabBar
          items={[
            { key: 'chat', label: 'Mensagens' },
            { key: 'map', label: 'Mapa' },
          ]}
          activeKey="chat"
          onSelect={onSelect}
        />
      </ThemeProvider>,
    );
    expect(screen.getByRole('tab', { name: 'Mensagens' }).props.accessibilityState).toEqual({
      selected: true,
    });
    fireEvent.press(screen.getByRole('tab', { name: 'Mapa' }));
    expect(onSelect).toHaveBeenCalledWith('map');
  });
});
