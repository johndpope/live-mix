// Files, dropped, pasted or chosen. What a file is and where it is kept is the app's.
import { ProElement, downCss, sheet, esc, named, wordsOf } from '../core/element.js';
import { dropZone } from '../core/drop.js';
import { deepActive, forFinger } from '../core/float.js';
import { icon } from '../core/icons.js';
import { softly } from '../core/press.js';
import { tell } from '../core/text.js';
import { up } from '../core/tree.js';
import { cuts, mirror, shows } from './helpers.js';
import { drawName, signOf } from './lines.js';
import { rowCss, labelHtml } from './numbers.js';
import './press.js';
import { stateWord } from './state.js';

const size = (n) => (n < 1000 ? `${n} B` : n < 1e6 ? `${Math.round(n / 1000)} KB` : n < 1e9 ? `${(n / 1e6).toFixed(n < 1e7 ? 1 : 0)} MB` : `${(n / 1e9).toFixed(1)} GB`);
const kinds = (accepts) => accepts.split(/[\s,]+/).filter(Boolean), ofFiles = (accepts) => kinds(accepts).filter((k) => k.includes('/') || k.startsWith('.'));
const nouns = { audio: 'a sound', video: 'a video', image: 'a picture', text: 'a text', font: 'a font' };
const wanted = (accepts) => { const list = ofFiles(accepts).map((k) => nouns[k.split('/')[0]] ?? k), all = [...new Set(list)].filter((k) => !list.includes(nouns[endings[k.slice(1)]])); return all.length > 1 ? `${all.slice(0, -1).join(', ')} or ${all.at(-1)}` : all[0] ?? 'a file'; };
const endings = { wav: 'audio', aif: 'audio', aiff: 'audio', mp3: 'audio', flac: 'audio', m4a: 'audio', ogg: 'audio', mov: 'video', mp4: 'video', mkv: 'video', webm: 'video', mxf: 'video', png: 'image', jpg: 'image', jpeg: 'image', gif: 'image', webp: 'image' };
const ending = (name) => name.split('.').at(-1).toLowerCase();
// A browser does not know the kind of every file, so its ending counts as well.
const suits = (f, accepts) => { const all = ofFiles(accepts), type = f.type || `${endings[ending(f.name)] ?? ''}/`; return !all.length || all.some((k) => (k.startsWith('.') ? f.name.toLowerCase().endsWith(k.toLowerCase()) : k.endsWith('/*') || k === '*/*' ? k === '*/*' || type.startsWith(k.slice(0, -1)) : type === k)); };

// The good ones, and of the others which and why.
export function sift(files, { accepts = '', most = null, many = true } = {}) {
  const good = [], refused = [];
  for (const f of files) {
    const why = !suits(f, accepts) ? `${f.name} is not ${wanted(accepts)}` : most !== null && f.size > most * 1e6 ? `${f.name} is ${size(f.size)}, more than ${size(most * 1e6)}` : !many && good.length ? `Only one is taken, so not ${f.name}` : '';
    if (why) refused.push({ name: f.name, why }); else good.push(f);
  }
  return { files: good, refused };
}
const refusal = (all) => (all.length > 1 ? `${all[0].why}, and ${all.length - 1} more not` : all[0]?.why ?? '');
// A folder is read through, and each file in it keeps its way there as `path`.
async function through(entries) {
  const out = [];
  const read = async (en) => {
    if (en.isFile) { const f = await new Promise((ok, no) => { en.file(ok, no); }).catch(() => null); if (f) { Object.defineProperty(f, 'path', { value: en.fullPath.slice(1), configurable: true }); out.push(f); } return; }
    const r = en.createReader(); for (;;) { const some = await new Promise((ok) => { r.readEntries(ok, () => ok([])); }); if (!some.length) return; for (const x of some) await read(x); }
  };
  for (const en of entries) await read(en);
  return out;
}

