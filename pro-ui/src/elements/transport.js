// Where it is, and the buttons that make it go. Neither holds a clock: they show what
// a timeline, a video or the app says, and ask for what a person wants.
import { ProElement, ValueElement, sheet, esc, named, wordsOf } from '../core/element.js';
import { drag } from '../core/gesture.js';
import { clamp, broad } from '../core/value.js';
import { icon } from '../core/icons.js';
import { onFrame } from '../core/clock.js';
import { pageKeys, seen } from '../core/keys.js';
import { roving } from '../core/roving.js';
import { tell } from '../core/text.js';
import { down } from '../core/tint.js';
import { sized } from '../core/sized.js';
import { softly } from '../core/press.js';
import { beside } from '../core/tree.js';
import { timeOf, withFrames } from './timeline-time.js';
import { stride } from './timeline-keys.js';
import { readout } from '../core/readout.js';
import './press.js';
import { signOf } from './lines.js';
import { stateWord } from './state.js';

const media = (el) => el instanceof HTMLMediaElement;
const MEDIA = ['play', 'pause', 'ended', 'ratechange', 'seeked', 'timeupdate', 'durationchange', 'loadedmetadata'];
// Goes along with what `for` names, and lets go of what it named before.
function follow(el, hear) {
  const to = el.isConnected ? beside(el) : null, types = (x) => (media(x) ? MEDIA : ['view', 'follow']);
  if (to === el._of) return to;
  for (const t of el._of ? types(el._of) : []) el._of.removeEventListener(t, hear);
  el._of = to; for (const t of to ? types(to) : []) to.addEventListener(t, hear);
  return to;
}

export class ProTime extends ValueElement {
  static focuses = true;
  static says = 'Where it is, large. It is dragged, typed in or only read.';
  static help = { mouse: [['Drag sideways', 'Goes along, a frame for two pixels'], ['⇧', 'Finer'], ['Click', 'Types a place: 1:30, +2, −10f'], ['↑ ↓', 'The part the caret is in']], finger: [['Drag sideways', 'Goes along'], ['Tap', 'Types a place']] };
  static props = { ...ValueElement.props, label: 'Position', max: Infinity, unit: 'time', units: 'timecode', choices: '', tempo: 120, meter: '4/4', offset: 0, for: '', of: null, remaining: false, size: '', readonly: false };
  static css = sheet(`
    :host { display: inline-flex; align-items: center; gap: 2u; height: calc(var(--pro-time-size) + 8u); vertical-align: top; } :host([size=small]) { height: var(--pro-row); }
    .box { position: relative; display: flex; align-items: baseline; height: 100%; padding: 0 6u; border-radius: var(--pro-radius); font: var(--pro-time-size)/calc(var(--pro-time-size) + 8u) var(--pro-figures); font-variant-numeric: tabular-nums; white-space: pre; cursor: ew-resize; touch-action: pan-y; } :host([size=small]) .box { font-size: var(--pro-number-size); line-height: var(--pro-row); } :host([data-lead]) .box { font-size: var(--pro-lead-size); font-weight: 600; }
    .t { min-width: calc(var(--n, 8) * 1ch); text-align: right; } .z, .of { color: var(--pro-muted); } @hover { .box:hover { background: var(--pro-raised); } } :host([held]) .box { background: var(--pro-raised); } :host(:is([readonly], [disabled])) .box { cursor: default; background: none; } :host([disabled]) :is(.box, .z) { color: var(--pro-off); }
    /* The field stands on the time alone, with its letters where they were, and says that it is typed in as every field does. */
    input { position: absolute; z-index: 1; inset: 0 auto 0 -2u; width: calc(var(--n, 8) * 1ch + 11u); padding: 0 3u 0 6u; border: 0; border-radius: var(--pro-radius); background: var(--pro-field); box-shadow: inset 0 0 0 1px var(--tells), 0 0 0 1px var(--tells); --tells: var(--pro-accent); text-align: right; font: inherit; font-size: max(1em, var(--pro-type-size)); outline: none; cursor: text; -webkit-user-select: text; user-select: text; } input:focus-visible { outline: none; } input::selection { background: var(--pro-accent); color: var(--pro-on-accent); } input.wrong { --tells: var(--pro-danger); color: var(--pro-danger); }
    .next { --beyond: calc((var(--pro-small) - var(--pro-grip)) / 2); width: var(--pro-small); height: var(--pro-small); display: grid; place-items: center; color: var(--pro-muted); border-radius: var(--pro-radius); } .next svg { width: 12u; height: 12u; } @hover { .next:hover { color: var(--pro-text); background: var(--pro-raised); } } .next:active { ${down} }
  `);

