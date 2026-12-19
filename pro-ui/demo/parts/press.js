// What an app would do behind the controls in press.html: it brings the lists and the pictures, and it answers.
const wait = (ms) => new Promise((done) => setTimeout(done, ms));

// A picture for a look, drawn here so that the page asks for no file.
const scene = (sky, land, sun) => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 90"><path fill="${sky}" d="M0 0h160v90H0z"/><circle cx="112" cy="34" r="12" fill="${sun}"/><path fill="${land}" d="M0 62l42-24 34 20 30-14 54 26v20H0z"/></svg>`)}`;
const looks = [
  ['warm', 'Warm', '#d9a066', '#6b4a35', '#f6e3b4'], ['cold', 'Cold', '#8fb3c9', '#33505e', '#eef6fa'], ['night', 'Night', '#1d2a44', '#0d1322', '#cdd6ea'],
  ['dust', 'Dust', '#c9b79a', '#7d6a50', '#efe6d2'], ['mint', 'Mint', '#a9d5c0', '#3e6a5a', '#f2fbf6'],
];
const presets = [
  ['Warm bass', 'Bass'], ['Deep floor', 'Bass'], ['Reverb hall', 'Pad'], ['Night pad', 'Pad'], ['Glass keys', 'Keys'], ['Tape piano', 'Keys'],
  ['Choir', 'Pad'], ['Slow organ', 'Keys'], ['Sub drop', 'Bass'], ['Felt', 'Keys'], ['Dawn', 'Pad'], ['Rubber', 'Bass'],
].map(([label, note], i) => ({ value: `p${i}`, label, note, group: i < 5 ? 'Mine' : 'Factory', icon: 'sound', star: i === 3, detail: i % 3 ? '' : 'Four macros, made for the opening.' }));
const actions = [
  ['split', 'Split at the playhead', 'cut', 's', 'Edit'], ['duplicate', 'Duplicate the clip', 'duplicate', 'mod+d', 'Edit'], ['pauses', 'Take the pauses out', 'wait', '', 'Edit'],
  ['record', 'Start recording', 'record', 'r', 'Show'], ['export', 'Export the video', 'upload', 'mod+e', 'Show'], ['captions', 'Turn captions on', 'transcript', '', 'Show'],
].map(([value, label, icon, keys, group]) => ({ value, label, icon, keys, group }));
const named = [
  ...['Camera take 1', 'Camera take 2', 'Callout', 'Music bed'].map((label) => ({ sign: '@', value: `@${label}`, label, icon: 'film' })),
  ...['cut', 'louder', 'shorter', 'captions'].map((label) => ({ sign: '/', value: `/${label}`, label, icon: 'agent' })),
];

