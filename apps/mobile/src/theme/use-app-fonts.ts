import { useFonts } from 'expo-font';

import { FONT_MAP } from './typography';

/** Carrega as fontes do app. Devolve true quando estão prontas para desenhar a tela. */
export function useAppFonts(): boolean {
  const [loaded] = useFonts(FONT_MAP);
  return loaded;
}
