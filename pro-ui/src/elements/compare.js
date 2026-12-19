// Two pictures of the same thing, one against the other.
import { ValueElement, sheet, named } from '../core/element.js';
import { drag, pinch } from '../core/gesture.js';
import { onFrame } from '../core/clock.js';
import { readout } from '../core/readout.js';
import { sized, waits } from '../core/sized.js';
import { clamp, snapTo } from '../core/value.js';
import { softly, takesSpace } from '../core/press.js';

const LEAST = 120; // Pixels each picture has at the least when they stand next to each other.
const NAMED = 60; // A side that is narrower than this has no room for its name.
const FRAME = 1 / 60;

export class ProCompare extends ValueElement {
  static props = { ...ValueElement.props, value: 50, default: 50, unit: '%', way: 'wipe', names: 'Before,After', down: false, syncs: false, zoom: 1, panX: 0, panY: 0 };
  static says = 'Shows two pictures of the same thing against each other.';
  static help = {
    mouse: [['Drag the line', 'Uncovers the one or the other'], ['← →', 'The same, ⇧ finer'], ['Double-click the line', 'Puts it in the middle'], ['Hold the picture or Space', 'Shows the other, where it flips'], ['⌘ wheel', 'Zooms both']],
    finger: [['Drag the line', 'Uncovers the one or the other'], ['Hold the picture', 'Shows the other, where it flips'], ['Two fingers', 'Zoom both']],
  };
  static css = sheet(`
    :host { display: block; position: relative; overflow: hidden; background: var(--pro-stage); --v: 50; }
    .view { display: grid; grid: 100% / 100%; height: 100%; } .side { position: relative; grid-area: 1 / 1; min-width: 0; min-height: 0; overflow: hidden; } .in { height: 100%; transform-origin: 0 0; } ::slotted(*) { display: block; width: 100%; height: 100%; object-fit: contain; }
    :host([data-way=wipe]) .a { z-index: 1; clip-path: inset(0 calc(100% - var(--v) * 1%) 0 0); } :host([data-way=wipe][down]) .a { clip-path: inset(0 0 calc(100% - var(--v) * 1%) 0); }
    :host([data-way=mix]) .b { opacity: calc(var(--v) / 100); } :host([data-way=flip]:not([flipped])) .b, :host([data-way=flip][flipped]) .a { visibility: hidden; }
    :host([data-way=side]) .view { grid: 100% / 1fr 1fr; gap: 2px; } :host([data-way=side]) .b { grid-area: 1 / 2; } :host([data-way=side][down]) .view { grid: 1fr 1fr / 100%; } :host([data-way=side][down]) .b { grid-area: 2 / 1; }
    .line, .hold { position: absolute; z-index: 2; } .line { display: none; touch-action: none; --edge: var(--pro-over-edge); } .line:focus-visible, .hold:focus-visible { outline: none; }
    :host([data-way=wipe]) .line { display: block; top: 0; bottom: 0; left: calc(var(--v) * 1%); width: var(--pro-grip); margin-left: calc(var(--pro-grip) / -2); cursor: ew-resize; } :host([data-way=wipe][down]) .line { inset: calc(var(--v) * 1%) 0 auto; width: auto; height: var(--pro-grip); margin: calc(var(--pro-grip) / -2) 0 0; cursor: ns-resize; }
    .line::before { content: ""; position: absolute; left: calc(50% - .5px); top: 0; bottom: 0; width: 1px; background: var(--pro-over); box-shadow: 0 0 0 1px color-mix(in srgb, var(--edge) 60%, transparent); } :host([down]) .line::before { inset: calc(50% - .5px) 0 auto; width: auto; height: 1px; }
    .line i { position: absolute; left: calc(50% - 12u); top: calc(50% - 12u); width: 24u; height: 24u; border-radius: 50%; border: 2px solid var(--pro-over); background: color-mix(in srgb, var(--edge) 45%, transparent); box-shadow: 0 0 0 1px color-mix(in srgb, var(--edge) 60%, transparent); } .line:focus-visible i { outline: 2px solid var(--pro-over); outline-offset: 2px; box-shadow: 0 0 0 5px var(--edge); } @hover { .line:hover i { background: var(--edge); } } :host([held]) .line i { background: var(--edge); }
    :host([data-way=mix]) .line { display: block; left: 24u; right: 24u; bottom: 4u; height: var(--pro-grip); cursor: ew-resize; } :host([data-way=mix]) .line::before { inset: calc(50% - .5px) 0 auto; width: auto; height: 1px; } :host([data-way=mix]) .line i { left: calc(var(--v) * 1% - 8u); top: calc(50% - 8u); width: 16u; height: 16u; }
    .hold { display: none; inset: 0; width: 100%; touch-action: pan-y; } :host([data-way=flip]) .hold { display: block; } .hold:focus-visible { box-shadow: inset 0 0 0 2px var(--pro-over), inset 0 0 0 3px var(--pro-over-edge); }
    .name { position: absolute; z-index: 3; top: 6u; max-width: calc(50% - 12u); padding: 1px 6u; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; pointer-events: none; font-size: var(--pro-label-size); color: var(--pro-over); background: color-mix(in srgb, var(--pro-over-edge) 67%, transparent); border-radius: 2px; } .name.one { left: 6u; } .name.two { right: 6u; }
    :host([down]) .name.two { top: auto; bottom: 6u; } :host([down]) .name { max-width: calc(100% - 12u); } :host([disabled]) .line i { display: none; } /* The line of a mix has no other sign of how much it is. */ :host([data-way=mix][disabled]) .line { opacity: .6; } :host([data-way=mix][disabled]) .line i { display: block; border-width: 1px; }
  `);
  build() {
    this.shadowRoot.innerHTML = '<div class="view"><div class="side a"><div class="in"><slot name="a"></slot></div></div><div class="side b"><div class="in"><slot name="b"></slot></div></div></div><button class="hold"></button><div class="line" role="slider"><i></i></div><span class="name one"></span><span class="name two"></span>';
    const line = this.$('.line'), hold = this.$('.hold');
    // The line stays under the hand, so it goes by less than the step of a key.
    const goes = (g) => { this.live(snapTo(this.sum, 0.01), { free: true }); if (this.kind === 'mix') { const { height, top } = line.getBoundingClientRect(); readout.at(g, this.as(Math.round(this.value)), top + height / 2 - this.$('.line i').offsetHeight / 2); } };
    const jumps = (g) => { const r = line.getBoundingClientRect(), x = (g.x - r.x) / r.width * 100; if (this.kind !== 'mix' || Math.abs(x - this.value) / 100 * r.width <= this.$('.line i').offsetWidth / 2) return; this.sum = clamp(x, 0, 100); this.live(snapTo(this.sum, 0.01), { free: true }); };
    const over = (back) => { readout.hide(); this.done(back); };
    drag(line, {
      start: (g) => { if (this.refuses()) return false; this.begin(); this.sum = this.value; line.focus(softly); if (!g.touch) jumps(g); return undefined; },
      move: (g) => { const down = this.down && this.kind === 'wipe', r = (this.kind === 'mix' ? line : this).getBoundingClientRect(); this.sum += (down ? g.stepY / r.height : g.stepX / r.width) * 100; goes(g); },
      end: () => over(), click: (g) => { if (g.touch) jumps(g); over(); }, cancel: () => over(true), double: () => { readout.hide(); this.reset(); },
    });
    line.addEventListener('keydown', (e) => this.byKey(e));
    // The other one, for as long as it is held.
    const flips = (on) => { if (on === this.flipped || (on && this.disabled)) return; this.toggleAttribute('flipped', on); this.draw(); this.emit('press', { value: on ? 'b' : 'a' }); };
    drag(hold, { swipe: 'y', start: () => (this.refuses() ? false : flips(true)), end: () => flips(false), click: () => flips(false) });
    hold.addEventListener('keydown', (e) => { if (e.key !== 'Enter' && !takesSpace(e)) return; e.preventDefault(); e.stopPropagation(); if (!e.repeat) flips(e.key === ' ' || !this.flipped); });
    hold.addEventListener('keyup', (e) => { if (e.key === ' ') { e.preventDefault(); flips(false); } });
    hold.addEventListener('blur', () => flips(false)); this.hear(window, 'blur', () => flips(false));
    // Two stages keep to one view, whichever is moved. Anything else is zoomed here.
    this.addEventListener('zoom', (e) => { if (e.target === this || this.follows) return; const other = this.kids.find((k) => k !== e.target && k.viewTo && !k.contains(e.target)); if (!other) return; this.follows = true; other.viewTo(e.detail.zoom, e.detail.panX, e.detail.panY); this.follows = false; });
    pinch(this, { start: () => !this.staged, move: (s) => this.zoomBy(s.stepScale, s.x, s.y, s.stepX, s.stepY) });
    this.addEventListener('wheel', (e) => { if (e.ctrlKey || e.metaKey || this.zoom <= 1 || this.staged) return; e.preventDefault(); this.zoomBy(1, 0, 0, -e.deltaX, -e.deltaY); }, { passive: false });
    for (const s of this.shadowRoot.querySelectorAll('slot')) s.addEventListener('slotchange', () => this.pairs());
    sized(this, () => this.draw());
  }
  connectedCallback() { super.connectedCallback(); this.pairs(); }
  disconnectedCallback() { super.disconnectedCallback(); this.parts_(); }
  get flipped() { return this.hasAttribute('flipped'); }
  get kids() { return [...this.children]; }
  get staged() { return this.kids.some((k) => k.localName === 'pro-stage'); }
  // Next to each other they need room. Without it, it is a wipe.
  get kind() { return this.way === 'side' && (this.down ? this.clientHeight : this.clientWidth) < LEAST * 2 + 2 ? 'wipe' : this.way; }

