// A drawing that is sharp on every screen, in the colours of the scheme it
// stands in, and drawn again when either changes.
import { onFrame } from './clock.js';
import { during } from './element.js';

const all = new Set();
let watch = null;
// On a screen that is sharper, or a window that is zoomed, every picture is drawn anew.
const sharper = () => matchMedia(`(resolution: ${devicePixelRatio}dppx)`).addEventListener('change', () => { for (const c of all) c.redraw(); sharper(); }, { once: true });
const tokens = (css) => (css?.match(/(^|;)\s*--pro-[^:;]+:[^;]*/g) ?? []).join();
const strengths = { ground: 0.1, grid: 0.16, fill: 0.18, rule: 0.34, words: 0.85 };
export { strengths };

// The colours of a picture that is off: what has a hue is grey, and the ground, the rules and the words are as they were.
export const greyed = (colour) => (name, or) => colour(/^(ground|panel|raised|sunken|field|line|edge|muted|text|off)$/.test(name) ? name : 'off', or);

// `draw(ctx, { w, h, colour, now })` in CSS pixels. `colour('accent')` is
// `--pro-accent` where the canvas stands, and `colour('grid', 'edge')` the second where
// nobody set the first. It takes a colour as CSS writes it too, so `colour(tint(3))` is
// one of the eight. `live` draws it on every frame.
export function canvas(host, { draw, live = false } = {}) {
  const el = document.createElement('canvas'), ctx = el.getContext('2d');
  el.style.cssText = 'display:block;width:100%;height:100%';
  el.setAttribute('aria-hidden', 'true');
  let style = null, known = {}, queued = false, off = null, fresh = false;
  const colour = (name, or) => (known[name] ??= (style ??= getComputedStyle(host)).getPropertyValue(/^var\((--[\w-]+)\)$/.exec(name)?.[1] ?? `--pro-${name}`).trim() || (or ? colour(or) : CSS.supports('color', name) ? name : '#888'));
  const now = (at = performance.now(), w = el.clientWidth, h = el.clientHeight) => {
    const dpr = devicePixelRatio || 1;
    queued = false; fresh = w > 0 && h > 0;
    if (!fresh) return;
    if (el.width !== Math.round(w * dpr) || el.height !== Math.round(h * dpr)) { el.width = Math.round(w * dpr); el.height = Math.round(h * dpr); }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    draw(ctx, { w, h, colour, now: at });
  };
  const it = {
    el,
    redraw() { if (!queued) { queued = true; requestAnimationFrame(() => queued && now()); } },
    // At once, by whoever knows how large it is, so a picture goes along with what it is of.
    drawn(w, h) { now(performance.now(), w, h); },
    recolour() { known = {}; style = null; it.redraw(); },
    live(on) { if (on && !off) off = onFrame(el, (at) => now(at)); else if (!on && off) { off(); off = null; } },
  };
  new ResizeObserver(() => { const dpr = devicePixelRatio || 1; if (!fresh || Math.abs(el.width - el.clientWidth * dpr) > dpr || Math.abs(el.height - el.clientHeight * dpr) > dpr) it.redraw(); }).observe(el);
  it.off = during(host, () => { all.add(it); it.recolour(); return () => all.delete(it); });
  // A style that says the same tokens as before is something that moved, and a drag has many of those.
  if (!watch) sharper();
  watch ??= new MutationObserver((list) => { if (list.every((m) => m.attributeName === 'style' && tokens(m.oldValue) === tokens(m.target.getAttribute('style')))) return; for (const c of all) c.recolour(); });
  watch.observe(document, { subtree: true, attributes: true, attributeOldValue: true, attributeFilter: ['data-pro-scheme', 'data-pro-size', 'data-off', 'style'] });
  it.live(live);
  return it;
}
