// Small things that the frame's elements share, and no app needs.
import { icon, registerIcons } from '../core/icons.js';
import { sized } from '../core/sized.js';
import { middleCut } from '../core/text.js';
import { down } from '../core/tint.js';
import { deepActive, inside, up } from '../core/tree.js';
import { minutes, pad } from '../core/value.js';
import { refocus, softly } from '../core/press.js';

registerIcons({
  error: '<path d="M5.500 2h5L14 5.500v5L10.500 14h-5L2 10.500v-5z" stroke-linejoin="round"/><path d="M6 6l4 4M10 6l-4 4"/>',
  pin: '<path d="M5.500 2.500h5M6.500 2.500v4L4.500 9h7l-2-2.500v-4M8 9v5" stroke-linejoin="round"/>',
});

// What a person set and expects to find again, under a name. A browser that keeps
// nothing, as in a private window, only forgets it.
export const kept = {
  get(name) { try { return name ? JSON.parse(localStorage.getItem(`pro-ui:${name}`)) : null; } catch { return null; } },
  // Says whether it is kept.
  set(name, value) { try { if (name) localStorage.setItem(`pro-ui:${name}`, JSON.stringify(value)); return Boolean(name); } catch { return false; } },
};

// Everything inside, in the order it is seen: through shadow roots and slots.
export const within = (n) => (n.localName === 'slot' && n.assignedElements({ flatten: true }).length ? n.assignedElements({ flatten: true }) : [...(n.shadowRoot ?? n).children]);
export const stops = (root) => within(root).flatMap(stopsAt);
// The same of one thing, itself among them.
export function stopsAt(n) {
  // What has no box of its own (a slot, and `display: contents`) is seen by what stands in it.
  if (n.inert || !n.checkVisibility({ visibilityProperty: true })) return n.localName === 'slot' || !n.inert && getComputedStyle(n).display === 'contents' ? stops(n) : [];
  const own = n.tabIndex >= 0 && !n.disabled && !n.shadowRoot?.delegatesFocus && (n.localName !== 'input' || n.type !== 'hidden');
  return [...(own ? [n] : []), ...stops(n)];
}
// A field is what is written in or chosen from.
const field = 'input:not([type=button], [type=submit], [type=radio]:not(:checked)), textarea, select, [aria-haspopup=listbox], [role=textbox], [role=spinbutton], [role=slider], [role=combobox], [role=switch], [role=checkbox], [role=radio], [role=option]';
const danger = (el) => { const h = el.getRootNode().host; return el.kind === 'danger' || h?.kind === 'danger' || el.classList.contains('danger'); };
// Where the focus goes as something opens: what the app marked, else the first
// field, else the first button, and never one that destroys.
export function firstStop(root, all = stops(root)) {
  const marked = (el) => { for (const n of up(el)) { if (n === root) break; if (n.hasAttribute('autofocus')) return true; } return false; };
  return all.find(marked) ?? all.find((el) => el.matches(field)) ?? all.find((el) => !danger(el)) ?? null;
}
// Gives the focus to the first thing in this part of it that takes it, and says so. What is in it and has the focus keeps it.
export const leads = (el, part, how, first = stops(part)[0]) => { if (!first || inside(deepActive(), el)) return false; first.focus(how); return true; };
// A button that goes while it has the focus hands that on to what it belongs to, so that Tab goes on from there and no key falls to the page.
export const goes = (button, gone, to) => { const had = gone && !button.hidden && button.matches(':focus'); button.hidden = gone; if (had) { if (!to.shadowRoot) to.tabIndex = -1; to.focus(softly); } };
// A name is written over by the first letter. Words of several lines are gone on with, at their end.
export const focusIn = (el) => { if (!el) return; refocus(el); if (el.localName === 'input') el.select(); else if (el.localName === 'textarea') el.setSelectionRange(el.value.length, el.value.length); };

// A press on a control of ours lands on the button inside it, so that is the one
// that says what it opens.
export function says(el, attributes) {
  const inner = el.shadowRoot?.querySelector('button');
  for (const n of inner ? [inner] : [el]) for (const [k, v] of Object.entries(attributes)) if (v === null) n.removeAttribute(k); else n.setAttribute(k, v);
}

