import { z } from 'zod';

/** Datas do casal (F6-T01). Todas no formato ISO `AAAA-MM-DD`, sem horário nem fuso. */

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;
const MS_PER_DAY = 86_400_000;

/** Data de calendário válida (rejeita, por exemplo, 2026-02-30). */
export function isValidIsoDate(value: string): boolean {
  const match = ISO_DATE.exec(value);
  if (!match) {
    return false;
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
  );
}

export const isoDateSchema = z.string().refine(isValidIsoDate, 'Data inválida (use AAAA-MM-DD).');

export const startDateRequestSchema = z.object({ startedOn: isoDateSchema }).strict();

export const specialDateRequestSchema = z
  .object({
    label: z.string().trim().min(1).max(60),
    date: isoDateSchema,
  })
  .strict();

export const specialDateSchema = z
  .object({
    id: z.string().min(1),
    label: z.string(),
    date: isoDateSchema,
  })
  .strict();

export const datesResponseSchema = z
  .object({
    startedOn: isoDateSchema.nullable(),
    specialDates: z.array(specialDateSchema),
  })
  .strict();

export type StartDateRequest = z.infer<typeof startDateRequestSchema>;
export type SpecialDateRequest = z.infer<typeof specialDateRequestSchema>;
export type SpecialDate = z.infer<typeof specialDateSchema>;
export type DatesResponse = z.infer<typeof datesResponseSchema>;

function utcMs(iso: string): number {
  const [year, month, day] = iso.split('-').map(Number);
  return Date.UTC(year ?? 0, (month ?? 1) - 1, day ?? 1);
}

/** Dias desde o início: 0 no dia do início. Negativo se o início ainda não chegou. */
export function daysTogether(startedOn: string, today: string): number {
  return Math.round((utcMs(today) - utcMs(startedOn)) / MS_PER_DAY);
}

/** Dias até uma data futura (0 se é hoje). */
export function daysUntil(today: string, target: string): number {
  return Math.round((utcMs(target) - utcMs(today)) / MS_PER_DAY);
}

function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

function occurrenceIn(year: number, date: string): string {
  const month = Number(date.slice(5, 7));
  const day = Number(date.slice(8, 10));
  // 29/fev em ano sem 29 cai em 1/mar (convenção do app para datas anuais).
  if (month === 2 && day === 29 && !isLeapYear(year)) {
    return `${year}-03-01`;
  }
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

/**
 * Próxima ocorrência anual da data, a partir de hoje (inclusive). Ex.: 13/12 em 2026 com hoje
 * 13/12/2026 dá 13/12/2026; depois de hoje, dá 13/12/2027.
 */
export function nextAnnualOccurrence(date: string, today: string): string {
  const todayYear = Number(today.slice(0, 4));
  const thisYear = occurrenceIn(todayYear, date);
  return thisYear >= today ? thisYear : occurrenceIn(todayYear + 1, date);
}
