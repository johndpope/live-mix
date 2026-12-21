# Press

<!-- Written by pages.mjs from the elements, from api.mjs and from docs/notes. Change it there, and run the build. -->

What is pressed, chosen and written.

`import 'pro-ui/press'`, or `dist/parts/press.js`. [What the tables say](README.md), and [what every element has](core.md#every-element).

[`pro-button`](#pro-button) · [`pro-switch`](#pro-switch) · [`pro-segment`](#pro-segment) · [`pro-select`](#pro-select) · [`pro-item`](#pro-item) · [`pro-menu`](#pro-menu) · [`pro-tap`](#pro-tap) · [`pro-jog`](#pro-jog) · [`pro-group`](#pro-group) · [`pro-text`](#pro-text) · [`pro-search`](#pro-search) · [`pro-check`](#pro-check) · [`pro-option`](#pro-option) · [`pro-options`](#pro-options) · [`pro-chip`](#pro-chip) · [`pro-tile`](#pro-tile) · [`pro-tiles`](#pro-tiles) · [`pro-swatch`](#pro-swatch) · [`pro-colour`](#pro-colour) · [`pro-picker`](#pro-picker)

What stands in a form sends itself under its `name`. A switch or a check that is off sends
nothing, as the browser's own, unless it has an `off-value`.

## pro-button

Does one thing, or stays down until it is pressed again.

```html
<pro-button icon="cut" label="Split" keys="s"></pro-button>
```

```html
<pro-button kind="danger" confirm="Delete all?">Delete</pro-button>
```

- A split button is a `pro-group joined` with a button and a `pro-menu`, or one button with
  `more`.
- An app that has to ask first writes `controlled`. A press then tells `beforechange`, and the
  app sets `on` when it knows.
- A drawing of your own is written in it, as an `<svg>` or with a component of yours. With
  words beside it, give it `slot="icon"`, or write it before or after them: it stands on one line with
  them. In a button that is too narrow the words of the first end in “…”, and those of the second are
  cut off. With no words the name is the `label` or the `aria-label`. An empty `<span>` or `<i>` that your
  stylesheet draws, a dot or a swatch, is such a drawing.
- What you say of it by `aria-describedby`, `aria-controls`, `aria-current`, `aria-expanded`,
  `aria-haspopup`, `aria-keyshortcuts`, `aria-description` or `title` is said of the button in it
  too. So it is of a switch, a select, a segment, a text, a search, a
  check and a `pro-field`, and `aria-invalid` of a text and a `pro-field`.
- With `aria-disabled="true"` it is off and keeps the focus. A press tells `refused`.
- `type="submit"` sends its form after the page heard the click, and not where that was refused with
  `preventDefault()`. Enter in a field of the form presses it.
- What `failed` says stands on a second line under its word, so give it a few words, such as
  `The drive is full`. In a bar, in a group and where the button is small it is in its tip.

| Attribute | Takes | At first | What it does |
| --- | --- | --- | --- |
| `icon` | words |  | A drawing, by its name: `iconNames()` lists them. |
| `kind` | `plain`, `first`, `quiet`, `danger`, `cell` | `plain` | What it is for: the one that is meant first, one that stands back, one that destroys, one in a grid. |
| `toggle` | yes or no |  | It stays down until it is pressed again. |
| `on` | yes or no |  | It is down. |
| `disabled` | yes or no |  | It is off. |
| `why` | words |  | Why it is off. It is then still reached by Tab, and says so. A knob, a fader, a slider and a mixer strip show it in the place of their number where it fits, so keep it to a few words. |
| `label` | words |  | What a person reads, and its name for a screen reader. |
| `keys` | words |  | Keys that press it, such as `mod+s`. With `data-pro-keys="shown"` on it, or around it up to the whole page, they are drawn and press nothing. |
| `type` | `button`, `submit`, `reset` | `button` | What it does in a form, as the browser's own. |
| `tone` | `solo`, `mute`, `record`, `automation`, `neutral`, `warn`, `alert` |  | Its colour while it is on. |
| `value` | words |  | What `press` tells, and what a form gets of the button that sent it. |
| `size` | `small`, `large` |  | Lower or higher than a row. |
| `busy` | yes, or the words for it |  | It works on something. A text says what: `busy="Reading the disk"`. |
| `waiting` | yes or no |  | It was asked for and has not begun: it blinks. |
| `failed` | words |  | What went wrong with what was asked for. |
| `done` | words |  | What it says for a moment once it went well, such as `Copied`. |
| `lit` | yes or no |  | It is lit, apart from whether it is down. |
| `confirm` | words |  | Asks this before it does it. |
| `confirm-for` | `touch` |  | Asks only under a finger. |
| `controlled` | yes or no |  | The app sets it: a press tells `beforechange` and changes nothing. |
| `momentary` | yes or no |  | It is down only while a hand is on it: `press` and `lift` come as a pair. |
| `latch` | yes or no |  | With `momentary`: a short tap leaves it down. |
| `instant` | yes or no |  | Acts as it goes down, and not as it comes up. |
| `more` | yes or no |  | Has an arrow that opens the `pro-menu` in its slot `more`. |
| `label-on` | words |  | What it is called while it is on. |
| `icon-on` | words |  | Its drawing while it is on. |
| `show-label` | yes or no |  | Its label is drawn beside its icon. A text is a shorter word for it: `show-label="Split"`. In a bar without room the word goes before the button does. |
| `note` | words |  | A second line under its words. |
| `count` | a number |  | How many there are of it. |
| `dot` | yes or no |  | A dot at its corner: there is something new. |
| `level` | a number |  | A level behind it, from 0 to 1. It may be set in every frame. |
| `level-kind` | `meter`, `reduction` | `meter` | With `reduction` the level is in dB below 0 and comes from the right, full at −12. |
| `color` | 1 to 8, or a CSS colour |  | 1 to 8 of the scheme, or any CSS colour. |
| `picture` | words |  | The address of a small picture. |
| `look` | `lamp` |  | `lit` fills it, and `on` is a ring in it. |
| `kept` | yes or no |  | It is there and off, as a device that is bypassed. |
| `struck` | yes or no |  | Its words are struck through. |
| `dots` | words |  | Up to six small squares, one for each colour: `1 3 #e63946`. |

| Property | Type | What it holds |
| --- | --- | --- |
| `words` | `string` | The words on it. Only to read. |

| Method | What it does |
| --- | --- |
| `press(): boolean` | Presses it as a hand does. False when nothing came of it. |
| `flash(): void` | Lights up for a moment, to show that a key or a cue has hit it. |
| `restore(value: boolean \| null): void` | Puts back what a `change` told, and tells `input` only. |

| Event | `detail` | When |
| --- | --- | --- |
| `press` | `{ value: string }` | It was pressed, once for every press that counts. |
| `lift` | `{ value: string }` | A `momentary` one was let go of. |
| `more` | `{ value: string }` | Its arrow was pressed. |
| `beforechange` | `{ from: boolean; to: boolean }` | Before it changes. `preventDefault()` keeps it as it is. |
| `input` | `{ value: boolean \| null }` | As it changes. |
| `change` | `{ from: boolean \| null; to: boolean \| null }` | A `toggle` was turned. |
| `refused` | `{ why: string }` | It is off and was pressed. `why` is the reason, if it has one. |

| Slot | What stands there |
| --- | --- |
| none | Its words, where there is no `label`, or a drawing of your own without words, which is called by the `label`. |
| `icon` | A drawing of your own in place of `icon`, such as an `<svg>`. |
| `more` | A `pro-menu` for its arrow. |

| With a mouse and keys | What happens |
| --- | --- |
| Click | Does it |
| Hold, or right-click | More (not always there) |
| **With a finger** |  |
| Tap | Does it |
| Hold | More (not always there) |

## pro-switch

Turns one thing on or off.

```html
<pro-switch label="Snap" name="snap" on></pro-switch>
```

With `busy` the word beside it says where it is going, so set `on` once it is there. What `failed`
says stands beside it in place of Off.

| Attribute | Takes | At first | What it does |
| --- | --- | --- | --- |
| `label` | words |  | What a person reads, and its name for a screen reader. |
| `on` | yes or no |  | It is switched on. |
| `disabled` | yes or no |  | It is off. |
| `why` | words |  | Why it is off. It is then still reached by Tab, and says so. A knob, a fader, a slider and a mixer strip show it in the place of their number where it fits, so keep it to a few words. |
| `name` | words |  | What a form sends it under. |
| `look` | `way`, `lamp` | `way` | A switch, or the power sign at the head of a device. |
| `words` | words | `On,Off` | What stands beside it when it is on and when it is off. |
| `bare` | yes or no |  | Without its label, which is still its name. |
| `busy` | yes, or the words for it |  | It works on something. A text says what: `busy="Reading the disk"`. |
| `waiting` | yes or no |  | It was asked for and has not begun: it blinks. |
| `failed` | words |  | What went wrong with what was asked for. |
| `controlled` | yes or no |  | The app sets it: a press tells `beforechange` and changes nothing. |
| `mixed` | yes or no |  | It stands for several things that differ. |
| `state` | `working`, `waiting`, `good`, `failed`, `warning`, `missing`, `live`, `locked`, `automated`, `linked` or another |  | A sign beside it. |
| `value` | words | `1` | What a form gets while it is on. |
| `off-value` | words |  | What a form gets while it is off. Without it a form gets nothing, as with the browser's own. |

| Method | What it does |
| --- | --- |
| `restore(value: boolean \| null): void` | Puts back what a `change` told, and tells `input` only. |

| Event | `detail` | When |
| --- | --- | --- |
| `beforechange` | `{ from: boolean; to: boolean }` | Before it changes. `preventDefault()` keeps it as it is. |
| `input` | `{ value: boolean \| null }` | As it changes. |
| `change` | `{ from: boolean \| null; to: boolean \| null }` | Once, when it is done. `null` is mixed. |
| `refused` | `{ why: string }` | It is off and was pressed. `why` is the reason, if it has one. |
| `grab` | `{ value: unknown }` | A hand takes it. |
| `release` | `{ value: unknown; changed: boolean }` | The hand lets go. `changed` says whether it did anything. |

| With a mouse and keys | What happens |
| --- | --- |
| Click | On or off |
| Drag | To the side it should be |
| **With a finger** |  |
| Tap | On or off |
| Drag | To the side it should be |

## pro-segment

One of a few choices that are all in view.

```html
<pro-segment label="Fit" value="fill">
  <option value="fit">Fit</option>
  <option value="fill">Fill</option>
  <option value="off" disabled data-why="Choose a picture first">Off</option>
</pro-segment>
```

It is for up to five choices that fit in view. More are a `pro-select`. By the arrows its
`change` comes half a second after the last key. In an app that hears its keys itself
(`data-pro-keys="shown"`) the arrows are its own after a press, until Tab leads here. The one that is live says Live after its name, or by a
sign at its corner where that has no room.

`controlled` and drawings of your own are as in a [select](#pro-select). When it is slid over, a
controlled one asks once, for what the hand was on as it let go.

One option that is `disabled` with a `data-why` keeps its place, and says why where it is pressed or
reached. A `data-` word of the page's own on an option stands on the part that is pressed as well,
so an app that asks what was pressed finds it there.

| Attribute | Takes | At first | What it does |
| --- | --- | --- | --- |
| `label` | words |  | What a person reads, and its name for a screen reader. |
| `name` | words |  | What a form sends it under. |
| `value` | words |  | The one that is chosen. With `many` they are parted by commas. |
| `disabled` | yes or no |  | It is off. |
| `why` | words |  | Why it is off. It is then still reached by Tab, and says so. A knob, a fader, a slider and a mixer strip show it in the place of their number where it fits, so keep it to a few words. |
| `bare` | yes or no |  | Without its label, which is still its name. |
| `mixed` | yes or no |  | It stands for several things that differ. |
| `controlled` | yes or no |  | The app sets it: a press tells `beforechange` and changes nothing. |
| `none` | yes or no |  | A press on the chosen one leaves none. |
| `wrap` | yes or no |  | Goes on to a second line. |
| `fill` | yes or no | yes | As wide as it can be. |
| `tall` | yes or no |  | Its icons stand over its words. |
| `many` | yes or no |  | Several can be on at once. |
| `live-value` | words |  | The one that is live now, beside the one that is chosen. |
| `lends` | yes or no |  | For tools: one whose key is held is on for as long. |
| `cuts` | yes or no |  | Stays on one line: without room for them all each is cut, the longest first. |

| On an `option` in it | What it does |
| --- | --- |
| `data-icon` | A drawing before the words. |
| `data-color` | A colour before the words. |
| `data-picture` | A picture before the words. |
| `data-note` | A few words at the end. |
| `disabled` | It is off, and `data-why` says why. |
| `data-keys` | Its key. |
| `data-count` | How many there are of it. |
| `data-pips` | So many dots under it, 0 to 3. |

| Property | Type | What it holds |
| --- | --- | --- |
| `options` | `Choice[]` | What it can be, as it reads its options. Only to read. |

| Method | What it does |
| --- | --- |
| `pick(value: string): boolean` | Sets it as a person does. False when it was refused. |
| `restore(value: string \| null): void` | Puts back what a `change` told, and tells `input` only. |

| Event | `detail` | When |
| --- | --- | --- |
| `grab` | `{ value: unknown }` | A hand takes it. |
| `release` | `{ value: unknown; changed: boolean }` | The hand lets go. `changed` says whether it did anything. |
| `beforechange` | `{ from: string \| null; to: string \| null }` | Before it changes. `preventDefault()` keeps it as it is. |
| `input` | `{ value: string \| null }` | As it changes. |
| `change` | `{ from: string \| null; to: string \| null }` | Once, when it is done. |
| `refused` | `{ why: string; value?: string }` | It is off and was pressed. `why` is the reason, if it has one. |

| Slot | What stands there |
| --- | --- |
| none | A drawing of your own for an option, with the value of that option as its `slot`. It stands before the words of the option, and in place of them where it has none but its `label`, which is its name all the same. |

Parts that [the help](../help.md) of an app can speak of: the `value` of each choice, the `tab` of each page.

| With a mouse and keys | What happens |
| --- | --- |
| Click | Chooses it |
| Drag | Goes over the choices |
| ← → | The next one |
| **With a finger** |  |
| Tap | Chooses it |
| Drag | Goes over the choices |

## pro-select

One of a list.

```html
<pro-select label="Rate" value="48">
  <option value="44">44.1 kHz</option>
  <option value="48">48 kHz</option>
</pro-select>
```

It is for a list that a person knows. One of hundreds is found faster in a `pro-picker`.

- What is picked is asked first in `beforechange`, and `preventDefault()` leaves it as it was. With
  `controlled` nothing is taken until the app sets `value`, so what it refuses is never seen.
- A screen reader has it as a list of the browser's own: a combobox whose name is its label and
  whose value is what is chosen.
- An option is drawn by the page where a child of the select has its value as `slot`. It stands
  before the words of the option, or in their place where the option has only a `label`, which is
  the name that is read aloud. While the list is open the drawing is in the list.

```html
<pro-select label="Font" value="serif">
  <option value="serif" label="Serif"></option><span slot="serif" style="font-family: serif">Serif</span>
</pro-select>
```

| Attribute | Takes | At first | What it does |
| --- | --- | --- | --- |
| `label` | words |  | What a person reads, and its name for a screen reader. |
| `name` | words |  | What a form sends it under. |
| `value` | words |  | The one that is chosen. |
| `disabled` | yes or no |  | It is off. |
| `why` | words |  | Why it is off. It is then still reached by Tab, and says so. A knob, a fader, a slider and a mixer strip show it in the place of their number where it fits, so keep it to a few words. |
| `bare` | yes or no |  | Without its label, which is still its name. |
| `mixed` | yes or no |  | It stands for several things that differ. |
| `controlled` | yes or no |  | The app sets it: a press tells `beforechange` and changes nothing. |
| `placeholder` | words | `Choose` | What stands in it while it is empty. |
| `quiet` | yes or no |  | A word and its arrow, with no box until it is pointed at or open: for a bar that has other controls to be seen first. |
| `steps` | yes or no |  | Has an arrow for the one before and the next. |
| `show-count` | yes or no |  | Says which of how many. |
| `changed` | yes or no |  | A small arrow says that the settings are no longer those of the chosen one. A press on it tells `reset`. |
| `search` | `auto`, `on`, `off` | `auto` | Whether its list has a field to find in. `auto` is from twelve on. |
| `actions` | yes or no |  | It is a list of things to do: it tells `pick`, and keeps no value. |
| `native` | yes or no |  | A finger gets the list of its own system. |
| `busy` | yes, or the words for it |  | It works on something. A text says what: `busy="Reading the disk"`. |

| On an `option` in it | What it does |
| --- | --- |
| `data-icon` | A drawing before the words. |
| `data-color` | A colour before the words. |
| `data-picture` | A picture before the words. |
| `data-note` | A few words at the end. |
| `disabled` | It is off, and `data-why` says why. |
| `data-detail` | A line under it. |
| `data-removable` | It has a cross that tells `remove`. |
| `data-tools` | Buttons of the app at its end, as JSON: `[{ "value": "edit", "icon": "pen", "label": "Edit" }]`. |

| On an `optgroup` in it | What it does |
| --- | --- |
| `label` | A heading over its options. |
| `data-count` | How many there are in it. |

| Property | Type | What it holds |
| --- | --- | --- |
| `options` | `Choice[]` | What it can be, as it reads its options. Only to read. |

| Method | What it does |
| --- | --- |
| `pick(value: string): boolean` | Sets it as a person does. False when it was refused. |
| `step(by: number): void` | Goes on or back by so many, round the ends. |
| `restore(value: string \| null): void` | Puts back what a `change` told, and tells `input` only. |

| Event | `detail` | When |
| --- | --- | --- |
| `beforechange` | `{ from: string \| null; to: string \| null }` | Before it changes. `preventDefault()` keeps it as it is. |
| `input` | `{ value: string \| null }` | As it changes. |
| `change` | `{ from: string \| null; to: string \| null }` | Once, when it is done. |
| `refused` | `{ why: string; value?: string }` | It is off and was pressed. `why` is the reason, if it has one. |
| `aim` | `{ value: string \| null }` | A line of its list is lit, to show what it would be. `null` when it closes without a choice. |
| `pick` | `{ value: string }` | With `actions`: this is to be done. |
| `reset` | `{ value: string }` | The arrow of `changed` was pressed. |
| `remove` | `{ value: string }` | The cross of an option with `data-removable` was pressed. The app takes it away. |
| `tool` | `{ value: string; tool: string }` | A tool of an option was pressed. |

| Slot | What stands there |
| --- | --- |
| none | A drawing of your own for an option, with the value of that option as its `slot`. It stands before the words of the option, and in place of them where it has none but its `label`, which is its name all the same. |

| With a mouse and keys | What happens |
| --- | --- |
| Click | Opens the list |
| Press, drag, let go | Chooses in one movement |
| ⌥ ↑ ↓ | The next one, without opening |
| **With a finger** |  |
| Tap | Opens the list |

## pro-item

A line of a menu, a palette or a picker. Items in it are a menu of their own.

```html
<pro-menu>
  <pro-button slot="open">Clip</pro-button>
  <pro-item value="copy" keys="mod+d">Duplicate</pro-item>
</pro-menu>
```

| Attribute | Takes | At first | What it does |
| --- | --- | --- | --- |
| `label` | words |  | What it says where no words stand in it. Beside words it is its name for a screen reader. |
| `keys` | words |  | Keys that press it, such as `mod+s`. With `data-pro-keys="shown"` on it, or around it up to the whole page, they are drawn and press nothing. |
| `icon` | words |  | A drawing, by its name: `iconNames()` lists them. |
| `on` | yes or no |  | It is switched on. |
| `type` | `check`, `radio` |  | It is ticked while it is `on`: one by one, or one of those around it. |
| `disabled` | yes or no |  | It is off. |
| `why` | words |  | Why it is off. It is then still reached by Tab, and says so. A knob, a fader, a slider and a mixer strip show it in the place of their number where it fits, so keep it to a few words. |
| `danger` | yes or no |  | It destroys something. |
| `value` | words |  | What `pick` tells of it. |
| `group` | words |  | The heading it stands under, in a picker or a palette. |
| `stays` | yes or no |  | The menu stays open after it. |
| `note` | words |  | A few words at its end. |
| `state` | words |  | How it stands, in a word at its end, such as `On` or `3 dB`. |
| `color` | 1 to 8, or a CSS colour |  | 1 to 8 of the scheme, or any CSS colour. |
| `picture` | words |  | The address of a small picture. |
| `confirm` | words |  | Asks this in its own place before it does it. |
| `keywords` | words |  | Other words it is found by. |
| `star` | yes or no |  | It is marked with a star. |
| `confirm-for` | `touch` |  | Asks only under a finger. |
| `removable` | yes or no |  | It has a cross, in a picker, that tells `remove`. |
| `tools` | words |  | Buttons of the app at its end, in a picker, as JSON. |

| Property | Type | What it holds |
| --- | --- | --- |
| `words` | `string` | The words on it. Only to read. |
| `menu` | `ProMenu \| null` | The menu it stands in. Only to read. |
| `opens` | `boolean` | Whether it has items of its own. Only to read. |

| Event | `detail` | When |
| --- | --- | --- |
| `refused` | `{ why: string }` | It is off and was pressed. `why` is the reason, if it has one. |

| Slot | What stands there |
| --- | --- |
| none | Its words, with a drawing of your own before them, and the items of a menu that opens beside it. |

## pro-menu

What can be done here.

```html
<pro-menu>
  <pro-button slot="open">Clip</pro-button>
  <pro-item value="copy" keys="mod+d">Duplicate</pro-item>
  <hr>
  <pro-item value="delete" danger>Delete</pro-item>
</pro-menu>
```

- While it is open it hears the keys beside its lines, but for an app that hears its keys itself
  (`data-pro-keys="shown"`).
- An app that keeps itself what is ticked and whether it is open writes `controlled`, opens it with
  `show()` and hears `pick` and `closed`. Its button then opens and closes it by itself.
- In a `<div row>` with a field or a number ↑ and ↓ are its own. Tab goes from one such control to
  the next, and out of the menu after the last.
- It is as long as the window has room for, and scrolls past that.
- Fill it at `open`, which says what it was opened on. Under a finger a menu with `opens-on`
  opens when the finger was held still and lets go.

| Attribute | Takes | At first | What it does |
| --- | --- | --- | --- |
| `label` | words |  | What a person reads, and its name for a screen reader. |
| `open` | yes or no |  | It is unfolded, or shown. |
| `opens-on` | words |  | It is the menu of a right click on what this selector finds, and of a finger held still. |
| `side` | `below`, `above`, `left`, `right` | `below` | Where it opens, where there is room. |
| `controlled` | yes or no |  | The app ticks its lines and closes it: a press tells `pick` and does nothing else, and a press on what it hangs from is left to the app. |
| `hides-why` | yes or no |  | Why a line is off is told and not drawn under it, for an app whose own help says it. |

| Property | Type | What it holds |
| --- | --- | --- |
| `opener` | `Element \| null \| undefined` | What it was opened on. |

| Method | What it does |
| --- | --- |
| `show(at?: Element \| { x: number; y: number; width?: number; height?: number } \| null, how?: { opener?: Element \| null; byKey?: boolean; section?: string }): void` | Opens beside its button, another thing or a place. `opener` is what it is about, and `section` the group that stands at the top. With `byKey` its first line is lit: with `controlled` that is so by itself after a key, and not after a press. |
| `close(value?: string \| null, how?: How): void` | Closes it. |

| Event | `detail` | When |
| --- | --- | --- |
| `open` | `{ opener: Element \| null; x: number; y: number; menu: ProMenu; clip?: Element \| null; lane?: Element \| null; time?: number }` | It is about to open: fill it, or say no with `preventDefault()`. On a timeline it says which clip, lane and time it is about. |
| `pick` | `{ value: string; item: ProItem; opener: Element \| null; x: number; y: number; clip?: Element \| null; lane?: Element \| null; time?: number }` | A line of it was pressed. |
| `closed` | `{ how: How; value: string \| null }` | It has closed. This does not bubble. |

| Slot | What stands there |
| --- | --- |
| `open` | The button that opens it. |
| `head` | What stands over its lines, such as a field. |
| none | `pro-item`, `hr`, a `pro-group` with a label, or `<div row>` with any control in it. |

| With a mouse and keys | What happens |
| --- | --- |
| Click | Opens it |
| Press, drag, let go | Picks in one movement |
| **With a finger** |  |
| Tap | Opens it |

## pro-tap

Finds a tempo from how fast it is tapped.

```html
<pro-tap value="120" keys="t"></pro-tap>
```

From the second tap on it has a tempo: the middle one of the last gaps, so one that was late does not
pull it. Its `change` comes once, two seconds after the last tap.

| Attribute | Takes | At first | What it does |
| --- | --- | --- | --- |
| `keys` | words |  | Keys that press it, such as `mod+s`. With `data-pro-keys="shown"` on it, or around it up to the whole page, they are drawn and press nothing. |

It has all that [a control of a number](numbers.md#every-number) has: `name`, `step`, `default`, `taper`, `signed`, `floor`, `fps`, `digits`, `whole`, `mixed`, `disabled`, `why`, `skew`, `pan-range`, `tempo`, `meter`, `drop`, `label`, `value`, `min`, `max` and `unit`, and the events `grab`, `release`, `input`, `change` and `refused`. Here `label` is `Tap`, `value` is `120`, `min` is `20`, `max` is `300` and `unit` is `BPM` at first.

| Method | What it does |
| --- | --- |
| `tap(): void` | One tap, as a press on it. |

| With a mouse and keys | What happens |
| --- | --- |
| Click in time | Sets the tempo |
| Esc | Back to what it was |
| **With a finger** |  |
| Tap in time | Sets the tempo |

## pro-jog

Is pulled aside and springs back when it is let go.

```html
<pro-jog label="Shuttle" words="Back,Forward"></pro-jog>
```

| Attribute | Takes | At first | What it does |
| --- | --- | --- | --- |
| `label` | words |  | What a person reads, and its name for a screen reader. |
| `value` | a number | `0` | How far it is pulled now, 0 when it is let go. |
| `min` | a number | `-1` | The least it can be. |
| `max` | a number | `1` | The most it can be. |
| `power` | a number | `2` | How much gentler it is near the middle. |
| `look` | `bar`, `wheel` | `bar` | A bar that springs back, or a wheel without ends that tells its notches. |
| `words` | words | `Back,Forward` | What its two ways are called. |
| `bare` | yes or no |  | Without its label, which is still its name. |
| `disabled` | yes or no |  | It is off. |
| `why` | words |  | Why it is off. It is then still reached by Tab, and says so. A knob, a fader, a slider and a mixer strip show it in the place of their number where it fits, so keep it to a few words. |

| Property | Type | What it holds |
| --- | --- | --- |
| `text` | `string` | How far it is pulled, in words. Only to read. |

| Event | `detail` | When |
| --- | --- | --- |
| `refused` | `{ why: string }` | It is off and was pressed. `why` is the reason, if it has one. |
| `input` | `{ value: number }` | As it is pulled, and once more with 0 as it is let go. There is no `change`: it keeps nothing. |
| `by` | `{ steps: number; speed: number }` | A wheel went so many notches, at so many a second. |
| `grab` | `{ value: number }` | A hand takes it. |
| `release` | `{ value: number; changed: boolean }` | The hand lets go. `changed` says whether it did anything. |

| With a mouse and keys | What happens |
| --- | --- |
| Drag | Further is more |
| Let go | Back to nought |
| ← →, held | A quarter more each time |
| **With a finger** |  |
| Drag | Further is more |
| Let go | Back to nought |

## pro-group

Controls that belong together.

```html
<pro-group label="Tool" one joined>
  <pro-button toggle on value="select" icon="select" label="Select"></pro-button>
  <pro-button toggle value="cut" icon="cut" label="Cut"></pro-button>
</pro-group>
```

| Attribute | Takes | At first | What it does |
| --- | --- | --- | --- |
| `label` | words |  | What a person reads, and its name for a screen reader. |
| `show-label` | yes or no |  | Its label is drawn over it. |
| `joined` | yes or no |  | One frame around all of them. |
| `one` | yes or no |  | One of them is on at the most, and the group tells it. |
| `needs-one` | yes or no |  | With `one`: the one that is on cannot be turned off. |
| `fill` | yes or no |  | As wide as it can be. |
| `wrap` | yes or no |  | Goes on to a second line. |
| `down` | yes or no |  | They stand under each other. |
| `scrolls` | yes or no |  | Stays one line, with an arrow at each end. |
| `list` | yes or no |  | With `scrolls`: a button at the end lists all of them. |

| Property | Type | What it holds |
| --- | --- | --- |
| `value` | `string` | The value of the one that is on. Only to read. |
| `chosen` | `HTMLElement \| undefined` | The one that is on. Only to read. |
| `parts` | `HTMLElement[]` | What stands in it. Only to read. |

| Method | What it does |
| --- | --- |
| `pick(part: Element \| null \| undefined): void` | Turns this one on, as a person does. |
| `restore(value: string): void` | Puts back what a `change` told, and tells `input` only. |

| Event | `detail` | When |
| --- | --- | --- |
| `input` | `{ value: string }` | As it changes. |
| `change` | `{ from: string; to: string }` | With `one`: another one is on. |

| Slot | What stands there |
| --- | --- |
| none | The controls. |
| `aside` | Beside its heading, in a menu. |

## pro-text

Something written in words.

```html
<pro-text label="Title" value="First cut" max="60"></pro-text>
```

```html
<pro-text label="Message" lines="2" enter="send" placeholder="Ask about this clip"></pro-text>
```

- `check` is asked while a person types, and a form is held back by what it says. So it is by
  `required`, `minlength`, `pattern`, and `type="email"` or `"url"`.
- Enter and Escape are told in `key` before anything comes of them. `preventDefault()` on it, or on
  the `keydown` on its way down, keeps the element from acting. An Escape with nothing left to drop
  goes on to what the field stands in.
- With `aria-invalid="true"` it is drawn as wrong, and the page says why.
- What the app sets while a person writes waits until they are done. With `controlled` it is taken
  at once, and what is written stays only where the app sets it too. The caret stays where it was, or
  at the end where it stood there.
- `::part(frame)` is the edge and the ground round the words, for a page that draws one frame round the
  field and what goes with it.
- A list that the page draws beside it is told by `aria-autocomplete`, `aria-controls` and
  `aria-activedescendant` on the element: the field inside is given all three.

| Attribute | Takes | At first | What it does |
| --- | --- | --- | --- |
| `label` | words |  | What a person reads, and its name for a screen reader. |
| `name` | words |  | What a form sends it under. |
| `value` | words |  | The text. |
| `placeholder` | words |  | What stands in it while it is empty. |
| `lines` | a number | `1` | So many lines high. It grows as it is filled. |
| `most` | a number | `8` | It grows to so many lines, and scrolls from there. |
| `max` | a number |  | So many letters at the most. How many are left is said near the end. |
| `wrong` | words |  | What is wrong with the value. |
| `needed` | yes or no |  | It may not be empty. |
| `readonly` | yes or no |  | It is read and not changed. |
| `copy` | yes or no |  | Has a button that copies it. |
| `secret` | yes or no |  | Shows dots, and a button that shows the text. |
| `bare` | yes or no |  | Without its label, which is still its name. |
| `disabled` | yes or no |  | It is off. |
| `why` | words |  | Why it is off. It is then still reached by Tab, and says so. A knob, a fader, a slider and a mixer strip show it in the place of their number where it fits, so keep it to a few words. |
| `busy` | yes, or the words for it |  | What was sent is being answered: the button stops it. |
| `mixed` | yes or no |  | It stands for several things that differ. |
| `spell` | yes or no |  | Checks the spelling. |
| `code` | yes or no |  | What is written is code: its letters are all of one width. |
| `type` | `text`, `email`, `url`, `search`, `tel`, `password` or another | `text` | As the browser's own field: the keys that a phone shows, and that an address is one. A number is a `pro-field`. |
| `enter` | `send`, `keep`, `line` |  | Enter sends it and empties it, keeps it as in one line, or begins a new line. With each it grows as it is filled, also from one line, and Shift and Enter is a new line. |
| `signs` | words |  | Only a word that begins with one of these signs asks `suggest`, such as `@ /`. |
| `controlled` | yes or no |  | The app sets it: what is written is told by `input`, and stays where the app sets `value` to it then. What the app sets is there at once, also under the hand. |
| `required` | yes or no |  | The same as `needed`, as the browser's own field has it. |
| `minlength` | a number |  | So many letters at the least, once there is one. |
| `maxlength` | a number |  | No more letters than this go in. |
| `pattern` | words |  | What it has to look like, as a regular expression for the whole of it. |
| `autocomplete` | `off`, `on`, `username`, `email`, `current-password` or another | `off` | What the browser may fill in. |
| `inputmode` | `text`, `decimal`, `numeric`, `tel`, `search`, `email`, `url`, `none` |  | The keys that a phone shows, where `type` does not say it. |
| `enterkeyhint` | `enter`, `done`, `go`, `next`, `previous`, `search`, `send` |  | What the Enter key of a phone says. |

| Property | Type | What it holds |
| --- | --- | --- |
| `check` | `((value: string) => string \| null \| undefined \| void) \| null \| undefined` | Gives what is wrong with a text, or nothing. |
| `selectionStart` | `number \| null` | Where the chosen letters begin, or the caret is. Only to read. |
| `selectionEnd` | `number \| null` | Where they end. Only to read. |
| `suggest` | `((word: string, sign: string) => (Choice \| string)[] \| Promise<(Choice \| string)[]>) \| null \| undefined` | Gives what the word at the caret may become, at once or later. |

| Method | What it does |
| --- | --- |
| `send(): void` | Sends it, as its button does. |
| `select(): void` | Chooses all of its letters. |
| `setSelectionRange(start: number, end: number, way?: 'forward' \| 'backward' \| 'none'): void` | Chooses the letters from one place to another. |
| `restore(value: string \| null): void` | Puts back what a `change` told, and tells `input` only. |

| Event | `detail` | When |
| --- | --- | --- |
| `grab` | `{ value: unknown }` | A hand takes it. |
| `release` | `{ value: unknown; changed: boolean }` | The hand lets go. `changed` says whether it did anything. |
| `refused` | `{ why: string }` | It is off and was pressed. `why` is the reason, if it has one. |
| `input` | `{ value: string \| null }` | As it changes. |
| `change` | `{ from: string \| null; to: string \| null }` | Once, when it is done. |
| `key` | `{ key: 'Enter' \| 'Escape'; event: KeyboardEvent }` | Enter or Escape was pressed in it. `preventDefault()` keeps it from what it does then. |
| `send` | `{ value: string }` | With `enter="send"`: it is sent. `preventDefault()` keeps the text in the field. |
| `stop` | `{ value: string }` | The button was pressed while it is `busy`. |

| With a mouse and keys | What happens |
| --- | --- |
| Click | Writes |
| Enter | Keeps it |
| Esc | Back to what it was |
| **With a finger** |  |
| Tap | Writes |

## pro-search

Finds by words, in any order.

```html
<pro-search for="media" keys="mod+f"></pro-search>
<pro-list id="media" label="Media">
  <pro-line value="a" label="Interview"></pro-line>
</pro-list>
```

It leaves the children of what `for` names where they are and hides those that do not fit. It
finds lines inside a folded folder too, and what was open comes back once it is empty.

| Attribute | Takes | At first | What it does |
| --- | --- | --- | --- |
| `type` | `search`, `text` or another | `search` | As the browser's own field. |
| `for` | words |  | The id of a list, whose children it hides by itself where they do not fit. |
| `count` | words |  | How many were found, where the app does the finding. |
| `keys` | words |  | Keys that press it, such as `mod+s`. With `data-pro-keys="shown"` on it, or around it up to the whole page, they are drawn and press nothing. |

It has all that [`pro-text`](#pro-text) has: `name`, `value`, `lines`, `most`, `max`, `wrong`, `needed`, `readonly`, `copy`, `secret`, `disabled`, `why`, `busy`, `mixed`, `spell`, `code`, `enter`, `signs`, `controlled`, `required`, `minlength`, `maxlength`, `pattern`, `autocomplete`, `inputmode`, `enterkeyhint`, `label`, `placeholder` and `bare`, and the events `grab`, `release`, `refused`, `input`, `change`, `key`, `send` and `stop`. Here `label` is `Search`, `placeholder` is `Search` and `bare` is yes at first.

| Property | Type | What it holds |
| --- | --- | --- |
| `target` | `Element \| null` | What it finds in, by `for`. Only to read. |
| `found` | `Element \| null` | The first that was found. Only to read. |

| Method | What it does |
| --- | --- |
| `clear(): void` | Empties it. |

| Event | `detail` | When |
| --- | --- | --- |
| `search` | `{ words: string }` | At each letter. |

| With a mouse and keys | What happens |
| --- | --- |
| Type | Finds |
| ↓ | Into what was found |
| Esc | Clears it |
| **With a finger** |  |
| Type | Finds |

## pro-check

Takes one thing in or leaves it out.

```html
<pro-check label="Include the captions" name="captions" on></pro-check>
```

| Attribute | Takes | At first | What it does |
| --- | --- | --- | --- |
| `label` | words |  | What a person reads, and its name for a screen reader. |
| `on` | yes or no |  | It is switched on. |
| `mixed` | yes or no |  | It stands for several things that differ. |
| `three` | yes or no |  | A press goes round in, out and left as it is, which is `null`. |
| `note` | words |  | A line under its words. |
| `name` | words |  | What a form sends it under. |
| `value` | words | `1` | What a form gets while it is on. |
| `off-value` | words |  | What a form gets while it is off. Without it a form gets nothing. |
| `disabled` | yes or no |  | It is off. |
| `why` | words |  | Why it is off. It is then still reached by Tab, and says so. A knob, a fader, a slider and a mixer strip show it in the place of their number where it fits, so keep it to a few words. |
| `controlled` | yes or no |  | The app sets it: a press tells `beforechange` and changes nothing. |

| Method | What it does |
| --- | --- |
| `restore(value: boolean \| null): void` | Puts back what a `change` told, and tells `input` only. |

| Event | `detail` | When |
| --- | --- | --- |
| `beforechange` | `{ from: boolean; to: boolean }` | Before it changes. `preventDefault()` keeps it as it is. |
| `input` | `{ value: boolean \| null }` | As it changes. |
| `change` | `{ from: boolean \| null; to: boolean \| null }` | Once, when it is done. `null` is mixed. |
| `refused` | `{ why: string }` | It is off and was pressed. `why` is the reason, if it has one. |

| Slot | What stands there |
| --- | --- |
| none | Its words, where there is no `label`. |
| `picture` | A small picture before them. |

| With a mouse and keys | What happens |
| --- | --- |
| Click | In or out |
| **With a finger** |  |
| Tap | In or out |

## pro-option

One of a few, with a sentence on what it means.

```html
<pro-options label="Keep" value="all">
  <pro-option value="all" note="Every take, also the ones you did not use.">Everything</pro-option>
  <pro-option value="used" note="Only what is on the timeline.">What is used</pro-option>
</pro-options>
```

| Attribute | Takes | At first | What it does |
| --- | --- | --- | --- |
| `value` | words |  | What it stands for. |
| `note` | words |  | The sentence under it. |
| `icon` | words |  | A drawing, by its name: `iconNames()` lists them. |
| `on` | yes or no |  | It is switched on. |
| `disabled` | yes or no |  | It is off. |
| `why` | words |  | Why it is off. It is then still reached by Tab, and says so. A knob, a fader, a slider and a mixer strip show it in the place of their number where it fits, so keep it to a few words. |

| Property | Type | What it holds |
| --- | --- | --- |
| `words` | `string` | The words on it. Only to read. |

| Slot | What stands there |
| --- | --- |
| none | Its words. |

## pro-options

One of a few, each with a sentence on what it means.

```html
<pro-options label="Keep" value="all">
  <pro-option value="all" note="Every take, also the ones you did not use.">Everything</pro-option>
  <pro-option value="used" note="Only what is on the timeline.">What is used</pro-option>
</pro-options>
```

| Attribute | Takes | At first | What it does |
| --- | --- | --- | --- |
| `label` | words |  | What a person reads, and its name for a screen reader. |
| `value` | words |  | The one that is chosen. |
| `name` | words |  | What a form sends it under. |
| `disabled` | yes or no |  | It is off. |
| `why` | words |  | Why it is off. It is then still reached by Tab, and says so. A knob, a fader, a slider and a mixer strip show it in the place of their number where it fits, so keep it to a few words. |
| `mixed` | yes or no |  | It stands for several things that differ. |
| `arrows-choose` | yes or no |  | The arrows choose too. Without it they only go there, and Space chooses. |

| Property | Type | What it holds |
| --- | --- | --- |
| `options` | `ProOption[]` | The choices in it. Only to read. |
| `reached` | `ProOption[]` | Those that the arrows come to. Only to read. |

| Method | What it does |
| --- | --- |
| `pick(option: ProOption): void` | Chooses one, as a person does. |
| `restore(value: string \| null): void` | Puts back what a `change` told, and tells `input` only. |

| Event | `detail` | When |
| --- | --- | --- |
| `refused` | `{ why: string }` | It is off and was pressed. `why` is the reason, if it has one. |
| `beforechange` | `{ from: string \| null; to: string \| null }` | Before it changes. `preventDefault()` keeps it as it is. |
| `input` | `{ value: string \| null }` | As it changes. |
| `change` | `{ from: string \| null; to: string \| null }` | Once, when it is done. |

| Slot | What stands there |
| --- | --- |
| none | A `pro-option` for each choice. |

| With a mouse and keys | What happens |
| --- | --- |
| Click | Chooses it |
| ↑ ↓ | The next one |
| Space | Chooses it |
| **With a finger** |  |
| Tap | Chooses it |

## pro-chip

A small thing with a name.

```html
<pro-chip icon="person" removable value="ann">Ann</pro-chip>
```

The `aria-label` that a page writes on it is its name in the place of its words: a chip that reads
0:12 can be called Go to 0:12.

| Attribute | Takes | At first | What it does |
| --- | --- | --- | --- |
| `label` | words |  | What a person reads, and its name for a screen reader. |
| `icon` | words |  | A drawing, by its name: `iconNames()` lists them. |
| `color` | 1 to 8, or a CSS colour |  | 1 to 8 of the scheme, or any CSS colour. |
| `picture` | words |  | The address of a small picture. |
| `person` | yes or no |  | It is someone: its picture is round, or it has the first letters of the name. |
| `count` | words |  | How many there are of it, or any few letters. |
| `on` | yes or no |  | It is switched on. |
| `toggle` | yes or no |  | A press turns it on. |
| `three` | yes or no |  | With `toggle`: a press goes round in, out and left as it is, which is `null`. |
| `mixed` | yes or no |  | It stands for several things that differ. |
| `removable` | yes or no |  | It has a button that takes it away. |
| `star` | yes or no |  | It is marked with a star. |
| `proposed` | yes or no |  | Someone else proposed it: it has a tick to keep it and a cross to drop it. |
| `state` | `working`, `waiting`, `good`, `failed`, `warning`, `missing`, `live`, `locked`, `automated`, `linked` or another |  | A sign in it. |
| `note` | words |  | A few words beside the label. |
| `value` | words |  | What its events tell. Without it that is its words. |
| `small` | yes or no |  | Lower. |
| `inline` | yes or no |  | Stands among the words of a text. |
| `disabled` | yes or no |  | It is off. |
| `why` | words |  | Why it is off. It is then still reached by Tab, and says so. A knob, a fader, a slider and a mixer strip show it in the place of their number where it fits, so keep it to a few words. |
| `controlled` | yes or no |  | The app sets it: a press tells `beforechange` and changes nothing. |

| Property | Type | What it holds |
| --- | --- | --- |
| `words` | `string` | The words on it. Only to read. |

| Method | What it does |
| --- | --- |
| `restore(value: boolean \| null): void` | Puts back what a `change` told, and tells `input` only. |

| Event | `detail` | When |
| --- | --- | --- |
| `beforechange` | `{ from: boolean; to: boolean }` | Before it changes. `preventDefault()` keeps it as it is. |
| `input` | `{ value: boolean \| null }` | As it changes. |
| `change` | `{ from: boolean \| null; to: boolean \| null }` | Once, when it is done. `null` is mixed. |
| `refused` | `{ why: string }` | It is off and was pressed. `why` is the reason, if it has one. |
| `remove` | `{ value: string }` | Its cross was pressed. The app takes it away, or says no with `preventDefault()`. |
| `keep` | `{ value: string }` | What was proposed is kept. |
| `drop-it` | `{ value: string }` | What was proposed is dropped. |

| Slot | What stands there |
| --- | --- |
| none | Its words. |
| `picture` | A picture of your own before them. |

| With a mouse and keys | What happens |
| --- | --- |
| Click | Opens it, or turns it on |
| Delete | Takes it away |
| **With a finger** |  |
| Tap | Opens it, or turns it on |

## pro-tile

A picture to choose, with its name.

```html
<pro-tiles label="Look" value="warm" size="96">
  <pro-tile value="warm" label="Warm"></pro-tile>
  <pro-tile value="cold" label="Cold"></pro-tile>
</pro-tiles>
```

| Attribute | Takes | At first | What it does |
| --- | --- | --- | --- |
| `value` | words |  | What it stands for. |
| `label` | words |  | What a person reads, and its name for a screen reader. |
| `note` | words |  | A few words under the label. |
| `keys` | words |  | Its key, drawn on it. |
| `picture` | words |  | The address of a small picture. |
| `ratio` | words |  | How wide to how high, such as `16/9`. Without it that is what the tiles say. |
| `disabled` | yes or no |  | It is off. |
| `why` | words |  | Why it is off. It is then still reached by Tab, and says so. A knob, a fader, a slider and a mixer strip show it in the place of their number where it fits, so keep it to a few words. |
| `video` | words |  | The address of a film that plays while the pointer rests on it. |
| `scrub` | yes or no |  | Going across it goes through what it shows. |
| `length` | words |  | How long it lasts, as it is to be read: `0:42`. |
| `used` | words |  | How often or where it is used, in a few words. |
| `live` | yes or no |  | It is on air now. |
| `state-label` | words |  | A word of the app's own at its corner. |
| `edge-color` | `good`, `warn`, `note` or another |  | The colour of its edge: one of these, or any other. |
| `name-on` | yes or no |  | The name stands on the picture. |
| `progress` | a number |  | How far it is, from 0 to 100. |
| `state` | `waiting`, `working`, `failed`, `missing` |  | How it is, where it is not ready. |
| `star` | yes or no |  | It is marked with a star. |
| `selected` | yes or no |  | It is chosen among others. |

| Property | Type | What it holds |
| --- | --- | --- |
| `tiles` | `ProTiles \| null` | What it stands in. Only to read. |
| `film` | `HTMLElement \| undefined` | What plays in it. Only to read. |

| Event | `detail` | When |
| --- | --- | --- |
| `star` | `{ value: string; on: boolean }` | Its star was pressed. |
| `change` | `{ from: { star: boolean }; to: { star: boolean }; prop: 'star' }` | The same, for an undo. |
| `play` | `{ value: string }` | The pointer rests on it, so what stands in the slot `live` may begin. |
| `rest` | `{ value: string }` | It has left. |
| `refused` | `{ why: string }` | It is off and was pressed. `why` is the reason, if it has one. |

| Slot | What stands there |
| --- | --- |
| none | What is drawn in place of a picture. |
| `live` | A canvas that the app paints while the pointer is on it. |
| `tools` | Buttons over its corner. |

## pro-tiles

Pictures to choose from.

```html
<pro-tiles label="Look" value="warm" size="96">
  <pro-tile value="warm" label="Warm"></pro-tile>
  <pro-tile value="cold" label="Cold"></pro-tile>
</pro-tiles>
```

`pro-list-head` between the tiles makes headings that fold. A tile that is played by the app
has a canvas in its slot `live`, and is told when to begin by `play`.

| Attribute | Takes | At first | What it does |
| --- | --- | --- | --- |
| `label` | words |  | What a person reads, and its name for a screen reader. |
| `name` | words |  | What a form sends it under. |
| `value` | words |  | The one that is chosen. With `many` they are parted by commas. |
| `size` | a number | `120` | How wide a tile is, in points. |
| `most` | a number | `0` | As many as stand beside each other at the most: they grow with the room and take the next line. 0 for as many as fit. |
| `many` | yes or no |  | Several can be chosen. |
| `adds` | yes or no |  | With `many`: each press adds one or takes it away, for things that go together. |
| `view` | `grid`, `list`, `row` | `grid` | In rows, as lines, or one row that scrolls. |
| `show-size` | yes or no |  | Has a slider for the size. |
| `ratio` | words | `16/9` | How wide to how high the pictures are. |
| `stars` | yes or no |  | Each has a star. |
| `busy` | yes, or the words for it |  | It works on something. A text says what: `busy="Reading the disk"`. |
| `arrows-choose` | yes or no |  | The arrows choose too. Without it they only go there, and Space chooses. |
| `controlled` | yes or no |  | The app sets it: a press tells `beforechange` and changes nothing. |
| `disabled` | yes or no |  | It is off. |
| `why` | words |  | Why it is off. It is then still reached by Tab, and says so. A knob, a fader, a slider and a mixer strip show it in the place of their number where it fits, so keep it to a few words. |

| Property | Type | What it holds |
| --- | --- | --- |
| `all` | `ProTile[]` | Every tile in it. Only to read. |
| `shown` | `ProTile[]` | Those that a search or a fold leaves. Only to read. |
| `chosen` | `string[]` | The values of the chosen ones. Only to read. |
| `columns` | `number` | How many stand beside each other now. Only to read. |

| Method | What it does |
| --- | --- |
| `pick(values: string[]): void` | Chooses these, as a person does. |
| `restore(value: string): void` | Puts back what a `change` told, and tells `input` only. |

| Event | `detail` | When |
| --- | --- | --- |
| `refused` | `{ why: string }` | It is off and was pressed. `why` is the reason, if it has one. |
| `beforechange` | `{ from: string; to: string }` | Before it changes. `preventDefault()` keeps it as it is. |
| `input` | `{ value: string }` | As it changes. |
| `change` | `{ from: string; to: string }` | Once, when it is done. |
| `use` | `{ value: string }` | One was pressed twice, or Enter was. |
| `size` | `{ value: number }` | The slider of `show-size` was let go of. |
| `fold` | `{ open: boolean; value: string }` | A heading in it was folded. |

| Slot | What stands there |
| --- | --- |
| none | A `pro-tile` for each, and a `pro-list-head` before those that fold. |
| `empty` | What is said while there are none. |
| `none` | What is said when a search finds none. |
| `busy` | What is said while they are being read. |

| With a mouse and keys | What happens |
| --- | --- |
| Click | Chooses it |
| Double-click | Uses it |
| ⇧ click | Up to there, where several may be |
| ⌘ click | One more or less |
| Point | Plays it |
| **With a finger** |  |
| Tap | Chooses it |
| Double-tap | Uses it |

## pro-swatch

A colour to choose.

```html
<pro-group label="Colour" one>
  <pro-swatch value="#e63946" label="Red" on></pro-swatch>
  <pro-swatch value="#457b9d" label="Blue"></pro-swatch>
</pro-group>
```

| Attribute | Takes | At first | What it does |
| --- | --- | --- | --- |
| `value` | words |  | The colour, as CSS writes it. |
| `label` | words |  | What a person reads, and its name for a screen reader. |
| `on` | yes or no |  | It is switched on. |
| `disabled` | yes or no |  | It is off. |
| `why` | words |  | Why it is off. It is then still reached by Tab, and says so. A knob, a fader, a slider and a mixer strip show it in the place of their number where it fits, so keep it to a few words. |
| `controlled` | yes or no |  | The app sets it: a press tells `beforechange` and changes nothing. |

| Method | What it does |
| --- | --- |
| `restore(value: boolean \| null): void` | Puts back what a `change` told, and tells `input` only. |

| Event | `detail` | When |
| --- | --- | --- |
| `beforechange` | `{ from: boolean; to: boolean }` | Before it changes. `preventDefault()` keeps it as it is. |
| `input` | `{ value: boolean \| null }` | As it changes. |
| `change` | `{ from: boolean \| null; to: boolean \| null }` | Once, when it is done. `null` is mixed. |
| `refused` | `{ why: string }` | It is off and was pressed. `why` is the reason, if it has one. |

| With a mouse and keys | What happens |
| --- | --- |
| Click | Chooses it |
| **With a finger** |  |
| Tap | Chooses it |

## pro-colour

A colour, typed, chosen or taken from the screen.

```html
<pro-colour label="Title" value="#e63946" against="#101418"></pro-colour>
```

Taking a colour from the screen is there only where the browser can do it, which Safari cannot.

| Attribute | Takes | At first | What it does |
| --- | --- | --- | --- |
| `label` | words |  | What a person reads, and its name for a screen reader. |
| `name` | words |  | What a form sends it under. |
| `value` | words | `#7fd0bd` | The colour as `#rrggbb`, or with `palette` 1 to 8. It also reads `rgb()`, `hsl()` and names. |
| `called` | words |  | The one of `names` it was given by, for an app that keeps the name. It stands in the field in place of the number. |
| `alpha` | yes or no |  | How much shows through it can be set too. |
| `names` | words |  | Colours of the app by their names: `Accent:#e63946,Ink:#1d3557`. One can be typed by its name. |
| `kept` | yes or no |  | Shows the last eight that were chosen. |
| `palette` | yes or no |  | Only the eight of the scheme, by their number. |
| `none` | yes or no |  | It can be no colour. With `palette` that is the one of the lane. |
| `against` | words |  | Another colour. It says how well the two are read on each other. |
| `default` | words |  | Where a double click puts it back. |
| `inherited` | words |  | Where the value comes from until one is set here, such as `From the project`. |
| `own` | yes or no |  | With `inherited`: a value was set here. |
| `keyframe` | `none`, `between`, `here` |  | Shows the diamond of a value that may move in time: there are none, it is between two, or it is on one. |
| `keyframe-ends` | `first`, `last`, `both` |  | It is on the first or the last one, so that arrow is off. |
| `keyframe-clear` | yes or no |  | Adds a button that takes all keyframes away. |
| `disabled` | yes or no |  | It is off. |
| `why` | words |  | Why it is off. It is then still reached by Tab, and says so. A knob, a fader, a slider and a mixer strip show it in the place of their number where it fits, so keep it to a few words. |
| `bare` | yes or no |  | Without its label, which is still its name. |
| `mixed` | yes or no |  | It stands for several things that differ. |

| Property | Type | What it holds |
| --- | --- | --- |
| `shown` | `string` | The colour as it is drawn now. Only to read. |

| Method | What it does |
| --- | --- |
| `restore(value: string \| null): void` | Puts back what a `change` told, and tells `input` only. |
| `reset(): void` | Puts it back to its `default`. |

| Event | `detail` | When |
| --- | --- | --- |
| `grab` | `{ value: unknown }` | A hand takes it. |
| `release` | `{ value: unknown; changed: boolean }` | The hand lets go. `changed` says whether it did anything. |
| `refused` | `{ why: string }` | It is off and was pressed. `why` is the reason, if it has one. |
| `input` | `{ value: string \| null; called: string }` | As it changes. |
| `change` | `{ from: string \| null; to: string \| null }` | Once, when it is done. |
| `keyframe` | `{ do: 'add' \| 'remove' \| 'previous' \| 'next' \| 'clear' }` | The diamond, an arrow beside it or the cross was pressed. The app does it. |

| With a mouse and keys | What happens |
| --- | --- |
| Click the colour | Opens the square |
| Drag | Changes it |
| ⇧ drag | Finer |
| Esc | Puts it back |
| Double-click the name | Back to the default |
| **With a finger** |  |
| Tap the colour | Opens the square |
| Drag | Changes it |

## pro-picker

Finds one of many by its name.

```html
<pro-picker label="Device" placeholder="Find a device">
  <pro-button slot="open">Add</pro-button>
  <pro-item value="eq" group="Tone">Equalizer</pro-item>
  <pro-item value="echo" group="Space">Echo</pro-item>
</pro-picker>
```

- It draws the lines that are in view, so `items` may be five thousand.
- For the commands of an app use `pro-palette`, and for a short list `pro-select`.

| Attribute | Takes | At first | What it does |
| --- | --- | --- | --- |
| `label` | words |  | What a person reads, and its name for a screen reader. |
| `placeholder` | words | `Search` | What stands in it while it is empty. |
| `value` | words |  | The one that is chosen. |
| `open` | yes or no |  | It is unfolded, or shown. |
| `for` | words |  | The id of the button that opens it. |
| `verb` | words | `Use` | What Enter does with a line, said at its foot. |
| `drag` | words |  | Its lines can be carried out, as this kind. |
| `wide` | yes or no |  | Wider, for what has a detail. |
| `inline` | yes or no |  | Stands in the page and does not open. |
| `stars` | yes or no |  | Each line has a star. |
| `listens` | yes or no |  | Each line has a button that plays it: `aim` says so with `listen`. |
| `keep-all` | yes or no |  | Keeps its groups while it finds. |
| `first` | yes or no |  | Its first line is lit as it opens where none is chosen, so Enter takes it. |
| `busy` | yes, or the words for it |  | It works on something. A text says what: `busy="Reading the disk"`. |

| Property | Type | What it holds |
| --- | --- | --- |
| `items` | `Choice[]` | What it finds in, where no `pro-item` stands in it. It may be thousands. |
| `more` | `{ count?: number; label?: string } \| null` | What the app left out, offered in a last line. |

| Method | What it does |
| --- | --- |
| `show(at?: Element \| null): void` | Opens beside its button, or beside this. |
| `close(value?: string \| null, how?: How): void` | Closes it. |
| `clear(): boolean` | Empties the field. False when nothing was searched. |

| Event | `detail` | When |
| --- | --- | --- |
| `aim` | `{ value: string; listen?: boolean }` | A line is lit, or with `listen` its button was pressed. |
| `pick` | `{ value: string; stay: boolean; item: Choice \| ProItem }` | A line was taken. With `stay` the picker stays open. |
| `star` | `{ value: string; on: boolean }` | A star was pressed. |
| `more` | `{ count: number \| null }` | The last line was taken: show the rest. |
| `remove` | `{ value: string }` | The cross of a line was pressed. The app takes it away. |
| `tool` | `{ value: string; tool: string }` | A tool of a line was pressed. |
| `refused` | `{ why: string; value?: string }` | It is off and was pressed. `why` is the reason, if it has one. |
| `closed` | `{ how: How; value: string \| null }` | It has closed. This does not bubble. |

| Slot | What stands there |
| --- | --- |
| `open` | The button that opens it. |
| `filters` | Controls between the field and the lines. |
| `detail` | More of the line that is lit, beside the list. |
| `empty` | What is said while there is nothing in it. |
| `none` | What is said when nothing fits. |
| none | A `pro-item` for each line. |

| With a mouse and keys | What happens |
| --- | --- |
| Type | Finds |
| Click | Chooses and closes |
| ⇧ click | Chooses and stays |
| ← → | Folds a group |
| Space | Listens, before anything is typed (not always there) |
| * | Stars it, before anything is typed (not always there) |
| Drag a line | Carries it out (not always there) |
| → | Into what stands beside the list |
| **With a finger** |  |
| Tap | Chooses it |
| Hold, then drag | Carries it out (not always there) |
