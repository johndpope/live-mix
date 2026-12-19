// One sound, to look at, to listen in, and to cut.
import { ProElement, sheet } from '../core/element.js';
import { drag, pinch, FINE } from '../core/gesture.js';
import { canvas } from '../core/canvas.js';
import { waits } from '../core/sized.js';
import { peaks, drawPeaks } from '../core/peaks.js';
import { headsCss, placeHeads } from '../core/heads.js';
import { roving } from '../core/roving.js';
import { clamp, say, minutes } from '../core/value.js';
import { softly } from '../core/press.js';
import { beside } from '../core/tree.js';
import { readout } from '../core/readout.js';
import { followMedia } from './scrub.js';
import { stateWord } from './state.js';

const NEAR = 4; // Pixels within which an end takes a crossing or a hit.
const JUMP = 90; // Milliseconds between two places that are played while the hand moves.
const LOUD = 12, QUIET = -60; // Decibels at the top and at the foot.
const amp = (db) => (db <= QUIET ? 0 : 10 ** (db / 20));
const tenth = (v) => Math.round(v * 10) / 10;
const ms = (v) => Math.round(v * 1e5) / 1e5;
// Where a level stands, from the top, and back.
const heightOf = (db) => 1 - 10 ** ((db - LOUD) / 40), levelAt = (y) => (y >= 0.984 ? QUIET : LOUD + 40 * Math.log10(1 - y));
// What lies over the whole of it. A press there is one on the sound, until a hand moves it.
const OVER = /^(gain|cut)$/;
const WORDS = { reading: 'Reading', recording: '', missing: stateWord('missing'), silent: 'Silent', empty: 'No sound' };

