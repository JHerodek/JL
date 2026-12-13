import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';

import { SessionProvider } from '../src/auth/session';
import { strings } from '../src/strings';
import { ThemeProvider } from '../src/theme/ThemeProvider';
import { useAppFonts } from '../src/theme/use-app-fonts';

export default function RootLayout() {
  const fontsReady = useAppFonts();
  // Sem as fontes, a tela não desenha: evita texto piscando com a fonte do sistema.
  if (!fontsReady) {
    return null;
  }

  return (
    <ThemeProvider>
      <SessionProvider>
        <StatusBar style="dark" />
        <Stack>
          <Stack.Screen name="index" options={{ headerShown: false }} />
          <Stack.Screen name="pair" options={{ title: strings.appName }} />
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          <Stack.Screen
            name="sos-alert"
            options={{ headerShown: false, presentation: 'fullScreenModal' }}
          />
        </Stack>
      </SessionProvider>
    </ThemeProvider>
  );
}
