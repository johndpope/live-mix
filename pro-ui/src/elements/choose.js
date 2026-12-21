// A tick, a choice that needs a sentence each, and small things with a name.
import { ProElement, sheet, esc, named, reach, setHtml, describe } from '../core/element.js';
import { carry } from '../core/drop.js';
import { deepActive } from '../core/float.js';
import { icon } from '../core/icons.js';
import { isPress } from '../core/press.js';
import { roving } from '../core/roving.js';
import { sized } from '../core/sized.js';
import { middleCut } from '../core/text.js';
import { pressed, tint } from '../core/tint.js';
import { passOn } from '../core/aria.js';
import { signCss, stateSign, flip, unflip, posts, setText, overCss, overHtml, drawOver } from './lines.js';
import { looksIn } from './helpers.js';
import { stateWord } from './state.js';

// A box with a tick. Its words press it too.
export class ProCheck extends ProElement {
  static formAssociated = true;
  static focuses = true;
  static formKey = 'on';
  static presses = 'button';
  static passes = true;
  static says = 'Takes one thing in or leaves it out.';
  static help = { mouse: [['Click', 'In or out']], finger: [['Tap', 'In or out']] };
  // With `three` it goes on to a third: in, out, left as it is, which is `null` in `change`.
  static props = { label: '', on: false, mixed: false, three: false, note: '', name: '', value: '1', offValue: '', disabled: false, why: '', controlled: false };
  static css = sheet(`
    :host { display: block; min-width: 0; max-width: max-content; }
    button { display: grid; grid-template-columns: 16u minmax(0, 1fr); gap: 0 8u; align-content: center; align-items: start; width: 100%; min-height: var(--pro-row); padding: 0 4u 0 0; border-radius: var(--pro-radius); text-align: left; }
    .box { --e: var(--pro-edge); --fill: var(--pro-field); --ink: var(--pro-text); width: 16u; height: 16u; margin: calc((var(--pro-leading) - 16u) / 2) 0; display: grid; place-items: center; border-radius: 3u; background: var(--fill); box-shadow: inset 0 0 0 1px var(--e); color: var(--pro-on-accent); } .box .icon { width: 12u; height: 12u; stroke-width: 2.5; }
    @hover { button:hover .box { --e: var(--pro-text); } }
    .is .box { --fill: var(--pro-accent); --ink: var(--pro-on-accent); --e: transparent; } .mixed .box { color: var(--ink); } .mixed .box::before { content: ""; width: 8u; height: 2px; background: currentColor; }
    button:active .box { background: ${pressed('var(--fill)', 'var(--ink)')}; } .words, .note { overflow-wrap: break-word; } .silent { grid-template-columns: 16u; padding: 0; } .silent .words { display: none; }
    .pictured { grid-template-columns: 16u auto minmax(0, 1fr); } .pictured :is(.box, slot[name]) { grid-row: 1 / 3; align-self: center; display: grid; } ::slotted(:is(img, video, canvas)[slot=picture]) { width: var(--pro-first); height: var(--pro-first); object-fit: cover; border-radius: 2u; }
    .note { grid-column: -2; font-size: var(--pro-label-size); color: var(--pro-muted); } .pictured:not(:has(.note:not([hidden]))) .words { grid-row: 1 / 3; align-self: center; } .note:not([hidden]) { padding-bottom: 2u; }
    :host([disabled]) :is(button, .note:not(.why)) { color: var(--pro-off); } :host([disabled]) .box { --e: var(--pro-line); background: none; color: var(--pro-off); } :host([disabled]) .is .box { background: var(--pro-line); color: var(--pro-muted); } :host([disabled]) slot[name] { opacity: .5; }
  `);
  build() {
    this.shadowRoot.innerHTML = '<button type="button" role="checkbox"><span class="box"></span><slot name="picture" hidden></slot><span class="words"><slot></slot><span class="name"></span></span><span class="note"></span></button>';
    const b = this.$('button');
    b.addEventListener('click', () => { if (!this.refuses()) flip(this); });
    b.addEventListener('keydown', (e) => { if (e.repeat && e.key === 'Enter') e.preventDefault(); });
    const pic = this.$('[name=picture]'); pic.addEventListener('slotchange', () => { pic.hidden = !pic.assignedElements().length; this.touch(); }); this.$('.words slot').addEventListener('slotchange', () => this.touch());
  }
  get formValue() { return posts(this); }
  restore(v) { unflip(this, v); }
  draw() {
    const b = this.$('button'), is = this.on && !this.mixed, note = (this.disabled && this.why) || this.note, name = named(this);
    const pictured = !this.$('[name=picture]').hidden, silent = !pictured && !note && !this.label && !this.$('.words slot').assignedNodes().some((n) => n.nodeType === 1 || n.data.trim());
    b.className = `${is ? 'is' : this.mixed ? 'mixed' : ''}${pictured ? ' pictured' : ''}${silent ? ' silent' : ''}`;
    this.$('.box').innerHTML = is ? icon('check') : '';
    setText(this.$('.name'), this.label); setText(this.$('.note'), note); this.$('.note').hidden = !note; this.$('.note').classList.toggle('why', Boolean(this.disabled && this.why));
    if (name) b.setAttribute('aria-label', name); else b.removeAttribute('aria-label');
    this.stands(); passOn(this, b, note);
  }
  stands() { const b = this.$('button'); reach(this, b); b.setAttribute('aria-checked', this.mixed ? 'mixed' : this.on); }
}

