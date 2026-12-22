# Music

<!-- Written by pages.mjs from the elements, from api.mjs and from docs/notes. Change it there, and run the build. -->

What a sound is played and shaped with.

`import 'pro-ui/music'`, or `dist/parts/music.js`. [What the tables say](README.md), and [what every element has](core.md#every-element).

[`pro-keyboard`](#pro-keyboard) · [`pro-display`](#pro-display) · [`pro-trace`](#pro-trace) · [`pro-pad-button`](#pro-pad-button) · [`pro-launch`](#pro-launch) · [`pro-device`](#pro-device) · [`pro-chain`](#pro-chain) · [`pro-lfo`](#pro-lfo) · [`pro-mod`](#pro-mod) · [`pro-note`](#pro-note) · [`pro-cells`](#pro-cells) · [`pro-strip`](#pro-strip) · [`pro-mixer`](#pro-mixer) · [`pro-map`](#pro-map) · [`pro-band`](#pro-band) · [`pro-eq`](#pro-eq) · [`pro-dynamics`](#pro-dynamics) · [`pro-envelope`](#pro-envelope) · [`pro-bars`](#pro-bars)

- Nothing here makes a sound. The elements draw, are played and tell. What sounds is the app's.
- What moves with the sound is made to be set in every frame: `lit-notes`, `progress`, `now`,
  `setLevels()`, `feed()`, `push()`.
- `noteName(60)` is C4, so `low` and `high` count as MIDI does.

## pro-keyboard

Piano keys that are played, or on which notes are chosen.

```html
<pro-keyboard low="48" high="72" scale="minor" root="9" typing style="height: 96px"></pro-keyboard>
```

```html
<pro-keyboard label="Notes of the chord" pick chosen="60 64 67" low="60" high="71" style="height: 72px"></pro-keyboard>
```

- The lower on a key it is pressed, the louder it plays. Each finger plays its own.
- `typing` hears the letters of the computer while no field is typed in.
- `bands` draws ranges under the keys, for a split. Their ends are dragged, or walked with ← →
  and moved with ↑ ↓.
- By the keys, ↑ and → go to the next higher one, ↓ and ← to the next lower one, and PageUp and
  PageDown an octave, also to keys that are out of sight.
- Where not all keys fit, it opens at the lowest that is `chosen`, or where the letters play.

| Attribute | Takes | At first | What it does |
| --- | --- | --- | --- |
| `label` | words | `Keys` | What a person reads, and its name for a screen reader. |
| `low` | a number | `48` | The lowest note, as MIDI counts them: 60 is C4. |
| `high` | a number | `72` | The highest note. |
| `octave` | a number | `4` | The octave that the keys of the computer play. |
| `velocity` | a number | `0.8` | How hard a key of the computer plays, from 0 to 1. |
| `scale` | `major`, `minor`, `dorian`, `phrygian`, `lydian`, `mixolydian`, `locrian`, `harmonic`, `pentatonic`, `minor-pentatonic` or another |  | The scale it shows, by its name or as a list of steps such as `0,3,7`. |
| `root` | a number | `0` | The first note of the scale, from 0 (C) to 11 (B). |
| `lock` | yes or no |  | Only the notes of the scale can be played. |
| `latch` | yes or no |  | What is played goes on until it is pressed again. |
| `typing` | yes or no |  | The letters of the computer play it: A S D are white keys, W E black ones. |
| `pick` | yes or no |  | A press chooses notes and plays none. |
| `names` | `c`, `all` | `c` | Which keys have their name on them. |
| `down` | yes or no |  | It stands upright, beside the rows of `pro-cells`. |
| `readonly` | yes or no |  | It only shows. |
| `small` | yes or no |  | It is drawn lower, for a place that only shows. |
| `lit-notes` | words |  | What sounds from outside, as `60 64:0.5`. It may be set in every frame. |
| `chosen` | words |  | The notes that are chosen, such as `60 64 67`. |
| `suggested` | words |  | Notes that are only proposed. |
| `disabled` | yes or no |  | It is off. |
| `why` | words |  | Why it is off. It is then still reached by Tab, and says so. A knob, a fader, a slider and a mixer strip show it in the place of their number where it fits, so keep it to a few words. |

| Property | Type | What it holds |
| --- | --- | --- |
| `bands` | `KeyBand[]` | Ranges over the keys. Their ends can be dragged. |
| `sounding` | `number[]` | The notes that sound now. Only to read. |
| `base` | `number` | The note that the letter A plays. Only to read. |

| Method | What it does |
| --- | --- |
| `letGo(all?: boolean): void` | Lets go of what is held. With `all` what latches too. |
| `reveal(note: number): void` | Brings a note in sight, where not all of them fit. |
| `shift(by: number): void` | Shows keys further up or down. |
| `restore(value: string \| { bands: KeyBand[] }): void` | Puts back what a `change` told. |

| Event | `detail` | When |
| --- | --- | --- |
| `noteon` | `{ note: number; velocity: number }` | A key goes down. |
| `noteoff` | `{ note: number }` | A key comes up. |
| `grab` | `{ value: unknown }` | A hand takes it. |
| `release` | `{ value: unknown; changed: boolean }` | The hand lets go. `changed` says whether it did anything. |
| `input` | `{ value: string \| KeyBand[]; prop?: 'bands' }` | As it changes. |
| `change` | `{ from: any; to: any; prop?: 'bands' }` | Once: other notes are chosen, or a range has other ends. |
| `refused` | `{ why: string }` | It is off and was pressed. `why` is the reason, if it has one. |

| With a mouse and keys | What happens |
| --- | --- |
| Press | Plays, louder at the foot of a key |
| Slide | Goes from key to key |
| Space | Plays the key in focus |
| Enter | Holds it on |
| Esc | Lets all go |
| ← → on a range | The next of its ends |
| ↑ ↓ on a range | Moves that end |
| **With a finger** |  |
| Press | Plays, each finger its own |
| Slide | Goes from key to key |

## pro-display

A picture of what a device does. Where it is bound to two knobs, dragging in it turns them.

```html
<pro-display label="Filter" x="#cutoff" y="#resonance" caption="Low pass" height="96"></pro-display>
```

The app draws, and the element gives it the canvas, the clock, the colours and the values of the
controls it is bound to:

```js
display.paint = (ctx, { w, h, values, colour }) => {
  ctx.fillStyle = colour('accent');
  ctx.fillRect(0, h, w * values.x / 100, -h * values.y / 100);
};
```

The controls tell their own `input` and `change`, and what is drawn follows them.

| Attribute | Takes | At first | What it does |
| --- | --- | --- | --- |
| `label` | words |  | What a person reads, and its name for a screen reader. |
| `ratio` | words |  | Its shape, such as `16/9`, in place of a height. |
| `height` | a number | `96` | How high it is, in points. |
| `live` | yes or no |  | It is drawn anew in every frame. |
| `x` | words |  | A selector of the control that a drag to the side turns. |
| `y` | words |  | A selector of the control that a drag up and down turns. |
| `wheel` | words |  | A selector of the control that the wheel turns. |
| `handle` | yes or no |  | It shows a handle where the two controls stand. |
| `caption` | words |  | A few words in its corner. |
| `rest` | words |  | What it says while there is nothing to see. |
| `disabled` | yes or no |  | It is off. |
| `why` | words |  | Why it is off. It is then still reached by Tab, and says so. A knob, a fader, a slider and a mixer strip show it in the place of their number where it fits, so keep it to a few words. |

| Property | Type | What it holds |
| --- | --- | --- |
| `paint` | `Paint \| null` | Your own function that draws it. |
| `handles` | `{ x?: string; y?: string; wheel?: string; label?: string }[]` | Several places to take hold of, each with its controls. |

| Method | What it does |
| --- | --- |
| `redraw(): void` | Draws it again before the next frame. |

| Event | `detail` | When |
| --- | --- | --- |
| `grab` | `{ value: unknown }` | A hand takes it. |
| `release` | `{ value: unknown; changed: boolean }` | The hand lets go. `changed` says whether it did anything. |
| `refused` | `{ why: string }` | It is off and was pressed. `why` is the reason, if it has one. |

| Slot | What stands there |
| --- | --- |
| `over` | What stands over the picture. |

| With a mouse and keys | What happens |
| --- | --- |
| Drag | Turns two knobs at once |
| ⇧ | Fine |
| Double-click | Puts both back |
| **With a finger** |  |
| Drag its handle | Turns two knobs at once (not always there) |
| Hold, then drag | Turns two knobs at once, from anywhere in it |
| Double-tap | Puts both back |

## pro-trace

A line that shows how a value went over the last seconds.

```html
<pro-trace label="Reduction" seconds="4" min="-24" max="0" unit="dB" lines="-6:aim"></pro-trace>
```

`push(value)` adds to what was. `feed(samples)` with `scope` shows a wave that stands still.

| Attribute | Takes | At first | What it does |
| --- | --- | --- | --- |
| `label` | words |  | What a person reads, and its name for a screen reader. |
| `seconds` | a number | `4` | How far back it goes. |
| `min` | a number | `0` | What stands at its foot. |
| `max` | a number | `1` | What stands at its top. |
| `step` | a number | `0.1` | How finely a number is written and a line is dragged. |
| `unit` | words |  | What stands behind the number. |
| `look` | `line`, `fill`, `bars` | `line` | How it is drawn. |
| `lines` | words |  | Lines across it: `-14:threshold -3`. One with a name can be dragged. |
| `scope` | yes or no |  | It shows a wave that stands still, given by `feed`. |
| `frozen` | yes or no |  | It is held, to be read. |
| `height` | a number | `64` | How high it is, in points. |

| Method | What it does |
| --- | --- |
| `push(value: number \| [number, number]): void` | One value more, or two for two lines. |
| `feed(data: ArrayLike<number>): void` | A stretch of sound, for `scope`. |
| `keep(on: boolean): void` | Holds it, or lets it go on. |
| `line(name: string): number \| undefined` | Where a line stands. |
| `restore(value: Record<string, number>): void` | Puts back what a `change` told. |

| Event | `detail` | When |
| --- | --- | --- |
| `grab` | `{ value: unknown }` | A hand takes it. |
| `release` | `{ value: unknown; changed: boolean }` | The hand lets go. `changed` says whether it did anything. |
| `input` | `{ value: number; prop: string }` | As it changes. |
| `change` | `{ from: Record<string, number>; to: Record<string, number>; prop: string }` | Once: a line stands somewhere else. `prop` is its name. |
| `freeze` | `{ on: boolean }` | The person held it, or let it go on. |

| With a mouse and keys | What happens |
| --- | --- |
| Click | Holds it still |
| Point at it, ← → | Read the value there, while it is held |
| Drag a dashed line, ↑ ↓ | Sets it |
| **With a finger** |  |
| Tap | Holds it still |
| Slide | Reads the value there |
| Drag a dashed line | Sets it |

## pro-pad-button

A pad that starts and stops one thing.

```html
<pro-pad-button value="kick" label="Kick" keys="1" color="4" mode="gate"></pro-pad-button>
```

It is stopped, waits or plays as `state` says, and the app sets that: a press only asks, by
`launch`.

| Attribute | Takes | At first | What it does |
| --- | --- | --- | --- |
| `value` | words |  | What `launch` says was pressed. |
| `label` | words |  | What a person reads, and its name for a screen reader. |
| `note` | words |  | A few words beside the label. |
| `state-label` | words |  | Your own word for its state. |
| `dots` | words |  | Small dots for what is in it: `1 3:hollow 5:faint`, by colour. |
| `kept` | yes or no |  | It stays while others are dealt anew. |
| `icon` | words |  | A drawing, by its name: `iconNames()` lists them. |
| `keys` | words |  | Keys that press it, such as `mod+s`. With `data-pro-keys="shown"` on it, or around it up to the whole page, they are drawn and press nothing. |
| `color` | 1 to 8, or a CSS colour | `1` | 1 to 8 of the scheme, or any CSS colour. |
| `state` | `stopped`, `waiting`, `playing`, `recording`, `stopping`, `held`, `empty`, `add` or another | `stopped` | What it does now. The app sets it. `add` is a pad that asks for one more. |
| `mode` | `toggle`, `gate`, `now` |  | What a press does: starts and stops, sounds while it is held, or starts anew each time. Without it that of its grid. |
| `selected` | yes or no |  | It is chosen among others. |
| `row` | a number |  | In which row it stands, from 1. Without it the grid lays it. |
| `column` | a number |  | In which column it stands, from 1. |
| `progress` | a number | `0` | How far it is, from 0 to 1. It may be set in every frame. |
| `disabled` | yes or no |  | It is off. |
| `why` | words |  | Why it is off. It is then still reached by Tab, and says so. A knob, a fader, a slider and a mixer strip show it in the place of their number where it fits, so keep it to a few words. |

| Property | Type | What it holds |
| --- | --- | --- |
| `place` | `PadPlace` | Its value with its row and its column. Only to read. |

| Method | What it does |
| --- | --- |
| `flash(): void` | Lights it for a moment, for a cue that hit it. |

| Event | `detail` | When |
| --- | --- | --- |
| `launch` | `PadPlace & { on: boolean; velocity: number }` | It was pressed. `on` is whether it is to sound. |
| `stop` | `{ column: number }` | A pad in the slot `column` asks to stop its column. |
| `add` | `PadPlace` | One with the state `add` was pressed. |
| `clear` | `PadPlace` | Delete was pressed on it. |
| `change` | `{ from: { kept: boolean }; to: { kept: boolean }; prop: 'kept' }` | It is kept, or not any more. |
| `input` | `{ value: boolean; prop: 'kept' }` | As it changes. |
| `refused` | `{ why: string }` | It is off and was pressed. `why` is the reason, if it has one. |

| With a mouse and keys | What happens |
| --- | --- |
| Press | Starts it, or stops it |
| ⌥ click | Chooses it without starting |
| Right-click, ⌥ Enter | Keeps it, where pads are kept |
| **With a finger** |  |
| Tap | Starts it, or stops it |
| Hold | Plays it as long, where it is a gate, or keeps it |

## pro-launch

A grid of pads that start and stop clips, scenes or sounds.

```html
<pro-launch label="Clips" columns="2">
  <pro-pad-button value="beat" label="Beat" color="4" state="playing"></pro-pad-button>
  <pro-pad-button value="bass" label="Bass" color="6"></pro-pad-button>
</pro-launch>
```

- With `mode="toggle"` a pad starts when a finger lifts, so that a swipe scrolls. With `gate` and
  `now` it starts as it is touched.
- A pad stands where its `row` and `column` say. One in the slot `row` stands before a row and
  starts it, and one in the slot `column` stands over a column and stops it.
- Pads that do not fit at their least width scroll sideways in the grid.

| Attribute | Takes | At first | What it does |
| --- | --- | --- | --- |
| `label` | words |  | What a person reads, and its name for a screen reader. |
| `columns` | a number | `4` | So many beside each other. |
| `rows` | a number |  | So many under each other. Without it as many as it needs. |
| `mode` | `toggle`, `gate`, `now` | `toggle` | What a press of a pad does, where the pad does not say. |
| `editing` | yes or no |  | Pads are chosen, carried and taken out, and none sounds. |
| `show-stops` | yes or no |  | Has a row that stops each column. |
| `adds` | yes or no |  | An empty place asks for one. |
| `accepts` | words | `*` | What can be put down on a place: kinds of your own, or `*` for all. |
| `keeps` | yes or no |  | A pad can be kept, by a right click or by holding it. |
| `drag` | words |  | Pads can be carried out of it, as this kind of thing. |

| Property | Type | What it holds |
| --- | --- | --- |
| `pads` | `ProPadButton[]` | Its pads. Only to read. |
| `value` | `string` | The one that is chosen. Only to read. |

| Method | What it does |
| --- | --- |
| `choose(pad: ProPadButton): void` | Chooses a pad. |
| `restore(value: { pads: PadPlace[] }): void` | Puts two pads back that changed places. |

| Event | `detail` | When |
| --- | --- | --- |
| `grab` | `{ value: unknown }` | A hand takes it. |
| `release` | `{ value: unknown; changed: boolean }` | The hand lets go. `changed` says whether it did anything. |
| `launch` | `PadPlace & { on: boolean; velocity: number }` | A pad was pressed. |
| `stop` | `{ column: number }` | A column is to stop. |
| `add` | `PadPlace` | An empty place was pressed. |
| `clear` | `PadPlace` | A pad is to be taken out. |
| `choose` | `PadPlace & { values: string[] }` | A pad was chosen, while `editing`. |
| `input` | `{ value: unknown; prop: string }` | As it changes. |
| `change` | `{ from: { pads: PadPlace[] }; to: { pads: PadPlace[] }; prop: 'pads' }` | Two pads changed places. |
| `place` | `Carried & PadPlace` | Something was put down on a place. |

| Slot | What stands there |
| --- | --- |
| none | Pads, as `pro-pad-button`. |
| `row` | A pad at the start of each row, which starts it. |
| `column` | A pad over each column, which stops it. |

| With a mouse and keys | What happens |
| --- | --- |
| Press | Starts or stops a pad |
| ⌥ click | Chooses it |
| Right-click | Keeps it |
| Drag | Carries it out |
| ← → ↑ ↓ | Go over the grid |
| Delete | Empties it |
| **With a finger** |  |
| Tap | Starts or stops a pad |
| Swipe | Scrolls, where a pad starts as you let go |
| Hold | Keeps it |
| Hold, then drag | Carries it out |

## pro-device

One instrument or effect: its name, its power and its controls.

```html
<pro-device value="comp" label="Compressor" summary="−18 dB, 4:1">
  <pro-knob label="Threshold" name="threshold" value="-18" min="-60" max="0" unit="dB"></pro-knob>
  <pro-knob label="Ratio" name="ratio" value="4" min="1" max="20" step="0.1" unit="×"></pro-knob>
</pro-device>
```

It takes the face that a plug-in has: a `ground` and an `accent` of its own, on which it writes in
black or white, whichever is read. In a strip it shows its power and its name only.

| Attribute | Takes | At first | What it does |
| --- | --- | --- | --- |
| `value` | words |  | What its events say it is. |
| `kind` | words |  | What kind of thing it is, for one that was given a name of its own. |
| `label` | words |  | What a person reads, and its name for a screen reader. |
| `on` | yes or no | yes | It works. Off, the sound goes past it. |
| `look` | `flat`, `upright`, `spread`, `dense` | `flat` | How its controls lie. |
| `ground` | words |  | A ground of its own, as a CSS colour. Its inks are made to be read on it. |
| `accent` | words |  | An accent of its own. |
| `open` | yes or no | yes | It is unfolded, or shown. |
| `summary` | words |  | What it says while it is folded. |
| `rows` | a number |  | So many rows of controls. The rest is behind a button. |
| `width` | a number |  | How wide it is, in points. |
| `missing` | yes, or the words for it |  | What it is about is not there. A text says so in words of your own. |
| `busy` | yes, or the words for it |  | It works on something. A text says what: `busy="Reading the disk"`. |
| `failed` | words |  | What went wrong with what was asked for. |
| `selected` | yes or no |  | It is chosen among the others. |
| `disabled` | yes or no |  | It is off. |
| `why` | words |  | Why it is off. It is then still reached by Tab, and says so. A knob, a fader, a slider and a mixer strip show it in the place of their number where it fits, so keep it to a few words. |

| Method | What it does |
| --- | --- |
| `rename(): void` | Lets the person type its name. |
| `choose(): void` | Chooses it. |
| `opens(): void` | Asks for its own window. |
| `menu(x?: number, y?: number): void` | Opens its menu. |

| Event | `detail` | When |
| --- | --- | --- |
| `grab` | `{ value: unknown }` | A hand takes it. |
| `release` | `{ value: unknown; changed: boolean }` | The hand lets go. `changed` says whether it did anything. |
| `change` | `{ from: { on?: boolean; label?: string }; to: { on?: boolean; label?: string }; prop: 'on' \| 'label' }` | It was switched on or off, or named. |
| `input` | `{ value: unknown; prop: 'on' \| 'label' }` | As it changes. |
| `fold` | `{ open: boolean; value: string }` | It was folded or opened. |
| `choose` | `{ value: string; values: string[] }` | It was chosen. |
| `open` | `{ value: string }` | It was pressed twice: it is wanted in a window of its own. |
| `pick` | `{ value: string }` | A line of its menu was taken. |
| `remove` | `{ value: string }` | It is to be taken out. |
| `refused` | `{ why: string }` | It is off and was pressed. `why` is the reason, if it has one. |

| Slot | What stands there |
| --- | --- |
| none | Its controls. |
| `preset` | The list of its presets, in the head. |
| `display` | A picture of what it does. |
| `reading` | What it says at the foot of the head, such as a small meter. |
| `tools` | More buttons in the head. |
| `menu` | Lines of its menu, as `pro-item`. |
| `action` | What can be done where something `failed` or is `missing`. |

Parts that [the help](../help.md) of an app can speak of: `power` `fold` `order` `more`.

| With a mouse and keys | What happens |
| --- | --- |
| Click the power sign | Off, and on again |
| Double-click the name | Opens it large |
| F2 | Gives it a name |
| Delete | Takes it out |
| **With a finger** |  |
| Tap the power sign | Off, and on again |
| Hold the name | Opens its menu |

## pro-chain

The effects a sound passes, in their order.

```html
<pro-chain label="Voice effects" moves>
  <pro-device value="eq" label="EQ"></pro-device>
  <pro-device value="comp" label="Compressor"></pro-device>
</pro-chain>
```

A device that is carried to another chain leaves the one with `remove`, where `moved` is said, and
comes to the other with `place`.

| Attribute | Takes | At first | What it does |
| --- | --- | --- | --- |
| `label` | words |  | What a person reads, and its name for a screen reader. |
| `down` | yes or no |  | They stand one under the other. |
| `accepts` | words | `device` | What can be put down in it. A device from another chain is a `device`. |
| `readonly` | yes or no |  | It is read and not changed. |
| `moves` | yes or no |  | Each device has two arrows that move it by one place. |
| `plus` | words | `Add` | What the button at its end is called. Empty leaves it out. |
| `disabled` | yes or no |  | It is off. |
| `why` | words |  | Why it is off. It is then still reached by Tab, and says so. A knob, a fader, a slider and a mixer strip show it in the place of their number where it fits, so keep it to a few words. |

| Property | Type | What it holds |
| --- | --- | --- |
| `devices` | `ProDevice[]` | The devices, in order. Only to read. |
| `value` | `string[]` | Their values, in order. Only to read. |

| Method | What it does |
| --- | --- |
| `step(device: ProDevice, by: number): void` | Moves a device by so many places. |
| `restore(value: string[]): void` | Puts them back in this order. |

| Event | `detail` | When |
| --- | --- | --- |
| `grab` | `{ value: unknown }` | A hand takes it. |
| `release` | `{ value: unknown; changed: boolean }` | The hand lets go. `changed` says whether it did anything. |
| `input` | `{ value: string[] }` | As it changes. |
| `change` | `{ from: string[]; to: string[] }` | Once: another order, or one that came from or went to another chain. |
| `add` | `{ index: number }` | One more is wanted at this place. |
| `edit` | `{ do: 'duplicate'; value: string; index: number }` | A copy is wanted at this place. |
| `remove` | `{ value: string; moved?: true }` | One is to be taken out. `moved` is one that went to another chain, where it stands already. |
| `place` | `Carried & { index: number }` | Something was put down at this place. |
| `refused` | `{ why: string }` | It is off and was pressed. `why` is the reason, if it has one. |

| Slot | What stands there |
| --- | --- |
| none | Devices, as `pro-device`. |
| `start` | What stands before the first. |
| `end` | What stands after the last. |

| With a mouse and keys | What happens |
| --- | --- |
| Drag a name | Puts it in another place |
| ⌥ drag | Makes a copy |
| Click + between two | Adds one there (not always there) |
| ← → | The next one |
| ⌥ ← → | Moves the chosen one |
| Click its arrows | Move it one place at a press (not always there) |
| **With a finger** |  |
| Drag the dots | Puts it in another place |
| Hold a name | Takes it, or opens its menu |

## pro-lfo

A wave that goes round and moves what it is tied to.

```html
<pro-lfo label="LFO 1" shape="triangle" rate="2.5" depth="60" runs></pro-lfo>
```

`wave(shape, turns, points)` is the height that is drawn, so that a sound can follow the same
line.

| Attribute | Takes | At first | What it does |
| --- | --- | --- | --- |
| `label` | words | `LFO` | What a person reads, and its name for a screen reader. |
| `shape` | `sine`, `triangle`, `square`, `saw`, `ramp`, `random`, `custom` | `sine` | The form of its wave. `custom` is that of `points`. |
| `rate` | a number | `1` | How fast it goes round. |
| `rate-unit` | `Hz`, `s` | `Hz` | What `rate` counts: rounds in a second, or seconds for a round. |
| `depth` | a number | `100` | How far it goes, in percent. |
| `phase` | a number | `0` | Where it begins, in degrees. |
| `sync` | `4/1`, `2/1`, `1/1`, `1/2D`, `1/2`, `1/4D`, `1/2T`, `1/4`, `1/8D`, `1/4T`, `1/8`, `1/16D`, `1/8T`, `1/16`, `1/16T`, `1/32` |  | The note that one round lasts. Empty is free of the tempo. |
| `tempo` | a number | `120` | Beats in a minute. |
| `points` | words | `0,0 .5,1 1,0` | The line of a `custom` one, as `0,0 .5,1 1,0`. |
| `on` | yes or no | yes | It works. |
| `runs` | yes or no |  | Its dot goes round by itself. |
| `disabled` | yes or no |  | It is off. |
| `why` | words |  | Why it is off. It is then still reached by Tab, and says so. A knob, a fader, a slider and a mixer strip show it in the place of their number where it fits, so keep it to a few words. |

| Property | Type | What it holds |
| --- | --- | --- |
| `value` | `Lfo` | All of it. What is set may be a part of it. |
| `now` | `number \| null` | Where in its round it is, from 0 to 1. It may be set in every frame. |
| `hz` | `number` | How many rounds it makes in a second. Only to read. |

| Method | What it does |
| --- | --- |
| `restore(value: Partial<Lfo> \| { on: boolean }): void` | Puts back what a `change` told. |

| Event | `detail` | When |
| --- | --- | --- |
| `grab` | `{ value: unknown }` | A hand takes it. |
| `release` | `{ value: unknown; changed: boolean }` | The hand lets go. `changed` says whether it did anything. |
| `input` | `{ value: Lfo \| boolean; prop?: string }` | As it changes. |
| `change` | `{ from: any; to: any; prop?: string }` | Once: what of it changed, before and after. |
| `refused` | `{ why: string }` | It is off and was pressed. `why` is the reason, if it has one. |

Parts that [the help](../help.md) of an app can speak of: `shape` `rate` `depth` `sync`.

| With a mouse and keys | What happens |
| --- | --- |
| Drag along | Rate |
| Drag up and down | Depth |
| Drag the dot | Where it begins |
| ⇧ | Fine |
| Double-click | Puts back what was moved last |
| **With a finger** |  |
| Hold, then drag along | Rate |
| Hold, then up and down | Depth |
| Drag the dot | Where it begins |
| Double-tap | Puts it back |

## pro-mod

Something that moves by itself. Pull its plug onto a control and it moves that.

```html
<pro-mod value="lfo-1" label="LFO 1" color="5"></pro-mod>
```

- What can be tied has a `name`. `links` holds the depths by those names, in percent.
- Resting the plug on a control takes hold of it. From there up and down sets how far.

| Attribute | Takes | At first | What it does |
| --- | --- | --- | --- |
| `value` | words |  | What it is called in `connect`. |
| `label` | words |  | What a person reads, and its name for a screen reader. |
| `color` | 1 to 8, or a CSS colour |  | 1 to 8 of the scheme, or any CSS colour. |
| `within` | words |  | A selector: only controls in there can be tied. Without it all of the page. |
| `disabled` | yes or no |  | It is off. |
| `why` | words |  | Why it is off. It is then still reached by Tab, and says so. A knob, a fader, a slider and a mixer strip show it in the place of their number where it fits, so keep it to a few words. |

| Property | Type | What it holds |
| --- | --- | --- |
| `links` | `Link[]` | What it moves, by the `name` of each control, and how far, in percent. |
| `now` | `number \| null` | Its value as it is now, from 0 to 1. It may be set in every frame. |

| Method | What it does |
| --- | --- |
| `connect(control: Element, depth?: number): void` | Ties it to a control. |
| `wait(on: boolean): void` | The next control that is pressed is tied to it. |

| Event | `detail` | When |
| --- | --- | --- |
| `grab` | `{ value: unknown }` | A hand takes it. |
| `release` | `{ value: unknown; changed: boolean }` | The hand lets go. `changed` says whether it did anything. |
| `connect` | `{ source: string; target: string; depth: number }` | It is tied to a control. |
| `depth` | `{ source: string; target: string; depth: number }` | It moves a control further or less. |
| `disconnect` | `{ source: string; target: string }` | A control is free of it. |
| `input` | `{ value: Link[]; prop: 'links' }` | As it changes. |
| `change` | `{ from: { links: Link[] }; to: { links: Link[] }; prop: 'links' }` | Once, for any of these. |
| `refused` | `{ why: string }` | It is off and was pressed. `why` is the reason, if it has one. |

| With a mouse and keys | What happens |
| --- | --- |
| Pull the plug onto a knob | Ties the two; up and down sets how far |
| Click the plug, then a knob | The same without pulling |
| Click its name | Shows what it moves |
| **With a finger** |  |
| Pull the plug onto a knob | Ties the two |
| Tap the plug, then a knob | The same without pulling |
| Tap its name | Shows what it moves |

## pro-note

One note.

```html
<pro-note start="0" length="2" pitch="64" velocity="0.7"></pro-note>
```

| Attribute | Takes | At first | What it does |
| --- | --- | --- | --- |
| `start` | a number | `0` | Where it begins, in beats. |
| `length` | a number | `1` | How long it lasts, in beats. |
| `pitch` | a number | `60` | How high it is: 60 is C4. |
| `velocity` | a number | `0.8` | How hard it is played, from 0 to 1. |
| `selected` | yes or no |  | It is chosen among others. |
| `muted` | yes or no |  | It is not heard. |

## pro-cells

A field of steps or notes, drawn by hand.

```html
<pro-cells label="Drums" columns="16" names="Kick,Snare,Hat" values="0:0 0:8 1:4 1:12 2:2:.5" style="height: 120px"></pro-cells>
```

```html
<pro-cells label="Bass" mode="notes" low="36" high="48" length="4" scale="minor" show-velocity style="height: 200px">
  <pro-note start="0" length="1" pitch="38"></pro-note>
  <pro-note start="1.5" length="0.5" pitch="41"></pro-note>
</pro-cells>
```

- Steps are `values`, which a form sends too. Notes are `pro-note` in it, or the property `notes`.
- By the keys, in steps: Space or Enter turns one on, ⌥ ↑ ↓ sets how loud. In notes: Enter adds
  one, ⌥ with the arrows moves it, ⌥ ⇧ ← → makes it longer or shorter, ⌥ ⇧ ↑ ↓ louder or softer.
- One stroke is one `change`.

| Attribute | Takes | At first | What it does |
| --- | --- | --- | --- |
| `label` | words |  | What a person reads, and its name for a screen reader. |
| `mode` | `steps`, `notes` | `steps` | A field of steps, or notes that stand and last as in a piano roll. |
| `columns` | a number | `16` | So many steps. |
| `rows` | a number |  | So many rows. Without it one for each of its names. |
| `names` | words |  | The names of the rows, parted by commas. |
| `values` | words |  | The steps that are on: `row:column` or `row:column:strength`, from 0. |
| `beat` | a number |  | So many columns make a beat. In notes, so many beats. |
| `bar` | a number |  | So many columns make a bar. |
| `now` | a number |  | The column that plays. It may be set in every frame. |
| `low` | a number | `36` | The lowest note. |
| `high` | a number | `84` | The highest note. |
| `length` | a number | `16` | How long it is, in beats. |
| `grid` | words | `1/16` | What a note is laid on, such as `1/16` or `1/8T`. |
| `zoom-x` | a number |  | Points for one column. |
| `zoom-y` | a number |  | Points for one row. |
| `tool` | `draw`, `select`, `erase` | `draw` | What the hand has, for notes. |
| `scale` | words |  | The scale whose rows are shown, as on `pro-keyboard`. |
| `root` | a number | `0` | The first note of the scale, from 0 to 11. |
| `show-velocity` | yes or no |  | Has a row at the foot for how loud each one is. |
| `draws` | yes or no |  | A finger draws at once. Without it, it scrolls first. |
| `disabled` | yes or no |  | It is off. |
| `why` | words |  | Why it is off. It is then still reached by Tab, and says so. A knob, a fader, a slider and a mixer strip show it in the place of their number where it fits, so keep it to a few words. |

| Property | Type | What it holds |
| --- | --- | --- |
| `notes` | `Note[]` | The notes. What is set makes the children. |
| `lengths` | `number[]` | How many columns each row has, for rows that go round sooner. |
| `value` | `string \| Note[]` | What is in it: `values`, or `notes`. Only to read. |
| `chosen` | `ProNote[]` | The notes that are chosen. Only to read. |
| `isNotes` | `boolean` | It holds notes. Only to read. |

| Method | What it does |
| --- | --- |
| `zoomBy(by: number, x: number, dx?: number): void` | Zooms so many times. What is under `x` of the window stays there. |
| `restore(value: string \| Note[]): void` | Puts back what a `change` told. |

| Event | `detail` | When |
| --- | --- | --- |
| `grab` | `{ value: unknown }` | A hand takes it. |
| `release` | `{ value: unknown; changed: boolean }` | The hand lets go. `changed` says whether it did anything. |
| `input` | `{ value: string \| Note[] }` | As it changes. |
| `change` | `{ from: any; to: any }` | Once for a stroke, as two of `value`. |
| `hear` | `{ row: number; velocity: number } \| { pitch: number; velocity: number }` | A row or a note is to be heard. |
| `choose` | `{ value: Note \| null; values: Note[] }` | Other notes are chosen. |
| `zoom` | `{ zoom: number }` | It was zoomed. |
| `refused` | `{ why: string }` | It is off and was pressed. `why` is the reason, if it has one. |

| Slot | What stands there |
| --- | --- |
| none | Notes, as `pro-note`. |
| `keys` | A `pro-keyboard down` beside the rows. |
| `ruler` | A `pro-ruler` over the columns. |

| With a mouse and keys | What happens |
| --- | --- |
| Press and drag | Puts on, or takes off |
| Drag a lit step up or down | How loud |
| Drag a note | Moves it; its end makes it longer |
| ⌥ | Leaves a copy |
| ⌘ | Off the grid |
| Double-click a note | Takes it out |
| **With a finger** |  |
| Tap | Puts on, or takes off |
| Hold, then drag | Paints |
| Two fingers | Zoom |

## pro-strip

One channel of a mixer: its effects, its place, its level.

```html
<pro-strip id="bass" label="Bass" color="6" value="-6" pan="-10" solo-safe></pro-strip>
```

| Attribute | Takes | At first | What it does |
| --- | --- | --- | --- |
| `label` | words |  | What a person reads, and its name for a screen reader. |
| `detail` | words |  | A small line under its name, such as the clip that plays now. With one of them all strips of a mixer keep the room for it. |
| `number` | words |  | Its number. |
| `icon` | words |  | A drawing, by its name: `iconNames()` lists them. |
| `color` | 1 to 8, or a CSS colour | `8` | 1 to 8 of the scheme, or any CSS colour. |
| `kind` | `track`, `group`, `return`, `master` | `track` | What kind of channel it is. |
| `value` | a number | `0` | How loud it is, in dB. |
| `pan` | a number | `0` | Where it stands, from −100 to 100. |
| `min` | a number | `-60` | The least of its fader, in dB. |
| `max` | a number | `6` | The most of its fader, in dB. |
| `least` | a number |  | The lowest its level is set to, where its scale goes on below that. |
| `muted` | yes or no |  | It is not heard. |
| `solo` | yes or no |  | Only this one is heard. |
| `armed` | yes or no |  | It is ready to record. |
| `silent` | yes or no |  | It is not heard, since another one is solo. |
| `solo-safe` | yes or no |  | It stays heard when another one is solo. |
| `selected` | yes or no |  | It is chosen among others. |
| `narrow` | yes or no |  | It is narrower. |
| `wide` | yes or no |  | It is wider. |
| `flat` | yes or no |  | It lies in one row. |
| `apart` | yes or no |  | A gap stands between its M, its S and its dot. |
| `parts` | some of `inserts`, `sends`, `pan`, `fader`, `buttons`, `mute`, `solo`, `arm`, `name` | `inserts sends pan fader buttons arm name` | What stands in it. `buttons` is M and S, `mute` or `solo` one of them alone, and `arm` the dot beside them. |
| `renames` | yes or no | yes | Its name can be typed where it stands. |
| `by-step` | yes or no |  | An arrow moves its level by a tenth of a decibel, and with Shift by a hundredth. |
| `wrong` | words |  | What is wrong with the level that was typed, as `wrong` of a `pro-fader`. |
| `group` | words |  | The strip that it is folded into, by its id. |
| `disabled` | yes or no |  | It is off. |
| `why` | words |  | Why it is off. It is then still reached by Tab, and says so. A knob, a fader, a slider and a mixer strip show it in the place of their number where it fits, so keep it to a few words. |

| Property | Type | What it holds |
| --- | --- | --- |
| `read` | `((text: string, value: number) => number \| string) \| null \| undefined` | The page's own way to read a level that was typed, as `read` of a `pro-field`. Where it answers words, `refused` tells them. |
| `figures` | `{ label: string; value: number \| string \| null; unit?: string }[]` | Up to three numbers under its meter, such as how loud a master is now, over the last seconds and on the whole. Without a value one is a dash. They may be set in every frame. |
| `level` | `number` | How loud it is now, in dB. |
| `rms` | `number \| undefined` | How loud on the whole, in dB. |
| `right` | `number \| undefined` | The right one of two channels. |
| `peak` | `number` | The loudest since it was cleared. Only to read. |
| `key` | `string` | What the mixer calls it: its id, or its label. Only to read. |

| Method | What it does |
| --- | --- |
| `setLevels(levels: { level?: number; rms?: number; right?: number }): void` | Sets the levels. It is made to be called in every frame. |
| `clearPeak(): void` | Forgets the loudest. |
| `rename(): void` | Lets the person type its name. |
| `toggle(prop: 'muted' \| 'solo' \| 'armed', to?: boolean): void` | Switches as a press does. |

| Event | `detail` | When |
| --- | --- | --- |
| `grab` | `{ value: unknown }` | A hand takes it. |
| `release` | `{ value: unknown; changed: boolean }` | The hand lets go. `changed` says whether it did anything. |
| `input` | `{ prop: string; value: unknown }` | As it changes. |
| `change` | `{ from: Record<string, any>; to: Record<string, any>; prop: string }` | Once: its `value`, its `pan`, its name or one of its buttons. |
| `open` | `{ strip: string; part: 'inserts' }` | Its effects are wanted. |
| `menu` | `{ strip: string; x: number; y: number }` | A right click: a menu is wanted there. |
| `choose` | `{ value: string; values: string[]; add: boolean }` | It was chosen. `add` is beside the others. |
| `refused` | `{ why: string }` | It is off and was pressed. `why` is the reason, if it has one. |

| Slot | What stands there |
| --- | --- |
| `input` | What comes into it. |
| `inserts` | Its effects, as `pro-device`. |
| `sends` | Knobs for what it sends on. |
| `reading` | A reading of your own over its fader. |

Parts that [the help](../help.md) of an app can speak of: `level` `pan` `mute` `solo` `record` `effects` `peak`.

| With a mouse and keys | What happens |
| --- | --- |
| M, S and the dot | Mute, solo, record (not always there) |
| M and S | Mute, solo (not always there) |
| Click M | Mute (not always there) |
| Click S | Solo (not always there) |
| Click the dot | Record (not always there) |
| ⌥ click S | Only this one (not always there) |
| Drag the top | Puts it in another place (not always there) |
| Drag the name | Puts it in another place (not always there) |
| F2 | Gives it a name (not always there) |
| **With a finger** |  |
| M, S and the dot | Mute, solo, record (not always there) |
| M and S | Mute, solo (not always there) |
| Tap M | Mute (not always there) |
| Tap S | Solo (not always there) |
| Tap the dot | Record (not always there) |
| Hold the top | Takes it to another place (not always there) |
| Hold the name | Takes it to another place (not always there) |

## pro-mixer

The channels of a song side by side, each with its level.

```html
<pro-mixer label="Song" style="height: 320px">
  <pro-strip id="drums" label="Drums" value="-3"></pro-strip>
  <pro-strip id="bass" label="Bass" value="-6"></pro-strip>
  <pro-strip id="master" label="Master" kind="master" slot="held"></pro-strip>
</pro-mixer>
```

- A lower one leaves out the sends of its strips first and then their inserts, which are counted
  then. It is 420 points high where nothing else is said.
- With `keeps-one` a low one keeps a line of the effects and one send of each strip, down to about
  280 points, and then a line of the effects, down to its least height. What is behind a line
  scrolls, and how many more effects there are stands in the head of the strip: a press on that
  emits `open`. In the slot `inserts` stand the effects themselves, a `pro-chain`, or one box of
  yours with either in it, or with rows of your own under each other.
- If all strips of such a mixer are `wide`, and none has a number, they have no head at any height: the
  sign stands beside the name, the pan lies, and the loudest stands beside the number of the fader.
- What your app says of one part of a strip, for its own help or its tests, stands on a child that is
  not seen, `<i of="level" data-about="fader"></i>`: every `data-` of it is put on that part. The parts
  are `level`, `pan`, `mute`, `solo`, `record`, `effects` and `peak`.
- Where a low one has no room beside the faders for the second line under the names, `detail`, that
  goes from all its strips.
- Sends stand on one line at the foot of the effects of all strips. A `pro-slider` with `inside` in
  the slot `sends` is a row as wide as an effect, with its name and its number in it.
- The master and the returns are held at its end while the others scroll. Where they would leave
  no room for two other strips that are seen whole, as with wide strips on a phone, they stand last
  in the row and scroll with it. With `master-alone` the returns scroll as the others do, and the
  master is all that is held.
- `setLevels({ bass: -12, drums: { level, rms, right } })` sets the meters of all strips by their
  ids, in every frame.
- A strip that is not heard, by its own mute or by the solo of another, lies on the ground with a
  quiet name. What is heard keeps its plate. Where a solo does it, `Solo: Guest` stands in place of the
  number of its peak, so its M stays for what a hand has muted.
- A peak has no number until something was heard.
- A lower mixer of wide strips has no head over them: the sign stands beside the name, and a strip
  is carried by its name.
- `data-pro-strip="bass"` on a clip or a lane says which strip it sounds through, and that one is
  chosen when the clip or the lane is.

| Attribute | Takes | At first | What it does |
| --- | --- | --- | --- |
| `label` | words | `Mixer` | What a person reads, and its name for a screen reader. |
| `as-rows` | yes or no |  | The channels lie one under the other. |
| `solo-mode` | `mixer`, `app` | `mixer` | Who says which strips are silent when one is solo. |
| `readonly` | yes or no |  | It is read and not changed. |
| `joins` | yes or no | yes | A strip that is put down on another one asks to be joined with it. |
| `keeps-one` | yes or no |  | A low one keeps a line of the effects and one send of each strip in view, and the rest of them scrolls behind it. Without this it counts the effects and leaves out the sends. If all its strips are `wide` and have no number, they have no head at any height, and their faders have the room. |
| `master-alone` | yes or no |  | The returns scroll with the tracks, and the master alone is held at the end. Without this both are held. |

| Property | Type | What it holds |
| --- | --- | --- |
| `strips` | `ProStrip[]` | All strips. Only to read. |
| `value` | `string[]` | Those that can change places, in order. Only to read. |

| Method | What it does |
| --- | --- |
| `setLevels(levels: Record<string, number \| { level?: number; rms?: number; right?: number }>): void` | Levels by the id of each strip. It is made to be called in every frame. |
| `clearPeaks(): void` | Forgets the loudest of all. |
| `restore(value: string[]): void` | Puts them back in this order. |

| Event | `detail` | When |
| --- | --- | --- |
| `grab` | `{ value: unknown }` | A hand takes it. |
| `release` | `{ value: unknown; changed: boolean }` | The hand lets go. `changed` says whether it did anything. |
| `input` | `{ value: string[] }` | As it changes. |
| `change` | `{ from: string[]; to: string[] }` | Once: another order. What a strip changes, the strip tells. |
| `join` | `{ strip: string; onto: string }` | One was put down on another. |
| `choose` | `{ value: string; values: string[] }` | Other strips are chosen. |
| `fold` | `{ open: boolean; value: string }` | A group was folded or opened. |
| `refused` | `{ why: string }` | It is off and was pressed. `why` is the reason, if it has one. |

| Slot | What stands there |
| --- | --- |
| none | Strips, as `pro-strip`. |
| `held` | Strips that stay at its end, as the master. |
| `offer` | What to do while there are none, or what one more would be. It has `data-slim` while the strips are all seen and leave no room for its words: leave them out then. |

| With a mouse and keys | What happens |
| --- | --- |
| ⌥ click S | Only this one |
| ⇧ click a name | Chooses several, which then move together |
| ← → | The same control of the next one |
| Drag the top | Another place, or onto one to group them (not always there) |
| Drag a name | Another place, or onto one to group them (not always there) |
| **With a finger** |  |
| Tap a name | Chooses it |
| Hold the top | Takes it to another place (not always there) |
| Hold a name | Takes it to another place (not always there) |

## pro-map

Ties a control to a knob or a key of your own.

```html
<pro-map for="#synth" kind="midi" list></pro-map>
```

- A control counts when it has a `name` or a `data-pro-map`. The parts of a strip are
  `drums.value`, `drums.pan` and `drums.muted`, and those of an LFO `name.rate` and `name.depth`.
- Its app hears the hardware. It answers `learn` with `bind(name, 'CC 74')`, and passes on what the
  hardware says with `setByPosition(name, 0.4, { takeover: true })`. With `takeover` the control waits
  until the hardware comes past where it stands.

| Attribute | Takes | At first | What it does |
| --- | --- | --- | --- |
| `for` | words |  | A selector: controls in there can be tied. Without it all of the page. |
| `kind` | `midi`, `key`, `modulation` or another | `midi` | What they are tied to. `key` listens to the keys of the computer itself. |
| `on` | yes or no |  | It lies over the page, and a press on a control ties it. |
| `list` | yes or no |  | It is a list of what is tied too. |
| `label` | words |  | What it is called. |

| Property | Type | What it holds |
| --- | --- | --- |
| `bindings` | `Binding[]` | What is tied: each control by its `name`, with the least and the most of it. |
| `waiting` | `string \| null` | The control that waits for a knob or a key. Only to read. |

| Method | What it does |
| --- | --- |
| `turn(on?: boolean): void` | Lays it over the page, or takes it away. |
| `wait(name: string \| null): void` | This control waits for a knob or a key. |
| `bind(name: string, source: string, how?: { also?: boolean }): boolean \| undefined` | Your answer to `learn`. `also` says ahead whether a knob that is used already may move both. |
| `unbind(name: string): void` | Sets a control free. |
| `setByPosition(name: string, position: number, how?: { takeover?: boolean }): void` | The hardware moved, from 0 to 1. With `takeover` nothing moves until it has come by the value. |
| `showMe(name: string): void` | Brings a control in sight. |
| `labelFor(name: string): string` | What a control is called. |

| Event | `detail` | When |
| --- | --- | --- |
| `grab` | `{ value: unknown }` | A hand takes it. |
| `release` | `{ value: unknown; changed: boolean }` | The hand lets go. `changed` says whether it did anything. |
| `mapping` | `{ on: boolean }` | It was turned on or off. |
| `learn` | `{ name: string }` | This control waits. Answer with `bind`. |
| `map` | `{ name: string; source: string; was: string \| null }` | A control is tied. |
| `unmap` | `{ name: string; source: string }` | A control is free. |
| `input` | `{ value: Binding[]; prop: 'bindings' }` | As it changes. |
| `change` | `{ from: { bindings: Binding[] }; to: { bindings: Binding[] }; prop: 'bindings' }` | Once, for any of these. |

| With a mouse and keys | What happens |
| --- | --- |
| Click a control | Waits for what is to move it |
| ⇧ click | Works the control itself |
| Delete | Takes it off |
| Esc | Stops waiting, then leaves |
| **With a finger** |  |
| Tap a control | Waits for what is to move it |

## pro-band

One band of an equalizer.

```html
<pro-band type="low-shelf" freq="120" gain="3" q="0.7" color="3"></pro-band>
```

| Attribute | Takes | At first | What it does |
| --- | --- | --- | --- |
| `type` | `bell`, `low-shelf`, `high-shelf`, `low-cut`, `high-cut`, `notch`, `band` | `bell` | What it does. |
| `freq` | a number | `1000` | Where, in Hz. |
| `gain` | a number | `0` | How much, in dB. |
| `q` | a number | `1` | How narrow. |
| `on` | yes or no | yes | It works. |
| `color` | 1 to 8, or a CSS colour |  | 1 to 8 of the scheme, or any CSS colour. |
| `label` | words |  | What a person reads, and its name for a screen reader. |
| `selected` | yes or no |  | It is chosen among others. |

| Property | Type | What it holds |
| --- | --- | --- |
| `value` | `EqBand` | All of it. What is set may be a part of it. |

| Method | What it does |
| --- | --- |
| `restore(value: Partial<EqBand>): void` | Puts back what a `change` told. |

| Event | `detail` | When |
| --- | --- | --- |
| `input` | `{ value: EqBand }` | As it changes. |
| `change` | `{ from: EqBand; to: EqBand }` | Once, when it is done. |

## pro-eq

What an equalizer does to every frequency, drawn from its bands.

```html
<pro-eq label="Voice EQ" fields>
  <pro-band type="low-cut" freq="80"></pro-band>
  <pro-band type="bell" freq="2500" gain="4" q="1.2"></pro-band>
</pro-eq>
```

`feed(levels, { rate, before })` draws the sound behind the line. `response(bands, frequencies)`
gives the same line as numbers.

| Attribute | Takes | At first | What it does |
| --- | --- | --- | --- |
| `label` | words | `EQ` | What a person reads, and its name for a screen reader. |
| `min` | a number | `20` | The lowest frequency, in Hz. |
| `max` | a number | `20000` | The highest frequency, in Hz. |
| `range` | a number | `18` | How many dB it shows up and down. |
| `rate` | a number | `48000` | The rate of the sound, in Hz. |
| `fields` | yes or no |  | Has the numbers of the chosen band under it. |
| `disabled` | yes or no |  | It is off. |
| `why` | words |  | Why it is off. It is then still reached by Tab, and says so. A knob, a fader, a slider and a mixer strip show it in the place of their number where it fits, so keep it to a few words. |

| Property | Type | What it holds |
| --- | --- | --- |
| `bands` | `ProBand[]` | Its bands. Only to read. |
| `chosen` | `ProBand \| null` | The band that is chosen. Only to read. |

| Method | What it does |
| --- | --- |
| `feed(data: ArrayLike<number>, how?: { rate?: number; before?: ArrayLike<number> \| null }): void` | The sound itself, in dB for each slice up to half of its rate. `before` is the same ahead of the equalizer. |
| `choose(band: ProBand \| null, quiet?: boolean): void` | Chooses a band. |

| Event | `detail` | When |
| --- | --- | --- |
| `grab` | `{ value: unknown }` | A hand takes it. |
| `release` | `{ value: unknown; changed: boolean }` | The hand lets go. `changed` says whether it did anything. |
| `input` | `{ value: EqBand }` | As it changes. |
| `change` | `{ from: EqBand; to: EqBand }` | Once, when it is done. |
| `listen` | `{ band: number; on: boolean }` | Only this band is to be heard for as long as it is pressed. |
| `add` | `Omit<EqBand, 'on'>` | One more is wanted, by a double click. |
| `remove` | `{ band: number; value: EqBand }` | One is to be taken out. |
| `choose` | `{ value: number; values: number[] }` | Another band is chosen, by its place. |
| `refused` | `{ why: string }` | It is off and was pressed. `why` is the reason, if it has one. |

| Slot | What stands there |
| --- | --- |
| none | Bands, as `pro-band`. They tell `input` and `change` themselves. |

| With a mouse and keys | What happens |
| --- | --- |
| Drag a number | Its frequency and gain |
| Wheel, or ⌥ drag | How wide |
| Double-click | Adds one, or makes one flat |
| ⇧ | Fine |
| **With a finger** |  |
| Drag a number | Its frequency and gain |
| Two fingers | How wide |
| Double-tap | Adds one, or makes one flat |

## pro-dynamics

How a compressor, a gate or an expander answers to the level that comes in.

```html
<pro-dynamics label="Compressor" threshold="-20" ratio="3" knee="6" level="-12" reduction="5.3"></pro-dynamics>
```

`transfer(level, { threshold, ratio })` gives what the line shows, as a number.

| Attribute | Takes | At first | What it does |
| --- | --- | --- | --- |
| `label` | words | `Compressor` | What a person reads, and its name for a screen reader. |
| `threshold` | a number | `-18` | Where it begins to work, in dB. |
| `ratio` | a number | `4` | How much it takes: 4 is 4:1. |
| `knee` | a number | `6` | How softly it begins, in dB. |
| `makeup` | a number | `0` | How much is given back after it, in dB. |
| `kind` | `compress`, `expand`, `gate` | `compress` | What it does. |
| `level` | a number |  | What comes in now, in dB. It may be set in every frame. |
| `reduction` | a number | `0` | What is taken off now, in dB. |
| `show-history` | yes or no |  | Shows the last seconds behind the line. |
| `disabled` | yes or no |  | It is off. |
| `why` | words |  | Why it is off. It is then still reached by Tab, and says so. A knob, a fader, a slider and a mixer strip show it in the place of their number where it fits, so keep it to a few words. |

| Property | Type | What it holds |
| --- | --- | --- |
| `value` | `Dynamics` | All of it. What is set may be a part of it. |

| Method | What it does |
| --- | --- |
| `reset(key: keyof Dynamics): void` | Puts one of them back. |
| `restore(value: Partial<Dynamics>): void` | Puts back what a `change` told. |

| Event | `detail` | When |
| --- | --- | --- |
| `grab` | `{ value: unknown }` | A hand takes it. |
| `release` | `{ value: unknown; changed: boolean }` | The hand lets go. `changed` says whether it did anything. |
| `input` | `{ value: Dynamics }` | As it changes. |
| `change` | `{ from: Dynamics; to: Dynamics }` | Once, when it is done. |
| `refused` | `{ why: string }` | It is off and was pressed. `why` is the reason, if it has one. |

| With a mouse and keys | What happens |
| --- | --- |
| Drag the bend along | Threshold |
| Pull the end | Ratio |
| ⇧ | Fine |
| Double-click | Puts it back |
| **With a finger** |  |
| Drag the bend along | Threshold |
| Pull the end | Ratio |
| Double-tap | Puts it back |

## pro-envelope

How a sound comes up, stays and dies away.

```html
<pro-envelope label="Amp" attack="0.02" decay="0.3" sustain="0.6" release="0.8"></pro-envelope>
```

`now` holds where each voice is, one number for each. `place('decay', 0.5)` makes such a number.

| Attribute | Takes | At first | What it does |
| --- | --- | --- | --- |
| `label` | words |  | What a person reads, and its name for a screen reader. |
| `attack` | a number | `0.01` | How long it takes to come up, in seconds. |
| `hold` | a number | `0` | How long it stays up. |
| `decay` | a number | `0.2` | How long it takes to come down. |
| `sustain` | a number | `0.7` | How loud it stays, from 0 to 1. |
| `release` | a number | `0.5` | How long it takes to die away. |
| `max` | a number | `10` | The longest that a part can be. |
| `holds` | yes or no |  | It has a `hold`. |
| `curve` | yes or no |  | Its lines can be bent. |
| `curve-a` | a number | `0` | How the attack bends, from −1 to 1. |
| `curve-d` | a number | `0` | How the decay bends. |
| `curve-r` | a number | `0` | How the release bends. |
| `fields` | yes or no |  | Has the numbers under it. |
| `disabled` | yes or no |  | It is off. |
| `why` | words |  | Why it is off. It is then still reached by Tab, and says so. A knob, a fader, a slider and a mixer strip show it in the place of their number where it fits, so keep it to a few words. |

| Property | Type | What it holds |
| --- | --- | --- |
| `value` | `Envelope` | All of it. What is set may be a part of it. |
| `defaults` | `Partial<Envelope>` | Where a double click puts each back. |
| `now` | `number[]` | Where each voice is, from 0 to 1 of the line. `place` gives such a number. It may be set in every frame. |

| Method | What it does |
| --- | --- |
| `place(part: 'attack' \| 'hold' \| 'decay' \| 'sustain' \| 'release', t: number): number` | The place on the line of so much of a part, for `now`. |
| `reset(key: keyof Envelope): void` | Puts one of them back. |
| `restore(value: Partial<Envelope>): void` | Puts back what a `change` told. |

| Event | `detail` | When |
| --- | --- | --- |
| `grab` | `{ value: unknown }` | A hand takes it. |
| `release` | `{ value: unknown; changed: boolean }` | The hand lets go. `changed` says whether it did anything. |
| `input` | `{ value: Envelope }` | As it changes. |
| `change` | `{ from: Envelope; to: Envelope }` | Once, when it is done. |
| `refused` | `{ why: string }` | It is off and was pressed. `why` is the reason, if it has one. |

| With a mouse and keys | What happens |
| --- | --- |
| Drag a corner | Its time, and the level |
| Drag a slope | Bends it |
| ⇧ | Fine |
| Double-click | Puts it back |
| **With a finger** |  |
| Drag a corner | Its time, and the level |
| Double-tap | Puts it back |

## pro-bars

A row of values, painted in one stroke.

```html
<pro-bars label="Velocity" values="1 .6 .8 .6 1 .6 .8 .4"></pro-bars>
```

| Attribute | Takes | At first | What it does |
| --- | --- | --- | --- |
| `label` | words |  | What a person reads, and its name for a screen reader. |
| `values` | words |  | The values, parted by spaces. |
| `count` | a number |  | So many bars. What `values` does not say is at rest. |
| `min` | a number | `0` | The least a bar can be. |
| `max` | a number | `1` | The most a bar can be. |
| `step` | a number | `0.01` | How far one step goes. |
| `unit` | words |  | What stands behind the number. |
| `names` | words |  | What each is called, parted by commas. |
| `bipolar` | yes or no |  | They go up and down from the middle. |
| `default` | a number |  | Where a double click puts a bar back. |
| `now` | a number |  | The bar that plays. It may be set in every frame. |
| `taken` | a number |  | How many of them are in use. The rest is dimmed, and its end can be dragged. |
| `height` | a number | `64` | How high it is, in points. |
| `disabled` | yes or no |  | It is off. |
| `why` | words |  | Why it is off. It is then still reached by Tab, and says so. A knob, a fader, a slider and a mixer strip show it in the place of their number where it fits, so keep it to a few words. |

| Property | Type | What it holds |
| --- | --- | --- |
| `list` | `number[]` | The values as numbers. |
| `levels` | `number[]` | How loud each is now, from 0 to 1. |

| Method | What it does |
| --- | --- |
| `restore(value: any): void` | Puts back what a `change` told. |

| Event | `detail` | When |
| --- | --- | --- |
| `grab` | `{ value: unknown }` | A hand takes it. |
| `release` | `{ value: unknown; changed: boolean }` | The hand lets go. `changed` says whether it did anything. |
| `input` | `{ value: string \| number; prop?: 'taken' }` | As it changes. |
| `change` | `{ from: any; to: any; prop?: 'taken' }` | Once for a stroke, as two of `values`. |
| `refused` | `{ why: string }` | It is off and was pressed. `why` is the reason, if it has one. |

| With a mouse and keys | What happens |
| --- | --- |
| Drag across | Sets every bar it passes |
| ⇧ | Only the first, fine |
| ⌥ | All to the same |
| Double-click | Puts one back |
| **With a finger** |  |
| Tap | Sets a bar, and takes the bars in hand |
| Drag across | Then sets every bar it passes |
| Double-tap | Puts one back |

This part also gives [`noteName`](core.md#helpers), [`isBlack`](core.md#helpers), [`inScale`](core.md#helpers), [`beatsOf`](core.md#helpers), [`wave`](core.md#helpers), [`response`](core.md#helpers) and [`transfer`](core.md#helpers).
