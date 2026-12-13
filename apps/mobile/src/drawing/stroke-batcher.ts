import {
  DRAWING_MAX_POINTS_PER_STROKE,
  DRAWING_MAX_STROKES_PER_BATCH,
  type DrawingPoint,
  type DrawingStroke,
} from '@lj/shared';

/**
 * Agrupa os pontos do traço em segmentos para envio (F4-T02). Cada segmento tem id próprio,
 * porque o servidor grava por id e ignora repetição. Um traço longo vira vários segmentos; o
 * ponto final de um segmento abre o seguinte, então a linha não quebra visualmente.
 */
export interface StrokeBatcherOptions {
  newId: () => string;
  /** Pontos por segmento. Padrão e teto: o limite do servidor. */
  maxPoints?: number;
}

interface OpenSegment {
  id: string;
  color: string;
  width: number;
  points: DrawingPoint[];
  /** Quantos pontos vieram do segmento anterior (o ponto de ligação). */
  carried: number;
}

export class StrokeBatcher {
  private open: OpenSegment | null = null;
  private closed: DrawingStroke[] = [];
  private readonly maxPoints: number;

  constructor(private readonly options: StrokeBatcherOptions) {
    this.maxPoints = Math.min(
      options.maxPoints ?? DRAWING_MAX_POINTS_PER_STROKE,
      DRAWING_MAX_POINTS_PER_STROKE,
    );
  }

  /** Começa um traço. Se havia um aberto, ele é fechado antes. */
  begin(color: string, width: number): void {
    this.end();
    this.open = { id: this.options.newId(), color, width, points: [], carried: 0 };
  }

  addPoint(point: DrawingPoint): void {
    const segment = this.open;
    if (!segment) {
      return;
    }
    segment.points.push(point);
    if (segment.points.length >= this.maxPoints) {
      const last = segment.points[segment.points.length - 1];
      this.closeOpen();
      if (last) {
        this.open = {
          id: this.options.newId(),
          color: segment.color,
          width: segment.width,
          points: [last],
          carried: 1,
        };
      }
    }
  }

  /** Termina o traço: o que estiver aberto vira segmento pronto para envio. */
  end(): void {
    this.closeOpen();
    this.open = null;
  }

  /**
   * Fecha o que já foi desenhado para mandar ao outro aparelho sem esperar o fim do traço. O
   * traço continua num segmento novo, que começa no último ponto.
   */
  flushOpen(): void {
    const segment = this.open;
    if (!segment || segment.points.length <= segment.carried) {
      return;
    }
    const last = segment.points[segment.points.length - 1];
    this.closeOpen();
    if (last) {
      this.open = {
        id: this.options.newId(),
        color: segment.color,
        width: segment.width,
        points: [last],
        carried: 1,
      };
    }
  }

  /** Segmentos prontos, em lotes de até 50 traços, e esvazia a fila. */
  take(): DrawingStroke[][] {
    const pending = this.closed;
    this.closed = [];
    const batches: DrawingStroke[][] = [];
    for (let index = 0; index < pending.length; index += DRAWING_MAX_STROKES_PER_BATCH) {
      batches.push(pending.slice(index, index + DRAWING_MAX_STROKES_PER_BATCH));
    }
    return batches;
  }

  /** Cópia do traço em andamento, para desenhar na tela enquanto o dedo se mexe. */
  live(): DrawingStroke | undefined {
    const segment = this.open;
    if (!segment || segment.points.length === 0) {
      return undefined;
    }
    return {
      id: segment.id,
      color: segment.color,
      width: segment.width,
      points: [...segment.points],
    };
  }

  private closeOpen(): void {
    const segment = this.open;
    if (!segment || segment.points.length <= segment.carried) {
      return;
    }
    this.closed.push({
      id: segment.id,
      color: segment.color,
      width: segment.width,
      points: [...segment.points],
    });
    this.open = null;
  }
}