// One of a few that each need a sentence to be told apart. A choice here may cost
// something, so the arrows only go there, and Space or Enter or a press chooses.
export class ProOption extends ProElement {
  static says = 'One of a few, with a sentence on what it means.';
  static props = { value: '', note: '', icon: '', on: false, disabled: false, why: '' };
  static css = sheet(`
    :host { display: flex; align-items: flex-start; gap: 8u; min-height: var(--pro-least); padding: 6u 8u; border-radius: var(--pro-radius); cursor: default; } :host([on]:not([disabled])) { background: var(--pro-accent-soft); } :host(:focus-visible) { outline: 2px solid var(--pro-accent); outline-offset: 0; }
    .ring { --e: var(--pro-edge); --fill: var(--pro-field); --ink: var(--pro-text); flex: none; width: 16u; height: 16u; margin: calc((var(--pro-leading) - 16u) / 2) 0; border-radius: 50%; background: var(--fill); box-shadow: inset 0 0 0 1px var(--e); display: grid; place-items: center; } :host([on]) .ring { --fill: var(--pro-accent); --ink: var(--pro-on-accent); --e: transparent; } :host([on]) .ring::before { content: ""; width: 6u; height: 6u; border-radius: 50%; background: var(--ink); }
    @hover { :host(:hover:not([on], [disabled])) .ring { --e: var(--pro-text); } }
    :host(:active:not([disabled])) .ring { background: ${pressed('var(--fill)', 'var(--ink)')}; }
    .icon { flex: none; margin: calc((var(--pro-leading) - var(--pro-icon)) / 2) 0; } .t { flex: 1; min-width: 0; display: grid; grid-template-columns: minmax(0, 1fr); overflow-wrap: break-word; } .n { font-weight: 600; } .note { color: var(--pro-muted); }
    :host([disabled]), :host([disabled]) .note:not(.why) { color: var(--pro-off); } :host([disabled]) .ring { --fill: none; --e: var(--pro-line); } :host([on][disabled]) .ring { --fill: var(--pro-line); --ink: var(--pro-muted); }
  `);
  get words() { return this.textContent.trim(); }
  build() { this.shadowRoot.innerHTML = '<span class="ring"></span><span class="sign_"></span><span class="t"><span class="n"><slot></slot></span><span class="note"></span></span>'; this.$('.sign_').style.display = 'contents'; }
  draw() {
    const note = (this.disabled && this.why) || this.note;
    this.setAttribute('role', 'radio'); this.setAttribute('aria-checked', this.on); this.setAttribute('aria-disabled', this.disabled); this.setAttribute('aria-label', this.words);
    describe(this, note);
    this.$('.sign_').innerHTML = this.icon ? icon(this.icon) : ''; setText(this.$('.note'), note); this.$('.note').hidden = !note; this.$('.note').classList.toggle('why', Boolean(this.disabled && this.why));
    this.parentElement?.sync?.();
  }
}
export class ProOptions extends ProElement {
  static formAssociated = true;
  static says = 'One of a few, each with a sentence on what it means.';
  static help = { mouse: [['Click', 'Chooses it'], ['↑ ↓', 'The next one'], ['Space', 'Chooses it']], finger: [['Tap', 'Chooses it']] };
  static props = { label: '', value: '', name: '', disabled: false, why: '', mixed: false, arrowsChoose: false };
  static css = sheet(`:host { display: block; min-width: 0; } ${overCss} .in { display: grid; grid-template-columns: minmax(0, 1fr); gap: 2u; }`);
  build() {
    this.shadowRoot.innerHTML = `${overHtml}<div class="in"><slot></slot></div>`;
    this.walk = roving(this, { items: () => this.reached, across: true, text: (o) => o.words, go: (o) => { if (this.arrowsChoose && !o.disabled && o.value !== this.value) { this.run(this.now, (from) => { if (from !== this.value) this.emit('change', { from, to: this.value }); }); this.sets(o.value); } } });
    this.$('slot').addEventListener('slotchange', () => this.sync());
    const on = (e) => e.composedPath().find((n) => n.localName === 'pro-option');
    // While it is off the browser tells of no click on it, but of the pointer it does.
    this.$('.in').addEventListener('pointerup', () => this.refuses());
    this.addEventListener('click', (e) => { const o = on(e); if (o && !this.disabled) this.pick(o); });
    this.addEventListener('keydown', (e) => { if (!isPress(e)) return; const o = on(e); if (!o) return; e.preventDefault(); e.stopPropagation(); if (!e.repeat) this.pick(o); });
  }
  get options() { return [...this.children].filter((c) => c.localName === 'pro-option' && !c.hidden); }
  // Those the arrows reach: off with a reason all of them, since it is said there.
  get reached() { return this.options.filter((o) => (this.disabled ? this.why : !o.disabled || o.why)); }
  get now() { return this.mixed ? null : this.value; }
  sets(v) { this.mixed = v === null; if (v !== null) this.value = v; this.emit('input', { value: v }); }
  pick(o) {
    const from = this.now, to = o.value;
    if (this.refuses() || o.refuses() || from === to || !this.emit('beforechange', { from, to }, { asks: true })) return;
    this.sets(to); this.emit('change', { from, to });
  }
  restore(v) { this.sets(v); }
  // The one that is chosen is where Tab stops, until the arrows go elsewhere.
  sync() {
    if (!this.walk) return;
    const { reached } = this; for (const o of this.options) { o.on = !this.mixed && o.value === this.value; if (!reached.includes(o)) o.tabIndex = -1; }
    if (this.matches(':focus-within')) this.walk.sync(); else this.walk.at = Math.max(0, reached.findIndex((o) => o.on));
  }
  draw() {
    this.setAttribute('role', 'radiogroup'); if (this.label) this.setAttribute('aria-label', this.label);
    drawOver(this);
    if (this.disabled !== this._was) { this._was = this.disabled; for (const o of this.options) { if (this.disabled) { o._own ??= o.disabled; o.disabled = true; } else if (o._own !== undefined) { o.disabled = o._own; o._own = undefined; } } }
    this.sync();
  }
}

