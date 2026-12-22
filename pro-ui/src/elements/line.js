// One line of a list, and the head over several of them.
import { ProElement, downCss, sheet, describe } from '../core/element.js';
import { drag, MAC } from '../core/gesture.js';
import { icon } from '../core/icons.js';
import { carry } from '../core/drop.js';
import { overPadding } from '../core/scroll.js';
import { sized } from '../core/sized.js';
import { middleCut } from '../core/text.js';
import { tint, kept, filled, unfilled } from '../core/tint.js';
import { rename } from '../core/rename.js';
import { orText, turn, lampHtml, lampCss, offCss, offHtml, countCss } from './helpers.js';
import './dialog.js';
import { stateWord } from './state.js';

const lineOf = (path) => path.find((n) => n.localName === 'pro-line' || n.localName === 'pro-list-head');

// What is so of a line is so by its list: that more are taken with it, that it has a place in
// an order, and else that it is carried to where such things are laid.
const more = (el) => el.list?.many, moves = (el) => !el.locked && el.list?.why() === '', carried = (el) => !el.locked && Boolean(el.list?.kind) && !moves(el);

export class ProLine extends ProElement {
  static says = 'One thing in a list.';
  static help = {
    mouse: [['Click', 'Chooses it'], ['⇧ or ⌘', 'Takes more', more], ['Double-click', 'Opens it'], ['Drag', 'Moves it', moves], ['Drag', 'Carries it out', carried], ['⌥ ↑ ↓', 'Moves it', moves]],
    finger: [['Tap', 'Chooses it'], ['Drag the dots, or hold', 'Moves it', moves], ['Drag the dots, or hold', 'Carries it out', carried]],
  };
  static props = {
    value: '', label: '', icon: '', shown: true, locked: false, selected: false, note: '', detail: '', count: null, level: null, color: '', picture: '', star: false, removable: false,
    state: '', progress: null, disabled: false, why: '', depth: 0, parent: false, open: true, middle: false, confirm: '', confirmFor: '', switch: false, on: true,
  };
  static css = [downCss, sheet(`
    :host { display: block; --bg: transparent; } :host(:focus-visible) { outline: none; } :host(:focus-visible) .row::after { content: ""; position: absolute; inset: 0; border-radius: inherit; box-shadow: inset 0 0 0 2px var(--pro-accent); pointer-events: none; } :host([selected]:focus-visible) .row::after { inset: 2px; }
    .row { position: relative; display: flex; align-items: center; gap: var(--pro-gap); height: var(--pro-head); padding: 0 4u; border-radius: var(--pro-radius); background: var(--bg); touch-action: pan-y; } .row.two { height: max(40u, var(--pro-least)); } .row > * { flex: none; } .row.plain { padding-left: 8u; }
    @hover { .row:hover { --bg: var(--pro-raised); } } :host([aimed]) .row { --bg: var(--pro-raised); outline: 1px solid var(--pro-edge); outline-offset: -1px; } :host([selected]) { ${kept} } :host([selected]) .row:not(.asks) { ${filled} --bg: var(--kept-accent); outline-offset: -3px; } :host([selected]) .rename { ${unfilled} } /* While it asks, the question has the colours of a question. */ :host([selected]) .row.asks { --bg: var(--pro-accent-soft); } :host([data-carried]) { opacity: .45; } .row.into { --bg: var(--pro-accent-soft); outline: 1px solid var(--pro-accent); outline-offset: -1px; }
    .grip { position: relative; color: var(--pro-edge); cursor: grab; touch-action: none; } .grip::before { content: ""; position: absolute; inset: calc((var(--pro-icon) - var(--pro-grip)) / 2) -4u; } :host([locked]) .grip { cursor: default; color: var(--pro-muted); }
    .in { display: flex; align-self: stretch; } .in i { width: 16u; border-left: 1px solid var(--pro-line); margin-left: 8u; margin-right: -8u; } .fold { width: max(16u, var(--pro-least) - 8u); height: var(--pro-row); display: grid; align-items: center; padding-left: calc(8u - var(--pro-icon) / 2); color: var(--pro-muted); border-radius: var(--pro-radius); } /* Its reach goes over that of the dots. */ .fold { z-index: 1; } .fold::after { inset: calc((var(--pro-row) - var(--pro-grip)) / 2) -4u; } .fold .icon { transition: transform var(--pro-quick); } .fold.is .icon { transform: rotate(90deg); }
    .tick { width: 16u; height: 16u; display: grid; place-items: center; border-radius: 50%; box-shadow: inset 0 0 0 1.5px var(--pro-edge); } .tick svg { width: 12u; height: 12u; visibility: hidden; } :host([selected]) .tick { background: var(--pro-accent); box-shadow: none; color: var(--pro-on-accent); } :host([selected]) .tick svg { visibility: visible; }
    .kind .swatch { display: block; width: 12u; height: 12u; margin: 0 2u; border-radius: 2px; box-shadow: inset 0 0 0 1px #0003; } :host([selected]) .swatch { box-shadow: 0 0 0 1px var(--pro-edge); } .kind img { display: block; width: 24u; height: 24u; object-fit: cover; border-radius: 2px; background: var(--pro-sunken); } .two .kind img { width: 32u; height: 32u; }
    .name { position: relative; flex: 1 1 0; min-width: 34%; height: var(--pro-row); display: grid; align-content: center; } .name > span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } .two .name { height: 100%; } .detail { font-size: var(--pro-label-size); line-height: 1.3; color: var(--pro-muted); }
    .tail { display: flex; align-items: center; gap: 6u; flex: 0 1 auto; min-width: 0; overflow: hidden; } .note { font: var(--pro-hint-size)/1.2 var(--pro-figures); color: var(--pro-muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } :host([selected]) :is(.note, .detail, .count, .word, .no) { color: var(--pro-text); } /* What has no room is not there, whole: first the note, then the word of the state. */ .more { display: flex; flex-wrap: wrap; justify-content: flex-end; align-items: center; column-gap: 6u; flex: 0 999 auto; min-width: 0; height: var(--pro-row); overflow: hidden; } .more::before { content: ""; height: 100%; margin-right: -6u; } .tail pro-state { flex: 0 1 auto; min-width: 8u; } .level { width: 24u; height: 3u; border-radius: 2u; background: var(--pro-sunken); box-shadow: inset 0 0 0 1px var(--pro-line); overflow: hidden; } .level i { display: block; height: 100%; background: var(--pro-good); transform-origin: left; } .word { font-size: var(--pro-label-size); color: var(--pro-muted); white-space: nowrap; }
    .b, .tools button { position: relative; width: var(--pro-row); height: var(--pro-row); display: grid; place-items: center; color: var(--pro-muted); border-radius: var(--pro-radius); } @hover { :is(.b, .tools button):hover { color: var(--pro-text); } } .pair { display: flex; } .star.is { color: var(--pro-accent); } .star:not(.is) { opacity: 0; }
    .tools { position: absolute; right: var(--ends, 4u); top: 50%; transform: translateY(-50%); display: flex; align-items: center; opacity: 0; pointer-events: none; }
    @hover { .row:hover .tools { opacity: 1; pointer-events: auto; } .row:hover .star { opacity: 1; } } :host(:focus-within) .row .tools { opacity: 1; pointer-events: auto; } :host(:focus-within) .star { opacity: 1; } /* What the tools would cover in part goes whole, and the name is cut before them. */ @hover { .row:hover .under { visibility: hidden; } .row:hover .name { padding-right: var(--clear, 0); } } :host(:focus-within) .under { visibility: hidden; } :host(:focus-within) .name { padding-right: var(--clear, 0); } .tools.some { position: relative; right: auto; top: auto; transform: none; opacity: 1; pointer-events: auto; }
    @hover { :host(:not(:focus-within)) .row:not(:hover) .tools.some ::slotted(:not([on])) { opacity: 0; } }
    /* Under a finger all of them stand there. A tool that has no room is left out whole, so nothing leaves the line: the name has 45% of it before the tools and the tail, and less before a state, the star and the eye do. */
    @media (hover: none) { .name { flex-basis: 45%; min-width: 60u; } .row > .tail { flex-shrink: 999; } .row > .tail:has(> pro-state:not([hidden])) { min-width: 16u; } .row > .tools { position: static; transform: none; opacity: 1; pointer-events: auto; flex: 0 999 auto; min-width: 0; height: var(--pro-row); flex-wrap: wrap; justify-content: flex-end; overflow: hidden; } .row > .tools::before { content: ""; height: 100%; } /* Up and down go together, and before the cross: a finger has the dots for them. */ .pair { order: 1; } .star { opacity: 1 !important; } }
    .run { position: absolute; left: 4u; right: 4u; bottom: 0; height: 2u; background: var(--pro-line); border-radius: 1u; overflow: hidden; } .run i { display: block; height: 100%; background: var(--pro-accent); transform-origin: left; }
    ${countCss} ${lampCss} ${offCss} .no { margin-left: calc(-1 * var(--pro-gap)); font-size: var(--pro-hint-size); } .no.near::after { content: ""; inline-size: 2u; }
    /* Beside Off a name has all the room it asks for, and gives way only once the word is gone. */ .named { display: contents; } .out .name { flex: 1 1e5 auto; } @media (hover: none) { .out .name { flex-shrink: 1; } }
    /* Beside Hidden it is the name that is cut. Where not even the beginning of it has room there, the word is on a second line, out of sight, and the name has all of the first. */
    .named.gone { display: flex; flex-wrap: wrap; align-content: flex-start; flex: 1 1 0; min-width: 34%; height: var(--pro-row); overflow-y: clip; } .two .named { height: 100%; } .gone > .name { flex: 1 1 48u; min-width: 0; } .gone > .no { flex: none; align-self: center; margin-left: 0; } @media (hover: none) { .named.gone { flex-basis: 45%; min-width: 60u; } }
    /* What is hidden or off is still read, so its name is only quieter, and its icon is dimmed. */
    .off .name { color: var(--pro-muted); } .off .kind { color: var(--pro-off); } /* Of a line that cannot be worked, neither can these. On the accent of a chosen one this grey is not read. */ :host([disabled]:not([selected])) :is(.eye, .star) { color: var(--pro-off); } /* An open eye is a sign that is not in use. A struck one and its word are what is found first. */ .hid :is(.eye, .gone > .no) { color: var(--pro-text); } pro-ask { flex: 1; min-width: 0; --ask-lines: nowrap; }
  `)];
  get list() { return this.closest('pro-list'); }
  get text() { return this.label || [...this.childNodes].filter((n) => n.nodeType === 3 || (n.nodeType === 1 && !n.slot && n.localName !== 'pro-line')).map((n) => n.textContent).join('').trim(); }
  get lines() { return [...this.children].filter((c) => c.localName === 'pro-line'); }
  build() {
    this.shadowRoot.innerHTML = `<div class="row"><span class="in"></span><button class="fold" data-part="fold" tabindex="-1">${icon('chevron')}</button><span class="grip"></span><span class="tick">${icon('check')}</span>${lampHtml}<slot name="lead"></slot><span class="kind"></span><span class="named"><span class="name"><span class="w"><slot></slot></span><span class="cut"></span><span class="detail"></span></span>${offHtml(stateWord('off'))}</span><span class="tail"><pro-state data-fit></pro-state><span class="more"><span class="level"><i></i></span><span class="word"></span><span class="note"></span><span class="count"></span></span></span><span class="tools"><slot name="tools"></slot><span class="pair"><button class="up" tabindex="-1" aria-label="Move up">${icon('up')}</button><button class="down" tabindex="-1" aria-label="Move down">${icon('down')}</button></span><button class="x" tabindex="-1" aria-label="Remove">${icon('close')}</button></span><button class="b star" data-part="star" tabindex="-1"></button><button class="b eye" data-part="hide" tabindex="-1"></button><span class="run"><i></i></span></div><div class="kids" role="group"><slot name="kids"></slot></div>`;
    this.toggleAttribute('shown', this.shown); this.row = this.$('.row');
    const mine = (g) => lineOf(g.path) === this, grip = this.$('.grip'), on = (g, ...parts) => parts.some((s) => g.path.includes(this.$(s)));
    // A finger scrolls the list, unless it takes the grip or holds still on a line.
    carry(this, {
      for: () => this.list,
      swipe: (g) => (g.path.includes(grip) ? null : 'both'),
      data: (g) => (mine(g) && !this.disabled && !on(g, '.eye', '.lamp', '.star', '.tools', '.fold') && !g.path.some((n) => n.slot === 'tools' || n.localName === 'pro-ask') ? this.list?.lift(this) ?? null : null),
      start: (d) => this.list?.lifted(d, true), end: (d) => this.list?.lifted(d, false),
    });
    this.addEventListener('click', (e) => { if (lineOf(e.composedPath()) === this && !e.composedPath().some((n) => n.slot === 'tools' || n.localName === 'button' || n.localName === 'pro-ask' || n.localName === 'input')) this.list?.press(this, { more: MAC ? e.metaKey : e.ctrlKey, run: e.shiftKey }); });
    this.addEventListener('dblclick', (e) => { if (lineOf(e.composedPath()) === this && !e.composedPath().some((n) => n.slot === 'tools' || n.localName === 'button')) this.list?.use(this); });
    // A line that is off is folded still, and nothing else of it changes.
    const act = (s, fn) => this.$(s).addEventListener('click', (e) => { e.stopPropagation(); if (s === '.fold' || !this.refuses()) fn(e); });
    act('.fold', (e) => this.list?.fold(this, !this.list.isOpen(this), e.altKey));
    act('.star', () => turn(this, 'star')); act('.lamp', () => turn(this, 'on'));
    act('.x', () => this.list?.takeOut(this)); act('.up', () => this.list?.shift(this, -1)); act('.down', () => this.list?.shift(this, 1));
    act('.eye', (e) => { if (e.altKey && this.list) this.list.alone(this); else turn(this, 'shown'); });
    // Down a column of eyes: all it passes become as the first one now is.
    let map, to; const show = (x, is) => { x.shown = is; x.emit('input', { value: is, prop: 'shown' }); };
    drag(this.$('.eye'), {
      swipe: 'y', start: () => { map = new Map(); to = !this.shown; return !this.disabled; },
      move: (g) => { for (const x of this.list?.lines ?? [this]) { const r = x.row.getBoundingClientRect(), a = Math.min(g.y0, g.y), b = Math.max(g.y0, g.y); if (r.height && r.bottom > a && r.top < b && !map.has(x) && !x.disabled) { map.set(x, x.shown); if (x.shown !== to) show(x, to); } } },
      end: () => this.list?.showed(map), cancel: () => { for (const [x, was] of map) if (x.shown !== was) show(x, was); },
    });
    const clears = this.clears = () => {
      if (!this.row.matches(':hover') && !this.matches(':focus-within')) return;
      const tools = this.$('.tools'), over = !tools.hidden && getComputedStyle(tools).position === 'absolute' ? tools.getBoundingClientRect().left : Infinity;
      for (const el of this.row.querySelectorAll('.no small, .tail > pro-state, .more > span')) el.classList.toggle('under', el.getBoundingClientRect().right > over);
      this.row.style.setProperty('--clear', `${Math.max(0, this.$('.name').getBoundingClientRect().right - over + 4)}px`);
    };
    this.row.addEventListener('pointerenter', clears); this.addEventListener('focusin', clears);
    for (const s of ['tools', 'lead']) this.$(`slot[name=${s}]`).addEventListener('slotchange', () => this.touch());
    this.$('.w slot').addEventListener('slotchange', () => { for (const l of this.lines) if (l.slot !== 'kids') l.slot = 'kids'; this.touch(); });
    this.addEventListener('change', (e) => { if (e.target !== this) this.touch(); });
  }
  connectedCallback() { super.connectedCallback(); if (this.list?._built) this.list.touch(); }
  rename() { rename(this, this.$('.name'), { value: this.text, keep: (to) => { const from = this.text; this.label = to; this.emit('change', { from: { label: from }, to: { label: to }, prop: 'label' }); } }); }
  // Asks in its own place, where that is wanted.
  asks(then) {
    const a = document.createElement('pro-ask'); Object.assign(a, { text: this.confirm, danger: true, yes: 'Remove' });
    const parts = [...this.row.children].filter((c) => !c.hidden); parts.forEach((c) => { c.hidden = true; }); this.row.append(a); this.row.classList.add('asks');
    a.addEventListener('answer', (e) => { e.stopPropagation(); a.remove(); this.row.classList.remove('asks'); parts.forEach((c) => { c.hidden = false; }); this.touch(); if (e.detail.yes) then(); else this.focus(); });
  }
  draw() {
    if (this.$('pro-ask')) return;
    const l = this.list, $ = (s) => this.$(s), show = (s, is) => { $(s).hidden = !is; }, set = (s, text) => { $(s).textContent = text; show(s, text !== ''); };
    const deep = this.depth + (l?.deep(this) ?? 0), kids = this.parent || this.lines.length > 0, tree = Boolean(l?.isTree), open = l?.isOpen(this) ?? this.open;
    if (deep !== this._deep) { $('.in').innerHTML = '<i></i>'.repeat(deep); this._deep = deep; } show('.in', deep > 0);
    show('.fold', tree); $('.fold').style.visibility = kids ? '' : 'hidden'; $('.fold').classList.toggle('is', open); $('.fold').setAttribute('aria-label', open ? 'Fold' : 'Unfold'); show('.kids', open && kids);
    show('.grip', (l?.order && !l.sort) || this.locked); $('.grip').innerHTML = icon(this.locked ? 'lock' : 'grip'); $('.row').classList.toggle('plain', !tree && !deep && $('.grip').hidden); show('.tick', l?.choosing);
    if (this.picture || this.color) { const el = document.createElement(this.picture ? 'img' : 'span'); if (this.picture) Object.assign(el, { src: this.picture, alt: '', draggable: false }); else { el.className = 'swatch'; el.style.background = tint(this.color); } $('.kind').replaceChildren(el); } else $('.kind').innerHTML = icon(this.icon);
    show('.kind', this.icon || this.picture || this.color);
    const cut = this.middle || l?.middle; show('.w', !this.label && !cut); show('.cut', this.label || cut); if (this.label || cut) { if (cut) middleCut($('.cut'), this.text); else $('.cut').textContent = this.text; }
    set('.detail', this.detail); this.row.classList.toggle('two', Boolean(this.detail));
    set('.note', this.note); set('.count', this.count === null ? '' : String(this.count)); const share = typeof this.level === 'number', word = share ? '' : this.level?.trim() || (this.level === null ? '' : '–'); set('.word', word); show('.level', share); if (share) $('.level i').style.transform = `scaleX(${Math.min(1, Math.max(0, this.level))})`;
    show('.tail pro-state', this.state); if (this.state) Object.assign($('.tail pro-state'), { is: this.state, label: /^(missing|changed|new|playing)$/.test(this.state) ? stateWord(this.state) : '' });
    const no = this.switch && !this.on, gone = !no && !this.shown, out = no || gone; if (out) $('.no small').textContent = stateWord(no ? 'off' : 'hidden'); $('.named').classList.toggle('gone', gone); show('.no', out); this.row.classList.toggle('out', no); show('.tail', this.note || this.state || this.count !== null || this.level !== null);
    $('.no').classList.toggle('near', !$('.tail').hidden); show('.lamp', this.switch); if (this.switch) { $('.lamp').setAttribute('aria-checked', this.on); $('.lamp').setAttribute('aria-label', `${this.text} on`); } this.row.classList.toggle('off', out || this.disabled); this.row.classList.toggle('hid', !this.shown && !this.disabled);
    show('.star', l?.stars); if (l?.stars) { $('.star').innerHTML = icon(this.star ? 'star-filled' : 'star'); $('.star').classList.toggle('is', this.star); $('.star').setAttribute('aria-pressed', this.star); $('.star').setAttribute('aria-label', 'Star'); }
    const tools = $('slot[name=tools]').assignedElements(), moves = Boolean(l?.moves && !l.sort && !this.locked); for (const x of tools) if (x.kind === 'plain') x.kind = 'quiet'; show('.pair', moves); show('.x', this.removable); show('.tools', tools.length || moves || this.removable); $('.tools').classList.toggle('some', tools.some((x) => x.on));
    show('.eye', l?.eyes ?? true); this.row.style.setProperty('--ends', `calc(4 * var(--pro-u)${l?.eyes ?? true ? ' + var(--pro-row) + var(--pro-gap)' : ''}${l?.stars ? ' + var(--pro-row) + var(--pro-gap)' : ''})`);
    const eye = $('.eye'); eye.innerHTML = icon(this.shown ? 'eye' : 'hidden'); eye.setAttribute('aria-label', this.shown ? 'Hide' : 'Show'); eye.dataset.proTip = this.shown ? 'Hide|⌥ click: only this one' : 'Show';
    show('.run', this.progress !== null); if (this.progress !== null) $('.run i').style.transform = `scaleX(${Math.min(1, Math.max(0, this.progress))})`;
    this.setAttribute('role', tree ? 'treeitem' : 'option'); this.setAttribute('aria-selected', this.selected); this.setAttribute('aria-label', [this.text, this.detail, word, this.note, this.shown ? '' : 'hidden', no ? 'off' : ''].filter(Boolean).join(', '));
    this.clears();
    if (tree) { this.setAttribute('aria-level', deep + 1); if (kids) this.setAttribute('aria-expanded', open); else this.removeAttribute('aria-expanded'); }
    if (this.disabled) this.setAttribute('aria-disabled', true); else this.removeAttribute('aria-disabled'); describe(this, this.disabled && this.why);
  }
}

