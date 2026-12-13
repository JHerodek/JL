import { File, Paths } from 'expo-file-system';
import { requestWidgetUpdate } from 'react-native-android-widget';
import { createElement } from 'react';

import { DRAWING_WIDGET_NAME, DrawingWidget } from './DrawingWidget';
import { pngDataUri, WIDGET_PNG_NAME, type WidgetPngUri } from './widget-image';

/** Grava o PNG atual no armazenamento do app, de onde o widget lê. */
export async function savePngForWidget(png: Uint8Array): Promise<void> {
  const file = new File(Paths.document, WIDGET_PNG_NAME);
  if (!file.exists) {
    file.create();
  }
  await file.write(png);
}

/** PNG salvo como `data:` URI, ou undefined se ainda não há desenho. */
export async function readPngForWidget(): Promise<WidgetPngUri | undefined> {
  const file = new File(Paths.document, WIDGET_PNG_NAME);
  if (!file.exists) {
    return undefined;
  }
  return pngDataUri(await file.base64());
}

/** Pede ao sistema para redesenhar os widgets do casal com o PNG salvo. */
export async function refreshDrawingWidget(): Promise<void> {
  await requestWidgetUpdate({
    widgetName: DRAWING_WIDGET_NAME,
    renderWidget: async () => createElement(DrawingWidget, { dataUri: await readPngForWidget() }),
  });
}

/** Grava e redesenha: o que o `widget-updater` chama quando o desenho muda. */
export async function publishWidgetPng(png: Uint8Array): Promise<void> {
  await savePngForWidget(png);
  await refreshDrawingWidget();
}
