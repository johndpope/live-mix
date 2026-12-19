// The words a thing is found by: without the small ones, without their endings, so that
// cut, cuts and cutting are one, and with no accents on them.
export const NOISE = new Set('a an and are as at be by can do does for from go have how i in into is it its me my of on one or so that the their them then there this to too up what when where which who with you your'.split(' '));
export const bare = (text) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
export function stem(word) {
  let w = word;
  if (w.length > 5 && w.endsWith('ing')) w = w.slice(0, -3); else if (w.length > 4 && w.endsWith('ed')) w = w.slice(0, -2); else if (w.length > 3 && /[^s]s$/.test(w)) w = w.slice(0, -1);
  if (w.length > 3 && w.endsWith('e')) w = w.slice(0, -1);
  return w.replace(/([^aeiou\d])\1$/, '$1');
}
export const stems = (text) => bare(text).filter((w) => !NOISE.has(w)).map(stem);
