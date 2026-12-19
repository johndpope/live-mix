// Every control: a list of names, and beside it one part of the library at a time.
// The parts are the pages in `parts/`; `page.mjs` lays them in the page as templates.
import * as press from './parts/press.js';
import * as numbers from './parts/numbers.js';
import * as timeline from './parts/timeline.js';
import * as music from './parts/music.js';
import * as picture from './parts/picture.js';
import * as frame from './parts/frame.js';

const parts = { numbers: ['Numbers', numbers], press: ['Press, write and choose', press], timeline: ['Time', timeline], music: ['Music', music], picture: ['Picture and media', picture], frame: ['Panels, lists and telling', frame] };
const text = async (name) => document.querySelector(`#part-${name}`)?.innerHTML ?? (await fetch(new URL(`parts/${name}.html`, import.meta.url))).text();

export function gallery(root, { ui, query }) {
  const $ = (s) => root.querySelector(s), list = $('#app-list'), sheet = $('#app-sheet'); let now = '', stop = null, last;
  const pages = {}, key = (name, i) => `${name}/${i}`;
  const open = async (name, i = 0) => {
    if (now !== name) {
      now = name; if (typeof stop === 'function') stop(); stop = null;
      sheet.innerHTML = pages[name]; $('#app-part').textContent = parts[name][0];
      stop = parts[name][1].start(sheet, ui); sheet.scrollTop = 0;
    }
    const figure = sheet.querySelectorAll('figure')[i]; last?.removeAttribute('data-here'); last = figure; figure?.setAttribute('data-here', '');
    if (i) figure?.scrollIntoView({ block: 'start' }); else sheet.scrollTop = 0;
  };
  const ready = Promise.all(Object.keys(parts).map(async (name) => { pages[name] = await text(name); })).then(() => {
    list.innerHTML = Object.entries(parts).map(([name, [label]]) => {
      const page = new DOMParser().parseFromString(pages[name], 'text/html'), titles = [...page.querySelectorAll('figcaption')].map((f) => f.textContent);
      return `<pro-list-head label="${label}" count="${titles.length}"></pro-list-head>${titles.map((t, i) => `<pro-line value="${key(name, i)}" label="${t.replaceAll('pro-', '')}" keywords="${t}"></pro-line>`).join('')}`;
    }).join('');
    const first = parts[query.get('part')] ? query.get('part') : 'numbers'; list.value = key(first, 0); return open(first);
  });
  list.addEventListener('choose', (e) => { const [name, i] = e.detail.value.split('/'); open(name, Number(i)); });
  // What is tried here is still undone, and still said by its own part.
  return { ready, open };
}
