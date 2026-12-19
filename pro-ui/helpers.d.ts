// What a control is made with, what the elements hold and what they tell. types.mjs puts it at
// the head of the types of the library, and api.mjs uses the names of what stands here.

/** What a control is called: by its label, else by `aria-label`, else by the page's own `<label for>`. */
export function named(el: Element, or?: string): string;
/** Puts markup in, where a page allows no `style` in it: write `data-css` instead. */
export function setHtml<T extends Element | ShadowRoot>(box: T, html: string): T;
/** Whether the app keeps the children of this element itself, by `data-pro-controlled` on it or around it. */
export function controlled(el: Element): boolean;
/** A child that a hand moves or takes out. With `data-pro-controlled` it is back before `change` is told. */
export function putIn(parent: Element, el: Element, before?: Element | null): void;
/** Takes a child out, as `putIn` puts it in. */
export function takeOut(el: Element): void;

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
/** A press that moves: a mouse, a pen or a finger, with ⇧ for finer, ⌘ past the stops and Escape to take it back. All in the library that is dragged is dragged with this. It takes any element, and gives back what takes it off again. `data-grip` on something in a plain element makes that a part with double clicks of its own. */
export function drag(el: Element, on: Dragged): () => void;

/** Two fingers, or a trackpad: `step…` since the last movement, the rest since the start. */
export interface Pair {
  scale: number; turn: number; dx: number; dy: number;
  stepScale: number; stepTurn: number; stepX: number; stepY: number;
  x: number; y: number; x0: number; y0: number; path: EventTarget[];
}
/** Two fingers on a screen or on a trackpad, or ⌘ with the wheel. */
export function pinch(el: Element, on: {
  start?(p: Pair): boolean | void; move?(p: Pair): void; end?(p: Pair): void; cancel?(p: Pair): void;
  /** How far outside the element a finger still counts, in pixels. */
  reach?: number;
}): () => void;
/** `pinch` for what has a place under the fingers: `change(by, x, y, dx, dy)` for each step. */
export function zoom(el: Element, change: (by: number, x: number, y: number, dx: number, dy: number) => void): () => void;
/** A right click, or a finger held still. */
export function hold(el: Element, open: (x: number, y: number) => void): () => void;
/** Steps of a wheel, about three for a notch and parts of one on a trackpad, while the element has the focus. */
export function wheel(el: Element, turn: (steps: number, fine: boolean) => void): () => void;
/** Ends a drag inside this element, where it is. */
export function letGo(el: Element): void;
/** A number beside the hand, over everything, while something is moved that shows none of its own. */
export const readout: {
  /** Says `text` over that place of the window: a gesture, or any `{ x, y }`. `over` is how high what is in the hand reaches, so that it is not covered. */
  at(where: { x: number; y: number; touch?: boolean; speed?: string; path?: EventTarget[] }, text: string, over?: number): void;
  /** Takes it away. */
  hide(): void;
  /** Where it is now, or null. */
  readonly rect: DOMRect | null;
};

/** A stylesheet for a control of your own: `8u` is eight units, which are larger for a finger. */
export function sheet(css: string): CSSStyleSheet | null;
/** Lets `--pro-scale` follow the text size set on the iPhone or iPad. */
export function followTextSize(root?: HTMLElement, least?: number, most?: number): void;

/** Undo and redo for every element inside `root`. It tells `step` whenever it changed. */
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

export interface KeyEntry {
  /** `mod+shift+d`, or `⇧⌘D`. Several are parted by a comma. */
  keys: string; label?: string; group?: string;
  run(e: KeyboardEvent): void; when?(): boolean;
  /** A key held down acts once. True unless said. */
  once?: boolean;
  /** Also while something is typed. `'still'` is only in a field that holds what it held when it got the focus. */
  inText?: boolean | 'still';
}
/** One table of the page's keys. */
export class ProKeys {
  constructor(root?: Document | Element);
  add(entry: KeyEntry): () => void;
  /** On while the key is held, or from one tap to the next: a tool that is lent. */
  lend(entry: Omit<KeyEntry, 'run'> & { on(): void; off(): void }): () => void;
  list(): { group: string; label: string; keys: string; off: boolean }[];
}
/** The keys of the page, one table for all of it: `pageKeys().add({ keys: "s", label: "Split", run })`. */
export function pageKeys(): ProKeys;
/** Another set of keys for the library's own commands, by their names: `{ split: 'mod+k' }`. What it does not name has its usual key; `own` is what the person changed on top. */
export function setKeys(keys?: Record<string, string>, own?: Record<string, string>): void;
/** `mod+shift+d` as this machine writes it: ⇧⌘D, or Ctrl+Shift+D. */
export function spell(keys: string, mac?: boolean): string;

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
/** The help of the app: one book that the tip, the card, Help mode, the search and an agent read. */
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

