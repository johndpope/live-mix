// What an element cannot say of itself, said once: which words an attribute takes, what is an
// array or a function, what a method is for, what an event tells, and a small example. The
// types and the pages of docs/elements are made from this and from the elements themselves
// (`static props`, `static says`, `static help`), and test/api.test.mjs compares it with them.
//
// attributes   name: 'What it does', or name: ['words', 'What it does'], where the words are
//              'a | b'        one of these,
//              'a | b | …'    one of these or another,
//              'of: a b c'    some of these, parted by spaces,
//              '= T'          the type in TypeScript of the property. The attribute is a text.
//              Empty is one more where the element begins empty. What `shared` has for a
//              name need not be said again.
// properties   What fits in no attribute: name: ['type', 'What it holds'].
// methods      'name(what: type): type': 'What it does'.
// events       name: ['{ detail }', 'When'], or name: '{ detail }' where `shared` says when.
//              `null` is an event with no detail.
// slots        name: 'What stands there'. The one with no name is `default`.
// on           What an element reads from the things in it: { option: { 'data-icon': '…' } }.
// inside       Members that an app does not need, and `slot-x` for a slot that the element fills
//              itself. A new member stands in one of these lists.

// One word says one thing on every element, so what it says stands here once.
export const shared = {
  attributes: {
    label: 'What a person reads, and its name for a screen reader.', name: 'What a form sends it under.', value: 'What it holds.',
    disabled: 'It is off.', why: 'Why it is off. It is then still reached by Tab, and says so. A knob, a fader, a slider and a mixer strip show it in the place of their number where it fits, so keep it to a few words.', mixed: 'It stands for several things that differ.',
    min: 'The least it can be.', max: 'The most it can be.', step: 'How far one step goes.', default: 'Where a double click puts it back.',
    unit: 'What stands behind the number.', digits: 'So many digits behind the point.', signed: 'Writes a plus too.', whole: 'Only whole steps, also with Shift.',
    icon: 'A drawing, by its name: `iconNames()` lists them.', picture: 'The address of a small picture.', color: '1 to 8 of the scheme, or any CSS colour.',
    note: 'A few words beside the label.', detail: 'A line under the label.', count: 'How many there are of it.', keys: 'Keys that press it, such as `mod+s`. With `data-pro-keys="shown"` on it, or around it up to the whole page, they are drawn and press nothing.',
    busy: 'It works on something. A text says what: `busy="Reading the disk"`.', missing: 'What it is about is not there. A text says so in words of your own.', failed: 'What went wrong with what was asked for.', wrong: 'What is wrong with the value.',
    open: 'It is unfolded, or shown.', on: 'It is switched on.', selected: 'It is chosen among others.', locked: 'It stays as it is.', readonly: 'It is read and not changed.',
    heading: 'What stands at the head of it.', size: 'How large it is drawn, in points.', bare: 'Without its label, which is still its name.', placeholder: 'What stands in it while it is empty.',
    controlled: 'The app sets it: a press tells `beforechange` and changes nothing.', star: 'It is marked with a star.', removable: 'It has a button that takes it away.', progress: 'How far it is, from 0 to 1.',
    confirm: 'Asks this before it does it.', confirmFor: ['touch', 'Asks only under a finger.'], fps: 'Frames in a second.', tempo: 'Beats in a minute.', meter: 'How a bar is counted, such as `3/4`.', offset: 'Where the first bar begins, in seconds.',
    length: 'How long it lasts, in seconds.', start: 'Where it begins, in seconds.', end: 'Where it ends, in seconds.', time: 'Where it is now, in seconds.', keep: 'Remembers how it was left, in this browser, under this name.',
    units: ['timecode | clock | seconds | bars', 'How a time is written.'], grid: 'What it snaps to: `off`, `auto`, a note such as `1/8T`, or a time such as `0.5s`.', swing: 'How far every second line of the grid comes late, in percent.', loop: 'It goes round between `loop-start` and `loop-end`.', loopStart: 'Where the loop begins, in seconds.', loopEnd: 'Where the loop ends, in seconds.',
    accepts: 'What can be put down here: kinds of your own such as `sound`, or files such as `file:audio/*`.', for: 'The id of what it belongs to.', gain: 'How much louder or softer, in dB.',
  },
  events: {
    grab: ['A hand takes it.'], release: ['The hand lets go. `changed` says whether it did anything.'], refused: ['It is off and was pressed. `why` is the reason, if it has one.'],
    input: ['As it changes.'], change: ['Once, when it is done.'], beforechange: ['Before it changes. `preventDefault()` keeps it as it is.'], closed: ['It has closed. This does not bubble.'], fold: ['It was folded or opened.'],
    choose: ['One of them was chosen.'], pick: ['One of them was taken.'], place: ['Something was put down here.'],
  },
};
const GRAB = '{ value: unknown }', RELEASE = '{ value: unknown; changed: boolean }', WHY = '{ why: string }', CLOSED = '{ how: How; value: string | null }', FOLD = '{ open: boolean; value: string }';
const hand = (v = 'unknown') => ({ grab: `{ value: ${v} }`, release: `{ value: ${v}; changed: boolean }` });
const YES = { beforechange: '{ from: boolean; to: boolean }', input: '{ value: boolean | null }', change: ['{ from: boolean | null; to: boolean | null }', 'Once, when it is done. `null` is mixed.'], refused: WHY };
const TEXT = { input: '{ value: string | null }', change: '{ from: string | null; to: string | null }' };
const back = (t) => ({ [`restore(value: ${t}): void`]: 'Puts back what a `change` told, and tells `input` only.' });

// What every element has, and what every number has. For a control of your own these are what you build on.
export const bases = {
  ProElement: {
    statics: {
      'props: Record<string, string | number | boolean | null>': 'Its attributes and what they are at first. That says what kind each is, and `null` is a number that may be missing.',
      'css: CSSStyleSheet | (CSSStyleSheet | null)[] | null': 'What `sheet` made.', 'define(name: string): typeof ProElement': 'Gives it its name on the page.', 'says: string': 'What it is, in a sentence, for the help.',
      'help: { mouse?: [string, string, ((el: any) => unknown)?][]; finger?: [string, string, ((el: any) => unknown)?][] } | null': 'What a person can do with it, for the help. A third thing in a line asks the element whether that is so there.', 'words?: string[]': 'Other words that a person may type for it in How do I…?.',
      'explains?: string': 'A selector of the part of it that the help is about, where the rest is room for others.', 'focuses: boolean': 'The focus of it goes to the first thing in its shadow root that takes one.',
      'passes: boolean': 'What its page says of it by ARIA and by `title` is said of the control in it, by `passOn`.', 'formAssociated?: boolean': 'A form knows it.', 'formKey: string': 'The property that a form sends.', 'plays: boolean': 'Several fingers play it at once, so two of them undo nothing.', 'presses: string': 'A selector of the part that a click on its `<label for>` presses.',
    },
    says: 'What every element is. `grab` when a hand takes it and `release` when it lets go, always as a pair; `refused` when it is off and pressed.',
    properties: {
      held: ['boolean', 'A hand is on it now.'], form: ['HTMLFormElement | null', 'The form it stands in.'], labels: ['NodeList | never[]', 'The page\'s own labels for it.'], validity: ['ValidityState | undefined', 'What a form thinks of its value.'], validationMessage: ['string', 'What is wrong with it, in words.'],
    },
    methods: {
      'checkValidity(): boolean': 'Whether a form would take it.', 'reportValidity(): boolean': 'The same, and the browser says what is wrong.',
      'restore(value: any): void': 'Puts back what a `change` told, its `from` or its `to`, and tells `input`, never `change`.',
    },
    // Only for a class of your own.
    own: {
      'build?(): void': 'Makes the markup of the shadow root, once.', 'draw?(): void': 'Runs after anything changed. It writes what follows from the properties.',
      '$(selector: string): any': 'The first that fits in the shadow root.', 'touch(): void': 'Draws it again, once, before the next frame.', 'drawn(): void': 'Draws what waits for that, now.',
      'stands?(): void': 'Writes at once, before `draw`, what who asks in the same task has to read: whether it is off, and whether it is on.',
      'hear(target: EventTarget, type: string, listener: (e: any) => void, options?: boolean | AddEventListenerOptions): void': 'Listens outside the element for as long as it is on the page.',
      'during(start: () => (() => void) | void): () => void': 'Begins what runs by itself each time it comes on the page, and calls what `start` gives back each time it goes.',
      'refuses(): boolean': 'Whether it is off. Then it tells `refused`, with `why`.', 'standing(el: HTMLElement): void': 'Writes on the part that is pressed whether it is off, and why.',
      'take(was?: unknown): void': 'A hand takes it: tells `grab`. Where the press alone changed something, `was` is what `handled` was before it.', 'leave(): void': 'The hand lets go: tells `release`.', 'get handled(): unknown': 'What a hand changes here, where that is not `value`.',
      'run: any': '`run(from, tell)`: keys come in runs, and a run is one change. `tell(from)` is called once, half a second after the last key.',
      'tells(was: Record<string, unknown>, more?: object): void': 'Tells a `change` of properties: `was` has what they were, and what is as it was is left out.',
      'emit(type: string, detail?: unknown, how?: { asks?: boolean; bubbles?: boolean; within?: boolean }): boolean': 'Tells the app. With `asks` it may say no by `preventDefault()`, and the answer is false then. With `within` a part of an element tells that element alone.',
      'get formValue(): any': 'What a form gets, where that is not `value` as a text.', 'tellForm(): void': 'Tells the form what it holds now.', 'readonly internals: ElementInternals | undefined': 'What the browser gives a control of a form.',
    },
    inside: 'attributeChangedCallback connectedCallback disconnectedCallback formDisabledCallback formResetCallback formState formStateRestoreCallback closest focus texts',
    events: { ...hand(), refused: WHY },
  },
  ValueElement: {
    says: 'A control that holds one number, or with `low` and `high` two. `input` as it moves, `change` once, with `from` and `to`.',
    attributes: {
      value: ['= V', 'The number it holds.'], unit: ['Hz | kHz | ms | s | dB | % | ° | deg | × | time | clock | bars | pan | …', 'What stands behind the number. `Hz` and `ms` become kHz and s by themselves, `time` is a timecode, `clock` is m:ss.t, `bars` is bar.beat.sixteenth, `pan` is L 20, C, R 20.'],
      taper: ['linear | log | db | skew', 'How the range lies along the way: a frequency is `log`, a level `db`.'], skew: 'How far `taper="skew"` bends. Under 1 the low end has more room.', floor: 'What is written at the least value, such as `−∞`.',
      drop: 'Timecode with drop frames.', panRange: 'What the ends of a pan are called: 100, or 50 or 64.', tempo: 'Beats in a minute, for `unit="bars"`.', meter: 'How a bar is counted, for `unit="bars"`.', fps: 'Frames in a second, for `unit="time"`.', default: 'Where a double click puts it back. Without it that is the value it began with.',
    },
    properties: {
      format: ['((value: number) => string) | null | undefined', 'How the number is written, where unit and step do not say it. Where it writes 0.4 as 40, as a percentage or not, 40 is typed for it.'], text: ['string', 'The number as it is written, with its unit.'], position: ['number', 'Where it stands, from 0 to 1.'],
      rest: ['V', 'What a double click puts it back to.'], changed: ['boolean', 'Whether it is away from its `default`.'],
    },
    methods: {
      'change(value: V): void': 'Sets it as a person does: `input`, then `change`. Undo knows of it.', 'reset(): void': 'Puts it back to its `default`, as a double click does.', 'restore(value: V | null): void': 'Puts an earlier value back. `null` is several that differ.', 'as(value: number): string': 'Any value of it, as it is written.', 'parse(text: string): number': 'Reads what a person typed, a sum too. `NaN` when it is no number.',
    },
    own: {
      'begin(): void': 'A change begins.', 'live(value: number, how?: { fine?: boolean; free?: boolean }): void': 'Goes there for now, and tells `input`.', 'commit(): void': 'What was reached stays, and is told as one `change`.', 'cancel(): void': 'It is again what it was as the change began.',
      'nudge(value: number, how?: { fine?: boolean; free?: boolean }): void': 'Goes there as a key does: a run of them is one change.', 'by(steps: number): void': 'Goes on by so many steps, as an arrow does.', 'toPosition(at: number, how?: { fine?: boolean; free?: boolean }): void': 'Goes to a place from 0 to 1.', 'clean(value: number, how?: { fine?: boolean; free?: boolean }): number': 'The nearest value that it can have.',
      'byKey(e: KeyboardEvent, type?: (first: string) => void): boolean': 'Does what the arrows, Page keys, Home, End and Delete do. `type` is called with a number that is typed.', 'turnsByWheel(after?: () => void): void': 'A wheel turns it while it has the focus.', 'aria(el: Element): void': 'Writes on the part that is a slider what a screen reader says.',
      'get parts(): [string, string]': 'The number and its unit, as they are written.', 'get stride(): number': 'How far one arrow goes.',
    },
    inside: 'done keepsAside lays linger put sets told wholes',
    events: { ...hand('V'), input: '{ value: V; by: number }', change: '{ from: V | null; to: V | null }', refused: WHY },
  },
};

const CONTROLLED = 'The app sets it: what a hand does is told by `input` and `change`, and is shown where the app sets `value` to it.',
  STATE = ['of: automated modulated mapped overridden', 'What else moves the value. Each has a sign of its own.'], ORIGIN = 'Where its fill begins. Without it that is 0, or the least where there is no 0.';
const KEYFRAMES = {
  keyframe: ['none | between | here', 'Shows the diamond of a value that may move in time: there are none, it is between two, or it is on one.'], keyframeEnds: ['first | last | both', 'It is on the first or the last one, so that arrow is off.'], keyframeClear: 'Adds a button that takes all keyframes away.',
  inherited: 'Where the value comes from until one is set here, such as `From the project`.', own: 'With `inherited`: a value was set here.',
};
const KEYFRAME = { keyframe: ["{ do: 'add' | 'remove' | 'previous' | 'next' | 'clear' }", 'The diamond, an arrow beside it or the cross was pressed. The app does it.'] };
const RANGE = '{ low: number; high: number }';
const OPTION = { 'data-icon': 'A drawing before the words.', 'data-color': 'A colour before the words.', 'data-picture': 'A picture before the words.', 'data-note': 'A few words at the end.', disabled: 'It is off, and `data-why` says why.' };

