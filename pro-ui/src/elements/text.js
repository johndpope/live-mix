// What a person writes in words: a name, a title, a note, a question, a search.
import { ProElement, sheet, named, offer, reach, setHtml, wordsOf } from '../core/element.js';
import { float } from '../core/float.js';
import { byId } from '../core/tree.js';
import { keyOf } from '../core/keys.js';
import { icon } from '../core/icons.js';
import { rank } from '../core/rank.js';
import { sized } from '../core/sized.js';
import { tell } from '../core/text.js';
import { pressed } from '../core/tint.js';
import { clamp } from '../core/value.js';
import { isSaid, passOn } from '../core/aria.js';
import { rowCss, labelHtml } from './numbers.js';
import { signCss, listCss, TURN, drawName, lineHtml, sends, setText, signOf, walker } from './lines.js';

// What the browser itself finds wrong with a text, asked of a field that is on no page.
const BAD = { email: 'Not an email address', url: 'Not a web address' }; let probe = null;
const misses = (v, type, pattern) => {
  if (!v || !(BAD[type] || pattern)) return '';
  probe ??= document.createElement('input'); probe.type = BAD[type] ? type : 'text'; if (pattern) probe.pattern = pattern; else probe.removeAttribute('pattern'); probe.value = v;
  return probe.validity.typeMismatch ? BAD[type] : probe.validity.patternMismatch ? 'Not written as asked' : '';
};

// Where the letter at this place of a field stands on the screen.
function placeOf(field, at) {
  const s = getComputedStyle(field), r = field.getBoundingClientRect(), many = field.localName === 'textarea', box = document.createElement('div'), end = document.createElement('span');
  box.style.cssText = `position:fixed;visibility:hidden;left:${r.left}px;top:${r.top}px;width:${r.width}px;white-space:${many ? 'pre-wrap' : 'pre'};overflow-wrap:break-word;font:${s.font};letter-spacing:${s.letterSpacing};word-spacing:${s.wordSpacing};padding:${s.padding}`;
  end.textContent = '\u200b'; box.append(field.value.slice(0, at), end);
  field.parentNode.append(box);
  const p = end.getBoundingClientRect(); box.remove();
  const left = clamp(p.left - field.scrollLeft, r.left, r.right), top = many ? p.top - field.scrollTop : r.top, bottom = many ? p.bottom - field.scrollTop : r.bottom;
  return { x: left, y: top, left, right: left, top, bottom, width: 0, height: bottom - top };
}

// Whether the browser makes a field as high as its words.
const SIZES = Boolean(globalThis.CSS?.supports?.('field-sizing', 'content'));

