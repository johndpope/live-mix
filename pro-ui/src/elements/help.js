// The help that is asked for: Help mode, How do I…? and Show me. The tip and its card are
// on every page without it (`tips.js`); this is what opens the rest, holds the app's book
// where it is written on the page, and says that the agent was asked.
import { ProElement, downCss, sheet, names, named, esc } from '../core/element.js';
import { dress } from '../core/dress.js';
import { aim, forFinger } from '../core/float.js';
import { bareAsk, checkWords, entryOf, help, itemOf, keepIn, looked, lookedUp, others, places } from '../core/help.js';
import { icon } from '../core/icons.js';
import { isKeys, keysOf, pageKeys, rowsOf, spell } from '../core/keys.js';
import { onlyShown, refocus, opener } from '../core/press.js';
import { tell } from '../core/text.js';
import { deepest, up } from '../core/tree.js';
import { about, aboutCss, before, bodyOf, cardOf, deep, inOne, isSeen, nameOf, pathOf, seat, textIn, tipOf, wordsIn } from './about.js';
import { begin, boxOf, clear, desk, ours, point, setMode } from './tips.js';
import { kept, stops } from './helpers.js';
import './press.js';

const wait = (ms) => new Promise((ok) => { setTimeout(ok, ms); });

// What can be found with no entry: the commands of a palette, the keys of the page, and what
// its controls say of themselves. What an app shows in them (clips, lines, files) is not help.
const CONTENT = /^pro-(line|list-head|clip|mark|transition|entry|file|drop|box|lane|strip|timeline|group|state|badge|keycap|value|empty|toasts|jobs|help|palette|hints|info)$/;
const plain = (it) => ({ id: it.label, part: '', how: '', after: '', first: '', where: '', words: [], picture: '', ...it, keys: it.keys ? keysOf(it.keys) : '' });
const has = (el, it) => { const x = plain(it); if (el) places.set(x, el); return x; };
// How a command is run that has no place on the page.
const byKeys = (keys) => (keys ? `Press ${spell(keysOf(keys)).replaceAll(', ', ' or ')}` : '');
const toRun = (c, p) => (c.off && c.why) || (c.keys ? `${byKeys(c.keys)}.` : p.keys ? `${byKeys(p.keys)} and choose it.` : `Choose it in ${named(p)}.`);
others.push(
  () => [...document.querySelectorAll('pro-palette')].flatMap((p) => (p.commands ?? []).map((c) => has(c.it?.localName === 'pro-item' ? null : c.it, { label: c.label, how: c.note ?? '', keys: c.keys ?? '', first: toRun(c, p), where: [c.group, p.label].filter(Boolean).join(', '), words: (c.more ?? '').split(/\s+/).filter(Boolean) }))),
  () => deep(Object.keys(names).filter((n) => !CONTENT.test(n)).join()).filter((el) => !el.closest('pro-help, pro-palette')).map((el) => [el, nameOf(el) || (/^pro-(button|item)$/.test(el.localName) ? textIn(el) : '')]).filter(([, label]) => label).map(([el, label]) => has(el, { label, how: el.dataset.proInfo || names[el.localName].says, words: names[el.localName].words ?? [], keys: typeof el.keys === 'string' ? el.keys : '', where: el.parentElement?.closest('pro-panel, pro-menu, pro-dialog')?.[el.localName === 'pro-item' ? 'label' : 'heading'] ?? '' })),
  () => rowsOf(pageKeys()).map((k) => plain({ label: k.label, keys: k.keys, where: k.group, first: k.keys ? `${byKeys(k.keys)}.` : '', command: k.id })),
);

