import { Pipe, PipeTransform } from '@angular/core';

/**
 * Время в админке — московское (решение 2026-12-18), на любом устройстве одинаковое.
 * day «17 дек», time «13:42», seconds «13:35:36», short «17 дек 2026 · 13:42», long «17 декабря 2026 · 13:42», note «17 декабря · 14:10».
 */
type Format = 'day' | 'time' | 'seconds' | 'short' | 'long' | 'note';
const zone = 'Europe/Moscow';
const fmt = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('ru-RU', { timeZone: zone, ...o });
const F = {
  day: fmt({ day: 'numeric', month: 'short' }),
  dayLong: fmt({ day: 'numeric', month: 'long' }),
  year: fmt({ year: 'numeric' }),
  time: fmt({ hour: '2-digit', minute: '2-digit' }),
  seconds: fmt({ hour: '2-digit', minute: '2-digit', second: '2-digit' }),
};

export function msk(value: string | null | undefined, format: Format): string {
  if (!value) return '—';
  const d = new Date(value);
  const day = F.day.format(d).replace('.', '');
  switch (format) {
    case 'day': return day;
    case 'time': return F.time.format(d);
    case 'seconds': return F.seconds.format(d);
    case 'short': return `${day} ${F.year.format(d)} · ${F.time.format(d)}`;
    case 'long': return `${F.dayLong.format(d)} ${F.year.format(d)} · ${F.time.format(d)}`;
    case 'note': return `${F.dayLong.format(d)} · ${F.time.format(d)}`;
  }
}

@Pipe({ name: 'msk' })
export class MskPipe implements PipeTransform {
  transform(value: string | null | undefined, format: Format): string {
    return msk(value, format);
  }
}

const INPUT = new Intl.DateTimeFormat('sv-SE', {
  timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit',
});
/** Значение поля datetime-local в московском времени: «2026-12-18T14:05». Без аргумента — сейчас. */
export function mskInput(value?: string | null): string {
  return INPUT.format(value ? new Date(value) : new Date()).replace(' ', 'T');
}