  build() {
    this.shadowRoot.innerHTML = '<div class="box"><span class="t" aria-hidden="true"><span class="z"></span><span class="n"></span><span class="z"></span></span><span class="of" aria-hidden="true"></span></div><button class="next" hidden></button>';
    const box = this.$('.box'); let at = 0;
    drag(box, {
      swipe: 'y', axis: 'x',
      start: () => { if (this.readonly || this.$('input') || this.refuses()) return false; at = this.value; this.begin(); return undefined; },
      move: (g) => { at = clamp(at + g.stepX * this.least / 2, this.min, this.last); this.live(at, g); },
      end: () => this.commit(), cancel: () => this.cancel(), click: () => { this.done(); this.type(); },
    });
    box.addEventListener('mousedown', (e) => { if (!this.$('input')) e.preventDefault(); });
    box.addEventListener('keydown', (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey || this.readonly || this.disabled || e.target !== box) return;
      const d = { ArrowUp: 1, ArrowDown: -1 }[e.key];
      if (d) this.nudge(this.value + d * stride({ T: this.T, zoom: 20, time: this.value }, e)); else if (e.key === 'Enter') this.type(); else if (/^[\d+−-]$/.test(e.key)) this.type(e.key); else return;
      e.preventDefault(); e.stopPropagation();
    });
    box.addEventListener('focus', () => this.voiced());
    this.$('.next').addEventListener('click', () => { const all = this.units_; this.units = all[(all.indexOf(this.units) + 1) % all.length]; this.emit('units', { value: this.units }); });
    this.turnsByWheel();
    this._hear = (e) => { if (e.type === 'view' && e.detail === 'draw') this.touch(); else this.renew(); };
  }
  disconnectedCallback() { super.disconnectedCallback(); this._stop?.(); this._stop = null; follow(this, this._hear); }

  get units_() { return this.choices.split(/[\s,]+/).filter(Boolean); }
  // The app's own words for a time, as on pro-timeline, or else how it writes one itself.
  get format() { return this._format ?? ((v) => this.T.write(v)); }
  set format(v) { this._T = null; this._key = ''; super.format = v; }
  get T() {
    const tl = media(this._of) ? null : this._of; if (tl?.T && !this.choices && !this._format) return tl.T;
    const by = tl ?? this, how = { units: this.units, fps: by.fps, tempo: by.tempo, meter: by.meter, offset: by.offset, tempos: tl?.tempos, format: this._format }, key = JSON.stringify(how);
    if (this._T?.key !== key) this._T = Object.assign(timeOf(how), { key });
    return this._T;
  }
  // How far it can go, and how long the whole is. `long` is for its width alone, where the length is said beside it.
  get long() { return this._long ?? null; } set long(v) { if (v !== this.long) { this._long = v; this.touch(); } }
  get last() { return Math.min(this.max, this._of ? (media(this._of) ? this._of.duration : this._of.last) || Infinity : Infinity); }
  get whole_() { return this.of ?? (this._of ? (media(this._of) ? this._of.duration : this._of.length) || null : null); }
  get least() { return this.T.bars ? this.T.least * 4 : 1 / this.T.fps; }
  as(v) { return this.T.write(v); }
  get text() { return this.mixed ? 'Mixed' : this.says_(this.value); }
  says_(v) { return this.T.write(this.left ? v - this.whole_ || 0 : v); }
  get parts() { return [this.text, '']; }
  clean(v, { free } = {}) { return clamp(free ? v : this.T.frame(v), this.min, this.last); }
  // Where it counts what is left, a time with a minus is counted from the end, as the one that is shown.
  parse(text) { return this.T.read(text, this.left && /^\s*[-−]/.test(text) ? this.whole_ : this.value); }
  get left() { return this.remaining && this.whole_ !== null; }
  put(v) { super.put(v); const to = this._of; if (media(to)) to.currentTime = this.value; else to?.seek(this.value, true); }

  // What it goes along with has moved: only the words change, so nothing is laid out anew.
  renew() {
    const to = this._of, playing = media(to) && !to.paused;
    if (to && !this.held) this._p.value = media(to) ? to.currentTime : to.time;
    this.words();
    if (playing && !this._stop) this._stop = onFrame(this, () => this.renew()); else if (!playing && this._stop) { this._stop(); this._stop = null; }
    if (!playing && !to?.playing) this.voiced();
  }
  words() {
    if (this.sizes()) this.touch(); // Its length came or changed, and says how far it goes too.
    const text = this.text;
    if (text === this._text) return;
    this._text = text;
    // Minutes and seconds are what is read, so the frames are quiet. Of bars it is the nought in front.
    const T = this.T, [is, frames] = withFrames(T, text), n = T.bars && !T.own ? /^−?0*(?=.)/.exec(text)[0].length : 0;
    [text.slice(0, n), is.slice(n), frames].forEach((s, i) => { this.$('.t').children[i].textContent = s; });
    // A time beyond the length, as before the app has set it back, is no reason to stay wide.
    const most = Math.max(broad(text), this._n); if (this.value <= this._far) this._n = most;
    if (most !== this._most) { this._most = most; this.style.setProperty('--n', most); }
  }
  // It is as wide as the longest there is to say on the way to the end, so nothing moves while it
  // plays, and with another length it gets wider or narrower. Without one there is room for an
  // hour, and then for the longest it has shown. True when this is another than before.
  sizes() {
    const T = this.T, all = this.whole_, long = [this.last, all, this.long].filter((v) => v !== null && Number.isFinite(v)), { left } = this;
    const far = long.length ? Math.max(...long) : T.units === 'timecode' ? 3599 : T.bars ? 999 * T.parts[0].len * T.parts[0].sec : 599, key = `${T.key ?? ''}/${far}/${left}`, was = this._key;
    if (key === was) return false;
    this._key = key; this._far = long.length ? far : Infinity; this._text = this._most = null; this._n = 0;
    for (let i = 0; i <= 24; i += 1) this._n = Math.max(this._n, broad(T.write(far * i / (left ? -24 : 24))));
    return Boolean(was);
  }
  // For a screen reader it is said when it is asked for, and not while it runs.
  voiced() { const b = this.$('.box'); b.setAttribute('aria-valuenow', this.value); b.setAttribute('aria-valuetext', this.text); }
  draw() {
    follow(this, this._hear);
    const b = this.$('.box'), T = this.T, all = this.whole_; this.sizes();
    if (this.readonly) { b.setAttribute('role', 'timer'); b.setAttribute('aria-label', named(this)); b.tabIndex = -1; for (const a of ['aria-valuemin', 'aria-valuemax', 'aria-disabled']) b.removeAttribute(a); } else { b.setAttribute('role', 'spinbutton'); this.aria(b); if (!Number.isFinite(this.max)) b.removeAttribute('aria-valuemax'); }
    this.$('.of').textContent = all === null || this.of === null || this.remaining ? '' : ` / ${T.write(all)}`;
    const next = this.$('.next'), many = this.units_; next.hidden = many.length < 2; if (!next.hidden) { next.innerHTML ||= icon('chevrons'); const to = many[(many.indexOf(this.units) + 1) % many.length]; next.setAttribute('aria-label', `Show ${to}`); next.title = `Show ${to}`; }
    this.renew();
  }

  type(first = '') {
    if (this.disabled || this.readonly || this.$('input')) return;
    const box = this.$('.box'), field = Object.assign(document.createElement('input'), { value: first || (this.mixed ? '' : this.text.replace('−', '-')), autocomplete: 'off', spellcheck: false, enterKeyHint: 'done' });
    field.setAttribute('aria-label', `${this.label}, type a place`); if (this.size !== 'small') field.style.fontSize = 'inherit';
    box.append(field); field.focus(); if (!first) field.select();
    const was = field.value; let over = false;
    const close = (keep) => { if (over) return; over = true; const v = keep && field.value !== was ? this.parse(field.value) : NaN, back = field.matches(':focus'); field.remove(); if (!Number.isNaN(v)) this.change(v); if (back) box.focus(softly); };
    field.addEventListener('keydown', (e) => {
      e.stopPropagation(); if (e.isComposing) return;
      const d = { ArrowUp: 1, ArrowDown: -1 }[e.key];
      if (e.key === 'Enter') close(true); else if (e.key === 'Escape') close(false);
      else if (d) { e.preventDefault(); this.turnPart(field, d); }
    });
    field.addEventListener('blur', () => close(true));
    for (const t of ['pointerdown', 'click', 'change']) field.addEventListener(t, (e) => e.stopPropagation());
    field.addEventListener('input', (e) => { e.stopPropagation(); field.classList.toggle('wrong', field.value.trim() !== '' && Number.isNaN(this.parse(field.value))); });
  }
  // ↑ and ↓ turn hours, minutes, seconds or frames, whichever the caret is in, and the least of them while all of it is chosen.
  turnPart(field, d) {
    const T = this.T, caret = field.selectionStart === 0 && field.selectionEnd === field.value.length ? field.value.length : field.selectionStart, at = this.parse(field.value), left = field.value.slice(0, caret).split(/[:.]/).length - 1, all = field.value.split(/[:.]/).length, from = all - 1 - left;
    if (Number.isNaN(at)) return;
    const p = T.bars ? T.parts[0] : null, one = p ? [0.25 * p.sec, p.beat * p.sec, p.len * p.sec][from] : T.units === 'timecode' ? [1 / T.fps, 1, 60, 3600][from] : T.units === 'clock' ? [0.01, 1, 60, 3600][from] : [0.1, 1][from];
    const text = this.says_(clamp(at + d * one, this.min, this.last)).replace('−', '-'), bits = text.split(/([:.])/), i = Math.max(0, bits.length - 1 - from * 2), start = bits.slice(0, i).join('').length;
    field.value = text; field.setSelectionRange(start, start + bits[i].length);
  }
}

