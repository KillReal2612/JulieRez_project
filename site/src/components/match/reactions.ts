// Реакции на выбор — таблица из ТЗ Юли «Доработки сайт (мэтч снег и ютм)», тексты 1 в 1.
// Карточка «no» (0 %, красная): правильный ответ — «Не мэтч»; «yes» (96 %, зелёная) — «Мэтч».

export type Dir = 'left' | 'right';
export type CardKey = 'no' | 'yes';

/** heart: filled — полное сердце, outline — контур, broken — разбитое */
export interface Reaction {
  title: string;
  text: string;
  heart: 'filled' | 'outline' | 'broken';
  tone: 'sage' | 'wine' | 'sand';
}

export const REACTIONS: Record<CardKey, Record<Dir, Reaction>> = {
  no: {
    left: { title: 'Фух, совпали!', text: ':)', heart: 'outline', tone: 'sage' },
    right: { title: 'Ой-ой…', text: 'Как говорится, дело не в тебе, а во мне:)', heart: 'broken', tone: 'wine' },
  },
  yes: {
    left: { title: 'Эх, не судьба…', text: 'А я уже мысленно открыла вашу Метрику :)', heart: 'outline', tone: 'sand' },
    right: { title: 'Вау, мэтч!', text: 'У нас много общего. Уже хочется покопаться в ваших цифрах :)', heart: 'filled', tone: 'sage' },
  },
};

export const CHOICE_LABEL: Record<Dir, string> = { left: 'Не мэтч', right: 'Мэтч' };
export const EXPECTED: Record<CardKey, Dir> = { no: 'left', yes: 'right' };

/** Итог знакомства после двух карточек: сколько ответов совпало с анкетами. */
export function summary(matches: number, total: number): string {
  return `Итог знакомства: совпали ${matches} из ${total}`;
}
