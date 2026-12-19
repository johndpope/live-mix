// Finds by words, in any order: "lo cut" finds "Low cut" and "Cut low". A name that
// begins with it comes first, then a word that does, then letters inside, then
// letters that are only in that order.
import { esc } from './element.js';

export function rank(items, words, text = (i) => String(i), more = () => '') {
  const want = words.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (!want.length) return items.map((item) => ({ item, score: 1, html: esc(text(item)) }));
  return items.map((item, i) => {
    const name = text(item), low = name.toLowerCase(), extra = more(item).toLowerCase(), hit = new Set();
    let score = 0, last = -1;
    for (const w of want) {
      const at = [...low.matchAll(new RegExp(w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g'))].map((m) => m.index);
      const start = at.find((k) => k === 0 || /[^\p{L}\p{N}]/u.test(low[k - 1])), k = start ?? at[0];
      if (k !== undefined) { score += (k === 0 ? 100 : start !== undefined ? 60 : 30) + (k > last ? 4 : 0); last = k; for (let j = 0; j < w.length; j += 1) hit.add(k + j); continue; }
      if (extra.includes(w)) { score += 12; continue; }
      let j = 0; const found = [];
      for (let c = 0; c < low.length && j < w.length; c += 1) if (low[c] === w[j]) { found.push(c); j += 1; }
      if (j < w.length || w.length < 2) return null;
      score += 5; found.forEach((c) => hit.add(c));
    }
    const html = [...name].map((c, k) => (hit.has(k) ? `<mark>${esc(c)}</mark>` : esc(c))).join('').replaceAll('</mark><mark>', '');
    return { item, html, score: score / want.length - name.length / 100, i };
  }).filter(Boolean).sort((a, b) => b.score - a.score || a.i - b.i);
}
