// An app with every family of elements, and with every element, for `tsc --strict`. It is only
// read by the compiler and never run. A line under `@ts-expect-error` must be refused.
import {
  ProElement, ValueElement, ProDialog, ProKeys, ProUndoStack, canvas, carry, contrast, controlled, drag, drawPeaks, dropZone, edgeScroll, esc, float, followTextSize, help, hold, icon, iconNames, inkFor, inkOn, letGo, named, names,
  onFrame, pageKeys, peaks, pinch, putIn, rank, read, readColour, registerIcons, rename, roving, say, setHtml, setKeys, sheet, spell, takeOut, timecode, tint, wheel, zoom,
} from 'pro-ui';
import type { Arrangement, Changed, Choice, Chosen, Closed, Drawn, Edit, EqBand, HelpEntry, HelpFound, Note, Opens, Point, ProAttributes, ProClip, ProEvents, ProLine, ProSlider, ProTimeline, Range, Word } from 'pro-ui';
import { eased, gridOf, ticks, timeOf } from 'pro-ui/time';
import { beatsOf, inScale, isBlack, noteName, response, transfer, wave } from 'pro-ui/music';
import { about, tips } from 'pro-ui/frame';
import { ProKnob } from 'pro-ui/numbers';
import { ProButton } from 'pro-ui/press';
import type { ProStage } from 'pro-ui/picture';

const one = <K extends keyof HTMLElementTagNameMap>(name: K): HTMLElementTagNameMap[K] => document.querySelector(name) ?? document.createElement(name);
const is = <T>(value: T): T => value; // Holds a type to what is written between the brackets.

// ---- numbers
const knob = one('pro-knob');
knob.min = 20; knob.max = 20000; knob.taper = 'log'; knob.unit = 'Hz'; knob.default = 1000; knob.default = null; knob.why = 'No sound card'; knob.mixed = true; knob.cap = 'arc';
knob.setMod({ below: 10, above: 20, now: null }); is<string[]>(knob.names); is<HTMLFormElement | null>(knob.form);
knob.addEventListener('input', (e) => { is<number>(e.detail.value); is<number>(e.detail.by); is<number>(knob.value); });
knob.addEventListener('change', (e) => { is<number | null>(e.detail.from); knob.restore(e.detail.from); });
knob.addEventListener('grab', (e) => { is<number>(e.detail.value); }); knob.addEventListener('release', (e) => { is<boolean>(e.detail.changed); }); knob.addEventListener('refused', (e) => { is<string>(e.detail.why); });
knob.addEventListener('pointerdown', (e) => { is<number>(e.pointerId); }); // The page's own stay what they are.
// @ts-expect-error
knob.taper = 'curve';
// @ts-expect-error
knob.vaule = 3;
// @ts-expect-error
knob.held = true;
const fader = one('pro-fader'); fader.look = 'cap'; fader.meter = 'vocals'; is<number>(fader.scale(-6));
const slider = one('pro-slider'); slider.value = 4; slider.addEventListener('change', (e) => { is<number | null>(e.detail.to); });
const two = document.querySelector<ProSlider<Range>>('#range'); if (two) { two.low = 20; two.value = { low: 1, high: 2 }; two.addEventListener('input', (e) => { is<number>(e.detail.value.low); }); }
const field = one('pro-field'); field.steps = true; field.fps = 25; field.addEventListener('keyframe', (e) => { if (e.detail.do === 'add') is<number[]>(field.list); });
const pad = one('pro-pad'); pad.value = { x: 0.5, y: 0.5 }; pad.change({ x: 1 }); pad.addEventListener('change', (e) => { is<Point | null>(e.detail.from); });
one('pro-icon').name = 'play'; is<string>(new ProKnob().label);