const SPEEDS = [1, 1.5, 2, 3];
const FAR = 80; // Pixels: play is pushed this far for the fastest.
const BUSY = 'The speed stays as it is while it records';
// The keys of its buttons, by the names in the table of commands.
const OF = { start: 'to-start', play: 'play', stop: 'stop', record: 'record' };
const RECORD = { idle: 'Record', arming: 'Getting ready', waiting: 'Next bar', on: '', finishing: 'Finishing', refused: 'Cannot record' };
const NAMES = { start: 'To the start', previous: 'Previous mark', play: 'Play', stop: 'Stop', next: 'Next mark', end: 'To the end', record: 'Record', loop: 'Loop', follow: 'Follow the playhead', metronome: 'Metronome', tap: 'Tap the tempo', speed: 'Back to normal speed', time: 'Position', length: 'Length' };
const ICONS = { start: 'start', previous: 'back', play: 'play', stop: 'stop', next: 'forward', end: 'end', record: 'record', loop: 'loop', metronome: 'metronome', tap: 'tap' };
// A line that is kept in view as it goes.
const FOLLOW = '<svg class="icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4.5 3v10M7.5 8h6M11 5.5L13.500 8 11 10.5"/></svg>';
// What goes into the menu first when there is no room. Play and stop never do.
const GIVE = ['length', 'metronome', 'start', 'end', 'tap', 'speed', 'follow', 'previous', 'next', 'loop', 'time', 'record'];
// A time stands once: while a transport shows it, the timeline it goes along with does not write it over its heads as well.
const showing = new WeakMap(); // The transports that show the time of a timeline.
function once(bar) {
  const tl = bar.clientWidth && !bar.$('pro-time').hidden && bar._of?.localName === 'pro-timeline' ? bar._of : null, was = bar._shows, say = (el, how) => { const all = showing.get(el) ?? new Set(); showing.set(el, all); all[how](bar); el.toggleAttribute('data-timed', all.size > 0); };
  if (tl === was) return;
  if (was) say(was, 'delete'); if (tl) say(tl, 'add'); bar._shows = tl;
}

