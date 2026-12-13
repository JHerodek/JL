import { createElement } from 'react';
import type { WidgetTaskHandler } from 'react-native-android-widget';

import { DRAWING_WIDGET_NAME, DrawingWidget } from './DrawingWidget';
import { readPngForWidget } from './widget-device';

/**
 * Tarefa em segundo plano do widget: o sistema pede o desenho quando o widget é colocado na tela
 * ou no intervalo de atualização. Roda sem o app aberto, então lê só o PNG salvo.
 */
export const widgetTaskHandler: WidgetTaskHandler = async ({
  widgetAction,
  widgetInfo,
  renderWidget,
}) => {
  if (widgetInfo.widgetName !== DRAWING_WIDGET_NAME || widgetAction === 'WIDGET_CLICK') {
    return;
  }
  renderWidget(createElement(DrawingWidget, { dataUri: await readPngForWidget() }));
};