// ---- press
const button = one('pro-button'); button.busy = 'Reading'; button.busy = true; button.kind = 'first'; button.on = true; is<boolean>(button.press()); button.flash();
button.addEventListener('beforechange', (e) => { if (e.detail.to) e.preventDefault(); }); button.addEventListener('press', (e) => { is<string>(e.detail.value); });
one('pro-switch').addEventListener('change', (e) => { is<boolean | null>(e.detail.to); }); is<boolean>(one('pro-segment').pick('mix')); const select = one('pro-select'); select.step(1); is<Choice[]>(select.options); select.addEventListener('aim', (e) => { is<string | null>(e.detail.value); });
const menu = one('pro-menu'); menu.show({ x: 10, y: 20 }, { opener: button, byKey: true }); menu.addEventListener('open', (e) => { is<ProClip | null | undefined | Element>(e.detail.clip); e.preventDefault(); }); menu.addEventListener('pick', (e) => { is<string>(e.detail.value); is<boolean>(e.detail.item.disabled); }); menu.close('split', 'picked');
one('pro-item').keys = 'mod+d'; one('pro-tap').tap(); one('pro-jog').addEventListener('by', (e) => { is<number>(e.detail.steps); }); const group = one('pro-group'); group.pick(group.parts[0]); is<string>(group.value);
const text = one('pro-text'); text.check = (value) => (value.length > 3 ? null : 'Too short'); text.suggest = async (word, sign) => (sign === '@' ? [{ value: word, label: word }] : [word]); text.addEventListener('send', (e) => { is<string>(e.detail.value); }); text.lines = 4;
const search = one('pro-search'); search.addEventListener('search', (e) => { is<string>(e.detail.words); }); search.clear();
one('pro-check').on = true; one('pro-options').pick(one('pro-option')); const chip = one('pro-chip'); chip.state = 'live'; chip.state = 'a word of the app'; chip.addEventListener('drop-it', (e) => { is<string>(e.detail.value); });
const tiles = one('pro-tiles'); tiles.pick(['a']); is<string[]>(tiles.chosen); is<HTMLElement | undefined>(one('pro-tile').film); tiles.addEventListener('size', (e) => { is<number>(e.detail.value); });
one('pro-swatch').value = '#e63946'; const colour = one('pro-colour'); colour.alpha = true; is<string>(colour.shown); colour.reset();
const picker = one('pro-picker'); picker.items = [{ value: 'a', label: 'A', keywords: 'first', star: true, tools: [{ value: 'edit', label: 'Edit', icon: 'pen' }] }]; picker.more = { count: 300 }; picker.show(button);
is<string>(new ProButton().words);