  // The point under the pointer stays where it is, and no edge comes inside.
  zoomBy(by, x, y, dx, dy) {
    const r = this.$('.side').getBoundingClientRect(), z = clamp(this.zoom * by, 1, 16), px = (x - r.x) / r.width * 100, py = (y - r.y) / r.height * 100, k = z / this.zoom, least = 100 - 100 * z;
    const to = (pan, p, d) => clamp(p - (p - pan) * k + d, least, 0);
    this.panX = to(this.panX, by === 1 ? 0 : px, dx / r.width * 100); this.panY = to(this.panY, by === 1 ? 0 : py, dy / r.height * 100); this.zoom = z;
    this.emit('zoom', { zoom: z, panX: this.panX, panY: this.panY });
  }

  // Two videos play as one: the second goes along with the first, without its sound.
  pairs() {
    const [a, b] = ['a', 'b'].map((n) => { const el = this.querySelector(`[slot=${n}]`); return el?.localName === 'video' ? el : el?.querySelector('video'); });
    if (this.pair?.a === a && this.pair?.b === b && this.pair?.on === this.syncs) return;
    this.parts_(); if (!this.syncs || !a || !b || !this.isConnected) return;
    const muted = b.muted, goes = () => { if (a.readyState && b.readyState && Math.abs(a.currentTime - b.currentTime) > FRAME) b.currentTime = a.currentTime; };
    let off = null;
    // A small drift is caught up with by the speed, which nobody sees; a jump is not.
    const runs = () => { const far = a.currentTime - b.currentTime; if (Math.abs(far) > 0.25) goes(); else b.playbackRate = a.playbackRate * (Math.abs(far) > FRAME ? 1 + Math.sign(far) * 0.06 : 1); };
    const hear = (e) => { if (a.paused) { b.pause(); off?.(); off = null; if (e.type !== 'timeupdate') goes(); } else { if (b.paused) b.play().catch(() => {}); off ??= onFrame(this, runs); if (e.type === 'seeking') goes(); } };
    const heard = [[a, ['play', 'playing', 'pause', 'seeking', 'seeked', 'ratechange', 'loadeddata']], [b, ['loadeddata']]];
    for (const [el, types] of heard) for (const t of types) el.addEventListener(t, hear);
    b.muted = true; this.pair = { a, b, on: true, off: () => { off?.(); b.muted = muted; for (const [el, types] of heard) for (const t of types) el.removeEventListener(t, hear); } }; hear({ type: 'loadeddata' });
  }
  parts_() { this.pair?.off(); this.pair = null; }

