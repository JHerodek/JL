import { FlexWidget, ImageWidget, TextWidget } from 'react-native-android-widget';

import { PALETTES } from '../theme/tokens';
import { strings } from '../strings';
import type { WidgetPngUri } from './widget-image';

/** Nome do widget no manifesto (app.config.ts). Igual ao usado em `requestWidgetUpdate`. */
export const DRAWING_WIDGET_NAME = 'DrawingWidget';

/** Cor do widget: o token é sempre `#RRGGBB`; o tipo do widget exige o formato literal. */
function hex(value: string): `#${string}` {
  if (!value.startsWith('#')) {
    throw new Error('cor do widget precisa começar com #');
  }
  return value as `#${string}`;
}

/** Lado do PNG gerado para o widget, em pixels. A altura segue a proporção da tela de desenho. */
export const WIDGET_PNG_WIDTH = 480;

/**
 * Widget da tela inicial com o desenho atual do casal. Roda sem a árvore do app, então usa só
 * os tokens claros (o widget não acompanha o tema da área +18).
 */
export function DrawingWidget({ dataUri }: { dataUri?: WidgetPngUri }) {
  const palette = PALETTES.light;
  return (
    <FlexWidget
      style={{
        height: 'match_parent',
        width: 'match_parent',
        backgroundColor: hex(palette.surface),
        borderRadius: 16,
        padding: 8,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      {dataUri ? (
        <ImageWidget
          image={dataUri}
          imageWidth={WIDGET_PNG_WIDTH}
          imageHeight={WIDGET_PNG_WIDTH}
          resizeMode="contain"
          style={{ height: 'match_parent', width: 'match_parent' }}
        />
      ) : (
        <TextWidget
          text={strings.widget.empty}
          style={{ color: hex(palette.textMuted), fontSize: 14 }}
        />
      )}
    </FlexWidget>
  );
}