// Typing tells `input` at each letter and `change` once, when it is kept: by Enter,
// or ⌘Enter where Enter is a new line, and by leaving. Escape drops it. What the app
// sets while a person writes waits, and only comes in if nothing was written. With `controlled`
// the text is the app's at any time: what is written stays only where the app sets it too.
export class ProText extends ProElement {
  static formAssociated = true;
  static focuses = true;
  static passes = true;
  static says = 'Something written in words.';
  static help = { mouse: [['Click', 'Writes'], ['Enter', 'Keeps it'], ['Esc', 'Back to what it was']], finger: [['Tap', 'Writes']] };
  static props = {
    label: '', name: '', value: '', placeholder: '', lines: 1, most: 8, max: null, wrong: '', needed: false, readonly: false, copy: false, secret: false, bare: false,
    disabled: false, why: '', busy: false, mixed: false, spell: false, code: false, type: 'text', enter: '', signs: '', controlled: false,
    required: false, minlength: null, maxlength: null, pattern: '', autocomplete: 'off', inputmode: '', enterkeyhint: '',
  };
  static css = [signCss, listCss, sheet(`${rowCss}
    :host { align-items: start; } .label { min-height: var(--pro-row); align-self: start; } .star { color: var(--pro-danger); margin-left: -2u; } .label:not(.changed):has(.star:not([hidden])) .name { margin-right: 0; }
    .col { min-width: 0; }
    .frame { --e: var(--pro-edge); position: relative; display: flex; align-items: flex-end; min-height: var(--pro-row); background: var(--pro-field); border: 1px solid var(--e); border-radius: var(--pro-corners, var(--pro-radius)); }
    @hover { .frame:hover { --e: var(--pro-text); } .end:hover { color: var(--pro-text); } }
    /* A finger may come down as far beside it as beside a button. */ .frame { isolation: isolate; } .frame::before { content: ""; position: absolute; z-index: -1; inset: calc((var(--pro-row) - var(--pro-grip)) / 2 - 1px) -1px; }
    /* The ring is round what has the focus: the field, or one of the buttons in it. */
    .frame:has(> .in:focus) { --e: var(--pro-accent); box-shadow: 0 0 0 1px var(--e); } .frame.bad, .frame.bad:has(> .in:focus) { --e: var(--pro-danger); }
    .in { flex: 1; display: block; min-width: 0; width: 0; height: calc(var(--pro-row) - 2px); margin: 0; border: 0; padding: 0 6u; background: none; color: inherit; font: var(--pro-text-size)/var(--pro-leading) var(--pro-font); font-style: inherit; font-variant-numeric: inherit; word-spacing: inherit; outline: none; text-overflow: ellipsis; resize: none; -webkit-user-select: text; user-select: text; touch-action: auto; }
    .ruler { position: absolute; width: 0; height: 0; overflow: hidden; visibility: hidden; font: var(--pro-text-size)/var(--pro-leading) var(--pro-font); letter-spacing: inherit; white-space: pre; } .ruler i { display: inline-block; font-style: inherit; }
    :host([code]) :is(.in, .ruler) { font-family: var(--pro-code); word-spacing: normal; }
    textarea.in { border-radius: inherit; padding: calc((var(--pro-row) - var(--pro-leading)) / 2 - 1px) 6u; height: auto; }
    @supports (field-sizing: content) { textarea.in { --pad: calc(var(--pro-row) - var(--pro-leading) - 2px); field-sizing: content; min-height: calc(var(--lines, 1) * var(--pro-leading) + var(--pad)); max-height: calc(var(--most, 1) * var(--pro-leading) + var(--pad)); overflow-y: auto; } }
    .in:focus { font-size: max(var(--pro-text-size), var(--pro-type-size)); text-overflow: clip; } .in::placeholder { color: var(--pro-muted); opacity: 1; } .in::selection { background: var(--pro-accent); color: var(--pro-on-accent); }
    .end { flex: none; display: flex; align-items: center; justify-content: center; gap: 2u; min-width: var(--pro-row); height: var(--pro-row); margin: -1px; color: var(--pro-muted); --pro-ring-offset: -3px; } .end.said { color: var(--pro-good); padding: 0 6u 0 4u; font-size: var(--pro-label-size); }
    .end:not(.go) { --beyond: calc((var(--pro-row) - 6px - var(--pro-grip)) / 2); border: 3px solid transparent; background-clip: padding-box; border-radius: calc(var(--pro-radius) + 1px); } .end:not(.go, .said):active { background-color: ${pressed()}; }
    .go { --beyond: calc((var(--pro-row) - 6px - var(--pro-grip)) / 2); color: var(--pro-on-accent); background: var(--pro-accent); min-width: calc(var(--pro-row) - 6px); height: calc(var(--pro-row) - 6px); margin: 2px; border-radius: 2px; --pro-ring-offset: 1px; } .go[disabled] { background: none; color: var(--pro-off); } @hover { .go:hover { color: var(--pro-on-accent); box-shadow: 0 0 0 1px var(--pro-text); } .go[disabled]:hover { color: var(--pro-off); box-shadow: none; } } .go:not([disabled]):active { background: ${pressed('var(--pro-accent)')}; }
    .count { flex: none; align-self: center; padding: 0 6u 0 2u; font-size: var(--pro-hint-size); color: var(--pro-muted); } .count.over { color: var(--pro-danger); font-weight: 700; }
    /* In a field of several lines it stands under them, so that they keep their width when it comes. */
    .many .count { align-self: flex-end; line-height: calc(var(--pro-row) - 2px); } .many.high { flex-wrap: wrap; } .high .count { order: 1; flex: 1 0 100%; text-align: right; padding: 0 6u 3u; line-height: 1.2; }
    .work { flex: none; display: flex; align-items: center; justify-content: center; gap: 4u; min-width: calc(var(--pro-row) - 2px); max-width: 50%; height: calc(var(--pro-row) - 2px); color: var(--pro-muted); } .work:has(.doing:not(:empty)) { padding: 0 6u; } .doing { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: var(--pro-label-size); } .doing:empty { display: none; }
    .few :is(.count, .doing), .bare .glass { display: none; } .few .said { padding: 0; }
    .glass { flex: none; align-self: center; margin-left: 5u; color: var(--pro-muted); } .glass.is { color: var(--pro-accent); } .glass:not([hidden]) + .in { padding-left: 5u; }
    :host([readonly]) .frame { background: none; } :host([disabled]) { color: var(--pro-off); } :host([disabled]) .frame { background: none; } :host([disabled]) .frame:not(:has(> .in:focus)) { --e: var(--pro-line); }
    /* It is reached to say why it is off, and does not look as if it could be written in. */ :host([disabled]) .in { cursor: default; } :host([disabled]) .in::selection { background: var(--pro-line); color: inherit; } :host([disabled]) .in::placeholder, :host([disabled]) :is(.glass, .end, .work, .count) { color: var(--pro-off); }
  `)];
  constructor() { super(); this._ask = 0; }
  // Functions, so they are no attributes. `check` says what is wrong with a text, or
  // nothing. `suggest` gives what a word may become, at once or later.
  get check() { return this._check; } set check(fn) { this._check = fn; this.touch(); }
  get suggest() { return this._suggest; } set suggest(fn) { this._suggest = fn; this.touch(); }