export class ProWave extends ProElement {
  static focuses = true;
  static props = {
    label: 'Sound', length: 0, offset: 0, time: null, start: null, end: null, fadeIn: null, fadeOut: null, gain: null, loop: false, loopStart: null, loopEnd: null, seam: false,
    zoom: 0, channels: 1, rate: null, state: '', progress: 0, words: '', look: 'fill', levelLine: false, press: 'seek', rangeStart: null, rangeEnd: null, peaks: '', points: '', slices: false, step: 0.01, for: '', readonly: false, disabled: false, why: '',
  };
  static says = 'A sound, drawn by how loud it is.';
  static help = {
    mouse: [['Press', 'Goes there, or plays from there while held'], ['Drag an end', 'Trims it, with ⌘ free of hits'], ['⌥ drag', 'Moves the kept part'], ['⌘ wheel', 'Zooms about the pointer'], ['Wheel', 'Goes along'], ['Double-click', 'Adds a slice, or marks between two hits. On a handle, puts it back'], ['← →', 'From slice to slice, with ⌥ moves one']],
    finger: [['Tap', 'Goes there'], ['Drag an end', 'Trims it'], ['Hold a slice', 'Moves it, and so the level'], ['Two fingers', 'Zoom, and go along']],
  };
  static css = [headsCss, sheet(`
    :host { display: block; position: relative; height: 72u; touch-action: pan-y; } :host([look=small]) { height: 24u; } :host([look=small]) :is(.edge, .fade, .gain, .brace, .cut) { display: none !important; }
    .in { position: absolute; inset: 0; overflow: hidden; background: var(--pro-sunken); border-radius: var(--pro-radius); } .in::after { content: ""; position: absolute; inset: 0; border: 1px solid var(--pro-edge); border-radius: inherit; pointer-events: none; }
    .in > canvas { position: absolute; inset: 0; } .got { width: 100%; height: 100%; clip-path: inset(0 calc(100% - var(--t) * 1px) 0 0); }
    .now { position: absolute; top: 0; bottom: 0; left: 0; width: var(--pro-grip); margin-left: calc(var(--pro-grip) / -2); translate: calc(var(--t) * 1px) 0; pointer-events: none; } .now::after { content: ""; position: absolute; left: calc(50% - .5px); top: 0; bottom: 0; width: 1px; background: var(--pro-playhead); } .now:focus-visible { outline: none; } .now:focus-visible::after { top: 3px; bottom: 3px; outline: 2px solid var(--pro-accent); outline-offset: 1px; }
    .range { position: absolute; top: 0; bottom: 0; background: var(--pro-accent-soft); border: 0 solid var(--pro-accent); border-width: 0 1px; pointer-events: none; }
    .edge { position: absolute; top: 0; bottom: 0; width: var(--pro-grip); cursor: ew-resize; touch-action: none; } .edge::before { content: ""; position: absolute; top: 0; bottom: 0; left: var(--l); width: 2px; margin-left: -1px; background: var(--pro-text); } .edge::after { content: ""; position: absolute; bottom: 0; left: var(--l); width: 11u; height: 11u; background: var(--pro-text); } .edge.b::after { translate: -100% 0; }
    .fade { position: absolute; top: 0; width: var(--pro-grip); height: var(--pro-grip); margin: calc(9u - var(--pro-grip) / 2) calc(var(--pro-grip) / -2); cursor: ew-resize; touch-action: none; } .fade::after { content: ""; position: absolute; inset: calc(50% - 4.500u); border-radius: 50%; background: var(--pro-sunken); border: 2px solid var(--pro-text); }
    .gain { position: absolute; height: var(--pro-grip); margin-top: calc(var(--pro-grip) / -2); cursor: ns-resize; touch-action: pan-y; } .gain::after { content: ""; position: absolute; left: 0; right: 0; top: calc(50% - .5px); height: 1px; background: var(--pro-text); box-shadow: 0 0 0 1px color-mix(in srgb, var(--pro-sunken) 60%, transparent); } @hover { .gain:hover::after { height: 2px; } }
    .brace { position: absolute; top: 0; height: 12u; cursor: grab; touch-action: none; } .brace::after { content: ""; position: absolute; left: 0; right: 0; top: 0; height: 6u; border: 2px solid var(--pro-accent); border-bottom: 0; } .brace i { position: absolute; top: 0; width: var(--pro-grip); height: 16u; cursor: ew-resize; } .brace .a { left: calc(var(--pro-grip) / -2); } .brace .b { right: calc(var(--pro-grip) / -2); }
    .cut { position: absolute; top: 0; bottom: 0; width: var(--pro-grip); margin-left: calc(var(--pro-grip) / -2); cursor: ew-resize; touch-action: pan-y; } :is(.gain, .cut):focus { touch-action: none; } .cut::before { content: ""; position: absolute; left: calc(50% - .5px); top: 0; bottom: 0; width: 1px; background: var(--pro-warn); } .cut::after { content: ""; position: absolute; left: calc(50% - 4u); top: 0; width: 8u; height: 8u; background: var(--pro-warn); clip-path: polygon(0 0, 100% 0, 50% 100%); }
    :is(.edge, .fade, .gain, .brace i, .cut):focus-visible { outline: none; } :is(.fade, .gain):focus-visible::after, :is(.edge, .cut):focus-visible::before, .brace i:focus-visible { outline: 2px solid var(--pro-accent); outline-offset: 1px; } :is(.edge, .cut):focus-visible::before { top: 3px; bottom: 3px; } .brace i:focus-visible { outline-offset: -3px; }
    .word { position: absolute; inset: 0; display: grid; place-content: center; pointer-events: none; } .word span { max-width: 100%; padding: 0 6u; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; background: var(--pro-sunken); color: var(--pro-muted); font-size: var(--pro-label-size); pointer-events: auto; } :host([state=missing]) .word span { color: var(--pro-danger); }
    .seam { position: absolute; right: 4u; bottom: 4u; width: 96u; height: 32u; background: var(--pro-panel); box-shadow: 0 0 0 1px var(--pro-edge); border-radius: 2px; pointer-events: none; } .many { position: absolute; }
    :host([disabled]) { opacity: .5; } :host([readonly]) :is(.edge, .fade, .gain, .brace, .cut) { pointer-events: none; }
  `)];
  // The clock moves the playhead, so it is placed and nothing is drawn again.
  get time() { return this._p.time; }
  set time(v) { v = v === null || v === '' ? null : Number(v); if (Number.isNaN(v) || this.scrubs) return; this._p.time = v; if (this._built) this.goesTo(); }
  // The heads of what sounds from it at once, [{ time, level, color }]. Set on every frame, they too are only placed.
  get heads() { return this._heads ?? []; }
  set heads(v) { this._heads = v ?? []; if (this._built) placeHeads(this.$('.heads'), this._heads, (t) => `${this.x(t).toFixed(2)}px`); }
  // What it is drawn from: anything `peaks()` reads, two of them for two channels.
  set peaks(v) { this._peaks = typeof v === 'string' && v.includes('|') ? v.split('|') : v; this.read(); this.touch(); }
  get peaks() { return this._peaks ?? null; }
  // The loud beginnings an end snaps to, in seconds, and the nearest place where
  // the sound goes through nought, which only the app can say: `(time) => time`.
  hits = []; crossing = null;
  read() { const v = this._peaks, two = this.channels > 1 && Array.isArray(v) && typeof v[0] !== 'number'; this.data = (two ? v : [v]).map(peaks).filter(Boolean); this.tops = null; }
  get length() { return this._p.length || (this.data?.[0] && (this.rate ?? this.data[0].rate) ? this.data[0].max.length / (this.rate ?? this.data[0].rate) - this.offset : 0); }
  set length(v) { v = Number(v); if (Number.isNaN(v) || v === this._p.length) return; this._p.length = v; this.touch(); }
  get value() { return { start: this.start, end: this.end, fadeIn: this.fadeIn, fadeOut: this.fadeOut, gain: this.gain, loopStart: this.loopStart, loopEnd: this.loopEnd, points: this.points }; }
  get a() { return this.start ?? 0; } get b() { return this.end ?? this.length; }
  get list() { return this.points.trim().split(/[\s,]+/).filter(Boolean).map(Number); }

