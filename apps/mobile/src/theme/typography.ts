import { Inter_400Regular, Inter_600SemiBold } from '@expo-google-fonts/inter';
import { Lora_700Bold } from '@expo-google-fonts/lora';

/** Fontes do DESIGN.md seção 2: Lora para títulos, Inter para o resto. */
export const FONT_MAP = {
  Lora_700Bold,
  Inter_400Regular,
  Inter_600SemiBold,
} as const;

export const FONT_FAMILY = {
  serif: 'Lora_700Bold',
  sans: 'Inter_400Regular',
  sansSemiBold: 'Inter_600SemiBold',
} as const;

/** Escala do DESIGN.md: título 26, seção 17, corpo 15, legenda 12. */
export const TYPE_SCALE = {
  title: 26,
  section: 17,
  body: 15,
  caption: 12,
} as const;
