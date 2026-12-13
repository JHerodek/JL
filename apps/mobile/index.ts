import { registerWidgetTaskHandler } from 'react-native-android-widget';

import { widgetTaskHandler } from './src/widget/widget-task-handler';
import './src/location/location-task';
import { registerDrawingPushTask } from './src/drawing/drawing-task';

// O handler do widget precisa estar registrado antes do app: o sistema pode chamá-lo sem a tela.
registerWidgetTaskHandler(widgetTaskHandler);

// Aviso silencioso do desenho: a tarefa precisa estar definida antes de ser registrada (F4-T04).
void registerDrawingPushTask().catch(() => undefined);

// eslint-disable-next-line @typescript-eslint/no-require-imports
require('expo-router/entry');