export class ProTransport extends ProElement {
  static says = 'Play, stop, record and what belongs to them.';
  static help = { mouse: [['{play}', 'Plays and pauses'], ['{play-start}', 'Plays from the start mark'], ['{back} {stop} {faster}', 'Back, stop, forward; again is faster'], ['{stop} with {back} or {faster}', 'One frame'], ['{to-start}', 'To the start'], ['{record}', 'Records']], finger: [['Tap', 'Plays and pauses']] };
  // Play has one more thing to say of itself where it can be pushed.
  hintsFor(path, finger) { return this.push && path.some((n) => n.dataset?.part === 'play') ? [[finger ? 'Tap' : '{play}', 'Plays and pauses'], ['Hold and push right', 'Faster'], ['Push left', 'Slower, and then back'], ...(finger ? [] : [['⌥← ⌥→, held', 'The same by keys']])] : null; }
  static props = {
    for: '', label: 'Transport', parts: 'start play stop', playing: false, recordState: 'idle', recorded: null, why: '', loop: false, loopLength: '', pass: null, follow: 'off', metronome: false, speed: 1, time: null, length: null, busy: false, hearsKeys: false, push: false,
    units: 'timecode', fps: 30, tempo: 120, meter: '4/4', offset: 0,
  };
  static css = sheet(`
    :host { display: flex; align-items: center; min-width: 0; } .bar { --beyond: calc((var(--pro-row) - var(--pro-grip)) / 2 - 1px) 0; display: flex; align-items: center; gap: var(--pro-gap); min-width: 0; max-width: 100%; } .set { display: flex; } slot { display: contents; }
    button { position: relative; display: inline-flex; align-items: center; justify-content: center; gap: 4u; height: var(--pro-row); min-width: calc(var(--pro-row) + 4u); padding: 0 6u; margin-left: -1px; background: var(--pro-raised); border: 1px solid var(--pro-edge); font-size: var(--pro-label-size); white-space: nowrap; } button > svg { flex: none; width: var(--pro-icon); height: var(--pro-icon); }
    .set > [data-first] { border-top-left-radius: var(--pro-radius); border-bottom-left-radius: var(--pro-radius); margin-left: 0; } .set > [data-last] { border-top-right-radius: var(--pro-radius); border-bottom-right-radius: var(--pro-radius); } @hover { button:hover { z-index: 1; border-color: var(--pro-text); } } /* The ground between a button and its ring keeps the ring apart from one beside it that is on. */ button:focus-visible { z-index: 2; box-shadow: 0 0 0 1px var(--pro-ground); } button:active { background: var(--pro-sunken); }
    .on { background: var(--pro-accent); color: var(--pro-on-accent); border-color: var(--pro-accent); } .on:active { background-color: var(--pro-accent); } .on:active, .record.is:active { ${down} } .on + .on { border-left-color: var(--pro-on-accent); } .wants { box-shadow: inset 0 0 0 1px var(--pro-accent); } .wants:focus-visible { box-shadow: inset 0 0 0 1px var(--pro-accent), 0 0 0 1px var(--pro-ground); } .waits { border-style: dashed; border-color: var(--pro-text); } .still { color: var(--pro-muted); }
    /* How far play is pushed grows from the middle of its foot. */
    :host([push]) [data-part=play] { touch-action: pan-y; } [data-push]::after { content: ""; position: absolute; top: auto; bottom: 1u; height: 2u; left: calc(min(50%, var(--x)) - 1u); right: calc(min(50%, 100% - var(--x)) - 1u); background: currentColor; }
    .fix { display: grid; justify-items: start; } .fix > * { grid-area: 1 / 1; font-variant-numeric: tabular-nums; } .fix > i { visibility: hidden; font-style: normal; } .mono { font: var(--pro-hint-size)/1 var(--pro-figures); }
    /* How long the loop is. It goes before a word of the bar does, or a button of its own. */
    .long { display: var(--loop-long, inline); font: var(--pro-number-size)/1 var(--pro-figures); color: var(--pro-muted); } .on > .long { color: inherit; } .brief .long { display: none; }
    .record > svg { color: var(--pro-record); } .record.arming { border-color: var(--pro-record); animation: ask .8s steps(2, jump-none) infinite alternate; } @keyframes ask { to { border-color: var(--pro-edge); } } .record.waiting { border: 1px dashed var(--pro-record); } .record.is { background: var(--pro-record); color: var(--pro-on-record); border-color: var(--pro-record); } .record.is > svg { color: inherit; } .record.finishing { color: var(--pro-muted); } .record.refused { color: var(--pro-danger); border-color: var(--pro-danger); } .record.refused > svg { color: inherit; } @hover { button.record:hover { border-color: var(--pro-text); } }
    /* The one number that leads. Where there is no room it is as small as the others before a button goes, and how long the whole is stands on its line. */
    .close { --pro-lead-size: var(--pro-number-size); }
    .length { height: var(--pro-row); padding: 0 6u; font: var(--pro-number-size)/calc(var(--pro-row) + .72 * (var(--pro-lead-size) - var(--pro-number-size))) var(--pro-figures); font-variant-numeric: tabular-nums; color: var(--pro-muted); white-space: nowrap; }
    /* After the time it is the whole of it: 00:21:12 / 01:04:00. */
    pro-time:not([hidden]) + .length:not(:empty) { margin-left: calc(1u - var(--pro-gap)); padding-left: 0; } pro-time:not([hidden]) + .length:not(:empty)::before { content: "/ "; }
    pro-menu { flex: none; } pro-menu button { margin: 0; border-radius: var(--pro-radius); }
  `);

