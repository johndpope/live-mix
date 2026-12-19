// What an app keeps over all that opens, such as its help and its messages. What opened last lies
// over what opened before, and a dialog makes all that is not in it deaf. So each of them stands in
// the dialog that has the page to itself, and is shown anew when something has opened or closed.
import { shared } from './shared.js';
import { deepActive, inside } from './tree.js';

const kept = shared('kept', () => new Map()), dialogs = shared('dialogs', () => []);
// Whether a press on `path` is on one of them. What `host` opened in it closes by such a press as it does anywhere.
export const isOver = (path, host) => path.some((n) => kept.has(n) && !inside(host, n));

function lift(el) {
  const dialog = dialogs.at(-1), home = dialog ?? kept.get(el).home(), now = deepActive(), had = inside(now, el);
  if (el.parentNode !== home) { if (dialog) el.slot = 'over'; else el.removeAttribute('slot'); home.append(el); }
  el.popover = 'manual'; if (el.matches(':popover-open')) el.hidePopover(); el.showPopover();
  if (had) now.focus({ preventScroll: true });
}
// `by` has just opened. What it stands in lies under it.
export const lifted = (by) => { for (const el of [...kept.keys()].sort((a, b) => kept.get(a).order - kept.get(b).order)) if (!by || !inside(by, el)) lift(el); };

// Keeps it there until the function it gives is called, which takes it off the page. `home` is where it stands while no
// dialog is open, and of two the one with the higher `order` is on top.
export function keepOver(el, { home = () => document.body, order = 0 } = {}) { kept.set(el, { home, order }); lifted(); return () => { kept.delete(el); el.remove(); }; }

// A dialog has a slot named `over`, and says here that the page is its alone, and that it is not any more.
export const alone = (dialog, on) => { const at = dialogs.indexOf(dialog); if (at >= 0) dialogs.splice(at, 1); if (on) dialogs.push(dialog); lifted(dialog); };
// Those that were opened in this one and are open still, the last one first.
export const openIn = (dialog) => dialogs.filter((d) => d !== dialog && inside(d, dialog)).reverse();