// Files over the window: all that would take them say so, and beside them a file is
// not opened by the browser, which would take the page away. With `data-pro-files="page"` around
// where it is, what none of ours takes is the page's own: nothing is prevented there.
const takers = new Set(); let guarded = false;
// Lit are those that would take it: of files the guard knows, of what is carried inside the app the core.
const LIT = ':is([data-can], [data-pro-drop=can]:not([data-stays], [disabled], [busy]))';
function guard() {
  if (guarded) return; guarded = true;
  const files = (e) => [...e.dataTransfer?.types ?? []].includes('Files'), can = (types) => { for (const x of takers) { const is = types && x.would(types); x.toggleAttribute('data-can', Boolean(is)); x.toggleAttribute('data-stays', is === false); } };
  addEventListener('dragenter', (e) => { if (files(e)) can([...e.dataTransfer.items].filter((i) => i.kind === 'file').map((i) => i.type)); }, true);
  addEventListener('dragleave', (e) => { if (!e.relatedTarget) can(null); }, true);
  addEventListener('drop', () => can(null), true);
  const loose = (e) => files(e) && !e.defaultPrevented && [...up(e.composedPath()[0])].find((n) => n.dataset?.proFiles !== undefined)?.dataset.proFiles !== 'page';
  addEventListener('dragover', (e) => { if (loose(e)) { e.preventDefault(); e.dataTransfer.dropEffect = 'none'; } });
  addEventListener('drop', (e) => { if (loose(e)) e.preventDefault(); });
}

// What both of them do: files in by a drop, by ⌘V and by the window of the system.
class Takes extends ProElement {
  takes(took) {
    this.picker = Object.assign(document.createElement('input'), { type: 'file', hidden: true, tabIndex: -1 }); this.shadowRoot.append(this.picker);
    this.picker.addEventListener('change', (e) => { e.stopPropagation(); const all = [...this.picker.files]; for (const f of all) if (f.webkitRelativePath) Object.defineProperty(f, 'path', { value: f.webkitRelativePath, configurable: true }); if (all.length) took(all, {}); });
    for (const t of ['input', 'click', 'cancel']) this.picker.addEventListener(t, (e) => e.stopPropagation());
    let entries = [];
    this.addEventListener('drop', (e) => { entries = [...e.dataTransfer?.items ?? []].map((i) => i.webkitGetAsEntry?.()).filter(Boolean); }, true);
    const things = () => kinds(this.accepts).filter((k) => !k.includes('/') && !k.startsWith('.'));
    const wants = () => ofFiles(this.accepts).length > 0 || !things().length;
    dropZone(this, {
      accepts: { split: () => [...things(), ...(wants() ? ['file:*'] : [])] },
      over: (d) => {
        if (this.shut) return { refused: this.why || 'Not now' };
        // One file whose kind is known already is refused before it is let go.
        const type = d.kind.startsWith('file:') && !d.files?.length && d.text === 'File' ? d.kind.slice(5) : '';
        this.over = !type || this.suits(type); if (!this.over) return { refused: `It is not ${wanted(this.accepts)}` };
        return { text: this.lands };
      },
      leave: () => { this.over = false; },
    });
    // The core tells `place` with all that came. What is told is what was taken.
    this.addEventListener('place', (e) => {
      if (e.detail.sifted || e.composedPath()[0] !== this || !e.detail.files) return;
      e.stopImmediatePropagation(); const folders = entries.some((x) => x.isDirectory), now = entries; entries = [];
      if (folders) through(now).then((all) => took(all, e.detail)); else took([...e.detail.files], e.detail);
    }, true);
    this.hear(document, 'paste', (e) => { const files = [...e.clipboardData?.files ?? []], at = deepActive(); if (!files.length || e.defaultPrevented || this.shut || !(e.composedPath().includes(this) || this.contains(at) || this.shadowRoot.contains(at))) return; e.preventDefault(); took(files, { pasted: true }); });
  }
  connectedCallback() { super.connectedCallback(); takers.add(this); guard(); }
  disconnectedCallback() { super.disconnectedCallback(); takers.delete(this); clearTimeout(this._told); }
  get shut() { return this.disabled || Boolean(this.busy); }
  // A file of this kind is taken, as far as its kind says so: where endings are asked for only its name does.
  suits(type) { return !type || ofFiles(this.accepts).some((k) => k.startsWith('.')) || suits({ name: '', type }, this.accepts); }
  would(types) { return !this.shut && (ofFiles(this.accepts).length > 0 || !kinds(this.accepts).length) && (!types.length || types.some((t) => this.suits(t))); }
  // Empty first, so that the same file can be chosen again.
  choose() { if (this.disabled) { this.emit('refused', { why: this.why }); return; } const p = this.picker; p.value = ''; p.multiple = this.many; p.accept = ofFiles(this.accepts).join(','); p.webkitdirectory = Boolean(this.folder); p.click(); }
}

