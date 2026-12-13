import { describe, expect, it } from 'vitest';

import {
  daysTogether,
  daysUntil,
  isValidIsoDate,
  nextAnnualOccurrence,
  specialDateRequestSchema,
} from './dates.js';

describe('datas do casal', () => {
  it('rejeita datas que não existem e formatos errados', () => {
    expect(isValidIsoDate('2026-02-30')).toBe(false);
    expect(isValidIsoDate('2026-13-01')).toBe(false);
    expect(isValidIsoDate('13/12/2026')).toBe(false);
    expect(isValidIsoDate('2028-02-29')).toBe(true);
    expect(isValidIsoDate('2026-02-29')).toBe(false);
  });

  it('dias juntos: 0 no dia do início e contagem correta depois, atravessando anos', () => {
    expect(daysTogether('2024-12-13', '2024-12-13')).toBe(0);
    expect(daysTogether('2024-12-13', '2024-12-14')).toBe(1);
    // Entre 13/12/2024 e 13/12/2025 não há 29/fev (2025 não é bissexto): são 365 dias.
    expect(daysTogether('2024-12-13', '2025-12-13')).toBe(365);
    expect(daysTogether('2024-02-28', '2024-03-01')).toBe(2);
  });

  it('dias até uma data: negativo não se aplica, 0 é hoje', () => {
    expect(daysUntil('2026-12-13', '2026-12-13')).toBe(0);
    expect(daysUntil('2026-12-13', '2026-12-20')).toBe(7);
  });

  it('próxima ocorrência anual: hoje conta, passado vai para o ano seguinte', () => {
    expect(nextAnnualOccurrence('2020-12-13', '2026-12-13')).toBe('2026-12-13');
    expect(nextAnnualOccurrence('2020-06-01', '2026-12-13')).toBe('2027-06-01');
    expect(nextAnnualOccurrence('2020-12-31', '2026-01-01')).toBe('2026-12-31');
  });

  it('29 de fevereiro: em ano bissexto cai no dia 29; em ano comum cai em 1º de março', () => {
    expect(nextAnnualOccurrence('2024-02-29', '2028-01-10')).toBe('2028-02-29');
    expect(nextAnnualOccurrence('2024-02-29', '2026-01-10')).toBe('2026-03-01');
    expect(nextAnnualOccurrence('2024-02-29', '2026-03-02')).toBe('2027-03-01');
  });

  it('esquema de data especial exige rótulo e data válidos', () => {
    expect(
      specialDateRequestSchema.safeParse({ label: 'Nosso primeiro encontro', date: '2019-05-10' })
        .success,
    ).toBe(true);
    expect(specialDateRequestSchema.safeParse({ label: '   ', date: '2019-05-10' }).success).toBe(
      false,
    );
    expect(specialDateRequestSchema.safeParse({ label: 'x', date: '2019-02-30' }).success).toBe(
      false,
    );
  });
});
