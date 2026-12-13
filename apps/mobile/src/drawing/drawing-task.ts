import * as Notifications from 'expo-notifications';
import * as TaskManager from 'expo-task-manager';
import { WIDGET_PNG_WIDTH } from '../widget/DrawingWidget';
import { publishWidgetPng } from '../widget/widget-device';
import { readSession } from '../auth/session-store';
import { API_URL } from '../config';
import { readDrawingAspect } from './drawing-aspect';
import { fetchDrawingOnce } from './drawing-fetch';
import { DRAWING_PUSH_TASK, isDrawingPush, refreshDrawingFromPush } from './drawing-push';
import { renderDrawingPng } from './snapshot';
import { skiaSnapshotDeps } from './snapshot-skia';

/**
 * Aviso silencioso de desenho (F4-T04): com o app fechado, o FCM acorda esta tarefa, que busca o
 * desenho e atualiza o widget. Roda fora da árvore do app: por isso é registrada no index.ts.
 */
TaskManager.defineTask<Notifications.NotificationTaskPayload>(
  DRAWING_PUSH_TASK,
  async ({ data, error }) => {
    if (error || !isDrawingPush(data)) {
      return;
    }
    const session = await readSession();
    if (!session) {
      return;
    }
    await refreshDrawingFromPush({
      fetchStrokes: () => fetchDrawingOnce(API_URL(), session.token),
      readAspect: readDrawingAspect,
      render: (strokes, aspect) =>
        renderDrawingPng(
          strokes,
          { width: WIDGET_PNG_WIDTH, height: Math.round(WIDGET_PNG_WIDTH / aspect) },
          skiaSnapshotDeps,
        ),
      publish: publishWidgetPng,
    });
  },
);

/** Registra a tarefa para o expo-notifications chamá-la quando chegar um aviso de desenho. */
export function registerDrawingPushTask(): Promise<null> {
  return Notifications.registerTaskAsync(DRAWING_PUSH_TASK);
}
