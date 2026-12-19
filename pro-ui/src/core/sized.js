// Hears the size of what may change by what is then done with it, as a panel that puts its
// labels above grows taller. A ResizeObserver calls that a loop, and tells every page that
// listens for errors. So there is one for an element, whoever asks: it looks away while they
// work, and again in the next frame. So do those around it, which may grow with it.
import { up } from './tree.js';
import { during } from './element.js';

const size = (el) => [el.offsetWidth, el.offsetHeight, el.clientWidth, el.clientHeight].join(), all = new WeakMap();

function watch(el) {
  const it = { was: '', jobs: new Set(), eye: new ResizeObserver(() => {
    if (it.was === size(el)) return;
    // What changed too of those a job shares with it is done now, or it would be missed.
    const near = new Set([el]), jobs = new Set(), away = new Set();
    for (const x of near) if (all.get(x).was !== size(x)) for (const job of all.get(x).jobs) { jobs.add(job); for (const y of job.els) near.add(y); }
    for (const x of near) for (const y of up(x)) if (all.has(y)) away.add(y);
    for (const x of away) all.get(x).eye.disconnect();
    for (const job of jobs) job.fn();
    for (const x of near) if ([...all.get(x).jobs].every((job) => jobs.has(job))) all.get(x).was = size(x);
    requestAnimationFrame(() => { for (const x of away) if (all.get(x).jobs.size) all.get(x).eye.observe(x); });
  }) };
  all.set(el, it); return it;
}
// Calls `fn` when one of these elements is there first, and when its size changed. What
// comes back ends it.
export function sized(els, fn) {
  const job = { els: [els].flat().filter(Boolean), fn };
  for (const el of job.els) { const it = all.get(el) ?? watch(el); it.jobs.add(job); it.was = ''; it.eye.unobserve(el); it.eye.observe(el); }
  return () => { for (const el of job.els) { const it = all.get(el); it.jobs.delete(job); if (!it.jobs.size) it.eye.disconnect(); } };
}

// What is asked of an element that has no size yet is done once it has one: an app shows all
// of a project while the panel it stands in is still shut, or before it is on the page at all.
// These methods of a class wait until `has(el)`, and go in the order in which they were asked.
// Of `each` every one counts. Of the others the newest does, and after one of `all`, which say
// anew where to look from, nothing that was asked before. A default is read as it is done.
const asked = new WeakMap();
const done = (el) => { const it = asked.get(el); if (!it) return; asked.delete(el); it.end(); for (const [name, args] of it.asks) el[name](...args); };
export function waits(Class, has, { all = [], last = [], each = [] }) {
  for (const name of [...all, ...last, ...each]) {
    const does = Class.prototype[name];
    Class.prototype[name] = function (...args) {
      if (has(this)) { done(this); return does.apply(this, args); }
      let it = asked.get(this);
      if (!it) { it = { asks: [] }; asked.set(this, it); it.end = during(this, () => sized(this, () => { if (has(this)) done(this); })); }
      it.asks = [...all.includes(name) ? [] : each.includes(name) ? it.asks : it.asks.filter(([n]) => n !== name), [name, args]];
      return undefined;
    };
  }
}
