// How far a job is, and many jobs in one button of a bar.
import { ProElement, downCss, sheet, named } from '../core/element.js';
import { float, floatCss } from '../core/float.js';
import { tell } from '../core/text.js';
import { stateWord, stateName } from './state.js';
import { goes, lasted, cuts, shows } from './helpers.js';

const RUNS = new Set(['running', 'waiting']);

export class ProProgress extends ProElement {
  static says = 'How far a job is, how long it still takes, and whether it went well.';
  static help = { mouse: [['Click the button', 'Stops it', (el) => shows(el, 'button')]], finger: [['Tap the button', 'Stops it', (el) => shows(el, 'button')]] };
  // No `value` is a job whose length nobody knows.
  static props = { label: '', value: null, left: '', stop: 'Cancel', state: 'running', done: 'Done', why: '', note: '', since: null, bare: false, big: false, under: false };
  static css = [downCss, sheet(`
    /* How far it is stands right behind what it is, as one line of words, and what stops it at the end of the bar. */ :host { display: grid; grid-template-columns: minmax(0, auto) 1fr auto; gap: 2u 8u; align-items: center; min-width: 0; } .label { color: var(--pro-text); font-size: var(--pro-text-size); }
    .left { display: flex; align-items: center; gap: 6u; white-space: nowrap; color: var(--pro-muted); min-height: max(var(--pro-row), var(--pro-least)); } .failed .left, .failed .note { color: var(--pro-danger); } .done .left { color: var(--pro-good); } .in:not(.running) .left { font-family: var(--pro-font); } .still .left { grid-column: 2 / -1; }
    .in { display: contents; } .bar { grid-column: 1 / -1; position: relative; height: 4u; border-radius: 2u; background: var(--pro-sunken); box-shadow: inset 0 0 0 1px var(--pro-edge); overflow: hidden; }
    .bar i { position: absolute; inset: 0; background: var(--pro-accent); transform-origin: left; } .failed .bar i { background: var(--pro-danger); } .done .bar i { background: var(--pro-good); } .stopped .bar i { background: var(--pro-edge); }
    .waiting .bar { background: none; box-shadow: none; border: 1px dashed var(--pro-edge); } .waiting .bar i { display: none; }
    .unknown.running .bar i { width: 33%; animation: go 1.4s ease-in-out infinite alternate; } @keyframes go { from { transform: none; } to { transform: translateX(203%); } }
    .note { grid-column: 1 / -1; font-size: var(--pro-label-size); color: var(--pro-muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } .failed .note { white-space: normal; } ::slotted([slot=action]) { grid-column: 3; justify-self: end; margin-top: 2u; }
    .acts .note { grid-column: 1 / 3; white-space: normal; } .beside .left { grid-column: 2; } .beside ::slotted([slot=action]) { grid-area: 1 / 3; margin: 0; } .beside .note { grid-column: 1 / -1; } /* What is drawn of a small button ends where the bar does. */ .in ::slotted(pro-button[size=small]) { margin-right: calc((var(--pro-small) - var(--pro-row)) / 2) !important; }
    /* In a narrow place its name has the room beside its button, and how far it is follows what it is at. */ .under .label { grid-column: 1 / 3; } .under .left { grid-area: 3 / 2 / auto / -1; align-self: start; min-height: 0; } .under .note { grid-area: 3 / 1; }
    button { height: max(var(--pro-row), var(--pro-least)); margin-right: -6u; padding: 0 6u; border-radius: var(--pro-radius); color: var(--pro-text); } @hover { button:hover { background: var(--pro-raised); } }
    :host([bare]) { display: block; } .bare .bar { height: 3u; } .bare > :not(.bar) { display: none; }
    :host([big]) { grid-template-columns: minmax(0, 1fr) auto auto; } .big .left { justify-content: flex-end; } .big :is(.label, .left) { grid-row: 1; z-index: 1; pointer-events: none; } .big .label { grid-column: 1; padding-left: 10u; font-weight: 600; } .big:not(.still) .left { grid-column: 2; } .big .left { padding-right: 10u; color: var(--pro-text); min-height: 0; } .big button { grid-column: 3; grid-row: 1; }
    .big:is(:not(.still), .beside) .bar { grid-column: 1 / 3; } .big .bar { grid-row: 1; height: 28u; border-radius: var(--pro-radius); } .big .bar i { background: var(--pro-accent-soft); box-shadow: inset -2px 0 0 var(--pro-accent); }
    @media (prefers-reduced-motion: reduce) { .unknown.running .bar i { width: auto; background: repeating-linear-gradient(90deg, var(--pro-accent) 0 6px, transparent 6px 12px); } }
  `)];
  build() {
    this.shadowRoot.innerHTML = '<div class="in"><span class="label"></span><span class="left number"><pro-state aria-hidden="true"></pro-state><span class="t"></span></span><button></button><div class="bar" role="progressbar" aria-valuemin="0" aria-valuemax="100"><i></i></div><span class="note"></span><slot name="action"></slot></div>';
    this.$('button').addEventListener('click', () => this.emit('stop')); this.$('slot').addEventListener('slotchange', () => this.touch());
    this._cut = cuts(this, () => [[this.$('.label'), this.label], [this.$('.note'), this._under, true]]);
  }
  connectedCallback() { super.connectedCallback(); this._clock = setInterval(() => { if (this.how === 'running' && (this.since || this.left !== '')) this.words(); }, 1000); }
  disconnectedCallback() { super.disconnectedCallback(); clearInterval(this._clock); }
  // What it is told may be another word for running, done or failed.
  get how() { const is = stateName(this.state); return is === 'busy' ? 'running' : is; }
  // It never goes back, except to begin again.
  keepsAside(prop, v) { if (prop !== 'value' || v === null || v === 0 || this.how !== 'running' || this.value === null) return false; return v < this.value; }
  // Seconds left, told by the app, are guesses that jump. What is shown counts down
  // by itself, and follows a new guess only when it differs by more than a little.
  get remains() {
    const auto = this.left === 'auto', told = auto ? this.pace : Number(this.left), now = performance.now();
    if (this.left === '' || Number.isNaN(told)) return auto ? '' : this.left;
    if (auto || this._given !== this.left) {
      const due = this._est ? this._est.s - (now - this._est.at) / 1000 : told;
      this._est = { at: now, s: Math.abs(told - due) < Math.max(5, due * 0.15) ? due : told }; this._given = this.left;
    }
    if (now - this._begun < 3000) return '';
    const s = Math.max(1, this._est.s - (now - this._est.at) / 1000);
    return s > 57 ? `${Math.round(s / 60) || 1} min left` : `${Math.max(5, Math.round(s / 5) * 5)} s left`;
  }
  // `left="auto"`: worked out from how far it came in how long, since `since` where that is known.
  get pace() {
    const v = this.value ?? 0, now = performance.now();
    if (!this._from || v < this._from.v) this._from = { v, at: now };
    const { v: from, at } = this.since ? { v: 0, at: now - (Date.now() - this.since) } : this._from;
    return v > from ? (100 - v) / (v - from) * (now - at) / 1000 : NaN;
  }
  // 99.6 is not 100: that is said when it is all there.
  get percent() { return this.value === null ? null : Math.max(0, Math.min(100, Math.floor(this.value + 1e-9))); }
  words() {
    const { how: state, percent } = this, run = state === 'running', was = this.told;
    this.told = this.$('.t').textContent = run ? [percent === null ? '' : `${percent}%`, this.since ? lasted(Date.now() - this.since) : '', this.remains].filter(Boolean).join(', ') : state === 'done' ? this.done : stateWord(state || 'stopped');
    if (this.told !== was && this.parentElement?.localName === 'pro-jobs') this.parentElement.touch();
  }
  draw() {
    const { how: state, percent } = this;
    if (state === 'running' && this._state !== 'running') { this._begun = performance.now(); this._est = this._from = null; this._given = ''; this._half = false; }
    this.$('.in').className = `in ${state}${percent === null ? ' unknown' : ''}${this.bare ? ' bare' : ''}${this.big ? ' big' : ''}${this.under && RUNS.has(state) ? ' under' : ''}`;
    const sign = this.$('pro-state'); sign.is = state; sign.hidden = state === 'running';
    this.words();
    const b = this.$('button'); b.textContent = this.stop; goes(b, !this.stop || !RUNS.has(state), this.$('.bar')); b.setAttribute('aria-label', `${this.stop} ${this.label}`); this.$('.in').classList.toggle('still', b.hidden);
    // What the app does about it stands where the button does while the job runs, and beside what is said of it once it has ended.
    const acts = Boolean(this.querySelector(':scope > [slot=action]')); this.$('.in').classList.toggle('acts', acts); this.$('.in').classList.toggle('beside', acts && b.hidden && RUNS.has(state));
    if (percent === null && state === 'running') this.$('i').style.transform = ''; else { const at = state === 'done' ? 1 : Math.min(1, (this.value ?? 0) / 100); this.$('i').style.transform = this.big ? `translateX(${(at - 1) * 100}%)` : `scaleX(${at})`; } // The large one has an edge, which keeps its width.
    const under = state === 'failed' ? this.why : this.note; this.$('.note').hidden = !under; this._under = under; this._cut();
    const bar = this.$('.bar'); bar.setAttribute('aria-label', named(this));
    if (state !== 'done' && (percent === null || state === 'waiting')) bar.removeAttribute('aria-valuenow'); else bar.setAttribute('aria-valuenow', state === 'done' ? 100 : percent);
    bar.setAttribute('aria-valuetext', this.$('.t').textContent || stateWord('busy'));
    // Said three times in a run: as it begins, where it is seen to begin, half way, and how it ended.
    const say = (w) => !this.bare && tell(`${this.label}, ${w}`);
    if (state !== this._state) { if (state === 'running') { if (!percent) say('started'); } else if (this._state !== undefined && !RUNS.has(state)) say(state === 'failed' ? `failed. ${this.why}` : state === 'done' ? this.done : 'stopped'); }
    else if (state === 'running' && percent >= 50 && !this._half) { this._half = true; say('half way'); }
    if (percent >= 50) this._half = true;
    this._state = state; if (this.parentElement?.localName === 'pro-jobs') this.parentElement.touch();
  }
}