// ---- time
const cut: ProTimeline = one('pro-timeline'), clip = one('pro-clip');
cut.units = 'bars'; cut.tempos = [{ time: 0, tempo: 120, meter: '4/4' }]; cut.places = [{ time: 2, label: 'Beat', weight: 0.4 }]; cut.format = Object.assign((s: number) => `${s} s`, { steps: [1, 5, 10] }); cut.brush = { label: 'Kick', length: 0.5 }; cut.readonly = true; cut.chooses = false; cut.emptyPress = 'seek';
cut.seek(3, true); cut.reveal(3, 'middle'); cut.choose(clip, true); cut.setLoop({ loop: true, loopStart: 0, loopEnd: 4 }); cut.setRange(1, 2, { lanes: cut.lanes }); cut.fit();
cut.fit(2, 8); cut.zoomTo(40); cut.zoomTo(40, 12 * 40); cut.zoomBy(1.4); cut.scrollFrom(3); cut.reveal(); is<void>(cut.measure()); is<number>(cut.at(100)); is<number>(cut.x(3)); is<number>(cut.frame(1.01)); is<number>(cut.whole); is<number | undefined>(cut.view?.wide); if (cut.view) { is<number>(cut.view.head); is<number>(cut.view.tall); }
cut.addEventListener('choose', (e) => { is<ProClip[]>(e.detail.clips); is<string | null>(e.detail.value); });
cut.addEventListener('edit', (e) => { const edit: Edit = e.detail; if (edit.do === 'split') for (const c of edit.clips) is<number | null>(c.end); });
cut.addEventListener('remove', (e) => { for (const c of e.detail.clips) c.remove(); for (const m of e.detail.moves ?? []) m.clip.start = m.start; });
cut.addEventListener('place', (e) => { is<unknown[]>(e.detail.items); is<number>(e.detail.time); }); cut.addEventListener('open', (e) => { if ('clip' in e.detail) is<ProClip>(e.detail.clip); });
clip.peaks = [0, 0.4, 0.2]; clip.peaks = { min: new Float32Array(9), max: new Float32Array(9), rate: 100 }; clip.peaks = '0,.4,.2'; clip.tags = [{ icon: 'link', tone: 'warn', text: 'Off', tip: 'It was moved' }]; clip.behind = '0,1'; clip.notes = [{ start: 0, length: 1, pitch: 60 }]; clip.frames = (time) => `/frame/${time}.jpg`; clip.fadeIn = 0.5; clip.color = 2; clip.push(0, 0.5);
clip.addEventListener('take', (e) => { is<number>(e.detail.to); }); clip.addEventListener('keep', (e) => { is<ProClip>(e.detail.clip); });
const lane = one('pro-lane'); lane.bands = [{ start: 0, end: 2, label: 'Speech', sure: false }]; lane.faults = [{ start: 1, end: 2, text: 'Too loud' }]; lane.heads = [{ time: 3, level: 0.5 }]; lane.addEventListener('fault', (e) => { is<string>(e.detail.fault.text); });
one('pro-transition').kind = 'dissolve'; is<number>(one('pro-transition').cut); one('pro-mark').time = 3; one('pro-ruler').addEventListener('seek', (e) => { is<number>(e.detail.time); }); one('pro-overview').span(1, 4); one('pro-zoom').for = 'cut';
const line = one('pro-automation'); line.list = [{ time: 0, value: 1, ease: 'smooth' }]; line.write = 'touch'; line.toggleHere(); one('pro-keyframe').ease = 'hold';
one('pro-time').addEventListener('units', (e) => { is<string>(e.detail.value); }); const transport = one('pro-transport'); transport.addEventListener('transport', (e) => { if (e.detail.do === 'seek') cut.seek(e.detail.to); }); transport.shuttle(-1);
const T = timeOf({ units: 'timecode', fps: 25 }); is<string>(T.write(3) + T.long(2)); for (const t of ticks({ units: 'timecode', fps: 25, zoom: 40, to: 60, T })) is<string>(t.text); is<number | null | undefined>(gridOf(T, { grid: '1/16', zoom: 40 })?.near(1.02)); is<number>(eased('smooth', 0.5));
// @ts-expect-error
cut.setLoop({ on: true });