  build() {
    this.shadowRoot.innerHTML = `<div class="bar"><slot name="before"></slot><div class="set"></div><pro-time size="small" data-lead data-part="time" hidden></pro-time><span class="length" data-part="length" hidden></span><slot name="after"></slot><pro-menu hidden><button slot="open" data-part="more" aria-label="More" title="More">${icon('more')}</button></pro-menu></div>`;
    this.setAttribute('role', 'toolbar');
    const bar = this.$('.bar'), menu = this.$('pro-menu');
    // With `push` a hand that stays on play, or pulls it aside, sets how fast it goes. What
    // it did as a press is told by the hand then, since the click may come elsewhere.
    let soon = 0, did = false; const set = this.$('.set'), done = () => { clearTimeout(soon); this.letGo(); };
    set.addEventListener('click', (e) => { const b = e.target.closest('button'); if (b && !did) this.act(b.dataset.part); });
    drag(set, {
      axis: 'x', swipe: 'y',
      start: (g) => { if (!this.push || !g.path.some((n) => n.dataset?.part === 'play')) return false; soon = setTimeout(() => this.pull(0), 180); return undefined; },
      move: (g) => { clearTimeout(soon); this.pull(g.dx / FAR, g); }, end: done, cancel: done,
      click: () => { done(); did = true; setTimeout(() => { did = false; }); this.act('play'); },
    });
    set.addEventListener('keydown', (e) => {
      const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (!this.push || !d || !e.altKey || e.target.dataset.part !== 'play') return;
      e.preventDefault(); e.stopPropagation(); this._at = clamp((this._at ?? 0) + d * 0.25, -1, 1); this.pull(this._at);
    });
    menu.addEventListener('open', () => this.lineOfTime());
    menu.addEventListener('pick', (e) => { e.stopPropagation(); this.act(e.detail.value); });
    this.walk = roving(bar, { items: () => [...bar.querySelectorAll('.set button:not([hidden]), pro-time:not([hidden]), pro-menu:not([hidden]) button')], down: false, across: true, type: false, ends: true });
    for (const t of ['input', 'change']) this.$('pro-time').addEventListener(t, (e) => { if (!this.for) this.ask('seek', e.target.value); e.stopPropagation(); });
    this._hear = (e) => { if (menu.hasAttribute('open') && /^(time|timeupdate)$/.test(e.detail || e.type)) requestAnimationFrame(() => this.lineOfTime()); if (e.type === 'view' && e.detail !== 'draw') return; if (e.type !== 'timeupdate') this.touch(); };
    const up = (e) => { if (e.type === 'blur' || e.key.toLowerCase() === this._k) this._k = ''; if (this._at !== undefined) { this._at = undefined; this.letGo(); } };
    this.hear(window, 'keyup', up, true); this.hear(window, 'blur', up);
  }
  connectedCallback() { super.connectedCallback(); this._size = sized([this, this.$('pro-time'), this.parentElement], () => this.fit()); this.listen(); }
  disconnectedCallback() { super.disconnectedCallback(); this._size(); once(this); this.back(false); follow(this, this._hear); this.listen(); this.letGo(); }

