// The thin line under a player: where it is, what is loaded and kept, and a way
// to be anywhere in it at once.
import { ProElement, sheet, esc, named, setHtml } from '../core/element.js';
import { drag, FINE } from '../core/gesture.js';
import { onFrame } from '../core/clock.js';
import { beside } from '../core/tree.js';
import { tint } from '../core/tint.js';
import { clamp, minutes, timecode } from '../core/value.js';

// Goes along with an audio or video element of the page: `tell(media)` whenever it
// moved, and before each frame while it plays. It may not be loaded, or not be
// there yet.
const HEARD = ['timeupdate', 'durationchange', 'loadedmetadata', 'seeked', 'play', 'pause', 'progress', 'emptied'];
export function followMedia(host, tell) {
  let media = null, off = null;
  const hear = () => { off?.(); off = media && !media.paused ? onFrame(host, () => tell(media)) : null; tell(media); };
  const it = {
    get media() { return media; },
    find(next) {
      if (next === media) return;
      it.stop(); media = next;
      if (media && 'currentTime' in media) { for (const t of HEARD) media.addEventListener(t, hear); hear(); } else media = null;
    },
    // A place it cannot go to yet is not asked for.
    seek(t) { if (media && media.readyState > 0 && Number.isFinite(t)) media.currentTime = t; },
    stop() { off?.(); off = null; if (media) for (const t of HEARD) media.removeEventListener(t, hear); media = null; },
  };
  return it;
}

const PULL = 6; // Pixels within which a mark takes the pointer.
const SLOW = 60; // Pixels from the line past which a hand goes slower.