// Many jobs. In a bar they are one ring with their mean and their number; with
// `as-bar` the first of them by its name, how far it is, and how many more
// there are; with `open`, in a pane, they stand as a list. A job that failed comes
// first and stays.
export class ProJobs extends ProElement {
  static says = 'The jobs that run behind the work, and how they went.';
  static help = { mouse: [['Click', 'Shows them all']], finger: [['Tap', 'Shows them all']] };
  static props = { label: 'Jobs', open: false, asBar: false, linger: 8000 };
  static css = [downCss, floatCss, sheet(`
    :host { display: inline-flex; max-width: 100%; } :host([as-bar]) { min-width: 0; } :host([open]) { display: block; } .button { position: relative; display: inline-flex; align-items: center; gap: 6u; height: var(--pro-row); padding: 0 8u; border-radius: var(--pro-radius); } @hover { .button:hover, .button:hover .bad { background: var(--pro-raised); } }
    .ring { width: 16u; height: 16u; transform: rotate(-90deg); fill: none; stroke-width: 2.500; } .ring .all { stroke: var(--pro-edge); } .ring .is { stroke: var(--pro-accent); } .ring.turns { animation: turn 1.2s linear infinite; } @keyframes turn { to { transform: rotate(270deg); } }
    /* At the foot of the ring, whose first part says how far they are. */ .bad { position: absolute; left: 16u; bottom: 0; padding: 2u; border-radius: 50%; background: var(--pro-panel); }
    .first { display: contents; } .pop.wide { flex: 1; min-width: 0; width: 280u; max-width: 100%; } .wide .button { width: 100%; } .name { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; text-align: left; } .left, .wide .n { flex: none; font-size: var(--pro-number-size); color: var(--pro-muted); }
    .run { position: absolute; left: 8u; right: 8u; bottom: 1u; height: 3u; border-radius: 2u; background: var(--pro-line); overflow: hidden; } .run i { display: block; height: 100%; background: var(--pro-accent); transform-origin: left; } .run.turns i { width: 33%; animation: go 1.4s ease-in-out infinite alternate; } @keyframes go { to { transform: translateX(203%); } } .failed .left { color: var(--pro-danger); } .failed .run i { background: var(--pro-danger); } .done .left { color: var(--pro-good); } .done .run i { background: var(--pro-good); }
    @media (prefers-reduced-motion: reduce) { .run.turns i { width: auto; background: repeating-linear-gradient(90deg, var(--pro-accent) 0 6px, transparent 6px 12px); } }
    .list:focus { outline: none; } .list { display: grid; gap: var(--pro-space); padding: 8u; } .float .list { width: min(300u, 80vw); } .head { display: flex; align-items: center; justify-content: space-between; min-height: var(--pro-row); font-weight: 600; } .head button { margin-right: -6u; padding: 0 6u; height: max(var(--pro-row), var(--pro-least)); font-weight: 400; border-radius: var(--pro-radius); } @hover { .head button:hover { background: var(--pro-raised); } } .none { color: var(--pro-muted); }
  `)];
  get jobs() { return [...this.children].filter((c) => c.localName === 'pro-progress' && !c.hidden); }
  build() {
    this.shadowRoot.innerHTML = '<span class="pop"><button class="button" aria-haspopup="dialog"><svg class="ring" viewBox="0 0 16 16"><circle class="all" cx="8" cy="8" r="6"/><circle class="is" cx="8" cy="8" r="6" pathLength="100"/></svg><span class="first"><span class="name"></span><span class="left number"></span><span class="run"><i></i></span></span><span class="n number"></span><pro-state class="bad" is="failed" aria-hidden="true" hidden></pro-state></button></span><div class="list"><div class="head"><span class="h"></span><button>Stop all</button></div><slot name="failed"></slot><slot></slot><div class="none">Nothing is running</div></div>';
    const button = this.$('.button'), list = this.$('.list');
    this.pop = float(this.$('.pop'), { align: 'end', focus: 'first', role: 'dialog', label: this.label, onclose: () => { button.setAttribute('aria-expanded', false); this.touch(); } });
    button.addEventListener('click', () => { this.pop.toggle(button); button.setAttribute('aria-expanded', this.pop.open); this.draw(); });
    this.$('.head button').addEventListener('click', () => { for (const j of this.jobs) if (RUNS.has(j.how)) j.emit('stop'); });
    this._list = list; this._cut = cuts(this, () => [[this.$('.name'), this._one?.label ?? '']]);
    for (const s of this.shadowRoot.querySelectorAll('slot')) s.addEventListener('slotchange', () => this.touch());
  }
  connectedCallback() { super.connectedCallback(); this._clock = setInterval(() => this.sweep(), 500); }
  disconnectedCallback() { super.disconnectedCallback(); clearInterval(this._clock); }
  // What went well leaves by itself, but not from under the pointer.
  sweep() {
    if (this._list.matches(':hover') && this._list.checkVisibility()) return;
    for (const j of this.jobs) {
      if (j.how !== 'done') { j._doneAt = 0; continue; }
      j._doneAt ||= performance.now();
      if (performance.now() - j._doneAt > this.linger) { j.hidden = true; this.emit('remove', { items: [j.label] }); this.touch(); }
    }
  }
  draw() {
    const { jobs } = this, failed = jobs.filter((j) => j.how === 'failed'), run = jobs.filter((j) => RUNS.has(j.how)), known = jobs.filter((j) => j.how !== 'failed');
    for (const j of jobs) if (j.slot !== (j.how === 'failed' ? 'failed' : '')) { if (j.how === 'failed') j.slot = 'failed'; else j.removeAttribute('slot'); }
    const mean = known.reduce((s, j) => s + (j.how === 'done' ? 100 : j.value ?? 0), 0) / (known.length || 1), blind = run.length > 0 && run.every((j) => j.value === null && j.how === 'running');
    const where = this.open ? this.shadowRoot : this.pop.el; if (this._list.parentNode !== where) where.append(this._list);
    this.$('.button').hidden = this.open || !jobs.length; this._list.querySelector('.h').textContent = this.label; goes(this._list.querySelector('.head button'), run.length < 2, this._list); this._list.querySelector('.none').hidden = jobs.length > 0;
    this.$('.ring').classList.toggle('turns', blind); this.$('.is').setAttribute('stroke-dasharray', !blind && mean >= 100 ? 'none' : `${blind ? 28 : Math.max(mean, 0.01)} 100`);
    const wide = this.asBar && !this.open && jobs.length > 0, one = failed[0] ?? run.find((j) => j.how === 'running') ?? run[0] ?? jobs[0];
    this.$('.pop').className = `pop${wide ? ` wide ${one.how}` : ''}`; this.$('.ring').style.display = wide ? 'none' : ''; this.$('.first').hidden = !wide;
    this.$('.n').textContent = wide ? jobs.length > 1 ? `+${jobs.length - 1}` : '' : jobs.length; this.$('.n').hidden = wide && jobs.length < 2; this.$('.bad').hidden = !failed.length || wide;
    if (wide) {
      const still = one.how === 'running' && one.value === null; this._one = one; this.$('.left').textContent = one.told ?? ''; this._cut();
      this.$('.run').classList.toggle('turns', still); this.$('.run i').style.transform = still ? '' : `scaleX(${one.how === 'done' ? 1 : Math.min(1, (one.value ?? 0) / 100)})`;
    }
    this.$('.button').setAttribute('aria-label', `${wide ? `${one.label}, ${one.told || stateWord('busy')}. ` : ''}${[`${this.label}: ${jobs.length}`, !blind && known.length && `${Math.round(mean)}% done`, failed.length && `${failed.length} failed`].filter(Boolean).join(', ')}`);
    if (!jobs.length && this.pop.open) this.pop.close('outside');
  }
}
ProProgress.define('pro-progress'); ProJobs.define('pro-jobs');
