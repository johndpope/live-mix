// A tempo tapped in, and a control that springs back to nought when it is let go.
import { ProElement, ValueElement, sheet, named } from '../core/element.js';
import { drag, wheel, whole } from '../core/gesture.js';
import { byTab, keyOf } from '../core/keys.js';
import { isPress } from '../core/press.js';
import { clamp, say } from '../core/value.js';
import { icon } from '../core/icons.js';
import { rowCss, labelHtml } from './numbers.js';
import { drawName, setText } from './lines.js';
import { readout } from '../core/readout.js';

const OVER = 2000; // Milliseconds without a tap, after which the next one begins anew.
const GAPS = 8;

// The middle one of the last gaps is the tempo, so one tap that was late does not
// pull it. It is told from the second tap on, and is one change.
export class ProTap extends ValueElement {
  static focuses = true;
  static says = 'Finds a tempo from how fast it is tapped.';
  static help = { mouse: [['Click in time', 'Sets the tempo'], ['Esc', 'Back to what it was']], finger: [['Tap in time', 'Sets the tempo']] };
  static props = { ...ValueElement.props, label: 'Tap', value: 120, min: 20, max: 300, unit: 'BPM', keys: '' };
  static css = sheet(`
    :host { display: inline-flex; min-width: 0; vertical-align: top; }
    button { position: relative; display: inline-flex; align-items: center; justify-content: center; gap: var(--pro-space); width: 100%; height: var(--pro-row); padding: 0 8u; border-radius: var(--pro-corners, var(--pro-radius)); background: var(--pro-raised); box-shadow: inset 0 0 0 1px var(--pro-edge); white-space: nowrap; touch-action: pan-y; }
    @hover { button:hover { box-shadow: inset 0 0 0 1px var(--pro-text); } }
    button:active, .hit { background: var(--pro-accent); color: var(--pro-on-accent); } :is(button:active, .hit) .unit { color: inherit; }
    .l { min-width: 0; overflow: hidden; text-overflow: ellipsis; } .l:empty { display: none; } .number { flex: none; min-width: 7.25ch; text-align: right; }
    .counts { padding-bottom: 4u; } .pips { position: absolute; left: 6u; right: 6u; bottom: 1u; display: flex; justify-content: space-between; } .pips i { width: 3u; height: 3u; border-radius: 50%; box-shadow: inset 0 0 0 1px currentColor; } .pips .is { background: currentColor; }
    [aria-disabled=true], [aria-disabled=true]:active { background: none; color: var(--pro-off); box-shadow: inset 0 0 0 1px var(--pro-line); } [aria-disabled=true] .unit { color: inherit; }
  `);
  constructor() { super(); this._taps = []; this._key = keyOf(this, () => this.tap()); }
  build() {
    this.shadowRoot.innerHTML = `<button type="button"><span class="l"></span><span class="number"><span class="n"></span><span class="unit"></span></span><span class="pips" aria-hidden="true">${'<i></i>'.repeat(GAPS)}</span></button>`;
    const b = this.$('button');
    // It counts as it goes down: the way up comes at any time.
    drag(b, { start: () => { this.tap(); return false; } });
    b.addEventListener('click', (e) => { if (!e.detail) this.tap(); });
    // A finger that went on to scroll the page did not tap.
    b.addEventListener('pointercancel', () => this.untap());
    b.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && this._taps.length) this.over(true); else if (isPress(e) && !e.metaKey && !e.ctrlKey) { if (!e.repeat) this.tap(); } else return;
      e.preventDefault(); e.stopPropagation();
    });
    b.addEventListener('keyup', (e) => { if (e.key === ' ' && byTab(b)) e.preventDefault(); });
    b.addEventListener('blur', () => this.over());
  }
  connectedCallback() { super.connectedCallback(); this._key(); }
  disconnectedCallback() { this.over(); super.disconnectedCallback(); this._key(); }
  tap() {
    if (this.refuses()) return;
    const now = performance.now();
    if (now - (this._taps.at(-1) ?? now) > OVER) this.over();
    this._taps = [...this._taps, now].slice(-GAPS - 1);
    this.reckon();
    clearTimeout(this._ends); this._ends = setTimeout(() => this.over(), OVER);
    clearTimeout(this._dark); this._hit = true; this._dark = setTimeout(() => { this._hit = false; this.touch(); }, 90);
    this.touch();
  }
  // The middle one of the gaps there are, once there is one.
  reckon() { const gaps = this._taps.slice(1).map((t, i) => t - this._taps[i]).sort((a, b) => a - b); if (gaps.length) { this.begin(); this.live(60000 / gaps[gaps.length >> 1]); } return gaps.length > 0; }
  untap() { if (!this._taps.length) return; if (this._taps.length < 3) { this.over(true); return; } this._taps.pop(); this.reckon(); this.touch(); }
  over(back) { clearTimeout(this._ends); if (!this._taps.length) return; this._taps = []; this.done(back); this.touch(); }
  draw() {
    const b = this.$('button'), [n, unit] = this.parts, count = this._taps.length;
    setText(this.$('.l'), this.label); setText(this.$('.n'), n); setText(this.$('.unit'), unit && ` ${unit}`);
    b.className = `${this._hit ? 'hit' : ''}${count ? ' counts' : ''}`;
    this.$('.pips').hidden = !count; [...this.$('.pips').children].forEach((p, i) => p.classList.toggle('is', i < count));
    b.setAttribute('aria-label', `${named(this)}, ${this.text}`);
    this.standing(b); this._key();
  }
}