// ---- music
const keyboard = one('pro-keyboard'); keyboard.bands = [{ low: 36, high: 59, label: 'Bass' }]; keyboard.addEventListener('noteon', (e) => { is<string>(noteName(e.detail.note)); is<number>(e.detail.velocity); }); keyboard.letGo(true);
const display = one('pro-display'); display.paint = (ctx, { w, h, values, colour: ink }) => { ctx.fillStyle = ink('accent'); ctx.fillRect(0, 0, w * values.level, h); }; display.redraw(); one('pro-trace').push([0.1, 0.2]); one('pro-trace').feed(new Float32Array(128));
const launch = one('pro-launch'); launch.choose(one('pro-pad-button')); launch.addEventListener('launch', (e) => { is<number | undefined>(e.detail.row); is<number>(e.detail.velocity); });
one('pro-device').opens(); const chain = one('pro-chain'); is<string[]>(chain.value); chain.addEventListener('place', (e) => { is<number>(e.detail.index); });
const lfo = one('pro-lfo'); lfo.value = { shape: 'saw', rate: 2, depth: 40, phase: 0, sync: '1/8', points: '' }; lfo.now = 0.5; is<number>(lfo.hz); const mod = one('pro-mod'); mod.links = [{ target: 'cutoff', depth: 30 }]; mod.addEventListener('connect', (e) => { is<string>(e.detail.target); }); mod.connect(knob, 20); mod.wait(true);
const cells = one('pro-cells'); cells.notes = [{ start: 0, length: 1, pitch: 60, velocity: 0.8 }]; cells.addEventListener('choose', (e) => { is<Note[]>(e.detail.values); }); one('pro-note').pitch = 62;
const strip = one('pro-strip'); strip.setLevels({ level: -12, rms: -18 }); strip.toggle('muted'); strip.addEventListener('choose', (e) => { is<boolean>(e.detail.add); }); one('pro-mixer').setLevels({ vocals: -12, drums: { level: -6, right: -7 } });
const map = one('pro-map'); map.kind = 'midi'; map.bindings = [{ name: 'cutoff', source: 'CC 74' }]; map.addEventListener('map', (e) => { is<string | null>(e.detail.was); }); map.setByPosition('cutoff', 0.4, { takeover: true });
const eq = one('pro-eq'), band: EqBand = one('pro-band').value; eq.feed(new Float32Array(1024), { rate: 48000 }); eq.addEventListener('remove', (e) => { is<number>(e.detail.band); }); is<number[]>(response([band, { type: 'bell', freq: 200 }], [100, 200]));
one('pro-dynamics').value = { threshold: -20, ratio: 4, knee: 6, makeup: 0 }; one('pro-dynamics').reset('ratio'); const envelope = one('pro-envelope'); envelope.now = [0.2]; is<number>(envelope.value.attack); one('pro-bars').list = [1, 0.5];
is<number>(wave('sine', 0.25) + transfer(-10, { threshold: -20, ratio: 4 }) + beatsOf('1/8T')); is<boolean>(inScale(61, 'major') || isBlack(61));

// ---- picture
const stage: ProStage = one('pro-stage'); stage.pen = { color: '#ff0000', width: 4 }; stage.tool = 'arrow'; stage.zoomTo('fit'); stage.zoomTo(200); stage.align('centre'); stage.guideList = [{ axis: 'x', at: 50 }];
stage.addEventListener('draw', (e) => { const drawn: Drawn = e.detail, box = document.createElement('pro-box'); for (const [name, value] of Object.entries(drawn.mark ?? {})) box.setAttribute(name, String(value)); });
stage.addEventListener('choose', (e) => { is<string | undefined>(e.detail.box?.label); }); const box = one('pro-box'); box.set({ x: 10, y: 20 }); is<boolean>(box.goIn()); one('pro-path').list = [[0, 0], [100, 50]];
const curve = one('pro-curve'); curve.behind = new Uint32Array(256); curve.play(1); is<number>(curve.at(0.5)); const scrub = one('pro-scrub'); scrub.bands = [{ start: 0, end: 3, kind: 'chapter', label: 'Opening' }]; scrub.addEventListener('seek', (e) => { is<boolean>(e.detail.scrub); });
const sound = one('pro-wave'); sound.peaks = new Float32Array(400); sound.addEventListener('range', (e) => { is<number | null>(e.detail.start); }); sound.addEventListener('play-from', (e) => { is<number>(e.detail.time); });
one('pro-scopes').feed(new ImageData(8, 8)); const words = one('pro-words'), said: Word[] = [{ id: 1, text: 'Good', start: 0, end: 0.4, speaker: 'Ann' }]; words.words = said; is<number>(words.find('good').count); words.addEventListener('bring-back', (e) => { is<number>(e.detail.end); }); one('pro-word').start = 1; one('pro-speaker').label = 'Ann';
one('pro-compare').addEventListener('zoom', (e) => { is<number>(e.detail.panX); }); one('pro-viewer').showAt(2, button);