export class ProScrub extends ProElement {
  static focuses = true;
  static props = { time: 0, length: 0, fps: null, in: null, out: null, buffered: 0, label: 'Position', for: '', near: false, over: false, disabled: false, why: '' };
  static says = 'Where the player is. Press to be anywhere in it.';
  static help = {
    mouse: [['Click', 'Goes there'], ['Drag', 'Scrubs. Further from the line, slower'], ['⇧', 'Ten times finer'], ['I and O', 'Set where it begins and ends'], ['← →', 'Ten frames, with ⇧ one'], ['0 to 9', 'Tenths of the whole'], ['Double-click an end', 'Takes it away']],
    finger: [['Tap', 'Goes there'], ['Drag', 'Scrubs. Pull away from the line for slower'], ['Double-tap an end', 'Takes it away']],
  };
  static css = sheet(`
    :host { display: block; position: relative; height: var(--pro-grip); cursor: pointer; touch-action: pan-y; --line: color-mix(in srgb, var(--pro-edge) 45%, var(--pro-ground)); --got: var(--pro-accent); } :host([over]) { --line: color-mix(in srgb, var(--pro-over) 25%, transparent); --got: var(--pro-over); }
    .line { position: absolute; inset: 0; } .line:focus-visible { outline: none; } .rail { position: absolute; left: 0; right: 0; top: calc(50% - 2u); height: 4u; background: var(--line); border-radius: 2u; overflow: hidden; } /* What is still to come is darker than any bright picture, so the place is read there too. */ :host([over]) .rail { background: linear-gradient(var(--line), var(--line)), color-mix(in srgb, var(--pro-over-edge) 60%, transparent); box-shadow: 0 0 0 1px color-mix(in srgb, var(--pro-over-edge) 60%, transparent); }
    .rail > * { position: absolute; top: 0; bottom: 0; } .got { left: 0; width: calc(var(--t) * 100%); background: var(--got); } .loaded { left: 0; background: var(--pro-edge); } :host([over]) .loaded { background: var(--pro-over); opacity: .4; }
    .part.cut { background: repeating-linear-gradient(135deg, var(--pro-ground) 0 3px, transparent 3px 5px); } :host([over]) .part.cut { background: repeating-linear-gradient(135deg, var(--pro-over-edge) 0 3px, transparent 3px 5px); } .part.chapter, .part.speaker { border-right: 2px solid var(--pro-ground); } :host([over]) .part.chapter { border-color: var(--pro-over-edge); } .part.speaker { background: var(--c, var(--pro-edge)); }
    .thumb { position: absolute; left: calc(var(--t) * 100%); top: 50%; width: 12u; height: 12u; margin: -6u; border-radius: 50%; background: var(--got); box-shadow: 0 0 0 1px var(--pro-ground); opacity: 0; } :host([over]) .thumb { box-shadow: 0 0 0 1px var(--pro-over-edge); } :host([held]) .thumb, .line:focus-visible .thumb { opacity: 1; } .line:focus-visible .thumb { outline: 2px solid var(--got); outline-offset: 2px; } @media (pointer: coarse) { .thumb { opacity: 1; } }
    :host([held]) .rail { top: calc(50% - 4u); height: 8u; border-radius: 4u; } @hover { :host(:hover:not([disabled])) .rail { top: calc(50% - 4u); height: 8u; border-radius: 4u; } :host(:hover) .thumb { opacity: 1; } }
    .mark { position: absolute; top: calc(50% - 7u); height: 14u; width: 2px; margin-left: -1px; background: var(--pro-warn); pointer-events: none; } :host([over]) .mark { background: var(--pro-over); box-shadow: 0 0 0 1px var(--pro-over-edge); }
    .edge { position: absolute; top: 0; bottom: 0; width: var(--pro-grip); margin-left: calc(var(--pro-grip) / -2); cursor: ew-resize; } .edge::after { content: ""; position: absolute; top: calc(50% - 8u); height: 16u; width: 5u; border: 2px solid var(--pro-text); } :host([over]) .edge::after { border-color: var(--pro-over); filter: drop-shadow(0 0 0.500px var(--pro-over-edge)); } .edge.in::after { right: 50%; border-right: 0; } .edge.out::after { left: 50%; border-left: 0; } .edge:focus-visible { outline: none; } .edge:focus-visible::after { outline: 2px solid var(--pro-accent); outline-offset: 1px; }
    .out-of { position: absolute; top: calc(50% - 4u); height: 8u; background: var(--pro-ground); opacity: .6; pointer-events: none; } :host([over]) .out-of { background: var(--pro-over-edge); }
    .tip { position: fixed; inset: auto; margin: 0; border: 0; padding: 2px; pointer-events: none; text-align: center; background: var(--pro-text); color: var(--pro-ground); border-radius: var(--pro-radius); /* A shadow would dim the dot that it stands over. */ box-shadow: 0 0 0 1px var(--pro-ground); font: var(--pro-number-size)/var(--pro-leading) var(--pro-figures); white-space: nowrap; } .tip img { display: block; width: 160px; aspect-ratio: 16 / 9; object-fit: contain; background: var(--pro-stage); border-radius: 2px; } .tip span { padding: 0 6u; } .tip .name { display: block; max-width: 160px; overflow: hidden; text-overflow: ellipsis; font-family: var(--pro-font); }
    :host([near]) { transition: opacity var(--pro-quick); } :host([near][away]) { opacity: 0; } :host([disabled]) { cursor: default; --got: var(--pro-off); } :host([disabled]) :is(.thumb, .loaded) { display: none; } :host([disabled]) .edge { cursor: default; } :host([disabled]) .edge::after { border-color: var(--pro-off); }
  `);
  // The clock moves it, so its place is set and nothing is drawn again.
  get time() { return this._p.time; }
  set time(v) { v = Number(v); if (Number.isNaN(v) || this.hand) return; this._p.time = v; if (this._built) this.goesTo(); }
  // { start, end, kind: 'kept' | 'cut' | 'chapter' | 'speaker', label, color }
  set bands(v) { this._bands = v; this.touch(); } get bands() { return this._bands ?? []; }
  set marks(v) { this._marks = v; this.touch(); } get marks() { return this._marks ?? []; }
  // The address of a small picture for a time, while the pointer is over the line.
  frames = null;
  get value() { return { in: this.in, out: this.out }; }
  get frame() { return 1 / (this.fps || 30); }
  say(t) { return this.fps ? timecode(t, this.fps) : minutes(t); }

