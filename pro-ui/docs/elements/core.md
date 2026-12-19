# Core

<!-- Written by pages.mjs from the elements, from api.mjs and from docs/notes. Change it there, and run the build. -->

`import 'pro-ui/core'`, or `dist/parts/core.js`. What the elements are made with, for an element of your own and for an app that draws or writes as they do.

An element of the library is made with nothing that an app cannot have. [Making a
control](../building.md) says how, rule by rule. This page is the list.

## Every element

What stands in a form with a `name` is sent, reset and switched off with it. An element with
no value of its own has nothing to send.

`focus()` on an element whose stops are in it, such as a timeline or a row of tabs, gives the
focus to the first that Tab comes to there.

| Property | Type | What it holds |
| --- | --- | --- |
| `held` | `boolean` | A hand is on it now. Only to read. |
| `form` | `HTMLFormElement \| null` | The form it stands in. Only to read. |
| `labels` | `NodeList \| never[]` | The page's own labels for it. Only to read. |
| `validity` | `ValidityState \| undefined` | What a form thinks of its value. Only to read. |
| `validationMessage` | `string` | What is wrong with it, in words. Only to read. |

| Method | What it does |
| --- | --- |
| `checkValidity(): boolean` | Whether a form would take it. |
| `reportValidity(): boolean` | The same, and the browser says what is wrong. |
| `restore(value: any): void` | Puts back what a `change` told, its `from` or its `to`, and tells `input`, never `change`. |

## An element of your own

```js
import { ValueElement, drag, named, say, sheet } from 'pro-ui/core';

class MyDial extends ValueElement {
  static props = { ...ValueElement.props, notches: 5 };
  static css = sheet(':host { display: inline-block; width: 48u; } .dial { touch-action: pan-x; }');
  static says = 'A dial with notches.';
  static help = { mouse: [['Drag up', 'More']], finger: [['Drag up', 'More']] };
  build() {
    this.shadowRoot.innerHTML = '<div class="dial" tabindex="0" role="slider"></div>';
    const dial = this.$('.dial'); let at;
    drag(dial, {
      axis: 'y', swipe: 'x',
      start: () => { if (this.refuses()) return false; at = this.position; this.begin(); },
      move: (g) => this.toPosition(at - g.dy / 200, g),
      end: () => this.commit(), cancel: () => this.cancel(), double: () => this.reset(),
    });
    dial.addEventListener('keydown', (e) => this.byKey(e));
  }
  draw() {
    const dial = this.$('.dial');
    dial.textContent = say(this.value, { unit: this.unit });
    dial.setAttribute('aria-label', named(this, 'Dial')); this.aria(dial); this.standing(dial);
  }
}
MyDial.define('my-dial');
```

That is a whole control: it is dragged, reset, typed at with the arrows, sent with a form and
undone as every other.

| What you write | What it is |
| --- | --- |
| `static props: Record<string, string \| number \| boolean \| null>` | Its attributes and what they are at first. That says what kind each is, and `null` is a number that may be missing. |
| `static css: CSSStyleSheet \| (CSSStyleSheet \| null)[] \| null` | What `sheet` made. |
| `static define(name: string): typeof ProElement` | Gives it its name on the page. |
| `static says: string` | What it is, in a sentence, for the help. |
| `static help: { mouse?: [string, string, ((el: any) => unknown)?][]; finger?: [string, string, ((el: any) => unknown)?][] } \| null` | What a person can do with it, for the help. A third thing in a line asks the element whether that is so there. |
| `static words?: string[]` | Other words that a person may type for it in How do I…?. |
| `static explains?: string` | A selector of the part of it that the help is about, where the rest is room for others. |
| `static focuses: boolean` | The focus of it goes to the first thing in its shadow root that takes one. |
| `static passes: boolean` | What its page says of it by ARIA and by `title` is said of the control in it, by `passOn`. |
| `static formAssociated?: boolean` | A form knows it. |
| `static formKey: string` | The property that a form sends. |
| `static plays: boolean` | Several fingers play it at once, so two of them undo nothing. |
| `static presses: string` | A selector of the part that a click on its `<label for>` presses. |