  // The view: the time at its left edge, and pixels a second.
  get pps() { return this.zoom || (this.clientWidth || 1) / Math.max(this.seen, 1e-6); }
  // A recording that has only begun is not stretched over the whole width.
  get seen() { return this.state === 'recording' ? Math.max(10, this.length) : this.length; }
  get from() { return clamp(this._from ?? 0, 0, Math.max(0, this.seen - this.clientWidth / this.pps)); }
  at(x) { return (x - this.getBoundingClientRect().x) / this.pps + this.from; }
  x(t) { return (t - this.from) * this.pps; }
  zoomBy(by, x = this.getBoundingClientRect().x + this.clientWidth / 2, dx = 0) {
    const least = this.clientWidth / Math.max(this.seen, 1e-6), t = this.at(x - dx), to = clamp(this.pps * by, least, Math.max(least, 48000));
    this.zoom = to <= least * 1.0001 ? 0 : to; this._from = t - (x - this.getBoundingClientRect().x) / this.pps;
    this.moved();
  }
  scrollFrom(from) { this._from = from; this.moved(); }
  moved() { this.draw(); this.emit('zoom', { zoom: this.zoom, from: this.from, to: this.from + this.clientWidth / this.pps }); }
  reveal(t = this.time ?? 0) { const wide = this.clientWidth / this.pps; if (t < this.from || t > this.from + wide) this.scrollFrom(t - wide / 4); }

  build() {
    const handle = (cls, grip, label) => `<i class="${cls}" data-grip="${grip}" role="slider" tabindex="0" aria-label="${label}"></i>`;
    this.shadowRoot.innerHTML = `<div class="in"><div class="range" hidden></div><div class="heads" aria-hidden="true"></div><i class="now" role="slider" tabindex="0" aria-label="Playhead"></i>
      <div class="gain" data-grip="gain" role="slider" tabindex="0" aria-label="Level" aria-orientation="vertical"></div>${handle('edge a', 'start', 'Begins at')}${handle('edge b', 'end', 'Ends at')}${handle('fade a', 'fadeIn', 'Fade in')}${handle('fade b', 'fadeOut', 'Fade out')}
      <div class="brace" data-grip="loop" hidden>${handle('a', 'loopStart', 'Loop begins at')}${handle('b', 'loopEnd', 'Loop ends at')}</div><div class="cuts"></div><div class="word" hidden><span></span></div><div class="seam" hidden></div></div>`;
    const box = this.$('.in');
    this.sheet = canvas(this, { draw: (ctx, d) => this.paint(ctx, d) });
    this.got = Object.assign(document.createElement('canvas'), { className: 'got' }); this.got.setAttribute('aria-hidden', 'true');
    box.prepend(this.sheet.el, this.got);
    this.join = canvas(this, { draw: (ctx, d) => this.paintSeam(ctx, d) }); this.$('.seam').append(this.join.el);
    // Its length is that of the player, unless the app says one. So that of one player goes with it.
    let took = 0; this.media = followMedia(this, (m) => { if (!m) return; if (Number.isFinite(m.duration) && (!this._p.length || this._p.length === took)) this.length = took = m.duration; this.time = m.currentTime; });
    let act = null;
    drag(this, {
      swipe: (g) => { const part = g.path.find((n) => n.dataset?.grip); return part && (!OVER.test(part.dataset.grip) || part === this.shadowRoot.activeElement) ? null : 'y'; },
      start: (g) => { if (this.refuses()) return false; this._run?.end(); act = this.act(g); return act ? undefined : false; },
      move: (g) => { act.move?.(g); this.edges(g, () => act.move?.(g)); },
      end: (g) => { this.stays(); act.end?.(g); }, cancel: () => { this.stays(); (act.cancel ?? act.end)?.(); }, click: (g) => act.click ? act.click(g) : act.end?.(g), double: (g) => this.twice(g), option: (g) => g.path.some((n) => n.dataset?.grip),
    });
    pinch(this, { move: (s) => this.zoomBy(s.stepScale, s.x, s.stepX) });
    this.addEventListener('wheel', (e) => { if (e.ctrlKey || e.metaKey || !this.zoom) return; const by = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY; e.preventDefault(); this.scrollFrom(this.from + by * [1, 16, 400][e.deltaMode] / this.pps); }, { passive: false });
    const cuts = this.$('.cuts'); this.walk = roving(cuts, { items: () => [...cuts.children], down: false, across: true, type: false });
    this.addEventListener('keydown', (e) => this.byKey(e));
    this.sizes = new ResizeObserver(() => this.isConnected && this.draw());
    this.sizes.observe(this);
  }
  disconnectedCallback() { super.disconnectedCallback(); this.media?.stop(); clearTimeout(this.waits); this.stays(); }
  // Near an edge of a view that is zoomed in it goes along, for as long as the hand is there.
  edges(g, again) {
    this.stays();
    const r = this.getBoundingClientRect(), way = !this.zoom ? 0 : g.x > Math.max(r.right - 16, g.x0) ? 1 : g.x < Math.min(r.left + 16, g.x0) ? -1 : 0;
    let last = performance.now();
    const roll = (now) => { const was = this.from; this.scrollFrom(was + way * clamp(now - last, 1, 50) / 2 / this.pps); last = now; if (this.from !== was) { again(); this.rolls = requestAnimationFrame(roll); } };
    if (way) this.rolls = requestAnimationFrame(roll);
  }
  stays() { cancelAnimationFrame(this.rolls); }
  // The time under the hand. After Shift made it finer it keeps the distance that came of it.
  follows(g) { let last = g.x0, lag = 0; return (e) => { if (e.fine && e.x !== last) lag += e.x - last - e.stepX; last = e.x; return clamp(this.at(e.x - lag), 0, this.length); }; }
  // The number of what is moved stands over the wave, so that it hides none of it.
  reads(g, text) { readout.at(g, text, this.getBoundingClientRect().y); }

