/** «1 пост», «3 поста», «14 постов»: plural(n, ['пост', 'поста', 'постов']) */
export function plural(n: number, [one, few, many]: readonly [string, string, string]) {
  const d = n % 10, h = n % 100;
  return `${n} ${d === 1 && h !== 11 ? one : d >= 2 && d <= 4 && (h < 12 || h > 14) ? few : many}`;
}
