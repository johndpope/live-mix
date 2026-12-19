// The page as it is seen: through shadow roots, and in the slots that things stand in.

// What has the focus.
export function deepActive() { let a = document.activeElement; while (a?.shadowRoot?.activeElement) a = a.shadowRoot.activeElement; return a; }
// What is under a point.
export function deepest(x, y) { let el = document.elementFromPoint(x, y); while (el?.shadowRoot) { const next = el.shadowRoot.elementFromPoint(x, y); if (!next || next === el) break; el = next; } return el; }
// The dialog that has the whole page to itself now, if one has: what lies beside it can not be
// pressed and is not read out. It is what any place that it leaves free belongs to.
export const front = () => { for (const n of up(deepest(1, 1))) if (n.matches?.('dialog:modal')) return n; return null; };
// What this stands in, and with `up` itself and all around it, the nearest first.
export const above = (n) => n.assignedSlot ?? n.parentElement ?? n.getRootNode?.().host ?? null;
export function* up(n) { for (; n; n = above(n)) yield n; }
// All that is in an element as it is seen: its own parts, and in a slot what stands there.
export function* flat(n) { const put = n.localName === 'slot' ? n.assignedElements() : []; for (const c of put.length ? put : (n.shadowRoot ?? n).children) { yield c; yield* flat(c); } }
export const inside = (n, el) => { for (const x of up(n)) if (x === el) return true; return false; };

// What an element names in `for`: by its id, with or without a #, or by a selector. It is looked for
// where the element stands, then in what that stands in, and at last in the page. One that has left
// the page is its own root, and may have a `host` that is something else.
const seek = (el, ask) => { for (let r = el.getRootNode(); r; r = r.nodeType === 11 ? r.host?.getRootNode() : null) { const hit = r.querySelector && ask(r); if (hit) return hit; } return ask(document); };
export const byId = (el, id) => (id ? seek(el, (r) => r.getElementById?.(String(id).replace(/^#/, ''))) ?? null : null);
export const bySelector = (el, text) => (text ? seek(el, (r) => r.querySelector(text)) : null);

// What an element names with `for`. One that stands further down the page is not
// alive yet while this one is made, so it is asked for again when it is. And an app may take it
// out, put another in its place or give another its name, so it is looked for again then.
const named = new WeakMap(), again = (me) => () => { const el = me.deref(); if (el) { el._asks = null; el.touch(); } };
export function beside(el) {
  const to = byId(el, el.for);
  if (el.for && !named.has(el)) { named.set(el, to); el.during(() => {
    const eye = new MutationObserver(() => { if (byId(el, el.for) !== named.get(el)) el.touch(); });
    for (let r = el.getRootNode(); r; r = r.host?.getRootNode()) eye.observe(r, { childList: true, subtree: true, attributes: true, attributeFilter: ['id'] });
    return () => eye.disconnect();
  }); } else if (named.has(el)) named.set(el, to);
  if (!to || !to.localName.includes('-') || to._built || (!to.touch && to.matches(':defined'))) return to; // The last is a player of an app's own.
  // One of ours is alive a frame later, and a player that is not defined yet once it is.
  if (el._asks !== to) { el._asks = to; const then = again(new WeakRef(el)); if (to.matches(':defined')) requestAnimationFrame(then); else customElements.whenDefined(to.localName).then(then); }
  return null;
}