  build() {
    this.shadowRoot.innerHTML = `${labelHtml}<div class="col"><div class="frame" part="frame"><span class="ruler" aria-hidden="true"><i>The width of its letters</i></span><span class="glass">${icon('search')}</span><span class="count number"></span><span class="work">${TURN}<span class="doing"></span></span><button type="button" class="end clear" tabindex="-1" aria-label="Clear">${icon('close')}</button><button type="button" class="end eye" aria-label="Show what is written"></button><button type="button" class="end copy" aria-label="Copy"></button><button type="button" class="end go"></button></div><div class="wrong-why" id="why" role="alert"></div></div>`;
    this.$('.label .dot').insertAdjacentHTML('beforebegin', '<span class="star" aria-hidden="true">*</span>');
    this.make();
    const frame = this.$('.frame');
    frame.addEventListener('focusout', (e) => { if (e.target === this.field) this.leaves(); });
    frame.addEventListener('input', (e) => { e.stopPropagation(); this.typed(); });
    frame.addEventListener('change', (e) => e.stopPropagation());
    frame.addEventListener('keydown', (e) => { if (e.target === this.field) this.onKey(e); });
    frame.addEventListener('pointerdown', () => { if (this.disabled) this.refuses(); });
    frame.addEventListener('click', (e) => { if (e.target === this.field && this.readonly && this.field.selectionStart === this.field.selectionEnd) this.field.select(); });
    this.$('.eye').addEventListener('click', () => { this._seen = !this._seen; this.draw(); });
    this.$('.copy').addEventListener('click', () => this.toClipboard());
    this.$('.go').addEventListener('click', () => { if (this.busy) this.emit('stop', { value: this.value }); else this.send(); this.field.focus(); });
    this.addEventListener('invalid', (e) => { e.preventDefault(); this._left = true; this.draw(); this.field.focus(); });
    // Its letters may become others while its frame stays: a page's own come after the words, and a person chooses wider ones. As many lines as they need now.
    sized([frame, this.$('.ruler i')], () => { this.fit(); this.grow(); });
  }
  get many() { return this.lines > 1 || this.enter !== ''; }
  // Enter keeps it, as in one line.
  get keeps() { return !this.many || this.enter === 'keep'; }
  make() {
    const was = this.field, now = this.field = document.createElement(this.many ? 'textarea' : 'input');
    now.className = 'in'; now.autocomplete = 'off'; if (this.many) now.rows = 1;
    this.$('.frame').classList.toggle('many', this.many);
    if (was) { was.replaceWith(now); this.tellForm(); } else this.$('.glass').after(now);
  }
  disconnectedCallback() { super.disconnectedCallback(); clearTimeout(this._saidIn); this.list_?.close(); this.done(); }