| What you have | What it is |
| --- | --- |
| `build(): void` | Makes the markup of the shadow root, once. |
| `draw(): void` | Runs after anything changed. It writes what follows from the properties. |
| `$(selector: string): any` | The first that fits in the shadow root. |
| `touch(): void` | Draws it again, once, before the next frame. |
| `drawn(): void` | Draws what waits for that, now. |
| `stands(): void` | Writes at once, before `draw`, what who asks in the same task has to read: whether it is off, and whether it is on. |
| `hear(target: EventTarget, type: string, listener: (e: any) => void, options?: boolean \| AddEventListenerOptions): void` | Listens outside the element for as long as it is on the page. |
| `during(start: () => (() => void) \| void): () => void` | Begins what runs by itself each time it comes on the page, and calls what `start` gives back each time it goes. |
| `refuses(): boolean` | Whether it is off. Then it tells `refused`, with `why`. |
| `standing(el: HTMLElement): void` | Writes on the part that is pressed whether it is off, and why. |
| `take(was?: unknown): void` | A hand takes it: tells `grab`. Where the press alone changed something, `was` is what `handled` was before it. |
| `leave(): void` | The hand lets go: tells `release`. |
| `get handled(): unknown` | What a hand changes here, where that is not `value`. |
| `run: any` | `run(from, tell)`: keys come in runs, and a run is one change. `tell(from)` is called once, half a second after the last key. |
| `tells(was: Record<string, unknown>, more?: object): void` | Tells a `change` of properties: `was` has what they were, and what is as it was is left out. |
| `emit(type: string, detail?: unknown, how?: { asks?: boolean; bubbles?: boolean; within?: boolean }): boolean` | Tells the app. With `asks` it may say no by `preventDefault()`, and the answer is false then. With `within` a part of an element tells that element alone. |
| `get formValue(): any` | What a form gets, where that is not `value` as a text. |
| `tellForm(): void` | Tells the form what it holds now. |
| `readonly internals: ElementInternals \| undefined` | What the browser gives a control of a form. |

A control of a number is a `ValueElement`, which also has:

| What you have | What it is |
| --- | --- |
| `begin(): void` | A change begins. |
| `live(value: number, how?: { fine?: boolean; free?: boolean }): void` | Goes there for now, and tells `input`. |
| `commit(): void` | What was reached stays, and is told as one `change`. |
| `cancel(): void` | It is again what it was as the change began. |
| `nudge(value: number, how?: { fine?: boolean; free?: boolean }): void` | Goes there as a key does: a run of them is one change. |
| `by(steps: number): void` | Goes on by so many steps, as an arrow does. |
| `toPosition(at: number, how?: { fine?: boolean; free?: boolean }): void` | Goes to a place from 0 to 1. |
| `clean(value: number, how?: { fine?: boolean; free?: boolean }): number` | The nearest value that it can have. |
| `byKey(e: KeyboardEvent, type?: (first: string) => void): boolean` | Does what the arrows, Page keys, Home, End and Delete do. `type` is called with a number that is typed. |
| `turnsByWheel(after?: () => void): void` | A wheel turns it while it has the focus. |
| `aria(el: Element): void` | Writes on the part that is a slider what a screen reader says. |
| `get parts(): [string, string]` | The number and its unit, as they are written. |
| `get stride(): number` | How far one arrow goes. |

## Helpers

`drag`, `pinch`, `hold` and `wheel` are the only things here that follow a hand. What is made
with them has the gestures of all the rest. They work on any element of the page, such as a plain
`div` that a framework made:

```js
import { drag, readout } from 'pro-ui/core';

const off = drag(row, {
  axis: 'x', swipe: 'y',
  start: () => { from = left; },
  move: (g) => { left = from + g.dx; readout.at(g, `${left} px`); draw(); },
  end: () => { readout.hide(); keep(left); },
  cancel: () => { readout.hide(); left = from; draw(); },
  click: () => choose(row), double: () => open(row),
});
```

- `off()` takes it off, which an effect or a ref in React returns. What is in the hand then
  goes on to its end, and so it does when the element is drawn anew or put in another place. Taken
  off the page, it is told with `end` where it had moved and with `cancel` where it had not.
- A press on a button inside is the drag's as well, and no `click` comes to that, unless `start` gives
  back `false`: `g.path` says what was pressed. So it is for a field, whose words would be marked
  while the element moves. A handler of React's own on the button is too late to stop the press.
- Two clicks are a double click only on the same part. On a plain element all of it is one part,
  and `data-grip` on something in it makes that one of its own.
- While something is moved the keys that work on it, such as the arrows and Delete, do nothing.
  Shift, ⌘, ⌥ and Escape are the hand's.
- What `swipe` leaves to the page, the style has to leave too: `touch-action: pan-y` beside
  `swipe: 'y'`, and `none` where it says nothing.
- `readout` is there once for the whole page. Any `{ x, y }` in the window will do for a place.

