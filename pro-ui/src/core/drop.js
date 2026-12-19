// Something carried from one element to another: a device to another place, a
// sound from a list onto the timeline, a file from the desktop onto a field. What
// it is rides beside the pointer, every place that takes it says so, and what will
// happen is said before it is let go. Escape puts it back.
import { drag, MAC } from './gesture.js';
import { dress } from './dress.js';
import { seen } from './float.js';
import { edgeScroll, scrollerOf } from './scroll.js';
import { icon } from './icons.js';
import { esc, setHtml, during } from './element.js';
import { tell } from './text.js';
import { shared } from './shared.js';
import { deepest, up } from './tree.js';

const zones = shared('zones', () => new Map());
let chip = null, kept = null, held = false;
// Whether something is on its way from one place to another now. A knob that is turned is not, nor is a finger that scrolls.
export const carrying = () => held;
const takes = (zone, kind) => zone.accepts.split(/\s+/).some((a) => a === kind || a === '*' || (kind.startsWith('file:') && a.startsWith('file:') && (a === 'file:*' || kind.startsWith(a.replace('*', '')) || kind === 'file:')));

function show(x, y, { text, icon: sign, picture, refused, copy, touch, lands, from }) {
  if (!chip?.isConnected) { const home = document.createElement('div'); home.style.display = 'contents'; chip = document.createElement('div'); chip.popover = 'manual'; home.append(chip); document.body.append(home); }
  if (!chip.matches(':popover-open')) dress(chip.parentNode, from ?? deepest(x, y));
  chip.style.cssText = `forced-color-adjust:none;position:fixed;inset:auto;margin:0;border:0;display:flex;align-items:center;gap:6px;max-width:260px;min-height:calc(24px*var(--pro-scale));padding:${picture ? '4px' : 0} 8px;pointer-events:none;border-radius:var(--pro-radius);background:var(--pro-raised);color:${refused ? 'var(--pro-danger)' : 'var(--pro-text)'};box-shadow:var(--pro-shadow);font:var(--pro-text-size)/1 var(--pro-font);white-space:nowrap`;
  setHtml(chip, `${picture ? `<img src="${esc(picture)}" alt="" data-css="height:36px;max-width:64px;object-fit:cover;border-radius:2px">` : ''}${picture && !refused && !copy ? '' : icon(refused ? 'close' : copy ? 'plus' : sign)}<span data-css="overflow:hidden;text-overflow:ellipsis">${esc(refused || lands || text)}</span>`); chip.querySelector('svg')?.style.setProperty('width', '16px');
  if (!chip.matches(':popover-open')) chip.showPopover();
  const w = chip.offsetWidth, h = chip.offsetHeight, s = seen(chip);
  chip.style.left = `${Math.max(s.left + 4, Math.min(s.right - w - 4, touch ? x - w / 2 : x + 12))}px`;
  chip.style.top = `${Math.max(s.top + 4, Math.min(s.bottom - h - 4, touch ? y - h - 40 : y + 12))}px`;
}
// Its own `display` is stronger than the browser's for a closed one.
const hide = () => { if (chip?.matches(':popover-open')) { chip.hidePopover(); chip.style.display = 'none'; } };
const mark = (kind, over) => { for (const [el, z] of zones) { const is = el === over ? 'over' : kind && el.isConnected && takes(z, kind) ? 'can' : null; if (is) el.dataset.proDrop = is; else delete el.dataset.proDrop; } };
const find = (kind, x, y) => { for (const n of up(deepest(x, y))) { const z = zones.get(n); if (z && takes(z, kind)) return z; } return null; };