  get writes() { return this._built && this.shadowRoot.activeElement === this.field && !this.readonly && !this.disabled; }
  keepsAside(prop, v) { if (prop !== 'value' || this._live || this.controlled || !this.writes) return false; this._aside = v; return true; }
  sets(v) { this._live = true; this.value = v; this._live = false; }
  put(v) { offer(this, v, () => this.tells_(v)); }
  tells_(v) { this.emit('input', { value: v }); }
  typed() { if (this._from === undefined) { this._from = this.mixed ? null : this.value; this._start = this.value; this.take(); } this._put = undefined; this.put(this.field.value); this.look(); }
  // It is kept, or with `back` it is again what it was.
  done(back) {
    const from = this._from;
    if (from === undefined) return;
    this._from = undefined;
    if (back) { this.put(this._start); if (from === null) this.mixed = true; } else if (from !== (this.mixed ? null : this.value)) this.kept(from);
    this.leave(); this.draw();
  }
  // A question that is sent is no change to undo.
  kept(from) { if (this.enter !== 'send') this.emit('change', { from, to: this.value }); }
  leaves() {
    const idle = this._from === undefined;
    // One that is empty and was only passed by is not wrong yet: it is asked for once it is sent.
    this.done(); this._left ||= !idle || Boolean(this.value.trim()); this.list_?.close();
    if (idle && this._aside !== undefined) this.sets(this._aside);
    this._aside = undefined; this.draw();
  }
  restore(v) { this.mixed = v === null; if (v !== null) this.sets(v); this.emit('input', { value: v }); }
  formResetCallback() { this._from = undefined; this.leave(); this.sets(this._first ?? ''); this._left = false; }
  get formState() { return this.secret || this.type === 'password' ? null : super.formState; }
  // What is wrong is known as soon as it is so, for a page that asks.
  tellForm() { super.tellForm(); if (!this.field) return; const wrong = this.judge() || ''; this.internals.setValidity(wrong ? { customError: true } : {}, wrong, this.field); }
  // Enter does what it does in any field: it presses the button that sends the form, and
  // where there is none it sends the form. One that is off sends nothing, though it can be reached.
  sendForm() { if (!this.disabled && !sends(this.form)) this.form?.requestSubmit(); }

  // The letters that are chosen, as in the browser's own.
  select() { this.drawn(); this.field?.select(); }
  setSelectionRange(...at) { this.drawn(); this.field?.setSelectionRange(...at); }
  get selectionStart() { return this.field?.selectionStart ?? null; }
  get selectionEnd() { return this.field?.selectionEnd ?? null; }

