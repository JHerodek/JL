import { shouldCover } from './privacy-cover';

describe('cobertura da área +18 fora do primeiro plano', () => {
  it('só mostra o conteúdo com o app ativo', () => {
    expect(shouldCover('active')).toBe(false);
    expect(shouldCover('background')).toBe(true);
    expect(shouldCover('inactive')).toBe(true);
    expect(shouldCover('unknown')).toBe(true);
  });
});
