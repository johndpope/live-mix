// A short list that opens where it was pressed: the marks that stand together, and what
// the head of a lane has no room for.
import { sheet, esc } from '../core/element.js';
import { float, floatCss } from '../core/float.js';
import { icon } from '../core/icons.js';
import { roving } from '../core/roving.js';

export const menuCss = [floatCss, sheet(`
  .float button { display: flex; gap: 12px; justify-content: space-between; align-items: center; width: 100%; min-width: 160px; height: max(24px, var(--pro-least)); padding: 0 8px; border-radius: var(--pro-radius); text-align: left; } .float button:is(:hover, :focus) { background: var(--pro-accent); color: var(--pro-on-accent); } .float [aria-disabled=true] { color: var(--pro-off); } small { font: var(--pro-hint-size) var(--pro-figures); }
`)];
// Gives back what opens it: `lines` are [{ text, note, on, off }], with `on` for what is on or off and `off` for what cannot be taken now, and `pick` hears which was taken.
export function menuOf(host, label) {
  const box = float(host, { role: 'menu', label }), { el } = box, walk = roving(el, { items: () => [...el.children], wrap: true, text: (b) => b.firstChild.textContent });
  el.dataset.press = '';
  return (at, lines, pick) => {
    el.innerHTML = lines.map(({ text, note = '', on, off }) => `<button ${off ? 'aria-disabled="true" ' : ''}${on === undefined ? 'role="menuitem"' : `role="menuitemcheckbox" aria-checked="${on}"`}><span>${esc(text)}</span><small>${on ? icon('check') : esc(note)}</small></button>`).join('');
    el.onclick = (e) => { const i = [...el.children].indexOf(e.target.closest('button')); if (i >= 0 && !lines[i].off) { box.close('picked'); pick(i); } };
    box.toggle(at); if (box.open) walk.to(0);
  };
}