export function start(root, ui) {
  const $ = (id) => root.querySelector(`#press-${id}`);

  // The three buttons that take a while: one works, one is done at once, one waits for the bar.
  $('bounce').addEventListener('click', async ({ currentTarget: b }) => { b.busy = true; await wait(1600); b.busy = false; b.done = 'Bounced'; });
  $('copy').addEventListener('click', ({ currentTarget: b }) => { b.done = 'Copied'; });
  $('cue').addEventListener('click', async ({ currentTarget: b }) => { b.waiting = true; await wait(1200); b.waiting = false; b.flash(); });
  // This switch turns only when the app has done it.
  $('clean').addEventListener('beforechange', async ({ currentTarget: s, detail }) => { s.busy = true; await wait(1400); s.busy = false; s.on = detail.to; });

  root.querySelector('pro-menu[label=Clip]').addEventListener('pick', (e) => { $('said').textContent = `Picked: ${e.detail.value}`; });
  $('jog').addEventListener('input', (e) => { const v = e.detail.value; $('speed').textContent = v ? `${v < 0 ? 'Back' : 'Forward'} at ${(Math.abs(v) * 8).toFixed(1)}×` : 'Still'; });

  // The app knows which names are taken and what can be named in a sentence.
  $('name').check = (v) => (/^take 1$/i.test(v.trim()) ? 'Another take has this name' : '');
  $('ask').suggest = (word, sign) => named.filter((n) => n.sign === sign && n.label.toLowerCase().includes(word.toLowerCase()));
  $('ask').addEventListener('send', async ({ currentTarget: t }) => { t.busy = true; await wait(1500); t.busy = false; });

  // A chip asks to be removed or kept, and the app does it.
  root.addEventListener('remove', (e) => { if (e.target.matches('pro-chip')) e.target.remove(); });
  $('ideas').addEventListener('keep', (e) => { e.target.proposed = false; });

  $('looks').innerHTML = looks.map(([value, label, ...c], i) => `<pro-tile value="${value}" label="${label}" keys="${i + 1}" picture="${scene(...c)}"${i === 1 ? ' star' : ''}${i === 3 ? ' used="In use"' : ''}></pro-tile>`).join('') + '<pro-tile value="new" label="From your clip" progress="40"></pro-tile>';
  const tile = ([value, label, more], i) => `<pro-tile value="${value}" label="${label}" picture="${scene(...looks[i % looks.length].slice(2))}" ${more}></pro-tile>`;
  $('people').innerHTML = [['mia', 'Mia', 'name-on state-label="Speaking" edge-color="good"'], ['owen', 'Owen', 'name-on note="Muted"'], ['ada', 'Ada', 'name-on live']].map(tile).join('');
  $('media').innerHTML = `<pro-list-head label="Camera A" count="3"></pro-list-head>${[['a12', 'A003_C012.mov', 'state-label="In the cut" edge-color="note" length="1:04"'], ['a13', 'A003_C013.mov', 'length="0:12"'], ['a14', 'A003_C014.mov', 'length="2:31"']].map(tile).join('')}<pro-list-head label="Stills" count="2"></pro-list-head>${[['s1', 'Harbour, dawn', ''], ['s2', 'Title card', 'used="In use"']].map(tile).join('')}`;
  $('looks').addEventListener('star', (e) => { [...e.currentTarget.children].find((t) => t.value === e.detail.value).star = e.detail.on; });

  // The kinds above the list leave out what is of another kind.
  const kinds = [...$('presets').querySelectorAll('pro-chip')];
  const fill = () => { const on = kinds.filter((k) => k.on).map((k) => k.textContent); $('presets').items = presets.filter((p) => !on.length || on.includes(p.note)); };
  for (const k of kinds) k.addEventListener('change', fill);
  fill();
  $('presets').addEventListener('pick', (e) => { const p = presets.find((x) => x.value === e.detail.value); $('presets').value = p.value; $('presets').querySelector('pro-button').textContent = p.label; });
  $('presets').addEventListener('star', (e) => { presets.find((p) => p.value === e.detail.value).star = e.detail.on; });
  $('actions').items = actions;

  // What is heard lights the number of its channel, and a press mutes it.
  const channels = [...$('channels').children], still = matchMedia('(prefers-reduced-motion: reduce)').matches, hears = (now) => channels.forEach((b, i) => { b.lit = !b.on && Math.sin(now / (300 + 170 * i) + i) > -0.7; });
  hears(0); const run = still ? 0 : setInterval(() => { if (channels[0].isConnected) hears(performance.now()); else clearInterval(run); }, 200);
  // One's own looks go when they are asked to. A tool of the app says its name.
  $('own').addEventListener('remove', (e) => { e.target.querySelector(`option[value="${e.detail.value}"]`).remove(); });
  $('own').addEventListener('tool', (e) => { $('said').textContent = `${e.detail.tool}: ${e.detail.value}`; });
  $('speed-of').addEventListener('click', ({ currentTarget: b }) => { const r = b.getBoundingClientRect(); root.querySelector('pro-menu[label=Clip]').show({ x: r.left, y: r.bottom + 4 }, { opener: b, section: 'Speed' }); });
  $('row').innerHTML = [...looks, ...looks].map(([value, label, ...c], i) => `<pro-tile value="${i < 5 ? value : `${value}-2`}" label="${i < 5 ? label : `${label}, softer`}" picture="${scene(...c)}"></pro-tile>`).join('');
  $('wide').innerHTML += `<img slot="picture" alt="" src="${scene('#8fb3c9', '#33505e', '#eef6fa')}">`;

  // Beside the list stands more of the lit one. What is left out is offered in the last line.
  const sounds = presets.map((p, i) => ({ value: `s${i}`, label: p.label, note: p.note })), about = { Bass: 'Low and round. Leaves room for a voice.', Pad: 'Slow and wide, for under a scene.', Keys: 'Short notes with a soft start.' };
  const tellOf = (v) => { const s = sounds.find((x) => x.value === v); $('lit').textContent = s.label; $('about').textContent = about[s.note]; };
  $('sounds').items = sounds.slice(0, 5); $('sounds').more = { count: sounds.length - 5, label: 'more not in this piece' }; tellOf('s1');
  $('sounds').addEventListener('aim', (e) => tellOf(e.detail.value));
  $('sounds').addEventListener('more', ({ currentTarget: s }) => { s.items = sounds; s.more = null; });
  $('fault').addEventListener('click', () => $('load').fault());
}