// Opens what a thing is folded in, from the outside in, and presses nothing. What it answers
// is where to point: for a tool that has no room in a bar its line under More, and for the
// effects of a low strip the button that counts them.
function unfold(el) {
  let to = el; const path = [...up(el)].filter((n) => n.nodeType === 1).reverse();
  for (const [i, n] of path.entries()) {
    const child = path.slice(i + 1).find((x) => x.parentElement === n), own = n === el, opener = child?.slot === 'open', name = n.localName;
    if (name === 'pro-panel') { n.hidden = false; if (!own) n.open = true; }
    else if (/^(pro-(line|list-head|device|log)|details)$/.test(name)) { if (!own) n.open = true; }
    else if (name === 'pro-drawer') n.open = true;
    else if (name === 'pro-dialog' || (name === 'dialog' && n.getRootNode() === document)) { if (!n.open) (n.showModal ?? n.show).call(n); }
    else if (name === 'pro-popover') { if (!own && !opener && !n.open) n.show(); }
    else if (name === 'pro-menu') { if (!own && !opener) openMenu(n, el); }
    else if (name === 'pro-split') { if (child && n.folded && child.slot === n.folded) n.folded = ''; }
    else if (name === 'pro-bar') { if (child?.dataset.proMore !== undefined) { if (!n.pop.open) { n.pop.show(n.$('.more')); n.lists(); } to = [...n.pop.el.querySelectorAll('.item')].find((x) => x.of === el || x.of?.contains?.(el)) ?? el; } }
    else if (name === 'pro-strip') { const all = n.$('.count'); if (child?.slot === 'inserts' && !isSeen(child) && isSeen(all)) to = all; }
    else if (n.popover && n.getRootNode() === document && !names[name] && !n.matches(':popover-open')) n.showPopover();
    const p = n.parentElement, tab = n.getAttribute('tab'), page = n.getAttribute('page');
    if (tab !== null && p?.localName === 'pro-tabs' && p.value !== tab) p.choose(tab); else if (page !== null && p?.localName === 'pro-pages') p.go(page);
    // A line under a head that is folded has the head beside it, and not around it.
    if (name === 'pro-line' && n.hasAttribute('data-folded')) for (let h = n.previousElementSibling; h; h = h.previousElementSibling) if (h.localName === 'pro-list-head') { h.open = true; p.draw?.(); break; }
    if (n._built) n.draw?.();
  }
  return to;
}
// What the page has and its own styles leave out, such as what a narrow window has no room
// for. What is folded, on another page or put away by the app can be shown, and is not that.
const AWAY = '[hidden], [data-folded], [data-rest], [data-pro-more], [page], [tab], [popover], dialog, details, pro-dialog, pro-popover, pro-menu, pro-drawer, pro-palette';
const leftOut = (el) => !isSeen(el) && (el.matches('pro-strip[data-tight] > [slot=sends], pro-strip[data-tight] > [slot=sends] *') || [...up(el)].some((n) => n.nodeType === 1 && !names[n.getRootNode().host?.localName] && !n.style.display && !n.matches(AWAY) && getComputedStyle(n).display === 'none'));
// A menu opens at its own button, or at the first thing on the page that it is the menu of.
function openMenu(menu, el) {
  if (!menu.open) { const at = menu.querySelector(':scope > [slot=open]') ?? (menu.opensOn && deep(menu.opensOn).find(isSeen)); if (at) menu.show(at); }
  let { top } = menu; for (const item of pathOf(el).filter((n) => n.localName === 'pro-item' && n !== el && menu.contains(n)).reverse()) { top?.into(item); top = item.level_; }
}

// What lies over a thing and does not hold it is put away first: a drawer, a menu, and a
// dialog of the library by the way out that it knows, which asks before it loses anything.
// What is still there then is what comes back.
const COVERS = 'pro-dialog, pro-drawer, pro-popover, pro-menu, pro-palette, dialog:modal';
const coverOf = (el) => { const r = boxOf(el), mine = [...up(el)]; return [...up(deepest((r.left + r.right) / 2, (r.top + r.bottom) / 2))].filter((n) => n.matches?.(COVERS) && !mine.includes(n)).at(-1) ?? null; };
async function uncover(el) {
  let over = coverOf(el), was = null;
  // Each is asked once, and has a moment to go.
  while (over && over !== was && names[over.localName]) {
    was = over; if (over.localName === 'pro-dialog') over.ask('outside', null); else if (/popover|menu/.test(over.localName)) over.close(); else over.close(null, 'outside');
    for (let i = 0; i < 5 && over === was; i += 1) { await wait(60); over = coverOf(el); }
  }
  return over;
}

