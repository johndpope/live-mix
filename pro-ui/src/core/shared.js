// What a page has one of, also where this library is on it twice, as the whole of it and
// a part. Two copies are two programs, and this is where they find each other.
const all = (globalThis[Symbol.for('pro-ui')] ??= {});
if (all.loaded) console.warn('pro-ui: it is on this page twice, as pro-ui.js and a part of it are. Load the whole or the parts: the two share their keys and their undo, and cost twice.');
all.loaded = true;
export const shared = (name, make) => (all[name] ??= make());