export const elements = {
  // ---- numbers
  'pro-knob': {
    example: '<pro-knob label="Threshold" value="-24" min="-60" max="0" unit="dB" default="-18"></pro-knob>',
    attributes: {
      origin: ORIGIN, turn: ['both | line | round', 'How it is turned: its middle along a line and its ring round, or one of the two everywhere.'], choices: 'A few names in place of numbers, such as `LP,BP,HP`. `value` is then which one, from 0. With two a click flips it.',
      modBelow: 'How far modulation reaches under the value.', modAbove: 'How far modulation reaches over the value.', now: 'Where modulation holds it this moment. It may be set in every frame.', state: STATE, cap: ['disc | arc | pointer | skirt', 'How it is drawn.'], size: 'How wide the dial is, in points, from 28 up.',
      compact: 'The number is seen only while it is pointed at or turned, in the place of the label.', short: 'A shorter label for where the whole one has no room.', lines: ['= number', '`2` lets a long label take two lines.'], hideLabel: 'Draws no label. It is still its name.', hideValue: 'Draws no number until it is turned.', controlled: CONTROLLED,
    },
    properties: { names: ['string[]', 'The names in `choices`.'] },
    methods: { 'setMod(mod: { below?: number; above?: number; now?: number | null }): void': 'How far modulation reaches under and over the value, and where it stands this moment. It is made to be called in every frame.' },
    inside: 'zero angle drawNow fit takeAt goFrom',
  },
  'pro-fader': {
    example: '<pro-fader label="Voice" value="-6" style="height: 200px"><pro-meter slot="meter" level="-14"></pro-meter></pro-fader>',
    attributes: {
      marks: 'The numbers of its scale. As many as have room are drawn.', look: ['cap | bar', 'A cap on a line, or a bar that is filled.'], flat: 'It lies, and is moved left and right.', narrow: 'Without its scale, for a strip that is thin.', press: ['take | jump', 'What a press beside the cap does: nothing until it is dragged, or the cap goes there.'],
      origin: ORIGIN, least: 'The lowest it is set to, where its scale goes on below that. Its line ends there.', limit: 'It goes no further than this.', limitWhy: 'Why not.', ends: 'Words at the two ends of a flat one, such as `A,B`.', state: STATE, controlled: CONTROLLED, byStep: 'An arrow goes one `step`, and with Shift a tenth of one. Without this it goes evenly along the travel.', wrong: 'What is wrong with the number that was typed. The number has a red edge, and the words are for the page to show.',
    },
    properties: { read: ['((text: string, value: number) => number | string) | null | undefined', 'The page\'s own way to read what was typed, as `read` of a `pro-field`. Where it answers words, `refused` tells them.'] },
    methods: { 'scale(value: number): number': 'Where a value stands on it, from 0 to 1, for what is drawn beside it.' },
    slots: { meter: 'One `pro-meter` for each channel. It takes the scale of the fader, and its own from -60 where the fader only goes a little down.' },
    inside: 'zero heard fit shown level takeAt goFrom',
  },
  'pro-slider': {
    generic: `V extends number | Range = number`, base: 'ValueElement<V>',
    example: '<pro-slider label="Speed" value="1" min="0.5" max="2" step="0.01" stops="Half:.5 Normal:1 Double:2"></pro-slider>',
    examples: ['<pro-slider label="Band" min="20" max="20000" low="80" high="8000" taper="log" unit="Hz"></pro-slider>'],
    attributes: {
      origin: ORIGIN, press: ['jump | take', 'What a press on the line does: the thumb goes there, or it is taken where it stands.'], stops: 'Places that take hold, with a name or without: `Slow:.5 Normal:1 2`.', ticks: 'So many marks along the line.', ends: 'Words at its two ends, such as `Dark,Bright`.',
      inside: 'One row: the label and the number, and the line with its thumb under them. For a send, or many sliders under each other.', thin: 'A line that is thinner.', low: 'The lower end of a range. With `low` and `high`, `value` is `{ low, high }` and a form gets `low,high`.', high: 'The upper end of a range.', gap: 'The least that lies between the two ends.', state: STATE, controlled: `${CONTROLLED} It is for one number, and no range.`,
      hidesWhy: 'Why it is off is told and not drawn where its number is, for an app whose own help says it.', hideValue: 'Draws no number, for where a field beside it holds the same one.',
    },
    inside: 'ranged told places parts zero front keepsAside letters toPosition inner bounded live takeAt goFrom point inHand fit',
  },
  'pro-field': {
    example: '<pro-field label="Width" value="1920" min="16" max="7680" unit="px" steps></pro-field>',
    attributes: {
      short: 'A letter in place of the label, such as `W`.', note: 'A few words after the box, such as what it is a part of.', speed: 'Points of dragging for one step.', travel: 'Points of dragging from one end to the other.', axis: ['both | x | y', 'Which way it is dragged.'], steps: 'Has a − and a + at its ends.', whileTyping: 'Tells `input` while a number is typed, and not only at Enter.',
      controlled: CONTROLLED, placeholder: 'What stands in it while it is empty, which is `null`. Without it an emptied field stays as it was.', allowed: 'The only numbers it can be, such as `24 25 30`.', chars: 'As wide as so many letters.', ...KEYFRAMES, leaves: 'A box at its front says whether it sets the value or leaves it as it is, which is `null`.', state: STATE,
    },
    properties: { list: ['number[]', 'The numbers in `allowed`.'], read: ['((text: string, value: number) => number | string) | null | undefined', 'The page\'s own way to read what was typed, beside what the field reads in it, `NaN` where that is no number. It answers the number, or in words why it is not taken.'] },
    slots: { action: 'One button at its end.' },
    events: { grab: ['{ value: unknown; typed?: true }', 'A hand takes it. `typed` where a number was written, which is told and let go at once.'], ...KEYFRAME },
    inside: 'room behind follows lent told stride pace taken empties empty unset leave_ lend presses stepped under tellUnreadable end tellIfElsewhere begin put clean done',
  },
  'pro-pad': {
    example: '<pro-pad label="Tone" label-x="Drive" label-y="Air" x="20" y="-10" default-x="0" default-y="0"></pro-pad>',
    attributes: {
      x: 'The number that goes sideways.', y: 'The number that goes up.', minX: 'The left end.', maxX: 'The right end.', minY: 'The lower end.', maxY: 'The upper end.', step: 'How far one step goes, both ways.', stepX: 'How far one step goes sideways.', stepY: 'How far one step goes up.', unit: 'What stands behind both numbers.', unitX: 'What stands behind the one that goes sideways.', unitY: 'What stands behind the one that goes up.',
      labelX: 'The name of what goes sideways.', labelY: 'The name of what goes up.', defaultX: 'Where a double click puts `x` back.', defaultY: 'Where a double click puts `y` back.', press: ['jump | take', 'What a press does: the point goes there, or it is taken where it stands.'], ends: 'Words at its edges: `Left,Right,Bottom,Top`.',
      round: 'A circle, in which it holds `angle` and `distance`.', angle: 'From −180 to 180, 0 is up.', distance: 'From the middle, 0 to 1.', trail: 'Shows for half a second where it has been.', state: STATE,
    },
    properties: { value: ['Point', 'Both numbers. A `round` one has `angle` and `distance` too.'], text: ['string', 'Both numbers as they are written.'], rest: ['Point', 'Where a double click puts it back.'] },
    methods: { 'change(to: Partial<Point>): void': 'Sets one or both as a person does: `input`, then `change`.', 'reset(): void': 'Puts both back, as a double click does.', ...back('Point | null') },
    events: { ...hand(), refused: WHY, input: '{ value: Point | null }', change: '{ from: Point | null; to: Point | null }' },
    inside: 'told half polar flat aside axis called clean begin live sets put done nudge point leaves spot',
  },
  'pro-icon': {
    says: 'A drawing in the colour of the words around it.', example: '<pro-icon name="mic" label="Microphone"></pro-icon>',
    attributes: { name: 'Which drawing: `iconNames()` lists them, and `registerIcons()` adds your own.', filled: 'Filled, and not only a line.', label: 'What it is. Without a label it is only for the eye.' },
  },

  // ---- press
  'pro-button': {
    example: '<pro-button icon="cut" label="Split" keys="s"></pro-button>',
    examples: ['<pro-button kind="danger" confirm="Delete all?">Delete</pro-button>'],
    attributes: {
      kind: ['plain | first | quiet | danger | cell', 'What it is for: the one that is meant first, one that stands back, one that destroys, one in a grid.'], toggle: 'It stays down until it is pressed again.', on: 'It is down.', type: ['button | submit | reset', 'What it does in a form, as the browser\'s own.'],
      tone: ['solo | mute | record | automation | neutral | warn | alert', 'Its colour while it is on.'], value: 'What `press` tells, and what a form gets of the button that sent it.', size: ['small | large', 'Lower or higher than a row.'], waiting: 'It was asked for and has not begun: it blinks.', done: 'What it says for a moment once it went well, such as `Copied`.', lit: 'It is lit, apart from whether it is down.',
      momentary: 'It is down only while a hand is on it: `press` and `lift` come as a pair.', latch: 'With `momentary`: a short tap leaves it down.', instant: 'Acts as it goes down, and not as it comes up.', more: 'Has an arrow that opens the `pro-menu` in its slot `more`.', labelOn: 'What it is called while it is on.', iconOn: 'Its drawing while it is on.', showLabel: 'Its label is drawn beside its icon. A text is a shorter word for it: `show-label="Split"`. In a bar without room the word goes before the button does.', note: 'A second line under its words.', dot: 'A dot at its corner: there is something new.',
      level: 'A level behind it, from 0 to 1. It may be set in every frame.', levelKind: ['meter | reduction', 'With `reduction` the level is in dB below 0 and comes from the right, full at −12.'], look: ['lamp', '`lit` fills it, and `on` is a ring in it.'], kept: 'It is there and off, as a device that is bypassed.', struck: 'Its words are struck through.', dots: 'Up to six small squares, one for each colour: `1 3 #e63946`.',
    },
    properties: { words: ['string', 'The words on it.'] },
    methods: { 'press(): boolean': 'Presses it as a hand does. False when nothing came of it.', 'flash(): void': 'Lights up for a moment, to show that a key or a cue has hit it.', ...back('boolean | null') },
    events: { press: ['{ value: string }', 'It was pressed, once for every press that counts.'], lift: ['{ value: string }', 'A `momentary` one was let go of.'], more: ['{ value: string }', 'Its arrow was pressed.'], ...YES, change: ['{ from: boolean | null; to: boolean | null }', 'A `toggle` was turned.'] },
    slots: { default: 'Its words, where there is no `label`, or a drawing of your own without words, which is called by the `label`.', icon: 'A drawing of your own in place of `icon`, such as an `<svg>`.', more: 'A `pro-menu` for its arrow.' },
    inside: 'down up lift byKey openMore meter acts inForm',
  },
  'pro-switch': {
    example: '<pro-switch label="Snap" name="snap" on></pro-switch>',
    attributes: {
      look: ['way | lamp', 'A switch, or the power sign at the head of a device.'], words: 'What stands beside it when it is on and when it is off.', waiting: 'It was asked for and has not begun: it blinks.', value: 'What a form gets while it is on.', offValue: 'What a form gets while it is off. Without it a form gets nothing, as with the browser\'s own.', state: ['working | waiting | good | failed | warning | missing | live | locked | automated | linked | …', 'A sign beside it.'],
    },
    methods: back('boolean | null'), events: { ...YES, ...hand() },
  },
  'pro-segment': {
    example: '<pro-segment label="Fit" value="fill"><option value="fit">Fit</option><option value="fill">Fill</option><option value="off" disabled data-why="Choose a picture first">Off</option></pro-segment>',
    attributes: {
      value: 'The one that is chosen. With `many` they are parted by commas.', none: 'A press on the chosen one leaves none.', wrap: 'Goes on to a second line.', fill: 'As wide as it can be.', tall: 'Its icons stand over its words.', many: 'Several can be on at once.', liveValue: 'The one that is live now, beside the one that is chosen.', lends: 'For tools: one whose key is held is on for as long.', cuts: 'Stays on one line: without room for them all each is cut, the longest first.',
    },
    properties: { options: ['Choice[]', 'What it can be, as it reads its options.'] },
    methods: { 'pick(value: string): boolean': 'Sets it as a person does. False when it was refused.', ...back('string | null') },
    events: { ...hand(), beforechange: '{ from: string | null; to: string | null }', ...TEXT, refused: '{ why: string; value?: string }' },
    slots: { default: 'A drawing of your own for an option, with the value of that option as its `slot`. It stands before the words of the option, and in place of them where it has none but its `label`, which is its name all the same.' },
    on: { option: { ...OPTION, 'data-keys': 'Its key.', 'data-count': 'How many there are of it.', 'data-pips': 'So many dots under it, 0 to 3.' } },
    inside: 'set listOf off sorted toggleOne byKey tries fit changed_ walks',
  },
  'pro-select': {
    example: '<pro-select label="Rate" value="48"><option value="44">44.1 kHz</option><option value="48">48 kHz</option></pro-select>',
    attributes: {
      value: 'The one that is chosen.', quiet: 'A word and its arrow, with no box until it is pointed at or open: for a bar that has other controls to be seen first.', steps: 'Has an arrow for the one before and the next.', showCount: 'Says which of how many.', changed: 'A small arrow says that the settings are no longer those of the chosen one. A press on it tells `reset`.', search: ['auto | on | off', 'Whether its list has a field to find in. `auto` is from twelve on.'], actions: 'It is a list of things to do: it tells `pick`, and keeps no value.', native: 'A finger gets the list of its own system.',
    },
    properties: { options: ['Choice[]', 'What it can be, as it reads its options.'] },
    methods: { 'pick(value: string): boolean': 'Sets it as a person does. False when it was refused.', 'step(by: number): void': 'Goes on or back by so many, round the ends.', ...back('string | null') },
    events: {
      beforechange: '{ from: string | null; to: string | null }', ...TEXT, refused: '{ why: string; value?: string }', aim: ['{ value: string | null }', 'A line of its list is lit, to show what it would be. `null` when it closes without a choice.'], pick: ['{ value: string }', 'With `actions`: this is to be done.'], reset: ['{ value: string }', 'The arrow of `changed` was pressed.'],
      remove: ['{ value: string }', 'The cross of an option with `data-removable` was pressed. The app takes it away.'], tool: ['{ value: string; tool: string }', 'A tool of an option was pressed.'],
    },
    slots: { default: 'A drawing of your own for an option, with the value of that option as its `slot`. It stands before the words of the option, and in place of them where it has none but its `label`, which is its name all the same.' },
    on: { option: { ...OPTION, 'data-detail': 'A line under it.', 'data-removable': 'It has a cross that tells `remove`.', 'data-tools': 'Buttons of the app at its end, as JSON: `[{ "value": "edit", "icon": "pen", "label": "Edit" }]`.' }, optgroup: { label: 'A heading over its options.', 'data-count': 'How many there are in it.' } },
    inside: 'fresh fill changed_ fit system walks drawing whole',
  },
  'pro-item': {
    says: 'A line of a menu, a palette or a picker. Items in it are a menu of their own.', example: '<pro-menu><pro-button slot="open">Clip</pro-button><pro-item value="copy" keys="mod+d">Duplicate</pro-item></pro-menu>',
    attributes: {
      type: ['check | radio', 'It is ticked while it is `on`: one by one, or one of those around it.'], label: 'What it says where no words stand in it. Beside words it is its name for a screen reader.', danger: 'It destroys something.', value: 'What `pick` tells of it.', group: 'The heading it stands under, in a picker or a palette.', stays: 'The menu stays open after it.', note: 'A few words at its end.', state: 'How it stands, in a word at its end, such as `On` or `3 dB`.',
      keywords: 'Other words it is found by.', confirm: 'Asks this in its own place before it does it.', tools: 'Buttons of the app at its end, in a picker, as JSON.', removable: 'It has a cross, in a picker, that tells `remove`.',
    },
    properties: { words: ['string', 'The words on it.'], menu: ['ProMenu | null', 'The menu it stands in.'], opens: ['boolean', 'Whether it has items of its own.'] },
    slots: { default: 'Its words, with a drawing of your own before them, and the items of a menu that opens beside it.' }, events: { refused: '{ why: string }' }, inside: 'make',
  },
  'pro-menu': {
    example: '<pro-menu><pro-button slot="open">Clip</pro-button><pro-item value="copy" keys="mod+d">Duplicate</pro-item><hr><pro-item value="delete" danger>Delete</pro-item></pro-menu>',
    attributes: {
      opensOn: 'It is the menu of a right click on what this selector finds, and of a finger held still.', side: ['below | above | left | right', 'Where it opens, where there is room.'], controlled: 'The app ticks its lines and closes it: a press tells `pick` and does nothing else, and a press on what it hangs from is left to the app.',
      hidesWhy: 'Why a line is off is told and not drawn under it, for an app whose own help says it.',
    },
    properties: { opener: ['Element | null | undefined', 'What it was opened on.'] },
    methods: {
      "show(at?: Element | { x: number; y: number; width?: number; height?: number } | null, how?: { opener?: Element | null; byKey?: boolean; section?: string }): void": 'Opens beside its button, another thing or a place. `opener` is what it is about, and `section` the group that stands at the top. With `byKey` its first line is lit: with `controlled` that is so by itself after a key, and not after a press.', 'close(value?: string | null, how?: How): void': 'Closes it.',
    },
    events: { open: ['{ opener: Element | null; x: number; y: number; menu: ProMenu; clip?: Element | null; lane?: Element | null; time?: number }', 'It is about to open: fill it, or say no with `preventDefault()`. On a timeline it says which clip, lane and time it is about.'], pick: ['{ value: string; item: ProItem; opener: Element | null; x: number; y: number; clip?: Element | null; lane?: Element | null; time?: number }', 'A line of it was pressed.'], closed: CLOSED },
    slots: { open: 'The button that opens it.', head: 'What stands over its lines, such as a field.', default: '`pro-item`, `hr`, a `pro-group` with a label, or `<div row>` with any control in it.' },
    inside: 'focusedOn about byKey choose closed',
  },
  'pro-tap': { example: '<pro-tap value="120" keys="t"></pro-tap>', methods: { 'tap(): void': 'One tap, as a press on it.' }, inside: 'reckon untap over' },
  'pro-jog': {
    example: '<pro-jog label="Shuttle" words="Back,Forward"></pro-jog>',
    attributes: { value: 'How far it is pulled now, 0 when it is let go.', power: 'How much gentler it is near the middle.', look: ['bar | wheel', 'A bar that springs back, or a wheel without ends that tells its notches.'], words: 'What its two ways are called.' },
    properties: { text: ['string', 'How far it is pulled, in words.'] },
    events: { refused: WHY, input: ['{ value: number }', 'As it is pulled, and once more with 0 as it is let go. There is no `change`: it keeps nothing.'], by: ['{ steps: number; speed: number }', 'A wheel went so many notches, at so many a second.'], ...hand('number') },
    inside: 'end set',
  },
  'pro-group': {
    example: '<pro-group label="Tool" one joined><pro-button toggle on value="select" icon="select" label="Select"></pro-button><pro-button toggle value="cut" icon="cut" label="Cut"></pro-button></pro-group>',
    attributes: { showLabel: 'Its label is drawn over it.', joined: 'One frame around all of them.', one: 'One of them is on at the most, and the group tells it.', needsOne: 'With `one`: the one that is on cannot be turned off.', fill: 'As wide as it can be.', wrap: 'Goes on to a second line.', down: 'They stand under each other.', scrolls: 'Stays one line, with an arrow at each end.', list: 'With `scrolls`: a button at the end lists all of them.' },
    properties: { value: ['string', 'The value of the one that is on.'], chosen: ['HTMLElement | undefined', 'The one that is on.'], parts: ['HTMLElement[]', 'What stands in it.'] },
    methods: { 'pick(part: Element | null | undefined): void': 'Turns this one on, as a person does.', ...back('string') },
    events: { input: '{ value: string }', change: ['{ from: string; to: string }', 'With `one`: another one is on.'] },
    slots: { default: 'The controls.', aside: 'Beside its heading, in a menu.' }, inside: 'walks stops turn along fit lists',
  },
  'pro-text': {
    example: '<pro-text label="Title" value="First cut" max="60"></pro-text>',
    examples: ['<pro-text label="Message" lines="2" enter="send" placeholder="Ask about this clip"></pro-text>'],
    attributes: {
      value: 'The text.', lines: ['= number', 'So many lines high. It grows as it is filled.'], most: 'It grows to so many lines, and scrolls from there.', max: 'So many letters at the most. How many are left is said near the end.', needed: 'It may not be empty.', required: 'The same as `needed`, as the browser\'s own field has it.', minlength: 'So many letters at the least, once there is one.', maxlength: 'No more letters than this go in.', pattern: 'What it has to look like, as a regular expression for the whole of it.', copy: 'Has a button that copies it.', secret: 'Shows dots, and a button that shows the text.', spell: 'Checks the spelling.', code: 'What is written is code: its letters are all of one width.',
      type: ['text | email | url | search | tel | password | …', 'As the browser\'s own field: the keys that a phone shows, and that an address is one. A number is a `pro-field`.'], autocomplete: ['off | on | username | email | current-password | …', 'What the browser may fill in.'], inputmode: ['text | decimal | numeric | tel | search | email | url | none', 'The keys that a phone shows, where `type` does not say it.'], enterkeyhint: ['enter | done | go | next | previous | search | send', 'What the Enter key of a phone says.'],
      controlled: 'The app sets it: what is written is told by `input`, and stays where the app sets `value` to it then. What the app sets is there at once, also under the hand.', enter: ['send | keep | line', 'Enter sends it and empties it, keeps it as in one line, or begins a new line. With each it grows as it is filled, also from one line, and Shift and Enter is a new line.'], signs: 'Only a word that begins with one of these signs asks `suggest`, such as `@ /`.', busy: 'What was sent is being answered: the button stops it.',
    },
    properties: {
      check: ['((value: string) => string | null | undefined | void) | null | undefined', 'Gives what is wrong with a text, or nothing.'], selectionStart: ['number | null', 'Where the chosen letters begin, or the caret is.'], selectionEnd: ['number | null', 'Where they end.'], suggest: ['((word: string, sign: string) => (Choice | string)[] | Promise<(Choice | string)[]>) | null | undefined', 'Gives what the word at the caret may become, at once or later.'],
    },
    methods: { 'send(): void': 'Sends it, as its button does.', 'select(): void': 'Chooses all of its letters.', 'setSelectionRange(start: number, end: number, way?: \'forward\' | \'backward\' | \'none\'): void': 'Chooses the letters from one place to another.', ...back('string | null') },
    events: { ...hand(), refused: WHY, ...TEXT, key: ['{ key: \'Enter\' | \'Escape\'; event: KeyboardEvent }', 'Enter or Escape was pressed in it. `preventDefault()` keeps it from what it does then.'], send: ['{ value: string }', 'With `enter="send"`: it is sent. `preventDefault()` keeps the text in the field.'], stop: ['{ value: string }', 'The button was pressed while it is `busy`.'] },
    inside: 'many keeps writes formState make keepsAside sets put typed done kept leaves tellForm sendForm onKey toClipboard look shows takes fit grow judge tells_ hears kind',
  },
  'pro-search': {
    base: 'ProText', example: '<pro-search for="media" keys="mod+f"></pro-search><pro-list id="media" label="Media"><pro-line value="a" label="Interview"></pro-line></pro-list>',
    attributes: { for: 'The id of a list, whose children it hides by itself where they do not fit.', count: 'How many were found, where the app does the finding.', type: ['search | text | …', 'As the browser\'s own field.'] },
    properties: { target: ['Element | null', 'What it finds in, by `for`.'], found: ['Element | null', 'The first that was found.'] },
    methods: { 'clear(): void': 'Empties it.' }, events: { search: ['{ words: string }', 'At each letter.'] }, inside: 'kept fit tells_ finds onKey filter',
  },
  'pro-check': {
    example: '<pro-check label="Include the captions" name="captions" on></pro-check>',
    attributes: { three: 'A press goes round in, out and left as it is, which is `null`.', note: 'A line under its words.', value: 'What a form gets while it is on.', offValue: 'What a form gets while it is off. Without it a form gets nothing.' },
    methods: back('boolean | null'), events: YES, slots: { default: 'Its words, where there is no `label`.', picture: 'A small picture before them.' },
  },
  'pro-option': {
    example: '<pro-options label="Keep" value="all"><pro-option value="all" note="Every take, also the ones you did not use.">Everything</pro-option><pro-option value="used" note="Only what is on the timeline.">What is used</pro-option></pro-options>',
    attributes: { value: 'What it stands for.', note: 'The sentence under it.' }, properties: { words: ['string', 'The words on it.'] }, slots: { default: 'Its words.' },
  },
  'pro-options': {
    example: '<pro-options label="Keep" value="all"><pro-option value="all" note="Every take, also the ones you did not use.">Everything</pro-option><pro-option value="used" note="Only what is on the timeline.">What is used</pro-option></pro-options>',
    attributes: { value: 'The one that is chosen.', arrowsChoose: 'The arrows choose too. Without it they only go there, and Space chooses.' },
    properties: { options: ['ProOption[]', 'The choices in it.'], reached: ['ProOption[]', 'Those that the arrows come to.'] },
    methods: { 'pick(option: ProOption): void': 'Chooses one, as a person does.', ...back('string | null') },
    events: { refused: WHY, beforechange: '{ from: string | null; to: string | null }', ...TEXT }, slots: { default: 'A `pro-option` for each choice.' }, inside: 'now sets sync',
  },
  'pro-chip': {
    example: '<pro-chip icon="person" removable value="ann">Ann</pro-chip>',
    attributes: {
      person: 'It is someone: its picture is round, or it has the first letters of the name.', toggle: 'A press turns it on.', three: 'With `toggle`: a press goes round in, out and left as it is, which is `null`.', proposed: 'Someone else proposed it: it has a tick to keep it and a cross to drop it.', state: ['working | waiting | good | failed | warning | missing | live | locked | automated | linked | …', 'A sign in it.'], small: 'Lower.', inline: 'Stands among the words of a text.', value: 'What its events tell. Without it that is its words.', count: 'How many there are of it, or any few letters.',
    },
    properties: { words: ['string', 'The words on it.'] }, methods: back('boolean | null'),
    events: { ...YES, remove: ['{ value: string }', 'Its cross was pressed. The app takes it away, or says no with `preventDefault()`.'], keep: ['{ value: string }', 'What was proposed is kept.'], 'drop-it': ['{ value: string }', 'What was proposed is dropped.'] },
    slots: { default: 'Its words.', picture: 'A picture of your own before them.' }, inside: 'fit',
  },
  'pro-tile': {
    example: '<pro-tiles label="Look" value="warm" size="96"><pro-tile value="warm" label="Warm"></pro-tile><pro-tile value="cold" label="Cold"></pro-tile></pro-tiles>',
    attributes: {
      value: 'What it stands for.', note: 'A few words under the label.', ratio: 'How wide to how high, such as `16/9`. Without it that is what the tiles say.', video: 'The address of a film that plays while the pointer rests on it.', scrub: 'Going across it goes through what it shows.', length: 'How long it lasts, as it is to be read: `0:42`.', used: 'How often or where it is used, in a few words.', live: 'It is on air now.', stateLabel: 'A word of the app\'s own at its corner.', edgeColor: ['good | warn | note | …', 'The colour of its edge: one of these, or any other.'], nameOn: 'The name stands on the picture.',
      state: ['waiting | working | failed | missing', 'How it is, where it is not ready.'], progress: 'How far it is, from 0 to 100.', keys: 'Its key, drawn on it.',
    },
    properties: { tiles: ['ProTiles | null', 'What it stands in.'], film: ['HTMLElement | undefined', 'What plays in it.'] },
    events: { star: ['{ value: string; on: boolean }', 'Its star was pressed.'], change: ["{ from: { star: boolean }; to: { star: boolean }; prop: 'star' }", 'The same, for an undo.'], play: ['{ value: string }', 'The pointer rests on it, so what stands in the slot `live` may begin.'], rest: ['{ value: string }', 'It has left.'], refused: WHY },
    slots: { default: 'What is drawn in place of a picture.', live: 'A canvas that the app paints while the pointer is on it.', tools: 'Buttons over its corner.' }, inside: 'moves comes fit long plays stops',
  },
  'pro-tiles': {
    example: '<pro-tiles label="Look" value="warm" size="96"><pro-tile value="warm" label="Warm"></pro-tile><pro-tile value="cold" label="Cold"></pro-tile></pro-tiles>',
    attributes: { value: 'The one that is chosen. With `many` they are parted by commas.', size: 'How wide a tile is, in points.', most: 'As many as stand beside each other at the most: they grow with the room and take the next line. 0 for as many as fit.', many: 'Several can be chosen.', adds: 'With `many`: each press adds one or takes it away, for things that go together.', view: ['grid | list | row', 'In rows, as lines, or one row that scrolls.'], showSize: 'Has a slider for the size.', ratio: 'How wide to how high the pictures are.', stars: 'Each has a star.', arrowsChoose: 'The arrows choose too. Without it they only go there, and Space chooses.' },
    properties: { all: ['ProTile[]', 'Every tile in it.'], shown: ['ProTile[]', 'Those that a search or a fold leaves.'], chosen: ['string[]', 'The values of the chosen ones.'], columns: ['number', 'How many stand beside each other now.'] },
    methods: { 'pick(values: string[]): void': 'Chooses these, as a person does.', ...back('string') },
    events: { refused: WHY, beforechange: '{ from: string; to: string }', input: '{ value: string }', change: '{ from: string; to: string }', use: ['{ value: string }', 'One was pressed twice, or Enter was.'], size: ['{ value: number }', 'The slider of `show-size` was let go of.'], fold: [FOLD, 'A heading in it was folded.'] },
    slots: { default: 'A `pro-tile` for each, and a `pro-list-head` before those that fold.', empty: 'What is said while there are none.', none: 'What is said when a search finds none.', busy: 'What is said while they are being read.' }, inside: 'heads stops look fold folds along sorted runs press reach',
  },
  'pro-swatch': {
    example: '<pro-group label="Colour" one><pro-swatch value="#e63946" label="Red" on></pro-swatch><pro-swatch value="#457b9d" label="Blue"></pro-swatch></pro-group>',
    attributes: { value: 'The colour, as CSS writes it.' }, methods: back('boolean | null'), events: YES,
  },
  'pro-colour': {
    example: '<pro-colour label="Title" value="#e63946" against="#101418"></pro-colour>',
    attributes: { value: 'The colour as `#rrggbb`, or with `palette` 1 to 8. It also reads `rgb()`, `hsl()` and names.', alpha: 'How much shows through it can be set too.', names: 'Colours of the app by their names: `Accent:#e63946,Ink:#1d3557`. One can be typed by its name.', called: 'The one of `names` it was given by, for an app that keeps the name. It stands in the field in place of the number.', kept: 'Shows the last eight that were chosen.', palette: 'Only the eight of the scheme, by their number.', none: 'It can be no colour. With `palette` that is the one of the lane.', against: 'Another colour. It says how well the two are read on each other.', ...KEYFRAMES },
    properties: { shown: ['string', 'The colour as it is drawn now.'] }, methods: { ...back('string | null'), 'reset(): void': 'Puts it back to its `default`.' }, events: { ...hand(), refused: WHY, ...TEXT, input: '{ value: string | null; called: string }', ...KEYFRAME },
    inside: 'lent told rest changed inks named begin puts moves done soon dots opens makes follow renew',
  },
  'pro-picker': {
    example: '<pro-picker label="Device" placeholder="Find a device"><pro-button slot="open">Add</pro-button><pro-item value="eq" group="Tone">Equalizer</pro-item><pro-item value="echo" group="Space">Echo</pro-item></pro-picker>',
    attributes: { value: 'The one that is chosen.', for: 'The id of the button that opens it.', verb: 'What Enter does with a line, said at its foot.', drag: 'Its lines can be carried out, as this kind.', wide: 'Wider, for what has a detail.', inline: 'Stands in the page and does not open.', stars: 'Each line has a star.', listens: 'Each line has a button that plays it: `aim` says so with `listen`.', keepAll: 'Keeps its groups while it finds.', first: 'Its first line is lit as it opens where none is chosen, so Enter takes it.' },
    properties: { items: ['Choice[]', 'What it finds in, where no `pro-item` stands in it. It may be thousands.'], more: ['{ count?: number; label?: string } | null', 'What the app left out, offered in a last line.'] },
    methods: { 'show(at?: Element | null): void': 'Opens beside its button, or beside this.', 'close(value?: string | null, how?: How): void': 'Closes it.', 'clear(): boolean': 'Empties the field. False when nothing was searched.' },
    events: {
      aim: ['{ value: string; listen?: boolean }', 'A line is lit, or with `listen` its button was pressed.'], pick: ['{ value: string; stay: boolean; item: Choice | ProItem }', 'A line was taken. With `stay` the picker stays open.'], star: ['{ value: string; on: boolean }', 'A star was pressed.'], more: ['{ count: number | null }', 'The last line was taken: show the rest.'],
      remove: ['{ value: string }', 'The cross of a line was pressed. The app takes it away.'], tool: ['{ value: string; tool: string }', 'A tool of a line was pressed.'], refused: '{ why: string; value?: string }', closed: CLOSED,
    },
    slots: { open: 'The button that opens it.', filters: 'Controls between the field and the lines.', detail: 'More of the line that is lit, beside the list.', empty: 'What is said while there is nothing in it.', none: 'What is said when nothing fits.', default: 'A `pro-item` for each line.' },
    inside: 'all beside showing look shorten closed start best off key arrange placeOf fill line again show_ fold star hears pick onKey',
  },

  // ---- frame
  'pro-meter': {
    example: '<pro-meter label="Voice" level="-14" right="-16" readout style="height: 160px"></pro-meter>',
    attributes: {
      level: 'The loudest now. A gauge in percent has it from 0 to 100.', rms: 'The average, drawn inside the peak.', right: 'The second channel.', rightRms: 'The average of the second channel.', reduction: 'How much a compressor takes away, in dB.', min: 'The lower end of its scale.', max: 'The upper end of its scale.', warn: 'From here on it is yellow.', hot: 'From here on it is red.',
      taper: ['db | linear', 'How the scale lies along the way.'], unit: ['dB | LUFS | %', 'What it measures.'], marks: 'The numbers of its scale, such as `0 -12 -24`. As many as have room are drawn.', look: ['smooth | segments', 'One bar, or one of small pieces.'], hold: 'How long the peak stays, in thousandths of a second.', fall: 'How fast it falls, in dB a second.', readout: 'Writes the highest it was. A press clears it.', from: ['bottom | top', 'Where the bar begins.'],
      target: 'With `unit="LUFS"`: how loud it should be.', loudness: 'How loud it is over the last seconds, in LUFS.', integrated: 'How loud it was over all of it, in LUFS.', truePeak: 'The highest between the samples, with a bar of its own.', thin: 'A few points wide, with no numbers.', flat: 'It lies.', size: 'How wide a bar is.', rest: 'What it says while there is nothing to hear.',
    },
    methods: { 'set(levels: Partial<Levels>): void': 'New levels. It is made to be called in every frame.', 'clear(): void': 'Forgets the highest, and puts the light out.', 'fault(ms?: number, what?: string): void': 'Something broke up: it is striped for so long, and says it once.' },
    events: { over: ['{ value: number }', 'It went over for the first time since it was cleared.'], clear: ['null', 'A person cleared it.'] }, inside: 'range heights loudest keepsAside points says at percent heard wake tick telling reading marking scale',
  },
  'pro-state': {
    example: '<pro-state is="failed" look="word"></pro-state>',
    attributes: { is: ['off | on | hidden | busy | waiting | done | failed | warning | missing | unknown | live | recording | playing | stopped | paused | changed | new | proposed | locked | linked | automated | …', 'How it stands. `working` and `running` are `busy`, `good` is `done`, `error` is `failed`, and any other word says itself.'], label: 'Words of your own for it.', look: ['dot | pill | word', 'A small shape, a frame with the shape and the word, or the word alone in its colour.'], by: ['person | agent | outside', 'Who did it.'], spoken: 'A change of it is read out.' },
  },
  'pro-badge': {
    example: '<pro-badge count="3" at="corner" label="{n} new"><pro-button icon="comment" label="Messages"></pro-button></pro-badge>',
    attributes: { count: ['= number | string', 'How many, or a few letters.'], most: 'A higher count is written as this and a plus.', tone: ['neutral | alert', 'Its colour.'], dot: 'A dot in place of the number.', label: 'What it counts, for a screen reader: `{n} new`.', zero: 'It is there at 0 too.', at: ['corner', 'It hangs at the corner of what stands in it.'] },
    slots: { default: 'What it hangs at.' },
  },
  'pro-keycap': { example: '<pro-keycap keys="mod+shift+d"></pro-keycap>', attributes: { keys: 'Which keys. They are drawn as this machine writes them.', lights: 'It lights while the key is held.', apart: 'A cap for each key, also on a Mac.', always: 'It is there under a finger too, where keys are left out.' } },
  'pro-empty': {
    example: '<pro-empty heading="No clips yet" icon="film">Drop a video here.<pro-button slot="action" kind="first">Choose a file</pro-button></pro-empty>',
    attributes: { kind: ['nothing | offer | gone', 'Nothing is there yet, something can be done here, or what was there is gone.'] }, slots: { default: 'A sentence on what to do.', action: 'The button that does it.' },
    events: { place: ['Carried', 'With `accepts`: something was put down here.'] },
  },
  'pro-value': {
    example: '<pro-value label="Loudness" value="-14.2" unit="LUFS" note="target −14"></pro-value>',
    attributes: { value: 'What was measured. Empty is not known.', of: 'What it is a part of: `3 / 12`.', note: 'A few words under it.', tone: ['good | warn | danger', 'Its colour.'], trend: ['up | down', 'Which way it goes.'], flat: 'The label stands before it, and those under each other line up by their point.', copy: 'A press copies it.', level: 'A bar under it, from 0 to 1.', busy: 'It is being worked out. A text says so in words of your own.' },
    methods: { 'set(value: number | string): void': 'A new value. It is made to be called in every frame.' }, inside: 'number line',
  },
  'pro-progress': {
    example: '<pro-progress label="Export" value="40" left="75"></pro-progress>',
    attributes: { value: 'How far it is, 0 to 100. Without it nobody knows.', left: ['= string', 'How many seconds it still takes, or `auto` to work that out from its pace.'], stop: 'The words of its button, empty for none.', state: ['waiting | running | done | failed | stopped', 'How it stands.'], done: 'What it says once it is done.', why: 'What went wrong.', note: 'What it is at now.', since: 'When it began, as `Date.now()` has it.', bare: 'Only the line.', big: 'Larger, for a page of its own.', under: 'How far it is stands under its line, for a narrow place where its name needs the room.' },
    properties: { percent: ['number | null', 'How far it is, in whole percent.'], remains: ['string', 'What is left, in words.'] },
    events: { stop: ['null', 'Its button was pressed. The app stops it.'] }, slots: { action: 'What can be done once it is done or has failed.' }, inside: 'how pace keepsAside words',
  },
  'pro-jobs': {
    example: '<pro-jobs label="Jobs" open><pro-progress label="Export" value="40"></pro-progress><pro-progress label="Upload" state="waiting"></pro-progress></pro-jobs>',
    attributes: { open: 'It stands as a list, for a pane. Without it, it is one ring with a list behind it.', asBar: 'Shows the first of them by its name, for a line at the foot.', linger: 'How long one that is done stays, in thousandths of a second.' },
    properties: { jobs: ['ProProgress[]', 'The jobs in it.'] }, events: { stop: ['null', 'From the one that shall stop: ask `e.target`.'], remove: ['{ items: string[] }', 'One that is done has left the list.'] },
    slots: { default: 'A `pro-progress` for each.' }, inside: 'sweep slot-failed',
  },
  'pro-dialog': {
    example: '<pro-dialog id="rename" heading="Rename the project"><pro-text label="Name" value="First cut"></pro-text><pro-button slot="foot" data-pro-close>Cancel</pro-button><pro-button slot="foot" kind="first" data-pro-close="save">Rename</pro-button></pro-dialog><pro-button data-pro-opens="rename">Rename…</pro-button>',
    attributes: { heading: 'Its title.', note: 'A few words after the title.', size: ['small | medium | large | full', 'How large it is.'], width: 'How wide it is, in place of `size`: a number in points, or a length such as `60vw`. It is never wider than the window.', kind: ['sheet | question | side | beside', 'A window over the work, a question that is answered by its buttons, a panel at the side, or a window beside the work: that can still be used, and Escape closes the window only from inside.'], modal: 'With `kind="side"` or `"beside"`: the work behind it waits.', busy: 'It works on what was asked, and does not close.', changed: 'Something in it is not kept yet: a press beside it does not close it.', hidesClose: 'Leaves out its cross, where a button in its foot is the way out.' },
    properties: { isModal: ['boolean', 'Whether the work behind it waits.'] },
    methods: {
      'show(opener?: Element | null): void': 'Opens it. The focus goes back to `opener` afterwards.', 'close(value?: string | null, how?: How): void': 'Closes it, without asking.', 'ask(how: How, value?: string | null, sure?: boolean): void': 'Closes it if nobody says no at `beforeclose`.',
      'static ask(what: Question): Promise<boolean>': 'Asks a question and gives the answer: `if (await ProDialog.ask({ heading: "Delete 3 clips?", yes: "Delete", danger: true })) …`.',
      "static ask(what: Question & { other: string }): Promise<'yes' | 'other' | 'no'>": 'With a third way out the answer is a word.',
    },
    events: { beforeclose: ['{ how: How; value: string | null }', 'It is about to close. `preventDefault()` keeps it open.'], closed: CLOSED }, slots: { default: 'What it asks for.', foot: 'Its buttons. One with `data-pro-close="save"` closes it with that value.', state: 'At the right of its head.', over: 'What `keepOver` puts there.' }, inside: 'key edges sized_ leave_ up_ raise_',
  },
  'pro-popover': {
    example: '<pro-popover heading="Shadow"><pro-button slot="open">Shadow</pro-button><pro-slider label="Blur" value="12"></pro-slider></pro-popover>',
    attributes: { for: 'The id of what it stands beside, where nothing is in its slot `open`.', side: ['below | above | left | right', 'Where it opens.'], align: ['start | middle | end', 'Which edges stand on one line.'], label: 'What a screen reader calls it, where it has no head.', arrow: 'A small triangle points at what it belongs to.', pin: 'It can be pinned: then it stays, and is moved by its head.', controlled: 'The app opens and closes it, and a press on what it stands beside is the app’s to answer.' },
    properties: { anchor: ['Element | null', 'What it stands beside.'] },
    methods: { 'show(at?: Element | { x: number; y: number } | null): void': 'Opens it.', 'close(): void': 'Closes it.', 'toggle(): void': 'Opens or closes it.' }, events: { closed: CLOSED }, slots: { open: 'The button that opens it.', default: 'What stands in it.' }, inside: 'showing stand opened closed fix unpin leave_ points',
  },
  'pro-ask': {
    example: '<pro-ask text="Delete this take?" yes="Delete" danger><pro-button kind="danger">Delete</pro-button></pro-ask>',
    attributes: { text: 'The question.', yes: 'The word that does it.', no: 'The word that does not.', danger: 'It destroys something.', field: 'Asks for something written, by this name.', value: 'With `field`: what stands in it.' },
    properties: { check: ['((text: string) => string | null | undefined | void | Promise<string | null | undefined | void>) | null | undefined', 'With `field`: says why a text will not do, at once or later, or nothing.'], asking: ['boolean | undefined', 'The question is there now.'] },
    methods: { 'ask(): void': 'Asks, as a press on what stands in it.', 'answer(yes: boolean): Promise<void>': 'Answers, as a press on one of its two.' },
    events: { answer: ['{ yes: boolean; value?: string }', 'It was answered.'] }, slots: { default: 'The button that asks first.' }, inside: 'text_ refuse',
  },
  'pro-drawer': {
    example: '<pro-drawer id="adjust" label="Adjust"><pro-slider label="Warmth"></pro-slider></pro-drawer><pro-button data-pro-opens="adjust">Adjust</pro-button>',
    attributes: { label: 'What stands at its head.', labelPage: 'What it is called by the page of its tabs that is shown, as `{page} settings`. The button that opens it says the page it opens at.', for: 'The ids of what is chosen in, parted by spaces: over the work it opens at the page that has the name of what was chosen last.', below: 'In a window narrower than this it comes over the work.', side: ['right | left', 'At which side it stands.'], stops: 'How tall it comes to rest from below, in percent of the window.' },
    methods: { 'show(): void': 'Opens it.', 'close(value?: string | null, how?: How): void': 'Closes it.' }, events: { closed: CLOSED }, slots: { default: 'What stands in it.' }, inside: 'place',
  },
  'pro-split': {
    example: '<pro-split size="30" folds="a" style="height: 200px"><div slot="a">Media</div><div slot="b">Preview</div></pro-split>',
    attributes: {
      size: 'How large the first pane is, in `unit`.', fingerSize: 'How large it is at first where a finger works, in `unit`.', unit: ['% | px', 'What `size` is counted in.'], min: 'The least that each pane may be, in points.', minA: 'The least of the first pane.', minB: 'The least of the second pane.', max: 'The most of the pane that has the size, in points.', step: 'How far an arrow goes. At 0 it is ten points.', down: 'One pane stands under the other.', fromEnd: 'The size is that of the second pane.', label: 'What the line between them is called.',
      foldUnder: 'In a window narrower than this the pane with the size leaves the row, and its `pro-drawer` comes over the other one.', folds: ['a | b', 'This pane can be put away.'], folded: ['a | b', 'This pane is away.'], snaps: 'Where the line takes hold, in points or percent: `240 50%`.',
    },
    methods: { 'set(size: number): void': 'A new size, and tells `input`.', 'alone(pane: "a" | "b" | Element): void': 'One pane has the window, however many splits it stands in.', 'back(): void': 'Puts all as it was before `alone()`.', ...back('number') },
    events: { ...hand(), input: '{ value: number }', change: '{ from: number; to: number }', fold: ["{ open: boolean; value: 'a' | 'b'; alone?: boolean }", 'A pane went away or came back. `alone` when `alone()` did it.'] }, slots: { a: 'The first pane.', b: 'The second pane.' }, inside: 'whole px fits ends gone pressed of go put told tellsFold',
  },
  'pro-tabs': {
    example: '<pro-tabs value="mix" label="Panes"><div tab="mix" data-label="Mix" data-icon="sound">The mix</div><div tab="look" data-label="Look" data-count="2">The look</div></pro-tabs>',
    attributes: { value: 'The page that is shown.', none: 'A press on the chosen one puts its page away.', side: ['left | right', 'The bar stands at the side.'], icons: 'Shows only the drawings, where all have one.', named: ['chosen', 'Only the chosen one has its name on the bar, beside its drawing. The others show theirs alone and have their name as their tip. Where there is no room the name gives way, and no drawing does.'], adds: 'Has a + that tells `add`.', order: 'The tabs can be dragged to another place.', manual: 'The arrows only go to a tab, and Enter shows it.', alone: 'The bar alone: what its tabs show stands elsewhere on the page.' },
    properties: { pages: ['HTMLElement[]', 'The pages in it.'], values: ['string[]', 'Their values, in order.'] },
    methods: { 'choose(value: string): void': 'Shows a page, as a press on its tab.', 'close(value: string): void': 'Asks to close a page, as its cross does.', 'rename(value: string): void': 'Begins writing its name.', 'restore(value: { values: string[] }): void': 'Puts the tabs in this order again.' },
    events: { ...hand(), beforechange: ['{ from: string; to: string }', 'Before another page is shown. `preventDefault()` keeps it as it is.'], choose: ['{ value: string }', 'Another page is shown.'], 'close-tab': ['{ value: string; next: string }', 'Its cross was pressed. The app takes the page away, or says no with `preventDefault()`. `next` is shown after it.'], rename: ['{ value: string; from: string; to: string }', 'It has another name.'], add: ['null', 'The + was pressed.'], refused: WHY, input: "{ value: string[]; prop: 'values' }", change: ["{ from: { values: string[] }; to: { values: string[] }; prop: 'values' }", 'They have another order.'] },
    slots: { default: 'An element with `tab="value"` for each page.', 'icon-': 'With the value of a page after it, a drawing of your own for that page: `<svg slot="icon-mix">`, in place of `data-icon`.', end: 'At the end of the bar.' },
    on: { '[tab]': { 'data-label': 'The name on its tab.', 'data-icon': 'A drawing before it.', 'data-count': 'How many there are in it.', 'data-dot': 'There is something new.', 'data-level': 'A level in the tab, 0 to 1.', 'data-state': 'How it stands, as `pro-state` has it.', 'data-busy': 'It works on something.', 'data-closes': 'It has a cross.', 'data-rename': 'A double click writes its name.', disabled: 'It is off, and `data-why` says why.' } },
    inside: 'page off key place moves opens words signs fit nearer tips whole stop',
  },
  'pro-line': {
    example: '<pro-list label="Media" value="a"><pro-line value="a" label="Interview" icon="film" note="12:04"></pro-line><pro-line value="b" label="Cutaways" parent><pro-line value="c" label="Street"></pro-line></pro-line></pro-list>',
    attributes: {
      value: 'What it stands for.', shown: 'Its eye is open: it is in the picture.', count: ['= number | string | null', 'How many there are in it, or a few letters.'], level: ['= number | string | null', 'A level from 0 to 1, or a word.'], state: ['missing | changed | new | playing | …', 'A sign at its end, as `pro-state` has it.'], depth: 'How deep it stands in a tree that is written flat.', parent: 'Others may stand in it, also while there are none.', open: 'What stands in it is seen.', middle: 'A name that is too long is cut in its middle.', confirm: 'Asks this before it is taken away.', switch: 'It has a power sign that turns it `on` and off.',
    },
    properties: { list: ['ProList | null', 'The list it stands in.'], text: ['string', 'The words on it.'], lines: ['ProLine[]', 'The lines in it.'] },
    methods: { 'rename(): void': 'Begins writing its name.' },
    events: { input: '{ value: unknown; prop: string }', change: ["{ from: LineTold; to: LineTold; prop: 'shown' | 'star' | 'label' | 'on' }", 'Its eye, its star, its name or its power sign was changed. It bubbles through the list.'], fold: [FOLD, 'What stands in it was folded or opened.'], refused: WHY },
    slots: { default: 'Its words, where there is no `label`, and the lines in it.', lead: 'Before its name, in place of a drawing.', tools: 'Buttons at its end.' }, inside: 'asks slot-kids',
  },
  'pro-list-head': {
    example: '<pro-list label="Sounds"><pro-list-head label="Drums" count="2"></pro-list-head><pro-line value="k" label="Kick"></pro-line><pro-line value="s" label="Snare"></pro-line></pro-list>',
    attributes: { count: ['= number | string | null', 'How many there are, or a few letters.'], open: 'The lines under it are seen.' }, events: { fold: [FOLD, 'It was folded or opened.'] }, slots: { default: 'Its name, where there is no `label`.', note: 'What is said of what is under it, or picks it: it follows the name.', tools: 'Buttons at its end.' }, inside: 'text',
  },
  'pro-list': {
    example: '<pro-list label="Media" value="a" many><pro-line value="a" label="Interview" icon="film"></pro-line><pro-line value="b" label="Street" icon="film"></pro-line></pro-list>',
    attributes: {
      value: 'The one that was chosen last.', empty: 'What it says while there is nothing in it.', many: 'Several can be chosen.', manual: 'The arrows only go to a line, and Space chooses it.', order: 'Its lines can be put in another order.', eyes: 'A line has an eye.', stars: 'A line has a star.', moves: 'Each line has two arrows that move it one place.', showNames: 'F2 or a double click writes a name.', middle: 'Names that are too long are cut in their middle.', choosing: 'Each line has a tick, for choosing many with a finger.',
      kind: 'What its lines are when they are carried out, such as `media`.', sort: 'What it is sorted by, in a word: then it is not ordered by hand.', searching: 'It is empty because of what is searched for.', rowHeight: 'How high a line is, for thousands from `items`. Without it one is measured.',
    },
    properties: {
      items: ['object[]', 'What its lines are made from, each with a `value`. Only those in view are on the page, so it may be thousands.'], line: ['(item: any) => Partial<ProLine> | ProLine', 'Gives the properties of a line for one of `items`. Without it an item is these properties itself.'], values: ['string[]', 'The chosen ones.'],
      arrangement: ['Arrangement', 'The values in their order, or in a tree where each stands. Set it to put them so.'], lines: ['ProLine[]', 'The lines on the page.'],
    },
    methods: { 'choose(value: string, how?: { more?: boolean; run?: boolean }): void': 'Chooses one as a person does: `more` adds it, `run` takes all from the last one to here.', 'aim(value: string): void': 'Marks the line of what is pointed at elsewhere.', 'restore(from: { arrangement: Arrangement } | { shown: Record<string, boolean> }): void': 'Puts back what a `change` told, and tells `input`.' },
    events: {
      choose: ['{ value: string; values: string[] }', 'Others are chosen now.'], use: ['{ value: string }', 'One was pressed twice, or Enter was.'], aim: ['{ value: string }', 'The pointer or the focus is on this one, or on none.'], input: '{ value: unknown; prop: string }',
      change: ["{ from: { arrangement: Arrangement } | { shown: Record<string, boolean> } | LineTold; to: { arrangement: Arrangement } | { shown: Record<string, boolean> } | LineTold; prop: 'arrangement' | 'shown' | 'star' | 'label' | 'on' }", 'They have another order, several were shown or hidden at once, or a line of it was changed: then `e.target` is that line.'],
      remove: ['{ values: string[] }', 'Delete was pressed. The app takes them away.'], fold: [FOLD, 'A line or a heading in it was folded.'], place: ['Carried & { before: string | null; into: string | null }', 'Something from elsewhere was put down here.'], refused: WHY,
    },
    slots: { default: 'A `pro-line` for each, and a `pro-list-head` before those that fold together.', empty: 'What is said while there is nothing in it.', none: 'What is said while a search finds nothing.', busy: 'What is said while it is being read.', failed: 'What is said when that went wrong.' },
    inside: 'rows ways isTree nested tall under deep taken pick press use isOpen fold folds key go stop takeOut level up branch move put place why along keyed shift deeper lift lifted unmark over land showed shows alone probe sight fill',
  },
  'pro-panel': {
    example: '<pro-panel heading="Tone" switch on count="2"><pro-row label="Mode"><pro-segment value="soft"><option value="soft">Soft</option><option value="hard">Hard</option></pro-segment></pro-row></pro-panel>',
    attributes: {
      fixed: 'It does not fold.', note: 'A few words after its heading.', summary: 'What stands there in place of `note` while it is folded.', count: ['= number | string | null', 'How many there are in it, or a few letters.'], state: ['on | busy | done | failed | warning | …', 'A sign in its heading, as `pro-state` has it.'], changed: 'Something in it is not as it was at first: an arrow tells `reset`.', light: 'Without a frame, for a panel in a panel.', headingLevel: 'Which level its heading has on the page, 1 to 6.', switch: 'It has a power sign that turns it `on` and off.', sideways: 'Folded, it is a thin strip at the side.',
      busy: 'It shows this in place of what is in it. A text says what.', failed: 'It shows this in place of what is in it.', empty: 'It shows this in place of what is in it, while there is nothing.', floating: 'It is a small window over the work.', x: 'How far a floating one stands from the left.', y: 'How far a floating one stands from the top.', w: 'How wide a floating one is.', h: 'How high a floating one is.',
    },
    properties: { place: ['Place', 'Where a floating one stands.'] },
    events: {
      ...hand(), fold: FOLD, reset: ['null', 'The arrow of `changed` was pressed.'], input: '{ value: Place | boolean; prop: string }', change: ["{ from: { on?: boolean; place?: Place }; to: { on?: boolean; place?: Place }; prop: 'on' | 'place' }", 'Its power sign was pressed, or a floating one was moved. A `change` of a control in it comes through it too: ask `e.target`.'],
      dock: ["{ side: 'left' | 'right' | 'bottom' }", 'A floating one was let go of at an edge of the window.'], closed: ['{ how: How; value: null }', 'A floating one was closed.'],
    },
    slots: { default: 'The controls.', tools: 'Buttons in its heading.', actions: 'Buttons in its heading, after the tools.', action: 'The button beside `failed` or `empty`.' }, inside: 'press floats stand',
  },
  'pro-row': {
    example: '<pro-row label="Position" hint="From the middle of the picture"><pro-field short="X" value="0" unit="px"></pro-field><pro-field short="Y" value="0" unit="px"></pro-field></pro-row>',
    attributes: { hint: 'A sentence under them, that is read out with the label.', note: 'A word or two beside them.', for: 'The id of the control its label presses, where that does not stand in it.', top: 'The label stands at the top, beside something high.', changed: 'It is not as it was at first: an arrow tells `reset`.', value: 'A text to be read, in place of a control.', stack: 'The label stands over them.' },
    events: { reset: ['null', 'The arrow of `changed` was pressed.'] }, slots: { default: 'The controls.', label: 'A `<label for>` of the app, in place of `label`: it names its control to a screen reader, and the row is no group then.' }, inside: 'own',
  },
  'pro-pages': {
    example: '<pro-pages value="main"><section page="main" heading="Settings"><pro-button data-pro-page="keys">Keys</pro-button></section><section page="keys" heading="Keys">Every key.</section></pro-pages>',
    attributes: { value: 'The page that is shown.' }, properties: { pages: ['HTMLElement[]', 'The pages in it.'] }, methods: { 'go(page: string): void': 'Goes into a page.', 'back(): void': 'Goes back to the one before.' }, events: { choose: ['{ value: string }', 'Another page is shown.'] },
    slots: { default: 'An element with `page="name"` and a `heading` for each. `data-pro-page="name"` on a button in one goes to it.', tools: 'Buttons at the end of its head.' }, inside: 'turn',
  },
  'pro-palette': {
    example: '<pro-palette><pro-item value="split" keys="s" icon="cut">Split</pro-item><pro-item value="tempo" takes="number" unit="BPM" min="20" max="300">Tempo</pro-item></pro-palette>',
    attributes: { keys: 'What opens it.', keep: 'Remembers the ones used last, in this browser, under this name.', free: 'Offers what was typed as it is: `Ask the agent: {words}`.', keysFrom: 'Has the keys of the page too, such as `page`.', modal: 'The work behind it waits.', stays: 'It stays open after a command.' },
    properties: { sources: ['{ label?: string; find(words: string): (Choice | Element)[] | Promise<(Choice | Element)[]> }[]', 'Where else it finds, at once or later.'], table: ['ProKeys | undefined', 'Whose keys it has, where that is not the table of the page.'], items: ['ProItem[]', 'The lines in it.'] },
    methods: { 'show(): void': 'Opens it.', 'close(value?: string | null, how?: How): void': 'Closes it.' },
    events: { pick: ['{ value: string; item: Element | Choice | null; argument?: string | number; words?: string }', 'A command is to be run. `argument` is what was typed behind it, `words` what was typed for `free`.'], aim: ['{ item: Element | Choice | null; value: string }', 'A line is lit.'], refused: WHY, closed: CLOSED },
    slots: { foot: 'At its foot.' },
    on: { 'pro-item': { takes: 'It takes something typed behind its name: `number`, `text` or `choice`.', unit: 'The unit of that number.', min: 'The least it can be.', max: 'The most it can be.', keywords: 'Other words it is found by.' }, 'any control': { command: 'It is in the palette too, and is pressed from there.' } },
    inside: 'commands seek waits find choices with fill light key into take runs byKey now',
  },
  'pro-bar': {
    example: '<pro-bar label="Edit"><pro-button icon="cut" label="Split" keys="s"></pro-button><hr><pro-button icon="undo" label="Undo" gives="2"></pro-button><pro-button slot="end" kind="first">Export</pro-button></pro-bar>',
    attributes: { kind: ['tools | title | status | head', 'A row of tools, the bar at the top of a window, the line at its foot, or the head of a pane.'], down: 'They stand under each other.', showNames: 'The names of its groups are drawn.', wrap: 'Goes on to a second line, and has no menu.', movesWindow: 'In the window of an app, it is what the window is dragged by.', inset: 'So many points stay free at the left, for the buttons of the window.' },
    slots: { default: 'Buttons, groups, controls, and `hr` for a line.', start: 'At its beginning.', context: 'What is about what is chosen now.', end: 'At its end.' }, on: { 'any child': { gives: 'Which goes into the menu first: the highest. `never` always stays, and `always` stands in the menu at every width: for what is seldom used.' } },
    inside: 'units order pad rest more hides controls mark key renew fit wants apply gathers wordless lit buttons lists home slot-pro-more',
  },
  'pro-trail': { example: '<pro-trail><option value="film">Film</option><option value="act">First act</option><option value="scene">The street</option></pro-trail>', events: { pick: ['{ value: string }', 'A name was pressed: go back there.'] }, slots: { default: 'An `<option value>` for each, the outermost first.' }, inside: 'fit' },
  'pro-notice': {
    example: '<pro-notice kind="warning" heading="Two files are missing" removable>They were moved or renamed.<pro-button slot="action">Find them</pro-button></pro-notice>',
    attributes: { kind: ['info | done | warning | error | failed | offer', 'What it is about, by a colour and a sign.'], slim: 'One line.', banner: 'As wide as the window, without round corners.', quiet: 'It is not read out as it comes.', anchor: 'A selector: it stands under that, as the reason of it.', count: 'It came so many times.' },
    methods: { 'show(): void': 'Opens it again.', 'close(value?: string | null, how?: How): void': 'Closes it.' }, events: { closed: CLOSED }, slots: { default: 'What it says.', action: 'What can be done about it.' }, inside: 'stand fit',
  },
  'pro-toasts': {
    example: '<pro-toasts></pro-toasts>',
    attributes: { place: ['bottom | top | bottom-right | top-right | …', 'Where they stand.'], most: 'So many are seen at once, the others wait behind them.' },
    properties: { notices: ['ProNotice[]', 'The messages that are there.'] },
    methods: {
      "say(text: string, how?: { kind?: ProNotice['kind']; heading?: string; action?: { label: string; run(): void }; history?: ProUndoStack; time?: number; id?: string }): { element: ProNotice; close(): void; set(text: string, how?: { kind?: ProNotice['kind']; heading?: string; time?: number }): void }": 'Says something for a moment. `action` is a button, `history` makes it Undo for as long as that step is the last one, and `time` is in thousandths of a second: 0 stays.',
      'close(notice?: ProNotice, how?: How): void': 'Closes one, the newest unless said.', 'clear(): void': 'Closes all of them.',
    },
    events: { closed: ['{ how: How; value: string | null; notice: ProNotice }', 'One has left. `value` is the `id` it was given.'] }, slots: { default: 'A `pro-notice` that the app puts in itself.' }, inside: 'tell lasts wait enter leave sync stand',
  },
  'pro-info': {
    example: '<pro-info></pro-info>', attributes: { label: 'What a screen reader calls it.', for: 'The id of the part of the page it explains. Without it that is all of it.' }, slots: { default: 'What it says while nothing is under the pointer.' }, inside: 'covers meet explain',
  },
  'pro-hints': {
    example: '<pro-hints rest="Drag a clip onto the timeline"></pro-hints>', attributes: { rest: 'What it says while nothing is under the pointer.', finger: 'The same for a finger. Without it `rest` is said as a finger does it.' }, methods: { 'news(text: string): void': 'Says something for four seconds.' }, slots: { start: 'Before it.', end: 'After it.' },
    on: { 'anything on the page': { 'data-pro-hint': 'Lines of your own for it: `⇧: Finer|Esc: Puts it back`.' } }, inside: 'follow find lines touched',
  },
  'pro-help': {
    example: '<pro-help keep="my-app"><script type="application/json">{ "split": { "label": "Split", "how": "Cuts the clip at the playhead in two.", "keys": "s" } }</script></pro-help>',
    attributes: { on: 'Help mode: what is pointed at is explained, and a press does nothing else.', open: 'How do I…? is open.', keys: 'What turns Help mode on and off.', askKeys: 'What opens How do I…?', agent: 'There is an agent to ask: `ask` tells what.', agentWhy: 'Why the agent cannot be asked now.', keep: 'Remembers what was tried, in this browser, under this name.', label: 'What stands at the head of the search.' },
    methods: { 'show(text?: string): void': 'Opens How do I…?, with these words in the field.', 'close(value?: string | null, how?: How): void': 'Closes it.', 'turn(on: boolean): void': 'Goes into Help mode or out of it, as a person does.' },
    events: { change: ["{ from: { on: boolean }; to: { on: boolean }; prop: 'on' }", 'Help mode went on or off. This does not bubble.'], ask: ['{ text: string; id?: string }', 'The agent is asked this. Nothing is sent by itself.'], closed: CLOSED }, slots: { default: 'The book of the app, as JSON in a `<script type="application/json">`.' }, inside: 'read askAgent fill light key take',
  },
  'pro-undo': {
    example: '<pro-undo></pro-undo>', attributes: { label: 'What it undoes, for a screen reader.' }, properties: { history: ['ProUndoStack | null', 'What it follows, where that is not the history of the page.'] }, inside: 'follow',
  },
  'pro-history': {
    example: '<pro-history></pro-history>', attributes: { me: 'What the person here is called in it.', who: 'Shows only the steps of this one.' }, properties: { history: ['ProUndoStack | null', 'What it follows, where that is not the history of the page.'] }, events: { pick: ['{ value: number }', 'It went to this step.'] }, inside: 'lines go unfold follow',
  },
  'pro-keys-sheet': {
    example: '<pro-keys-sheet></pro-keys-sheet>', attributes: { keys: 'What opens it.', heading: 'Its title.', editable: 'A person can give a command another key.' }, properties: { table: ['ProKeys', 'Whose keys it shows, where that is not the table of the page.'] },
    methods: { 'show(): void': 'Opens it.', 'close(value?: string | null, how?: How): void': 'Closes it.' }, events: { change: ['{ from: Record<string, string>; to: Record<string, string>; prop: string; label: string }', 'A command has another key. Keep `to`, and give it to `setKeys` the next time.'], closed: CLOSED }, inside: 'entries line press set restore',
  },
  'pro-entry': {
    example: '<pro-log label="Chat"><pro-entry by="me" time="2026-05-04T10:12">Cut the pauses.</pro-entry><pro-entry label="Agent" time="2026-05-04T10:13">I took out nine.</pro-entry></pro-log>',
    attributes: { by: ['them | me | app', 'Who said it.'], label: 'The name of who said it.', time: 'When, as `2026-05-04T10:12`.', state: ['sending | sent | failed | streaming | waiting', 'How it stands. A `waiting` one can be taken back.'], heading: 'What it is about, for a step.', foldable: 'It folds under its heading.', took: 'How long it took, in seconds.' },
    properties: { date: ['Date | null', 'When, as a date.'], words: ['string', 'What it says.'] }, methods: { 'append(...parts: (string | Node)[]): void': 'Adds words as they come, without drawing the rest again.' },
    events: { fold: FOLD, 'take-back': ['{ text: string }', 'A `waiting` one is taken back. The app takes it away.'] }, slots: { default: 'What was said.', tools: 'Buttons over its corner.', card: 'What was made, under the words.', action: 'What can be done about a failure.', reactions: 'What others think of it.' }, inside: 'speak',
  },
  'pro-log': {
    example: '<pro-log label="Export" as-lines style="height: 120px"></pro-log>',
    attributes: { noun: 'What it counts as it comes, for several of them: `messages`.', follows: 'It stays at its foot as it grows, until a person scrolls up.', asLines: 'It is the lines of a job, for `print()`.', most: 'So many lines are kept.', for: 'The id of the field it belongs to: ↑ in it brings back what was said last.', open: 'Folded, it is one line with the last that came.' },
    properties: { entries: ['ProEntry[]', 'What stands in it.'] }, methods: { "print(text: string, level?: '' | 'quiet' | 'good' | 'warning' | 'error' | (string & {})): void": 'One more line, or several.', 'clear(): void': 'Takes the lines out.', 'toFoot(): void': 'Goes to its foot.' },
    events: { again: ['{ entry: ProEntry; text: string }', '↑ was pressed in the empty field: put this in it.'], fold: FOLD }, slots: { default: 'A `pro-entry` for each.' }, inside: 'at came count keep settle trim again line',
  },
  'pro-drop': {
    example: '<pro-drop accepts="audio/*" label="Drop sounds here" many></pro-drop>',
    attributes: { label: 'What it says.', many: 'Several at once.', most: 'So many megabytes a file at the most.', over: 'A file is held over it now. It says this itself.', accepts: 'Files such as `image/*,.pdf`, or kinds of your own such as `clip`. Without it, any file.' }, methods: { 'choose(): void': 'Opens the window of the system.' },
    events: { place: ['Carried & { files: File[]; refused: { name: string; why: string }[]; sifted: true }', 'These came, and those were not taken.'] }, slots: { default: 'What stands in it, in place of its words.' }, inside: 'took takes shut suits would lands',
  },
  'pro-file': {
    example: '<pro-file label="Cover" name="cover" accepts="image/*" kind="field"></pro-file>',
    attributes: { accepts: 'Files such as `image/*,.pdf`, or kinds of your own such as `clip`. Without it, any file.', many: 'Several at once.', most: 'So many megabytes a file at the most.', value: 'The names of what was chosen.', kind: ['button | field', 'A button, or a field with the name in it.'], folder: 'Chooses a folder with all that is in it.', over: 'A file is held over it now. It says this itself.' },
    properties: { files: ['File[]', 'What was chosen.'], names: ['string', 'Their names, in words.'] }, methods: { 'choose(): void': 'Opens the window of the system.', ...back('string') }, events: { input: '{ value: string }', change: '{ from: string; to: string }', refused: WHY }, inside: 'formState takes give words shut suits would lands',
  },

  // ---- time
  'pro-timeline': {
    example: `<pro-timeline id="cut" length="24" snap grid="auto" style="height: 220px">
  <pro-mark slot="marks" time="6" label="Verse"></pro-mark>
  <pro-lane label="Voice" controls="mute solo">
    <pro-clip id="take-1" label="Take 1" start="1" end="9"></pro-clip>
  </pro-lane>
  <pro-lane label="Music" color="3">
    <pro-clip id="song" label="Song" start="0" end="20" fade-out="3"></pro-clip>
  </pro-lane>
</pro-timeline>`,
    attributes: {
      length: ["= number | 'auto' | null", 'How long all of it is, in seconds. `auto` is as long as what is on it.'], zoom: 'Points for one second.', snap: 'What is moved is pulled to edges, marks, the playhead and the grid.', endHandle: 'The end of the whole can be dragged on the ruler.',
      playing: 'It runs. The app moves `time`, and the view follows.', follow: ['page | smooth | off', 'How the view goes along with the playhead.'], followWaits: 'The person looked elsewhere, so the view waits. It says this itself.', start: 'Where play starts, drawn as a line.', cue: 'Where the cue stands, drawn as a line.',
      emptyPress: ['clear | seek | both', 'What a press on an empty place does: nothing is chosen any more, the playhead goes there, or both.'], emptyDrag: ['box | range', 'What a drag on an empty place does.'],
      ranges: 'The upper half of the ruler takes a range, for an export or a cut.', rangeStart: 'Where the range begins, in seconds.', rangeEnd: 'Where the range ends, in seconds.',
      tool: ['select | paint | erase | razor | slip | automate', 'What the hand has.'], paintsOver: 'The brush paints over what is there, and `edit` says in `over` what that was.', double: ['erase', 'With `erase` a double click of the brush takes a clip off.'], overlap: ['allow | refuse | replace', 'What happens where one clip lies on another. With `replace` what is under it is cut.'],
      ripple: ['off | on | all', 'What comes after goes along: on the same lane, or on all.'], gaps: 'An empty stretch between two clips can be chosen and closed. In the markup `gaps="always"` puts a button in each of them.', edits: 'Which keys it hears, by the names of the commands: `all`, or some of them such as `split remove`.', accepts: 'Kinds of things that can be put down here, such as `sound picture`.',
      head: 'How wide the heads of the lanes are, in points.', keyStep: 'How far an arrow moves a clip, in seconds or beats.', readonly: 'It is read and not changed. A clip, a mark, a lane and what else stands on it can still be chosen, opened and copied. A person still plays, seeks and looks, and says by Mute, Solo and the eye of a lane what they hear and see.', chooses: 'What stands on it can be chosen. With `false` nothing is, by a hand or by keys: a press on a clip does what it does beside it, and a mark is still gone to. Switched off, it lets go of what was chosen.', aside: 'The playhead is drawn as a dashed line, for a place that only looks.', cuts: 'Every cut has a button that asks for a transition.', laneScale: 'How much taller all lanes are.', wheel: ['time', 'With `time` a plain wheel goes along in time, and with Shift from lane to lane.'],
    },
    properties: {
      lanes: ['ProLane[]', 'All lanes, from the top.'], clips: ['ProClip[]', 'All clips.'], marks: ['ProMark[]', 'All marks.'], chosen: ['ProClip[]', 'The clips that are chosen.'], chosenText: ['string', 'What is chosen, in words.'],
      last: ['number', 'How far the playhead can go.'], whole: ['number', 'The zoom at which all of it is in view.'], looped: ['Looped', 'The loop as `restore` takes it.'],
      tempos: ['{ time: number; tempo?: number; meter?: string }[]', 'Changes of tempo and meter on the way.'], places: ['{ time: number; label?: string; weight?: number }[]', 'Places of the app\'s own that pull, after all others.'], veils: ['{ start: number; end: number; lane?: ProLane }[]', 'Stretches that are not in play. They are dimmed, on one lane or on all.'],
      format: ['TimeWords | null', 'The app\'s own words for a time.'], brush: ['Brush | null', 'What the brush paints.'], rangeLanes: ['ProLane[] | null', 'The lanes that the range is on. `null` is all.'],
      view: ['TimelineView | undefined', 'How large the part of it is that is seen. It is not there until the timeline has a size.'],
    },
    methods: {
      'seek(time: number, free?: boolean): void': 'Puts the playhead there and tells `seek`. With `free` on no frame and no place that pulls.', 'zoomTo(zoom: number, left?: number): void': 'Zooms to so many points for a second, and scrolls to `left`, in points from the beginning. For a time that is `time * zoom`.', 'zoomBy(by: number, x?: number | null, dx?: number): void': 'Zooms so many times. What is under `x` of the window stays there.',
      'zoomStep(way: number): void': 'One step nearer (1) or further (−1), about the playhead.', 'fit(from?: number, to?: number): void': 'All of it, or a part, as wide as there is room. All of it does not scroll sideways then.', "reveal(time?: number, how?: 'nearest' | 'middle'): void": 'Brings a time into view. Without one, the playhead.', 'scrollFrom(time: number): void': 'Moves the view, so that it begins at this time.', 'goOn(): void': 'The view follows the playhead again.',
      'at(x: number): number': 'The time under a place of the window.', 'x(time: number): number': 'Where a time stands in the window.', 'choose(clip: ProClip | null, more?: boolean): void': 'Chooses a clip, or none. With `more` beside the others.', 'taller(by: number): void': 'All lanes one step taller (1) or lower (−1).', 'frame(time: number): number': 'The time of the frame that is nearest to this one.', 'measure(): void': 'Reads its size anew, now. It does so by itself when its size changes.',
      'setLoop(loop: Partial<Looped>): void': 'Sets the loop as a person does.', 'setRange(start: number | null, end: number | null, how?: { lanes?: ProLane[] | null; done?: boolean }): void': 'Sets the range and tells `range`.',
      'restore(value: any): void': 'Puts back what a `change` told, its `from` or its `to`: clips, marks, the order of lanes, the loop or keys.',
    },
    events: {
      ...hand(), refused: WHY, seek: ['{ time: number }', 'The person moved the playhead.'], zoom: ['{ zoom: number }', 'It was zoomed.'], follow: ['{ on: boolean }', 'The view stops following the playhead, or goes on.'],
      choose: ['{ value: string | null; values: string[]; clips: ProClip[]; lanes: ProLane[] }', 'Other clips or lanes are chosen, by their ids.'],
      input: ["{ value: unknown; prop: 'pieces' | 'lanes' | 'loop' }", 'As clips move, lanes change places or the loop is dragged.'],
      change: ["{ from: any; to: any; prop: string; how?: string }", 'Once, when it is done. It holds what was and what is of every clip, mark and transition it touched, and `how` says what was done: `move`, `start`, `end`, `cross`, `slip`, `fade`, `gain`, `mark`, `transition` or `ripple`.'],
      edit: ['Edit', 'Asks for what only the app can do, since the markup is its own: `do` is `add`, `split`, `duplicate`, `erase`, `crop`, `close` or `transition`.'],
      remove: ['{ clips: ProClip[]; marks?: ProMark[]; transitions?: ProTransition[]; close?: boolean; moves?: { clip: ProClip; start: number; end: number }[] }', 'These are to go. `moves` are those that close up.'],
      range: ['{ start: number | null; end: number | null; lanes: ProLane[] | null; done?: boolean }', 'A stretch of time is chosen. `done` when the hand lets go.'], gap: ['{ lane: ProLane; start: number; end: number }', 'An empty stretch is chosen.'], order: ['{ lane: ProLane; before: ProLane | null }', 'A lane was put before another, or last.'],
      open: ['{ clip: ProClip } | { transition: ProTransition }', 'One was pressed twice, or Enter on it.'], mark: ['{ mark: ProMark }', 'A mark was gone to.'], brush: ['{ clip: ProClip; brush: Brush }', 'The brush took this clip as its own.'],
      place: ['Carried & { lane: ProLane | null; time: number; before: ProLane | null; clip?: ProClip }', 'Something was put down on it. Without a lane it asks for a new one, and `clip` is a placeholder that it fills.'],
    },
    slots: { default: 'Lanes, one under the other.', marks: 'Marks on the ruler.', corner: 'What stands over the heads, after the time. While a `pro-transport` shows the time of this timeline, the time is there alone and the words here are a heading over the names of the lanes.', add: 'A button under the last head, for one lane more.', range: 'What can be done with a range. It stands beside it.', empty: 'What to do while there is nothing on it yet.', foot: 'A row under all of it, for an overview.' },
    on: {},
    inside: 'rows T help hintsFor rippling left upper snapped goes wheels most least fits room shows keepUp scrolled snaps nearest line pc tidy ghosts pick chose tellChosen saidChosen told ask near_ pointed loops ends_ nearerEnd pickLane nextLane showLane between order reorder shiftLane gapped stopAt stir settle size_ head_ viewed look seeAll retime ticks flags lines spare offers',
  },
  'pro-lane': {
    example: '<pro-lane label="Voice" note="2 takes" controls="mute solo lock" color="2" rows="auto"></pro-lane>',
    attributes: {
      kind: ['marks | group | …', 'What it holds. `marks` holds marks only, `group` holds lanes of its own, and a word of yours keeps clips from lanes of another kind.'], height: 'How high it is, where a lane is 48.', controls: ['of: mute solo record eye lock fold', 'The buttons on its head. Those that have no room are in a menu.'],
      muted: 'It is not heard.', solo: 'Only this one is heard.', armed: 'It is ready to record.', shown: 'It is seen. With `false` its eye is shut.', silent: 'It is not heard, since another lane is solo.', open: 'It is unfolded. Folded it is one thin row.', rows: 'So many rows, one over another, or `auto` for as many as its clips need.', tiles: 'Its clips stand edge to edge, as states do.', magnetic: 'It holds its clips together: no gap stays.', thin: 'It is a low one.', empty: 'What it says while nothing is on it.', link: 'Neighbours with the same word have one bracket over their heads.',
    },
    properties: {
      clips: ['ProClip[]', 'What stands on it.'], marks: ['ProMark[]', 'The marks on it.'], kids: ['ProLane[]', 'The lanes of a group.'], isGroup: ['boolean', 'It is a group.'],
      bands: ['Band[]', 'What is said about it over time, behind the clips. `value` from 0 to 1 is how high it is, and `sure` how sure: `false` is hatched, `null` was not looked at yet.'], faults: ['Fault[]', 'What is wrong with it, on its foot and in a strip under the ruler. A press goes there.'], heads: ['Playhead[]', 'Playheads of its own. They may be set in every frame.'],
    },
    methods: { 'rename(): void': 'Lets the person type its name.', 'restore(value: Partial<ProLane>): void': 'Puts back what a `change` told.' },
    events: {
      ...hand(), input: '{ value: unknown; prop: string }', change: ['{ from: Record<string, any>; to: Record<string, any>; prop: string; alone?: boolean }', 'Its name, its height or one of its buttons. `alone` where the button was pressed with Option: then the app turns the others off.'],
      fold: '{ open: boolean; value: string; lane: ProLane }', fault: ['{ lane: ProLane; fault: Fault }', 'A fault was pressed.'],
    },
    slots: { default: 'Clips, transitions and marks, and in a group its lanes.', tools: 'More on its head.', meter: 'A level under its name, where the lane is high enough.', under: 'Rows of `pro-automation`.' },
    inside: 'T plain box unit slim high sized sizes toFold flip byKey hue foot amounts tied settle crossed headed lists paint short sketch',
  },
  'pro-clip': {
    example: '<pro-clip id="take-2" label="Take 2" start="4" end="11.5" offset="1.2" source="30" fade-in="0.3" note="96 bpm" takes="3" chosen-take="2"></pro-clip>',
    attributes: {
      peaks: ['= PeaksOf | null', 'The wave of its whole source. In the markup numbers from 0 to 1, parted by commas.'], offset: 'Where in its source it begins, in seconds.', source: 'How long its source is. It cannot be made longer than that.', rate: 'How fast its source runs.', reversed: 'It runs backwards.', stretch: 'Its end stretches it, and does not show more of it.', loops: 'Its source goes round for as long as the clip lasts.',
      row: 'On which row of its lane, from 0.', rowSpan: 'So many rows high.', note: 'A few words after its name, such as `96 bpm`.', tags: ['= string | Tag[]', 'Short facts after its name, parted by `|`. They go first where it is narrow.'],
      look: ['media | plate | ghost | span | slopes | ramp | notes', 'How it is drawn: a piece of media, a plain plate, something that is not there yet, a stretch, a change that eases in and out, a rise from `from-level` to `to-level`, or notes.'], fromLevel: 'Where a ramp begins, from 0 to 1.', toLevel: 'Where a ramp ends, from 0 to 1.',
      fadeIn: 'How long it fades in, in seconds.', fadeOut: 'How long it fades out, in seconds.', curveIn: ['equal | line | slow | fast', 'How it fades in.'], curveOut: ['equal | line | slow | fast', 'How it fades out.'], levelLine: 'Has a line for its level, which is `gain`.',
      muted: 'It is not heard.', missing: 'Its file is not there. A text says so in words of your own.', isPlaceholder: 'It is still to come. Something put down on it fills it.', generated: 'Who or what made it, such as `Voice model`.', proposed: 'It is only proposed.', changedBy: 'Who changed it since you last looked. It is gone once the person chooses it.', sounding: 'It sounds now.', upcoming: 'It is the next to sound.', recording: 'It is being recorded.', reading: 'How much of it is read, from 0 to 1.',
      link: 'What it goes along with: clips with the same word move together.', away: 'How far it is out of step with what it goes along with, in seconds.', takes: 'So many takes lie behind it. A press goes to the next.', chosenTake: 'Which take it is, from 1.', found: 'It is one that a search found.',
    },
    properties: {
      lane: ['ProLane | null', 'The lane it stands on.'], length: ['number', 'How long it lasts, in seconds.'], whole: ['number', 'How long its source is.'], roomBefore: ['number', 'How far its start can still go outward, in seconds.'], roomAfter: ['number', 'How far its end can still go outward.'],
      behind: ['PeaksOf | null', 'A second wave, as an outline behind the first.'], notes: ['{ start: number; length: number; pitch: number }[]', 'Notes that are drawn in it, in the time of its source.'], hits: ['number[]', 'Where in its source something begins. Things snap to these.'], frames: ['{ time: number; url: string }[] | ((time: number) => string) | null', 'Pictures of its source, as a strip.'],
    },
    methods: { 'push(min: number, max: number): void': 'One more column of its wave, while it is recorded.', 'turnTake(by: number): void': 'Goes to another take.' },
    events: {
      take: ['{ clip: ProClip; from: number; to: number }', 'Another take is wanted.'], keep: ['{ clip: ProClip }', 'What was proposed is to stay.'], 'drop-it': ['{ clip: ProClip }', 'What was proposed is to go.'], seen: ['{ clip: ProClip }', 'One that somebody changed was looked at.'],
    },
    slots: { default: 'A `pro-automation` over it.' },
    inside: 'hue T media fades facts told words drift bit answer paint fit handles stops loud passes struck sketch slopes film',
  },
  'pro-transition': {
    example: '<pro-transition label="Dissolve" start="8.5" end="9.5"></pro-transition>',
    attributes: { kind: 'What it is called where it has no label.', side: ['both | before | after', 'Where it lies: over the cut, before it or after it.'] },
    properties: { lane: ['ProLane | null', 'The lane it stands on.'], cut: ['number', 'Where the two clips meet.'] },
    inside: 'title_ paint',
  },
  'pro-mark': {
    example: '<pro-mark slot="marks" time="12" label="Chorus" number="3" text="Louder from here"></pro-mark>',
    attributes: {
      label: 'Its name.', end: 'Where it ends, for a mark that is a stretch.', number: 'A number or a letter on it.', state: ['done | proposed | sent', 'What became of it.'], text: 'What it says in full, in its tip.', look: ['flag | pin | notch | seam | bracket', 'How it is drawn.'], by: ['person | agent | outside', 'Who made it. What an agent made is an outline with its sign.'],
      changedBy: 'Who changed it since you last looked.', line: 'A line goes down from it over the lanes.',
    },
    properties: { start: ['number', 'The same as `time`.'] },
    events: { change: ['{ from: { label: string }; to: { label: string }; prop: \'label\' }', 'It was named.'], seen: ['{ mark: ProMark }', 'One that somebody changed was gone to.'] },
    inside: 'title_ starts sign least words wants fits give lists',
  },
  'pro-ruler': {
    example: '<pro-ruler length="30" zoom="24" units="clock" time="4"></pro-ruler>',
    attributes: { start: 'The time at its left edge.', zoom: 'Points for one second, or for one of `unit`.', length: 'How far it can be sought.', time: 'Where the playhead stands.', down: 'It stands upright.', unit: ['px', 'With `px` it measures a picture and not time.'], step: 'What a pixel ruler goes by.', for: 'The id of the timeline it goes along with.', seeks: 'It can be pressed and dragged. With `false` it only shows.', keyStep: 'How far an arrow goes.' },
    properties: { format: ['TimeWords | null', 'The app\'s own words for a time.'] },
    methods: { 'at(x: number): number': 'The time under a place of the window.' },
    events: { input: '{ value: number }', seek: ['{ time: number }', 'Once, when the hand lets go. With `for` the timeline tells it.'] },
    inside: 'host now sought scale T edge end frame words put done byKey',
  },
  'pro-overview': {
    example: '<pro-overview for="cut"></pro-overview>',
    attributes: { for: 'The id of the timeline it is of.', tall: 'It is higher.', seeks: 'A press moves the playhead, and not the view.', peaks: ['= PeaksOf | null', 'The wave of the whole, in place of its lanes.'] },
    properties: { from: ['number', 'Where the view begins.'], to: ['number', 'Where the view ends.'] },
    methods: { "span(from: number, to: number, still?: 'from' | 'to'): void": 'Shows from one time to another. `still` is the end that has to stay.' },
    events: hand(),
    inside: 'host wide scale at scrollFrom byKey window_ head_ picture',
  },
  'pro-zoom': { example: '<pro-zoom for="cut"></pro-zoom>', attributes: { for: 'The id of the timeline it zooms.' }, events: { refused: WHY } },
  'pro-automation': {
    example: `<pro-automation label="Volume" min="-60" max="6" unit="dB" length="12">
  <pro-keyframe time="1" value="-12"></pro-keyframe>
  <pro-keyframe time="6" value="0" ease="smooth"></pro-keyframe>
</pro-automation>`,
    attributes: {
      min: 'The least value. Without it that of its `target`, or 0.', max: 'The most. Without it that of its `target`, or 100.', taper: ['linear | log | db | skew', 'How the range lies along its height.'], step: 'How far one step goes. Without it that of its `target`, or 1.', default: 'What it is where there are no keys.', value: 'What it is where there are no keys, for now.', length: 'How long it is, where it stands by itself.',
      look: ['points', 'With `points` its keys are round.'], height: 'How high it is, in points.', showHead: 'It has a head by itself too.', silent: 'It is not heard now, and is drawn dimmed.', on: 'It works. With `false` the value stays where it is.',
      target: 'A selector of the control that it moves.', write: ['off | read | touch | latch', 'What a hand on the control does: nothing, only listen, write until it lets go, or write until play stops.'], modes: ['of: off read touch latch', 'Which of these can be chosen on its head.'], time: 'Where the playhead stands, where it is by itself.', playing: 'It runs, where it is by itself.', tool: ['select | paint | automate', 'What the hand has. In a timeline that of the timeline.'],
    },
    properties: {
      list: ['Key[]', 'The keys as an app keeps them. `change` and `restore` hold the same.'], points: ['ProKeyframe[]', 'The keys, in order.'], chosen: ['ProKeyframe[]', 'The keys that are chosen.'], control: ['Element | null', 'The control that it moves.'], here: ['number', 'What it is at the playhead.'],
    },
    methods: {
      'valueAt(time: number): number': 'What it is at a time.', 'setHere(value: number): void': 'Sets a key at the playhead.', 'toggleHere(): void': 'Adds a key at the playhead, or takes it off.', 'go(way: number): void': 'Goes to the next key (1) or the last one (−1).', 'resume(): void': 'The line has its control again after a hand took it.',
      'restore(value: Key[] | { on?: boolean; write?: string }): void': 'Puts back what a `change` told.',
    },
    events: {
      ...hand(), input: '{ value: Key[] | boolean | string; prop?: string }', change: ['{ from: any; to: any; prop?: string }', 'Once, when it is done: two lists of keys, or `on` or `write`. Keys of several rows together are one change of the timeline, with `prop` `keys`.'],
      seek: ['{ time: number }', 'An arrow beside the value went to another key, where it stands by itself.'], choose: ['{ value: ProKeyframe | null; values: ProKeyframe[] }', 'Other keys are chosen.'],
    },
    slots: { default: 'Keys, as `pro-keyframe`.' },
    inside: 'clip start long T now plays chooses range rest say place put full kin rows only going tellAll live told stir paint headed lists sets names stop keyAt here_ setsHere easeAt typeHere drop hands chose keysOf byKey type bind passed touched sample passOver',
  },
  'pro-keyframe': {
    example: '<pro-keyframe time="2" value="40" ease="hold"></pro-keyframe>',
    attributes: { time: 'When, in seconds. On a clip from its start.', value: 'The value there.', ease: ['line | hold | smooth | in | out | …', 'How it goes on to the next key. Two arms are four numbers, such as `.3,0,.6,1`.'] },
  },
  'pro-time': {
    example: '<pro-time value="83.5" fps="25" of="240"></pro-time>',
    attributes: {
      value: 'Where it is, in seconds.', max: 'The most it can be. With `for` it is the end of what it belongs to.', unit: 'It is a time.', units: ['timecode | clock | seconds | bars', 'How it is written.'], choices: ['of: timecode clock seconds bars', 'A button beside it goes from one of these to the next.'], of: 'How long the whole is, written after it.', remaining: 'It counts what is left, and a time that is typed with a minus is what is left too.', size: ['small', 'How large it is.'], for: 'The id of a timeline, an audio or a video. It goes along with it and moves it.', readonly: 'It only shows.',
    },
    properties: { last: ['number', 'How far it can go.'] },
    methods: { 'type(first?: string): void': 'Lets the person type a place.' },
    events: { ...hand('number'), units: ['{ value: string }', 'It is written another way now.'] },
    inside: 'says_ left units_ T whole_ least long renew words sizes voiced turnPart',
  },
  'pro-transport': {
    example: '<pro-transport for="cut" parts="start previous play next loop time" hears-keys></pro-transport>',
    attributes: {
      for: 'The id of a timeline, an audio or a video that it plays. Without one the app does what `transport` tells.', parts: ['of: start previous play stop next end record loop follow metronome tap speed time length', 'What stands in it, in this order. What has no room goes into a menu, but never play and stop.'],
      playing: 'It runs.', recordState: ['idle | arming | waiting | on | finishing | refused', 'How far recording is.'], recorded: 'How long it has recorded, in seconds.', why: 'Why it cannot record.', loop: 'It goes round.', loopLength: 'How long the loop is, in words. The button then says Loop, and this stands in its tip.', pass: 'Which time round it is.', follow: ['off | on | waiting', 'Whether the view follows the playhead.'], metronome: 'The metronome is on.', speed: 'How fast it runs. Below 0 it goes back.',
      busy: 'It is still loading. A press of play then waits until it can.', hearsKeys: 'It hears its keys on the whole page: Space, Home, J K L and R.', push: 'Play can be held and pushed to the right for faster, to the left for slower and back.',
    },
    methods: { 'shuttle(way: 1 | -1): void': 'As J and L: the first plays, each one more is faster, and the other way starts anew.', 'go(speed: number): void': 'Plays at a speed. Below 0 it goes back.' },
    events: { transport: ["{ do: 'play' | 'pause' | 'stop' | 'start' | 'end' | 'previous' | 'next' | 'record' | 'loop' | 'follow' | 'metronome' | 'speed' | 'step' | 'seek' | 'tap'; to?: any }", 'Something of it was pressed. `to` is what is wanted: on or off, a time, a speed, or 1 and −1 for a step.'], refused: WHY },
    slots: { before: 'Before all of it.', after: 'After all of it.' },
    inside: 'line lineOfTime hintsFor list T line_ film now ask act start_ pull letGo back listen fix face fit room',
  },

  // ---- music
  'pro-keyboard': {
    example: '<pro-keyboard low="48" high="72" scale="minor" root="9" typing style="height: 96px"></pro-keyboard>',
    examples: ['<pro-keyboard label="Notes of the chord" pick chosen="60 64 67" low="60" high="71" style="height: 72px"></pro-keyboard>'],
    attributes: {
      low: 'The lowest note, as MIDI counts them: 60 is C4.', high: 'The highest note.', octave: 'The octave that the keys of the computer play.', velocity: 'How hard a key of the computer plays, from 0 to 1.', scale: ['major | minor | dorian | phrygian | lydian | mixolydian | locrian | harmonic | pentatonic | minor-pentatonic | …', 'The scale it shows, by its name or as a list of steps such as `0,3,7`.'], root: 'The first note of the scale, from 0 (C) to 11 (B).', lock: 'Only the notes of the scale can be played.',
      latch: 'What is played goes on until it is pressed again.', typing: 'The letters of the computer play it: A S D are white keys, W E black ones.', pick: 'A press chooses notes and plays none.', names: ['c | all', 'Which keys have their name on them.'], down: 'It stands upright, beside the rows of `pro-cells`.', readonly: 'It only shows.', small: 'It is drawn lower, for a place that only shows.', litNotes: 'What sounds from outside, as `60 64:0.5`. It may be set in every frame.', chosen: 'The notes that are chosen, such as `60 64 67`.', suggested: 'Notes that are only proposed.',
    },
    properties: { bands: ['KeyBand[]', 'Ranges over the keys. Their ends can be dragged.'], sounding: ['number[]', 'The notes that sound now.'], base: ['number', 'The note that the letter A plays.'] },
    methods: { 'letGo(all?: boolean): void': 'Lets go of what is held. With `all` what latches too.', 'reveal(note: number): void': 'Brings a note in sight, where not all of them fit.', 'shift(by: number): void': 'Shows keys further up or down.', 'restore(value: string | { bands: KeyBand[] }): void': 'Puts back what a `change` told.' },
    events: { noteon: ['{ note: number; velocity: number }', 'A key goes down.'], noteoff: ['{ note: number }', 'A key comes up.'], ...hand(), input: '{ value: string | KeyBand[]; prop?: \'bands\' }', change: ['{ from: any; to: any; prop?: \'bands\' }', 'Once: other notes are chosen, or a range has other ends.'], refused: WHY },
    inside: 'put off latched touchDown slide lift picked typed seen up walk keyed whites opens passed lay mark glow edge drawBands reach bandsBy',
  },
  'pro-display': {
    example: '<pro-display label="Filter" x="#cutoff" y="#resonance" caption="Low pass" height="96"></pro-display>',
    attributes: {
      ratio: 'Its shape, such as `16/9`, in place of a height.', height: 'How high it is, in points.', live: 'It is drawn anew in every frame.', x: 'A selector of the control that a drag to the side turns.', y: 'A selector of the control that a drag up and down turns.', wheel: 'A selector of the control that the wheel turns.', handle: 'It shows a handle where the two controls stand.', caption: 'A few words in its corner.', rest: 'What it says while there is nothing to see.',
    },
    properties: { paint: ['Paint | null', 'Your own function that draws it.'], handles: ['{ x?: string; y?: string; wheel?: string; label?: string }[]', 'Several places to take hold of, each with its controls.'] },
    methods: { 'redraw(): void': 'Draws it again before the next frame.' },
    events: { ...hand(), refused: WHY },
    slots: { over: 'What stands over the picture.' },
    inside: 'unbind find bind top now focusOn swipe nearest places',
  },
  'pro-trace': {
    example: '<pro-trace label="Reduction" seconds="4" min="-24" max="0" unit="dB" lines="-6:aim"></pro-trace>',
    attributes: {
      seconds: 'How far back it goes.', min: 'What stands at its foot.', max: 'What stands at its top.', step: 'How finely a number is written and a line is dragged.', look: ['line | fill | bars', 'How it is drawn.'], lines: 'Lines across it: `-14:threshold -3`. One with a name can be dragged.', scope: 'It shows a wave that stands still, given by `feed`.', frozen: 'It is held, to be read.', height: 'How high it is, in points.',
    },
    methods: { 'push(value: number | [number, number]): void': 'One value more, or two for two lines.', 'feed(data: ArrayLike<number>): void': 'A stretch of sound, for `scope`.', 'keep(on: boolean): void': 'Holds it, or lets it go on.', 'line(name: string): number | undefined': 'Where a line stands.', 'restore(value: Record<string, number>): void': 'Puts back what a `change` told.' },
    events: { ...hand(), input: '{ value: number; prop: string }', change: ['{ from: Record<string, number>; to: Record<string, number>; prop: string }', 'Once: a line stands somewhere else. `prop` is its name.'], freeze: ['{ on: boolean }', 'The person held it, or let it go on.'] },
    inside: 'marks words_ move moved length ring run points paint read yields',
  },
  'pro-pad-button': {
    example: '<pro-pad-button value="kick" label="Kick" keys="1" color="4" mode="gate"></pro-pad-button>',
    attributes: {
      value: 'What `launch` says was pressed.', stateLabel: 'Your own word for its state.', dots: 'Small dots for what is in it: `1 3:hollow 5:faint`, by colour.', kept: 'It stays while others are dealt anew.', state: ['stopped | waiting | playing | recording | stopping | held | empty | add | …', 'What it does now. The app sets it. `add` is a pad that asks for one more.'], mode: ['toggle | gate | now', 'What a press does: starts and stops, sounds while it is held, or starts anew each time. Without it that of its grid.'],
      row: 'In which row it stands, from 1. Without it the grid lays it.', column: 'In which column it stands, from 1.', progress: 'How far it is, from 0 to 1. It may be set in every frame.',
    },
    properties: { place: ['PadPlace', 'Its value with its row and its column.'] },
    methods: { 'flash(): void': 'Lights it for a moment, for a cue that hit it.' },
    events: { launch: ['PadPlace & { on: boolean; velocity: number }', 'It was pressed. `on` is whether it is to sound.'], stop: ['{ column: number }', 'A pad in the slot `column` asks to stop its column.'], add: ['PadPlace', 'One with the state `add` was pressed.'], clear: ['PadPlace', 'Delete was pressed on it.'], change: ['{ from: { kept: boolean }; to: { kept: boolean }; prop: \'kept\' }', 'It is kept, or not any more.'], input: '{ value: boolean; prop: \'kept\' }', refused: WHY },
    inside: 'launch how late waits press off holds keep fit named',
  },
  'pro-launch': {
    example: `<pro-launch label="Clips" columns="2">
  <pro-pad-button value="beat" label="Beat" color="4" state="playing"></pro-pad-button>
  <pro-pad-button value="bass" label="Bass" color="6"></pro-pad-button>
</pro-launch>`,
    attributes: {
      columns: 'So many beside each other.', rows: 'So many under each other. Without it as many as it needs.', mode: ['toggle | gate | now', 'What a press of a pad does, where the pad does not say.'], editing: 'Pads are chosen, carried and taken out, and none sounds.', showStops: 'Has a row that stops each column.', adds: 'An empty place asks for one.', accepts: 'What can be put down on a place: kinds of your own, or `*` for all.', keeps: 'A pad can be kept, by a right click or by holding it.', drag: 'Pads can be carried out of it, as this kind of thing.',
    },
    properties: { pads: ['ProPadButton[]', 'Its pads.'], value: ['string', 'The one that is chosen.'] },
    methods: { 'choose(pad: ProPadButton): void': 'Chooses a pad.', 'restore(value: { pads: PadPlace[] }): void': 'Puts two pads back that changed places.' },
    events: {
      ...hand(), launch: ['PadPlace & { on: boolean; velocity: number }', 'A pad was pressed.'], stop: ['{ column: number }', 'A column is to stop.'], add: ['PadPlace', 'An empty place was pressed.'], clear: ['PadPlace', 'A pad is to be taken out.'], choose: ['PadPlace & { values: string[] }', 'A pad was chosen, while `editing`.'],
      input: '{ value: unknown; prop: string }', change: ['{ from: { pads: PadPlace[] }; to: { pads: PadPlace[] }; prop: \'pads\' }', 'Two pads changed places.'], place: ['Carried & PadPlace', 'Something was put down on a place.'],
    },
    slots: { default: 'Pads, as `pro-pad-button`.', row: 'A pad at the start of each row, which starts it.', column: 'A pad over each column, which stops it.' },
    inside: 'walk swap trade tight sight',
  },
  'pro-device': {
    example: `<pro-device value="comp" label="Compressor" summary="−18 dB, 4:1">
  <pro-knob label="Threshold" name="threshold" value="-18" min="-60" max="0" unit="dB"></pro-knob>
  <pro-knob label="Ratio" name="ratio" value="4" min="1" max="20" step="0.1" unit="×"></pro-knob>
</pro-device>`,
    attributes: {
      value: 'What its events say it is.', kind: 'What kind of thing it is, for one that was given a name of its own.', on: 'It works. Off, the sound goes past it.', look: ['flat | upright | spread | dense', 'How its controls lie.'], ground: 'A ground of its own, as a CSS colour. Its inks are made to be read on it.', accent: 'An accent of its own.', summary: 'What it says while it is folded.', rows: 'So many rows of controls. The rest is behind a button.', width: 'How wide it is, in points.', selected: 'It is chosen among the others.',
    },
    methods: { 'rename(): void': 'Lets the person type its name.', 'choose(): void': 'Chooses it.', 'opens(): void': 'Asks for its own window.', 'menu(x?: number, y?: number): void': 'Opens its menu.' },
    events: { ...hand(), change: ['{ from: { on?: boolean; label?: string }; to: { on?: boolean; label?: string }; prop: \'on\' | \'label\' }', 'It was switched on or off, or named.'], input: '{ value: unknown; prop: \'on\' | \'label\' }', fold: FOLD, choose: ['{ value: string; values: string[] }', 'It was chosen.'], open: ['{ value: string }', 'It was pressed twice: it is wanted in a window of its own.'], pick: ['{ value: string }', 'A line of its menu was taken.'], remove: ['{ value: string }', 'It is to be taken out.'], refused: WHY },
    slots: { default: 'Its controls.', preset: 'The list of its presets, in the head.', display: 'A picture of what it does.', reading: 'What it says at the foot of the head, such as a small meter.', tools: 'More buttons in the head.', menu: 'Lines of its menu, as `pro-item`.', action: 'What can be done where something `failed` or is `missing`.' },
    inside: 'stopped refusing key title_ remove_ fill hush fit dot cut narrows steps colour crowd',
  },
  'pro-chain': {
    example: `<pro-chain label="Voice effects" moves>
  <pro-device value="eq" label="EQ"></pro-device>
  <pro-device value="comp" label="Compressor"></pro-device>
</pro-chain>`,
    attributes: { down: 'They stand one under the other.', accepts: 'What can be put down in it. A device from another chain is a `device`.', moves: 'Each device has two arrows that move it by one place.', plus: 'What the button at its end is called. Empty leaves it out.' },
    properties: { devices: ['ProDevice[]', 'The devices, in order.'], value: ['string[]', 'Their values, in order.'] },
    methods: { 'step(device: ProDevice, by: number): void': 'Moves a device by so many places.', 'restore(value: string[]): void': 'Puts them back in this order.' },
    events: { ...hand(), input: '{ value: string[] }', change: ['{ from: string[]; to: string[] }', 'Once: another order, or one that came from or went to another chain.'], add: ['{ index: number }', 'One more is wanted at this place.'], edit: ['{ do: \'duplicate\'; value: string; index: number }', 'A copy is wanted at this place.'], remove: ['{ value: string; moved?: true }', 'One is to be taken out. `moved` is one that went to another chain, where it stands already.'], place: ['Carried & { index: number }', 'Something was put down at this place.'], refused: WHY },
    slots: { default: 'Devices, as `pro-device`.', start: 'What stands before the first.', end: 'What stands after the last.' },
    inside: 'holds least asks current spot places aim puts reorder arrow key met gaps',
  },
  'pro-lfo': {
    example: '<pro-lfo label="LFO 1" shape="triangle" rate="2.5" depth="60" runs></pro-lfo>',
    attributes: { shape: ['sine | triangle | square | saw | ramp | random | custom', 'The form of its wave. `custom` is that of `points`.'], rate: 'How fast it goes round.', rateUnit: ['Hz | s', 'What `rate` counts: rounds in a second, or seconds for a round.'], depth: 'How far it goes, in percent.', phase: 'Where it begins, in degrees.', sync: ['4/1 | 2/1 | 1/1 | 1/2D | 1/2 | 1/4D | 1/2T | 1/4 | 1/8D | 1/4T | 1/8 | 1/16D | 1/8T | 1/16 | 1/16T | 1/32', 'The note that one round lasts. Empty is free of the tempo.'], points: 'The line of a `custom` one, as `0,0 .5,1 1,0`.', on: 'It works.', runs: 'Its dot goes round by itself.' },
    properties: { value: ['Lfo', 'All of it. What is set may be a part of it.'], now: ['number | null', 'Where in its round it is, from 0 to 1. It may be set in every frame.'], hz: ['number', 'How many rounds it makes in a second.'] },
    methods: { 'restore(value: Partial<Lfo> | { on: boolean }): void': 'Puts back what a `change` told.' },
    events: { ...hand(), input: '{ value: Lfo | boolean; prop?: string }', change: ['{ from: any; to: any; prop?: string }', 'Once: what of it changed, before and after.'], refused: WHY },
    inside: 'pace turns going rateOf sets says_ height sits',
  },
  'pro-mod': {
    example: '<pro-mod value="lfo-1" label="LFO 1" color="5"></pro-mod>',
    attributes: { value: 'What it is called in `connect`.', within: 'A selector: only controls in there can be tied. Without it all of the page.' },
    properties: { links: ['Link[]', 'What it moves, by the `name` of each control, and how far, in percent.'], now: ['number | null', 'Its value as it is now, from 0 to 1. It may be set in every frame.'] },
    methods: { 'connect(control: Element, depth?: number): void': 'Ties it to a control.', 'wait(on: boolean): void': 'The next control that is pressed is tied to it.' },
    events: { ...hand(), connect: ['{ source: string; target: string; depth: number }', 'It is tied to a control.'], depth: ['{ source: string; target: string; depth: number }', 'It moves a control further or less.'], disconnect: ['{ source: string; target: string }', 'A control is free of it.'], input: '{ value: Link[]; prop: \'links\' }', change: ['{ from: { links: Link[] }; to: { links: Link[] }; prop: \'links\' }', 'Once, for any of these.'], refused: WHY },
    inside: 'ink scope controls find live_ lights deep moving told list lines',
  },
  'pro-note': {
    example: '<pro-note start="0" length="2" pitch="64" velocity="0.7"></pro-note>',
    attributes: { start: 'Where it begins, in beats.', length: 'How long it lasts, in beats.', pitch: 'How high it is: 60 is C4.', velocity: 'How hard it is played, from 0 to 1.', muted: 'It is not heard.' },
  },
  'pro-cells': {
    example: '<pro-cells label="Drums" columns="16" names="Kick,Snare,Hat" values="0:0 0:8 1:4 1:12 2:2:.5" style="height: 120px"></pro-cells>',
    examples: [`<pro-cells label="Bass" mode="notes" low="36" high="48" length="4" scale="minor" show-velocity style="height: 200px">
  <pro-note start="0" length="1" pitch="38"></pro-note>
  <pro-note start="1.5" length="0.5" pitch="41"></pro-note>
</pro-cells>`],
    attributes: {
      mode: ['steps | notes', 'A field of steps, or notes that stand and last as in a piano roll.'], columns: 'So many steps.', rows: 'So many rows. Without it one for each of its names.', names: 'The names of the rows, parted by commas.', values: 'The steps that are on: `row:column` or `row:column:strength`, from 0.', beat: 'So many columns make a beat. In notes, so many beats.', bar: 'So many columns make a bar.', now: 'The column that plays. It may be set in every frame.', low: 'The lowest note.', high: 'The highest note.', length: 'How long it is, in beats.', grid: 'What a note is laid on, such as `1/16` or `1/8T`.',
      zoomX: 'Points for one column.', zoomY: 'Points for one row.', tool: ['draw | select | erase', 'What the hand has, for notes.'], scale: 'The scale whose rows are shown, as on `pro-keyboard`.', root: 'The first note of the scale, from 0 to 11.', showVelocity: 'Has a row at the foot for how loud each one is.', draws: 'A finger draws at once. Without it, it scrolls first.',
    },
    properties: { notes: ['Note[]', 'The notes. What is set makes the children.'], lengths: ['number[]', 'How many columns each row has, for rows that go round sooner.'], value: ['string | Note[]', 'What is in it: `values`, or `notes`.'], chosen: ['ProNote[]', 'The notes that are chosen.'], isNotes: ['boolean', 'It holds notes.'] },
    methods: { 'zoomBy(by: number, x: number, dx?: number): void': 'Zooms so many times. What is under `x` of the window stays there.', 'restore(value: string | Note[]): void': 'Puts back what a `change` told.' },
    events: { ...hand(), input: '{ value: string | Note[] }', change: ['{ from: any; to: any }', 'Once for a stroke, as two of `value`.'], hear: ['{ row: number; velocity: number } | { pitch: number; velocity: number }', 'A row or a note is to be heard.'], choose: ['{ value: Note | null; values: Note[] }', 'Other notes are chosen.'], zoom: ['{ zoom: number }', 'It was zoomed.'], refused: WHY },
    slots: { default: 'Notes, as `pro-note`.', keys: 'A `pro-keyboard down` beside the rows.', ruler: 'A `pro-ruler` over the columns.' },
    inside: 'lines wide rowNames unit perBeat perBar ends cells put write items told hears louder spot place topOf stepStroke hit fit add drop pick make noteStroke stepKey noteKey reveal rowName barAt says_ redraw rules hatch paint numbers stems',
  },
  'pro-strip': {
    example: '<pro-strip id="bass" label="Bass" color="6" value="-6" pan="-10" solo-safe></pro-strip>',
    attributes: {
      number: 'Its number.', detail: 'A small line under its name, such as the clip that plays now. With one of them all strips of a mixer keep the room for it.', kind: ['track | group | return | master', 'What kind of channel it is.'], value: 'How loud it is, in dB.', pan: 'Where it stands, from −100 to 100.', min: 'The least of its fader, in dB.', max: 'The most of its fader, in dB.', least: 'The lowest its level is set to, where its scale goes on below that.', muted: 'It is not heard.', solo: 'Only this one is heard.', armed: 'It is ready to record.', silent: 'It is not heard, since another one is solo.', soloSafe: 'It stays heard when another one is solo.', narrow: 'It is narrower.', wide: 'It is wider.', flat: 'It lies in one row.', apart: 'A gap stands between its M, its S and its dot.',
      parts: ['of: inserts sends pan fader buttons mute solo arm name', 'What stands in it. `buttons` is M and S, `mute` or `solo` one of them alone, and `arm` the dot beside them.'], group: 'The strip that it is folded into, by its id.', renames: 'Its name can be typed where it stands.', byStep: 'An arrow moves its level by a tenth of a decibel, and with Shift by a hundredth.', wrong: 'What is wrong with the level that was typed, as `wrong` of a `pro-fader`.',
    },
    properties: { read: ['((text: string, value: number) => number | string) | null | undefined', 'The page\'s own way to read a level that was typed, as `read` of a `pro-field`. Where it answers words, `refused` tells them.'], figures: ['{ label: string; value: number | string | null; unit?: string }[]', 'Up to three numbers under its meter, such as how loud a master is now, over the last seconds and on the whole. Without a value one is a dash. They may be set in every frame.'], level: ['number', 'How loud it is now, in dB.'], rms: ['number | undefined', 'How loud on the whole, in dB.'], right: ['number | undefined', 'The right one of two channels.'], peak: ['number', 'The loudest since it was cleared.'], key: ['string', 'What the mixer calls it: its id, or its label.'] },
    methods: { 'setLevels(levels: { level?: number; rms?: number; right?: number }): void': 'Sets the levels. It is made to be called in every frame.', 'clearPeak(): void': 'Forgets the loudest.', 'rename(): void': 'Lets the person type its name.', "toggle(prop: 'muted' | 'solo' | 'armed', to?: boolean): void": 'Switches as a press does.' },
    events: { ...hand(), input: '{ prop: string; value: unknown }', change: ['{ from: Record<string, any>; to: Record<string, any>; prop: string }', 'Once: its `value`, its `pan`, its name or one of its buttons.'], open: ['{ strip: string; part: \'inserts\' }', 'Its effects are wanted.'], menu: ['{ strip: string; x: number; y: number }', 'A right click: a menu is wanted there.'], choose: ['{ value: string; values: string[]; add: boolean }', 'It was chosen. `add` is beside the others.'], refused: WHY },
    slots: { input: 'What comes into it.', inserts: 'Its effects, as `pro-device`.', sends: 'Knobs for what it sends on.', reading: 'A reading of your own over its fader.' },
    inside: 'order mixer has choose cut top marks hand fit asks room fx counted',
  },
  'pro-mixer': {
    example: `<pro-mixer label="Song" style="height: 320px">
  <pro-strip id="drums" label="Drums" value="-3"></pro-strip>
  <pro-strip id="bass" label="Bass" value="-6"></pro-strip>
  <pro-strip id="master" label="Master" kind="master" slot="held"></pro-strip>
</pro-mixer>`,
    attributes: { asRows: 'The channels lie one under the other.', soloMode: ['mixer | app', 'Who says which strips are silent when one is solo.'], joins: 'A strip that is put down on another one asks to be joined with it.', keepsOne: 'A low one keeps a line of the effects and one send of each strip in view, and the rest of them scrolls behind it. Without this it counts the effects and leaves out the sends. If all its strips are `wide` and have no number, they have no head at any height, and their faders have the room.', masterAlone: 'The returns scroll with the tracks, and the master alone is held at the end. Without this both are held.' },
    properties: { strips: ['ProStrip[]', 'All strips.'], value: ['string[]', 'Those that can change places, in order.'] },
    methods: { 'setLevels(levels: Record<string, number | { level?: number; rms?: number; right?: number }>): void': 'Levels by the id of each strip. It is made to be called in every frame.', 'clearPeaks(): void': 'Forgets the loudest of all.', 'restore(value: string[]): void': 'Puts them back in this order.' },
    events: { ...hand(), input: '{ value: string[] }', change: ['{ from: string[]; to: string[] }', 'Once: another order. What a strip changes, the strip tells.'], join: ['{ strip: string; onto: string }', 'One was put down on another.'], choose: ['{ value: string; values: string[] }', 'Other strips are chosen.'], fold: ['{ open: boolean; value: string }', 'A group was folded or opened.'], refused: WHY },
    slots: { default: 'Strips, as `pro-strip`.', held: 'Strips that stay at its end, as the master.', offer: 'What to do while there are none, or what one more would be. It has `data-slim` while the strips are all seen and leave no room for its words: leave them out then.' },
    inside: 'movable choose only silence seen lost current key step aim puts fit crowds unit level braces keeps slims',
  },
  'pro-map': {
    example: '<pro-map for="#synth" kind="midi" list></pro-map>',
    attributes: { for: 'A selector: controls in there can be tied. Without it all of the page.', kind: ['midi | key | modulation | …', 'What they are tied to. `key` listens to the keys of the computer itself.'], on: 'It lies over the page, and a press on a control ties it.', list: 'It is a list of what is tied too.', label: 'What it is called.' },
    properties: { bindings: ['Binding[]', 'What is tied: each control by its `name`, with the least and the most of it.'], waiting: ['string | null', 'The control that waits for a knob or a key.'] },
    methods: {
      'turn(on?: boolean): void': 'Lays it over the page, or takes it away.', 'wait(name: string | null): void': 'This control waits for a knob or a key.', 'bind(name: string, source: string, how?: { also?: boolean }): boolean | undefined': 'Your answer to `learn`. `also` says ahead whether a knob that is used already may move both.', 'unbind(name: string): void': 'Sets a control free.',
      'setByPosition(name: string, position: number, how?: { takeover?: boolean }): void': 'The hardware moved, from 0 to 1. With `takeover` nothing moves until it has come by the value.', 'showMe(name: string): void': 'Brings a control in sight.', 'labelFor(name: string): string': 'What a control is called.',
    },
    events: { ...hand(), mapping: ['{ on: boolean }', 'It was turned on or off.'], learn: ['{ name: string }', 'This control waits. Answer with `bind`.'], map: ['{ name: string; source: string; was: string | null }', 'A control is tied.'], unmap: ['{ name: string; source: string }', 'A control is free.'], input: '{ value: Binding[]; prop: \'bindings\' }', change: ['{ from: { bindings: Binding[] }; to: { bindings: Binding[] }; prop: \'bindings\' }', 'Once, for any of these.'] },
    inside: 'title_ says_ keyed pick moving told asks answer scan control marks look place lines ghosts',
  },
  'pro-band': {
    says: 'One band of an equalizer.',
    example: '<pro-band type="low-shelf" freq="120" gain="3" q="0.7" color="3"></pro-band>',
    attributes: { type: ['bell | low-shelf | high-shelf | low-cut | high-cut | notch | band', 'What it does.'], freq: 'Where, in Hz.', gain: 'How much, in dB.', q: 'How narrow.', on: 'It works.' },
    properties: { value: ['EqBand', 'All of it. What is set may be a part of it.'] },
    methods: { 'restore(value: Partial<EqBand>): void': 'Puts back what a `change` told.' },
    events: { input: '{ value: EqBand }', change: '{ from: EqBand; to: EqBand }' },
    inside: 'told put',
  },
  'pro-eq': {
    example: `<pro-eq label="Voice EQ" fields>
  <pro-band type="low-cut" freq="80"></pro-band>
  <pro-band type="bell" freq="2500" gain="4" q="1.2"></pro-band>
</pro-eq>`,
    attributes: { min: 'The lowest frequency, in Hz.', max: 'The highest frequency, in Hz.', range: 'How many dB it shows up and down.', rate: 'The rate of the sound, in Hz.', fields: 'Has the numbers of the chosen band under it.' },
    properties: { bands: ['ProBand[]', 'Its bands.'], chosen: ['ProBand | null', 'The band that is chosen.'] },
    methods: { 'feed(data: ArrayLike<number>, how?: { rate?: number; before?: ArrayLike<number> | null }): void': 'The sound itself, in dB for each slice up to half of its rate. `before` is the same ahead of the equalizer.', 'choose(band: ProBand | null, quiet?: boolean): void': 'Chooses a band.' },
    events: { ...hand(), input: '{ value: EqBand }', change: '{ from: EqBand; to: EqBand }', listen: ['{ band: number; on: boolean }', 'Only this band is to be heard for as long as it is pressed.'], add: ['Omit<EqBand, \'on\'>', 'One more is wanted, by a double click.'], remove: ['{ band: number; value: EqBand }', 'One is to be taken out.'], choose: ['{ value: number; values: number[] }', 'Another band is chosen, by its place.'], refused: WHY },
    slots: { default: 'Bands, as `pro-band`. They tell `input` and `change` themselves.' },
    inside: 'x f say paint spectrum marks met steps',
  },
  'pro-dynamics': {
    example: '<pro-dynamics label="Compressor" threshold="-20" ratio="3" knee="6" level="-12" reduction="5.3"></pro-dynamics>',
    attributes: { threshold: 'Where it begins to work, in dB.', ratio: 'How much it takes: 4 is 4:1.', knee: 'How softly it begins, in dB.', makeup: 'How much is given back after it, in dB.', kind: ['compress | expand | gate', 'What it does.'], level: 'What comes in now, in dB. It may be set in every frame.', reduction: 'What is taken off now, in dB.', showHistory: 'Shows the last seconds behind the line.' },
    properties: { value: ['Dynamics', 'All of it. What is set may be a part of it.'] },
    methods: { "reset(key: keyof Dynamics): void": 'Puts one of them back.', 'restore(value: Partial<Dynamics>): void': 'Puts back what a `change` told.' },
    events: { ...hand(), input: '{ value: Dynamics }', change: '{ from: Dynamics; to: Dynamics }', refused: WHY },
    inside: 'end out put told say',
  },
  'pro-envelope': {
    example: '<pro-envelope label="Amp" attack="0.02" decay="0.3" sustain="0.6" release="0.8"></pro-envelope>',
    attributes: { attack: 'How long it takes to come up, in seconds.', hold: 'How long it stays up.', decay: 'How long it takes to come down.', sustain: 'How loud it stays, from 0 to 1.', release: 'How long it takes to die away.', max: 'The longest that a part can be.', holds: 'It has a `hold`.', curve: 'Its lines can be bent.', curveA: 'How the attack bends, from −1 to 1.', curveD: 'How the decay bends.', curveR: 'How the release bends.', fields: 'Has the numbers under it.' },
    properties: { value: ['Envelope', 'All of it. What is set may be a part of it.'], defaults: ['Partial<Envelope>', 'Where a double click puts each back.'], now: ['number[]', 'Where each voice is, from 0 to 1 of the line. `place` gives such a number. It may be set in every frame.'] },
    methods: { "place(part: 'attack' | 'hold' | 'decay' | 'sustain' | 'release', t: number): number": 'The place on the line of so much of a part, for `now`.', 'reset(key: keyof Envelope): void': 'Puts one of them back.', 'restore(value: Partial<Envelope>): void': 'Puts back what a `change` told.' },
    events: { ...hand(), input: '{ value: Envelope }', change: '{ from: Envelope; to: Envelope }', refused: WHY },
    inside: 'times wide ends level nearest put told say',
  },
  'pro-bars': {
    example: '<pro-bars label="Velocity" values="1 .6 .8 .6 1 .6 .8 .4"></pro-bars>',
    attributes: { values: 'The values, parted by spaces.', count: 'So many bars. What `values` does not say is at rest.', min: 'The least a bar can be.', max: 'The most a bar can be.', names: 'What each is called, parted by commas.', bipolar: 'They go up and down from the middle.', now: 'The bar that plays. It may be set in every frame.', taken: 'How many of them are in use. The rest is dimmed, and its end can be dragged.', height: 'How high it is, in points.', default: 'Where a double click puts a bar back.' },
    properties: { list: ['number[]', 'The values as numbers.'], levels: ['number[]', 'How loud each is now, from 0 to 1.'] },
    methods: { 'restore(value: any): void': 'Puts back what a `change` told.' },
    events: { ...hand(), input: '{ value: string | number; prop?: \'taken\' }', change: ['{ from: any; to: any; prop?: \'taken\' }', 'Once for a stroke, as two of `values`.'], refused: WHY },
    inside: 'rest zero nameOf clean put told say aim type drawEnd tell thin',
  },

  // ---- picture
  'pro-stage': {
    example: `<pro-stage label="Preview" size="1920x1080" safe="title">
  <img src="frame.jpg" alt="">
  <pro-box id="logo" label="Logo" x="6" y="6" w="16" h="12"></pro-box>
</pro-stage>`,
    attributes: {
      aspect: 'Its shape, such as `16/9`, where `size` does not say it.', size: 'The pixels of the picture, such as `1920x1080`. Places and sizes are then read in pixels.', snap: 'What is moved is pulled to edges, middles, guides and equal gaps.', zoom: '0 is as large as it fits, else percent of the picture\'s own pixels.', panX: 'How far it is moved to the side.', panY: 'How far it is moved up or down.', zooms: 'Has a list of zooms in its corner.', rulers: 'Has rulers along two sides. A guide is pulled out of them.', guides: 'Lines to stand on, such as `x:50 y:20`, in percent.', lockGuides: 'The guides stay where they are.',
      safe: 'Where a title and an action are safe, or other shapes: `title action`, or `4:5 9:16`.', thirds: 'Shows the thirds.', centre: 'Shows the middle.', grid: 'Shows a grid of so many percent.', ground: ['scheme | black | grey', 'What is round the picture.'], empty: 'What it says while there is no picture.', busy: 'It waits for a picture. A text says so in words of your own.', rest: 'After so many seconds without a move the handles and badges go.', for: 'The id of a `pro-list` whose chosen line is the chosen box.',
      tool: ['pen | highlighter | box | oval | arrow | line | text | pin | eraser | crop', 'What the hand has. Empty chooses and moves.'], once: 'After one is drawn, the hand chooses again.',
    },
    properties: {
      pen: ['Pen', 'What a tool draws with. What is left out stays as it is by itself.'], guideList: ['{ axis: \'x\' | \'y\'; at: number }[]', 'The guides as a list.'], boxes: ['ProBox[]', 'What stands on it.'], chosen: ['ProBox | null', 'The first that is chosen.'], chosenAll: ['ProBox[]', 'All that are chosen.'], pixels: ['{ w: number; h: number }', 'The size of the picture in its own pixels.'], percent: ['number', 'The zoom as percent of the picture\'s own pixels.'],
    },
    methods: {
      "zoomTo(how: 'fit' | 'chosen' | number): void": 'All of it, what is chosen, or percent.', 'zoomBy(by: number, x: number, y: number, dx?: number, dy?: number): void': 'Zooms so many times. What is under the point of the window stays there.', 'viewTo(zoom: number, panX: number, panY: number): void': 'Goes to a view.',
      "align(how: 'left' | 'centre' | 'right' | 'top' | 'middle' | 'bottom' | 'spread-across' | 'spread-down'): void": 'Lines up what is chosen. One alone is lined up on the picture.', 'choose(box: ProBox | null, more?: boolean): void': 'Chooses a box, or none. With `more` beside the others.', 'restore(value: any): void': 'Puts back what a `change` told.',
    },
    events: {
      refused: WHY, ...hand(), choose: ['{ value: string | null; values: string[]; box: ProBox | null; boxes: ProBox[] }', 'Other boxes are chosen, by their ids.'], aim: ['{ value: string; box: ProBox | null }', 'The pointer is over another box.'], under: ['{ boxes: ProBox[]; x: number; y: number }', 'A right click where several lie over each other.'], zoom: ['{ zoom: number; panX: number; panY: number }', 'It was zoomed or moved.'],
      input: '{ value: unknown; prop?: \'boxes\' | \'guides\' }', change: ['{ from: any; to: any; prop?: \'boxes\' | \'guides\' }', 'Once: several boxes together, or the guides. What one box changes, the box tells.'],
      draw: ['Drawn', 'Something was drawn. The app adds it, with `mark` as the attributes of a new `pro-box`.'], tool: ['{ tool: string }', 'With `once`: the hand has another tool.'],
      edit: ["{ do: 'remove' | 'duplicate' | 'copy' | 'cut' | 'paste' | 'forward' | 'backward' | 'to-front' | 'to-back'; boxes: ProBox[]; places?: Record<string, number>[] }", 'Asks for what only the app can do, since the markup is its own.'], place: ['Carried & { x: number; y: number }', 'Something was put down on it, in percent.'],
    },
    slots: { default: 'The picture, then the boxes over it.', tl: 'A badge in the corner.', tr: 'A badge in the corner.', bl: 'A badge in the corner.', br: 'A badge in the corner.', zoom: 'A list of zooms of your own.' },
    inside: 'hints cropped aims rect ratio digits percents length middle going wheels pinching at act goesBelow chose sweeps under helps shapesOf lines nearest shows evenly showsGaps pulled shapes tidy puts stays moves sizes fits turns shapesPart pullsEnd goesInside told guided pullsGuide dropGuide guideKeys draws drew writes byKey key arrow pivots points wakes grips follow drawRule drawGuides drawZooms drawTold',
  },
  'pro-box': {
    example: '<pro-stage><pro-box label="Camera" x="70" y="66" w="26" h="28" radius="12" selected></pro-box></pro-stage>',
    examples: ['<pro-stage><pro-box label="Look here" mark="arrow" from="20,30" to="60,50" color="3"></pro-box></pro-stage>'],
    attributes: {
      x: 'Where its left edge is, in percent of the picture.', y: 'Where its upper edge is.', w: 'How wide it is, in percent.', h: 'How high it is, in percent.', turn: 'How far it is turned, in degrees.', locked: 'It is seen and chosen, and stays where it is.', ratio: ['keep | free | …', 'Its shape as it is sized: it is kept, free, or one such as `16/9`.'], handles: ['all | corners | sides | x | top | none', 'Which handles it has.'], axis: ['x | y', 'It moves only this way.'],
      staysWithin: 'It stays on the picture.', min: 'The least size, in percent.', max: 'The most size, in percent.', radius: 'How round its corners are, in percent. Without it they cannot be rounded.', focusX: 'What of its own picture is in the middle, from 0 to 100.', focusY: 'The same up and down.', inner: 'How large its own picture is in it, in percent.', crop: 'The hand is on the picture inside it.', pivotX: 'The point it turns about, in percent of the box.', pivotY: 'The same up and down.',
      isText: 'It holds words, which are written where they stand.', words: 'The words in it.', letters: 'How large the letters are, in percent of the picture.', hiddenNow: 'It is not on the picture at this time, and is drawn as an outline.', tag: 'What stands over its edge in place of its label.', changed: 'Somebody changed it since you last looked.', proposed: 'It is only proposed.', aimed: 'It is pointed at in a list.', why: 'Why it is locked.', dims: 'All round it is dimmed.', number: 'A number outside its first corner.',
      mark: ['arrow | line | box | oval', 'It is drawn, in its own colour.'], from: 'Where an arrow or a line begins, as `x,y`.', to: 'Where it ends, as `x,y`.', startCorner: ['nw | ne | sw | se', 'The corner an arrow or a line begins in.'], width: 'How thick a mark is, in pixels of the picture.', edge: 'A dark line lies under a mark, so that it is read on any colour.',
    },
    properties: { value: ['Record<string, number | string>', 'All its numbers.'], stage: ['ProStage | null', 'The stage it stands on.'], picture: ['Element | null', 'The picture in it.'] },
    methods: { 'set(value: Partial<ProBox>, letters?: number): void': 'Sets several of its numbers at once.', 'goIn(): boolean': 'Goes to its words, or to its picture. False when it has neither.', 'goOut(keep: boolean): void': 'Leaves its picture, and keeps what was done or not.', 'write(): void': 'Lets the person write its words.', 'restore(value: Record<string, number | string>): void': 'Puts back what a `change` told.' },
    events: { ...hand(), input: '{ value: unknown; prop?: string }', change: ['{ from: Record<string, any>; to: Record<string, any>; prop?: string }', 'Once: all its numbers as two of `value`, or its `words`.'], refused: WHY },
    slots: { default: 'A picture, a video, a canvas or anything else that it holds.', note: 'What is written about it. It stands beside it.' },
    inside: 'keep line ends spans told natural insideOf setInside zoomInside drawMark drawNote drawWords drawTag',
  },
  'pro-path': {
    example: '<pro-stage><pro-box id="card" x="10" y="40" w="20" h="20"></pro-box><pro-path for="card" points="20,50,0 80,50,2" ghosts="4" time="1"></pro-path></pro-stage>',
    attributes: { points: 'Where it is and when: `x,y,seconds`, parted by spaces. The place is that of the middle, in percent.', eases: 'It comes and goes softly at each place.', for: 'The id of the box that goes. Without it the chosen one.', time: 'Where it is now, in seconds. It may be set in every frame.', ghosts: 'So many of it at equal times, faint.' },
    properties: { list: ['number[][]', 'The points as `[x, y, seconds]`.'], box: ['ProBox | null', 'The box that goes.'] },
    methods: { 'at(time: number): { x: number; y: number }': 'Where it is at a time.', 'restore(value: string): void': 'Puts back what a `change` told.' },
    events: { ...hand(), input: '{ value: string }', change: '{ from: string; to: string }' },
    inside: 'stage keysOf says adds told goesTo lays drawGhosts',
  },
  'pro-curve': {
    example: '<pro-curve label="Tone" points="0,0 .3,.2 .7,.85 1,1" smooth style="width: 240px; height: 180px"></pro-curve>',
    examples: ['<pro-curve label="Ease" mode="ease" points=".25,.1 .25,1" presets="Ease:.25,.1,.25,1 Slow end:0,0,.2,1" style="width: 200px; height: 200px"></pro-curve>'],
    attributes: {
      points: 'The points of the line: `x,y`, parted by spaces. `x,y,hold` stays at its height up to the next one. For an ease, its two arms.', min: 'What stands at its foot.', max: 'What stands at its top.', length: 'What stands at its right end.', step: 'How finely a point is set.', lines: 'So many lines across.', mode: ['line | ease', 'A line through points, or the ease of a move with its two arms.'], smooth: 'The line is round.', snap: 'A point is pulled to the lines.', presets: 'A list to choose from: `Ease:.25,.1,.25,1 Slow end:0,0,.2,1`.', channel: 'Which of `channels` is worked on.', now: 'Where the playhead stands on it. It may be set in every frame.', default: 'The points that a double click puts it back to.', said: 'A sentence under it.',
    },
    properties: { list: ['number[][]', 'The points as `[x, y, hold]`.'], behind: ['ArrayLike<number> | null', 'What is drawn behind it, such as a histogram, from 0 to 1.'], channels: ['{ value: string; color?: string; points: string }[] | null', 'Several lines, of which one is worked on.'], value: ['string', 'The same as `points`.'] },
    methods: { 'at(x: number): number': 'How high the line is at a place. An app that draws or plays by it gets the same.', 'reset(): void': 'Puts it back to its `default`.', 'play(seconds?: number): void': 'A dot runs along it, once.', 'restore(value: string | { channel: string; points: string } | null): void': 'Puts back what a `change` told.' },
    events: { ...hand(), input: '{ value: string | { channel: string; points: string } | null; mixed?: boolean }', change: ['{ from: any; to: any }', 'Once: the points, and with `channels` of which line.'], refused: WHY },
    inside: 'ease one span all xy way points_ dots closest_ told_ moveBy takeOut sweeps says_ types say told goesTo drawPoints kinds drawPresets',
  },
  'pro-scrub': {
    example: '<pro-scrub length="92" time="31" buffered="60" in="10" out="80"></pro-scrub>',
    attributes: { fps: 'Frames in a second. With it a time is a timecode, and the arrows go by frames.', in: 'Where what is kept begins, in seconds.', out: 'Where what is kept ends, in seconds.', buffered: 'How far it is loaded, in seconds.', for: 'The id of an audio or a video. It goes along with it and moves it.', near: 'It comes when the pointer is near, or when it does not play.', over: 'It lies over a picture.' },
    properties: { bands: ["{ start: number; end: number; kind?: 'kept' | 'cut' | 'chapter' | 'speaker'; label?: string; color?: string }[]", 'Stretches along it.'], marks: ['{ time: number; label?: string; kind?: string }[]', 'Places along it, which pull.'], frames: ['((time: number) => string) | null', 'The address of a small picture for a time, for its tip.'], value: ['{ in: number | null; out: number | null }', 'What is kept.'] },
    methods: { 'restore(value: { in: number | null; out: number | null }): void': 'Puts back what a `change` told.' },
    events: { ...hand(), seek: ['{ time: number; scrub: boolean }', 'The person goes somewhere. `scrub` while the hand is down.'], input: '{ value: { in: number | null; out: number | null } }', change: '{ from: { in: number | null; out: number | null }; to: { in: number | null; out: number | null } }', refused: WHY },
    inside: 'frame say wakes lets hides pulled goes sets told byKey shows hidesTip goesTo',
  },
  'pro-wave': {
    example: '<pro-wave label="Take 1" peaks="0,.2,.6,.9,.5,.7,.3,.8,.4,.1" length="8" start="1" end="6.5" fade-in="0.4" fade-out="0.8" style="height: 90px"></pro-wave>',
    attributes: {
      length: 'How long the sound is. Without it, as long as its `peaks` and their `rate` say.', offset: 'Where in the whole it begins, for the times it writes.', start: 'Where what is kept begins. Set, its ends can be dragged.', end: 'Where what is kept ends.', fadeIn: 'How long it fades in, in seconds. Set, its corner can be dragged.', fadeOut: 'How long it fades out, in seconds.', seam: 'Shows the end of the loop and its beginning, one after the other.', zoom: '0 is all of it, else points for one second.', channels: '`2` draws two, one over the other.', rate: 'So many peaks a second, where they do not say it.',
      state: ['reading | recording | missing | silent | empty', 'What it is, where it is not a wave.'], progress: 'How much of it is read, from 0 to 100.', words: 'What it says for its `state`.', look: ['fill | bars | small', 'How it is drawn.'], levelLine: 'Draws how loud it is on average over its peaks.', press: ['seek | range | play | none', 'What a press does: moves the playhead, chooses a stretch, sounds for as long as it is held, or nothing.'], rangeStart: 'Where the chosen stretch begins.', rangeEnd: 'Where the chosen stretch ends.', peaks: ['= PeaksOf | PeaksOf[] | null', 'What it is drawn from, two of them for two channels. In the markup numbers from 0 to 1.'],
      points: 'Where it is cut into slices, in seconds.', slices: 'Its slices are shown and can be dragged.', step: 'How far an arrow goes, in seconds.', for: 'The id of an audio or a video. It goes along with it and moves it.',
    },
    properties: { heads: ['Playhead[]', 'Playheads of what sounds from it at once. They may be set in every frame.'], hits: ['number[]', 'Where something begins, in seconds. Ends snap to these.'], crossing: ['((time: number) => number) | null', 'The nearest place where the sound goes through nought, which only the app can say.'], value: ['WaveValue', 'All that can be changed on it.'], from: ['number', 'The time at its left edge.'] },
    methods: { 'at(x: number): number': 'The time under a place of the window.', 'push(min: number, max: number): void': 'One more column while it is recorded, from −1 to 1.', 'clear(): void': 'Begins anew.', 'zoomBy(by: number, x?: number, dx?: number): void': 'Zooms so many times.', 'scrollFrom(time: number): void': 'Moves the view, so that it begins at this time.', 'reveal(time?: number): void': 'Brings a time into view. Without one, the playhead.', 'restore(value: Partial<WaveValue>): void': 'Puts back what a `change` told.' },
    events: { ...hand(), seek: ['{ time: number; scrub: boolean }', 'The person goes somewhere. `scrub` while the hand is down.'], 'play-from': ['{ time: number }', 'With `press="play"`: it is to sound from here.'], lift: ['{ time: number }', 'The hand lets go, so it is to stop.'], range: ['{ start: number | null; end: number | null }', 'A stretch is chosen.'], zoom: ['{ zoom: number; from: number; to: number }', 'The view is another.'], input: '{ value: WaveValue }', change: '{ from: Partial<WaveValue>; to: Partial<WaveValue>; prop: string }', refused: WHY },
    inside: 'read a b list pps seen x moved edges stays follows reads whole act presses over goes jumps seeks plays marks_ twice recut snapped shapes puts sets byKey says paint mean paintSeam goesTo place',
  },
  'pro-scopes': {
    example: '<pro-scopes kind="parade" for="shot" style="height: 160px"></pro-scopes>',
    attributes: { kind: ['waveform | histogram | parade | vectorscope', 'What it shows.'], kinds: ['of: waveform histogram parade vectorscope', 'Which of them its list offers. With none it has no list.'], for: 'The id of a video, a canvas or an img.', rate: 'It reads at most so often in a second.', gain: 'How bright its trace is.', live: 'It reads a canvas all the time.', region: 'The part of the picture it reads: `x,y,w,h`, in percent.' },
    properties: { pointer: ['{ x: number; y: number } | null', 'A pixel of the picture, in percent, that is marked in it.'], summary: ['string', 'What it shows, in words.'] },
    methods: { 'read(): void': 'Reads again, after something was drawn on a canvas.', 'feed(image: ImageData | CanvasImageSource): void': 'A picture as it is, in place of `for`.', 'restore(value: { kind?: string; gain?: number }): void': 'Puts back what a `change` told.' },
    events: { ...hand(), input: '{ value: unknown; prop: \'kind\' | \'gain\' }', change: '{ from: { kind?: string; gain?: number }; to: { kind?: string; gain?: number }; prop: \'kind\' | \'gain\' }', refused: WHY },
    inside: 'brightens finds area counts traces frame paint bins wheel marks levelAt says',
  },
  'pro-word': {
    says: 'One word of a transcript, or a few.',
    example: '<pro-words><pro-word start="0" end="0.4" speaker="Host">Welcome</pro-word></pro-words>',
    attributes: { start: 'When it is said, in seconds.', end: 'When it is over.', speaker: 'Who says it.', state: ['of: removed filler proposed doubtful corrected quiet marked', 'What is known of it.'], note: 'Why, for a word that is proposed or doubtful.', color: 'The colour of its mark.' },
    slots: { default: 'The word.' },
  },
  'pro-speaker': {
    says: 'Who speaks in a transcript, and in which colour.',
    example: '<pro-words><pro-speaker label="Host" color="2"></pro-speaker><pro-word start="0" end="0.4" speaker="Host">Welcome</pro-word></pro-words>',
    attributes: { label: 'The name, as the words have it in `speaker`.' },
  },
  'pro-words': {
    example: `<pro-words time="0.5" style="height: 160px">
  <pro-speaker label="Host" color="2"></pro-speaker>
  <pro-word start="0" end="0.4" speaker="Host">Welcome</pro-word>
  <pro-word start="0.4" end="0.7" speaker="Host" state="filler">um</pro-word>
  <pro-word start="0.9" end="1.3" speaker="Host">back.</pro-word>
</pro-words>`,
    attributes: { time: 'Where the playhead stands. The word that is said is marked. It may be set in every frame.', for: 'The id of a player, or of a timeline. It goes along with it, and the marked words are its range.', follows: 'The word that is said stays in view.', pause: 'A rest of so many seconds is written between the words.', hideRemoved: 'What is taken out is not seen.', moves: 'Marked words can be carried to another place.', onLane: 'It lies in a lane, each word at its time.', empty: 'What it says while there are no words.' },
    properties: {
      words: ['Word[]', 'The words, in the order they are said. What is set takes the place of the markup.'], speakers: ['{ label: string; color?: string | number }[]', 'Who speaks: the name as the words have it in `speaker`, and its colour.'], cuts: ['{ start: number; end: number }[]', 'Stretches that are out.'], run: ['{ from: number; to: number; words: (Word | Pause)[]; start: number; end: number } | null', 'What is marked.'], value: ['{ start: number; end: number } | null', 'The time of what is marked.'],
    },
    methods: { 'select(from: number, to?: number): void': 'Marks words by their place.', 'selectTime(start: number, end: number): void': 'Marks what is said between two times.', 'clear(): void': 'Marks nothing.', 'find(text: string, still?: boolean): { count: number; at: number }': 'Finds words that follow each other.', 'next(by?: number): { count: number; at: number }': 'Goes to the next that was found, or with −1 to the last one.', 'restore(value: { word: string | number; text: string }): void': 'Puts back what a `change` told.' },
    events: {
      ...hand(), seek: ['{ time: number }', 'A word was pressed.'], range: ['{ start: number; end: number } | null', 'Other words are marked.'], remove: ['{ words: (Word | Pause)[]; start: number; end: number }', 'These are to go out.'], 'bring-back': ['{ words: (Word | Pause)[]; start: number; end: number }', 'These are to come back.'], place: ['{ words: (Word | Pause)[]; start: number; end: number; before: Word | null }', 'These are to stand before another.'], accept: ['{ words: Word[]; start: number; end: number }', 'What was proposed is wanted.'], leave: ['{ words: Word[]; start: number; end: number }', 'What was proposed is not wanted.'],
      speaker: ['{ speaker: string; start: number; end: number }', 'The head of a speaker was pressed.'], follow: ['{ on: boolean }', 'The person looked elsewhere, or wants it to follow again.'], input: '{ value: unknown }', change: ['{ from: { word: string | number; text: string }; to: { word: string | number; text: string }; prop: \'text\'; word: Word }', 'A word was written over.'], refused: WHY,
    },
    slots: { default: 'Words and speakers, as `pro-word` and `pro-speaker`.', range: 'What can be done with what is marked. It stands at its end.' },
    inside: 'reads gather lays toldRun counts listens height measures fills html hid span paraOf brings marks shows goesTo keepsUp loosens asks bars itemAt hands puts opens speaks seeks sentence removes writes puts_ byKey bySentence lines strips',
  },
  'pro-compare': {
    example: '<pro-compare label="Grade" names="Before,After"><img slot="a" src="before.jpg" alt="Before"><img slot="b" src="after.jpg" alt="After"></pro-compare>',
    attributes: { value: 'Where the line stands, in percent, or how much of the second is seen.', way: ['wipe | side | flip | mix', 'How the two are shown: with a line between them, beside each other, one at a time, or one through the other.'], names: 'What the two are called, parted by a comma.', down: 'The line lies, and moves up and down.', syncs: 'Two videos play as one.', zoom: 'How far it is zoomed: 1 is all of it.', panX: 'How far it is moved to the side.', panY: 'How far it is moved up or down.' },
    methods: { 'zoomBy(by: number, x: number, y: number, dx?: number, dy?: number): void': 'Zooms so many times. What is under the point of the window stays there.' },
    events: { ...hand('number'), press: ["{ value: 'a' | 'b' }", 'With `way="flip"`: the other one is shown.'], zoom: ['{ zoom: number; panX: number; panY: number }', 'It was zoomed or moved.'] },
    slots: { a: 'The first.', b: 'The second.' },
    inside: 'flipped kids staged kind pairs parts_ called',
  },
  'pro-viewer': {
    example: '<pro-viewer heading="Covers" sizes="Album:300 Phone:96"><img src="one.jpg" alt="One"><img src="two.jpg" alt="Two" data-note="Chosen"></pro-viewer>',
    base: 'ProDialog',
    attributes: { view: ['one | two | small', 'One picture large, two beside each other, or each at its real sizes.'], at: 'Which picture it shows, from 0.', other: 'Which one stands beside it.', sizes: 'The sizes they will be seen at: `Album:300 Phone:96`, in points.', empty: 'What it says while there is no picture in it.' },
    properties: { pictures: ['Element[]', 'The pictures in it.'] },
    methods: { 'showAt(at: number, opener?: Element): void': 'Opens it at a picture.', 'step(by: number, right?: boolean): void': 'Goes to another picture. With `right`, the one beside it does.' },
    events: { choose: ['{ value: number; values: number[] }', 'Another picture is shown, by its place.'] },
    slots: { default: 'Pictures, as `img` or `canvas`. `alt` is the name.' },
    on: { img: { 'data-note': 'A word beside the name.' } },
    inside: 'kindOf says side',
  },
};
