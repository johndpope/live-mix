// What the numbers of a picture are: how light it is, and which colours it has.
import { ProElement, sheet, esc } from '../core/element.js';
import { wheel, FINE } from '../core/gesture.js';
import { canvas } from '../core/canvas.js';
import { beside } from '../core/tree.js';
import { clamp } from '../core/value.js';
import { readout } from '../core/readout.js';
import './press.js';

const W = 256, H = 144; // What is left of a picture before it is counted.
const NAMES = { waveform: 'Waveform', parade: 'Parade', histogram: 'Histogram', vectorscope: 'Vectorscope' };
// Red, green and blue are what is measured, so they are the same in every scheme.
const RGB = [[255, 92, 92], [92, 255, 130], [110, 140, 255]], ink = (i, a = 1) => `rgb(${RGB[i].join(' ')} / ${a})`;
const CUT = 1.5; // Of 255: a level this near to an end is cut.
const light = (r, g, b) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
// Where a colour stands in the vectorscope, from −.5 to .5 both ways.
const chroma = (r, g, b) => { const y = light(r, g, b); return [(b - y) / 1.8556 / 255, (r - y) / 1.5748 / 255]; };
const REACH = 0.6; // How much of that is in view, so that the names have room.
const TARGETS = [['R', 255, 0, 0], ['Yl', 255, 255, 0], ['G', 0, 255, 0], ['Cy', 0, 255, 255], ['B', 0, 0, 255], ['Mg', 255, 0, 255]];
const SKIN = 123 * Math.PI / 180; // Skin of every tone lies along this line.

const paper = () => { const c = typeof OffscreenCanvas === 'undefined' ? Object.assign(document.createElement('canvas'), { width: W, height: H }) : new OffscreenCanvas(W, H), ctx = c.getContext('2d', { willReadFrequently: true }); ctx.imageSmoothingEnabled = false; return ctx; };

// One sample for all the scopes of one source. A video tells of each new frame, so
// nothing is asked while it stands still; a canvas tells nothing, so its app does.
const samples = new WeakMap();
class Sample {
  constructor(source) {
    this.source = source; this.hosts = new Set(); this.last = -1e9; this.reads = 0; this.fresh = true;
    this.heard = () => { this.fresh = true; this.soon(); };
  }
  add(host) {
    if (!this.hosts.size) this.listen(true);
    this.hosts.add(host); this.soon();
  }
  drop(host) { this.hosts.delete(host); if (!this.hosts.size) { this.listen(false); clearTimeout(this.timer); this.timer = 0; } }
  listen(on) {
    const s = this.source;
    for (const t of ['loadeddata', 'seeked', 'timeupdate', 'load']) s[on ? 'addEventListener' : 'removeEventListener'](t, this.heard);
    this.watch?.cancel(); this.watch = null;
    if (on && s.requestVideoFrameCallback) { let id = 0; const next = () => { id = s.requestVideoFrameCallback(() => { this.heard(); next(); }); }; next(); this.watch = { cancel: () => s.cancelVideoFrameCallback(id) }; }
  }
  // Not more often than the quickest of them asks for, and only while one is seen.
  soon() {
    const seen = [...this.hosts].filter((h) => h.seen);
    if (this.timer || this.refused || document.hidden || !seen.length || !(this.fresh || seen.some((h) => h.live))) return;
    this.timer = setTimeout(() => { this.timer = 0; this.read(); this.soon(); }, Math.max(0, this.last + 1000 / Math.max(...seen.map((h) => h.rate)) - performance.now()));
  }
  read() {
    const s = this.source;
    if (![...this.hosts].some((h) => h.seen) || document.hidden) return;
    // What has no picture yet tells when it has.
    this.last = performance.now(); this.fresh = false; if ((s.videoWidth ?? s.naturalWidth ?? s.width) === 0 || (s.readyState !== undefined && s.readyState < 2)) return;
    this.reads += 1; this.ctx ??= paper();
    try { this.ctx.drawImage(s, 0, 0, W, H); this.data = this.ctx.getImageData(0, 0, W, H).data; } catch { this.refused = true; this.data = null; }
    for (const h of this.hosts) if (h.seen) h.counts(); else h.waits = true;
  }
}
const sampleOf = (source) => { if (!samples.has(source)) samples.set(source, new Sample(source)); return samples.get(source); };
if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => { for (const h of all) h.sample?.soon?.(); });
const all = new Set();