  build() {
    this.shadowRoot.innerHTML = `<div class="line" role="slider"><div class="rail"></div><i class="out-of a"></i><i class="out-of b"></i><div class="marks"></div><i class="thumb"></i></div><i class="edge in" data-grip="in" role="slider" tabindex="0"></i><i class="edge out" data-grip="out" role="slider" tabindex="0"></i><div class="tip" popover="manual"></div>`;
    const line = this.$('.line');
    this.media = followMedia(this, (m) => {
      if (!m) return;
      if (Number.isFinite(m.duration) && m.duration !== this.length) this.length = m.duration;
      const b = m.buffered; this.buffered = b.length ? b.end(b.length - 1) : 0;
      if (!this.waits) this.time = m.currentTime;
      this.hides();
    });
    let act = null;
    const place = (g, first) => {
      if (first) { const r = this.getBoundingClientRect(); act.t = this.pulled((g.x0 - r.x) / r.width * this.length); return; }
      // Further from the line the hand goes slower, with a mouse as with a finger.
      const far = Math.abs(g.y - g.y0), slow = g.touch || g.fine ? 1 : far > SLOW * 3 ? FINE : far > SLOW * 2 ? 0.25 : far > SLOW ? 0.5 : 1;
      act.free = clamp((act.free ?? act.t) + g.stepX * slow / this.clientWidth * this.length, 0, this.length); act.t = g.free || slow < 1 || g.fine || g.speed ? act.free : this.pulled(act.free);
    };
    drag(this, {
      axis: 'x', swipe: 'y',
      start: (g) => {
        if (this.refuses() || !this.length) return false;
        const grip = g.path.find((n) => n.dataset?.grip)?.dataset.grip;
        act = { grip, from: this.value, was: this.time, t: grip ? this[grip] : 0 };
        this.take(); this.wakes();
        if (!grip) { place(g, true); this.goes(act.t, false); }
        return undefined;
      },
      move: (g) => { place(g); if (act.grip) this.sets(act.grip, act.t); else this.goes(act.t, true); this.shows(act.t, g.touch); },
      end: () => { if (act.grip) this.told(act.from); else this.goes(act.t, false); this.lets(); },
      cancel: () => { if (act.grip) this.restore(act.from); else { this.goes(act.was, false); } this.lets(); },
      click: () => this.lets(),
      double: () => { if (act.grip) { this.restore({ ...act.from, [act.grip]: null }); this.told(act.from); } this.lets(); },
    });
    this.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse' && !this.held && this.length && !this.disabled) { const r = this.getBoundingClientRect(); this.shows(this.pulled(clamp((e.clientX - r.x) / r.width, 0, 1) * this.length)); } });
    for (const t of ['pointerleave', 'pointercancel']) this.addEventListener(t, () => !this.held && this.hidesTip());
    this.addEventListener('keydown', (e) => this.byKey(e));
    line.addEventListener('focus', () => this.hides());
    // Over a video it is there when the pointer is near, when it is paused and when it has the focus.
    this.hear(window, 'pointermove', (e) => { if (!this.near) return; const r = this.getBoundingClientRect(); this.close = e.clientX > r.left - 80 && e.clientX < r.right + 80 && e.clientY > r.top - 80 && e.clientY < r.bottom + 80; this.hides(); });
  }
  connectedCallback() { super.connectedCallback(); this.draw(); }
  disconnectedCallback() { super.disconnectedCallback(); this.media?.stop(); this.hidesTip(); clearTimeout(this.sleeps); }
  wakes() { this.hand = true; }
  lets() { this.hand = false; this.leave(); this.hidesTip(); }
  // Hides a moment after the last thing that asks for it.
  hides() {
    if (!this.near) { this.removeAttribute('away'); return; }
    const m = this.media.media, stay = this.close || this.held || this.matches(':focus-within') || !m || m.paused;
    if (stay) { clearTimeout(this.sleeps); this.sleeps = 0; this.removeAttribute('away'); } else this.sleeps ||= setTimeout(() => { this.sleeps = 0; this.toggleAttribute('away', true); }, 600);
  }

  // A mark within six pixels takes the pointer.
  pulled(t) { const px = this.length / Math.max(1, this.clientWidth); let best = null; for (const m of this.marks) { const far = Math.abs(m.time - t) / px; if (far <= PULL && (!best || far < best.far)) best = { far, t: m.time }; } return clamp(best?.t ?? t, 0, this.length); }
  goes(t, scrub) { t = clamp(t, 0, this.length); this._p.time = t; this.goesTo(); this.media.seek(t); this.emit('seek', { time: t, scrub }); }
  sets(which, t) { t = clamp(t, 0, this.length); this[which] = which === 'in' ? Math.min(t, (this.out ?? this.length) - this.frame) : Math.max(t, (this.in ?? 0) + this.frame); this.emit('input', { value: this.value }); }
  told(from) { const to = this.value; if (from.in !== to.in || from.out !== to.out) this.emit('change', { from, to }); }
  restore(v) { this.in = v.in; this.out = v.out; this.emit('input', { value: v }); }