// A small thing with a name: a filter, a tag, someone, something referred to. A
// press is a click for the app, or with `toggle` turns it on. What was proposed by
// someone else stands dashed until a person keeps it.
export class ProChip extends ProElement {
  static focuses = true;
  static presses = '.main';
  static says = 'A small thing with a name.';
  // With `three` a press goes round in, out and `mixed`, which is left as it is: `null` in `change`.
  static help = { mouse: [['Click', 'Opens it, or turns it on'], ['Delete', 'Takes it away']], finger: [['Tap', 'Opens it, or turns it on']] };
  static props = { label: '', icon: '', color: '', picture: '', person: false, count: '', on: false, toggle: false, three: false, mixed: false, removable: false, star: false, proposed: false, state: '', note: '', value: '', small: false, inline: false, disabled: false, why: '', controlled: false };
  static css = [signCss, sheet(`
    :host { display: inline-flex; min-width: 0; max-width: 200u; vertical-align: top; --h: var(--pro-row); --y: calc((var(--h) - var(--pro-grip)) / 2); } :host([small]) { --h: var(--pro-small); }
    .chip { --e: var(--pro-edge); --fill: var(--pro-raised); position: relative; display: flex; align-items: center; min-width: 0; height: var(--h); border-radius: calc(var(--pro-row) / 2); background: var(--fill); box-shadow: inset 0 0 0 1px var(--e); }
    /* The keys come to all of it, for its cross and its tick are Delete and Enter. */ .chip:has(> .main:focus-visible) { outline: 2px solid var(--pro-accent); outline-offset: 1px; } .main:focus-visible { outline: none; }
    :host([small]) .chip { font-size: var(--pro-label-size); margin: calc((var(--pro-row) - var(--pro-small)) / 2) 0; }
    .main { --beyond: var(--y) 0; display: flex; align-items: center; justify-content: center; gap: 4u; min-width: var(--pro-least); height: 100%; padding: 0 10u; border-radius: inherit; } .main.led { padding-left: 6u; } ::slotted([slot=picture]) { flex: none; width: 14u; height: 14u; }
    @hover { .chip:hover { --e: var(--pro-text); } .end:hover { color: var(--pro-text); } }
    .w { display: flex; align-items: baseline; align-self: center; gap: 4u; min-width: 0; } .n { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } .many { color: var(--pro-muted); font: var(--pro-hint-size)/1.2 var(--pro-figures); } .lead, .star, .state { flex: none; display: grid; place-items: center; } .star { color: var(--pro-accent); } .star .icon { width: 12u; height: 12u; fill: currentColor; } .state .icon { width: 14u; height: 14u; }
    .lead :is(.icon, .sw, .pic) { width: 14u; height: 14u; } .lead .sw { border-radius: 50%; } .person .lead :is(.pic, .icon) { width: 18u; height: 18u; border-radius: 50%; } .person .main { padding-left: 3u; }
    .end { flex: none; display: grid; place-items: center; width: var(--pro-row); height: 100%; color: var(--pro-muted); border-radius: 50%; margin-left: -6u; } .end .icon { width: 12u; height: 12u; }
    /* Two of them stand side by side, and each reaches out to its own side. */ .keep { color: var(--pro-good); margin-left: -10u; } .keep:not([hidden]) + .end { margin-left: 0; } .end::after { inset: var(--y) -4u var(--y) 0; } .keep::after { inset: var(--y) 0 var(--y) -4u; }
    .on { --fill: var(--pro-accent); color: var(--pro-on-accent); --e: transparent; } .on :is(.many, .star, .end, .state) { color: inherit !important; } @hover { .on .end:hover { color: inherit; } }
    .out { --e: var(--pro-text); } .out .n { text-decoration: line-through; } .out .main { padding-left: 6u; }
    .proposed { --fill: transparent; box-shadow: none; } .proposed::before { content: ""; position: absolute; inset: 0; border: 1px dashed var(--e); border-radius: inherit; pointer-events: none; }
    /* A hand that is down on it, or on one of its ends, is seen. */ .chip:has(> .main:active) { background: ${pressed('var(--fill)')}; } .end:active .icon { border-radius: 50%; background: ${pressed()}; box-shadow: 0 0 0 2u ${pressed()}; }
    :host([disabled]) .chip { background: none; --e: var(--pro-line); color: var(--pro-off); } :host([disabled]) .on { background: var(--pro-line); color: var(--pro-muted); } :host([disabled]) :is(.many, .star, .end) { color: inherit; } :host([disabled]) .state { opacity: .5; } :host([disabled]) .end:active .icon { background: none; box-shadow: none; }
    /* In a sentence it reaches no further than its line, for the next one may hold another. */
    :host([inline]) { font: inherit; vertical-align: baseline; --y: 0px; } :host([inline]) .chip { height: auto; margin: 0; font: inherit; border-radius: var(--pro-radius); } :host([inline]) .main { min-width: 0; padding: 0 5u 0 4u; line-height: inherit; font: inherit; } :host([inline]) .lead :is(.icon, .sw, .pic), :host([inline]) ::slotted([slot=picture]) { width: 1em; height: 1em; } :host([inline]) .end { width: max(1.4em, 24u); margin-left: -6u; } :host([inline]) .keep:not([hidden]) + .end { margin-left: 0; } :host([inline]) :is(.chip, .main, .w) { align-self: baseline; }
  `)];
  get words() { return this.label || this.textContent.trim(); }
  build() {
    this.shadowRoot.innerHTML = `<span class="chip"><button type="button" class="main"><span class="star">${icon('star')}</span><span class="lead"></span><slot name="picture"></slot><span class="w"><span class="n"></span><span class="many"></span></span><span class="state_"></span></button><button type="button" class="end keep" tabindex="-1">${icon('check')}</button><button type="button" class="end x" tabindex="-1">${icon('close')}</button></span><slot hidden></slot>`;
    const main = this.$('.main'), act = (e, type) => { e.stopPropagation(); if (this.refuses()) return; const all = [...this.parentElement?.children ?? []], i = all.indexOf(this); this._near = type === 'keep' ? null : [...all.slice(i + 1), ...all.slice(0, i).reverse()].sort((a, b) => (b.localName === 'pro-chip') - (a.localName === 'pro-chip')); this.emit(type, { value: this.value || this.words }, { asks: true }); }, away = () => (this.proposed ? 'drop-it' : 'remove');
    main.addEventListener('click', (e) => { if (this.disabled) { e.stopPropagation(); this.refuses(); } else if (this.proposed && !e.detail) act(e, 'keep'); else if ((this.toggle || this.three) && !this.proposed) flip(this); });
    main.addEventListener('keydown', (e) => { if (e.repeat && e.key === 'Enter') e.preventDefault(); if ((e.key === 'Delete' || e.key === 'Backspace') && (this.removable || this.proposed)) { e.preventDefault(); if (!e.repeat) act(e, away()); } });
    this.$('.keep').addEventListener('click', (e) => act(e, 'keep')); this.$('.x').addEventListener('click', (e) => act(e, away()));
    looksIn(this);
    // The name is cut again when there is more or less room for it.
    sized(this, () => this.fit());
    // One that was cut is as wide as what is left of its name, so more room shows in what it stands in alone.
    this.during(() => this.parentElement && sized(this.parentElement, () => { if (this.$('.n').dataset.proTip) this.fit(); }));
  }
  // Taken away by a hand, it gives the focus to the next chip, or to what stands beside it.
  disconnectedCallback() { super.disconnectedCallback(); const near = this._near ?? []; this._near = null; queueMicrotask(() => { if (!this.isConnected) for (const x of near) if (deepActive() === document.body && x.isConnected) x.focus?.({ preventScroll: true }); }); }
  restore(v) { unflip(this, v); }
  fit() { const n = this.$('.n'); n.style.width = ''; middleCut(n, this.words); this.$('.main').title = [n.title, this.note, this.disabled && this.why].filter(Boolean).join('. '); }
  draw() {
    const { words } = this, main = this.$('.main'), sign = this.three && !this.mixed && !this.picture ? icon(this.on ? 'check' : 'minus') : /* Some of them are on. */ this.toggle && !this.three && this.mixed ? icon('minus') : this.picture ? `<img class="pic" src="${esc(this.picture)}" alt="" draggable="false">` : this.color ? `<i class="sw" data-css="--c:${esc(tint(this.color))}"></i>` : this.icon || this.person ? icon(this.icon || 'person') : '';
    const turns = (this.toggle || this.three) && !this.proposed, now = this.mixed ? 'mixed' : this.on;
    this.$('.chip').className = `chip${now === true && (this.toggle || this.three) ? ' on' : ''}${this.three && now === false ? ' out' : ''}${this.person ? ' person' : ''}${this.proposed ? ' proposed' : ''}`;
    if (this._sign !== sign) { this._sign = sign; setHtml(this.$('.lead'), sign); } this.$('.lead').hidden = !sign; main.classList.toggle('led', Boolean(sign || this.star || this.querySelector(':scope > [slot=picture]')));
    this.$('.star').hidden = !this.star; setText(this.$('.many'), this.count); this.$('.many').hidden = !this.count;
    if (this._state !== this.state) { this._state = this.state; setHtml(this.$('.state_'), stateSign(this.state)); } this.$('.state_').hidden = !this.state;
    this.$('.keep').hidden = !this.proposed; this.$('.x').hidden = !this.proposed && !this.removable;
    this.$('.keep').setAttribute('aria-label', `Keep ${words}`); this.$('.x').setAttribute('aria-label', `${this.proposed ? 'Drop' : 'Remove'} ${words}`);
    main.setAttribute('aria-label', [this.getAttribute('aria-label') || words, this.count, this.star && 'starred', this.state && stateWord(this.state).toLowerCase(), this.proposed && 'proposed'].filter(Boolean).join(', '));
    if (turns) main.setAttribute('aria-pressed', now); else main.removeAttribute('aria-pressed');
    this.standing(main); const more = [this.disabled && this.why, this.note, ...(this.disabled ? [] : [this.proposed && 'Enter keeps it, Delete drops it', this.removable && !this.proposed && 'Delete removes it'])].filter(Boolean).join('. '); describe(main, more);
    // Only one that says what it is can be carried.
    if (this.dataset.proDrag !== undefined && !this._carried) { this._carried = true; carry(main, { data: () => (this.dataset.proDrag === undefined || this.disabled ? null : { kind: this.dataset.proDrag, items: [this.value || this.words], text: this.words, icon: this.icon, from: this }) }); }
    this.fit();
  }
}
ProCheck.define('pro-check'); ProOption.define('pro-option'); ProOptions.define('pro-options'); ProChip.define('pro-chip');