  // What a press does ------------------------------------------------------
  act(g) {
    const part = g.path.find((n) => n.dataset?.grip), grip = part?.dataset.grip;
    if (grip && !this.readonly) return OVER.test(grip) ? this.over(g, part, grip) : this.shapes(part, grip);
    if (g.event.altKey && this.start !== null && !this.readonly) return this.shapes(null, 'kept');
    return this.presses(g);
  }
  presses(g) {
    if (this.press === 'none') return null;
    if (this.press === 'range') return this.marks_(g);
    return this.press === 'play' ? this.plays(g) : this.seeks(g);
  }
  // A finger has the level or a slice once it lay still on it, or where that has the focus. Along
  // the line of the level a hand means the sound, and a press on either does too.
  over(g, part, grip) {
    const chosen = part === this.shadowRoot.activeElement, own = () => g.held || (grip === 'gain' ? Math.abs(g.y - g.y0) >= Math.abs(g.x - g.x0) : chosen || !g.touch);
    let act = null;
    if (!g.touch) part.focus(softly);
    return {
      move: (e) => { act ??= (own() ? this.shapes(part, grip) : this.presses(g)) ?? {}; act.move?.(e); }, end: (e) => act.end?.(e), cancel: () => (act?.cancel ?? act?.end)?.(),
      click: () => { if (g.held) part.focus(softly); else if (!g.copy) { const press = this.presses(g); (press?.click ?? press?.end)?.(g); } },
    };
  }
  goes(t) { this._p.time = clamp(t, 0, this.length); this.goesTo(); return this._p.time; }
  jumps(t, scrub = false) { this.goes(t); this.media.seek(this.time); this.emit('seek', { time: this.time, scrub }); }
  seeks(g) {
    const was = this.time, to = this.follows(g), tell = (t, scrub) => this.jumps(t, scrub);
    let t = this.at(g.x0), moved = false;
    this.scrubs = true; this.take(); tell(t, false);
    const done = () => { this.scrubs = false; this.leave(); };
    return { move: (e) => { moved = true; t = to(e); tell(t, true); this.reads(e, minutes(t, 2)); }, end: () => { readout.hide(); if (moved) tell(t, false); done(); }, cancel: () => { readout.hide(); tell(was ?? 0, false); done(); } };
  }
  // It sounds for as long as it is held, and from each place the hand comes to.
  plays(g) {
    let last = performance.now();
    const go = (t) => { last = performance.now(); this.emit('play-from', { time: this.goes(t) }); };
    this.scrubs = false; this.take(); go(this.at(g.x0));
    return {
      move: (e) => { const t = this.at(e.x); clearTimeout(this.waits); this.goes(t); const wait = JUMP - (performance.now() - last); if (wait <= 0) go(t); else this.waits = setTimeout(() => go(t), wait); },
      end: () => { clearTimeout(this.waits); this.emit('lift', { time: this.time }); this.leave(); },
    };
  }
  marks_(g) {
    const from = [this.rangeStart, this.rangeEnd], t0 = clamp(this.at(g.x0), 0, this.length), to = this.follows(g), tell = () => this.emit('range', { start: this.rangeStart, end: this.rangeEnd });
    return {
      move: (e) => { const t = this.snapped(to(e), e.free || e.fine); this.rangeStart = Math.min(t0, t); this.rangeEnd = Math.max(t0, t); this.place(); this.reads(e, `${minutes(this.rangeEnd - this.rangeStart, 2)} long`); },
      end: () => { readout.hide(); tell(); }, cancel: () => { readout.hide(); [this.rangeStart, this.rangeEnd] = from; },
      click: () => { if (from[0] !== null) { this.rangeStart = this.rangeEnd = null; tell(); } this.emit('seek', { time: this.goes(t0), scrub: false }); },
    };
  }
  twice(g) {
    const t = this.at(g.x0), grip = g.path.find((n) => n.dataset?.grip);
    if (grip?.classList.contains('cut') && !this.readonly) { this.recut(this.list.filter((_, i) => i !== Number(grip.dataset.i))); return; }
    if (grip) { const k = grip.dataset.grip; if (k !== 'loop' && !this.readonly) this.sets({ [k]: this.whole(k) }); return; }
    if (this.press === 'range') {
      const hits = [...this.hits].sort((a, b) => a - b), i = hits.findLastIndex((h) => h <= t);
      this.rangeStart = hits.length ? hits[i] ?? 0 : 0; this.rangeEnd = hits.length ? hits[i + 1] ?? this.length : this.length;
      this.emit('range', { start: this.rangeStart, end: this.rangeEnd });
    } else if ((this.slices || this.points) && !this.readonly) this.recut([...this.list, ms(this.snapped(t, false))]);
  }
  // Where a handle stands when nothing is taken off.
  whole(k) { return /[eE]nd$/.test(k) ? this.length : 0; }
  recut(list) { this.sets({ points: list.sort((a, b) => a - b).join(' ') }); }
  // To a place where the sound goes through nought, or to the beginning of a hit.
  snapped(t, free) {
    if (free) return t;
    let best = null;
    for (const to of [...this.hits, this.crossing?.(t)]) { const far = Math.abs(to - t) * this.pps; if (Number.isFinite(to) && far <= NEAR && (!best || far < best.far)) best = { far, to }; }
    return best?.to ?? t;
  }