let turn = 0;
// Shows a thing and presses nothing: opens what holds it, brings it into view, rings it and
// puts its card beside it. Where it is not on the page the card says what to do first.
async function show(target, text = '') {
  begin(); if (desk.all !== true) return null; clear(); desk.host?.close(null, 'outside'); const mine = turn += 1, given = target instanceof Element ? bodyOf(target) : null, id = given ? '' : String(target ?? '');
  const known = given ? null : itemOf(id), e = known && entryOf(id); if (!given && !known) return null;
  const find = () => given ?? seat(id) ?? places.get(known) ?? null;
  let el = find(), to = el && unfold(el); await wait(el ? 60 : 0);
  // What was folded away has its parts only now.
  if (find() !== el) { el = find(); to = el && unfold(el); }
  if (!(to && isSeen(to)) && e?.open) { await e.open(); for (let i = 0; i < 20 && !(to && isSeen(to)) && !(el && leftOut(el)); i += 1) { await wait(50); el = find(); to = el && unfold(el); } }
  if (mine !== turn) return null;
  let out = Boolean(to) && leftOut(to); if (to && !isSeen(to)) to = null;
  if (to) {
    const r = to.getBoundingClientRect(), b = boxOf(to); if (b.width < r.width - 1 || b.height < r.height - 1) to.scrollIntoView({ block: r.height < innerHeight * 0.7 ? 'center' : 'start', inline: 'nearest', behavior: 'instant' });
    // What others have left no room for at all is not there to point at either.
    const now = boxOf(to); if (now.width <= 0 || now.height <= 0) { out = true; to = null; }
  }
  const over = to && await uncover(to); if (mine !== turn) return null;
  const now = to && about(pathOf(el)), it = !known ? now : now && (now.id === known.id || now.label === known.label) ? { ...now, ...known, what: known.how, from: '', of: '' } : { ...known, what: known.how };
  if (!it) return null;
  // Where it is does not hold for what the window has no room for. A key that is heard in one place alone is told with that place.
  if (out && !it.first) Object.assign(it, { first: 'A larger window may have room for it.', where: '' });
  const at = !to && it.keys && before(it.command); if (at) it.first = `Press ${at}, then ${spell(it.keys)}.`;
  // A dialog that would not go has to be closed by the person: it may hold what they typed.
  if (over) { to = null; it.first = `Close ${nameOf(over) || over.querySelector('h1, h2, h3')?.textContent.trim() || 'the dialog'} first.`; }
  // A thing that is there and off says what to do first in its own words. On the whole of
  // it, what to do first is not said by the thing, and is done where it is selected.
  point(it, to, text, Boolean(known?.part && now && now.id !== known.id && !el.selected));
  const { label, how = it.what, keys = '', after = '', first = '', where = '', words = [], picture = '' } = known ?? it; return { id: known?.id ?? it.id, part: known?.part ?? it.part ?? '', label, how, keys, after, first: to ? first : it.first ?? '', where: to ? where : it.where ?? '', words, picture, shown: Boolean(to) };
}

// For an app's own test: what can be pressed and has no label, or nothing that says what it
// does, what has an entry on the page and none in the book, and where the words break the rules.
function check(root = document.body) {
  const out = [], met = new Set();
  for (const stop of stops(root)) {
    const path = pathOf(stop), host = path.find((n) => names[n.localName]) ?? stop; if (host.closest('pro-help') || ours(path) || (met.has(host) && host !== stop)) continue; met.add(host);
    const it = about(path), field = stop.labels?.length || stop.placeholder, label = it?.label || tipOf(path)?.label || nameOf(host) || stop.getAttribute('aria-label') || wordsIn(stop) || wordsIn(host) || field;
    if (!label) out.push({ el: host, lacks: 'label' }); if (!it?.what) out.push({ el: host, lacks: 'sentence' }); else if (label && it.general && !names[host.localName]?.explains) out.push({ el: host, lacks: 'words', id: it.label });
  }
  for (const el of deep('[data-pro-help]', root)) {
    const id = el.dataset.proHelp, e = help.get(id); if (!e) out.push({ el, lacks: 'entry', id });
    // Which of its buttons the key presses is not known, so it is never told to who presses one.
    else if (e.keys && names[el.localName] && el.shadowRoot.querySelectorAll('[data-part]:not([hidden])').length > 1) out.push({ el, id, breaks: 'has keys, and several buttons: they belong to a part', text: e.keys });
  }
  return [...out, ...checkWords()];
}
Object.assign(help, { show, check, ask(text = '') { if (desk.all !== true) return; const from = opener(), host = desk.host ?? document.body.appendChild(Object.assign(document.createElement('pro-help'), { lent: true })); if (host.lent) dress(host, from); host.show(text === 'true' ? '' : text); } });