export class ProScopes extends ProElement {
  static focuses = true;
  static props = { kind: 'waveform', kinds: '', for: '', rate: 15, label: '', gain: 1, live: false, region: '', disabled: false, why: '' };
  static says = 'Measures a picture: how light it is and which colours it has.';
  static help = {
    mouse: [['Point', 'Reads the level there'], ['Wheel, once it has the focus', 'Brightens the trace'], ['↑ ↓', 'The same'], ['Double-click', 'Puts the brightness back']],
    finger: [['Press', 'Reads the level there'], ['Double-tap', 'Puts the brightness back']],
  };
  static css = sheet(`
    :host { position: relative; display: flex; flex-direction: column; height: 180u; background: var(--pro-stage); border-radius: var(--pro-radius); overflow: hidden; touch-action: pan-y; }
    .head { flex: none; display: flex; align-items: center; justify-content: space-between; gap: var(--pro-space); padding: var(--pro-gap); color: var(--pro-over); } .head pro-select { width: 120u; min-width: 0; --pro-raised: color-mix(in srgb, var(--pro-over) 14%, var(--pro-stage)); --pro-text: var(--pro-over); --pro-edge: color-mix(in srgb, var(--pro-over) 45%, var(--pro-stage)); --pro-muted: color-mix(in srgb, var(--pro-over) 75%, var(--pro-stage)); } .head .number { font-size: var(--pro-hint-size); opacity: .8; }
    /* The number alone takes no room, or the whole scope would jump at the first turn of the wheel. */ .head.lone { position: absolute; z-index: 1; left: calc(var(--pro-hint-size) * 2.6 + 4px); top: calc(var(--pro-hint-size) * 1.8 + 4px); padding: 0 4u; pointer-events: none; background: color-mix(in srgb, var(--pro-stage) 80%, transparent); } .head.lone.round { left: 4u; top: 4u; }
    .view { position: relative; flex: 1; min-height: 0; } .view:focus-visible { outline-offset: -2px; outline-color: var(--pro-over); } .view canvas { position: absolute; inset: 0; }
    .word { position: absolute; inset: 0; display: grid; place-content: center; padding: 0 var(--pro-space); text-align: center; color: var(--pro-over); font-size: var(--pro-label-size); } .word span { padding: 0 var(--pro-gap); background: var(--pro-stage); }
    .hint { position: absolute; visibility: hidden; font: var(--pro-hint-size) var(--pro-figures); }
    :host([disabled]) .view canvas { opacity: .5; }
  `);
  // A pixel of the picture, { x, y } in percent of it, that is marked in the scope.
  set pointer(v) { this._pointer = v; this.sheet?.redraw(); } get pointer() { return this._pointer ?? null; }