| Name | What it is |
| --- | --- |
| `named` | What a control is called: by its label, else by `aria-label`, else by the page's own `<label for>`. |
| `setHtml` | Puts markup in, where a page allows no `style` in it: write `data-css` instead. |
| `controlled` | Whether the app keeps the children of this element itself, by `data-pro-controlled` on it or around it. |
| `putIn` | A child that a hand moves or takes out. With `data-pro-controlled` it is back before `change` is told. |
| `takeOut` | Takes a child out, as `putIn` puts it in. |
| `drag` | A press that moves: a mouse, a pen or a finger, with ⇧ for finer, ⌘ past the stops and Escape to take it back. All in the library that is dragged is dragged with this. It takes any element, and gives back what takes it off again. `data-grip` on something in a plain element makes that a part with double clicks of its own. |
| `pinch` | Two fingers on a screen or on a trackpad, or ⌘ with the wheel. |
| `zoom` | `pinch` for what has a place under the fingers: `change(by, x, y, dx, dy)` for each step. |
| `hold` | A right click, or a finger held still. |
| `wheel` | Steps of a wheel, about three for a notch and parts of one on a trackpad, while the element has the focus. |
| `letGo` | Ends a drag inside this element, where it is. |
| `readout` | A number beside the hand, over everything, while something is moved that shows none of its own. |
| `sheet` | A stylesheet for a control of your own: `8u` is eight units, which are larger for a finger. |
| `followTextSize` | Lets `--pro-scale` follow the text size set on the iPhone or iPad. |
| `ProUndoStack` | Undo and redo for every element inside `root`. It tells `step` whenever it changed. |
| `ProKeys` | One table of the page's keys. |
| `pageKeys` | The keys of the page, one table for all of it: `pageKeys().add({ keys: "s", label: "Split", run })`. |
| `setKeys` | Another set of keys for the library's own commands, by their names: `{ split: 'mod+k' }`. What it does not name has its usual key; `own` is what the person changed on top. |
| `spell` | `mod+shift+d` as this machine writes it: ⇧⌘D, or Ctrl+Shift+D. |
| `help` | The help of the app: one book that the tip, the card, Help mode, the search and an agent read. |
| `carry` | Lets what is in `el` be carried to where its kind is taken. Without `data` that is what is marked `data-pro-drag="kind"`. |
| `dropZone` | Takes what is carried here, and files. `accepts` names the kinds: `device sound file:audio/*`. `over` says what will happen, or why not, and `place` does it. |
| `float` | What opens beside a thing and stays inside the window. |
| `onFrame` | Before each frame, while the element is in view. |
| `canvas` | A canvas as large as `host` and as sharp as the screen, which draws again when its size or the colours change. |
| `tint` | A colour as `color` takes it everywhere, as CSS: 1 to 8 are the eight of the scheme and go round, anything else is passed on. |
| `inkFor` | What is read best on such a colour, as CSS. |
| `inkOn` | Black or white, whichever is read better on this colour. |
| `readColour` | Any colour that CSS can write, as `#rrggbb` or `#rrggbbaa`, and null for what is none. |
| `contrast` | From 1 to 21, as WCAG counts it. Text reads at 4.5. |
| `peaks` | Reads what a wave is drawn from once, for `drawPeaks` or for an element that draws it often. |
| `drawPeaks` | Draws them from `from` to `to`, each from 0 to 1 of the whole. The highest under each column is drawn, so no click is lost. |
| `edgeScroll` | Scrolls while something is dragged near an edge: call `move` with where the pointer is, and `stop` at the end. |
| `roving` | The arrows, Home, End and typed letters for a list that is one stop of the Tab key. |
| `rank` | Finds as the palette does: best first, with what was found marked in `html`. |
| `rename` | A name that is written where it stands: Enter keeps it and Escape does not. |
| `registerIcons` | Adds icons by name, each the inside of an SVG of 16 by 16. |
| `icon` | The drawing as SVG. |
| `iconNames` | The names of all that are here. |
| `say` | A number as every control writes it, and what a person typed read back. |
| `read` | What a person typed, as a number: `1.2k`, `50%`, `1:30`, `L 20`, `1920/2`. `NaN` for what is none. |
| `timecode` | A time as `00:00:01:12`, by frames, and with `drop` as television counts them. |
| `esc` | Text that is safe to put in markup, for `setHtml`. |
| `names` | Every element that is here, by its name. |
| `timeOf` | Time as the timeline writes it. |
| `ticks` | The ticks of a ruler at a zoom, so that one of your own has the same: numbers at least `wide` points apart, ticks at least `small`. |
| `gridOf` | The grid that things are laid on: `off`, `auto`, `1/16`, `1/8T` or `0.5s`. `null` where there is none. |
| `eased` | How far a value is on its way from one key to the next, when the time is `x` of the way. |
| `noteName` | `C4` for 60. |
| `isBlack` | Whether a note is a black key. |
| `inScale` | Whether a scale has a note: by its name, or by its steps, such as `0,3,7`. |
| `beatsOf` | How many beats a note lasts: `1/8T`, `1/4D`. |
| `wave` | The height of the wave of `pro-lfo` after `turns` rounds, from −1 to 1, so that a sound follows what is drawn. |
| `response` | What the bands of an equalizer do to each frequency, in dB. |
| `transfer` | How loud it comes out of a compressor, an expander or a gate, in dB, for how loud it goes in. |
| `tips` | The help of the library on this page: the tips, the card while ⌥ is held, Help mode and Show me. `pro-ui/frame` turns it on  where there is a page. `tips(false)` turns all of it off, for an app that has a help of its own, `tips('only')` leaves the tips  alone, and `tips()` turns it on again. What a thing is called and why it is off is read aloud either way. |
| `keepOver` | Keeps an element of your own over all that opens: a help card, a message. It stands in the dialog that has the page to  itself, where it can be pressed, and is on top of a menu that opened after it. A press on it closes nothing. While no dialog  is open it stands in `home`, or in the body. Of two the one with the higher `order` is on top. What it gives takes the  element off the page. |
| `about` | All that the help knows of the first of these elements that it can explain, for a pane of your own. `event.composedPath()` is such a path. |

