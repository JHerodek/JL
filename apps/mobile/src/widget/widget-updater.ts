import type { DrawingStroke } from '@lj/shared';

/**
 * Atualiza a imagem do widget quando o desenho muda (F4-T04). Espera um pouco para juntar
 * traços seguidos numa só renderização, e não renderiza de novo se o desenho é o mesmo de antes.
 */
export interface WidgetUpdaterDeps {
  /** Gera o PNG do desenho na proporção pedida; undefined se não der. */
  render: (strokes: readonly DrawingStroke[], aspect: number) => Uint8Array | undefined;
  /** Grava o PNG e avisa o widget. */
  publish: (png: Uint8Array) => Promise<void>;
  debounceMs: number;
  setTimer?: (callback: () => void, ms: number) => unknown;
  clearTimer?: (handle: unknown) => void;
}

export interface WidgetUpdater {
  /** Agenda a atualização com o desenho atual e a proporção da tela de desenho. */
  schedule(strokes: readonly DrawingStroke[], aspect: number): void;
  cancel(): void;
}

/** Chave do desenho: mesma sequência de traços, mesma chave. */
export function drawingKey(strokes: readonly DrawingStroke[], aspect: number): string {
  return `${aspect.toFixed(3)}|${strokes.map((stroke) => stroke.id).join(',')}`;
}

export function createWidgetUpdater(deps: WidgetUpdaterDeps): WidgetUpdater {
  const setTimer = deps.setTimer ?? ((callback, ms) => setTimeout(callback, ms));
  const clearTimer =
    deps.clearTimer ?? ((handle) => clearTimeout(handle as ReturnType<typeof setTimeout>));
  let handle: unknown;
  let lastKey: string | undefined;

  return {
    schedule(strokes, aspect) {
      if (handle !== undefined) {
        clearTimer(handle);
      }
      const key = drawingKey(strokes, aspect);
      handle = setTimer(() => {
        handle = undefined;
        if (key === lastKey) {
          return;
        }
        const png = deps.render(strokes, aspect);
        if (!png) {
          return;
        }
        // Só marca o desenho como publicado quando a publicação deu certo: em falha, a próxima
        // atualização com o mesmo desenho tenta de novo.
        deps.publish(png).then(
          () => {
            lastKey = key;
          },
          () => {
            // Log técnico, sem conteúdo do desenho: só que a publicação falhou.
            console.warn('widget publish failed');
          },
        );
      }, deps.debounceMs);
    },
    cancel() {
      if (handle !== undefined) {
        clearTimer(handle);
        handle = undefined;
      }
    },
  };
}