// `data(g)` says what is taken: { kind, items, text, icon, picture, size } or null. With no
// `data`, anything inside that is marked `data-pro-drag="kind"` can be carried.
// `for`, or what it gives, is whose hand it is. `click` is told of what was pressed and not carried.
export function carry(el, { data, start, end, click, swipe = 'both', for: whose } = {}) {
  const marked = (g) => { const n = g.path.find((x) => x.nodeType === 1 && x.dataset?.proDrag !== undefined); return n && { kind: n.dataset.proDrag, items: [n.dataset.proValue ?? n.value ?? n.textContent.trim()], text: n.dataset.proText ?? n.textContent.trim(), icon: n.dataset.proIcon ?? '', from: n }; };
  const read = data ?? marked;
  let d = null, zone = null, edge = null, scroller = null, lifted = false, rested = '', who = null, hand = null;
  const lift = () => { lifted = held = true; (d.from ?? el).style.opacity = '.45'; mark(d.kind); who = typeof whose === 'function' ? whose() : whose; who?.take(); start?.(d); };
  const drop = (how) => {
    hide(); edge?.stop(); edge = scroller = null; mark();
    if (d) (d.from ?? el).style.opacity = rested;
    if (zone) zone.leave?.(d);
    if (lifted) end?.(d, how);
    lifted = held = false; zone = null;
  };
  // The place under the hand, which is another one too when an edge scrolls and the hand is still.
  const look = () => {
    const { x, y, touch } = hand, now = find(d.kind, x, y);
    if (now !== zone) { zone?.leave?.(d); zone = now; mark(d.kind, now?.el); }
    const says = zone?.over?.(d) ?? {};
    d.refused = says.refused;
    show(x, y, { ...d, from: d.from ?? el, lands: says.text, refused: says.refused, touch });
  };
  drag(el, {
    slop: 4, swipe,
    start: (g) => { d = read(g); if (!d) return false; rested = (d.from ?? el).style.opacity; return undefined; },
    taken: (g) => { if (!lifted) lift(); show(g.x, g.y, { ...d, from: d.from ?? el, touch: g.touch }); },
    move: (g) => {
      if (!lifted) lift();
      hand = g; Object.assign(d, { x: g.x, y: g.y, copy: g.copy, free: g.free });
      const s = scrollerOf(deepest(g.x, g.y));
      if (s !== scroller) { edge?.stop(); scroller = s; edge = s && edgeScroll(s, { moved: look }); }
      edge?.move(g.x, g.y); look();
    },
    end: () => { const z = zone, it = d; if (z && !it.refused) { zone = null; drop('placed'); z.put(it); } else drop('back'); who?.leave(); },
    cancel: () => { drop('back'); who?.leave(); }, click: (g) => { const it = d; drop('back'); who?.leave(); click?.(it, g); },
  });
  // Without dragging: copy it here, paste it there.
  el.addEventListener('keydown', (e) => {
    if (!(MAC ? e.metaKey : e.ctrlKey) || e.shiftKey || e.key.toLowerCase() !== 'c' || String(getSelection())) return;
    const it = read({ path: e.composedPath(), event: e, x0: 0, y0: 0 });
    if (it) { kept = it; e.preventDefault(); e.stopPropagation(); tell(`${it.text} copied`); }
  });
}

// `accepts` names the kinds: "device sound file:audio/*". `over(d)` answers
// { text } with what will happen, or { refused: 'why' }. With `text: null` the place says it
// itself, and nothing stands beside a file. `place(d)` does it.
export function dropZone(el, { accepts = '*', over, leave, place }) {
  const zone = { el, accepts, over, leave, put: (d) => { leave?.(d); const more = place?.(d); el.dispatchEvent(new CustomEvent('place', { bubbles: true, composed: true, detail: { ...d, ...more } })); if (d.text) tell(`${d.text} placed`); } };
  el.addEventListener('keydown', (e) => {
    if (!kept || !(MAC ? e.metaKey : e.ctrlKey) || e.key.toLowerCase() !== 'v' || !takes(zone, kept.kind) || e.composedPath()[0].matches?.('input, textarea')) return;
    const d = { ...kept, copy: true, pasted: true };
    if (over?.(d)?.refused) return;
    e.preventDefault(); e.stopPropagation(); zone.put(d);
  });
  // Files take the same road, by the browser's own events.
  const files = (e) => { const it = [...(e.dataTransfer?.items ?? [])].filter((i) => i.kind === 'file'); return it.length && it.some((i) => takes(zone, `file:${i.type}`)) ? { kind: `file:${it[0].type}`, items: [], files: [...e.dataTransfer.files], text: it.length > 1 ? `${it.length} files` : 'File', icon: 'file', x: e.clientX, y: e.clientY, copy: true } : null; };
  let inside = 0;
  el.addEventListener('dragenter', (e) => { if (files(e)) { inside += 1; e.preventDefault(); } });
  el.addEventListener('dragover', (e) => {
    const d = files(e);
    if (!d || e.defaultPrevented) return;
    const says = over?.(d) ?? {};
    e.preventDefault(); e.dataTransfer.dropEffect = says.refused ? 'none' : 'copy';
    mark(d.kind, el); if (says.text === null && !says.refused) hide(); else show(e.clientX, e.clientY, { ...d, lands: says.text, refused: says.refused });
  });
  const out = () => { inside = 0; hide(); mark(); leave?.({}); };
  el.addEventListener('dragleave', () => { inside -= 1; if (inside <= 0) out(); });
  el.addEventListener('drop', (e) => { const d = files(e); if (!d || e.defaultPrevented) return; e.preventDefault(); out(); if (!over?.(d)?.refused) zone.put(d); });
  return during(el, () => { zones.set(el, zone); return () => zones.delete(el); });
}