const listOf = (head) => head.closest('pro-list, pro-tiles');
export class ProListHead extends ProElement {
  static says = 'A heading in a list. It folds what stands under it. Outside of a list it is a heading and no more.';
  static help = { mouse: [['Click', 'Folds its lines', listOf], ['⌥ click', 'Folds all of them', listOf]], finger: [['Tap', 'Folds its lines', listOf]] };
  static props = { label: '', icon: '', count: null, open: true };
  static css = sheet(`
    :host { display: flex !important; align-items: center; gap: 2u; position: sticky !important; top: var(--over, 0px); z-index: 2; height: var(--pro-head); padding: 0 4u 0 2u; background: var(--pro-panel); color: var(--pro-muted); font-size: var(--pro-label-size); } :host([data-folded]) { display: none !important; } :host(:focus-visible) { outline: 2px solid var(--pro-accent); outline-offset: -2px; } @hover { :host(:hover:not([data-alone])) { color: var(--pro-text); } }
    /* While its own place is asked for it does not stick to the top. */ :host([data-placed]) { position: static !important; } :host([data-alone]) { position: static !important; z-index: auto; padding: 0 var(--pro-space); } :is(.t, .w) { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-weight: 600; } /* How many there are, and what is said of them, follow the name. What is pressed stands at the end. */ .count { padding-left: 4u; } ::slotted([slot=note]) { flex: 0 1 auto; min-width: 0; padding-inline-start: 4u; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } .far { flex: 1 1 0; } .i .icon { transition: transform var(--pro-quick); } .i.is .icon { transform: rotate(90deg); } .k { margin-right: 4u; } :is(.i, .k) { flex: none; display: flex; } ::slotted([slot=tools]) { flex: none; } ${countCss}
  `);
  build() { this.shadowRoot.innerHTML = `<span class="i">${icon('chevron')}</span><span class="k"></span><span class="t"></span><span class="w"><slot></slot></span><span class="count"></span><slot name="note"></slot><i class="far"></i><slot name="tools"></slot>`; this.$('.w slot').addEventListener('slotchange', () => this.touch()); this.addEventListener('click', (e) => { const l = listOf(this); if (!e.composedPath().some((n) => n.slot === 'tools')) l?.fold(this, !(l.isOpen?.(this) ?? this.open), e.altKey); }); this.during(() => sized(this, () => { const by = overPadding(this); if (by) this.style.setProperty('--over', `${-by}px`); else this.style.removeProperty('--over'); })); }
  // Its name, or the words that were written in it.
  get text() { return this.label || this.$('.w slot').assignedNodes().map((n) => n.textContent).join('').trim(); }
  draw() {
    const l = listOf(this), open = l?.isOpen?.(this) ?? this.open; this.toggleAttribute('data-alone', !l); this.$('.i').hidden = !l; this.setAttribute('role', l ? 'button' : 'heading'); this.$('.k').innerHTML = icon(this.icon); this.$('.k').hidden = !this.icon;
    this.$('.count').textContent = this.count ?? ''; this.$('.t').hidden = !this.label; this.$('.w').hidden = Boolean(this.label); if (this.label) middleCut(this.$('.t'), this.label); this.$('.i').classList.toggle('is', open);
    if (l) { this.setAttribute('aria-expanded', open); this.removeAttribute('aria-level'); } else { if (!this.hasAttribute('aria-level')) this.setAttribute('aria-level', 3); this.removeAttribute('aria-expanded'); } this.setAttribute('aria-label', `${this.text}${this.count === null ? '' : `, ${this.count}`}`);
  }
}
orText('count', ProLine, ProListHead); orText('level', ProLine);
ProLine.define('pro-line'); ProListHead.define('pro-list-head');
