// What the app has to say: beside the work, or over it for a moment.
import { ProElement, downCss, sheet, named, esc } from '../core/element.js';
import { icon } from '../core/icons.js';
import { byHand, opener } from '../core/press.js';
import { sized } from '../core/sized.js';
import { deepActive, seen } from '../core/float.js';
import { inside } from '../core/tree.js';
import { mirror, stops, units, writes } from './helpers.js';
import { stateName } from './state.js';
import './press.js';

const bad = (kind) => stateName(kind) === 'failed';
// What a message says, in one line and without its button.
const lineOf = (n) => [n.heading.replace(/[.:]$/, ''), [...n.childNodes].filter((c) => !c.slot).map((c) => c.textContent).join('').trim()].filter(Boolean).join('. ');

export class ProNotice extends ProElement {
  static says = 'Something the app has to say, and what can be done about it.';
  static help = { mouse: [['Click ×', 'Puts it away', (el) => el.removable]], finger: [['Tap ×', 'Puts it away', (el) => el.removable]] };
  static props = { kind: 'info', heading: '', open: true, removable: false, icon: '', slim: false, banner: false, quiet: false, anchor: '', count: 1 };
  static css = [downCss, sheet(`
    :host { --pro-quiet-over: var(--pro-sunken); display: grid; grid-template-columns: var(--pro-icon) minmax(0, 1fr) auto auto; gap: 0 var(--pro-space); align-items: center; align-content: center; min-height: var(--pro-first); padding: 4u 8u; background: var(--pro-raised); color: var(--pro-text); border-radius: var(--pro-radius); box-shadow: inset 3px 0 0 var(--c, var(--pro-edge)); }
    :host([data-pro-kind=done]) { --c: var(--pro-good); } :host([data-pro-kind=warning]) { --c: var(--pro-warn); } :host(:is([data-pro-kind=error], [data-pro-kind=failed])) { --c: var(--pro-danger); } :host([data-pro-kind=offer]) { --c: var(--pro-accent); } .i { display: grid; place-items: center; --mark: 10u; color: var(--c, var(--pro-muted)); }
    /* The sign belongs to the first line, and with more than two so do the buttons. */ :host([data-two]) .i { align-self: start; height: var(--pro-leading); } :host([data-tall]) { padding-block: 8u; } :host([data-tall]) :is(.close, .do:not(.under)) { align-self: start; margin-top: max(-4u, (var(--pro-leading) - var(--pro-row)) / 2); } .h { font-weight: 600; } .say { display: block; min-width: 0; overflow-wrap: anywhere; } .times { color: var(--pro-muted); margin-left: 6u; }
    .do { display: flex; align-items: center; gap: var(--pro-space); } .do.under { grid-area: 2 / 2 / auto / -1; margin: 4u 0; }
    .close { grid-column: 4; display: grid; place-items: center; width: var(--pro-row); height: var(--pro-row); border-radius: var(--pro-radius); color: var(--pro-muted); } @hover { .close:hover { color: var(--pro-text); background: var(--pro-panel); } }
    :host([slim]) { min-height: var(--pro-row); padding: 0 4u 0 8u; font-size: var(--pro-label-size); } :host([slim]) .say { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } :host([slim]) .h { margin-right: 6u; } :host(:not([slim])) .h { display: block; }
    :host([banner]) { border-radius: 0; border-bottom: 1px solid var(--pro-line); padding: 4u 12u; } :host([data-pro-anchor]) { box-shadow: inset 3px 0 0 var(--c, var(--pro-edge)), var(--pro-shadow); position: fixed; inset: auto; height: auto; margin: 0; border: 0; max-width: min(280u, 90vw); }
  `)];
  build() {
    this.shadowRoot.innerHTML = `<span class="i"></span><span class="say"><span class="h"></span><slot></slot><span class="times number"></span></span><span class="do"><slot name="action"></slot></span><button class="close" aria-label="Dismiss">${icon('close')}</button>`;
    this.$('.close').addEventListener('click', () => this.close());
    for (const s of this.shadowRoot.querySelectorAll('slot')) s.addEventListener('slotchange', () => this.fit());
    sized([this, this.$('.do')], () => this.fit());
    if (this.anchor) for (const [on, type] of [[window, 'resize'], [window, 'scroll']]) this.hear(on, type, () => this.stand(), true);
  }
  // It goes out of sight by itself: an app that keeps it takes it away when it hears `closed`.
  show() { this.open = true; this.draw(); }
  close(value = null, how = 'button') { if (!this.open) return; this._ended = { how, value }; this.open = false; this.draw(); }
  connectedCallback() {
    // Read out at once only when it came while the person was at work, and only an error.
    this._late ??= document.readyState === 'complete';
    super.connectedCallback();
    if (this.anchor) this.stand();
  }
  disconnectedCallback() { super.disconnectedCallback(); const { host } = this; if (host?.getAttribute('aria-describedby') === this.id) host.removeAttribute('aria-describedby'); }
  // What can be done about it stands under the words, where they would have too little room beside it.
  fit() {
    const say = this.$('.say'), by = this.$('.do'); by.classList.remove('under');
    const room = say.clientWidth; if (!this.slim && by.offsetWidth && room < units(this, 160)) { say.style.whiteSpace = 'nowrap'; const cut = say.scrollWidth > room; say.style.whiteSpace = ''; by.classList.toggle('under', cut); }
    const lines = this.slim ? 1 : Math.round(say.offsetHeight / parseFloat(getComputedStyle(say).lineHeight)); this.toggleAttribute('data-two', lines > 1); this.toggleAttribute('data-tall', lines > 2);
    // One line that is cut is read whole in its tip.
    if (this.slim && say.scrollWidth > say.clientWidth) say.dataset.proTip = lineOf(this).replaceAll('|', '/'); else delete say.dataset.proTip;
  }
  // Under the control it is the reason of.
  stand() {
    const host = this.host = this.getRootNode().querySelector(this.anchor);
    if (!host || this.hidden) return;
    this.id ||= `pro-notice-${Math.round(performance.now() * 1000)}`; host.setAttribute('aria-describedby', this.id);
    this.popover = 'manual'; const r = host.getBoundingClientRect(), out = r.bottom < 0 || r.top > innerHeight || !r.width, box = seen(this);
    if (out === this.matches(':popover-open')) this[out ? 'hidePopover' : 'showPopover']();
    if (!out) Object.assign(this.style, { left: `${Math.max(box.left + 8, Math.min(box.right - this.offsetWidth - 8, r.left))}px`, top: `${r.bottom + 4 + this.offsetHeight > box.bottom ? r.top - this.offsetHeight - 4 : r.bottom + 4}px` });
  }
  draw() {
    mirror(this, 'kind', 'anchor');
    writes(this, 'role', this.quiet ? null : bad(this.kind) && this._late ? 'alert' : 'status');
    const sign = this.icon || (/^(done|warning|error|failed)$/.test(this.kind) ? '' : this.kind === 'offer' ? 'star' : 'info'); this.$('.i').innerHTML = sign ? icon(sign) : `<pro-state is="${esc(this.kind)}" aria-hidden="true"></pro-state>`; this.$('.h').textContent = this.heading; this.$('.h').hidden = !this.heading;
    this.$('.times').textContent = this.count > 1 ? `×${this.count}` : ''; this.$('.times').hidden = this.count < 2;
    this.$('.close').hidden = !this.removable; if (this.isConnected) this.fit();
    const shut = this._was && !this.open; if (this.open !== (this._was ?? true)) this.hidden = !this.open;
    this._was = this.open; if (this.anchor) this.stand();
    if (shut) this.emit('closed', this._ended ?? { how: 'button', value: null }, { bubbles: false });
    this._ended = null;
  }
}

