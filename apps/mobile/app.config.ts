import type { ConfigContext, ExpoConfig } from 'expo/config';

/**
 * Configuração do app. O nome exibido é LJ; a identidade visual vem de assets/brand.
 * Permissões de localização entram na tarefa que as usa (F5).
 */
export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: 'LJ',
  slug: 'lj',
  scheme: 'lj',
  version: '0.1.0',
  orientation: 'portrait',
  userInterfaceStyle: 'light',
  icon: './assets/icon.png',
  android: {
    package: 'dev.lj.app',
    // [PREENCHER] o usuário baixa este arquivo do projeto Firebase e o guarda fora do git.
    googleServicesFile: './google-services.json',
    versionCode: 1,
    adaptiveIcon: {
      foregroundImage: './assets/adaptive-icon.png',
      backgroundColor: '#FFFFFF',
    },
    predictiveBackGestureEnabled: false,
  },
  plugins: [
    'expo-router',
    'expo-notifications',
    [
      'expo-image-picker',
      {
        photosPermission: 'O LJ usa suas fotos para enviar uma foto ao outro celular.',
        cameraPermission: 'O LJ usa a câmera para tirar uma foto e enviar ao outro celular.',
      },
    ],
    [
      'expo-location',
      {
        locationAlwaysAndWhenInUsePermission:
          'O LJ compartilha sua localização com o outro celular, inclusive com o app fechado.',
        isAndroidBackgroundLocationEnabled: true,
        isAndroidForegroundServiceEnabled: true,
      },
    ],
    [
      'react-native-android-widget',
      {
        widgets: [
          {
            name: 'DrawingWidget',
            label: 'Desenho do casal',
            description: 'O último desenho do casal na tela inicial.',
            minWidth: '110dp',
            minHeight: '110dp',
            targetCellWidth: 3,
            targetCellHeight: 3,
            resizeMode: 'horizontal|vertical',
            updatePeriodMillis: 1_800_000,
          },
        ],
      },
    ],
    [
      'expo-splash-screen',
      {
        backgroundColor: '#FFFFFF',
        image: './assets/splash-icon.png',
        imageWidth: 200,
      },
    ],
  ],
});