  byKey(e) {
    if (this.disabled || !this.length || e.metaKey || e.ctrlKey || e.altKey) return;
    const grip = e.composedPath()[0].dataset?.grip, f = this.frame, by = { ArrowLeft: -1, ArrowRight: 1, ArrowDown: -1, ArrowUp: 1 }[e.key], from = this.value, now = grip ? this[grip] : this.time;
    let to = by ? now + by * f * (e.shiftKey ? 1 : 10) : { PageUp: now + 10, PageDown: now - 10, Home: 0, End: this.length }[e.key];
    if (/^\d$/.test(e.key) && !grip) to = Number(e.key) / 10 * this.length;
    const edge = { i: 'in', o: 'out' }[e.key.toLowerCase()];
    if (edge) { this.sets(edge, this.time); this.told(from); } else if (grip && /^(Delete|Backspace)$/.test(e.key)) { this.restore({ ...from, [grip]: null }); this.told(from); this.$('.line').focus(); } else if (to === undefined) return;
    else if (grip) { this.sets(grip, to); this.run(from, (was) => this.told(was)); } else this.goes(to, false);
    e.preventDefault(); e.stopPropagation();
  }

  // The time under the pointer, the name of what is there, and a picture of it.
  shows(t, touch) {
    const tip = this.$('.tip'), r = this.getBoundingClientRect(), mark = this.marks.find((m) => Math.abs(m.time - t) < 1e-6), part = this.bands.find((p) => p.label && t >= p.start && t < p.end), url = this.frames?.(t) ?? '', name = mark?.label ?? part?.label ?? '';
    if (!tip.firstChild) tip.innerHTML = '<img alt="" hidden><span class="name"></span><span class="at"></span>';
    const img = tip.querySelector('img'); img.hidden = !url; if (url && img.getAttribute('src') !== url) img.src = url;
    tip.querySelector('.name').textContent = name; tip.querySelector('.name').hidden = !name; tip.querySelector('.at').textContent = this.say(t);
    if (!tip.matches(':popover-open')) tip.showPopover();
    const w = tip.offsetWidth, h = tip.offsetHeight, x = r.x + t / this.length * r.width, top = r.y + r.height / 2 - h - (touch ? 42 : 12); // A finger covers what is so near.
    tip.style.left = `${clamp(x - w / 2, 4, innerWidth - w - 4)}px`; tip.style.top = `${top < 4 ? r.y + r.height / 2 + 12 : top}px`;
  }
  hidesTip() { const tip = this.$?.('.tip'); if (tip?.matches(':popover-open')) tip.hidePopover(); }
  goesTo() {
    const t = this.length ? clamp(this.time / this.length, 0, 1) : 0, line = this.$('.line');
    line.style.setProperty('--t', t.toFixed(5));
    const says = `${this.say(this.time)} of ${this.say(this.length)}`;
    if (says !== this.said) { this.said = says; line.setAttribute('aria-valuenow', Math.round(this.time * 100) / 100); line.setAttribute('aria-valuetext', says); }
  }
  draw() {
    const line = this.$('.line'), at = (t) => (this.length ? clamp(t / this.length, 0, 1) * 100 : 0), rail = this.$('.rail');
    this.media.find(beside(this));
    const part = (p) => `<i class="part ${esc(p.kind ?? 'kept')}" data-css="left:${at(p.start)}%;width:${at(p.end) - at(p.start)}%${p.color ? `;--c:${esc(tint(p.color))}` : ''}"></i>`;
    // Speakers lie under what was played; what is cut and where a chapter ends is seen over it.
    const html = `${this.bands.filter((p) => p.kind === 'speaker').map(part).join('')}<i class="loaded" data-css="width:${at(this.buffered)}%"></i><i class="got"></i>${this.bands.filter((p) => p.kind === 'cut' || p.kind === 'chapter').map(part).join('')}`;
    if (html !== this.kept) { this.kept = html; setHtml(rail, html); }
    setHtml(this.$('.marks'), this.marks.map((m) => `<i class="mark" data-css="left:${at(m.time)}%"></i>`).join(''));
    line.setAttribute('aria-label', named(this)); line.setAttribute('aria-valuemin', 0); line.setAttribute('aria-valuemax', this.length); this.standing(line);
    for (const k of ['in', 'out']) { const el = this.$(`.edge.${k}`), v = this[k]; el.hidden = v === null; el.style.left = `${at(v ?? 0)}%`; el.setAttribute('aria-label', k === 'in' ? 'Begins at' : 'Ends at'); el.setAttribute('aria-valuenow', v ?? 0); el.setAttribute('aria-valuemin', 0); el.setAttribute('aria-valuemax', this.length); el.setAttribute('aria-valuetext', this.say(v ?? 0)); this.standing(el); }
    const [a, b] = [this.$('.out-of.a'), this.$('.out-of.b')]; a.hidden = this.in === null; b.hidden = this.out === null; a.style.cssText = `left:0;width:${at(this.in ?? 0)}%`; b.style.cssText = `right:0;width:${100 - at(this.out ?? this.length)}%`;
    this.goesTo(); this.hides();
  }
}
ProScrub.define('pro-scrub');
