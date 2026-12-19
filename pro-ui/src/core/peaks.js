// What a wave is drawn from. It takes `"0,.4,.2"` (0 to 1), `"4 10 60 …"` (0 to 100), an
// array of numbers from 0 to 1, or `{ min, max, rate }` with as many pairs a second. `mean`,
// as long as `max`, says how loud it is on average, and is drawn full inside the peaks.
export function peaks(data) {
  if (!data) return null;
  if (typeof data === 'string') { const max = data.trim().split(/[\s,]+/).map((n) => Number(n) / (data.includes(',') ? 1 : 100)).filter((n) => !Number.isNaN(n)); return max.length ? { min: null, max, rate: null } : null; }
  if (data.max) return { min: data.min ?? null, max: data.max, mean: data.mean ?? null, rate: data.rate ?? null };
  return { min: null, max: data, rate: null };
}
// The part between `from` and `to`, each from 0 to 1 of the whole, one column for
// every two pixels, each as high as the highest it covers: a click is never lost,
// however far out the view is. `look` is 'fill', 'bars', or 'line' for its outline alone.
export function drawPeaks(ctx, p, how = {}) {
  const { from = 0, to = 1, x = 0, y = 0, w, h, gain = 1, look = 'fill', gap = 1 } = how;
  if (!p || w <= 0) return;
  if (p.mean && look !== 'line') { const full = ctx.globalAlpha; ctx.globalAlpha = full / 2; drawPeaks(ctx, { ...p, mean: null }, how); ctx.globalAlpha = full; drawPeaks(ctx, { min: null, max: p.mean }, how); return; }
  const n = p.max.length, step = look === 'bars' ? 2 + gap : 2, mid = y + h / 2, tops = [], feet = [];
  const level = typeof gain === 'function' ? gain : () => gain;
  for (let px = 0; px < w; px += step) {
    const a = (from + (to - from) * px / w) * n, b = (from + (to - from) * Math.min(w, px + step) / w) * n;
    let hi = 0, lo = 0;
    if (b > 0 && a < n) for (let i = Math.max(0, Math.floor(a)); i < Math.min(n, Math.max(Math.ceil(b), Math.floor(a) + 1)); i += 1) { hi = Math.max(hi, p.max[i]); lo = p.min ? Math.min(lo, p.min[i]) : -hi; }
    const g = level(px / w);
    tops.push(mid - Math.min(1, hi * g) * h / 2); feet.push(mid - Math.max(-1, lo * g) * h / 2);
  }
  ctx.beginPath();
  if (look === 'bars') tops.forEach((t, i) => ctx.rect(x + i * step, Math.min(t, mid - 0.5), 2, Math.max(1, feet[i] - t)));
  else if (look === 'line') { for (const side of [tops, feet]) side.forEach((t, i) => ctx[i ? 'lineTo' : 'moveTo'](x + i * step, t)); ctx.stroke(); return; } else {
    ctx.moveTo(x, mid);
    tops.forEach((t, i) => ctx.lineTo(x + Math.min(w, i * step), Math.min(t, mid - 0.4)));
    ctx.lineTo(x + w, Math.min(tops.at(-1), mid - 0.4)); ctx.lineTo(x + w, Math.max(feet.at(-1), mid + 0.4));
    for (let i = feet.length - 1; i >= 0; i -= 1) ctx.lineTo(x + Math.min(w, i * step), Math.max(feet[i], mid + 0.4));
    ctx.closePath();
  }
  ctx.fill();
}
