import { buildDailyDatesView, todayIso } from './daily-dates';

describe('dia a dia: contador e datas especiais', () => {
  it('sem dia de início, o contador fica indefinido e a lista segue', () => {
    const view = buildDailyDatesView({ startedOn: null, specialDates: [] }, '2026-12-13');
    expect(view).toEqual({ daysTogether: undefined, upcoming: [] });
  });

  it('conta os dias juntos desde o início', () => {
    const view = buildDailyDatesView({ startedOn: '2024-12-13', specialDates: [] }, '2026-12-13');
    expect(view.daysTogether).toBe(730);
  });

  it('ordena as datas especiais pela próxima ocorrência, com a contagem regressiva', () => {
    const view = buildDailyDatesView(
      {
        startedOn: null,
        specialDates: [
          { id: 'a', label: 'Aniversário', date: '1990-06-01' },
          { id: 'b', label: 'Hoje faz anos', date: '1995-12-13' },
          { id: 'c', label: 'Primeiro encontro', date: '2019-12-20' },
        ],
      },
      '2026-12-13',
    );

    expect(view.upcoming).toEqual([
      { id: 'b', label: 'Hoje faz anos', nextDate: '2026-12-13', daysUntil: 0 },
      { id: 'c', label: 'Primeiro encontro', nextDate: '2026-12-20', daysUntil: 7 },
      { id: 'a', label: 'Aniversário', nextDate: '2027-06-01', daysUntil: 170 },
    ]);
  });

  it('data de 29/fev de ano bissexto aparece em 1/mar num ano comum', () => {
    const view = buildDailyDatesView(
      { startedOn: null, specialDates: [{ id: 'x', label: 'Bissexto', date: '2024-02-29' }] },
      '2026-01-10',
    );
    expect(view.upcoming[0]?.nextDate).toBe('2026-03-01');
  });

  it('todayIso usa a data local no formato AAAA-MM-DD', () => {
    expect(todayIso(new Date(2026, 11, 3, 23, 59))).toBe('2026-12-03');
  });
});
