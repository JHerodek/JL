import { Skia, type SkPath } from '@shopify/react-native-skia';
import type { DrawingStroke } from '@lj/shared';

/** Caminho do Skia de um traço, com as coordenadas normalizadas convertidas para pixels. */
export function strokePath(stroke: DrawingStroke, width: number, height: number): SkPath {
  const builder = Skia.PathBuilder.Make();
  stroke.points.forEach((point, index) => {
    const x = point.x * width;
    const y = point.y * height;
    if (index === 0) {
      builder.moveTo(x, y);
    } else {
      builder.lineTo(x, y);
    }
  });
  return builder.detach();
}
