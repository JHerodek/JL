import type { ConfigContext, ExpoConfig } from 'expo/config';

import withReleaseSigning from './plugins/with-release-signing.ts';

/**
 * Configuração do app. O nome exibido é LJ; a identidade visual vem de assets/brand.
 * Permissões de localização entram na tarefa que as usa (F5).
 */
export default ({ config }: ConfigContext): ExpoConfig => {
  // Sem chave, o react-native-maps tira a chave do manifesto e o mapa pode fechar o app no Android.
  const googleMapsAndroidApiKey = process.env.GOOGLE_MAPS_ANDROID_API_KEY || undefined;
  if (!googleMapsAndroidApiKey) {
    console.warn(
      'GOOGLE_MAPS_ANDROID_API_KEY não definida: o mapa pode fechar o app no Android. Defina a variável antes do build.',
    );
  }
  // APK release assinado com a keystore do casal (variáveis LJ_ANDROID_* no .env.example).
  return withReleaseSigning({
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
      // Sem ela, o Android não lista o LJ em "Acesso ao Não Perturbe" e o alarme de SOS não fura o modo.
      permissions: ['android.permission.ACCESS_NOTIFICATION_POLICY'],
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
      ['react-native-maps', { androidGoogleMapsApiKey: googleMapsAndroidApiKey }],
    ],
  });
};