// ---- frame
const meter = one('pro-meter'); meter.set({ level: -12, rms: -18 }); meter.fault(400, 'Dropped'); meter.addEventListener('over', (e) => { is<number>(e.detail.value); }); one('pro-state').is = 'busy'; one('pro-badge').tone = 'alert'; one('pro-keycap').keys = 'mod+k'; one('pro-value').set(-14.2); one('pro-empty').addEventListener('place', (e) => { is<string>(e.detail.kind); });
one('pro-progress').addEventListener('stop', () => {}); const jobs = one('pro-jobs'); jobs.asBar = true; is<(number | null)[]>(jobs.jobs.map((j) => j.percent));
const asked: Promise<boolean> = ProDialog.ask({ heading: 'Throw it away?', yes: 'Throw away', danger: true }), three: Promise<'yes' | 'other' | 'no'> = ProDialog.ask({ heading: 'Keep the changes?', other: 'Do not keep' }); void asked; void three;
const dialog = one('pro-dialog'); dialog.addEventListener('beforeclose', (e) => { if (e.detail.how === 'escape') e.preventDefault(); }); dialog.addEventListener('closed', (e: Closed) => { is<string | null>(e.detail.value); });
for (const it of is<Opens[]>([dialog, one('pro-drawer'), menu, picker, one('pro-palette'), one('pro-keys-sheet'), one('pro-notice'), one('pro-help')])) { it.show(); it.close(); it.open = false; } one('pro-popover').toggle();
const ask = one('pro-ask'); ask.check = async (name) => (name ? null : 'It needs a name'); ask.addEventListener('answer', (e) => { if (e.detail.yes) is<string | undefined>(e.detail.value); });
const split = one('pro-split'); split.alone('a'); split.back(); split.addEventListener('fold', (e) => { is<'a' | 'b'>(e.detail.value); }); const tabs = one('pro-tabs'); tabs.addEventListener('close-tab', (e) => { is<string>(e.detail.next); e.preventDefault(); });
interface Take { id: string; name: string } const list = one('pro-list'); list.items = [{ id: 'a', name: 'Take 1' }]; list.line = (take: Take) => ({ value: take.id, label: take.name, icon: 'film' }); list.values = ['a'];
list.addEventListener('change', (e) => { if ('arrangement' in e.detail.to) is<Arrangement>(e.detail.to.arrangement); }); const row: ProLine = one('pro-line'); row.count = 3; row.rename(); one('pro-list-head').open = false;
const panel = one('pro-panel'); panel.place = { x: 0, y: 0, w: 300, h: 200 }; panel.addEventListener('dock', (e) => { is<'left' | 'right' | 'bottom'>(e.detail.side); }); one('pro-row').addEventListener('reset', () => {}); one('pro-pages').go('keys');
const palette = one('pro-palette'); palette.sources = [{ label: 'Files', find: async (typed) => [{ value: typed, label: typed }] }]; palette.addEventListener('pick', (e) => { is<string | number | undefined>(e.detail.argument); });
one('pro-bar').kind = 'title'; one('pro-trail').addEventListener('pick', (e) => { is<string>(e.detail.value); }); const toast = one('pro-toasts').say('Exporting', { kind: 'info', action: { label: 'Stop', run() {} } }); toast.set('Exported', { kind: 'done' }); toast.close();
one('pro-info').for = 'help'; one('pro-hints').news('Saved'); one('pro-help').turn(true); const stack = new ProUndoStack(document.body, { limit: 200 }); one('pro-undo').history = stack; one('pro-history').history = stack; one('pro-keys-sheet').table = pageKeys();
const log = one('pro-log'); log.print('Ready', 'warning'); log.addEventListener('again', (e) => { is<string>(e.detail.text); }); one('pro-entry').append('Hel', 'lo'); one('pro-drop').addEventListener('place', (e) => { is<File[]>(e.detail.files); }); is<File[]>(one('pro-file').files);
tips(); document.addEventListener('pointermove', (e) => { const found = about(e.composedPath()); if (found) for (const [how, what] of found.gestures()) is<string>(how + what); });

// ---- Any element, by its name
function hear<K extends keyof ProEvents>(tag: K, does: (told: ProEvents[K]) => void) { void tag; void does; }
hear('pro-clip', (told) => { is<number>(told.take.to); }); const markup: ProAttributes['pro-knob'] = { value: '3', 'hide-label': '' }; void markup;
const undone = (e: Changed) => { if (e.target instanceof ProElement) e.target.restore(e.detail.from); }, chose = (e: Chosen<string>) => is<string[]>(e.detail.values); void undone; void chose;