export class ProDrop extends Takes {
  static says = 'A place to put files, or things from elsewhere in the app.';
  static help = { mouse: [['Drop', 'Puts them here'], ['⌘V', 'Pastes a file or a picture'], ['Click the button', 'Chooses one', (el) => shows(el, 'pro-button')]], finger: [['Tap the button', 'Chooses one', (el) => shows(el, 'pro-button')]] };
  static props = { accepts: '', label: '', many: false, most: null, over: false, disabled: false, why: '' };
  static css = sheet(`
    :host { position: relative; display: block; min-width: 0; min-height: 0; } :host([data-pro-drop]) { outline: none !important; } .all:not(.full) { display: flex; flex-direction: column; height: 100%; } pro-empty { flex: 1 1 auto; min-height: 0; } .full pro-empty { display: none; }
    .frame { position: absolute; inset: 0; z-index: 4; display: none; place-items: center; pointer-events: none; border-radius: var(--pro-radius); } :host(${LIT}) .full .frame { display: grid; box-shadow: inset 0 0 0 1px var(--pro-accent); } :host([over]) .frame { display: grid !important; border: 2px dashed var(--pro-accent); box-shadow: none !important; background: color-mix(in srgb, var(--pro-accent) 14%, transparent); } :host(${LIT}) pro-empty { --offer: var(--pro-accent); } :host([over]) pro-empty { --offer: transparent; } :host([disabled]) pro-empty { color: var(--pro-off); --pro-muted: var(--pro-off); --offer: var(--pro-line); } :host([over]) .all:not(.full) .in { display: none; }
    .in { display: none; align-items: center; gap: 6u; max-width: calc(100% - 16px); padding: 6u 10u 6u 8u; border-radius: var(--pro-radius); background: var(--pro-raised); box-shadow: var(--pro-shadow); font-weight: 600; } :host([over]) .in { display: flex; } .in span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .why { display: flex; align-items: center; gap: 6u; padding: 4u 8u; color: var(--pro-text); font-size: var(--pro-label-size); } .full .why { position: absolute; z-index: 5; left: 4u; right: 4u; bottom: 4u; background: var(--pro-raised); border-radius: var(--pro-radius); box-shadow: var(--pro-shadow); } .why pro-state { flex: none; } .why span { min-width: 0; overflow-wrap: anywhere; line-height: 1.3; }
  `);
  build() {
    this.shadowRoot.innerHTML = `<div class="all"><slot></slot><pro-empty kind="offer"><pro-button slot="action">Choose…</pro-button></pro-empty><div class="frame"><div class="in">${icon('plus')}<span></span></div></div><div class="why" hidden><pro-state is="failed"></pro-state><span></span></div></div>`;
    this.takes((all, d) => this.took(all, d)); this.$('pro-button').addEventListener('click', () => this.choose()); this.$('slot').addEventListener('slotchange', () => this.touch());
  }
  // Its own words are in its middle already, so nothing more is said beside the pointer.
  get lands() { return null; }
  took(all, { x, y, pasted }) {
    const { files, refused } = sift(all, this); clearTimeout(this._told); this.no = refusal(refused); if (this.no) { tell(this.no); this._told = setTimeout(() => { this.no = ''; this.draw(); }, 6000); }
    this.draw(); if (files.length || refused.length) this.emit('place', { kind: 'file', items: [], files, refused, x, y, pasted: Boolean(pasted), sifted: true });
  }
  draw() {
    const full = this.$('slot').assignedNodes().some((n) => n.nodeType === 1 || n.data?.trim()), words = this.label || (forFinger(this) ? 'Files go here' : 'Drop files here'), all = this.$('.all'); all.classList.toggle('full', full);
    // What was wrong with a file stands within the height that it had, so that nothing under it moves.
    if (!this.no) all.style.height = ''; else if (!full && !all.style.height) all.style.height = `${all.offsetHeight}px`;
    this.$('pro-empty').heading = words; this.$('.in span').textContent = words; this.$('.why').hidden = !this.no; this.$('.why span').textContent = this.no ?? '';
    const b = this.$('pro-button'); b.disabled = this.disabled; b.why = this.why; this.setAttribute('role', 'group'); this.setAttribute('aria-label', words);
  }
}