  get text() { const [a, b] = this.called; return this.kind === 'mix' ? `${Math.round(this.value)} percent ${b}` : `${a} and ${b}, ${Math.round(this.value)} percent`; }
  get called() { const [a = '', b = ''] = this.names.split(',').map((n) => n.trim()); return [a, b]; }
  draw() {
    const kind = this.kind, [a, b] = this.called, line = this.$('.line'), hold = this.$('.hold'), size = this.down ? this.clientHeight : this.clientWidth, v = this.value;
    this.dataset.way = kind; this.style.setProperty('--v', v);
    const move = this.zoom === 1 ? '' : `translate(${this.panX}%, ${this.panY}%) scale(${this.zoom})`; for (const el of this.shadowRoot.querySelectorAll('.in')) el.style.transform = move;
    // A name goes when its side has no room for it, and where one is shown at a time only that one has its name.
    const room = kind === 'wipe' ? [v / 100 * size, (1 - v / 100) * size] : kind === 'flip' ? [this.flipped ? 0 : size, this.flipped ? size : 0] : kind === 'mix' ? [v < 100 ? size : 0, v > 0 ? size : 0] : [size / 2, size / 2];
    for (const [sel, text, wide] of [['.name.one', a, room[0]], ['.name.two', b, room[1]]]) { const el = this.$(sel); el.hidden = !text || wide < NAMED; el.textContent = el.title = text; if (kind === 'wipe' && !this.down) el.style.maxWidth = `${Math.max(0, wide - 20)}px`; else el.style.maxWidth = ''; }
    this.aria(line); line.setAttribute('aria-orientation', this.down && kind === 'wipe' ? 'vertical' : 'horizontal'); line.setAttribute('aria-label', named(this, `${a} and ${b}`));
    this.standing(hold); hold.setAttribute('aria-pressed', this.flipped); hold.setAttribute('aria-label', [this.label, `shows ${this.flipped ? b : a}, hold for ${this.flipped ? a : b}`].filter(Boolean).join(', '));
    this.pairs();
  }
}
waits(ProCompare, (c) => c._built && c.clientWidth > 0 && c.clientHeight > 0, { each: ['zoomBy'] });
ProCompare.define('pro-compare');