// One place on a page for messages that come and go. They stand in the top layer,
// and wait while they are looked at.
export class ProToasts extends ProElement {
  static says = 'Messages that come and go by themselves.';
  static help = { mouse: [['F6', 'Goes to the newest, and back'], ['Esc', 'Closes it'], ['Point at it', 'It stays']], finger: [['Tap ×', 'Closes it']] };
  static props = { label: 'Messages', place: 'bottom', most: 3 };
  static css = [downCss, sheet(`
    :host { display: contents; } .live { position: fixed; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
    .stack { position: fixed; inset: auto; margin: 0; padding: 0; border: 0; background: none; overflow: visible; width: min(320u, 100vw - 24px); display: none; grid-template-columns: minmax(0, 1fr); gap: 8u; } .stack:popover-open { display: grid; }
    ::slotted(pro-notice) { box-shadow: inset 3px 0 0 var(--c, var(--pro-edge)), var(--pro-shadow) !important; animation: come 120ms; } @keyframes come { from { opacity: 0; transform: translateY(8px); } } @media (prefers-reduced-motion: reduce) { ::slotted(pro-notice) { animation: none; } }
    .fold ::slotted(pro-notice) { display: none; } .pile { display: none; background: var(--pro-raised); border-radius: var(--pro-radius); box-shadow: inset 0 0 0 1px var(--pro-edge), var(--pro-shadow); } :is(.fold, .open) .pile { display: flex; } .open .pile { position: sticky; top: 0; z-index: 1; justify-self: end; } .open .more { display: none; } .pile button { border-radius: inherit; } @hover { .pile button:hover { text-decoration: underline; text-underline-offset: 2px; } } .clear { flex: none; padding: 0 12u; min-height: max(var(--pro-first), var(--pro-least)); color: var(--pro-muted); } .more { display: flex; align-items: center; gap: var(--pro-space); flex: 1; min-width: 0; height: max(var(--pro-first), var(--pro-least)); padding: 0 12u; text-align: left; } .more pro-state { flex: none; } .last { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .all { display: contents; } .open { max-height: calc(var(--pro-seen-height) * .6); overflow: auto; }
  `)];
  build() {
    this.shadowRoot.innerHTML = '<div class="live" role="status" aria-live="polite" aria-atomic="false"></div><div class="live" role="alert" aria-atomic="false"></div><div class="stack" popover="manual" role="region"><div class="pile"><button class="more"><pro-state hidden></pro-state><span class="last"></span></button><button class="clear">Dismiss all</button></div><slot></slot></div>';
    this.stack = this.$('.stack'); this.kept = new Map();
    this.$('slot').addEventListener('slotchange', () => this.sync());
    this.$('.more').addEventListener('click', () => { this.unfolded = true; this.sync(); this.enter(this.notices[0]); });
    this.$('.clear').addEventListener('click', () => this.clear());
    // Where the person was is known as they come in here, by a key or by a press.
    this.stack.addEventListener('pointerdown', () => { const now = deepActive(); if (now !== document.body && !inside(now, this)) this._back = now; }, true);
    // A browser takes the focus from one that hides before it is told of, so which had it is kept.
    for (const type of ['pointerdown', 'focusin']) this.hear(window, type, (e) => { this._at = e.composedPath().find((n) => n.localName === 'pro-notice') ?? null; }, true);
    // A message that grows as it is drawn, or as its words change, stays in the window.
    sized(this.stack, () => this.stack.matches(':popover-open') && this.stand());
    this.hear(window, 'keydown', (e) => { if (e.key !== 'F6' || !this.notices.length || e.defaultPrevented) return; e.preventDefault(); if (inside(deepActive(), this)) { this.leave(); return; } this._back = opener(); if (this.stack.classList.contains('fold')) this.$('.more').focus(); else this.enter(this.notices.at(-1)); });
    this.stack.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !e.isComposing) { e.preventDefault(); e.stopPropagation(); this.close(this.notices.at(-1), 'escape'); }
      // A key held since before it came presses nothing here.
      if (e.repeat && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); e.stopPropagation(); }
    }, true);
    for (const [on, type] of [[window, 'resize'], [visualViewport, 'resize'], [window, 'focusin']]) this.hear(on, type, () => this.stack.matches(':popover-open') && this.stand());
    // One that is closed by its own cross says so without bubbling, so it is heard on the way down.
    this.addEventListener('closed', (e) => this.close(e.target, e.detail.how), true);
  }
  connectedCallback() { super.connectedCallback(); this._clock = setInterval(() => this.wait(), 100); }
  disconnectedCallback() { super.disconnectedCallback(); clearInterval(this._clock); }
  get notices() { return [...this.children].filter((c) => c.localName === 'pro-notice' && !c.hidden); }

  // `action: { label, run }` is a button. `history` makes it Undo, for as long as the
  // step just made is the last one. `time` in milliseconds; 0 stays until it is closed.
  say(text, { kind = 'info', heading = '', action, history, time, id } = {}) {
    const words = `${heading} ${text}`, step = history?.done.at(-1);
    let it = this.notices.find((n) => (id ? n.dataset.id === String(id) : n._words === words)), had = Boolean(it);
    if (!it) { it = document.createElement('pro-notice'); Object.assign(it, { quiet: true, removable: true, _mine: true }); if (id) it.dataset.id = id; }
    const act = history && step ? { label: 'Undo', keys: 'mod+z', run: () => history.done.at(-1) === step && history.undo() } : action;
    const fill = (t, how = {}) => { it.replaceChildren(t); if (how.kind) it.kind = how.kind; if (how.heading !== undefined) it.heading = how.heading; it._words = `${it.heading} ${t}`; };
    fill(text, { kind, heading });
    if (act) { const b = document.createElement('pro-button'); b.slot = 'action'; b.append(act.label); b.addEventListener('click', () => { act.run?.(); this.close(it, 'picked'); }); it.append(b); }
    if (had) it.count += 1; else this.append(it);
    this.kept.set(it, { left: time ?? this.lasts(it) });
    if (step) { const gone = () => { if (history.done.at(-1) !== step) { history.removeEventListener('step', gone); this.close(it, 'outside'); } }; history.addEventListener('step', gone); }
    this.tell(words.trim(), kind); this.sync();
    return { close: () => this.close(it), set: (t, how) => { const b = it.querySelector('[slot=action]'); fill(t, how); if (b) it.append(b); const k = this.kept.get(it); if (k) k.left = how?.time ?? (bad(it.kind) ? 0 : time ?? this.lasts(it)); this.tell(t, it.kind); this.sync(); }, element: it };
  }
  // Both places a screen reader listens to are there from the start, since one that
  // comes with its words in it is not heard. Two that come together are both said.
  tell(text, kind) { const live = this.shadowRoot.querySelectorAll('.live')[bad(kind) ? 1 : 0]; setTimeout(() => { const p = document.createElement('p'); p.textContent = text; live.append(p); setTimeout(() => p.remove(), 2000); }, 30); }
  // An error stays. The rest is there for as long as it takes to read, and longer where something can be done.
  lasts(n) { return bad(n.kind) ? 0 : (n.querySelector('[slot=action]') ? 6000 : 4000) + 50 * Math.max(0, `${n.heading} ${n.textContent}`.trim().length - 40); }
  wait() {
    if (!this.kept.size) return;
    if (document.hidden || this.stack.matches(':focus-within') || this.matches(':focus-within') || (matchMedia('(any-hover: hover)').matches && [this.stack, ...this.notices].some((n) => n.matches(':hover')))) return;
    for (const [it, k] of this.kept) if (k.left > 0) { k.left -= 100; if (k.left <= 0) this.close(it, 'outside'); }
  }
  enter(it) { (it && stops(it)[0])?.focus(); }
  leave() { const back = this._back; this._back = null; back?.focus?.({ preventScroll: true }); }
  // Tells it as well, with the name it was given and the notice.
  close(it = this.notices.at(-1), how = 'button') {
    if (!it || !this.kept.has(it)) return;
    const all = this.notices, next = all[all.indexOf(it) + 1] ?? all[all.indexOf(it) - 1], had = it.contains(deepActive()) || it.matches(':focus-within') || (this._at === it && deepActive() === document.body);
    this.kept.delete(it);
    it.close(null, how); if (it._mine) it.remove(); this.emit('closed', { how, value: it.dataset.id ?? null, notice: it }, { bubbles: false });
    this.sync();
    // The focus goes to the next one, and at the end back to the work. After a click it goes there at once, or the others would stay for it.
    if (had) { if (next && !byHand()) this.enter(next); else this.leave(); }
  }
  // All of them at once. The focus goes back to the work, where it was in one of them.
  clear() { const had = this.stack.contains(this.shadowRoot.activeElement); for (const it of this.notices) this.close(it); if (had) this.leave(); }
  sync() {
    const all = this.notices;
    for (const n of all) if (!this.kept.has(n)) { n.quiet = true; this.kept.set(n, { left: this.lasts(n) }); this.tell(`${n.heading} ${n.textContent.trim()}`.trim(), n.kind); }
    for (const n of this.kept.keys()) if (!all.includes(n)) this.kept.delete(n);
    if (all.length <= this.most) this.unfolded = false;
    const fold = all.length > this.most && !this.unfolded;
    this.stack.classList.toggle('fold', fold); this.stack.classList.toggle('open', Boolean(this.unfolded));
    // An error or a warning among them is seen and read though they are folded, and else what came last.
    const worst = ['failed', 'warning'].find((k) => all.some((n) => stateName(n.kind) === k)), one = worst ? all.findLast((n) => stateName(n.kind) === worst) : all.at(-1), sign = this.$('.more pro-state'); sign.hidden = !worst; if (worst) sign.is = worst;
    if (fold) this.$('.last').textContent = `${all.length} messages. ${worst ? '' : 'The last: '}${lineOf(one)}`;
    const shown = this.stack.matches(':popover-open');
    if (!all.length) { if (shown) this.stack.hidePopover(); return; }
    // The newest thing in the top layer is on top, so it comes anew over a dialog.
    if (!shown) this.stack.showPopover(); else if (this._last !== all.at(-1) && document.querySelector(':modal') && !this.stack.matches(':focus-within')) { this.stack.hidePopover(); this.stack.showPopover(); }
    this._last = all.at(-1);
    this.stand();
  }
  // Never over what the person works on now, nor over what the app keeps clear.
  stand() {
    const s = this.stack, [at, side] = this.place.split('-'), top = at === 'top', w = s.offsetWidth, h = s.offsetHeight, box = seen(s), x = side === 'right' ? box.right - w - 12 : side === 'left' ? box.left + 12 : (box.left + box.right - w) / 2;
    let y = top ? box.top + 12 : box.bottom - h - 12;
    const now = deepActive(), keep = [...document.querySelectorAll('[data-pro-keep-clear]')];
    if (now && now !== document.body && !this.stack.matches(':focus-within') && now.offsetHeight < innerHeight / 3) keep.push(now);
    const rects = keep.map((n) => n.getBoundingClientRect()).filter((r) => r.width && r.right > x && r.left < x + w).sort((a, b) => (top ? a.top - b.top : b.bottom - a.bottom));
    for (const r of rects) if (r.bottom > y - 8 && r.top < y + h + 8) y = top ? r.bottom + 8 : r.top - h - 8;
    if (y < box.top + 12 && !top) y = box.top + 12;
    Object.assign(s.style, { left: `${x}px`, top: `${y}px` });
  }
  draw() { this.stack.setAttribute('aria-label', named(this)); this.sync(); }
}
ProNotice.define('pro-notice'); ProToasts.define('pro-toasts');