```ts
export function named(el: Element, or?: string): string;
export function setHtml<T extends Element | ShadowRoot>(box: T, html: string): T;
export function controlled(el: Element): boolean;
export function putIn(parent: Element, el: Element, before?: Element | null): void;
export function takeOut(el: Element): void;
export function drag(el: Element, on: Dragged): () => void;
export function pinch(el: Element, on: {
  start?(p: Pair): boolean | void; move?(p: Pair): void; end?(p: Pair): void; cancel?(p: Pair): void;
  /** How far outside the element a finger still counts, in pixels. */
  reach?: number;
}): () => void;
export function zoom(el: Element, change: (by: number, x: number, y: number, dx: number, dy: number) => void): () => void;
export function hold(el: Element, open: (x: number, y: number) => void): () => void;
export function wheel(el: Element, turn: (steps: number, fine: boolean) => void): () => void;
export function letGo(el: Element): void;
export const readout: {
  /** Says `text` over that place of the window: a gesture, or any `{ x, y }`. `over` is how high what is in the hand reaches, so that it is not covered. */
  at(where: { x: number; y: number; touch?: boolean; speed?: string; path?: EventTarget[] }, text: string, over?: number): void;
  /** Takes it away. */
  hide(): void;
  /** Where it is now, or null. */
  readonly rect: DOMRect | null;
};
export function sheet(css: string): CSSStyleSheet | null;
export function followTextSize(root?: HTMLElement, least?: number, most?: number): void;
export class ProUndoStack extends EventTarget {
  constructor(root?: Document | Element, options?: { limit?: number; keys?: boolean; taps?: boolean });
  push(step: { label: string; who?: string; at?: number; undo(): void; redo(): void }): void;
  undo(): boolean; redo(): boolean;
  /** What changes while `fn` runs is one step. */
  group<T>(label: string, fn: () => T | Promise<T>): Promise<T>;
  /** Every step, the undone ones too, and how many of them are done. */
  readonly steps: { label: string; who: string; at: number }[]; readonly here: number;
  goTo(step: number | object): void;
  /** How many of the first it has forgotten, since it keeps no more than `limit`. */
  readonly dropped: number;
  /** Call it after a save. `clean` then says whether anything changed since. */
  mark(): void; readonly clean: boolean;
  readonly canUndo: string | null; readonly canRedo: string | null;
  /** It hears nothing from here on, and its keys are free. */
  end(): void;
}
export class ProKeys {
  constructor(root?: Document | Element);
  add(entry: KeyEntry): () => void;
  /** On while the key is held, or from one tap to the next: a tool that is lent. */
  lend(entry: Omit<KeyEntry, 'run'> & { on(): void; off(): void }): () => void;
  list(): { group: string; label: string; keys: string; off: boolean }[];
}
export function pageKeys(): ProKeys;
export function setKeys(keys?: Record<string, string>, own?: Record<string, string>): void;
export function spell(keys: string, mac?: boolean): string;
export const help: {
  /** A later book wins field by field and part by part. What comes back takes the book out again. */
  add(book: Record<string, HelpEntry>): () => void;
  get(id: string): HelpFound | null;
  all(): HelpFound[];
  /** Best first, or nothing. */
  find(text: string, limit?: number): HelpFound[];
  /** Opens what a thing is in, rings it and says what it is. It presses nothing. Where it is not `shown`, `first` is what to do for it. */
  show(target: string | Element, text?: string): Promise<HelpFound & { shown: boolean } | null>;
  /** Opens How do I…? */
  ask(text?: string): void;
  /** Counts as tried what the page cannot see. */
  used(id: string): void;
  unused(limit?: number): HelpFound[];
  forget(): void;
  /** What lacks a label, a sentence, an entry or words of its own, and the words that break the rules. */
  check(root?: Element): { el?: Element; id?: string; lacks?: 'label' | 'sentence' | 'entry' | 'words'; breaks?: string; text?: string }[];
  picture(word: string, how: { draw(): string; says?: string }): void;
};
export function carry(el: Element, how?: { data?(g: Gesture): Carried | null; start?(d: Carried): void; end?(d: Carried, how: 'placed' | 'back'): void; swipe?: 'x' | 'y' | 'both' | null; for?: ProElement }): void;
export function dropZone(el: Element, how: { accepts?: string; over?(d: Carried): { text?: string | null; refused?: string } | void; leave?(d: Partial<Carried>): void; place?(d: Carried): object | void }): () => void;
export function float(host: Element, how?: { side?: 'below' | 'above' | 'right' | 'left'; align?: 'start' | 'middle' | 'end'; gap?: number; role?: string; label?: string; focus?: 'self' | 'first' | 'none'; className?: string; onclose?(how: How): void }): Floating;
export function onFrame(el: Element, fn: (now: number, passed: number) => void): () => void;
export function canvas(host: Element, how: { draw(ctx: CanvasRenderingContext2D, d: Drawing): void; live?: boolean }): { el: HTMLCanvasElement; redraw(): void; recolour(): void; live(on: boolean): void };
export function tint(color: string | number): string;
export function inkFor(color: string | number): string;
export function inkOn(colour: string): '#000000' | '#ffffff';
export function readColour(colour: string): string | null;
export function contrast(a: string | number[], b: string | number[]): number;
export function peaks(data: PeaksOf | null): Peaks | null;
export function drawPeaks(ctx: CanvasRenderingContext2D, p: Peaks | null, how: { from?: number; to?: number; x?: number; y?: number; w: number; h: number; gain?: number | ((at: number) => number); look?: 'fill' | 'bars' | 'line'; gap?: number }): void;
export function edgeScroll(scroller: Element, how?: { axis?: 'x' | 'y' | 'both'; inset?: { left?: number; top?: number }; moved?(dx: number, dy: number): void }): { move(x: number, y: number): void; stop(): void };
export function roving(host: Element, how: { items(): HTMLElement[]; down?: boolean; across?: boolean; columns?(): number; wrap?: boolean; type?: boolean; go?(el: HTMLElement, e: Event): void; text?(el: HTMLElement): string; list?: Element }): { sync(): void; to(i: number, e?: Event): void; at: number };
export function rank<T>(items: T[], words: string, text?: (item: T) => string, more?: (item: T) => string): { item: T; score: number; html: string }[];
export function rename(host: Element, box: Element, how: { value: string; max?: number; prop?: string; keep?(to: string): void }): HTMLInputElement | undefined;
export function registerIcons(icons: Record<string, string>): void;
export function icon(name: string): string;
export function iconNames(): string[];
export function say(value: number, how?: Written): string;
export function read(text: string, how?: Written): number;
export function timecode(seconds: number, fps?: number, drop?: boolean): string;
export function esc(text: unknown): string;
export const names: Record<string, typeof ProElement>;
export function timeOf(how?: TimeHow): Times;
export function ticks(how: TimeHow & { zoom: number; from?: number; to: number; T?: Times; wide?: number; small?: number }): { t: number; big: boolean; text: string; bar?: boolean }[];
export function gridOf(times: Times, how: { grid?: string; zoom: number; swing?: number }): { size(time?: number): number; lines(from: number, to: number): { t: number; bar?: boolean }[]; near(time: number): number | null; cell(time: number): [number, number] } | null;
export function eased(ease: string, x: number): number;
export function noteName(note: number): string;
export function isBlack(note: number): boolean;
export function inScale(note: number, scale: string, root?: number): boolean;
export function beatsOf(note: string): number;
export function wave(shape: string, turns: number, points?: string): number;
export function response(bands: Partial<EqBand>[] | ProBand[], frequencies: ArrayLike<number>, rate?: number): number[];
export function transfer(level: number, how: { threshold: number; ratio: number; knee?: number; makeup?: number; kind?: 'compress' | 'expand' | 'gate' }): number;
export function tips(how?: boolean | 'only'): void;
export function keepOver(el: HTMLElement, how?: { home?: () => Element; order?: number }): () => void;
export function about(path: EventTarget[]): { el: Element; id: string; label: string; what: string; why: string; value: string; keys: string; picture: string; gestures(finger?: boolean): [string, string][] } | null;
```

