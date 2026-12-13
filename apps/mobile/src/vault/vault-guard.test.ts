import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * privacy.md: mídia da área nunca vai para a galeria nem para pastas públicas. Este teste
 * falha se algum arquivo da área importar a biblioteca de mídia da galeria ou gravar arquivo.
 */
describe('área +18 não toca na galeria', () => {
  const dir = join(__dirname);
  const sources = readdirSync(dir).filter((name) => name.endsWith('.ts') || name.endsWith('.tsx'));

  it.each(sources.filter((name) => !name.endsWith('.test.ts')))('%s não usa a galeria', (name) => {
    const text = readFileSync(join(dir, name), 'utf8');
    expect(text).not.toMatch(/expo-media-library|MediaLibrary|saveToLibrary|createAssetAsync/);
  });
});