// Every `pro-help` that is on the page, in the order they came.
const hosts = [];
// What was not tried yet, five at most, and only what can be tried in this window.
const untried = (past) => { const all = []; for (const x of help.unused()) { if (all.length === 5) break; const el = past.some((p) => p.id === x.id) ? null : seat(x.id) ?? true; if (el && (el === true || !leftOut(el))) all.push(x); } return all; };
// What is typed is a thing to do. An agent is asked how, and is not told to do it.
const asAsked = (text) => { const rest = bareAsk(text); return /^(how|what|why|where|when|which|who|whose|is|are|does|can|could|should|will)\b/i.test(rest) ? rest : `How do I ${rest}`; };

export class ProHelp extends ProElement {
  static says = 'The help of the page: point at a thing to have it explained, or ask how something is done.';
  static help = { mouse: [['{keys}', 'Explains what is pointed at'], ['{askKeys}', 'How do I…?'], ['Hold ⌥', 'A card beside a thing'], ['Esc', 'Ends it']], finger: [['Tap, while it explains', 'Says what a thing is'], ['Tap Done', 'Ends that']] };
  static props = { on: false, open: false, keys: 'mod+/', askKeys: 'mod+shift+/', agent: false, agentWhy: '', keep: '', label: 'How do I…?' };
  static css = [downCss, aboutCss, sheet(`
    :host { display: contents; } dialog { position: fixed; width: min(560u, calc(100vw - 16px)); max-height: calc(var(--pro-seen-height) - 16px); margin: calc(var(--pro-safe-top) + min(10vh, 80px)) auto auto; padding: 0; border: 0; background: var(--pro-panel); color: var(--pro-text); border-radius: 6u; box-shadow: var(--pro-shadow), 0 0 0 1px var(--pro-edge); font: var(--pro-text-size)/var(--pro-leading) var(--pro-font); overflow: hidden; } dialog[open] { display: flex; flex-direction: column; } dialog::backdrop { background: var(--pro-scrim); } @media (pointer: coarse) { dialog { margin-top: calc(var(--pro-safe-top) + 8px); } }
    .ask { flex: none; display: flex; align-items: center; gap: var(--pro-space); height: max(40u, var(--pro-least)); padding: 0 6u 0 12u; border-bottom: 1px solid var(--pro-line); } .ask .icon { flex: none; } .ask input { flex: 1; min-width: 0; height: 100%; border: 0; background: none; color: inherit; font-size: max(14u, var(--pro-type-size)); outline: none; -webkit-user-select: text; user-select: text; } input::placeholder { color: var(--pro-muted); opacity: 1; }
    .x { flex: none; display: grid; place-items: center; width: var(--pro-row); height: var(--pro-row); border-radius: var(--pro-radius); color: var(--pro-muted); } @hover { .x:hover { background: var(--pro-raised); color: var(--pro-text); } }
    .list { flex: 1 1 auto; min-height: 0; max-height: calc(var(--pro-seen-height) * .64); overflow: auto; overscroll-behavior: contain; padding: 8u; display: grid; grid-template-columns: minmax(0, 1fr); gap: 6u; align-content: start; overflow-wrap: anywhere; } .head { padding: 2u 4u 0; font-size: var(--pro-label-size); color: var(--pro-muted); } .set { display: grid; gap: 6u; } .set + .set .head { padding-top: 8u; }
    .item { --pro-quiet-over: var(--pro-sunken); padding: 10u 12u; border-radius: var(--pro-radius); background: var(--pro-raised); box-shadow: inset 0 0 0 1px var(--pro-line); } .item.at { box-shadow: inset 0 0 0 2px var(--pro-accent); } .item { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 8u 12u; align-items: end; } .item > .about > svg { max-width: 294px; } /* Its key stands beside its name, as in its tip, and not over the middle of the line. */ .item .name { flex: 0 1 auto; } .foot { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 4u; } .foot pro-button { flex: none; } @media (max-width: 520px) { .item { display: block; } .foot { margin-top: 6u; } }
    .agent { display: flex; align-items: center; gap: 8u; min-height: max(var(--pro-row), var(--pro-least)); padding: 6u 12u; } .agent > :is(.icon, span) { flex: none; } .agent small { font-size: var(--pro-label-size); color: var(--pro-muted); } .agent[aria-disabled=true] { color: var(--pro-off); }
    .none { padding: 12u; } .none b { font-weight: 600; } .none p { margin: 4u 0 0; color: var(--pro-muted); } .end { flex: none; display: flex; align-items: center; justify-content: space-between; gap: 12u; padding: 6u 12u 6u 6u; border-top: 1px solid var(--pro-line); font-size: var(--pro-label-size); color: var(--pro-muted); } .k { display: var(--pro-keys); }
    @media (forced-colors: active) { .item, dialog { border: 1px solid CanvasText; } .at { outline: 3px solid Highlight; outline-offset: -3px; background: Canvas; color: CanvasText; } }
  `)];
  build() {
    begin();
    this.shadowRoot.innerHTML = `<slot hidden></slot><dialog><div class="ask">${icon('search')}<input type="text" role="combobox" aria-expanded="true" aria-controls="list" aria-autocomplete="list" autocomplete="off" spellcheck="false" enterkeyhint="search" placeholder="Type what you want to do"><button class="x" aria-label="Close">${icon('close')}</button></div><div class="list" id="list" role="listbox"></div><div class="end"><pro-button class="point" kind="quiet" icon="info"></pro-button><span class="k"></span></div></dialog>`;
    const box = this.box = this.$('dialog'), input = this.input = this.$('input'), list = this.list = this.$('.list'); this.rows = [];
    input.addEventListener('input', (e) => { e.stopPropagation(); this.fill(); }); input.addEventListener('change', (e) => e.stopPropagation());
    box.addEventListener('keydown', (e) => this.key(e)); box.addEventListener('cancel', (e) => { e.preventDefault(); this.close(null, 'escape'); });
    box.addEventListener('pointerdown', (e) => { if (e.target === box) this.close(null, 'outside'); });
    this.$('.x').addEventListener('click', () => this.close()); this.$('.point').addEventListener('click', () => { this.close(); this.turn(true); });
    // The lit answer follows the pointer once it moves, not where it happens to lie.
    list.addEventListener('pointermove', (e) => { const r = e.target.closest('.item, .agent'); if (r && (e.movementX || e.movementY) && r !== this.lit) this.light(r); });
    list.addEventListener('pointerdown', (e) => { if (e.pointerType !== 'touch') e.preventDefault(); });
    list.addEventListener('click', (e) => { const r = e.target.closest('.item, .agent'), does = e.target.closest('[data-do]')?.dataset.do; if (r && (does || r.matches('.agent'))) { this.light(r); this.take(does === 'agent'); } });
    // Heard before all others, so that it is there in a menu and in a dialog too.
    this.hear(window, 'keydown', (e) => { if (e.isComposing) return; const it = (this.taken ?? []).find((x) => isKeys(e, x.keys)); if (!it) return; e.preventDefault(); e.stopImmediatePropagation(); if (!e.repeat) it.run(); }, true);
    const read = () => this.read(), eye = new MutationObserver(read); this.hear(document, 'DOMContentLoaded', read);
    // The last that came is the one of the page. One that was only put there to be asked leaves then.
    this.during(() => {
      const was = desk.host; hosts.push(this); desk.host = this; if (was?.lent) was.remove(); else if (was) { was.on = false; was.draw(); } eye.observe(this, { childList: true, subtree: true, characterData: true }); read();
      // Off the page it has no book, no keys and no mode.
      return () => { eye.disconnect(); this.off?.(); this.text = this.wants = null; for (const x of this.gone ?? []) x(); this.gone = this.taken = null; clearTimeout(this.saying); hosts.splice(hosts.indexOf(this), 1); if (desk.host === this) { setMode(false); keepIn(null); desk.host = hosts.at(-1) ?? null; desk.host?.draw(); } };
    });
  }

