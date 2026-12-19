// Finished pictures, looked at large, two beside each other, or as small as they will be seen.
import { sheet, esc } from '../core/element.js';
import { drag } from '../core/gesture.js';
import { icon } from '../core/icons.js';
import { tell } from '../core/text.js';
import { softly } from '../core/press.js';
import { ProDialog } from './dialog.js';
import './press.js';

const AWAY = 48; // Pixels a finger goes before the next picture comes.
const nameOf = (el, i) => el.alt || el.getAttribute('aria-label') || el.title || `Picture ${i + 1}`;
// What is shown is a copy, so the app's own picture stays where it is.
function copyOf(el, name) {
  if (el.localName === 'canvas') { const c = document.createElement('canvas'); c.width = el.width; c.height = el.height; c.getContext('2d').drawImage(el, 0, 0); c.setAttribute('role', 'img'); c.setAttribute('aria-label', name); return c; }
  const c = el.cloneNode(true); c.removeAttribute('id'); c.removeAttribute('slot'); c.removeAttribute('loading'); c.hidden = false; c.draggable = false; if (el.localName === 'img') c.alt = name;
  return c;
}

// Its children are the pictures: an img with its `alt`, or a canvas, and `data-note` for
// a word beside the name. `at` is the one that is shown, `other` the one beside it, and
// `sizes` where it will be seen and how wide: "Home:360 Search:246 Phone:168".
export class ProViewer extends ProDialog {
  static says = 'Finished pictures, large, two beside each other, or as small as they will be seen.';
  static help = { mouse: [['← →', 'The one before, the next one'], ['⇧ ← →', 'The same for the one at the right'], ['Esc', 'Closes it']], finger: [['Swipe', 'The next one'], ['Tap outside', 'Closes it']] };
  static props = { ...ProDialog.props, size: 'full', view: 'one', at: 0, other: 1, sizes: 'Large:360 Small:246 Phone:168 List:120', empty: 'No pictures yet' };
  static css = [...ProDialog.css, sheet(`
    .full { height: calc(100dvh - 32px); } .body { grid-template: minmax(0, 1fr) / minmax(0, 1fr); gap: 1px; padding: 0; overflow: hidden; background: var(--pro-line); -webkit-user-select: none; user-select: none; } .body.two { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); } .body:focus-visible { outline: 2px solid var(--pro-accent); outline-offset: -2px; }
    @media (max-width: 599px) { .body.two { grid-template: repeat(2, minmax(0, 1fr)) / minmax(0, 1fr); } .full { inset: 0; margin: 0; width: 100vw; height: 100dvh; max-width: none; max-height: none; border-radius: 0; padding: var(--pro-safe-top) var(--pro-safe-right) var(--pro-safe-bottom) var(--pro-safe-left); } }
    pro-segment { flex: none; } figure { display: grid; grid-template-rows: minmax(0, 1fr) auto; min-width: 0; margin: 0; background: var(--pro-panel); } .pic { min-height: 0; padding: 12u; touch-action: pan-y; } .pic:not(.small) > * { display: block; width: 100%; height: 100%; object-fit: contain; }
    figcaption { display: flex; align-items: center; justify-content: center; gap: 8u; min-width: 0; padding: 0 8u 8u; } figcaption button { flex: none; display: grid; place-items: center; width: max(var(--pro-row), var(--pro-least)); height: max(var(--pro-row), var(--pro-least)); border-radius: var(--pro-radius); color: var(--pro-muted); } @hover { figcaption button:hover { color: var(--pro-text); background: var(--pro-raised); } } /* It is as wide as the longest line of them all, so an arrow stays under the pointer that goes through them. */ .line { display: grid; min-width: 0; } .line > * { grid-area: 1 / 1; display: flex; align-items: center; justify-content: center; gap: 8u; min-width: 0; } .room { visibility: hidden; font-style: normal; } .room i { font-style: normal; } .room i::before { content: attr(data-words); }
    .name { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } .of, .more { flex: none; color: var(--pro-muted); } .of { font: var(--pro-hint-size)/1 var(--pro-figures); }
    .none { display: grid; place-items: center; padding: 12u; margin: 0; color: var(--pro-muted); background: var(--pro-panel); } .none[hidden] { display: none; }
    .pic.small { display: flex; flex-wrap: wrap; align-content: safe center; align-items: end; justify-content: center; gap: 24px; overflow: auto; } .small > span { display: grid; gap: 4u; font-size: var(--pro-label-size); color: var(--pro-muted); } .small > span > :first-child { display: block; width: calc(var(--at) * 1px); max-width: 100%; height: auto; }
  `)].flat();
  build() {
    super.build();
    this.$('.close').insertAdjacentHTML('beforebegin', '<pro-segment label="View" bare><option value="one">One</option><option value="two">Two</option><option value="small">Small</option></pro-segment>');
    const body = this.$('.body'), seg = this.$('pro-segment'); body.innerHTML = '<slot hidden></slot><figure class="a"></figure><figure class="b"></figure><p class="none"></p>'; body.tabIndex = 0; body.setAttribute('role', 'group');
    this.$('.body > slot').addEventListener('slotchange', () => this.touch());
    for (const type of ['input', 'change', 'grab', 'release']) seg.addEventListener(type, (e) => { e.stopPropagation(); if (type === 'change') { this.view = seg.value; this.draw(); this.says(); } });
    const right = (path) => path.includes(this.$('.b'));
    body.addEventListener('click', (e) => { const by = e.target.closest('button')?.dataset.by; if (by) this.step(Number(by), right(e.composedPath())); });
    body.addEventListener('pointerover', (e) => { const n = e.target.closest('.name'); if (n) n.title = n.scrollWidth > n.clientWidth ? n.textContent : ''; });
    this.box.addEventListener('keydown', (e) => {
      const by = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (!by || e.defaultPrevented || e.isComposing || e.metaKey || e.ctrlKey || e.altKey || seg.contains(e.target)) return;
      e.preventDefault(); this.step(by, e.shiftKey && this.kindOf === 'two');
    });
    // A finger pulls it aside, and the next one comes.
    let pic = null; const back = () => { if (pic) pic.style.translate = ''; pic = null; };
    drag(body, { axis: 'x', swipe: 'y', start: (g) => { pic = g.path.find((n) => n.classList?.contains('pic')); return Boolean(g.touch && pic && this.pictures.length > 1); }, move: (g) => { pic.style.translate = `${g.dx}px`; }, end: (g) => { const b = this.$('.b').contains(pic); back(); if (Math.abs(g.dx) > AWAY) this.step(g.dx > 0 ? -1 : 1, b); }, click: back, cancel: back });
  }
  get pictures() { return [...this.children].filter((c) => !c.slot); }
  get kindOf() { return this.view === 'two' && this.pictures.length < 2 ? 'one' : this.view; }
  // It goes round, and past the one that stands beside it.
  step(by, right) {
    const n = this.pictures.length, two = this.kindOf === 'two', beside = right ? this.at : this.other; if (n < 2) return;
    let i = right ? this.other : this.at; do i = (i + by + n) % n; while (two && n > 1 && i === beside); if (right) this.other = i; else this.at = i;
    this.draw(); this.says(); this.emit('choose', { value: i, values: two ? [this.at, this.other] : [this.at] });
  }
  says() { tell(this.$('.body').getAttribute('aria-label')); }
  showAt(i, opener) { this.at = i; this.show(opener); }
  side(fig, i, small) {
    const all = this.pictures, el = all[i], name = nameOf(el, i), turn = (by, what) => (all.length > 1 ? `<button type="button" data-by="${by}" aria-label="${what}">${icon(by < 0 ? 'left' : 'right')}</button>` : '');
    const lines = all.map((p, k) => [['name', nameOf(p, k)], ['more', p.dataset.note], ['of', `${k + 1} of ${all.length}`]].filter(([, words]) => words)), parts = (l, one) => l.map(([c, words]) => one(c, esc(words))).join('');
    const key = `${i} ${JSON.stringify(lines)} ${small && this.sizes} ${el.currentSrc || el.src || ''}`; if (fig._key === key && fig._of === el) return; const held = fig.contains(this.shadowRoot.activeElement) && this.shadowRoot.activeElement.dataset.by; fig._key = key; fig._of = el;
    fig.innerHTML = `<div class="pic${small ? ' small' : ''}"></div><figcaption>${turn(-1, 'The one before')}<div class="line"><div>${parts(lines[i], (c, words) => `<span class="${c}">${words}</span>`)}</div>${lines.map((l) => `<i class="room" aria-hidden="true">${parts(l, (c, words) => `<i class="${c}" data-words="${words}"></i>`)}</i>`).join('')}</div>${turn(1, 'The next one')}</figcaption>`;
    const pic = fig.firstChild; if (!small) pic.append(copyOf(el, name));
    else for (const s of this.sizes.split(/\s+/).filter(Boolean)) { const [where, w] = s.split(':'), box = document.createElement('span'); box.style.setProperty('--at', w); box.append(copyOf(el, name), `${where.replaceAll('_', ' ')}, ${w} px`); pic.append(box); }
    if (held) fig.querySelector(`[data-by="${held}"]`)?.focus(softly);
  }
  draw() {
    // Nothing is copied before it is opened, and then anew, since a canvas may be drawn since.
    const opens = this.open && !this.box.open; if (opens) for (const f of this.shadowRoot.querySelectorAll('figure')) f._key = null; if (!this.open) { super.draw(); return; }
    const n = this.pictures.length, seg = this.$('pro-segment'), body = this.$('.body'), a = this.$('.a'), b = this.$('.b'), none = this.$('.none');
    none.hidden = n > 0; none.textContent = this.empty; a.hidden = !n; seg.hidden = !n;
    if (!n) { b.hidden = true; body.classList.remove('two'); body.setAttribute('aria-label', this.empty); }
    else {
      this._p.at = Math.min(n - 1, Math.max(0, this.at)); if (n > 1 && (this.other === this.at || this.other >= n)) this._p.other = (this.at + 1) % n;
      const view = this.kindOf, two = view === 'two', name = (i) => nameOf(this.pictures[i], i); body.classList.toggle('two', two); b.hidden = !two; this.side(a, this.at, view === 'small'); if (two) this.side(b, this.other);
      seg.value = view; seg.querySelector('[value=two]').disabled = n < 2; body.setAttribute('aria-label', two ? `${name(this.at)} and ${name(this.other)}, ${this.at + 1} and ${this.other + 1} of ${n}` : `${name(this.at)}, ${this.at + 1} of ${n}`);
    }
    super.draw(); if (opens) body.focus(softly);
  }
}
ProViewer.define('pro-viewer');