  // The ends, the fades, the loop, the slices and the level.
  shapes(part, grip) {
    const from = this.value, seen = this.from, i = Number(part?.dataset.i), base = grip === 'cut' ? this.list[i] : grip === 'loop' ? this.loopStart : grip === 'kept' ? this.a : { start: this.a, end: this.b }[grip] ?? this[grip] ?? 0;
    part?.focus(softly);
    if (part) part.style.zIndex = this.top_ = (this.top_ ?? 1) + 1; // What was moved last is on top.
    let begun = false;
    return {
      move: (g) => {
        if (!begun) { begun = true; this.take(); }
        if (grip === 'gain') { this.gain = tenth(clamp(levelAt(clamp(heightOf(base) + g.dy / this.clientHeight, 0, 0.99)), QUIET, LOUD)); this.reads(g, this.says('gain')); } else {
          const sign = grip === 'fadeOut' ? -1 : 1; this.puts(grip, base + (g.dx / this.pps + this.from - seen) * sign, { ...from, i }, g);
          this.reads(g, grip === 'cut' ? minutes(this.list[i], 3) : this.says(grip === 'kept' ? 'start' : grip === 'loop' ? 'loopStart' : grip));
        }
        this.place(); this.emit('input', { value: this.value });
      },
      end: () => { readout.hide(); this.tells(from); this.leave(); },
      cancel: () => { readout.hide(); if (begun) this.restore(from); this.leave(); },
    };
  }
  puts(grip, t, from, { free = false, fine = false } = {}) {
    const all = this.length, least = 0.001, snap = (v) => ms(this.snapped(v, free || fine)), a = from.start ?? 0, b = from.end ?? all;
    const act = {
      start: () => { this.start = clamp(snap(t), 0, b - least); }, end: () => { this.end = clamp(snap(t), a + least, all); },
      kept: () => { const at = clamp(snap(t), 0, all - (b - a)); this.start = at; this.end = ms(at + b - a); },
      fadeIn: () => { this.fadeIn = ms(clamp(t, 0, b - a - (this.fadeOut ?? 0))); }, fadeOut: () => { this.fadeOut = ms(clamp(t, 0, b - a - (this.fadeIn ?? 0))); },
      loopStart: () => { this.loopStart = clamp(snap(t), 0, (from.loopEnd ?? all) - least); }, loopEnd: () => { this.loopEnd = clamp(snap(t), (from.loopStart ?? 0) + least, all); },
      loop: () => { const long = from.loopEnd - from.loopStart, at = clamp(snap(t), 0, all - long); this.loopStart = at; this.loopEnd = ms(at + long); },
      cut: () => { const l = from.points.trim().split(/[\s,]+/).map(Number); l[from.i] = clamp(snap(t), l[from.i - 1] ?? 0, l[from.i + 1] ?? all); this.points = l.join(' '); },
    }[grip];
    act?.();
  }
  sets(v) { const from = this.value; Object.assign(this, v); this.emit('input', { value: this.value }); this.tells(from); }
  restore(v) { Object.assign(this, v); this.emit('input', { value: this.value }); }