export class ProFile extends Takes {
  static formAssociated = true;
  static says = 'Chooses a file, and shows which one it is.';
  static help = { mouse: [['Click', 'Chooses a file'], ['Drop', 'Puts one here'], ['Click ×', 'Takes it out', (el) => shows(el, '.x')]], finger: [['Tap', 'Chooses a file'], ['Tap ×', 'Takes it out', (el) => shows(el, '.x')]] };
  static props = { label: '', name: '', accepts: '', many: false, most: null, value: '', kind: 'button', folder: false, busy: false, progress: null, missing: false, over: false, disabled: false, why: '', bare: false };
  static css = [downCss, sheet(`${rowCss}
    :host { max-width: 100%; min-width: 0; vertical-align: top; } :host([data-pro-drop]) { outline: none !important; } :host(:not([data-pro-kind=field])) { display: inline-flex; min-height: 0; } :host(:not([data-pro-kind=field])) .label { display: none; } .all { position: relative; display: flex; align-items: center; gap: 6u; min-width: 0; max-width: 100%; } .all > *, .acts { flex: none; } .rest { flex: 0 1 auto; position: relative; display: flex; align-items: center; gap: 6u; min-width: 0; min-height: var(--pro-row); } .acts { display: flex; align-items: center; gap: 6u; } .words { flex: 0 1 auto; display: flex; align-items: center; gap: 6u; min-width: 0; } .rest pro-state { flex: 0 1 auto; min-width: 0; margin-right: 6u; } .file { flex: 0 1 auto; min-width: 0; display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } .size { flex: none; white-space: nowrap; color: var(--pro-muted); font: var(--pro-hint-size)/1.2 var(--pro-figures); } .x { width: var(--pro-row); height: var(--pro-row); display: grid; place-items: center; border-radius: var(--pro-radius); color: var(--pro-muted); } @hover { .x:hover { color: var(--pro-text); background: var(--pro-raised); } }
    /* The name of the file is what counts: where the two do not stand side by side the label goes above it. */
    :host([data-pro-kind=field]) { display: flex; flex-wrap: wrap; } :host([data-pro-kind=field]) .label { flex: 1 0 var(--pro-label); } /* It has the height of a picture or of two lines from the first, and where it is too narrow for a name what can be done stands under it. */ :host([data-pro-kind=field]) .all { flex: 9999 1 200u; flex-wrap: wrap; min-height: 40u; padding: 4u 4u 4u 8u; border-radius: var(--pro-radius); background: var(--pro-field); box-shadow: inset 0 0 0 1px var(--pro-edge); } :host([data-pro-kind=field]) .rest { display: contents; } :host([data-pro-kind=field]) .words { flex: 1 1 40u; display: grid; gap: 0; align-content: center; } :host([data-pro-kind=field]) :is(.acts, pro-state) { margin-left: auto; } :host([data-pro-kind=field]) :is(.size, .why) { line-height: 1.3; } .pic { display: flex; color: var(--pro-muted); } .pic img { width: 32u; height: 32u; object-fit: cover; border-radius: 2px; background: var(--pro-panel); }
    .none .file { color: var(--pro-muted); } .gone { background: repeating-linear-gradient(135deg, transparent 0 4u, var(--pro-line) 4u 5u) var(--pro-sunken) !important; } .gone .file { color: var(--pro-text); } :host(${LIT}) .all { outline: 1px solid var(--pro-accent); outline-offset: 1px; border-radius: var(--pro-radius); } :host([over]) .all { outline: 2px dashed var(--pro-accent) !important; background: var(--pro-accent-soft); }
    /* Along the foot of the field, within its round corners, or under the name of what is read. */
    .run { position: absolute; inset: 0; overflow: hidden; pointer-events: none; } :host([data-pro-kind=field]) .run { border-radius: var(--pro-radius); } .run::before, .run i { content: ""; position: absolute; inset: auto 0 0; height: 2u; background: var(--pro-line); } .run i { background: var(--pro-accent); transform-origin: left; }
    /* The name of the file goes before the reason, of which the first words are kept. */ .why { flex: 0 9999 auto; min-width: 56u; display: flex; align-items: center; gap: 4u; color: var(--pro-danger); font-size: var(--pro-label-size); } :host([data-pro-kind=field]) .why { min-width: 0; } .why .icon { flex: none; width: 12u; height: 12u; } .why span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    :host([disabled]) :is(.file, .size, .pic) { color: var(--pro-off); } :host([disabled][data-pro-kind=field]) .all { background: var(--pro-sunken); box-shadow: inset 0 0 0 1px var(--pro-line); }
  `)];
  constructor() { super(); this._files = []; this._had = new Map([['', []]]); }
  build() {
    this.shadowRoot.innerHTML = `${labelHtml}<div class="all"><span class="pic"></span><pro-button class="pick"></pro-button><span class="rest"><span class="words"><span class="file"></span><span class="size"></span><span class="why"></span></span><pro-state is="busy"></pro-state><span class="acts"><pro-button class="again"></pro-button><button class="x">${icon('close')}</button></span><span class="run" role="progressbar"><i></i></span></span></div>`;
    this.takes((all) => {
      const { files, refused } = sift(all, this), no = refusal(refused); clearTimeout(this._told); if (files.length) this.give(files); this.no = no; if (no) { tell(no); this.emit('refused', { why: no }); }
      // Beside a file that was taken it stands for a while, and otherwise until one is.
      if (no && files.length) this._told = setTimeout(() => { this.no = ''; this.draw(); }, 6000); this.draw();
    });
    for (const s of ['.pick', '.again']) this.$(s).addEventListener('click', () => this.choose());
    this.$('.x').addEventListener('click', () => { this.give([]); this.$('.pick').focus(softly); if (this.kind === 'field') this.$('.again').focus(softly); });
    this._cut = cuts(this, () => { const why = this.$('.why span'); return [[this.$('.file'), this.words], ...(why ? [[why, why.textContent, true]] : [])]; });
  }
  get files() { return this._files; }
  set files(list) { this._files = [...list]; this.value = this.names; this.no = ''; this.touch(); }
  get names() { return this._files.map((f) => f.name).join(', '); }
  get formValue() { if (!this.name || !this._files.length) return null; const data = new FormData(); for (const f of this._files) data.append(this.name, f, f.name); return data; }
  get formState() { return null; } // A page may not take a file by itself, also when a person comes back to it.
  formResetCallback() { this.files = []; }
  // A choice is a change also when the file has the name of the one before.
  give(files) { const from = this.value; this._had.set(from, this._files); this.missing = false; this.files = files; const to = this.value; this._had.set(to, files); if (files.length || from) this.emit('change', { from, to }); }
  restore(names) { this.files = this._had.get(names) ?? []; this.value = names; this.emit('input', { value: names }); }
  get lands() { return this.label || undefined; }
  get words() { return this.value || (this.kind !== 'field' ? '' : this.folder ? 'No folder' : 'No file'); }
  draw() {
    mirror(this, 'kind'); drawName(this);
    const $ = (s) => this.$(s), show = (s, is) => { $(s).hidden = !is; }, field = this.kind === 'field', has = Boolean(this.value), gone = Boolean(this.missing), word = this.folder ? 'Choose a folder…' : this.many ? 'Choose files…' : 'Choose…', first = this._files[0], all = $('.all');
    all.classList.toggle('none', !has); all.classList.toggle('gone', gone && field);
    const pick = $('.pick'), again = $('.again'); pick.textContent = gone ? 'Find it…' : word; again.textContent = gone ? 'Find it…' : has ? 'Replace…' : word; show('.pick', !field); show('.again', field && !this.busy);
    for (const b of [pick, again]) { b.disabled = this.disabled || Boolean(this.busy); b.why = this.why; b.label = `${this.label ? `${this.label}: ` : ''}${b.textContent}`; }
    show('.file', has || field); const sum = this._files.reduce((n, f) => n + f.size, 0); $('.size').textContent = sum ? size(sum) : ''; show('.size', sum && !gone && !this.no); const told = has || field || gone || this.no; show('.words', told); show('.rest', told || this.busy);
    const why = this.no || wordsOf(this.missing, stateWord('missing')), says = why && `${signOf(this.no ? 'failed' : 'missing')}<span>${esc(why)}</span>`; if (this._why !== says) { this._why = says; $('.why').innerHTML = says; } $('pro-state').label = wordsOf(this.busy); show('.why', this.no || gone); show('.x', has && !this.shut); show('.acts', (field && !this.busy) || (has && !this.shut)); $('.x').setAttribute('aria-label', `Clear ${this.value}`); show('pro-state', this.busy); const far = Math.min(1, Math.max(0, this.progress ?? 0)); show('.run', this.busy && this.progress !== null); $('.run i').style.transform = `scaleX(${far})`; $('.run').setAttribute('aria-valuenow', Math.round(far * 100)); $('.run').setAttribute('aria-label', wordsOf(this.busy) || 'Working');
    // A picture shows itself; the address of the one before is given back.
    show('.pic', field); if (this._shown !== first) { this._shown = first; if (this._url) URL.revokeObjectURL(this._url); this._url = first?.type.startsWith('image/') ? URL.createObjectURL(first) : ''; } const sort = first?.type.split('/')[0] || endings[ending(this.value)];
    if (field) { const html = this._url ? `<img src="${this._url}" alt="" draggable="false">` : icon(this.folder ? 'folder' : { audio: 'sound', video: 'film', image: 'picture' }[sort] ?? 'file'); if (this._pic !== html) { $('.pic').innerHTML = html; this._pic = html; } }
    this.setAttribute('role', 'group'); this.setAttribute('aria-label', named(this, word)); this._cut();
  }
}
ProDrop.define('pro-drop'); ProFile.define('pro-file');