// A word that a style is chosen by, written on the element itself. An app that sets
// a property writes no attribute, and `:host([kind=error])` would never match.
export function mirror(el, ...names) {
  for (const n of names) if (el[n]) el.setAttribute(`data-pro-${n}`, el[n]); else el.removeAttribute(`data-pro-${n}`);
}

// What an element says of itself in an attribute. What the page wrote there stays.
export function writes(el, name, value) {
  const wrote = (el._wrote ??= {}); if (el.getAttribute(name) !== (wrote[name] ?? null)) return;
  wrote[name] = value; if (value === null) el.removeAttribute(name); else el.setAttribute(name, value);
}

// The words and the drawings that a page put in an element are drawn anew when they change, also deep in it. One watches for all of them.
let eye_ = null; const eyed = new WeakSet();
export const looksIn = (el) => {
  eye_ ??= new MutationObserver((all) => { const seen = new Set(all.map(({ target: n }) => { while (n && !eyed.has(n)) n = n.parentNode; return n; })); for (const el of seen) el?.touch(); });
  eyed.add(el); eye_.observe(el, { childList: true, characterData: true, subtree: true, attributeFilter: ['slot'] });
};

// One press that turns something of it on or off. It is told as a switch tells it.
export const turn = (el, prop) => { const was = el[prop]; el[prop] = !was; el.emit('input', { value: !was, prop }); el.tells({ [prop]: was }); };
// Whether a part of an element is drawn now, for a line of its help that names it.
export const shows = (el, part) => Boolean(el.$(part)?.checkVisibility({ visibilityProperty: true }));

// The controls that stand in it: a menu by what opens it, and nothing of what is in a control.
const worked = (el) => { const opens = el.querySelectorAll(':scope > [slot=open]'); return [...(opens.length ? opens : el.children)].flatMap((c) => (c.hidden ? [] : ('disabled' in c || c.matches('[disabled], a[href], [tabindex]')) && c.localName !== 'fieldset' ? [c] : worked(c))); };
// Whether all that is worked in it is off, for the label over it. Where nothing is worked nothing is off.
// The second hears when that has changed: here, in what stands here, or in the fieldset round it.
export const idle = (host) => { const all = worked(host); return all.length > 0 && all.every((el) => el.disabled || el.matches(':disabled, [aria-disabled=true]')); };
export const hearIdle = (host, was) => host.during(() => {
  const eye = new MutationObserver(() => { if (idle(host) !== was()) host.touch(); });
  eye.observe(host, { subtree: true, childList: true, attributes: true, attributeFilter: ['disabled', 'aria-disabled', 'hidden'] });
  for (let f = host.closest('fieldset'); f; f = f.parentElement.closest('fieldset')) eye.observe(f, { attributes: true, attributeFilter: ['disabled'] });
  return () => eye.disconnect();
});

// An `hr` among these is seen only where something that is seen stands before it and after it.
export function rules(all, seen) {
  let rule = null, any = false;
  for (const c of all) if (c.localName === 'hr') { c.toggleAttribute('data-none', true); if (any) rule ??= c; } else if (seen(c)) { rule?.removeAttribute('data-none'); rule = null; any = true; }
}

// The power sign that turns a thing on: on a disc when it is on, only in a ring when it is off.
export const lampHtml = `<button class="lamp" role="switch" data-part="power" hidden><i>${icon('power')}</i></button>`;
export const lampCss = `:is(.lamp, .power) { flex: none; width: var(--pro-row); height: var(--pro-row); display: grid; place-items: center; color: var(--pro-muted); border-radius: var(--pro-radius); }
  :is(.lamp, .power) i { width: 16u; height: 16u; border-radius: 50%; display: grid; place-items: center; box-shadow: inset 0 0 0 1px var(--pro-edge); } :is(.lamp, .power) .icon { width: 12u; height: 12u; } :is(.lamp[aria-checked=true], .power[aria-pressed=true]) i { background: var(--pro-accent); color: var(--pro-on-accent); box-shadow: none; }
  .power:is(:disabled, [aria-disabled=true]) { color: var(--pro-off); } .power:is(:disabled, [aria-disabled=true]) i { background: none; color: inherit; box-shadow: inset 0 0 0 1px var(--pro-line); } @hover { .lamp:hover i { outline: 1px solid var(--pro-text); outline-offset: 1px; } } :is(.lamp, .power):not(:disabled, [aria-disabled=true]):active i { ${down} }`;