  // The page hears Enter and Escape before anything comes of them, and may keep them.
  hears(e) {
    if (!e.defaultPrevented && this.emit('key', { key: e.key, event: e }, { asks: true, within: true }) && !e.defaultPrevented) return true;
    e.preventDefault(); e.stopPropagation(); return false;
  }
  onKey(e) {
    // What is being composed has its own Enter.
    if (e.isComposing) { e.stopPropagation(); return; }
    const mod = e.metaKey || e.ctrlKey, use = () => { e.preventDefault(); e.stopPropagation(); };
    if (this.list_?.open && !mod) { if (e.key === 'Tab' && this.walk.at >= 0) { use(); this.takes(this.walk.at); return; } if ((e.key !== 'Enter' || this.walk.at >= 0) && this.walk.key(e, true)) return; }
    if (/^(Enter|Escape)$/.test(e.key) && !this.hears(e)) return;
    if (e.key === 'Enter' && this.enter === 'send' && !e.shiftKey) { use(); this.send(); return; }
    if (e.key === 'Enter' && (mod || (this.keeps && !(this.many && e.shiftKey)))) { use(); this.done(); this._left = true; this.draw(); if (this.keeps && !e.repeat) this.sendForm(); return; }
    // With nothing to drop Escape is the page's. The app draws what was put back before it hears that the field was left.
    if (e.key === 'Escape') { if (this._from === undefined || (this._from !== null && this.value === this._start)) return; use(); this.done(true); queueMicrotask(() => this.field.blur()); return; }
    // The rest is typed, and no list around it walks by it.
    if (!mod && e.key !== 'Tab' && !/^F\d/.test(e.key)) e.stopPropagation();
  }
  send() {
    const { value } = this;
    if (this.busy || !value.trim() || this.refuses()) return;
    this._from = undefined;
    if (this.emit('send', { value }, { asks: true })) this.put('');
    this.leave(); this.draw();
  }
  async toClipboard() {
    try { await navigator.clipboard.writeText(this.value); } catch { this.field.select(); document.execCommand('copy'); }
    this._said = true; tell('Copied'); this.draw(); clearTimeout(this._saidIn);
    this._saidIn = setTimeout(() => { this._said = false; this.touch(); }, 1500);
  }

  // The list of what the word at the caret may become. With `signs` only a word that
  // begins with one of them asks.
  look() {
    if (!this._suggest) return;
    const at = this.field.selectionStart, before = this.field.value.slice(0, at), signs = this.signs.split(/\s+/).filter(Boolean);
    const word = signs.length ? before.match(/\S*$/)[0] : before, sign = signs.find((s) => word.startsWith(s)) ?? '', mine = this._ask += 1;
    if (signs.length ? !sign : !word.trim()) { this.list_?.close(); return; }
    Promise.resolve(this._suggest(word.slice(sign.length), sign)).then((all) => { if (mine === this._ask && this.writes) this.shows((all ?? []).map((o) => (typeof o === 'object' ? { ...o, label: o.label ?? o.value } : { label: String(o), value: String(o) })), { start: at - word.length, end: at, sign }); });
  }
  shows(all, where) {
    if (!this.list_) {
      const f = this.list_ = float(this, { focus: 'none', className: 'pop', onclose: () => { this.walk.fresh(); this.field.setAttribute('aria-expanded', false); this.field.removeAttribute('aria-activedescendant'); } });
      f.el.innerHTML = '<div class="list" id="list" role="listbox" aria-label="Suggestions"></div>';
      this.walk = walker({ list: f.el.firstChild, size: () => this._all.length, off: (i) => this._all[i].disabled, text: (i) => this._all[i].label, take: (i) => this.takes(i), tellOn: () => this.field, settled: (e) => f.settled(e) });
    }
    if (!all.length) { this.list_.close(); return; }
    this._all = all; this._where = where;
    const leads = all.some((o) => o.icon || o.color || o.picture);
    setHtml(this.list_.el.firstChild, all.map((o, i) => lineHtml(o, i, { leads, all: all.length })).join(''));
    this.list_.show(placeOf(this.field, where.start)); this.field.setAttribute('aria-expanded', true);
    this.walk.fresh(); if (where.sign) this.walk.to(0);
  }
  takes(i) {
    const { start, end, sign } = this._where, word = `${this._all[i].value}${sign ? ' ' : ''}`, v = this.field.value;
    this.list_.close();
    this.field.value = v.slice(0, start) + word + v.slice(end).replace(sign ? /^ / : /^/, '');
    this.field.setSelectionRange(start + word.length, start + word.length);
    this.typed(); this.list_.close(); this._ask += 1;
  }