  build() {
    this.shadowRoot.innerHTML = '<div class="head" hidden><pro-select bare></pro-select><span class="number"></span></div><div class="view" role="img" tabindex="0"><div class="word" hidden><span></span></div><i class="hint"></i></div>';
    const view = this.$('.view'), chooser = this.$('pro-select');
    this.sheet = canvas(this, { draw: (ctx, d) => this.paint(ctx, d) }); view.prepend(this.sheet.el);
    this.trace = document.createElement('canvas');
    chooser.addEventListener('input', (e) => e.stopPropagation());
    chooser.addEventListener('change', (e) => { e.stopPropagation(); const { kind } = this; this.kind = e.detail.to; this.tells({ kind }); });
    const point = (e) => { const text = this.levelAt(e.clientX, e.clientY); if (text) readout.at({ x: e.clientX, y: e.clientY, touch: e.pointerType === 'touch' }, text); else readout.hide(); };
    view.addEventListener('pointermove', point); view.addEventListener('pointerdown', point); for (const t of ['pointerleave', 'pointercancel']) view.addEventListener(t, () => readout.hide());
    view.addEventListener('dblclick', () => this.brightens(1));
    wheel(this, (n, fine) => this.brightens(this.gain * 1.1 ** (n * (fine ? FINE : 1))));
    view.addEventListener('keydown', (e) => {
      const n = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1 }[e.key]; if (!n && e.key !== 'Home') return;
      e.preventDefault(); e.stopPropagation(); this.brightens(n ? this.gain * 1.1 ** (n * (e.shiftKey ? FINE : 1)) : 1);
    });
    this.looks = new IntersectionObserver((list) => { this.seen = list.at(-1).isIntersecting; if (!this.seen) return; if (this.waits) this.counts(); this.sample?.soon?.(); });
  }
  connectedCallback() { super.connectedCallback(); all.add(this); this.looks.observe(this); }
  disconnectedCallback() { super.disconnectedCallback(); all.delete(this); this.looks.disconnect(); this.seen = false; this.sample?.drop?.(this); this.sample = null; clearTimeout(this._tells); readout.hide(); }
  brightens(v) {
    v = Math.round(clamp(v, 0.25, 8) * 100) / 100; if (this.disabled || v === this.gain) return;
    const { gain } = this; this.gain = v; this.emit('input', { value: v, prop: 'gain' }); this.run({ gain }, (was) => this.tells(was));
  }

  // Where the picture comes from -------------------------------------------
  finds() {
    if (!this.for) return;
    const is = beside(this);
    if (is === (this.sample?.source ?? null)) return;
    this.shown = null; this.sample?.drop?.(this); this.sample = is && sampleOf(is); this.sample?.add(this); // And nothing is left of what was seen before.
  }
  // Reads again what tells nothing of itself: a canvas that was drawn on.
  read() { const s = this.sample; if (s?.source) { s.refused = false; s.fresh = true; s.soon(); } }
  // Or the app gives a picture as it is: an ImageData, or anything a canvas can draw.
  feed(image) {
    const ctx = this.own ??= paper(); let from = image;
    if (image instanceof ImageData) { from = this.whole ??= document.createElement('canvas'); from.width = image.width; from.height = image.height; from.getContext('2d').putImageData(image, 0, 0); }
    this.sample?.drop?.(this);
    try { ctx.drawImage(from, 0, 0, W, H); this.sample = { data: ctx.getImageData(0, 0, W, H).data }; } catch { this.sample = { refused: true }; }
    this.counts();
  }

  // Counting ---------------------------------------------------------------
  get area() { const [x, y, w, h] = this.region ? this.region.split(/[\s,]+/).map(Number) : [0, 0, 100, 100], a = clamp(Math.floor(x / 100 * W), 0, W - 1), b = clamp(Math.floor(y / 100 * H), 0, H - 1); return { x: a, y: b, x2: clamp(Math.ceil((x + w) / 100 * W), a + 1, W), y2: clamp(Math.ceil((y + h) / 100 * H), b + 1, H) }; }
  counts() {
    this.waits = false;
    const d = this.sample?.data; this.says(); this.sheet.redraw(); if (!d) { this.stats = null; return; }
    const { x: x0, y: y0, x2, y2 } = this.area, wide = x2 - x0, kind = this.kind, all_ = wide * (y2 - y0), hist = kind === 'vectorscope' ? null : [0, 1, 2, 3].map(() => new Uint32Array(256));
    const cols = kind === 'parade' ? 3 : 1, into = kind === 'histogram' ? null : new Uint32Array(kind === 'vectorscope' ? 65536 : cols * 65536);
    let lo = 255, hi = 0, black = 0, white = 0;
    for (let y = y0; y < y2; y += 1) for (let x = x0, i = (y * W + x0) * 4; x < x2; x += 1, i += 4) {
      const r = d[i], g = d[i + 1], b = d[i + 2], v = light(r, g, b), l = Math.round(v);
      if (l < lo) lo = l; if (l > hi) hi = l; if (v <= CUT) black += 1; else if (v >= 255 - CUT) white += 1;
      const c = Math.floor((x - x0) / wide * 256);
      if (kind === 'waveform') into[(255 - l) * 256 + c] += 1;
      else if (kind === 'parade') { into[(255 - r) * 256 + c] += 1; into[65536 + (255 - g) * 256 + c] += 1; into[131072 + (255 - b) * 256 + c] += 1; } else if (kind === 'histogram') { hist[0][r] += 1; hist[1][g] += 1; hist[2][b] += 1; hist[3][l] += 1; } else { const [u, w] = chroma(r, g, b), px = Math.round((u / REACH / 2 + 0.5) * 255), py = Math.round((0.5 - w / REACH / 2) * 255); into[py * 256 + px] += 1; }
    }
    this.stats = { low: lo / 2.55, high: hi / 2.55, black: black / all_ * 100, white: white / all_ * 100, hist, into, rows: y2 - y0, all: all_, wide };
    this.traces();
  }
  // Each count as a light, on a sheet of 256 levels that is stretched into place.
  traces() {
    const s = this.stats; if (!s?.into) return;
    const cols = s.into.length / 65536, t = this.trace, ctx = t.getContext('2d'), kind = this.kind; if (t.width !== cols * 256) { t.width = cols * 256; t.height = 256; }
    const image = this.image?.width === t.width ? this.image : this.image = ctx.createImageData(t.width, 256), out = new Uint32Array(image.data.buffer), each = kind === 'vectorscope' ? s.all / 400 : s.rows * Math.max(1, s.wide / 256) / 18;
    out.fill(0);
    for (let c = 0; c < cols; c += 1) {
      const [r, g, b] = kind === 'parade' ? RGB[c] : [255, 255, 255], rgb = (b << 16) | (g << 8) | r;
      for (let i = 0; i < 65536; i += 1) { const n = s.into[c * 65536 + i]; if (n) out[(i >> 8) * t.width + c * 256 + (i & 255)] = (Math.min(255, 70 + 185 * n / each * this.gain) * Math.min(1, this.gain * 1.2) << 24) | rgb; }
    }
    ctx.putImageData(image, 0, 0);
  }

  // Drawing ----------------------------------------------------------------
  // Where the trace stands: room for the numbers only where there is room.
  frame(w, h) {
    const text = this.text ??= parseFloat(getComputedStyle(this.$('.hint')).fontSize), roomy = w > text * 16 && h > text * 7, kind = this.kind;
    if (kind === 'vectorscope') { const s = Math.min(w, h) - 8; return { text, roomy: s > text * 9, x: (w - s) / 2, y: (h - s) / 2, w: s, h: s }; }
    const left = roomy && kind !== 'histogram' ? text * 2.6 : 6, top = roomy && kind !== 'waveform' ? text * 1.8 : 8, foot = roomy && kind === 'histogram' ? text * 1.8 : 8;
    return { text, roomy, x: left, y: top, w: w - left - 6, h: h - top - foot };
  }
  paint(ctx, { w, h, colour }) {
    this.text = null;
    const f = this.frame(w, h), over = colour('over'), kind = this.kind, s = this.stats, at = (level) => f.y + (1 - level / 100) * f.h;
    // Numbers are in the letters all numbers have, and a sentence is not.
    const font = (el) => `${f.text}px ${getComputedStyle(el).fontFamily}`; ctx.font = font(this.$('.hint')); ctx.fillStyle = ctx.strokeStyle = over; ctx.lineWidth = 1;
    const word = (t, x, y, align = 'left', base = 'middle') => { ctx.globalAlpha = 0.8; ctx.textAlign = align; ctx.textBaseline = base; ctx.fillText(t, x, y); }, rule = (x, y, wide, high, strong = 0.34) => { ctx.globalAlpha = strong; ctx.fillRect(Math.round(x), Math.round(y), wide || 1, high || 1); };
    if (kind === 'waveform' || kind === 'parade') {
      for (const l of [0, 25, 50, 75, 100]) { rule(f.x, at(l), f.w, 0, l % 100 ? 0.18 : 0.34); if (f.roomy) word(l, f.x - 6, at(l), 'right'); }
      // Where a lit face usually lies.
      ctx.setLineDash([4, 4]); ctx.globalAlpha = 0.6; ctx.beginPath(); ctx.moveTo(f.x, Math.round(at(70)) + 0.5); ctx.lineTo(f.x + f.w, Math.round(at(70)) + 0.5); ctx.stroke(); ctx.setLineDash([]);
    }
    if (kind === 'parade') { const third = f.w / 3; for (let c = 0; c < 3; c += 1) { if (c) rule(f.x + third * c, f.y, 0, f.h); if (f.roomy) { ctx.fillStyle = ink(c); word('RGB'[c], f.x + third * c + 3, 3, 'left', 'top'); ctx.fillStyle = over; } } }
    if (kind === 'histogram') { for (const l of [0, 25, 50, 75, 100]) { const x = f.x + l / 100 * (f.w - 1); rule(x, f.y, 0, f.h, l % 100 ? 0.18 : 0.34); if (f.roomy && l % 50 === 0) word(l, x, f.y + f.h + 3, l ? (l === 100 ? 'right' : 'center') : 'left', 'top'); } rule(f.x, f.y + f.h, f.w); }
    if (kind === 'vectorscope') this.wheel(ctx, f, word, rule, colour('stage'));
    if (!s) { ctx.globalAlpha = 1; return; }
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'lighter';
    if (kind === 'histogram') this.bins(ctx, f, over);
    else if (kind === 'parade') { const gap = 3, third = f.w / 3; for (let c = 0; c < 3; c += 1) ctx.drawImage(this.trace, c * 256, 0, 256, 256, f.x + third * c + gap, f.y, third - gap * 2, f.h); } else ctx.drawImage(this.trace, f.x, f.y, f.w, f.h);
    ctx.globalCompositeOperation = 'source-over';
    // What is cut is said, and marked at its end.
    if (kind !== 'vectorscope') {
      const cut = [s.black >= 0.5 && `${Math.round(s.black)}% black`, s.white >= 0.5 && `${Math.round(s.white)}% white`].filter(Boolean), warn = colour('over');
      ctx.fillStyle = warn; ctx.globalAlpha = 1;
      if (s.white >= 0.5) { if (kind === 'histogram') ctx.fillRect(f.x + f.w - 3, f.y, 3, f.h); else ctx.fillRect(f.x, f.y - 2, f.w, 2); } if (s.black >= 0.5) { if (kind === 'histogram') ctx.fillRect(f.x, f.y, 3, f.h); else ctx.fillRect(f.x, f.y + f.h, f.w, 2); }
      if (cut.length && f.roomy) { ctx.font = font(this); const t = `Cut: ${cut.join(', ')}`, wide = ctx.measureText(t).width + 8, inside = kind === 'waveform' || (kind === 'parade' && wide > f.w / 3 - f.text * 1.5), y = inside ? f.y + 4 : 1, x = f.x + f.w - wide; if (inside) { ctx.fillStyle = colour('stage'); ctx.globalAlpha = 0.8; ctx.fillRect(x, y, wide, f.text + 5); ctx.fillStyle = over; } if (kind !== 'parade' || w > f.text * 26) { ctx.globalAlpha = 1; word(t, f.x + f.w - 4, y + 3, 'right', 'top'); } }
    }
    this.marks(ctx, f, at, colour); ctx.globalAlpha = 1;
  }
  bins(ctx, f, over) {
    const { hist, all: n } = this.stats, top = Math.max(n / 90, ...hist.map((l) => [...l].slice(2, 254).sort((a, b) => b - a)[2])) / Math.min(1, this.gain) * 1.05;
    const shape = (l) => { ctx.beginPath(); ctx.moveTo(f.x, f.y + f.h); l.forEach((c, i) => ctx.lineTo(f.x + (i + 0.5) / 256 * f.w, f.y + f.h - Math.min(1, c / top * Math.max(1, this.gain)) * f.h)); ctx.lineTo(f.x + f.w, f.y + f.h); };
    for (let c = 0; c < 3; c += 1) { shape(hist[c]); ctx.fillStyle = ink(c, 0.4); ctx.fill(); }
    shape(hist[3]); ctx.strokeStyle = over; ctx.stroke();
  }
  wheel(ctx, f, word, rule, ground) {
    const r = f.w / 2, cx = f.x + r, cy = f.y + r, k = r / REACH;
    ctx.globalAlpha = 0.34; ctx.beginPath(); ctx.arc(cx, cy, 0.5 * k, 0, 7); ctx.stroke(); rule(cx - 0.5 * k, cy, k, 0, 0.18); rule(cx, cy - 0.5 * k, 0, k, 0.18);
    ctx.globalAlpha = 0.6; ctx.setLineDash([4, 4]); ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(SKIN) * 0.5 * k, cy - Math.sin(SKIN) * 0.5 * k); ctx.stroke(); ctx.setLineDash([]);
    for (const [name, ...c] of TARGETS) { const [u, v] = chroma(...c), x = cx + u * k, y = cy - v * k, far = Math.hypot(u, v); ctx.globalAlpha = 0.6; ctx.strokeRect(Math.round(x) - 4.5, Math.round(y) - 4.5, 9, 9); if (f.roomy) { const at = [x - u / far * (f.text * 1.3), y + v / far * (f.text * 1.3)], wide = ctx.measureText(name).width + 4, was = ctx.fillStyle; ctx.globalAlpha = 1; ctx.fillStyle = ground; ctx.fillRect(at[0] - wide / 2, at[1] - f.text / 2, wide, f.text); ctx.fillStyle = was; word(name, ...at, 'center'); } }
  }
  // The pixel that is pointed at in the picture, in the scope.
  marks(ctx, f, at, colour) {
    const p = this.pointer, d = this.sample?.data; if (!p || !d) return;
    const i = (clamp(Math.floor(p.y / 100 * H), 0, H - 1) * W + clamp(Math.floor(p.x / 100 * W), 0, W - 1)) * 4, c = [d[i], d[i + 1], d[i + 2]], l = light(...c) / 2.55, { x: x0, x2 } = this.area, x = clamp((p.x / 100 * W - x0) / (x2 - x0), 0, 1);
    const ring = (px, py) => { for (const [ink_, width] of [['over-edge', 5], ['over', 2]]) { ctx.globalAlpha = 1; ctx.strokeStyle = colour(ink_); ctx.lineWidth = width; ctx.beginPath(); ctx.arc(px, py, 6, 0, 7); ctx.stroke(); } };
    if (this.kind === 'waveform') ring(f.x + x * f.w, at(l)); else if (this.kind === 'parade') c.forEach((v, k) => ring(f.x + f.w / 3 * (k + x), at(v / 2.55)));
    else if (this.kind === 'histogram') { ctx.globalAlpha = 1; for (const [ink_, wide] of [['over-edge', 4], ['over', 2]]) { ctx.fillStyle = colour(ink_); ctx.fillRect(Math.round(f.x + l / 100 * f.w) - wide / 2, f.y, wide, f.h); } } else { const [u, v] = chroma(...c), k = f.w / 2 / REACH; ring(f.x + f.w / 2 + u * k, f.y + f.h / 2 - v * k); }
  }
  // What is read under the pointer in the scope itself.
  levelAt(x, y) {
    const r = this.sheet.el.getBoundingClientRect(), f = this.frame(r.width, r.height), px = (x - r.x - f.x) / f.w, py = (y - r.y - f.y) / f.h;
    if (px < 0 || px > 1 || py < 0 || py > 1) return '';
    if (this.kind === 'vectorscope') { const u = (px - 0.5) * 2 * REACH, v = (0.5 - py) * 2 * REACH; return `Hue ${Math.round((Math.atan2(v, u) * 180 / Math.PI + 360) % 360)}°, colour ${Math.round(Math.hypot(u, v) * 200)}%`; }
    return `Level ${Math.round((this.kind === 'histogram' ? px : 1 - py) * 100)}%`;
  }

  // Said to who asks for it, and not oftener than each five seconds.
  get summary() {
    const s = this.stats; if (!s) return `${NAMES[this.kind] ?? ''}, ${this.sample?.refused ? 'this picture cannot be read' : 'no picture'}`;
    return [NAMES[this.kind], `${Math.round(s.low)} to ${Math.round(s.high)} percent`, s.black >= 0.5 && `${Math.round(s.black)} percent cut black`, s.white >= 0.5 && `${Math.round(s.white)} percent cut white`].filter(Boolean).join(', ');
  }
  says() {
    const word = this.$('.word'), refused = this.sample?.refused, none = !this.sample?.data;
    word.hidden = !none; word.firstChild.textContent = refused ? 'This picture cannot be read' : 'No picture';
    if (this._tells) return;
    const tell = () => { this._tells = 0; if (this._built) this.$('.view').setAttribute('aria-label', [this.label, this.summary].filter(Boolean).join(', ')); };
    this._tells = setTimeout(tell, performance.now() - (this.told ?? -1e9) < 5000 ? 5000 : 0); this.told = none ? -1e9 : performance.now(); // The first picture is said at once.
  }
  draw() {
    this.finds();
    const kinds = this.kinds.split(/[\s,]+/).filter(Boolean), head = this.$('.head'), chooser = this.$('pro-select');
    head.hidden = kinds.length < 2 && this.gain === 1; head.classList.toggle('lone', kinds.length < 2); head.classList.toggle('round', this.kind === 'vectorscope'); chooser.hidden = kinds.length < 2; chooser.disabled = this.disabled;
    const options = kinds.map((k) => `<option value="${esc(k)}">${NAMES[k] ?? esc(k)}</option>`).join(''); if (chooser.innerHTML !== options) chooser.innerHTML = options; chooser.value = this.kind; chooser.setAttribute('label', 'Scope');
    head.querySelector('.number').textContent = this.gain === 1 ? '' : `Brightness ×${this.gain.toFixed(1)}`;
    this.standing(this.$('.view'));
    const shown = [this.kind, this.region, this.gain].join(' '); if (shown !== this.shown) { this.shown = shown; this.told = -1e9; clearTimeout(this._tells); this._tells = 0; this.counts(); } else { this.says(); this.sheet.redraw(); }
    this.sample?.soon?.();
  }
}
ProScopes.define('pro-scopes');
