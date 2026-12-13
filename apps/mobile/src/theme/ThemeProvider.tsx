import { createContext, useContext, useMemo, type ReactNode } from 'react';

import { PALETTES, type Palette, type ThemeName } from './tokens';

interface ThemeValue {
  name: ThemeName;
  tokens: Palette;
}

const ThemeContext = createContext<ThemeValue>({ name: 'light', tokens: PALETTES.light });

/** Tema do trecho da árvore: `light` por padrão; `inverted` na área +18 (DESIGN.md seção 4). */
export function ThemeProvider({
  theme = 'light',
  children,
}: {
  theme?: ThemeName;
  children: ReactNode;
}) {
  const value = useMemo<ThemeValue>(() => ({ name: theme, tokens: PALETTES[theme] }), [theme]);
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeValue {
  return useContext(ThemeContext);
}