  grow() {
    const f = this.field, frame = this.$('.frame');
    if (f.localName !== 'textarea') return;
    // A browser that sizes a field by its words does it with the rest of the page: measured here, forty of them had it laid out eighty times.
    if (SIZES) { f.style.setProperty('--lines', this.lines); f.style.setProperty('--most', Math.max(this.lines, this.most)); return; }
    const s = getComputedStyle(f), pad = parseFloat(s.paddingTop) * 2, line = parseFloat(s.lineHeight);
    // While it is measured its frame stays as high as it is: what scrolls around it would else be shorter for a moment, and jump.
    frame.style.height = `${frame.offsetHeight}px`; f.style.height = 'auto';
    const most = Math.max(this.lines, this.most) * line + pad, h = clamp(f.scrollHeight, this.lines * line + pad, most);
    f.style.height = `${h}px`; f.style.overflowY = f.scrollHeight > most + 1 ? 'auto' : 'hidden'; frame.style.height = '';
  }
  // Where a short word would have no room, how many there are and what is said beside it are left out, and then the drawing before it.
  fit() {
    const box = this.$('.frame'), more = [...box.querySelectorAll('.count, .glass, .doing')].some((el) => !el.closest('[hidden]')), few = () => this.field.clientWidth < 3 * parseFloat(getComputedStyle(this.field).lineHeight);
    box.classList.remove('few', 'bare'); if (more && box.clientWidth && few()) { box.classList.add('few'); if (few()) box.classList.add('bare'); }
  }
  // What is wrong is said once the person has left it, and from then on at each letter.
  judge() {
    const { value: v, max, minlength: min } = this;
    return this.wrong || ((this.needed || this.required) && !v.trim() && !this.mixed ? 'Needed' : '') || this._check?.(v) || (max !== null && v.length > max ? `${v.length - max} too many` : '') || (v && v.length < min ? `${min - v.length} too few` : '') || misses(v, this.type, this.pattern);
  }
  stands() { reach(this, this.field); }
  // As the browser's own, but for a number, which is a `pro-field`. A list that opens at the caret has to know where that is.
  get kind() { return this.secret ? (this._seen ? 'text' : 'password') : (/^(email|url|tel|password)$/.test(this.type) && !this._suggest && this.type) || 'text'; }
  draw() {
    if ((this.field.localName === 'textarea') !== this.many) this.make();
    // What the page has emptied, as it does once it was sent, begins again.
    if (!this.value && !this.mixed && this.field.value) this._left = false;
    const f = this.field, wrong = this.judge() || '', shown = this.wrong || (this._left ? wrong : ''), text = this.mixed ? '' : this.value;
    drawName(this); this.$('.star').hidden = !this.needed && !this.required;
    // The caret stays where it was in a text that the app changes under the hand. A shorter one may have
    // no such place, and has it again when the app takes the letter a moment later. At the end of a text it stays at the end.
    if (f.value !== text) {
      const now = [f.selectionStart, f.selectionEnd], end = Math.max(text.length, now[1]), at = `${now}` === this._put ? this._at : now[0] === f.value.length ? [end, end] : now, moves = this.writes && typeof at[0] === 'number';
      f.value = text; this._put = undefined;
      if (moves) { f.setSelectionRange(...at); this._at = at; this._put = `${[f.selectionStart, f.selectionEnd]}`; }
    }
    f.placeholder = this.mixed ? 'Mixed' : this.placeholder; f.spellcheck = this.spell; f.readOnly = this.readonly || this.disabled;
    if (f.localName === 'input' && f.type !== this.kind) f.type = this.kind;
    f.autocomplete = this.autocomplete || 'off'; if (this.maxlength === null) f.removeAttribute('maxlength'); else f.maxLength = this.maxlength;
    f.inputMode = this.inputmode || ({ url: 'url', email: 'email', search: 'search', tel: 'tel' }[this.type] ?? 'text'); f.enterKeyHint = this.enterkeyhint || (this.enter === 'send' ? 'send' : this.type === 'search' ? 'search' : this.keeps ? 'done' : 'enter');
    f.setAttribute('aria-label', named(this, this.placeholder || 'Text')); f.setAttribute('aria-required', this.needed || this.required);
    // What the page says is wrong, and says why in words of its own, is drawn so without any here.
    const bad = Boolean(shown) || isSaid(this, 'aria-invalid'); f.setAttribute('aria-invalid', bad); this.$('.frame').classList.toggle('bad', bad);
    if (this._suggest) { f.setAttribute('role', 'combobox'); f.setAttribute('aria-autocomplete', 'list'); f.setAttribute('aria-controls', 'list'); f.setAttribute('aria-expanded', Boolean(this.list_?.open)); } else if (this.type === 'search') f.setAttribute('role', 'searchbox');
    this.stands();
    const why = this.$('.wrong-why'); why.hidden = !shown; if (why.dataset.is !== shown) { why.dataset.is = shown; why.innerHTML = signOf('warning'); why.append(shown); }
    passOn(this, f, this.disabled ? this.why : '', { by: shown ? why : null, keeps: this._suggest ? 'aria-expanded aria-haspopup aria-controls aria-autocomplete' : '' });
    const count = this.$('.count'), long = this.max !== null && this.value.length >= this.max * 0.8; count.hidden = !long; if (long) { setText(count, `${this.value.length}/${this.max}`); count.classList.toggle('over', this.value.length > this.max); }
    const sends = this.enter === 'send', go = this.$('.go'); go.hidden = !sends; go.disabled = !this.busy && (!this.value.trim() || this.disabled);
    if (sends && go.dataset.is !== String(Boolean(this.busy))) { go.dataset.is = Boolean(this.busy); go.innerHTML = icon(this.busy ? 'stop' : 'send'); go.setAttribute('aria-label', this.busy ? 'Stop' : 'Send'); }
    const work = this.$('.work'); work.hidden = !this.busy || sends; setText(work.lastChild, wordsOf(this.busy)); work.title = wordsOf(this.busy); f.setAttribute('aria-busy', Boolean(this.busy));
    const eye = this.$('.eye'); eye.hidden = !this.secret; eye.innerHTML = icon(this._seen ? 'hidden' : 'eye'); eye.setAttribute('aria-pressed', Boolean(this._seen));
    const copy = this.$('.copy'); copy.hidden = !this.copy; copy.className = `end copy${this._said ? ' said' : ''}`; copy.innerHTML = this._said ? `${icon('check')}<span class="doing">Copied</span>` : icon('copy');
    this.$('.glass').hidden = this.$('.clear').hidden = true;
    this.$('.frame').classList.toggle('high', this.lines > 1);
    this.fit(); this.grow();
  }
}