const NOTCH = 12; // Pixels.
const RIBS = 24;

// It is pulled aside and springs back: for shuttling, for bending a pitch, for a
// nudge. It holds no value, so nothing it does is undone. `look="wheel"` is a drum
// with no ends, that tells how many notches it went.
export class ProJog extends ProElement {
  static says = 'Is pulled aside and springs back when it is let go.';
  static help = { mouse: [['Drag', 'Further is more'], ['Let go', 'Back to nought'], ['← →, held', 'A quarter more each time']], finger: [['Drag', 'Further is more'], ['Let go', 'Back to nought']] };
  static props = { label: '', value: 0, min: -1, max: 1, power: 2, look: 'bar', words: 'Back,Forward', bare: false, disabled: false, why: '' };
  static css = sheet(`${rowCss}
    .way { position: relative; width: 160u; max-width: 100%; height: var(--pro-row); background: var(--pro-sunken); border-radius: var(--pro-radius); box-shadow: inset 0 0 0 1px var(--pro-edge); cursor: ew-resize; touch-action: pan-y; }
    @hover { .way:hover { box-shadow: inset 0 0 0 1px var(--pro-text); } } :host([held]) .way { box-shadow: inset 0 0 0 1px var(--pro-accent); }
    .way::after { content: ""; position: absolute; inset: calc((var(--pro-row) - var(--pro-grip)) / 2) 0; }
    .bar .way::before { content: ""; position: absolute; left: 50%; top: 4u; bottom: 4u; width: 1px; background: var(--pro-edge); }
    .fill { position: absolute; top: calc(50% - 2u); height: 4u; left: min(50%, var(--x)); right: min(50%, 100% - var(--x)); background: var(--pro-accent); }
    .way > .icon { position: absolute; top: calc(50% - 8u); left: 2u; width: 16u; height: 16u; color: var(--pro-muted); stroke: currentColor; } .way > .icon + .icon { left: auto; right: 2u; }
    .thumb { position: absolute; top: calc(50% - 8u); left: calc(var(--x) - 5u); width: 10u; height: 16u; border-radius: 2u; background: var(--pro-text); }
    .back .thumb { transition: left var(--pro-quick); } .back .fill { transition: left var(--pro-quick), right var(--pro-quick); }
    .in { display: contents; } .drum { width: 100%; height: 100%; overflow: hidden; border-radius: inherit; stroke: var(--pro-edge); stroke-width: 1; } .mid { position: absolute; left: calc(50% - 1px); top: 3u; bottom: 3u; width: 2px; background: var(--pro-accent); }
    .bar :is(.drum, .mid), .wheel :is(.thumb, .fill, .icon) { display: none; } :host([held]) .drum { stroke: var(--pro-text); }
    :host([disabled]) .way { cursor: default; box-shadow: inset 0 0 0 1px var(--pro-line); background: none; } :host([disabled]) :is(.thumb, .mid) { background: var(--pro-off); } :host([disabled]) .fill, :host([disabled]) .bar .way::before { background: var(--pro-line); } :host([disabled]) .way > .icon { color: var(--pro-off); } :host([disabled]) .drum { stroke: var(--pro-line); }
  `);
  get text() { if (!this.value) return 'Still'; const [back, on] = this.words.split(','); return `${this.value < 0 ? back : on} ${say(Math.abs(this.value), { digits: 2 })}`; }
  build() {
    this.shadowRoot.innerHTML = `${labelHtml}<div class="in"><div class="way" role="slider">${icon('left')}${icon('right')}<div class="fill"></div><div class="thumb"></div><svg class="drum" preserveAspectRatio="none" viewBox="0 0 100 10"><path vector-effect="non-scaling-stroke"/></svg><i class="mid"></i></div></div>`;
    const way = this.$('.way'), wheels = () => this.look === 'wheel';
    this._turned = 0;
    let at = 0, last = 0, key = null, notch = whole();
    // Each notch is told with how fast they come, in notches a second.
    const roll = (steps, now) => { const n = notch(steps); this._turned += steps; this.draw(); if (n) { this.emit('by', { steps: n, speed: Math.round(Math.abs(n) / Math.max(1, now - last) * 10000) / 10 }); last = now; } };
    this.back = () => { key = null; readout.hide(); if (!this.held) return; if (this.value) this.set(0); this.leave(); };
    drag(way, {
      axis: 'x', swipe: 'y',
      start: (g) => { if (this.refuses()) return false; at = 0; last = g.event.timeStamp; notch = whole(); this.take(); return undefined; },
      move: (g) => {
        if (wheels()) { roll(g.stepX / NOTCH, g.event.timeStamp); return; }
        at = clamp(at + g.stepX / (way.clientWidth / 2), -1, 1);
        this.set(at); if (g.touch) readout.at(g, this.text);
      },
      end: () => this.back(), click: () => this.back(), cancel: () => this.back(),
    });
    way.addEventListener('keydown', (e) => {
      const d = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key];
      if (!d || e.metaKey || e.ctrlKey || e.altKey) return;
      e.preventDefault(); e.stopPropagation();
      if (this.refuses()) return;
      if (wheels()) { roll(d, e.timeStamp); return; }
      this.take(); const from = e.key === key ? Math.abs(this.value) / this.end(d) : 0; key = e.key;
      this.value = clamp(d * (from + 0.25), -1, 1) * this.end(d); this.emit('input', { value: this.value });
    });
    way.addEventListener('keyup', (e) => { if (e.key === key) this.back(); });
    way.addEventListener('blur', () => this.back());
    wheel(way, (n) => { if (wheels() && !this.disabled) roll(n / 3, performance.now()); });
  }
  disconnectedCallback() { super.disconnectedCallback(); this.back?.(); }
  end(way) { return Math.abs(way < 0 ? this.min : this.max); }
  // Small near the middle, so a slow pull is a small one.
  set(p) { const v = Math.sign(p) * Math.abs(p) ** this.power * this.end(p); if (v === this.value) return; this.value = v; this.emit('input', { value: v }); }
  draw() {
    drawName(this);
    const way = this.$('.way'), { value } = this, p = value ? Math.sign(value) * (Math.abs(value) / this.end(value)) ** (1 / this.power) : 0;
    this.$('.in').className = `in ${this.look} ${this.held ? '' : 'back'}`;
    // The thumb stays whole inside the frame at both ends.
    way.style.setProperty('--x', `calc(50% + ${p.toFixed(4)} * (50% - 8 * var(--pro-u)))`);
    if (this.look === 'wheel') {
      // Ribs on a drum: they stand closer together where it turns away.
      let d = '';
      for (let i = 0; i < RIBS; i += 1) { const a = ((i + this._turned) / RIBS * 2 + 200) % 2 - 0.5; if (a < 0.5) d += `M${(50 + 50 * Math.sin(a * Math.PI)).toFixed(2)} 0V10`; }
      this.$('.drum path').setAttribute('d', d);
    }
    way.setAttribute('aria-label', named(this, 'Jog')); way.setAttribute('aria-valuemin', this.min); way.setAttribute('aria-valuemax', this.max); way.setAttribute('aria-valuenow', value); way.setAttribute('aria-valuetext', this.text);
    this.standing(way);
  }
}
ProTap.define('pro-tap'); ProJog.define('pro-jog');