/** What is carried from one element to another. */
export interface Carried { kind: string; items: unknown[]; text: string; icon?: string; from?: Element; files?: File[]; x?: number; y?: number; copy?: boolean; free?: boolean; pasted?: boolean; [key: string]: unknown }
/** Lets what is in `el` be carried to where its kind is taken. Without `data` that is what is marked `data-pro-drag="kind"`. */
export function carry(el: Element, how?: { data?(g: Gesture): Carried | null; start?(d: Carried): void; end?(d: Carried, how: 'placed' | 'back'): void; swipe?: 'x' | 'y' | 'both' | null; for?: ProElement }): void;
/** Takes what is carried here, and files. `accepts` names the kinds: `device sound file:audio/*`. `over` says what will happen, or why not, and `place` does it. */
export function dropZone(el: Element, how: { accepts?: string; over?(d: Carried): { text?: string | null; refused?: string } | void; leave?(d: Partial<Carried>): void; place?(d: Carried): object | void }): () => void;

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
/** What opens beside a thing and stays inside the window. */
export function float(host: Element, how?: { side?: 'below' | 'above' | 'right' | 'left'; align?: 'start' | 'middle' | 'end'; gap?: number; role?: string; label?: string; focus?: 'self' | 'first' | 'none'; className?: string; onclose?(how: How): void }): Floating;

/** Before each frame, while the element is in view. */
export function onFrame(el: Element, fn: (now: number, passed: number) => void): () => void;
/** What `draw` is given: the size in pixels, the time, and the colours of the scheme by name, `colour("accent")`. The second is for where nobody set the first. */
export interface Drawing { w: number; h: number; now: number; colour(name: string, or?: string): string }
/** A canvas as large as `host` and as sharp as the screen, which draws again when its size or the colours change. */
export function canvas(host: Element, how: { draw(ctx: CanvasRenderingContext2D, d: Drawing): void; live?: boolean }): { el: HTMLCanvasElement; redraw(): void; recolour(): void; live(on: boolean): void };
/** A colour as `color` takes it everywhere, as CSS: 1 to 8 are the eight of the scheme and go round, anything else is passed on. */
export function tint(color: string | number): string;
/** What is read best on such a colour, as CSS. */
export function inkFor(color: string | number): string;
/** Black or white, whichever is read better on this colour. */
export function inkOn(colour: string): '#000000' | '#ffffff';
/** Any colour that CSS can write, as `#rrggbb` or `#rrggbbaa`, and null for what is none. */
export function readColour(colour: string): string | null;
/** From 1 to 21, as WCAG counts it. Text reads at 4.5. */
export function contrast(a: string | number[], b: string | number[]): number;
export interface Peaks { min: ArrayLike<number> | null; max: ArrayLike<number>; mean?: ArrayLike<number> | null; rate: number | null }
/** What a wave is drawn from: numbers from 0 to 1, lowest and highest, or a text of them, `0,.2,.6`. */
export type PeaksOf = string | ArrayLike<number> | Partial<Peaks>;
/** Reads what a wave is drawn from once, for `drawPeaks` or for an element that draws it often. */
export function peaks(data: PeaksOf | null): Peaks | null;
/** Draws them from `from` to `to`, each from 0 to 1 of the whole. The highest under each column is drawn, so no click is lost. */
export function drawPeaks(ctx: CanvasRenderingContext2D, p: Peaks | null, how: { from?: number; to?: number; x?: number; y?: number; w: number; h: number; gain?: number | ((at: number) => number); look?: 'fill' | 'bars' | 'line'; gap?: number }): void;
/** Scrolls while something is dragged near an edge: call `move` with where the pointer is, and `stop` at the end. */
export function edgeScroll(scroller: Element, how?: { axis?: 'x' | 'y' | 'both'; inset?: { left?: number; top?: number }; moved?(dx: number, dy: number): void }): { move(x: number, y: number): void; stop(): void };
/** The arrows, Home, End and typed letters for a list that is one stop of the Tab key. */
export function roving(host: Element, how: { items(): HTMLElement[]; down?: boolean; across?: boolean; columns?(): number; wrap?: boolean; type?: boolean; go?(el: HTMLElement, e: Event): void; text?(el: HTMLElement): string; list?: Element }): { sync(): void; to(i: number, e?: Event): void; at: number };
/** Finds as the palette does: best first, with what was found marked in `html`. */
export function rank<T>(items: T[], words: string, text?: (item: T) => string, more?: (item: T) => string): { item: T; score: number; html: string }[];
/** A name that is written where it stands: Enter keeps it and Escape does not. */
export function rename(host: Element, box: Element, how: { value: string; max?: number; prop?: string; keep?(to: string): void }): HTMLInputElement | undefined;

