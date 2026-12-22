# Numbers

<!-- Written by pages.mjs from the elements, from api.mjs and from docs/notes. Change it there, and run the build. -->

What holds a number, or two of them.

`import 'pro-ui/numbers'`, or `dist/parts/numbers.js`. [What the tables say](README.md), and [what every element has](core.md#every-element).

[`pro-knob`](#pro-knob) · [`pro-fader`](#pro-fader) · [`pro-slider`](#pro-slider) · [`pro-field`](#pro-field) · [`pro-pad`](#pro-pad) · [`pro-icon`](#pro-icon)

## Every number

A control that holds one number, or with `low` and `high` two. `input` as it moves, `change` once, with `from` and `to`.

- With `taper="log"` a range may not begin at 0 or go through it. It is then linear, and the
  console says so once.
- A click that moves a slider, a pad or a fader with `press="jump"` tells its `change` 0.4
  seconds later, so that a double click is one change and not two.
- A run of keys or of the wheel is one `change`, half a second after the last.
- With `controlled` a number that is typed, dragged or stepped is told in `input` and `change`, and
  is shown once the app sets `value`.

| Attribute | Takes | At first | What it does |
| --- | --- | --- | --- |
| `label` | words |  | What a person reads, and its name for a screen reader. |
| `name` | words |  | What a form sends it under. |
| `value` | a number, or two with `low` and `high` | `0` | The number it holds. |
| `min` | a number | `0` | The least it can be. |
| `max` | a number | `100` | The most it can be. |
| `step` | a number | `1` | How far one step goes. |
| `default` | a number |  | Where a double click puts it back. Without it that is the value it began with. |
| `unit` | `Hz`, `kHz`, `ms`, `s`, `dB`, `%`, `°`, `deg`, `×`, `time`, `clock`, `bars`, `pan` or another |  | What stands behind the number. `Hz` and `ms` become kHz and s by themselves, `time` is a timecode, `clock` is m:ss.t, `bars` is bar.beat.sixteenth, `pan` is L 20, C, R 20. |
| `taper` | `linear`, `log`, `db`, `skew` | `linear` | How the range lies along the way: a frequency is `log`, a level `db`. |
| `signed` | yes or no |  | Writes a plus too. |
| `floor` | words |  | What is written at the least value, such as `−∞`. |
| `fps` | a number | `30` | Frames in a second, for `unit="time"`. |
| `digits` | a number |  | So many digits behind the point. |
| `whole` | yes or no |  | Only whole steps, also with Shift. |
| `mixed` | yes or no |  | It stands for several things that differ. |
| `disabled` | yes or no |  | It is off. |
| `why` | words |  | Why it is off. It is then still reached by Tab, and says so. A knob, a fader, a slider and a mixer strip show it in the place of their number where it fits, so keep it to a few words. |
| `skew` | a number | `1` | How far `taper="skew"` bends. Under 1 the low end has more room. |
| `pan-range` | a number | `100` | What the ends of a pan are called: 100, or 50 or 64. |
| `tempo` | a number | `120` | Beats in a minute, for `unit="bars"`. |
| `meter` | words | `4/4` | How a bar is counted, for `unit="bars"`. |
| `drop` | yes or no |  | Timecode with drop frames. |

In these types `V` is a number, and `{ low, high }` in a slider with two ends.

| Property | Type | What it holds |
| --- | --- | --- |
| `format` | `((value: number) => string) \| null \| undefined` | How the number is written, where unit and step do not say it. Where it writes 0.4 as 40, as a percentage or not, 40 is typed for it. |
| `text` | `string` | The number as it is written, with its unit. Only to read. |
| `position` | `number` | Where it stands, from 0 to 1. Only to read. |
| `rest` | `V` | What a double click puts it back to. Only to read. |
| `changed` | `boolean` | Whether it is away from its `default`. Only to read. |

| Method | What it does |
| --- | --- |
| `change(value: V): void` | Sets it as a person does: `input`, then `change`. Undo knows of it. |
| `reset(): void` | Puts it back to its `default`, as a double click does. |
| `restore(value: V \| null): void` | Puts an earlier value back. `null` is several that differ. |
| `as(value: number): string` | Any value of it, as it is written. |
| `parse(text: string): number` | Reads what a person typed, a sum too. `NaN` when it is no number. |

| Event | `detail` | When |
| --- | --- | --- |
| `grab` | `{ value: V }` | A hand takes it. |
| `release` | `{ value: V; changed: boolean }` | The hand lets go. `changed` says whether it did anything. |
| `input` | `{ value: V; by: number }` | As it changes. |
| `change` | `{ from: V \| null; to: V \| null }` | Once, when it is done. |
| `refused` | `{ why: string }` | It is off and was pressed. `why` is the reason, if it has one. |

## pro-knob

Holds one number, or one of a few names, and is turned.

```html
<pro-knob label="Threshold" value="-24" min="-60" max="0" unit="dB" default="-18"></pro-knob>
```

`now` and `setMod()` are made for every frame: they change one line of the drawing and nothing
else.

| Attribute | Takes | At first | What it does |
| --- | --- | --- | --- |
| `origin` | a number |  | Where its fill begins. Without it that is 0, or the least where there is no 0. |
| `turn` | `both`, `line`, `round` | `both` | How it is turned: its middle along a line and its ring round, or one of the two everywhere. |
| `choices` | words |  | A few names in place of numbers, such as `LP,BP,HP`. `value` is then which one, from 0. With two a click flips it. |
| `mod-below` | a number | `0` | How far modulation reaches under the value. |
| `mod-above` | a number | `0` | How far modulation reaches over the value. |
| `now` | a number |  | Where modulation holds it this moment. It may be set in every frame. |
| `state` | some of `automated`, `modulated`, `mapped`, `overridden` |  | What else moves the value. Each has a sign of its own. |
| `cap` | `disc`, `arc`, `pointer`, `skirt` | `disc` | How it is drawn. |
| `size` | a number |  | How wide the dial is, in points, from 28 up. |
| `compact` | yes or no |  | The number is seen only while it is pointed at or turned, in the place of the label. |
| `short` | words |  | A shorter label for where the whole one has no room. |
| `lines` | a number | `1` | `2` lets a long label take two lines. |
| `hide-label` | yes or no |  | Draws no label. It is still its name. |
| `hide-value` | yes or no |  | Draws no number until it is turned. |
| `controlled` | yes or no |  | The app sets it: what a hand does is told by `input` and `change`, and is shown where the app sets `value` to it. |

It has all that [a control of a number](numbers.md#every-number) has: `label`, `name`, `value`, `min`, `max`, `step`, `default`, `unit`, `taper`, `signed`, `floor`, `fps`, `digits`, `whole`, `mixed`, `disabled`, `why`, `skew`, `pan-range`, `tempo`, `meter` and `drop`, and the events `grab`, `release`, `input`, `change` and `refused`.

| Property | Type | What it holds |
| --- | --- | --- |
| `names` | `string[]` | The names in `choices`. Only to read. |

| Method | What it does |
| --- | --- |
| `setMod(mod: { below?: number; above?: number; now?: number \| null }): void` | How far modulation reaches under and over the value, and where it stands this moment. It is made to be called in every frame. |

| With a mouse and keys | What happens |
| --- | --- |
| Drag up or right | More |
| Drag the ring | Turns it round |
| ⇧ | Ten times finer |
| Double-click | Back to the default |
| Click the number | Type one |
| Esc | Puts it back |
| **With a finger** |  |
| Drag up | More |
| Drag the ring, or two fingers | Turns it round |
| Second finger | Ten times finer |
| Double-tap | Back to the default |
| Tap the number | Type one |

## pro-fader

Holds a level. Its cap is moved along a line.

```html
<pro-fader label="Voice" value="-6" style="height: 200px">
  <pro-meter slot="meter" level="-14"></pro-meter>
</pro-fader>
```

Give it a height, and it is as high as that. `limit` is for a level that another one holds down: the
cap stops there, and `limit-why` is what a person is told. `least` is its other end: the scale goes on
below it for the meter beside it, and the fader's own line ends there.

| Attribute | Takes | At first | What it does |
| --- | --- | --- | --- |
| `marks` | words | `6 0 -6 -12 -24 -40` | The numbers of its scale. As many as have room are drawn. |
| `look` | `cap`, `bar` | `cap` | A cap on a line, or a bar that is filled. |
| `flat` | yes or no |  | It lies, and is moved left and right. |
| `narrow` | yes or no |  | Without its scale, for a strip that is thin. |
| `press` | `take`, `jump` | `take` | What a press beside the cap does: nothing until it is dragged, or the cap goes there. |
| `origin` | a number |  | Where its fill begins. Without it that is 0, or the least where there is no 0. |
| `least` | a number |  | The lowest it is set to, where its scale goes on below that. Its line ends there. |
| `limit` | a number |  | It goes no further than this. |
| `limit-why` | words |  | Why not. |
| `ends` | words |  | Words at the two ends of a flat one, such as `A,B`. |
| `state` | some of `automated`, `modulated`, `mapped`, `overridden` |  | What else moves the value. Each has a sign of its own. |
| `controlled` | yes or no |  | The app sets it: what a hand does is told by `input` and `change`, and is shown where the app sets `value` to it. |
| `by-step` | yes or no |  | An arrow goes one `step`, and with Shift a tenth of one. Without this it goes evenly along the travel. |
| `wrong` | words |  | What is wrong with the number that was typed. The number has a red edge, and the words are for the page to show. |

It has all that [a control of a number](numbers.md#every-number) has: `label`, `name`, `value`, `fps`, `digits`, `whole`, `mixed`, `disabled`, `why`, `skew`, `pan-range`, `tempo`, `meter`, `drop`, `min`, `max`, `step`, `default`, `unit`, `taper`, `signed` and `floor`, and the events `grab`, `release`, `input`, `change` and `refused`. Here `min` is `-60`, `max` is `6`, `step` is `0.1`, `default` is `0`, `unit` is `dB`, `taper` is `db`, `signed` is yes and `floor` is `−∞` at first.

| Property | Type | What it holds |
| --- | --- | --- |
| `read` | `((text: string, value: number) => number \| string) \| null \| undefined` | The page's own way to read what was typed, as `read` of a `pro-field`. Where it answers words, `refused` tells them. |

| Method | What it does |
| --- | --- |
| `scale(value: number): number` | Where a value stands on it, from 0 to 1, for what is drawn beside it. |

| Slot | What stands there |
| --- | --- |
| `meter` | One `pro-meter` for each channel. It takes the scale of the fader, and its own from -60 where the fader only goes a little down. |

| With a mouse and keys | What happens |
| --- | --- |
| Drag | Moves the cap |
| ⇧ | Ten times finer |
| Double-click | Back to the default |
| Click the number | Type one |
| Esc | Puts it back |
| **With a finger** |  |
| Drag | Moves the cap |
| Pull away from it | Slower |
| Second finger | Ten times finer |
| Double-tap | Back to the default |
| Tap the number | Type one |

## pro-slider

Holds one number, or the two ends of a range, along a line.

```html
<pro-slider label="Speed" value="1" min="0.5" max="2" step="0.01" stops="Half:.5 Normal:1 Double:2"></pro-slider>
```

```html
<pro-slider label="Band" min="20" max="20000" low="80" high="8000" taper="log" unit="Hz"></pro-slider>
```

| Attribute | Takes | At first | What it does |
| --- | --- | --- | --- |
| `origin` | a number |  | Where its fill begins. Without it that is 0, or the least where there is no 0. |
| `bare` | yes or no |  | Without its label, which is still its name. |
| `press` | `jump`, `take` | `jump` | What a press on the line does: the thumb goes there, or it is taken where it stands. |
| `stops` | words |  | Places that take hold, with a name or without: `Slow:.5 Normal:1 2`. |
| `ticks` | a number | `0` | So many marks along the line. |
| `ends` | words |  | Words at its two ends, such as `Dark,Bright`. |
| `inside` | yes or no |  | One row: the label and the number, and the line with its thumb under them. For a send, or many sliders under each other. |
| `thin` | yes or no |  | A line that is thinner. |
| `icon` | words |  | A drawing, by its name: `iconNames()` lists them. |
| `low` | a number |  | The lower end of a range. With `low` and `high`, `value` is `{ low, high }` and a form gets `low,high`. |
| `high` | a number |  | The upper end of a range. |
| `gap` | a number | `0` | The least that lies between the two ends. |
| `state` | some of `automated`, `modulated`, `mapped`, `overridden` |  | What else moves the value. Each has a sign of its own. |
| `controlled` | yes or no |  | The app sets it: what a hand does is told by `input` and `change`, and is shown where the app sets `value` to it. It is for one number, and no range. |
| `hides-why` | yes or no |  | Why it is off is told and not drawn where its number is, for an app whose own help says it. |
| `hide-value` | yes or no |  | Draws no number, for where a field beside it holds the same one. |

| Event | `detail` | When |
| --- | --- | --- |
| `grab` | `{ value: V }` | A hand takes it. |
| `release` | `{ value: V; changed: boolean }` | The hand lets go. `changed` says whether it did anything. |
| `input` | `{ value: V; by: number }` | As it changes. |
| `change` | `{ from: V \| null; to: V \| null }` | Once, when it is done. |
| `refused` | `{ why: string }` | It is off and was pressed. `why` is the reason, if it has one. |

Parts that [the help](../help.md) of an app can speak of: `reset`.

| With a mouse and keys | What happens |
| --- | --- |
| Click the line | Goes there |
| Drag | Moves it |
| Drag the number | Slower than the line (not always there) |
| ⇧ | Ten times finer |
| Double-click | Back to the default |
| Click the number | Type one |
| Esc | Puts it back |
| Ctrl | Past the stops |
| **With a finger** |  |
| Slide along the row | Moves it |
| Tap the line | Goes there |
| Pull away from it | Slower |
| Second finger | Ten times finer |
| Double-tap | Back to the default |
| Tap the number | Type one |

## pro-field

Holds a number that is typed, or dragged like a knob.

```html
<pro-field label="Width" value="1920" min="16" max="7680" unit="px" steps></pro-field>
```

- Enter keeps the number, and sends the form where that has a button that does.
- `read` is for what the field cannot know. It is asked with the text and with what the field reads
  in it, and answers the number, which is taken as it is, with `whole` as the nearest whole one and
  not as a step, or a sentence, which stands under the field while the number stays:
  `field.read = (text, v) => (v > left ? 'The clip ends there.' : v)`.
  What is dragged does not go by it, so give `min` and `max` too.
- With a `placeholder` it can be emptied, and is then `mixed` and tells `null`. A drag goes on from the
  `value` it had. With `controlled` it has none of its own, so an empty one is typed into and not dragged.
- With a `format` that writes the number alone, its `unit` still stands behind it.
- Beside a name a number begins where every control begins, close to that name, with its `unit` right behind it, and
  its box is as wide as a number and not as its row. A panel is read down its names and down what they name, and never
  across to a number at its far end. `note` says after the box what it is a number of. Without a name the box fills
  what it stands in. `--pro-field-room`, set on what stands round several, gives each another width, and gives the
  number of a `pro-slider` the same. What is wrong with one has the width of the whole column.
- A `pro-slider` beside its name, or in a `pro-row`, has its number first and then its line, so its number stands under
  the others. Alone, and with its name in it (`inside`), its number is behind.

| Attribute | Takes | At first | What it does |
| --- | --- | --- | --- |
| `bare` | yes or no |  | Without its label, which is still its name. |
| `short` | words |  | A letter in place of the label, such as `W`. |
| `note` | words |  | A few words after the box, such as what it is a part of. |
| `speed` | a number |  | Points of dragging for one step. |
| `travel` | a number |  | Points of dragging from one end to the other. |
| `axis` | `both`, `x`, `y` | `both` | Which way it is dragged. |
| `steps` | yes or no |  | Has a − and a + at its ends. |
| `while-typing` | yes or no |  | Tells `input` while a number is typed, and not only at Enter. |
| `controlled` | yes or no |  | The app sets it: what a hand does is told by `input` and `change`, and is shown where the app sets `value` to it. |
| `allowed` | words |  | The only numbers it can be, such as `24 25 30`. |
| `chars` | a number |  | As wide as so many letters. |
| `readonly` | yes or no |  | It is read and not changed. |
| `inherited` | words |  | Where the value comes from until one is set here, such as `From the project`. |
| `own` | yes or no |  | With `inherited`: a value was set here. |
| `leaves` | yes or no |  | A box at its front says whether it sets the value or leaves it as it is, which is `null`. |
| `keyframe` | `none`, `between`, `here` |  | Shows the diamond of a value that may move in time: there are none, it is between two, or it is on one. |
| `keyframe-ends` | `first`, `last`, `both` |  | It is on the first or the last one, so that arrow is off. |
| `keyframe-clear` | yes or no |  | Adds a button that takes all keyframes away. |
| `placeholder` | words |  | What stands in it while it is empty, which is `null`. Without it an emptied field stays as it was. |
| `wrong` | words |  | What is wrong with the value. |
| `state` | some of `automated`, `modulated`, `mapped`, `overridden` |  | What else moves the value. Each has a sign of its own. |

It has all that [a control of a number](numbers.md#every-number) has: `label`, `name`, `value`, `step`, `default`, `unit`, `taper`, `signed`, `floor`, `fps`, `digits`, `whole`, `mixed`, `disabled`, `why`, `skew`, `pan-range`, `tempo`, `meter`, `drop`, `min` and `max`, and the events `release`, `input`, `change` and `refused`. Here `min` is no end and `max` is no end at first.

| Property | Type | What it holds |
| --- | --- | --- |
| `list` | `number[]` | The numbers in `allowed`. Only to read. |
| `read` | `((text: string, value: number) => number \| string) \| null \| undefined` | The page's own way to read what was typed, beside what the field reads in it, `NaN` where that is no number. It answers the number, or in words why it is not taken. |

| Event | `detail` | When |
| --- | --- | --- |
| `grab` | `{ value: unknown; typed?: true }` | A hand takes it. `typed` where a number was written, which is told and let go at once. |
| `keyframe` | `{ do: 'add' \| 'remove' \| 'previous' \| 'next' \| 'clear' }` | The diamond, an arrow beside it or the cross was pressed. The app does it. |

| Slot | What stands there |
| --- | --- |
| `action` | One button at its end. |

| With a mouse and keys | What happens |
| --- | --- |
| Drag up or right | More |
| Click | Type a number or a sum |
| ↑ ↓ | A step |
| ⇧ | Ten times finer |
| Double-click the name | Back to the default (not always there) |
| ⌥ click | Back to the default (not always there) |
| Esc | Puts it back |
| **With a finger** |  |
| Slide sideways | More or less |
| Hold, then drag | Up and down too |
| Tap | Type |
| Double-tap the name | Back to the default (not always there) |

## pro-pad

Holds two numbers at once: a point that is moved over a plane.

```html
<pro-pad label="Tone" label-x="Drive" label-y="Air" x="20" y="-10" default-x="0" default-y="0"></pro-pad>
```

A form gets `x,y`. Both numbers in its head can be typed, with Tab between them.

| Attribute | Takes | At first | What it does |
| --- | --- | --- | --- |
| `label` | words |  | What a person reads, and its name for a screen reader. |
| `name` | words |  | What a form sends it under. |
| `x` | a number | `0` | The number that goes sideways. |
| `y` | a number | `0` | The number that goes up. |
| `min-x` | a number | `-100` | The left end. |
| `max-x` | a number | `100` | The right end. |
| `min-y` | a number | `-100` | The lower end. |
| `max-y` | a number | `100` | The upper end. |
| `step` | a number | `1` | How far one step goes, both ways. |
| `step-x` | a number |  | How far one step goes sideways. |
| `step-y` | a number |  | How far one step goes up. |
| `unit` | words |  | What stands behind both numbers. |
| `unit-x` | words |  | What stands behind the one that goes sideways. |
| `unit-y` | words |  | What stands behind the one that goes up. |
| `digits` | a number |  | So many digits behind the point. |
| `label-x` | words |  | The name of what goes sideways. |
| `label-y` | words |  | The name of what goes up. |
| `default-x` | a number |  | Where a double click puts `x` back. |
| `default-y` | a number |  | Where a double click puts `y` back. |
| `press` | `jump`, `take` | `jump` | What a press does: the point goes there, or it is taken where it stands. |
| `ends` | words |  | Words at its edges: `Left,Right,Bottom,Top`. |
| `round` | yes or no |  | A circle, in which it holds `angle` and `distance`. |
| `angle` | a number | `0` | From −180 to 180, 0 is up. |
| `distance` | a number | `0` | From the middle, 0 to 1. |
| `trail` | yes or no |  | Shows for half a second where it has been. |
| `state` | some of `automated`, `modulated`, `mapped`, `overridden` |  | What else moves the value. Each has a sign of its own. |
| `mixed` | yes or no |  | It stands for several things that differ. |
| `disabled` | yes or no |  | It is off. |
| `why` | words |  | Why it is off. It is then still reached by Tab, and says so. A knob, a fader, a slider and a mixer strip show it in the place of their number where it fits, so keep it to a few words. |

| Property | Type | What it holds |
| --- | --- | --- |
| `value` | `Point` | Both numbers. A `round` one has `angle` and `distance` too. |
| `text` | `string` | Both numbers as they are written. Only to read. |
| `rest` | `Point` | Where a double click puts it back. Only to read. |

| Method | What it does |
| --- | --- |
| `change(to: Partial<Point>): void` | Sets one or both as a person does: `input`, then `change`. |
| `reset(): void` | Puts both back, as a double click does. |
| `restore(value: Point \| null): void` | Puts back what a `change` told, and tells `input` only. |

| Event | `detail` | When |
| --- | --- | --- |
| `grab` | `{ value: unknown }` | A hand takes it. |
| `release` | `{ value: unknown; changed: boolean }` | The hand lets go. `changed` says whether it did anything. |
| `refused` | `{ why: string }` | It is off and was pressed. `why` is the reason, if it has one. |
| `input` | `{ value: Point \| null }` | As it changes. |
| `change` | `{ from: Point \| null; to: Point \| null }` | Once, when it is done. |

| With a mouse and keys | What happens |
| --- | --- |
| Press | The point comes there |
| Drag | Moves it |
| ← → ↑ ↓ | A step |
| ⇧ | Ten times finer |
| Double-click | Back to the default |
| Click the number | Type one |
| Esc | Puts it back |
| Ctrl | No steps |
| **With a finger** |  |
| Press | The point comes there |
| Drag | Moves it |
| Second finger | Ten times finer |
| Double-tap | Back to the default |
| Tap the number | Type one |

## pro-icon

A drawing in the colour of the words around it.

```html
<pro-icon name="mic" label="Microphone"></pro-icon>
```

With no `label` it is only for the eye, and a screen reader passes it. `registerIcons({ mine:
'<path d="…"/>' })` adds drawings of your own, 16 by 16.

| Attribute | Takes | At first | What it does |
| --- | --- | --- | --- |
| `name` | words |  | Which drawing: `iconNames()` lists them, and `registerIcons()` adds your own. |
| `size` | a number |  | How large it is drawn, in points. |
| `filled` | yes or no |  | Filled, and not only a line. |
| `label` | words |  | What it is. Without a label it is only for the eye. |
