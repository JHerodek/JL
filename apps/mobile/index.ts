import { registerWidgetTaskHandler } from 'react-native-android-widget';

import { widgetTaskHandler } from './src/widget/widget-task-handler';
import './src/location/location-task';

// O handler do widget precisa estar registrado antes do app: o sistema pode chamá-lo sem a tela.
registerWidgetTaskHandler(widgetTaskHandler);

// eslint-disable-next-line @typescript-eslint/no-require-imports
require('expo-router/entry');
