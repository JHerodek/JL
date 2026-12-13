import { daysTogether, daysUntil, nextAnnualOccurrence, type DatesResponse } from '@lj/shared';

/** Uma data especial com a próxima ocorrência e quantos dias faltam. */
export interface UpcomingDate {
  id: string;
  label: string;
  nextDate: string;
  daysUntil: number;
}

export interface DailyDatesView {
  /** Dias desde o início, ou undefined se o dia de início ainda não foi definido. */
  daysTogether: number | undefined;
  /** Datas especiais, da mais próxima para a mais distante. */
  upcoming: UpcomingDate[];
}

/** Data de hoje no fuso do aparelho, no formato AAAA-MM-DD. */
export function todayIso(now: Date = new Date()): string {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/** Monta o que a tela de dia a dia mostra, a partir das datas do casal e de hoje. */
export function buildDailyDatesView(dates: DatesResponse, today: string): DailyDatesView {
  const upcoming = dates.specialDates
    .map((item) => {
      const nextDate = nextAnnualOccurrence(item.date, today);
      return {
        id: item.id,
        label: item.label,
        nextDate,
        daysUntil: daysUntil(today, nextDate),
      };
    })
    .sort((a, b) => a.daysUntil - b.daysUntil || a.label.localeCompare(b.label));

  return {
    daysTogether: dates.startedOn ? daysTogether(dates.startedOn, today) : undefined,
    upcoming,
  };
}