// What a search with `for` goes over: the children of a list, also those in groups.
const kids = (el) => [...el.children].flatMap((c) => (c.slot || c.matches('hr, style, template, pro-tiles > pro-list-head') ? [] : c.localName === 'pro-group' ? kids(c) : [c]));
const nameOf = (c) => c.label || c.heading || c.words || c.text || c.textContent.trim();

// A search that tells its words at each letter. With `for`, the id of a list, it
// hides there what does not match and counts what is left.
export class ProSearch extends ProText {
  static says = 'Finds by words, in any order.';
  static help = { mouse: [['Type', 'Finds'], ['↓', 'Into what was found'], ['Esc', 'Clears it']], finger: [['Type', 'Finds']] };
  static props = { ...ProText.props, label: 'Search', placeholder: 'Search', bare: true, type: 'search', for: '', count: '', keys: '' };
  constructor() { super(); this._hid = new WeakSet(); this._had = ''; this._key = keyOf(this, () => { this.field.focus(); this.field.select(); }); }
  build() {
    super.build();
    this.toggleAttribute('bare', this.bare);
    this.$('.clear').addEventListener('mousedown', (e) => e.preventDefault());
    this.$('.clear').addEventListener('click', () => { this.clear(); this.field.focus(); });
  }
  connectedCallback() { super.connectedCallback(); this._key(); if (this.value) queueMicrotask(() => this.filter()); }
  disconnectedCallback() { super.disconnectedCallback(); this._key(); this._late?.disconnect(); clearTimeout(this._tell); }
  // What is searched for is nothing to undo.
  kept() {}
  tells_(v) { super.tells_(v); this.finds(); }
  clear() { this.done(); this.put(''); }
  // How many were found is said once the hand rests.
  finds() { const all = this.filter(); clearTimeout(this._tell); if (all && this.value.trim()) this._tell = setTimeout(() => tell(`${all.size} found`), 600); this.emit('search', { words: this.value }); }
  onKey(e) {
    const act = { Escape: () => { if (this.value && !this.disabled) this.clear(); else this.field.blur(); }, ArrowDown: () => this.found?.focus(), Enter: () => (this.found && !this.disabled ? this.found.click() : this.sendForm()) }[e.key];
    if (!act || e.isComposing || e.metaKey || e.ctrlKey) { super.onKey(e); return; }
    if (e.key !== 'ArrowDown' && !this.hears(e)) return;
    e.preventDefault(); e.stopPropagation(); act();
  }
  get target() { return byId(this, this.for); }
  get found() { const { target } = this; return target ? [...target.ways?.keys() ?? kids(target)].find((c) => !c.hidden && !c.disabled && (this._hits?.has(c) ?? c.getClientRects().length)) : null; }
  filter() {
    const { target } = this;
    if (!target) return null;
    this._had = this.value;
    // A list says what each of its lines stands in: a line is found by the name of its folder too, and its folder stays with it.
    const words = this.value.trim(), { ways } = target, all = [...ways?.keys() ?? kids(target)].filter((c) => !c.hidden || this._hid.has(c));
    const found = new Set(rank(all, words, nameOf, (c) => [c.dataset.keywords, c.keywords, c.note, c.dataset.note, ...(ways?.get(c) ?? []).map(nameOf)].filter(Boolean).join(' ')).map((r) => r.item));
    const opened = ways && words ? new Set([...found].flatMap((c) => ways.get(c))) : null; if (ways) target.opened = opened; this._hits = words ? found : null;
    for (const c of all) { const is = !found.has(c) && !opened?.has(c); if (is) this._hid.add(c); else this._hid.delete(c); if (c.hidden !== is) c.hidden = is; }
    for (const g of target.querySelectorAll('pro-group')) g.hidden = Boolean(words) && kids(g).every((c) => c.hidden);
    this.count = words ? `${found.size}/${all.length}` : '';
    target.toggleAttribute('searching', Boolean(words)); target.touch?.();
    // What comes in later is looked at too.
    this._late ??= new MutationObserver(() => this.filter());
    if (words && this._over !== target) { this._over = target; this._late.observe(target, { childList: true, subtree: true }); }
    if (!words) { this._over = null; this._late.disconnect(); }
    return found;
  }
  draw() {
    super.draw();
    const glass = this.$('.glass'), count = this.$('.count'); glass.hidden = false; glass.classList.toggle('is', this.value !== '');
    this.$('.clear').hidden = !this.value || this.disabled; count.hidden = !this.count; setText(count, this.count); count.classList.remove('over');
    if (!this._suggest) this.field.setAttribute('role', 'searchbox');
    this.fit(); this._key();
    if (this._had !== this.value) this.filter(); // The app set it.
  }
}
ProText.define('pro-text'); ProSearch.define('pro-search');