  get list() { return this.parts.split(/\s+/).filter((p) => NAMES[p]); }
  get T() { const tl = this.line_; if (tl?.T) return tl.T; const key = [this.units, this.fps, this.tempo, this.meter, this.offset].join('/'); if (this._T?.key !== key) this._T = Object.assign(timeOf(this), { key }); return this._T; }
  get line_() { return media(this._of) ? null : this._of ?? null; }
  get film() { return media(this._of) ? this._of : null; }
  // What is true now, from what it belongs to or from its own attributes.
  get now() {
    const tl = this.line_, film = this.film, T = this.T;
    return {
      playing: film ? !film.paused || Boolean(this._back) : this.playing || Boolean(tl?.playing), speed: film ? (this._back ? -this._back : film.playbackRate) : this.speed, loop: film ? film.loop : tl ? tl.loop : this.loop,
      long: tl && tl.loopStart !== null && tl.loopEnd !== null ? T.long(tl.loopEnd - tl.loopStart, tl.loopStart) : this.loopLength, follow: tl ? (tl.followWaits ? 'waiting' : tl.follow === 'off' ? 'off' : 'on') : this.follow, whole: film ? film.duration || 0 : tl?.length ?? this.length,
    };
  }

  ask(what, to) { this.emit('transport', { do: what, ...(to !== undefined && { to }) }); }
  act(part) {
    const { playing, loop, follow: follows, speed } = this.now, tl = this.line_, film = this.film, go = (t) => { if (film) film.currentTime = clamp(t, 0, film.duration || 0); else tl?.seek(t, true); tl?.reveal(); };
    const marks = tl ? tl.marks.map((m) => m.time).sort((a, b) => a - b) : [], t = film?.currentTime ?? tl?.time ?? 0, home = tl?.start ?? 0;
    switch (part) {
      // While something loads the wish is kept, and it starts when it can.
      case 'play': if (this.busy && !playing) { this._wants = !this._wants; this.touch(); return; } this.ask(playing ? 'pause' : 'play'); if (film) { this.back(false); if (playing) film.pause(); else this.start_(film); } break;
      // It ends a recording too, where nothing plays beside it. Stop once more goes back to where it began.
      case 'stop': this._wants = false; if (playing || this.recordState === 'on') { this.ask('stop'); this.back(false); film?.pause(); } else { this.ask('start'); go(home); } break;
      case 'start': this.ask('start'); go(home); break;
      case 'end': this.ask('end'); go(film?.duration ?? tl?.length ?? 0); break;
      case 'previous': this.ask('previous'); go(marks.findLast((m) => m < t - 0.01) ?? 0); break;
      case 'next': this.ask('next'); go(marks.find((m) => m > t + 0.01) ?? film?.duration ?? tl?.length ?? 0); break;
      case 'record': if (this.recordState === 'refused') { this.emit('refused', { why: this.why }); tell(this.why || 'Cannot record'); } else if (this.recordState !== 'finishing') this.ask('record', this.recordState === 'idle'); break;
      case 'loop': this.ask('loop', !loop); if (film) { film.loop = !loop; this.touch(); } else if (tl) tl.setLoop(tl.loopStart === null || tl.loopEnd === null ? { loop: true, loopStart: 0, loopEnd: tl.length } : { loop: !loop }); break;
      case 'follow': { const on = follows !== 'on'; this.ask('follow', on); if (tl) { if (follows === 'waiting') tl.reveal(); else { this._how ??= tl.follow === 'off' ? 'page' : tl.follow; tl.follow = on ? this._how : 'off'; } } break; }
      case 'metronome': this.ask('metronome', !this.metronome); break;
      case 'speed': if (speed !== 1) this.go(1); break;
      default: this.ask(part);
    }
  }
  start_(film) { film.play()?.catch((e) => { if (e.name !== 'AbortError') this.emit('refused', { why: e.message }); this.touch(); }); }
  // At a speed, and below nought it goes back. A video cannot, so it is led there.
  go(speed) {
    const { playing } = this.now, film = this.film;
    this.ask('speed', speed); if (!playing) this.ask('play');
    if (!film) return;
    if (speed > 0) { this.back(false); film.playbackRate = speed; if (film.paused) this.start_(film); } else { film.pause(); this.back(-speed); }
    this.touch();
  }
  // How far play is pushed is how fast it goes: to the right faster, to the left slower and
  // then back. As on pro-jog a small push is a small change. Let go, all goes on as it was.
  pull(p, g) {
    const b = this.$('[data-part=play]'), say_ = (text) => g && readout.at(g, text);
    if (!/idle|refused/.test(this.recordState)) { say_(BUSY); if (!this._push) { this._push = {}; tell(BUSY); this.emit('refused', { why: BUSY }); } return; }
    p = clamp(p, -1, 1); this._push ??= { was: this.now.playing, speed: 1 };
    const v = Math.sign(p) * p * p, is = this._push, speed = Math.round((1 + v * (v < 0 ? 4 : 2)) * 10) / 10 || 0.1;
    b.toggleAttribute('data-push', true); b.style.setProperty('--x', `${50 + p * 50}%`); say_(`×${String(speed).replace('-', '−')}`);
    if (speed !== is.speed) { is.went = true; is.speed = speed; this.go(speed); }
  }
  letGo() {
    const is = this._push; if (!is) return;
    this._push = null; readout.hide(); this.$('[data-push]')?.removeAttribute('data-push');
    if (!is.went) return;
    if (this.now.playing && is.was) this.go(1); else { this.ask('speed', 1); this.ask('pause'); this.back(false); if (this.film) { this.film.playbackRate = 1; this.film.pause(); } }
  }
  back(speed) { this._led?.(); this._led = null; this._back = speed || 0; if (!speed) return; const film = this.film; this._led = onFrame(this, (_, dt) => { film.currentTime = Math.max(0, film.currentTime - dt / 1000 * this._back); if (!film.currentTime) { this.back(false); this.touch(); } }); }
  // J and L: the first plays, each one more is faster, and the other way starts anew.
  shuttle(way) {
    const { playing, speed } = this.now, tl = this.line_, film = this.film;
    if (this._k) { const by = way / this.T.fps; this.ask('step', way); if (film) film.currentTime += by; else tl?.seek(tl.time + by, true); return; }
    const i = playing && Math.sign(speed) === way ? SPEEDS.findIndex((s) => s > Math.abs(speed) + 0.01) : 0;
    this.go(way * SPEEDS[i < 0 ? SPEEDS.length - 1 : i]);
  }
  listen() {
    const on = this.hearsKeys && this.isConnected;
    if (on === Boolean(this._off)) return;
    if (!on) { for (const off of this._off) off(); this._off = null; return; }
    // Its keys are commands of the one table, so another set of keys is heard here too.
    const add = (keys, label, run, more) => pageKeys().add({ keys, label, group: this.label, run, ...more, when: () => seen(this) && (more?.when?.() ?? true) });
    this._off = [
      add('play', 'Play or pause', () => this.act('play')), add('play-start', 'Play from the start mark', () => { const tl = this.line_; if (this.film) this.film.currentTime = 0; else tl?.seek(tl.start ?? 0, true); this.ask('start'); if (!this.now.playing) this.act('play'); }),
      add('to-start', 'To the start', () => this.act('start')), add('faster', 'Forward, again is faster', () => this.shuttle(1), { once: false }), add('back', 'Back, again is faster', () => this.shuttle(-1), { once: false }), add('stop', 'Stop', (e) => { this._k = e.key.toLowerCase(); if (this.now.playing || this.recordState === 'on') this.act('stop'); }),
      add('record', 'Record', () => this.act('record'), { when: () => this.list.includes('record') }),
    ];
  }