// What is switched off as a whole: its words are quieter and still read, and its fills have no colour. All of it can still be
// turned, so nothing in it has the look of what cannot be used. The red
// of a recording and of what is wrong stays, and the number of a meter that is too loud is still read.
export const quiet = '--pro-good: var(--pro-off); --pro-warm: var(--pro-muted); --pro-hot: var(--pro-muted); --pro-loudness: var(--pro-off); --pro-true-peak: var(--pro-off); --pro-solo: var(--pro-off); --pro-solo-fill: var(--pro-off); --pro-on-solo-fill: var(--pro-on-off); --pro-mute: var(--pro-off); --pro-on-mute: var(--pro-on-off); --pro-automation: var(--pro-off); --pro-on-automation: var(--pro-on-off); --pro-accent: var(--pro-off); --pro-on-accent: var(--pro-on-off); --pro-accent-soft: transparent; --pro-note: var(--pro-off); --pro-text: var(--pro-muted); --pro-tint: var(--pro-off); --pro-on-tint: var(--pro-on-off); color: var(--pro-muted);';
// And its head says so in a word beside the name. Where the name needs the room the word is not there,
// whole: it is on a second line then, out of sight, and the space before it is part of it.
// It is small in a line as high as that of the name, so that both stand on one line.
export const offHtml = (word) => `<span class="no" aria-hidden="true" hidden><span><small>${word}</small></span></span>`;
export const offCss = '.no { flex: 0 1e10 auto; min-width: 0; display: flex; flex-wrap: wrap; block-size: var(--pro-leading); overflow: hidden; line-height: var(--pro-leading); color: var(--pro-muted); } .no::before { content: ""; block-size: 100%; inline-size: 6u; } .no small { font: 400 var(--pro-hint-size)/1 var(--pro-font); }';
// How many, beside a name: small and bare. A round ground is that of a badge, which says that something is new.
export const countCss = `.count { flex: none; font: var(--pro-hint-size)/1.2 var(--pro-figures); font-variant-numeric: tabular-nums; color: var(--pro-muted); white-space: nowrap; }`;

// Names that are longer than their place are cut in their middle, and anew when there is more or less room. `words` gives
// each part and its name, with `true` for words of the app itself, whose start says most: those only get the whole as their
// tip. What comes back is for `draw()`. Nothing is written that is there already, so a hundred rows are measured in one go.
export function cuts(host, words) {
  let ready = false;
  const fit = () => {
    for (const [el, text, end] of words()) {
      if ((!ready || end) && el.textContent !== text) el.textContent = text;
      if (ready && end) { if (el.scrollWidth > el.clientWidth) el.dataset.proTip = text.replaceAll('|', '/'); else delete el.dataset.proTip; } else if (ready && (el.textContent !== text || el.scrollWidth > el.clientWidth)) middleCut(el, text);
    }
  };
  host.during(() => sized(host, () => { ready = true; fit(); }));
  return fit;
}

// How many is a number, or a text such as 2/3 where it is a part of them; a level is a share, or a word where there is none.
export function orText(prop, ...all) {
  for (const C of all) { (C.texts ??= []).push(prop); Object.defineProperty(C.prototype, prop, {
    configurable: true, get() { return this._p[prop]; },
    set(v) { if (v !== null && String(v).trim() !== '' && !Number.isNaN(Number(v))) v = Number(v); if (v !== this._p[prop]) { this._p[prop] = v; this.touch(); } },
  }); }
}

// The width of `n` units here, under a finger and at any scale.
export function units(el, n) {
  let rod = el.shadowRoot.querySelector('.rod');
  if (!rod) { rod = document.createElement('i'); rod.className = 'rod'; rod.style.cssText = 'position:absolute;visibility:hidden;height:0;width:var(--pro-u)'; el.shadowRoot.append(rod); }
  return n * (rod.getBoundingClientRect().width || 1);
}

// 14:05
export const hour = (d) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
// "now", "2 min", "14:05": when something was.
export function ago(at, now = Date.now()) {
  const s = (now - at) / 1000;
  if (s < 45) return 'now';
  if (s < 3600) return `${Math.max(1, Math.round(s / 60))} min`;
  return hour(new Date(at));
}
// 0:07, 1:24, 1:02:09.
export const lasted = (ms) => minutes(Math.max(0, ms / 1000));