  // The book as it stands on the page, from a server: `<script type="application/json">`.
  read() {
    const text = [...this.querySelectorAll('script[type="application/json"]')].map((s) => s.textContent).filter((s) => s.trim()).join('\n'); if (text === this.text || document.readyState === 'loading') return;
    this.text = text; this.off?.(); this.off = null; if (!text) return;
    try { this.off = help.add(JSON.parse(text)); } catch (e) { console.warn(`pro-help: its book is no JSON (${e.message})`); }
  }
  // Goes into Help mode or out of it, as a person does. That changes nothing of their work,
  // so it is told here alone: an undo of the page takes no step for it.
  turn(on) { if (on === this.on || (on && desk.all !== true)) return; this.on = on; this.draw(); this.emit('change', { from: { on: !on }, to: { on }, prop: 'on' }, { bubbles: false }); }
  askAgent(it) { this.emit('ask', { text: `How do I use “${it.label}”?`, ...(it.id && { id: it.id }) }); }

  show(text = '') {
    if (!this._built || desk.all !== true) { this.open = false; return; } this.turn(false); this.input.value = text; if (!this.box.open) this.back = opener(); this.fill(); if (this.box.open) return;
    this.open = true; this.box.showModal(); this.input.focus(); this.input.select();
  }
  close(value = null, how = 'button') {
    if (!this.box?.open) { this.open = false; return; } this.box.close(); this.open = false; clearTimeout(this.saying);
    if (this.back?.isConnected) refocus(this.back); this.emit('closed', { how, value }, { bubbles: false });
  }
  // What fits what is typed; and before anything is typed, what was not tried yet and what was looked up last.
  fill() {
    const q = this.input.value.trim(), past = q ? [] : lookedUp(), first = q ? [] : untried(past);
    this.rows = q ? help.find(q).map((it) => ({ it })) : [...first.map((it) => ({ it, head: 'Not tried yet' })), ...past.map((it) => ({ it, head: 'Looked up' }))];
    const { agent, agentWhy: why } = this, foot = `<div class="foot">${agent ? `<pro-button tabindex="-1" kind="quiet" data-do="agent"${why ? ` disabled why="${esc(why)}"` : ''}>Ask the agent</pro-button>` : ''}<pro-button tabindex="-1" data-do="show">Show me</pro-button></div>`; let head = '';
    // One thing to try: what is in the book.
    const try_ = help.all().find((x) => !x.part)?.label;
    this.list.innerHTML = this.rows.map(({ it, head: h = '' }, i) => { const top = h !== head ? `${head && '</div>'}<div class="set" role="group" aria-label="${h}"><div class="head" aria-hidden="true">${h}</div>` : ''; head = h; return `${top}<div class="item" role="option" aria-selected="false" data-i="${i}" aria-label="${esc(inOne(it.label, it.keys && spell(it.keys), it.how))}">${cardOf(q ? it : { ...it, picture: '', after: '', where: '' }, { focus: this.back })}${foot}</div>`; }).join('') + (head && '</div>')
      + (this.rows.length ? '' : `<div class="none">${q ? `<b>Nothing fits “${esc(q)}”.</b><p>Try one word for what you want to do${try_ ? `, such as “${esc(try_)}”` : ''}.</p>` : '<p>One word is enough, such as undo.</p>'}</div>`)
      + (agent && q ? `<div class="agent" role="option" aria-selected="false" data-i="${this.rows.length}" aria-disabled="${Boolean(why)}"${why ? ` aria-description="${esc(why)}"` : ''}>${icon('agent')}<span>Ask the agent how</span>${why ? `<small>${esc(why)}</small>` : ''}</div>` : '');
    if (agent && q) this.rows.push({ ask: q }); this.list.scrollTop = 0; this.light(this.list.querySelector('.item, .agent')); this.input.setAttribute('aria-expanded', this.rows.length > 0);
    // What came of it is said once the typing rests.
    const n = this.list.querySelectorAll('.item').length; clearTimeout(this.saying); if (q) this.saying = setTimeout(() => tell(n ? `${n} answer${n > 1 ? 's' : ''}` : 'Nothing fits. Try one word for what you want to do.'), 1000);
  }
  light(row) { this.lit = row; for (const el of this.list.querySelectorAll('[aria-selected=true]')) el.setAttribute('aria-selected', false); aim(this.list, row, this.input); row?.setAttribute('aria-selected', true); this.$('.k').textContent = !row || row.getAttribute('aria-disabled') === 'true' ? '' : row.matches('.agent') ? '↩ Ask' : '↩ Show me'; }
  key(e) {
    if (e.isComposing) { e.stopPropagation(); if (e.key === 'Escape') e.preventDefault(); return; }
    const all = [...this.list.querySelectorAll('.item, .agent')], i = all.indexOf(this.lit), use = () => { e.preventDefault(); e.stopPropagation(); };
    if (e.key === 'Escape') { use(); this.close(null, 'escape'); return; }
    if (e.target !== this.input) return;
    const to = { ArrowDown: (i + 1) % all.length, ArrowUp: (i - 1 + all.length) % all.length, PageDown: Math.min(all.length - 1, i + 3), PageUp: Math.max(0, i - 3) }[e.key];
    if (to !== undefined && !e.altKey) { use(); if (all[to]) this.light(all[to]); } else if (e.key === 'Enter') { use(); if (!e.repeat && this.lit) this.take(e.shiftKey); } else if (!e.metaKey && !e.ctrlKey && e.key !== 'Tab' && e.key !== 'Alt') e.stopPropagation();
  }
  take(agent) {
    const r = this.rows[Number(this.lit?.dataset.i)]; if (!r) return;
    if (r.ask || agent) { if (!this.agent || this.agentWhy) return; this.close(r.ask ?? r.it.id, 'picked'); if (r.ask) this.emit('ask', { text: asAsked(r.ask) }); else this.askAgent(r.it); return; }
    looked(r.it.id); this.close(r.it.id, 'picked'); help.show(r.it.id);
  }
  draw() {
    const { keep, keys, askKeys } = this, label = named(this); this.input.setAttribute('aria-label', label); this.box.setAttribute('aria-label', label); this.list.setAttribute('aria-label', 'Answers');
    this.input.setAttribute('aria-description', `Enter shows where it is${this.agent ? '. Shift Enter asks the agent' : ''}.`);
    const taps = forFinger(this); this.$('.point').label = taps ? 'Explain what I tap' : 'Explain what I point at'; this.$('.point').textContent = this.$('.point').label; this.$('.point').keys = keys; this.$('.point').dataset.proKeys = 'shown';
    const host = desk.host === this && desk.all === true; if (host) { setMode(this.on); keepIn(keep ? { get: () => kept.get(`help:${keep}`), set: (v) => kept.set(`help:${keep}`, v) } : null, keep); }
    if (this.open !== this.box.open) { if (this.open) this.show(); else this.close(); }
    // The page's keys have both, so that the key sheet lists them and a person can change them.
    const hears = host && !onlyShown(this), wants = hears ? `${keys}|${askKeys}|${taps}` : ''; if (wants === this.wants) return; this.wants = wants; for (const x of this.gone ?? []) x(); this.gone = this.taken = null; if (!hears) return;
    const all = pageKeys(), mine = [[keys, taps ? 'Explain what is tapped' : 'Explain what is pointed at', () => { this.close(); this.turn(!this.on); }], [askKeys, label, () => (this.box.open ? this.close() : this.show())]].filter(([k]) => k);
    this.gone = mine.map(([k, says, run]) => all.add({ host: this, keys: k, label: says, group: 'Help', run, inText: true })); this.taken = mine.map((_, i) => all.entries.at(i - mine.length));
  }
}
ProHelp.define('pro-help');
