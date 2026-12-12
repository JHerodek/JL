import type { ConfigContext, ExpoConfig } from 'expo/config';

/**
 * Configuração do app. O nome exibido é LJ; a identidade visual vem de assets/brand.
 * Permissões (localização, etc.) entram nas tarefas que as usam (F5).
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
    versionCode: 1,
    adaptiveIcon: {
      foregroundImage: './assets/adaptive-icon.png',
      backgroundColor: '#FFFFFF',
    },
    predictiveBackGestureEnabled: false,
  },
  plugins: [
    'expo-router',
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