## What they hold and tell

The names of types that the tables of the elements use.

```ts
/** An event that `E` names, as `addEventListener` gives it: `{ change: { from: number } }`. */
export type Told<E> = Omit<HTMLElementEventMap, keyof E> & { [K in keyof E]: CustomEvent<E[K]> };
/** Two ends of a range. */
export interface Range { low: number; high: number }
/** A place in a field. With `round` also `angle` and `distance`. */
export interface Point { x: number; y: number; angle?: number; distance?: number }
export interface Place { x: number; y: number; w: number; h: number }
/** Levels in dB, and with `loudness` in LUFS. */
export interface Levels { level: number; rms: number; right: number; rightRms: number; reduction: number; loudness: number; integrated: number; truePeak: number }
/** What `ProDialog.ask` asks. */
export interface Question { heading: string; text?: string; yes?: string; no?: string; danger?: boolean }
/** What of a line was changed. */
export interface LineTold { shown?: boolean; star?: boolean; label?: string; on?: boolean }
/** The values in their order, or in a tree where each stands. */
export type Arrangement = string[] | { value: string; parent: string | null; index: number }[];
/** The loop of a timeline, in seconds. */
export interface Looped { loop: boolean; loopStart: number | null; loopEnd: number | null }
/** What is seen of a timeline, in points: how wide the heads of the lanes are, and how wide and high what is beside and under them is. */
export interface TimelineView { head: number; wide: number; tall: number }
/** What the brush of a timeline paints. */
export interface Brush { label?: string; color?: string; length?: number; kind?: string; look?: string; rowSpan?: number; [more: string]: unknown }
/** What a timeline asks for. `time` is where, and `start` and `end` the stretch it is about. */
export interface Edit {
  do: 'add' | 'split' | 'duplicate' | 'erase' | 'crop' | 'close' | 'transition'; time: number; clips: ProClip[]; lanes: ProLane[]; lane?: ProLane; start?: number; end?: number;
  /** For `add`: what the brush has, on which row, and what it paints over. */
  brush?: Brush | null; row?: number; over?: ProClip[];
  /** For `duplicate`: where each copy goes, in the order of `clips`. */
  times?: number[]; rows?: number[];
  /** For `erase`: by the steps of the grid, and closing up what comes after. */
  steps?: boolean; close?: boolean;
}
export interface Band { start: number; end: number; value?: number; sure?: boolean | null; label?: string; text?: string; color?: string | number; off?: boolean }
export interface Fault { start: number; end: number; text: string; kind?: 'danger' | string; amount?: string }
export interface Playhead { time: number; level?: number; color?: string | number }
/** A short fact on a clip. */
export interface Tag { text?: string; icon?: string; tone?: 'warn' | 'danger' | 'good'; tip?: string }
/** A key of automation. */
export interface Key { time: number; value: number; ease?: string }
export interface KeyBand { low: number; high: number; label?: string; color?: string | number }
export type Paint = (ctx: CanvasRenderingContext2D, how: Drawing & { values: Record<string, any> }) => void;
export interface PadPlace { value: string; row?: number; column?: number }
export interface Lfo { shape: string; rate: number; depth: number; phase: number; sync: string; points: string }
/** What a modulator moves, by its name, and how far, in percent. */
export interface Link { target: string; depth: number }
/** A note, in beats. */
export interface Note { start: number; length: number; pitch: number; velocity?: number; muted?: boolean; selected?: boolean }
export interface Binding { name: string; source: string; min?: number; max?: number }
export interface EqBand { type: string; freq: number; gain: number; q: number; on: boolean }
export interface Dynamics { threshold: number; ratio: number; knee: number; makeup: number }
/** Times in seconds, `sustain` from 0 to 1 and the bends from −1 to 1. */
export interface Envelope { attack: number; hold: number; decay: number; sustain: number; release: number; curveA: number; curveD: number; curveR: number }
export interface Pen { color?: string; width?: number; opacity?: number; edge?: boolean }
/** What was drawn on a picture, in percent of it. `svg` is the stroke as a shape, for its `viewBox`. */
export interface Drawn {
  tool: string; points: number[][]; x: number; y: number; w: number; h: number; color: string; width: number; opacity?: number; svg?: string; viewBox?: string; text?: string;
  /** The attributes for a `pro-box` that is drawn the same. */
  mark?: Record<string, string | number | boolean>;
}
export interface WaveValue { start: number | null; end: number | null; fadeIn: number | null; fadeOut: number | null; gain: number | null; loopStart: number | null; loopEnd: number | null; points: string }
export interface Word { id?: string | number; text: string; start: number; end: number; speaker?: string; state?: string; note?: string; color?: string | number }
/** A rest among marked words. */
export interface Pause { pause: true; start: number; end: number; after: string | number }
/** The app's own words for a time. `steps` are the seconds that may stand between two labels. */
export type TimeWords = ((seconds: number, step?: number) => string) & { steps?: number[] };
/** What a thing to choose can have. `value` is its id and `label` what a person reads. */
export interface Choice {
  value: string; label?: string; group?: string; note?: string; detail?: string; icon?: string; picture?: string; color?: string | number;
  keywords?: string; star?: boolean; disabled?: boolean; why?: string; removable?: boolean; tools?: { value: string; label: string; icon: string; keys?: string }[];
}
export interface Gesture {
  event: PointerEvent;
  /** Every element under the press, from the innermost out, shadow roots too. */
  path: EventTarget[];
  /** How far since the press, with `fine` counted in. */
  dx: number; dy: number;
  /** How far since the last movement. */
  stepX: number; stepY: number;
  x: number; y: number; x0: number; y0: number;
  moved: boolean; fine: boolean; free: boolean; touch: boolean;
  /** ⌥ is held: what is moved stays, and a copy goes along. */
  copy: boolean;
  /** A finger that lay still first, and so has taken hold. */
  held: boolean;
  /** What to say while a finger pulled away from the line goes slower. */
  speed: string;
  /** This finger only holds something down, and the next one is free to drag. */
  aside(): void;
}
export interface Dragged {
  start?(g: Gesture): boolean | void; move?(g: Gesture): void; end?(g: Gesture): void;
  cancel?(g: Gesture): void; click?(g: Gesture): void; double?(g: Gesture): void;
  /** A finger that lies still has taken hold. */
  taken?(g: Gesture): void;
  /** Whose `grab` and `release` are told around it: `this`, in an element. */
  for?: ProElement;
  /** An ⌥ click is a double click. `() => false` where ⌥ means something else. */
  option?(g: Gesture): boolean;
  slop?: number; button?: number;
  /** The only way it moves: a finger pulled the other way makes it finer. */
  axis?: 'x' | 'y';
  /** What a finger that has not held still leaves to the page to scroll. */
  swipe?: 'x' | 'y' | 'both' | null | ((g: Gesture) => 'x' | 'y' | 'both' | null);
}
/** Two fingers, or a trackpad: `step…` since the last movement, the rest since the start. */
export interface Pair {
  scale: number; turn: number; dx: number; dy: number;
  stepScale: number; stepTurn: number; stepX: number; stepY: number;
  x: number; y: number; x0: number; y0: number; path: EventTarget[];
}
export interface KeyEntry {
  /** `mod+shift+d`, or `⇧⌘D`. Several are parted by a comma. */
  keys: string; label?: string; group?: string;
  run(e: KeyboardEvent): void; when?(): boolean;
  /** A key held down acts once. True unless said. */
  once?: boolean;
  /** Also while something is typed. `'still'` is only in a field that holds what it held when it got the focus. */
  inText?: boolean | 'still';
}
/** What an app writes of a thing. docs/help.md says how. */
export interface HelpEntry {
  /** What a person reads, as it stands on the control. */
  label?: string; how?: string;
  /** `s`, `mod+z`, or `{split}` for the keys that the command of that name has now. */
  keys?: string;
  after?: string; first?: string; where?: string; words?: string[] | string; picture?: string;
  parts?: Record<string, HelpEntry>;
  /** Brings it on the page, where the library cannot open what it is in. */
  open?(): unknown;
}
export interface HelpFound { id: string; part: string; label: string; how: string; keys: string; after: string; first: string; where: string; words: string[]; picture: string }
/** What is carried from one element to another. */
export interface Carried { kind: string; items: unknown[]; text: string; icon?: string; from?: Element; files?: File[]; x?: number; y?: number; copy?: boolean; free?: boolean; pasted?: boolean; [key: string]: unknown }
/** How something closed: `escape`, `outside` for a press beside it and all else that took it away, `button` for its own or the app's `close()`, `picked` for a choice in it. */
export type How = 'escape' | 'outside' | 'button' | 'picked';
/**
 * What a dialog, popover, picker, palette, sheet of keys, menu, drawer or notice tells once it is closed. It does not
 * bubble, so a list inside a dialog does not speak for the dialog. `value` is what `close(value)` was given, or what was picked.
 */
export type Closed = CustomEvent<{ how: How; value: string | null }>;
/**
 * What a person changed, once, when it is done. Without `prop` both are the element's value, as `input` calls it.
 * With it both are `{ [prop]: value }`, and what changed along with it stands there too: `Object.assign(el, from)` is undone.
 */
export type Changed<T = any> = CustomEvent<{ from: T; to: T; prop?: string; how?: string }>;
/** `choose`: what is chosen now among others, the last one and all of them, by their ids. */
export type Chosen<T = any> = CustomEvent<{ value: T | null; values: T[] }>;
/** All of those open with `show()` or `open = true`, close with `close()` or `open = false`, and say by `open` which it is. */
export interface Opens { open: boolean; show(): void; close(value?: string | null): void }
export interface Floating {
  el: HTMLDivElement; readonly open: boolean;
  show(at: Element | DOMRect | { x: number; y: number }, how?: { over?(el: Element, at: DOMRect): { x: number; y: number } }): void;
  toggle(at: Element | DOMRect | { x: number; y: number }): void;
  place(): void; close(how?: How): void;
}
/** What `draw` is given: the size in pixels, the time, and the colours of the scheme by name, `colour("accent")`. The second is for where nobody set the first. */
export interface Drawing { w: number; h: number; now: number; colour(name: string, or?: string): string }
export interface Peaks { min: ArrayLike<number> | null; max: ArrayLike<number>; mean?: ArrayLike<number> | null; rate: number | null }
/** What a wave is drawn from: numbers from 0 to 1, lowest and highest, or a text of them, `0,.2,.6`. */
export type PeaksOf = string | ArrayLike<number> | Partial<Peaks>;
/** How a number is written: the attributes of the same names say what each does. */
export interface Written {
  min?: number; max?: number; step?: number; unit?: string; signed?: boolean; floor?: string; digits?: number | null; whole?: boolean;
  fps?: number; drop?: boolean; panRange?: number; tempo?: number; meter?: string;
}
/** How a time is counted and written. An element makes one from its own attributes. */
export interface TimeHow { units?: 'timecode' | 'clock' | 'seconds' | 'bars'; fps?: number; tempo?: number; meter?: string; offset?: number; tempos?: { time: number; tempo?: number; meter?: string }[]; format?: TimeWords | null }
export interface Times {
  readonly units: string; readonly fps: number; readonly bars: boolean;
  /** The least there is between two places. */
  readonly least: number;
  /** A time on a whole frame. */
  frame(time: number): number;
  /** A place: `00:00:01:12`, `1:05.20` or `3.2.1`. */
  write(time: number): string;
  /** A length: `12.4 s`, `2 bars`. */
  long(length: number, at?: number): string;
  /** What a person typed: `1:30`, `+2`, `−10f`, `5.3`. A sign goes on from `now`. */
  read(text: string, now?: number): number;
}
```