  // A word that changes keeps the room of the longest it can be.
  fix(text, all, how = '') { return `<span class="fix ${how}"><span>${esc(text)}</span>${all.map((t) => `<i aria-hidden="true">${esc(t)}</i>`).join('')}</span>`; }
  face(part, is) {
    if (part === 'play') return icon(this.busy && !is.playing ? 'wait' : is.playing ? 'pause' : 'play');
    if (part === 'record') return `${this.recordState === 'refused' ? signOf('failed') : icon('record')}${this.fix(this.recordState === 'on' ? this.T.write(this.recorded ?? 0) : RECORD[this.recordState] ?? '', [...Object.values(RECORD), '00:00:00'])}`;
    // Its word, and behind it how long it is where there is room: alone that is read as the length of a clip. The name and the tip say it too.
    if (part === 'loop') return `${icon('loop')}${is.long ? `<span>${NAMES.loop}</span><span class="long">${esc(is.long)}</span>` : ''}${this.pass === null ? '' : this.fix(this.pass ? `${this.pass}×` : '', ['99×'], 'mono')}`;
    if (part === 'speed') return this.fix(`×${String(Number(is.speed.toFixed(2))).replace('-', '−')}`, ['×−1.5', '×1.25'], 'mono');
    return part === 'follow' ? FOLLOW : icon(ICONS[part]);
  }
  draw() {
    follow(this, this._hear); this.listen();
    const is = this.now, set = this.$('.set'), parts = this.list, buttons = parts.filter((p) => p !== 'time' && p !== 'length'), time = this.$('pro-time'), length = this.$('.length');
    this.setAttribute('aria-label', named(this));
    if (set.dataset.of !== buttons.join()) { set.dataset.of = buttons.join(); set.innerHTML = buttons.map((p) => `<button data-part="${p}" type="button"></button>`).join(''); this._faces = {}; }
    for (const b of set.children) {
      const part = b.dataset.part, html = this.face(part, is); if (this._faces[part] !== html) { this._faces[part] = html; b.innerHTML = html; }
      const pressed = { play: is.playing, record: this.recordState === 'on', loop: is.loop, follow: is.follow !== 'off', metronome: this.metronome }[part], name = part === 'play' ? (is.playing ? 'Pause' : wordsOf(this.busy, stateWord('busy')) || 'Play') : part === 'record' && this.recordState === 'refused' ? this.why || 'Cannot record' : part === 'record' && this.recordState === 'on' ? 'Stop recording' : part === 'stop' && !is.playing && this.recordState !== 'on' ? 'To the start' : NAMES[part];
      b.className = { play: is.playing ? 'on' : this._wants ? 'wants' : '', record: `record ${this.recordState === 'on' ? 'is' : this.recordState}`, loop: is.loop ? 'on' : is.long ? 'still' : '', follow: is.follow === 'on' ? 'on' : is.follow === 'waiting' ? 'waits' : '', metronome: this.metronome ? 'on' : '', speed: is.speed === 1 ? 'still' : '' }[part] ?? '';
      if (pressed === undefined || part === 'play') b.removeAttribute('aria-pressed'); else b.setAttribute('aria-pressed', pressed);
      b.setAttribute('aria-label', [name, part === 'loop' && is.long, part === 'follow' && is.follow === 'waiting' && 'waits, press to go on', part === 'speed' && is.speed !== 1 && `now ${is.speed} times`].filter(Boolean).join(', ')); b.title = part === 'loop' && is.long ? `${name}, ${is.long}` : name; if (this.hearsKeys && OF[part]) b.dataset.tipKeys = OF[part]; else delete b.dataset.tipKeys; b.setAttribute('aria-busy', (part === 'play' && Boolean(this.busy)) || (part === 'record' && this.recordState === 'finishing'));
    }
    // What `fit()` has put in the menu stays there.
    const gone = (p) => !parts.includes(p) || Boolean(this._gone?.includes(p)); time.hidden = gone('time'); length.hidden = gone('length');
    if (parts.includes('time')) { for (const k of ['for', 'units', 'fps', 'tempo', 'meter', 'offset']) time[k] = this[k]; time.long = is.whole; if (!this.for) time.value = this.time ?? 0; }
    if (parts.includes('length')) length.textContent = is.whole === null ? '' : this.T.write(is.whole);
    // Only a change of state is said, never the time.
    const state = this.recordState === 'on' ? 'Recording' : is.playing ? 'Playing' : 'Stopped'; if (this._state && this._state !== state) tell(state); this._state = state;
    if (!this.busy && this._wants) { this._wants = false; this.touch(); this.act('play'); }
    this.fit();
  }
  // What a line of the menu says. Where it is runs on, so that is said anew as the menu opens and while it is open.
  line(p) { return p === 'time' ? `${NAMES.time} ${this.$('pro-time').text}` : p === 'length' ? `${NAMES.length} ${this.$('.length').textContent}` : NAMES[p]; }
  lineOfTime() { const i = this.$('pro-menu > [value=time]'); if (i) i.textContent = this.line('time'); }
  // What has no room goes into the menu, in the order of GIVE.
  fit() {
    const bar = this.$('.bar'), menu = this.$('pro-menu'), set = this.$('.set'), at = (p) => (p === 'time' ? this.$('pro-time') : p === 'length' ? this.$('.length') : set.querySelector(`[data-part=${p}]`)), parts = this.list, key = this.room();
    if (key === this._fit || !this.clientWidth) { once(this); return; }
    this._fit = key;
    // In a bar there is one '…', the bar's own: it takes what has no room here.
    const host = this.closest('pro-bar'), taken = Boolean(host?.gathers?.(this)); for (const p of parts) at(p).hidden = false; menu.hidden = true; bar.classList.remove('close', 'brief'); this.room();
    const gone = this._gone = [], over = () => bar.scrollWidth > this.clientWidth + 0.5 || bar.getBoundingClientRect().width > this.clientWidth + 0.5 || [...bar.children].reduce((n, c) => Math.max(n, c.getBoundingClientRect?.().right ?? 0), 0) > this.getBoundingClientRect().right + 0.5;
    for (const c of ['brief', 'close']) bar.classList.toggle(c, over());
    for (const p of GIVE) { if (!over()) break; if (!parts.includes(p)) continue; at(p).hidden = true; gone.push(p); menu.hidden = taken; }
    const shown = [...set.children].filter((b) => !b.hidden); for (const b of set.children) { b.toggleAttribute('data-first', b === shown[0]); b.toggleAttribute('data-last', b === shown.at(-1)); }
    for (const i of [...menu.children]) if (i.slot !== 'open') i.remove();
    for (const p of parts.filter((x) => gone.includes(x))) { const i = document.createElement('pro-item'); i.setAttribute('value', p); i.textContent = this.line(p); if (p === 'length' || p === 'time') i.setAttribute('disabled', ''); if (ICONS[p]) i.setAttribute('icon', ICONS[p]); menu.append(i); }
    const to = this; if (taken) host.gathers(this, [...menu.querySelectorAll('pro-item')].map((i) => { const p = i.getAttribute('value'), b = at(p); return { get textContent() { return to.line(p); }, icon: ICONS[p], disabled: i.hasAttribute('disabled'), toggle: b.hasAttribute('aria-pressed'), get on() { return b.getAttribute('aria-pressed') === 'true'; }, state: p !== 'record' ? '' : { on: 'recording', refused: 'failed' }[this.recordState] ?? '', click: () => this.act(p) }; }));
    this.walk.sync(); this._fit = this.room(); once(this);
  }
  // All that says how wide it wants to be and may be. The time counts as wide as it last stood there.
  room() { const time = this.$('pro-time'), set = this.$('.set'); if (!time.hidden) this._time = time.offsetWidth; return [this.list, this.clientWidth, this.parentElement?.clientWidth, this._time, this.$('.length').textContent, set.dataset.of, ...[...set.children].map((b) => b.textContent.length)].join('/'); }
}
ProTime.define('pro-time'); ProTransport.define('pro-transport');
