import { StrokeBatcher } from './stroke-batcher';

function ids() {
  let n = 0;
  return () => `seg-${++n}`;
}

const point = (i: number) => ({ x: i / 1000, y: 0.5 });

describe('agrupamento dos traços do desenho', () => {
  it('um traço com poucos pontos vira um segmento, na ordem', () => {
    const batcher = new StrokeBatcher({ newId: ids() });
    batcher.begin('#7A1F35', 4);
    [1, 2, 3].forEach((i) => batcher.addPoint(point(i)));
    batcher.end();

    const [batch] = batcher.take();
    expect(batch).toEqual([
      { id: 'seg-1', color: '#7A1F35', width: 4, points: [point(1), point(2), point(3)] },
    ]);
  });

  it('traço longo é dividido sem perder pontos, e o ponto de ligação repete', () => {
    const batcher = new StrokeBatcher({ newId: ids(), maxPoints: 4 });
    batcher.begin('#2E1B20', 3);
    for (let i = 1; i <= 10; i += 1) {
      batcher.addPoint(point(i));
    }
    batcher.end();

    const segments = batcher.take().flat();
    expect(segments.every((segment) => segment.points.length <= 4)).toBe(true);
    const joined = segments.flatMap((segment, index) =>
      index === 0 ? segment.points : segment.points.slice(1),
    );
    expect(joined).toEqual(Array.from({ length: 10 }, (_, index) => point(index + 1)));
    expect(new Set(segments.map((segment) => segment.id)).size).toBe(segments.length);
  });

  it('flushOpen envia o que já foi desenhado e segue o traço num segmento novo', () => {
    const batcher = new StrokeBatcher({ newId: ids() });
    batcher.begin('#C98B95', 2);
    batcher.addPoint(point(1));
    batcher.addPoint(point(2));
    batcher.flushOpen();
    batcher.flushOpen();
    batcher.addPoint(point(3));
    batcher.end();

    const segments = batcher.take().flat();
    expect(segments.map((segment) => segment.id)).toEqual(['seg-1', 'seg-2']);
    expect(segments[0]?.points).toEqual([point(1), point(2)]);
    expect(segments[1]?.points).toEqual([point(2), point(3)]);
  });

  it('take entrega lotes de até 50 traços e esvazia a fila', () => {
    const batcher = new StrokeBatcher({ newId: ids() });
    for (let stroke = 0; stroke < 120; stroke += 1) {
      batcher.begin('#7A1F35', 1);
      batcher.addPoint(point(1));
      batcher.end();
    }

    const batches = batcher.take();

    expect(batches.map((batch) => batch.length)).toEqual([50, 50, 20]);
    expect(batcher.take()).toEqual([]);
  });

  it('ignora pontos fora de um traço e não cria segmento vazio', () => {
    const batcher = new StrokeBatcher({ newId: ids() });
    batcher.addPoint(point(1));
    batcher.begin('#7A1F35', 1);
    batcher.end();
    batcher.end();

    expect(batcher.take()).toEqual([]);
    expect(batcher.live()).toBeUndefined();
  });
});