  byKey(e) {
    const el = e.composedPath()[0], grip = el.dataset?.grip, n = e.shiftKey ? FINE : 1, by = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1, PageUp: 10, PageDown: -10 }[e.key];
    if (this.disabled || e.metaKey || e.ctrlKey || (e.altKey && (grip !== 'cut' || !by))) return;
    if (grip === 'cut' && /^( |Enter)$/.test(e.key)) this.jumps(this.list[el.dataset.i]);
    else if (el.classList?.contains('now')) {
      const to = { Home: 0, End: this.length }[e.key] ?? (by && (this.time ?? 0) + by * n * Math.max(this.step, this.length / 200));
      if (to === undefined) return;
      this.jumps(to); this.reveal();
    } else if (grip && !this.readonly) {
      const from = this.value, i = Number(el.dataset.i), now = grip === 'cut' ? this.list[i] : grip === 'gain' ? this.gain : { start: this.a, end: this.b }[grip] ?? this[grip] ?? 0;
      if (grip === 'cut' && /^(Delete|Backspace)$/.test(e.key)) { this.recut(this.list.filter((_, k) => k !== i)); this.draw(); if (!this.list.length) this.$('.now').focus(); } else if (/^(Delete|Backspace)$/.test(e.key)) this.sets({ [grip]: this.whole(grip) });
      else {
        const to = grip === 'gain' ? by && now + by * n : { Home: 0, End: this.length }[e.key] ?? (by && now + by * n * this.step);
        if (to === undefined) return;
        if (grip === 'gain') this.gain = tenth(clamp(to, QUIET, LOUD)); else this.puts(grip, to, { ...from, i }, { free: true });
        this.place(); this.emit('input', { value: this.value }); this.run(from, (was) => this.tells(was));
      }
    } else return;
    e.preventDefault(); e.stopPropagation();
  }
  says(k) { return k === 'gain' ? say(this.gain ?? 0, { step: 0.1, unit: 'dB', signed: true, floor: '−∞', min: QUIET }) : minutes({ start: this.a, end: this.b }[k] ?? this[k] ?? 0, 3); }

  // A recording: two numbers from −1 to 1 at a time, and only the wave is drawn.
  push(min, max) {
    const r = this.rec ??= { min: [], max: [], rate: this.rate ?? 50 };
    r.min.push(min); r.max.push(max); this.data = [r]; this.tops = null;
    this._p.length = r.max.length / r.rate; this._from = this.zoom ? this._p.length - this.clientWidth / this.pps : 0;
    this.sheet?.redraw();
  }
  clear() { this.rec = null; this.data = []; this._p.length = 0; this.touch(); }

  // Drawing ----------------------------------------------------------------
  paint(ctx, { w, h, colour }) {
    const { data = [], pps, from } = this, all = this.length, rows = data.length || 1, state = this.state, got = this.got, dpr = devicePixelRatio || 1;
    const read = state === 'reading' ? all * clamp(this.progress, 0, 100) / 100 : all, right = Math.min(w, (read - from) * pps);
    ctx.fillStyle = colour(state === 'recording' ? 'record' : 'note');
    const a = this.a, b = this.b, gain = amp(this.gain ?? 0), into = this.fadeIn ?? 0, out = this.fadeOut ?? 0, wide = right / pps;
    // As loud as it will be heard: with its level and its fades.
    const heard = gain === 1 && !into && !out ? 1 : (p) => { const t = from + p * wide; return t < a || t > b ? gain : gain * Math.min(1, into ? (t - a) / into : 1, out ? (b - t) / out : 1); };
    if (state !== 'missing' && state !== 'empty') data.forEach((p, i) => {
      const n = p.max.length, rate = this.rate ?? p.rate ?? (all ? n / all : 0), part = (t) => (t + (p.rate || this.rate ? this.offset : 0)) * rate / n, y = h / rows * i + 1, tall = h / rows - 2, look = this.look === 'bars' ? 'bars' : 'fill';
      if (right > 0) { ctx.globalAlpha = this.levelLine && !p.mean ? 0.5 : 1; drawPeaks(ctx, p, { from: part(from), to: part(from + wide), y, w: right, h: tall, look, gain: heard }); }
      if (right > 0 && this.levelLine && !p.mean) { ctx.globalAlpha = 1; drawPeaks(ctx, this.mean(p, part(from), part(from + wide), right), { y, w: right, h: tall, look, gain: heard }); }
    });
    ctx.globalAlpha = 0.34; ctx.fillStyle = colour('edge'); for (let i = 1; i < rows; i += 1) ctx.fillRect(0, Math.round(h / rows * i), w, 1);
    // What is cut off is still there, faintly.
    ctx.globalAlpha = 0.7; ctx.globalCompositeOperation = 'destination-out';
    if (this.start !== null) ctx.fillRect(0, 0, this.x(a), h); if (this.end !== null) ctx.fillRect(this.x(b), 0, w, h);
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
    // Dots for what is not read yet.
    if (state === 'reading') { ctx.fillStyle = colour('edge'); for (let x = Math.max(0, right) + 4; x < w; x += 6) ctx.fillRect(x, Math.round(h / 2) - 1, 2, 2); }
    // The part that was played is the same drawing in another colour, uncovered by the clock.
    if (got.width !== this.sheet.el.width || got.height !== this.sheet.el.height) { got.width = this.sheet.el.width; got.height = this.sheet.el.height; }
    const c = got.getContext('2d'); c.globalCompositeOperation = 'copy'; c.drawImage(this.sheet.el, 0, 0);
    if (state !== 'recording') { c.globalCompositeOperation = 'source-in'; c.fillStyle = colour('accent'); c.fillRect(0, 0, w * dpr, h * dpr); }
    if (into || out) { ctx.strokeStyle = colour('text'); ctx.lineWidth = 1; const top = this.dots; ctx.beginPath(); if (into) { ctx.moveTo(this.x(a), h); ctx.lineTo(this.x(a + into), top); } if (out) { ctx.moveTo(this.x(b), h); ctx.lineTo(this.x(b - out), top); } ctx.stroke(); }
    if (state === 'recording') this.goesTo();
  }
  // The average of what each column covers, kept for as long as the view stands.
  mean(p, from, to, w) {
    const key = `${from} ${to} ${w}`, kept = (this.tops ??= new Map()).get(p);
    if (kept?.key === key) return kept;
    const n = p.max.length, cols = Math.ceil(w / 2), max = new Float32Array(cols), min = new Float32Array(cols);
    for (let i = 0; i < cols; i += 1) { const a = Math.max(0, Math.floor((from + (to - from) * i / cols) * n)), b = Math.min(n, Math.max(a + 1, Math.ceil((from + (to - from) * (i + 1) / cols) * n))); let hi = 0, lo = 0; for (let k = a; k < b; k += 1) { hi += Math.max(0, p.max[k]); lo += p.min ? Math.min(0, p.min[k]) : -p.max[k]; } max[i] = hi / Math.max(1, b - a) * 0.7; min[i] = lo / Math.max(1, b - a) * 0.7; }
    const out = { key, max, min }; this.tops.set(p, out); return out;
  }
  // The end of the loop and its beginning, one after the other, as they will be heard.
  paintSeam(ctx, { w, h, colour }) {
    const p = this.data?.[0], all = this.length, long = Math.min(0.05, (this.loopEnd - this.loopStart) / 2);
    if (!p || !all) return;
    const n = p.max.length, rate = this.rate ?? p.rate ?? n / all, part = (t) => (t + (p.rate || this.rate ? this.offset : 0)) * rate / n;
    ctx.fillStyle = colour('note'); drawPeaks(ctx, p, { from: part(this.loopEnd - long), to: part(this.loopEnd), w: w / 2, h, y: 0 }); drawPeaks(ctx, p, { from: part(this.loopStart), to: part(this.loopStart + long), x: w / 2, w: w / 2, h, y: 0 });
    ctx.fillStyle = colour('accent'); ctx.fillRect(Math.round(w / 2), 0, 1, h);
  }
  goesTo() {
    const el = this.$('.now'), t = this.state === 'recording' ? this.length : this.time;
    el.hidden = t === null; if (t === null) { this.$('.in').style.setProperty('--t', 0); return; }
    this.$('.in').style.setProperty('--t', this.x(t).toFixed(2));
    const text = minutes(t, 2); if (text !== this.told_) { this.told_ = text; el.setAttribute('aria-valuenow', t); el.setAttribute('aria-valuetext', text); }
  }
  // Every handle, where it stands in this view.
  place() {
    const w = this.clientWidth, half = this.$('.edge').offsetWidth / 2 || 12, off = this.readonly || Boolean(this.state && this.state !== 'silent');
    const show = (sel, is) => { const el = this.$(sel); el.hidden = !is; return el; };
    for (const [sel, t, k] of [['.edge.a', this.a, 'start'], ['.edge.b', this.b, 'end']]) {
      const x = this.x(t), el = show(sel, !off && this[k] !== null && x > -1 && x < w + 1), left = clamp(x - half, 0, Math.max(0, w - half * 2));
      el.style.left = `${left}px`; el.style.setProperty('--l', `${clamp(x - left, 1, half * 2 - 1)}px`);
    }
    for (const [sel, t, k] of [['.fade.a', this.a + (this.fadeIn ?? 0), 'fadeIn'], ['.fade.b', this.b - (this.fadeOut ?? 0), 'fadeOut']]) { const x = this.x(t); show(sel, !off && this[k] !== null && x > -8 && x < w + 8).style.left = `${clamp(x, 8, w - 8)}px`; }
    const dot = this.$('.fade:not([hidden])'); this.dots = dot ? dot.offsetTop + dot.offsetHeight / 2 : 0;
    const line = show('.gain', !off && this.gain !== null), x1 = Math.max(0, this.x(this.a)), x2 = Math.min(w, this.x(this.b));
    if (this.gain !== null) Object.assign(line.style, { left: `${x1}px`, width: `${Math.max(0, x2 - x1)}px`, top: `${heightOf(this.gain) * 100}%` });
    const loop = this.loop && this.loopStart !== null && this.loopEnd !== null, brace = show('.brace', loop && !this.state);
    if (loop) Object.assign(brace.style, { left: `${this.x(this.loopStart)}px`, width: `${(this.loopEnd - this.loopStart) * this.pps}px` });
    show('.seam', loop && this.seam && !this.state);
    const range = show('.range', this.rangeStart !== null && this.rangeEnd !== null); Object.assign(range.style, { left: `${this.x(this.rangeStart ?? 0)}px`, width: `${((this.rangeEnd ?? 0) - (this.rangeStart ?? 0)) * this.pps}px` });
    const cuts = this.$('.cuts'), l = off && !this.readonly ? [] : this.list;
    const less = cuts.children.length > l.length;
    while (cuts.children.length > l.length) cuts.lastChild.remove();
    while (cuts.children.length < l.length) { const i = Object.assign(document.createElement('i'), { className: 'cut', tabIndex: -1 }); i.dataset.grip = 'cut'; i.setAttribute('role', 'button'); cuts.append(i); }
    [...cuts.children].forEach((el, i) => { el.dataset.i = i; el.style.left = `${this.x(l[i])}px`; el.setAttribute('aria-label', `Slice ${i + 1} of ${l.length}, ${minutes(l[i], 3)}`); });
    if (less) this.walk.sync();
    const long = this.b - this.a, reach = { gain: [QUIET, LOUD], start: [0, this.b], end: [this.a, this.length], fadeIn: [0, ms(long - (this.fadeOut ?? 0))], fadeOut: [0, ms(long - (this.fadeIn ?? 0))], loopStart: [0, this.loopEnd ?? this.length], loopEnd: [this.loopStart ?? 0, this.length] };
    for (const el of this.shadowRoot.querySelectorAll('[data-grip][role=slider]')) { const k = el.dataset.grip; const [least, most] = reach[k]; el.setAttribute('aria-valuemin', least); el.setAttribute('aria-valuemax', most); el.setAttribute('aria-valuenow', { start: this.a, end: this.b }[k] ?? this[k] ?? 0); el.setAttribute('aria-valuetext', this.says(k)); }
    this.goesTo(); if (this._heads) this.heads = this._heads;
  }
  draw() {
    if (this._ch !== this.channels) { this._ch = this.channels; if (this._peaks) this.read(); }
    this.media.find(beside(this));
    const none = !this.data?.length && !this.state ? 'empty' : this.state, said = this.words || WORDS[none] || '', word = this.$('.word');
    word.hidden = !said; word.firstChild.textContent = none === 'reading' && !this.words && this.progress ? `${said} ${Math.round(this.progress)}%` : said; word.firstChild.title = said;
    const now = this.$('.now'); now.setAttribute('aria-valuemin', 0); now.setAttribute('aria-valuemax', this.length);
    this.setAttribute('role', 'group'); this.setAttribute('aria-label', [this.label, said].filter(Boolean).join(', ')); this.setAttribute('aria-busy', this.state === 'reading');
    this.place(); this.sheet.redraw(); this.join.redraw();
    for (const el of this.shadowRoot.querySelectorAll('[role]')) this.standing(el);
    if (!now.tabIndex) this.walk.at = this.walk.at; // The slices are one stop.
  }
}
waits(ProWave, (w) => w._built && w.clientWidth > 0, { last: ['reveal', 'scrollFrom'], each: ['zoomBy'] });
ProWave.define('pro-wave');