// ---- An element of the app's own, made as the library makes its own
class MyDial extends ValueElement {
  static props = { ...ValueElement.props, notches: 5 };
  static css = sheet(':host { display: inline-block; width: 40u; height: 40u; }');
  static says = 'A dial with notches.'; static help = { mouse: [['Drag up or down', 'Turns it']] as [string, string][] };
  declare notches: number;
  build() { setHtml(this.shadowRoot!, `<div class="dial" data-css="opacity:1">${esc(this.label)}</div>`); drag(this.$('.dial'), { for: this, axis: 'y', swipe: (g) => (g.held ? null : 'x'), move: (g) => { this.value = this.min + g.dy; is<string>(g.speed); }, double: () => {}, option: () => false }); }
  draw() { this.$('.dial').textContent = say(this.value, { unit: this.unit }); this.setAttribute('aria-label', named(this, 'Dial')); }
}
MyDial.define('my-dial');

// ---- What it is made with
drag(button, { move: (g) => { is<number>(g.path.length); }, taken() {} }); pinch(button, { move: (p) => { is<number>(p.stepTurn); }, reach: 40 }); hold(button, (x, y) => x + y); zoom(button, (by, x, y, dx, dy) => by + x + y + dx + dy); wheel(button, (steps, fine) => { is<number>(fine ? steps / 10 : steps); }); letGo(button);
const off = pageKeys().add({ keys: 'mod+d', label: 'Duplicate', run: (e) => { is<boolean>(e.repeat); } }); off(); pageKeys().lend({ keys: 'space', on() {}, off() {} })(); new ProKeys(document.body).list(); setKeys({ split: 'mod+k' }); is<string>(spell('mod+shift+d'));
void stack.group('Three at once', () => 3).then((n) => is<number>(n)); stack.push({ label: 'Rename', undo() {}, redo() {} }); is<boolean>(stack.clean); stack.goTo(0); stack.end();
carry(button, { data: (g) => ({ kind: 'clip', items: [1], text: g.copy ? 'A copy' : 'A clip' }), end: (d, how) => { is<'placed' | 'back'>(how); } }); dropZone(button, { accepts: 'clip', over: () => ({ refused: 'It is locked' }), place: () => {} })();
const beside = float(button, { side: 'above', role: 'menu', focus: 'first' }); beside.show(button); beside.close('button'); onFrame(button, (now, passed) => { is<number>(now + passed); })();
const drawing = canvas(button, { draw: (ctx, { w, h, colour: ink }) => { ctx.strokeStyle = ink(tint(2)); drawPeaks(ctx, peaks([0, 1]), { w, h, look: 'bars' }); } }); drawing.redraw(); drawing.live(true);
is<string>(inkFor(3) + inkOn('#ffffff') + readColour('red') + timecode(3, 25)); is<number>(contrast('#000', '#fff') + read('3 dB', { unit: 'dB' })); registerIcons({ mine: '<path d="M2 2h12"/>' }); is<string>(icon('mine') + iconNames()[0]);
edgeScroll(document.body, { axis: 'x' }).stop(); roving(button, { items: () => [button], across: true }).sync(); is<Choice>(rank([{ value: 'a' } as Choice], 'a', (c) => c.label ?? c.value)[0].item); rename(button, button, { value: 'A', keep: (to) => { is<string>(to); } });
if (!controlled(button)) { putIn(document.body, button, null); takeOut(button); } followTextSize(); is<typeof ProElement>(names['pro-knob']);
const book: Record<string, HelpEntry> = { split: { label: 'Split', how: 'Cuts the clip in two.', keys: '{split}', words: 'cut', parts: { all: { label: 'All of them' } } } };
help.add(book)(); is<HelpFound | null>(help.get('split')); for (const x of help.check()) is<'label' | 'sentence' | 'entry' | 'words' | undefined>(x.lacks);
