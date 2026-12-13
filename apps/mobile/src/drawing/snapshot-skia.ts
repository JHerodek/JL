import { ImageFormat, PaintStyle, Skia, StrokeCap, StrokeJoin } from '@shopify/react-native-skia';

import { strokePath } from './skia-path';
import type { SnapshotDeps } from './snapshot';

/** Dependências reais do Skia para `renderDrawingPng`. */
export const skiaSnapshotDeps: SnapshotDeps = {
  makeSurface(width, height) {
    const surface = Skia.Surface.MakeOffscreen(width, height);
    if (!surface) {
      return null;
    }
    const canvas = surface.getCanvas();
    return {
      drawPath(path, paint) {
        canvas.drawPath(path as Parameters<typeof canvas.drawPath>[0], paint as never);
      },
      encodePng() {
        const bytes = surface.makeImageSnapshot().encodeToBytes(ImageFormat.PNG);
        return bytes ?? null;
      },
    };
  },
  makePath: (stroke, width, height) => strokePath(stroke, width, height),
  makePaint(color, strokeWidth) {
    const paint = Skia.Paint();
    paint.setColor(Skia.Color(color));
    paint.setStrokeWidth(strokeWidth);
    paint.setStyle(PaintStyle.Stroke);
    paint.setStrokeCap(StrokeCap.Round);
    paint.setStrokeJoin(StrokeJoin.Round);
    paint.setAntiAlias(true);
    return paint;
  },
};