/** Adds icons by name, each the inside of an SVG of 16 by 16. */
export function registerIcons(icons: Record<string, string>): void;
/** The drawing as SVG. */
export function icon(name: string): string;
/** The names of all that are here. */
export function iconNames(): string[];
/** How a number is written: the attributes of the same names say what each does. */
export interface Written {
  min?: number; max?: number; step?: number; unit?: string; signed?: boolean; floor?: string; digits?: number | null; whole?: boolean;
  fps?: number; drop?: boolean; panRange?: number; tempo?: number; meter?: string;
}
/** A number as every control writes it, and what a person typed read back. */
export function say(value: number, how?: Written): string;
/** What a person typed, as a number: `1.2k`, `50%`, `1:30`, `L 20`, `1920/2`. `NaN` for what is none. */
export function read(text: string, how?: Written): number;
/** A time as `00:00:01:12`, by frames, and with `drop` as television counts them. */
export function timecode(seconds: number, fps?: number, drop?: boolean): string;
/** Text that is safe to put in markup, for `setHtml`. */
export function esc(text: unknown): string;
/** Every element that is here, by its name. */
export const names: Record<string, typeof ProElement>;

// Time.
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
/** Time as the timeline writes it. */
export function timeOf(how?: TimeHow): Times;
/** The ticks of a ruler at a zoom, so that one of your own has the same: numbers at least `wide` points apart, ticks at least `small`. */
export function ticks(how: TimeHow & { zoom: number; from?: number; to: number; T?: Times; wide?: number; small?: number }): { t: number; big: boolean; text: string; bar?: boolean }[];
/** The grid that things are laid on: `off`, `auto`, `1/16`, `1/8T` or `0.5s`. `null` where there is none. */
export function gridOf(times: Times, how: { grid?: string; zoom: number; swing?: number }): { size(time?: number): number; lines(from: number, to: number): { t: number; bar?: boolean }[]; near(time: number): number | null; cell(time: number): [number, number] } | null;
/** How far a value is on its way from one key to the next, when the time is `x` of the way. */
export function eased(ease: string, x: number): number;

// Music.
/** `C4` for 60. */
export function noteName(note: number): string;
/** Whether a note is a black key. */
export function isBlack(note: number): boolean;
/** Whether a scale has a note: by its name, or by its steps, such as `0,3,7`. */
export function inScale(note: number, scale: string, root?: number): boolean;
/** How many beats a note lasts: `1/8T`, `1/4D`. */
export function beatsOf(note: string): number;
/** The height of the wave of `pro-lfo` after `turns` rounds, from −1 to 1, so that a sound follows what is drawn. */
export function wave(shape: string, turns: number, points?: string): number;
/** What the bands of an equalizer do to each frequency, in dB. */
export function response(bands: Partial<EqBand>[] | ProBand[], frequencies: ArrayLike<number>, rate?: number): number[];
/** How loud it comes out of a compressor, an expander or a gate, in dB, for how loud it goes in. */
export function transfer(level: number, how: { threshold: number; ratio: number; knee?: number; makeup?: number; kind?: 'compress' | 'expand' | 'gate' }): number;

// The frame.
/**
 * The help of the library on this page: the tips, the card while ⌥ is held, Help mode and Show me. `pro-ui/frame` turns it on
 * where there is a page. `tips(false)` turns all of it off, for an app that has a help of its own, `tips('only')` leaves the tips
 * alone, and `tips()` turns it on again. What a thing is called and why it is off is read aloud either way.
 */
export function tips(how?: boolean | 'only'): void;
/**
 * Keeps an element of your own over all that opens: a help card, a message. It stands in the dialog that has the page to
 * itself, where it can be pressed, and is on top of a menu that opened after it. A press on it closes nothing. While no dialog
 * is open it stands in `home`, or in the body. Of two the one with the higher `order` is on top. What it gives takes the
 * element off the page.
 */
export function keepOver(el: HTMLElement, how?: { home?: () => Element; order?: number }): () => void;
/** All that the help knows of the first of these elements that it can explain, for a pane of your own. `event.composedPath()` is such a path. */
export function about(path: EventTarget[]): { el: Element; id: string; label: string; what: string; why: string; value: string; keys: string; picture: string; gestures(finger?: boolean): [string, string][] } | null;
