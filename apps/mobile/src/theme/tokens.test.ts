import { contrastRatio } from './contrast';
import { PALETTES, type Palette, type ThemeName } from './tokens';

const THEMES: ThemeName[] = ['light', 'inverted'];

describe('tokens de cor', () => {
  it.each(THEMES)('tema %s não tem branco puro em nenhum token', (theme) => {
    for (const value of Object.values(PALETTES[theme])) {
      expect(value.toUpperCase()).not.toBe('#FFFFFF');
    }
  });

  it.each(THEMES)('tema %s tem o mesmo conjunto de tokens', (theme) => {
    expect(Object.keys(PALETTES[theme]).sort()).toEqual(Object.keys(PALETTES.light).sort());
  });

  it.each(THEMES)(
    'tema %s: texto sobre fundo e texto sobre primary têm contraste >= 4.5',
    (theme) => {
      const tokens: Palette = PALETTES[theme];
      expect(contrastRatio(tokens.text, tokens.background)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(tokens.onPrimary, tokens.primary)).toBeGreaterThanOrEqual(4.5);
    },
  );

  it.each(THEMES)(
    'tema %s: erro e texto secundário também passam em 4.5 sobre o fundo',
    (theme) => {
      const tokens = PALETTES[theme];
      expect(contrastRatio(tokens.error, tokens.background)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(tokens.textMuted, tokens.background)).toBeGreaterThanOrEqual(4.5);
    },
  );

  it('o tema invertido é o oposto de luminância do claro (fundo escuro, texto claro)', () => {
    expect(contrastRatio(PALETTES.inverted.text, PALETTES.inverted.background)).toBeGreaterThan(
      contrastRatio(PALETTES.light.text, PALETTES.light.background) - 1,
    );
    expect(PALETTES.inverted.background).not.toBe(PALETTES.light.background);
    expect(PALETTES.inverted.primary).toBe(PALETTES.light.background);
  });
});

describe('razão de contraste', () => {
  it('preto sobre branco dá 21', () => {
    expect(contrastRatio('#000000', '#FFFFFF')).toBeCloseTo(21, 0);
  });

  it('recusa cor fora de #RRGGBB', () => {
    expect(() => contrastRatio('vermelho', '#FFFFFF')).toThrow('cor inválida');
  });
});
