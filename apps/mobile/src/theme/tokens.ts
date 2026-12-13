/**
 * Tokens de cor do LJ (docs/DESIGN.md seção 1). Nenhuma cor solta em componente: sempre um
 * token. O tema `inverted` é o da área +18. Nenhum token é branco puro (#FFFFFF).
 */
export interface Palette {
  background: string;
  surface: string;
  surfaceAlt: string;
  border: string;
  primary: string;
  onPrimary: string;
  text: string;
  textMuted: string;
  accent: string;
  /** Só o botão e o alerta SOS (DESIGN.md seção 5). */
  sos: string;
  success: string;
  /** Erro de formulário e aviso. Token extra, fora da tabela do DESIGN.md, para não usar `sos`. */
  error: string;
}

export type ThemeName = 'light' | 'inverted';

export const PALETTES: Readonly<Record<ThemeName, Palette>> = {
  light: {
    background: '#F7F0E6',
    surface: '#FCF7F0',
    surfaceAlt: '#F2E4DA',
    border: '#E8D9CC',
    primary: '#7A1F35',
    onPrimary: '#FCF7F0',
    text: '#2E1B20',
    textMuted: '#6B585D',
    accent: '#C98B95',
    sos: '#C62828',
    success: '#2E7D32',
    error: '#A12B2B',
  },
  inverted: {
    background: '#3B0F1D',
    surface: '#4E1627',
    surfaceAlt: '#5E1D31',
    border: '#6E2A3F',
    primary: '#F7F0E6',
    onPrimary: '#3B0F1D',
    text: '#F7F0E6',
    textMuted: '#D9C2C8',
    accent: '#C98B95',
    sos: '#FF5A5A',
    success: '#81C784',
    error: '#FF8A80',
  },
};