## Commands

What the library itself does by a key has a name. `setKeys({ split: 'mod+k' })` gives another
key, and the tips, the menus and the sheet of keys say it. What it does not name keeps its own.

| Command | Name | Keys | While this has the focus |
| --- | --- | --- | --- |
| `copy` | Copy | ⌘C | `pro-timeline` and `pro-stage` |
| `cut` | Cut | ⌘X | `pro-timeline` and `pro-stage` |
| `paste` | Paste | ⌘V | `pro-timeline` and `pro-stage` |
| `duplicate` | Duplicate | ⌘D | `pro-timeline` and `pro-stage` |
| `remove` | Remove | ⌫, ⌦ | `pro-timeline` and `pro-stage` |
| `zoom-in` | Zoom in | + | `pro-timeline` and `pro-stage` |
| `zoom-out` | Zoom out | - | `pro-timeline` and `pro-stage` |
| `split` | Split at the playhead | S | `pro-timeline` |
| `join` | Join | ⌘J | `pro-timeline` |
| `mute` | Mute | M | `pro-timeline` |
| `mark` | Set a mark | ⇧M | `pro-timeline` |
| `transition` | Transition on the cut | ⇧T | `pro-timeline` |
| `close` | Remove and close up | ⇧⌫, ⇧⌦ | `pro-timeline` |
| `choose-all` | Choose all | ⌘A | `pro-timeline` |
| `choose-none` | Choose none | ⇧⌘A | `pro-timeline` |
| `range-in` | Range starts here | I | `pro-timeline` |
| `range-out` | Range ends here | O | `pro-timeline` |
| `to-range-in` | To the start of the range | ⇧I | `pro-timeline` |
| `to-range-out` | To the end of the range | ⇧O | `pro-timeline` |
| `range-clear` | No range | ⌥X | `pro-timeline` |
| `trim-in` | Start of the clip to the playhead | [ | `pro-timeline` |
| `trim-out` | End of the clip to the playhead | ] | `pro-timeline` |
| `take-before` | Take before | ⌥[ | `pro-timeline` |
| `take-after` | Next take | ⌥] | `pro-timeline` |
| `zoom-all` | All of it | 0 | `pro-timeline` |
| `lanes-taller` | Lanes taller | ⌥+ | `pro-timeline` |
| `lanes-lower` | Lanes lower | ⌥- | `pro-timeline` |
| `lane-fold` | Fold the lane | ⇧F | `pro-timeline` |
| `to-front` | To the front | ⇧] | `pro-stage` |
| `forward` | Forward | ] | `pro-stage` |
| `to-back` | To the back | ⇧[ | `pro-stage` |
| `backward` | Backward | [ | `pro-stage` |
| `picture-fit` | All of the picture | ⇧1 | `pro-stage` |
| `picture-chosen` | What is chosen | ⇧2 | `pro-stage` |
| `picture-full` | Full size | 0 | `pro-stage` |
| `play` | Play or pause | Space | the page |
| `play-start` | Play from the start mark | ⇧Space | the page |
| `to-start` | To the start | ↖ | the page |
| `faster` | Forward, again is faster | L | the page |
| `back` | Back, again is faster | J | the page |
| `stop` | Stop | K | the page |
| `record` | Record | R | the page |
