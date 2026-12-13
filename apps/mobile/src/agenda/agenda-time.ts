/**
 * Junta a data (AAAA-MM-DD) e a hora (HH:MM) digitadas, no fuso do aparelho, e devolve o horário
 * em UTC (ISO 8601). Devolve undefined se a data ou a hora não existem.
 */
export function localToIso(date: string, time: string): string | undefined {
  const dateMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  const timeMatch = /^(\d{2}):(\d{2})$/.exec(time);
  if (!dateMatch || !timeMatch) {
    return undefined;
  }
  const [year, month, day] = [Number(dateMatch[1]), Number(dateMatch[2]), Number(dateMatch[3])];
  const [hour, minute] = [Number(timeMatch[1]), Number(timeMatch[2])];
  if (hour > 23 || minute > 59) {
    return undefined;
  }
  const local = new Date(year, month - 1, day, hour, minute);
  // Rejeita datas que o JavaScript corrige sozinho (30/fev vira 1/mar).
  if (local.getFullYear() !== year || local.getMonth() !== month - 1 || local.getDate() !== day) {
    return undefined;
  }
  return local.toISOString();
}

/** Data e hora de um horário ISO, no formato do aparelho (DD/MM HH:MM), sem depender de Intl. */
export function formatWhen(iso: string): string {
  const date = new Date(iso);
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${pad(date.getDate())}/${pad(date.getMonth() + 1)} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}
