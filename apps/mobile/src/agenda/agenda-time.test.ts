import { formatWhen, localToIso } from './agenda-time';

describe('data e hora da agenda', () => {
  it('converte data e hora digitadas para ISO em UTC', () => {
    const iso = localToIso('2026-12-13', '21:30');
    expect(iso).toBe(new Date(2026, 11, 13, 21, 30).toISOString());
  });

  it('recusa data inexistente, hora fora de faixa e formato errado', () => {
    expect(localToIso('2026-02-30', '10:00')).toBeUndefined();
    expect(localToIso('2026-12-13', '24:00')).toBeUndefined();
    expect(localToIso('2026-12-13', '9:00')).toBeUndefined();
    expect(localToIso('13/12/2026', '09:00')).toBeUndefined();
  });
});

describe('formatação do compromisso', () => {
  it('mostra dia, mês e hora local', () => {
    expect(formatWhen(new Date(2026, 0, 5, 9, 7).toISOString())).toBe('05/01 09:07');
  });
});
