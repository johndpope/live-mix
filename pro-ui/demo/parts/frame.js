// What the frame's part of the demo shows: a few files, steps, messages and a level that moves.
export function start(root, ui) {
  const $ = (s) => root.querySelector(s), on = (s, fn) => $(s).addEventListener('click', fn);

  const history = new ui.ProUndoStack(root), step = (label, who = 'You', ago = 0) => history.push({ label, who, at: Date.now() - ago * 1000, undo() {}, redo() {} });
  $('#undo').history = $('#steps').history = history;
  for (const [label, who, ago] of [['Cut the pause', 'You', 1400], ['Volume −6 to −9 dB', 'You', 600], ['Wrote the captions', 'Agent', 240], ['Moved the title', 'You', 60]]) step(label, who, ago);

  // Only the lines in view are on the page.
  const media = $('#media');
  media.line = (f) => ({ value: f.value, label: f.name, icon: f.icon, note: f.note });
  media.items = Array.from({ length: 2000 }, (_, i) => ({ value: i ? `f${i}` : 'int', name: `${['Interview', 'Street', 'Rain', 'Hands'][i % 4]} ${String(i + 1).padStart(4, '0')}`, icon: i % 4 === 2 ? 'sound' : 'camera', note: `${1 + (i * 7) % 9}:${String((i * 13) % 60).padStart(2, '0')}` }));

  const export_ = $('#export-dialog');
  on('#export', () => export_.show()); on('#comments', () => $('#side').show());
  on('#delete', async () => { if (await ui.ProDialog.ask({ heading: 'Delete the project?', text: 'Its files stay where they are.', yes: 'Delete', no: 'Keep', danger: true })) $('pro-toasts').say('The project is deleted'); });
  on('#leave', async () => { const how = await ui.ProDialog.ask({ heading: 'Save the changes to “Goodnight”?', text: 'Without saving, what you did since 14:02 is gone.', yes: 'Save', other: 'Discard' }); if (how !== 'no') $('pro-toasts').say(how === 'yes' ? 'Saved' : 'Closed without saving'); });
  const saveAs = $('#save-as'), versions = ['Goodnight']; saveAs.value = 'Goodnight'; saveAs.check = (name) => (versions.includes(name) ? `There is a version named “${name}” already` : undefined);
  saveAs.addEventListener('answer', (e) => { if (e.detail.yes) { versions.push(e.detail.value); $('pro-toasts').say(`Saved as “${e.detail.value}”`, { kind: 'done' }); } });
  export_.addEventListener('closed', (e) => { if (e.detail.value === 'yes') $('pro-toasts').say('Exported', { kind: 'done' }); });

  // The help shows what a control does to a picture.
  const scene = (sky, land) => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 90"><path fill="${sky}" d="M0 0h160v90H0z"/><circle cx="112" cy="34" r="12" fill="#fff3d6"/><path fill="${land}" d="M0 62l42-24 34 20 30-14 54 26v20H0z"/></svg>`)}`;
  Object.assign($('#exposure').dataset, { proPicture: scene('#4d5a6b', '#1d2430'), proAfter: scene('#a9bfd6', '#5a6a80') });

  let clip = 0;
  on('#toast', () => { clip += 1; step(`Deleted clip ${clip}`); $('pro-toasts').say(`Clip ${clip} is deleted`, { history }); });
  on('#toast-error', () => $('pro-toasts').say('The disk is full.', { kind: 'error', heading: 'Not saved' }));
  on('#toast-many', () => { for (const w of ['The proxies are made', 'The transcript is ready', 'Grace opened the project', 'Two files came in', 'Saved to the cloud']) $('pro-toasts').say(w); });
  // `input` is told in undo as well, where nothing is pressed.
  $('#alone').addEventListener('input', () => { const panes = $('#panes'); if ($('#alone').on) panes.alone($('#alone').parentElement); else panes.back(); });
  $('#trail').addEventListener('pick', (e) => { const all = [...$('#trail').children]; for (const o of all.slice(all.findIndex((x) => x.value === e.detail.value) + 1)) o.remove(); });
  $('#waits').addEventListener('take-back', () => { $('#waits').hidden = true; $('pro-toasts').say('Taken back'); });
  // A job that tells only how far it is: how long it still takes is worked out.
  const reads = $('#reads'), more = setInterval(() => { if (!reads.isConnected || reads.value >= 100) { clearInterval(more); reads.state = 'done'; return; } reads.value += 1; }, 700);
  on('#ask', () => (document.querySelector('pro-help') ?? document.body.appendChild(document.createElement('pro-help'))).turn(true)); on('#commands', () => $('pro-palette').show()); on('#keys', () => $('pro-keys-sheet').show());

  const keys = ui.pageKeys();
  for (const [group, label, key] of [['Edit', 'Split at the playhead', 's'], ['Edit', 'Duplicate', 'mod+d'], ['Edit', 'Delete', 'backspace'], ['View', 'Zoom in', 'mod+='], ['View', 'Fit the window', 'shift+z'], ['Play', 'Next marker', 'shift+m']]) if (!keys.entries.some((k) => k.label === label)) keys.add({ group, label, keys: key, run() {} });

  const at = (minutes) => String(Date.now() - minutes * 60000);
  for (const [by, label, minutes, text] of [['them', 'Grace', 1500, 'Can we lose the long pause at the start?'], ['me', '', 20, 'Yes. Cut it to one second, and take the breath out.'], ['app', '', 20, 'The agent joined'], ['agent', 'Agent', 18, 'I cut 3.2 seconds from the start. The breath at 0:04 is gone too.']]) {
    const entry = Object.assign(document.createElement('pro-entry'), { by, label, time: at(minutes) }); entry.textContent = text; $('#talk').append(entry);
  }
  $('#sound').files = [new File([new Uint8Array(4200000)], 'Rain on the roof, the long one 02.wav', { type: 'audio/wav' })];

  // A voice that comes and goes, while the page is seen.
  const voice = $('#voice'); let t = 0;
  const loud = () => { if (!voice.isConnected) return; t += 1 / 60; const v = -14 + 9 * Math.sin(t * 2.1) + 5 * Math.sin(t * 9); voice.set({ level: v, right: v - 3 }); requestAnimationFrame(loud); };
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) loud(); else voice.set({ level: -9, right: -12 });
}
