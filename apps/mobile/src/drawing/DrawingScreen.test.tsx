import { render, screen } from '@testing-library/react-native';

import DrawingScreen from '../../app/(tabs)/drawing';
import { strings } from '../strings';
import { ThemeProvider } from '../theme/ThemeProvider';

jest.mock('@shopify/react-native-skia', () => ({
  Canvas: () => null,
  Path: () => null,
}));
jest.mock('../auth/session', () => ({
  useSession: () => ({ session: { token: 'token-de-teste', userId: 'user-ana' } }),
}));
jest.mock('../chat/realtime', () => ({
  openRealtime: () => ({
    connected: false,
    on: jest.fn(),
    emitWithAck: jest.fn(async () => ({ data: undefined })),
    disconnect: jest.fn(),
  }),
}));
jest.mock('../config', () => ({ API_URL: () => 'http://servidor-de-teste' }));
jest.mock('../drawing/snapshot', () => ({ renderDrawingPng: jest.fn() }));
jest.mock('../drawing/snapshot-skia', () => ({ skiaSnapshotDeps: {} }));
jest.mock('../drawing/drawing-aspect', () => ({
  saveDrawingAspect: jest.fn(async () => undefined),
}));
jest.mock('../widget/DrawingWidget', () => ({ WIDGET_PNG_WIDTH: 300 }));
jest.mock('../widget/widget-device', () => ({ publishWidgetPng: jest.fn() }));
jest.mock('../widget/widget-updater', () => ({
  createWidgetUpdater: () => ({ schedule: jest.fn(), cancel: jest.fn() }),
}));

describe('desenho: texto de dica não bloqueia o toque (R-T15)', () => {
  it('o texto de dica tem pointerEvents="none", para o traço não ser deslocado', async () => {
    await render(
      <ThemeProvider>
        <DrawingScreen />
      </ThemeProvider>,
    );

    const hint = screen.getByText(strings.drawingScreen.hint);
    expect(hint.props.pointerEvents).toBe('none');
  });
});
