import { readFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * DESIGN.md seção 4: a área +18 usa o tema invertido, e nenhuma cor fica solta na tela.
 */
describe('tela da área usa o tema invertido', () => {
  const text = readFileSync(join(__dirname, 'VaultScreen.tsx'), 'utf8');

  it('envolve a tela no tema inverted', () => {
    expect(text).toContain('<ThemeProvider theme="inverted">');
  });

  it('não tem cor literal (hex) nos estilos', () => {
    expect(text).not.toMatch(/#[0-9A-Fa-f]{3,8}\b/);
  });
});
