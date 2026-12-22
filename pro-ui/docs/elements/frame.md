# Frame

<!-- Written by pages.mjs from the elements, from api.mjs and from docs/notes. Change it there, and run the build. -->

What an app stands in, and how it speaks to a person. The help is in it too.

`import 'pro-ui/frame'`, or `dist/parts/frame.js`. [What the tables say](README.md), and [what every element has](core.md#every-element).

[`pro-meter`](#pro-meter) · [`pro-state`](#pro-state) · [`pro-badge`](#pro-badge) · [`pro-keycap`](#pro-keycap) · [`pro-empty`](#pro-empty) · [`pro-value`](#pro-value) · [`pro-progress`](#pro-progress) · [`pro-jobs`](#pro-jobs) · [`pro-dialog`](#pro-dialog) · [`pro-popover`](#pro-popover) · [`pro-ask`](#pro-ask) · [`pro-drawer`](#pro-drawer) · [`pro-split`](#pro-split) · [`pro-tabs`](#pro-tabs) · [`pro-line`](#pro-line) · [`pro-list-head`](#pro-list-head) · [`pro-list`](#pro-list) · [`pro-panel`](#pro-panel) · [`pro-row`](#pro-row) · [`pro-pages`](#pro-pages) · [`pro-palette`](#pro-palette) · [`pro-bar`](#pro-bar) · [`pro-trail`](#pro-trail) · [`pro-notice`](#pro-notice) · [`pro-toasts`](#pro-toasts) · [`pro-info`](#pro-info) · [`pro-hints`](#pro-hints) · [`pro-help`](#pro-help) · [`pro-undo`](#pro-undo) · [`pro-history`](#pro-history) · [`pro-keys-sheet`](#pro-keys-sheet) · [`pro-entry`](#pro-entry) · [`pro-log`](#pro-log) · [`pro-drop`](#pro-drop) · [`pro-file`](#pro-file)

The help of the page comes with this part, and so do the tips: resting on a control says its name
and its key. [The help](../help.md) says what an app writes for it.

## pro-meter

How loud it is now, with the highest it was. The light at its end stays lit once it went over.

```html
<pro-meter label="Voice" level="-14" right="-16" readout style="height: 160px"></pro-meter>
```

`set({ level, rms, right })` is made for every frame. The highest stays until a person presses it, or
`clear()` is called.

| Attribute | Takes | At first | What it does |
| --- | --- | --- | --- |
| `label` | words | `Level` | What a person reads, and its name for a screen reader. |
| `level` | a number | no end | The loudest now. A gauge in percent has it from 0 to 100. |
| `rms` | a number |  | The average, drawn inside the peak. |
| `right` | a number |  | The second channel. |
| `right-rms` | a number |  | The average of the second channel. |
| `min` | a number | `-60` | The lower end of its scale. |
| `max` | a number | `6` | The upper end of its scale. |
| `warn` | a number | `-12` | From here on it is yellow. |
| `hot` | a number | `-3` | From here on it is red. |
| `taper` | `db`, `linear` | `db` | How the scale lies along the way. |
| `unit` | `dB`, `LUFS`, `%` | `dB` | What it measures. |
| `marks` | words |  | The numbers of its scale, such as `0 -12 -24`. As many as have room are drawn. |
| `look` | `smooth`, `segments` | `smooth` | One bar, or one of small pieces. |
| `hold` | a number | `2000` | How long the peak stays, in thousandths of a second. |
| `fall` | a number | `24` | How fast it falls, in dB a second. |
| `readout` | yes or no |  | Writes the highest it was. A press clears it. |
| `from` | `bottom`, `top` | `bottom` | Where the bar begins. |
| `reduction` | a number |  | How much a compressor takes away, in dB. |
| `target` | a number | `-14` | With `unit="LUFS"`: how loud it should be. |
| `loudness` | a number |  | How loud it is over the last seconds, in LUFS. |
| `integrated` | a number |  | How loud it was over all of it, in LUFS. |
| `true-peak` | a number |  | The highest between the samples, with a bar of its own. |
| `thin` | yes or no |  | A few points wide, with no numbers. |
| `flat` | yes or no |  | It lies. |
| `size` | a number | `8` | How wide a bar is. |
| `rest` | words |  | What it says while there is nothing to hear. |

| Method | What it does |
| --- | --- |
| `set(levels: Partial<Levels>): void` | New levels. It is made to be called in every frame. |
| `clear(): void` | Forgets the highest, and puts the light out. |
| `fault(ms?: number, what?: string): void` | Something broke up: it is striped for so long, and says it once. |

| Event | `detail` | When |
| --- | --- | --- |
| `over` | `{ value: number }` | It went over for the first time since it was cleared. |
| `clear` | none | A person cleared it. |

| With a mouse and keys | What happens |
| --- | --- |
| Rest on a bar | Its name and its value |
| Click | Clears the peak and the over light |
| ⌥ click | Clears every meter |
| **With a finger** |  |
| Hold a bar | Its name and its value |
| Tap | Clears the peak and the over light |

## pro-state

What state a thing is in, by a shape, a colour and a word.

```html
<pro-state is="failed" look="word"></pro-state>
```

It says its state, or its `label`, to a screen reader as well. The `aria-label` that a page writes on it
stays, for a name that is not drawn.

| Attribute | Takes | At first | What it does |
| --- | --- | --- | --- |
| `is` | `off`, `on`, `hidden`, `busy`, `waiting`, `done`, `failed`, `warning`, `missing`, `unknown`, `live`, `recording`, `playing`, `stopped`, `paused`, `changed`, `new`, `proposed`, `locked`, `linked`, `automated` or another | `off` | How it stands. `working` and `running` are `busy`, `good` is `done`, `error` is `failed`, and any other word says itself. |
| `label` | words |  | Words of your own for it. |
| `look` | `dot`, `pill`, `word` | `dot` | A small shape, a frame with the shape and the word, or the word alone in its colour. |
| `by` | `person`, `agent`, `outside` |  | Who did it. |
| `spoken` | yes or no |  | A change of it is read out. |

| With a mouse and keys | What happens |
| --- | --- |
| Read it | A shape for each state |
| **With a finger** |  |
| Read it | A shape for each state |

## pro-badge

How many there are of something, or that there is something new.

```html
<pro-badge count="3" at="corner" label="{n} new">
  <pro-button icon="comment" label="Messages"></pro-button>
</pro-badge>
```

| Attribute | Takes | At first | What it does |
| --- | --- | --- | --- |
| `count` | a number or words | `0` | How many, or a few letters. |
| `most` | a number | `99` | A higher count is written as this and a plus. |
| `tone` | `neutral`, `alert` |  | Its colour. |
| `dot` | yes or no |  | A dot in place of the number. |
| `label` | words |  | What it counts, for a screen reader: `{n} new`. |
| `zero` | yes or no |  | It is there at 0 too. |
| `at` | `corner` |  | It hangs at the corner of what stands in it. |

| Slot | What stands there |
| --- | --- |
| none | What it hangs at. |

| With a mouse and keys | What happens |
| --- | --- |
| Read it | How many |
| **With a finger** |  |
| Read it | How many |

## pro-keycap

A key or keys, as they are on the keyboard.

```html
<pro-keycap keys="mod+shift+d"></pro-keycap>
```

| Attribute | Takes | At first | What it does |
| --- | --- | --- | --- |
| `keys` | words |  | Which keys. They are drawn as this machine writes them. |
| `lights` | yes or no |  | It lights while the key is held. |
| `apart` | yes or no |  | A cap for each key, also on a Mac. |
| `always` | yes or no |  | It is there under a finger too, where keys are left out. |

| With a mouse and keys | What happens |
| --- | --- |
| Press the keys | They do what it stands beside |
| **With a finger** |  |
| Press the keys | They do what it stands beside |

## pro-empty

Nothing is here yet, and what to do about it.

```html
<pro-empty heading="No clips yet" icon="film">
  Drop a video here.
  <pro-button slot="action" kind="first">Choose a file</pro-button>
</pro-empty>
```

| Attribute | Takes | At first | What it does |
| --- | --- | --- | --- |
| `heading` | words |  | What stands at the head of it. |
| `icon` | words |  | A drawing, by its name: `iconNames()` lists them. |
| `kind` | `nothing`, `offer`, `gone` | `nothing` | Nothing is there yet, something can be done here, or what was there is gone. |
| `accepts` | words |  | What can be put down here: kinds of your own such as `sound`, or files such as `file:audio/*`. |

| Event | `detail` | When |
| --- | --- | --- |
| `place` | `Carried` | With `accepts`: something was put down here. |

| Slot | What stands there |
| --- | --- |
| none | A sentence on what to do. |
| `action` | The button that does it. |

| With a mouse and keys | What happens |
| --- | --- |
| Click the button | Puts the first one here |
| Drop | Where the edge is dashed |
| **With a finger** |  |
| Tap the button | Puts the first one here |

## pro-value

A number to read. It is measured, not set.

```html
<pro-value label="Loudness" value="-14.2" unit="LUFS" note="target −14"></pro-value>
```

| Attribute | Takes | At first | What it does |
| --- | --- | --- | --- |
| `label` | words |  | What a person reads, and its name for a screen reader. |
| `value` | words |  | What was measured. Empty is not known. |
| `unit` | words |  | What stands behind the number. |
| `of` | words |  | What it is a part of: `3 / 12`. |
| `note` | words |  | A few words under it. |
| `tone` | `good`, `warn`, `danger` |  | Its colour. |
| `trend` | `up`, `down` |  | Which way it goes. |
| `flat` | yes or no |  | The label stands before it, and those under each other line up by their point. |
| `copy` | yes or no |  | A press copies it. |
| `level` | a number |  | A bar under it, from 0 to 1. |
| `busy` | yes, or the words for it |  | It is being worked out. A text says so in words of your own. |

| Method | What it does |
| --- | --- |
| `set(value: number \| string): void` | A new value. It is made to be called in every frame. |

| With a mouse and keys | What happens |
| --- | --- |
| Press | Copies it, where it can be copied |
| **With a finger** |  |
| Tap | Copies it, where it can be copied |

## pro-progress

How far a job is, how long it still takes, and whether it went well.

```html
<pro-progress label="Export" value="40" left="75"></pro-progress>
```

How far it is follows its name on one line, and what stops it stands at the end of the bar.
`left="auto"` works out how long it still takes from its own pace. With `stop=""` it has no button of
its own, and what stands in `action` is in the place of that while the job runs. It says that a job
has started only of one that has not come any way yet.

| Attribute | Takes | At first | What it does |
| --- | --- | --- | --- |
| `label` | words |  | What a person reads, and its name for a screen reader. |
| `value` | a number |  | How far it is, 0 to 100. Without it nobody knows. |
| `left` | words |  | How many seconds it still takes, or `auto` to work that out from its pace. |
| `stop` | words | `Cancel` | The words of its button, empty for none. |
| `state` | `waiting`, `running`, `done`, `failed`, `stopped` | `running` | How it stands. |
| `done` | words | `Done` | What it says once it is done. |
| `why` | words |  | What went wrong. |
| `note` | words |  | What it is at now. |
| `since` | a number |  | When it began, as `Date.now()` has it. |
| `bare` | yes or no |  | Only the line. |
| `big` | yes or no |  | Larger, for a page of its own. |
| `under` | yes or no |  | How far it is stands under its line, for a narrow place where its name needs the room. |

| Property | Type | What it holds |
| --- | --- | --- |
| `percent` | `number \| null` | How far it is, in whole percent. Only to read. |
| `remains` | `string` | What is left, in words. Only to read. |

| Event | `detail` | When |
| --- | --- | --- |
| `stop` | none | Its button was pressed. The app stops it. |

| Slot | What stands there |
| --- | --- |
| `action` | What can be done once it is done or has failed. |

| With a mouse and keys | What happens |
| --- | --- |
| Click the button | Stops it (not always there) |
| **With a finger** |  |
| Tap the button | Stops it (not always there) |

## pro-jobs

The jobs that run behind the work, and how they went.

```html
<pro-jobs label="Jobs" open>
  <pro-progress label="Export" value="40"></pro-progress>
  <pro-progress label="Upload" state="waiting"></pro-progress>
</pro-jobs>
```

| Attribute | Takes | At first | What it does |
| --- | --- | --- | --- |
| `label` | words | `Jobs` | What a person reads, and its name for a screen reader. |
| `open` | yes or no |  | It stands as a list, for a pane. Without it, it is one ring with a list behind it. |
| `as-bar` | yes or no |  | Shows the first of them by its name, for a line at the foot. |
| `linger` | a number | `8000` | How long one that is done stays, in thousandths of a second. |

| Property | Type | What it holds |
| --- | --- | --- |
| `jobs` | `ProProgress[]` | The jobs in it. Only to read. |

| Event | `detail` | When |
| --- | --- | --- |
| `stop` | none | From the one that shall stop: ask `e.target`. |
| `remove` | `{ items: string[] }` | One that is done has left the list. |

| Slot | What stands there |
| --- | --- |
| none | A `pro-progress` for each. |

| With a mouse and keys | What happens |
| --- | --- |
| Click | Shows them all |
| **With a finger** |  |
| Tap | Shows them all |

## pro-dialog

A window over the work that asks for something, and gives the work back when it is closed.

```html
<pro-dialog id="rename" heading="Rename the project">
  <pro-text label="Name" value="First cut"></pro-text>
  <pro-button slot="foot" data-pro-close>Cancel</pro-button>
  <pro-button slot="foot" kind="first" data-pro-close="save">Rename</pro-button>
</pro-dialog>
<pro-button data-pro-opens="rename">Rename…</pro-button>
```

```js
if (await ProDialog.ask({ heading: 'Throw away the take?', yes: 'Throw away', danger: true })) take.remove();
const answer = await ProDialog.ask({ heading: 'Keep the changes?', yes: 'Keep', other: 'Do not keep' }); // 'yes', 'other' or 'no'
```

- `beforeclose` can be refused. With `changed` a press beside it does nothing, so that nothing is
  lost by it. One that closes a menu or a list of it closes that alone.
- The focus goes to what is marked to have it by `autofocus`, or to the first thing that is typed or
  chosen, or to its first button. A dialog that is marked so itself has it, and takes no key but its own from the app. It goes back to what opened it. From one that leaves the work to be used, it
  goes back only where it was still inside.
- A dialog that was opened from it, such as a question, closes when it does.
- It stands in the middle of the window less what `--pro-safe-right` and its three neighbours leave
  free. Set on the dialog itself, as `style="--pro-safe-right: 320px"`, they keep it off a dock that
  stays in sight.
- From the first key or press in it, it grows downwards and its head stays where it was. It goes up
  only once there is no room left under it.
- What Tab leads to is scrolled to whole. With a margin for the scroll on a field, as
  `style="scroll-margin-top: 40px"`, its name over it comes in sight as well.
- What stands in it hears Escape before it does, also where an app listens at its root. One that has
  a use for the key stops it or prevents it, and the dialog stays.
- It goes from over the work to beside it, and back, when its `kind` changes while it is open.
- Once it is as high as the window, what stands in it keeps its height and scrolls by, a field of
  many lines too.
- `::part(box)`, `::part(body)` and `::part(foot)` are its window, what scrolls in it, and its foot,
  for a page that lays them out itself.

An open dialog makes all the rest of the page deaf and lies over it. What an app keeps over
everything, such as its own help card and its messages, it gives to `keepOver(el, { home })` of
`pro-ui/frame`: the element then stands in the dialog that is open, or in `home()` while none is, on
top of any menu that did not open from it, and a press on it closes nothing. The function that comes back takes it off the page.
It is a `popover` then, which the browser puts in the middle with an edge around it: `margin: 0` and
`border: 0` leave it where your own style has it.

| Attribute | Takes | At first | What it does |
| --- | --- | --- | --- |
| `heading` | words |  | Its title. |
| `note` | words |  | A few words after the title. |
| `open` | yes or no |  | It is unfolded, or shown. |
| `size` | `small`, `medium`, `large`, `full` | `medium` | How large it is. |
| `width` | words |  | How wide it is, in place of `size`: a number in points, or a length such as `60vw`. It is never wider than the window. |
| `kind` | `sheet`, `question`, `side`, `beside` | `sheet` | A window over the work, a question that is answered by its buttons, a panel at the side, or a window beside the work: that can still be used, and Escape closes the window only from inside. |
| `modal` | yes or no |  | With `kind="side"` or `"beside"`: the work behind it waits. |
| `busy` | yes, or the words for it |  | It works on what was asked, and does not close. |
| `changed` | yes or no |  | Something in it is not kept yet: a press beside it does not close it. |
| `hides-close` | yes or no |  | Leaves out its cross, where a button in its foot is the way out. |

| Property | Type | What it holds |
| --- | --- | --- |
| `isModal` | `boolean` | Whether the work behind it waits. Only to read. |

| Method | What it does |
| --- | --- |
| `show(opener?: Element \| null): void` | Opens it. The focus goes back to `opener` afterwards. |
| `close(value?: string \| null, how?: How): void` | Closes it, without asking. |
| `ask(how: How, value?: string \| null, sure?: boolean): void` | Closes it if nobody says no at `beforeclose`. |
| `static ask(what: Question): Promise<boolean>` | Asks a question and gives the answer: `if (await ProDialog.ask({ heading: "Delete 3 clips?", yes: "Delete", danger: true })) …`. |
| `static ask(what: Question & { other: string }): Promise<'yes' \| 'other' \| 'no'>` | With a third way out the answer is a word. |

| Event | `detail` | When |
| --- | --- | --- |
| `beforeclose` | `{ how: How; value: string \| null }` | It is about to close. `preventDefault()` keeps it open. |
| `closed` | `{ how: How; value: string \| null }` | It has closed. This does not bubble. |

| Slot | What stands there |
| --- | --- |
| none | What it asks for. |
| `foot` | Its buttons. One with `data-pro-close="save"` closes it with that value. |
| `state` | At the right of its head. |
| `over` | What `keepOver` puts there. |

| With a mouse and keys | What happens |
| --- | --- |
| Esc | Closes it |
| Click outside | Closes it, when nothing was changed (not always there) |
| Drag its edge | Sizes it, at a side |
| **With a finger** |  |
| Tap outside | Closes it, when nothing was changed (not always there) |
| Swipe its head | Puts it away, at a side |

## pro-popover

A few more settings, beside the control they belong to.

```html
<pro-popover heading="Shadow">
  <pro-button slot="open">Shadow</pro-button>
  <pro-slider label="Blur" value="12"></pro-slider>
</pro-popover>
```

- With `controlled` the app opens it, by `show(button)`, and takes it away. A press on that button then closes nothing by
  itself, so the app's own press on it may do both. A press anywhere else, Escape, and Tab past the
  last thing in it close it and tell `closed`, as ever.
- The focus goes to the first thing in it, and back to what opened it.
- Without a `heading` it has no head, and `label` is what a screen reader calls it.
- `::part(body)` is what scrolls in it, for a page whose rows are as wide as it is.

| Attribute | Takes | At first | What it does |
| --- | --- | --- | --- |
| `for` | words |  | The id of what it stands beside, where nothing is in its slot `open`. |
| `side` | `below`, `above`, `left`, `right` | `below` | Where it opens. |
| `align` | `start`, `middle`, `end` | `start` | Which edges stand on one line. |
| `heading` | words |  | What stands at the head of it. |
| `label` | words |  | What a screen reader calls it, where it has no head. |
| `open` | yes or no |  | It is unfolded, or shown. |
| `arrow` | yes or no |  | A small triangle points at what it belongs to. |
| `pin` | yes or no |  | It can be pinned: then it stays, and is moved by its head. |
| `controlled` | yes or no |  | The app opens and closes it, and a press on what it stands beside is the app’s to answer. |

| Property | Type | What it holds |
| --- | --- | --- |
| `anchor` | `Element \| null` | What it stands beside. Only to read. |

| Method | What it does |
| --- | --- |
| `show(at?: Element \| { x: number; y: number } \| null): void` | Opens it. |
| `close(): void` | Closes it. |
| `toggle(): void` | Opens or closes it. |

| Event | `detail` | When |
| --- | --- | --- |
| `closed` | `{ how: How; value: string \| null }` | It has closed. This does not bubble. |

| Slot | What stands there |
| --- | --- |
| `open` | The button that opens it. |
| none | What stands in it. |

| With a mouse and keys | What happens |
| --- | --- |
| Click | Opens it |
| Esc | Closes it |
| Click the pin | Keeps it open, and then its head is dragged (not always there) |
| **With a finger** |  |
| Tap | Opens it |
| Tap outside | Closes it |

## pro-ask

Asks before it does what cannot be taken back.

```html
<pro-ask text="Delete this take?" yes="Delete" danger>
  <pro-button kind="danger">Delete</pro-button>
</pro-ask>
```

It stands around a button and asks in its place. `check(text)` gives what is wrong with a name, at
once or later, and `answer` comes when it was answered.

| Attribute | Takes | At first | What it does |
| --- | --- | --- | --- |
| `text` | words | `Are you sure?` | The question. |
| `yes` | words | `Delete` | The word that does it. |
| `no` | words | `Keep` | The word that does not. |
| `danger` | yes or no |  | It destroys something. |
| `field` | words |  | Asks for something written, by this name. |
| `value` | words |  | With `field`: what stands in it. |

| Property | Type | What it holds |
| --- | --- | --- |
| `check` | `((text: string) => string \| null \| undefined \| void \| Promise<string \| null \| undefined \| void>) \| null \| undefined` | With `field`: says why a text will not do, at once or later, or nothing. |
| `asking` | `boolean \| undefined` | The question is there now. |

| Method | What it does |
| --- | --- |
| `ask(): void` | Asks, as a press on what stands in it. |
| `answer(yes: boolean): Promise<void>` | Answers, as a press on one of its two. |

| Event | `detail` | When |
| --- | --- | --- |
| `answer` | `{ yes: boolean; value?: string }` | It was answered. |

| Slot | What stands there |
| --- | --- |
| none | The button that asks first. |

| With a mouse and keys | What happens |
| --- | --- |
| Click the word | Does it |
| Enter | Keeps what is written |
| Esc | Leaves it |
| **With a finger** |  |
| Tap the word | Does it |

## pro-drawer

A panel beside the work. In a narrow window it comes over it.

```html
<pro-drawer id="adjust" label="Adjust">
  <pro-slider label="Warmth"></pro-slider>
</pro-drawer>
<pro-button data-pro-opens="adjust">Adjust</pro-button>
```

In a wide window it stands beside the work. In a narrow one it comes from below, and is dragged
taller or flicked away by its head. In a `pro-split` with `fold-under` the two go together.

A pane in it, such as `pro-tabs` or `pro-panel`, has its whole width. Controls that stand in it by
themselves have room at its sides, and stand under each other from its top.

With tabs in it, `label-page="{page} settings"` calls it by the page that is shown, and
`for="time stage"` names where a person chooses. The button that opens it then says what it opens at
that moment, such as Camera settings while a clip of the lane Camera is chosen. Where no page has the
name of what is chosen, it opens at the one that `label` says.

| Attribute | Takes | At first | What it does |
| --- | --- | --- | --- |
| `label` | words |  | What stands at its head. |
| `label-page` | words |  | What it is called by the page of its tabs that is shown, as `{page} settings`. The button that opens it says the page it opens at. |
| `for` | words |  | The ids of what is chosen in, parted by spaces: over the work it opens at the page that has the name of what was chosen last. |
| `open` | yes or no |  | It is unfolded, or shown. |
| `below` | a number | `900` | In a window narrower than this it comes over the work. |
| `side` | `right`, `left` | `right` | At which side it stands. |
| `stops` | words | `46 90` | How tall it comes to rest from below, in percent of the window. |

| Method | What it does |
| --- | --- |
| `show(): void` | Opens it. |
| `close(value?: string \| null, how?: How): void` | Closes it. |

| Event | `detail` | When |
| --- | --- | --- |
| `closed` | `{ how: How; value: string \| null }` | It has closed. This does not bubble. |

| Slot | What stands there |
| --- | --- |
| none | What stands in it. |

| With a mouse and keys | What happens |
| --- | --- |
| Drag its head | Taller, lower or away (not always there) |
| Drag its head | Puts it away (not always there) |
| Esc | Puts it away (not always there) |
| **With a finger** |  |
| Drag its head | Taller, lower or away (not always there) |
| Tap its head | The next height (not always there) |
| Drag its head | Puts it away (not always there) |

## pro-split

The line between two parts of the window.

```html
<pro-split size="30" folds="a" style="height: 200px">
  <div slot="a">Media</div>
  <div slot="b">Preview</div>
</pro-split>
```

Delete puts the line back, also where a double click puts a pane away.
`alone('b')` leaves one pane, through splits in splits, and `back()` puts all as it was.

| Attribute | Takes | At first | What it does |
| --- | --- | --- | --- |
| `size` | a number | `50` | How large the first pane is, in `unit`. |
| `finger-size` | a number |  | How large it is at first where a finger works, in `unit`. |
| `min` | a number | `80` | The least that each pane may be, in points. |
| `min-a` | a number |  | The least of the first pane. |
| `min-b` | a number |  | The least of the second pane. |
| `max` | a number |  | The most of the pane that has the size, in points. |
| `step` | a number | `0` | How far an arrow goes. At 0 it is ten points. |
| `down` | yes or no |  | One pane stands under the other. |
| `unit` | `%`, `px` | `%` | What `size` is counted in. |
| `from-end` | yes or no |  | The size is that of the second pane. |
| `label` | words | `Pane size` | What the line between them is called. |
| `fold-under` | a number | `0` | In a window narrower than this the pane with the size leaves the row, and its `pro-drawer` comes over the other one. |
| `folds` | `a`, `b` |  | This pane can be put away. |
| `folded` | `a`, `b` |  | This pane is away. |
| `snaps` | words |  | Where the line takes hold, in points or percent: `240 50%`. |
| `keep` | words |  | Remembers how it was left, in this browser, under this name. |

| Method | What it does |
| --- | --- |
| `set(size: number): void` | A new size, and tells `input`. |
| `alone(pane: "a" \| "b" \| Element): void` | One pane has the window, however many splits it stands in. |
| `back(): void` | Puts all as it was before `alone()`. |
| `restore(value: number): void` | Puts back what a `change` told, and tells `input` only. |

| Event | `detail` | When |
| --- | --- | --- |
| `grab` | `{ value: unknown }` | A hand takes it. |
| `release` | `{ value: unknown; changed: boolean }` | The hand lets go. `changed` says whether it did anything. |
| `input` | `{ value: number }` | As it changes. |
| `change` | `{ from: number; to: number }` | Once, when it is done. |
| `fold` | `{ open: boolean; value: 'a' \| 'b'; alone?: boolean }` | A pane went away or came back. `alone` when `alone()` did it. |

| Slot | What stands there |
| --- | --- |
| `a` | The first pane. |
| `b` | The second pane. |

| With a mouse and keys | What happens |
| --- | --- |
| Drag the line | Sizes both sides |
| Double-click | Puts it back, or a pane away |
| ⌘ | No snapping |
| **With a finger** |  |
| Drag the line | Sizes both sides |
| Double-tap | Puts it back |

## pro-tabs

Several panes in one place. The chosen one is underlined.

```html
<pro-tabs value="mix" label="Panes">
  <div tab="mix" data-label="Mix" data-icon="sound">The mix</div>
  <div tab="look" data-label="Look" data-count="2">The look</div>
</pro-tabs>
```

A page fills the height by itself and scrolls in itself. Its element says all that its tab needs:
`tab`, and the `data-` words below.

With a `data-icon` or an `<svg slot="icon-cut">` for each tab, `named="chosen"` keeps the words of the
chosen one beside its sign. The rest have their names in the tip and for a screen reader. Where
room runs out the signs stand nearer to each other, then those words are cut, then they go: a sign
never leaves. `data-count` and `data-dot` stay on each.

With `alone` it is the bar and no more. Each tab is an empty element then, `<i tab="mix"
data-label="Mix">`, and the app shows what belongs to it elsewhere. With `controlled` a press tells
`beforechange` and the bar waits for the app to set `value`, which may be `""`: then none is chosen.
Every other `data-` word on a page's element stands on its tab as well, so an app that asks what was
pressed finds its own word there.

| Attribute | Takes | At first | What it does |
| --- | --- | --- | --- |
| `value` | words |  | The page that is shown. |
| `label` | words |  | What a person reads, and its name for a screen reader. |
| `none` | yes or no |  | A press on the chosen one puts its page away. |
| `side` | `left`, `right` |  | The bar stands at the side. |
| `icons` | yes or no |  | Shows only the drawings, where all have one. |
| `named` | `chosen` |  | Only the chosen one has its name on the bar, beside its drawing. The others show theirs alone and have their name as their tip. Where there is no room the name gives way, and no drawing does. |
| `adds` | yes or no |  | Has a + that tells `add`. |
| `order` | yes or no |  | The tabs can be dragged to another place. |
| `manual` | yes or no |  | The arrows only go to a tab, and Enter shows it. |
| `alone` | yes or no |  | The bar alone: what its tabs show stands elsewhere on the page. |
| `controlled` | yes or no |  | The app sets it: a press tells `beforechange` and changes nothing. |

| On a `[tab]` in it | What it does |
| --- | --- |
| `data-label` | The name on its tab. |
| `data-icon` | A drawing before it. |
| `data-count` | How many there are in it. |
| `data-dot` | There is something new. |
| `data-level` | A level in the tab, 0 to 1. |
| `data-state` | How it stands, as `pro-state` has it. |
| `data-busy` | It works on something. |
| `data-closes` | It has a cross. |
| `data-rename` | A double click writes its name. |
| `disabled` | It is off, and `data-why` says why. |

| Property | Type | What it holds |
| --- | --- | --- |
| `pages` | `HTMLElement[]` | The pages in it. Only to read. |
| `values` | `string[]` | Their values, in order. Only to read. |

| Method | What it does |
| --- | --- |
| `choose(value: string): void` | Shows a page, as a press on its tab. |
| `close(value: string): void` | Asks to close a page, as its cross does. |
| `rename(value: string): void` | Begins writing its name. |
| `restore(value: { values: string[] }): void` | Puts the tabs in this order again. |

| Event | `detail` | When |
| --- | --- | --- |
| `grab` | `{ value: unknown }` | A hand takes it. |
| `release` | `{ value: unknown; changed: boolean }` | The hand lets go. `changed` says whether it did anything. |
| `beforechange` | `{ from: string; to: string }` | Before another page is shown. `preventDefault()` keeps it as it is. |
| `choose` | `{ value: string }` | Another page is shown. |
| `close-tab` | `{ value: string; next: string }` | Its cross was pressed. The app takes the page away, or says no with `preventDefault()`. `next` is shown after it. |
| `rename` | `{ value: string; from: string; to: string }` | It has another name. |
| `add` | none | The + was pressed. |
| `refused` | `{ why: string }` | It is off and was pressed. `why` is the reason, if it has one. |
| `input` | `{ value: string[]; prop: 'values' }` | As it changes. |
| `change` | `{ from: { values: string[] }; to: { values: string[] }; prop: 'values' }` | They have another order. |

| Slot | What stands there |
| --- | --- |
| none | An element with `tab="value"` for each page. |
| `icon-` | With the value of a page after it, a drawing of your own for that page: `<svg slot="icon-mix">`, in place of `data-icon`. |
| `end` | At the end of the bar. |

Parts that [the help](../help.md) of an app can speak of: the `value` of each choice, the `tab` of each page.

| With a mouse and keys | What happens |
| --- | --- |
| Click | Opens it |
| ← → | The next one |
| Drag | Moves it, where they have an order |
| **With a finger** |  |
| Tap | Opens it |
| Slide the bar | Shows the others |

## pro-line

One thing in a list.

```html
<pro-list label="Media" value="a">
  <pro-line value="a" label="Interview" icon="film" note="12:04"></pro-line>
  <pro-line value="b" label="Cutaways" parent>
    <pro-line value="c" label="Street"></pro-line>
  </pro-line>
</pro-list>
```

| Attribute | Takes | At first | What it does |
| --- | --- | --- | --- |
| `value` | words |  | What it stands for. |
| `label` | words |  | What a person reads, and its name for a screen reader. |
| `icon` | words |  | A drawing, by its name: `iconNames()` lists them. |
| `shown` | yes or no | yes | Its eye is open: it is in the picture. |
| `locked` | yes or no |  | It stays as it is. |
| `selected` | yes or no |  | It is chosen among others. |
| `note` | words |  | A few words beside the label. |
| `detail` | words |  | A line under the label. |
| `count` | a number or words |  | How many there are in it, or a few letters. |
| `level` | a number or words |  | A level from 0 to 1, or a word. |
| `color` | 1 to 8, or a CSS colour |  | 1 to 8 of the scheme, or any CSS colour. |
| `picture` | words |  | The address of a small picture. |
| `star` | yes or no |  | It is marked with a star. |
| `removable` | yes or no |  | It has a button that takes it away. |
| `state` | `missing`, `changed`, `new`, `playing` or another |  | A sign at its end, as `pro-state` has it. |
| `progress` | a number |  | How far it is, from 0 to 1. |
| `disabled` | yes or no |  | It is off. |
| `why` | words |  | Why it is off. It is then still reached by Tab, and says so. A knob, a fader, a slider and a mixer strip show it in the place of their number where it fits, so keep it to a few words. |
| `depth` | a number | `0` | How deep it stands in a tree that is written flat. |
| `parent` | yes or no |  | Others may stand in it, also while there are none. |
| `open` | yes or no | yes | What stands in it is seen. |
| `middle` | yes or no |  | A name that is too long is cut in its middle. |
| `confirm` | words |  | Asks this before it is taken away. |
| `confirm-for` | `touch` |  | Asks only under a finger. |
| `switch` | yes or no |  | It has a power sign that turns it `on` and off. |
| `on` | yes or no | yes | It is switched on. |

| Property | Type | What it holds |
| --- | --- | --- |
| `list` | `ProList \| null` | The list it stands in. Only to read. |
| `text` | `string` | The words on it. Only to read. |
| `lines` | `ProLine[]` | The lines in it. Only to read. |

| Method | What it does |
| --- | --- |
| `rename(): void` | Begins writing its name. |

| Event | `detail` | When |
| --- | --- | --- |
| `input` | `{ value: unknown; prop: string }` | As it changes. |
| `change` | `{ from: LineTold; to: LineTold; prop: 'shown' \| 'star' \| 'label' \| 'on' }` | Its eye, its star, its name or its power sign was changed. It bubbles through the list. |
| `fold` | `{ open: boolean; value: string }` | What stands in it was folded or opened. |
| `refused` | `{ why: string }` | It is off and was pressed. `why` is the reason, if it has one. |

| Slot | What stands there |
| --- | --- |
| none | Its words, where there is no `label`, and the lines in it. |
| `lead` | Before its name, in place of a drawing. |
| `tools` | Buttons at its end. |

Parts that [the help](../help.md) of an app can speak of: `fold` `power` `star` `hide`.

| With a mouse and keys | What happens |
| --- | --- |
| Click | Chooses it |
| ⇧ or ⌘ | Takes more (not always there) |
| Double-click | Opens it |
| Drag | Moves it (not always there) |
| Drag | Carries it out (not always there) |
| ⌥ ↑ ↓ | Moves it (not always there) |
| **With a finger** |  |
| Tap | Chooses it |
| Drag the dots, or hold | Moves it (not always there) |
| Drag the dots, or hold | Carries it out (not always there) |

## pro-list-head

A heading in a list. It folds what stands under it. Outside of a list it is a heading and no more.

```html
<pro-list label="Sounds">
  <pro-list-head label="Drums" count="2"></pro-list-head>
  <pro-line value="k" label="Kick"></pro-line>
  <pro-line value="s" label="Snare"></pro-line>
</pro-list>
```

Outside of a `pro-list` and `pro-tiles` it is the heading of what comes after it: it folds nothing, has
no arrow and stays where it stands. Its name is its `label`, or what is written in it.

| Attribute | Takes | At first | What it does |
| --- | --- | --- | --- |
| `label` | words |  | What a person reads, and its name for a screen reader. |
| `icon` | words |  | A drawing, by its name: `iconNames()` lists them. |
| `count` | a number or words |  | How many there are, or a few letters. |
| `open` | yes or no | yes | The lines under it are seen. |

| Event | `detail` | When |
| --- | --- | --- |
| `fold` | `{ open: boolean; value: string }` | It was folded or opened. |

| Slot | What stands there |
| --- | --- |
| none | Its name, where there is no `label`. |
| `note` | What is said of what is under it, or picks it: it follows the name. |
| `tools` | Buttons at its end. |

| With a mouse and keys | What happens |
| --- | --- |
| Click | Folds its lines (not always there) |
| ⌥ click | Folds all of them (not always there) |
| **With a finger** |  |
| Tap | Folds its lines (not always there) |

## pro-list

Things in an order. What is chosen is filled.

```html
<pro-list label="Media" value="a" many>
  <pro-line value="a" label="Interview" icon="film"></pro-line>
  <pro-line value="b" label="Street" icon="film"></pro-line>
</pro-list>
```

- An app with thousands of lines gives `items` and `line`, which makes the line of one item. Only
  those in view are on the page.
- A `pro-line` in a `pro-line` makes a tree. A `pro-search` that names the list by `for` finds in what is
  folded too.
- Lines are carried out as `kind`, and the list takes what it `accepts`.

| Attribute | Takes | At first | What it does |
| --- | --- | --- | --- |
| `label` | words |  | What a person reads, and its name for a screen reader. |
| `value` | words |  | The one that was chosen last. |
| `empty` | words |  | What it says while there is nothing in it. |
| `many` | yes or no |  | Several can be chosen. |
| `manual` | yes or no |  | The arrows only go to a line, and Space chooses it. |
| `order` | yes or no | yes | Its lines can be put in another order. |
| `eyes` | yes or no | yes | A line has an eye. |
| `stars` | yes or no |  | A line has a star. |
| `moves` | yes or no |  | Each line has two arrows that move it one place. |
| `show-names` | yes or no |  | F2 or a double click writes a name. |
| `middle` | yes or no |  | Names that are too long are cut in their middle. |
| `choosing` | yes or no |  | Each line has a tick, for choosing many with a finger. |
| `kind` | words |  | What its lines are when they are carried out, such as `media`. |
| `accepts` | words |  | What can be put down here: kinds of your own such as `sound`, or files such as `file:audio/*`. |
| `sort` | words |  | What it is sorted by, in a word: then it is not ordered by hand. |
| `searching` | yes or no |  | It is empty because of what is searched for. |
| `busy` | yes, or the words for it |  | It works on something. A text says what: `busy="Reading the disk"`. |
| `failed` | words |  | What went wrong with what was asked for. |
| `row-height` | a number |  | How high a line is, for thousands from `items`. Without it one is measured. |

| Property | Type | What it holds |
| --- | --- | --- |
| `items` | `object[]` | What its lines are made from, each with a `value`. Only those in view are on the page, so it may be thousands. |
| `line` | `(item: any) => Partial<ProLine> \| ProLine` | Gives the properties of a line for one of `items`. Without it an item is these properties itself. |
| `values` | `string[]` | The chosen ones. |
| `arrangement` | `Arrangement` | The values in their order, or in a tree where each stands. Set it to put them so. |
| `lines` | `ProLine[]` | The lines on the page. Only to read. |

| Method | What it does |
| --- | --- |
| `choose(value: string, how?: { more?: boolean; run?: boolean }): void` | Chooses one as a person does: `more` adds it, `run` takes all from the last one to here. |
| `aim(value: string): void` | Marks the line of what is pointed at elsewhere. |
| `restore(from: { arrangement: Arrangement } \| { shown: Record<string, boolean> }): void` | Puts back what a `change` told, and tells `input`. |

| Event | `detail` | When |
| --- | --- | --- |
| `choose` | `{ value: string; values: string[] }` | Others are chosen now. |
| `use` | `{ value: string }` | One was pressed twice, or Enter was. |
| `aim` | `{ value: string }` | The pointer or the focus is on this one, or on none. |
| `input` | `{ value: unknown; prop: string }` | As it changes. |
| `change` | `{ from: { arrangement: Arrangement } \| { shown: Record<string, boolean> } \| LineTold; to: { arrangement: Arrangement } \| { shown: Record<string, boolean> } \| LineTold; prop: 'arrangement' \| 'shown' \| 'star' \| 'label' \| 'on' }` | They have another order, several were shown or hidden at once, or a line of it was changed: then `e.target` is that line. |
| `remove` | `{ values: string[] }` | Delete was pressed. The app takes them away. |
| `fold` | `{ open: boolean; value: string }` | A line or a heading in it was folded. |
| `place` | `Carried & { before: string \| null; into: string \| null }` | Something from elsewhere was put down here. |
| `refused` | `{ why: string }` | It is off and was pressed. `why` is the reason, if it has one. |

| Slot | What stands there |
| --- | --- |
| none | A `pro-line` for each, and a `pro-list-head` before those that fold together. |
| `empty` | What is said while there is nothing in it. |
| `none` | What is said while a search finds nothing. |
| `busy` | What is said while it is being read. |
| `failed` | What is said when that went wrong. |

| With a mouse and keys | What happens |
| --- | --- |
| Click | Chooses |
| ⇧ or ⌘ | Takes more (not always there) |
| Drag | Moves a line (not always there) |
| Type | Find one |
| **With a finger** |  |
| Tap | Chooses |
| Drag the dots, or hold | Moves a line (not always there) |

## pro-panel

A group of controls that belong together, folded away under its heading when it is not needed.

```html
<pro-panel heading="Tone" switch on count="2">
  <pro-row label="Mode">
    <pro-segment value="soft">
      <option value="soft">Soft</option>
      <option value="hard">Hard</option>
    </pro-segment>
  </pro-row>
</pro-panel>
```

⌥ click on a heading folds all that stand beside it. `keep` remembers in this browser what was
folded. The headings of panels under each other begin on one line, also where one of them is `fixed`,
and what switches a panel off stands at its right end.

| Attribute | Takes | At first | What it does |
| --- | --- | --- | --- |
| `heading` | words |  | What stands at the head of it. |
| `open` | yes or no | yes | It is unfolded, or shown. |
| `fixed` | yes or no |  | It does not fold. |
| `note` | words |  | A few words after its heading. |
| `summary` | words |  | What stands there in place of `note` while it is folded. |
| `keep` | words |  | Remembers how it was left, in this browser, under this name. |
| `icon` | words |  | A drawing, by its name: `iconNames()` lists them. |
| `count` | a number or words |  | How many there are in it, or a few letters. |
| `state` | `on`, `busy`, `done`, `failed`, `warning` or another |  | A sign in its heading, as `pro-state` has it. |
| `changed` | yes or no |  | Something in it is not as it was at first: an arrow tells `reset`. |
| `light` | yes or no |  | Without a frame, for a panel in a panel. |
| `heading-level` | a number | `3` | Which level its heading has on the page, 1 to 6. |
| `switch` | yes or no |  | It has a power sign that turns it `on` and off. |
| `on` | yes or no | yes | It is switched on. |
| `sideways` | yes or no |  | Folded, it is a thin strip at the side. |
| `busy` | yes, or the words for it |  | It shows this in place of what is in it. A text says what. |
| `failed` | words |  | It shows this in place of what is in it. |
| `empty` | words |  | It shows this in place of what is in it, while there is nothing. |
| `floating` | yes or no |  | It is a small window over the work. |
| `x` | a number | `24` | How far a floating one stands from the left. |
| `y` | a number | `24` | How far a floating one stands from the top. |
| `w` | a number | `280` | How wide a floating one is. |
| `h` | a number | `320` | How high a floating one is. |

| Property | Type | What it holds |
| --- | --- | --- |
| `place` | `Place` | Where a floating one stands. |

| Event | `detail` | When |
| --- | --- | --- |
| `grab` | `{ value: unknown }` | A hand takes it. |
| `release` | `{ value: unknown; changed: boolean }` | The hand lets go. `changed` says whether it did anything. |
| `fold` | `{ open: boolean; value: string }` | It was folded or opened. |
| `reset` | none | The arrow of `changed` was pressed. |
| `input` | `{ value: Place \| boolean; prop: string }` | As it changes. |
| `change` | `{ from: { on?: boolean; place?: Place }; to: { on?: boolean; place?: Place }; prop: 'on' \| 'place' }` | Its power sign was pressed, or a floating one was moved. A `change` of a control in it comes through it too: ask `e.target`. |
| `dock` | `{ side: 'left' \| 'right' \| 'bottom' }` | A floating one was let go of at an edge of the window. |
| `closed` | `{ how: How; value: null }` | A floating one was closed. |

| Slot | What stands there |
| --- | --- |
| none | The controls. |
| `tools` | Buttons in its heading. |
| `actions` | Buttons in its heading, after the tools. |
| `action` | The button beside `failed` or `empty`. |

Parts that [the help](../help.md) of an app can speak of: `power` `reset`.

| With a mouse and keys | What happens |
| --- | --- |
| Click the heading | Folds it (not always there) |
| ⌥ click | Folds all beside it (not always there) |
| Click the power sign | Off, and on again (not always there) |
| Drag the heading | Moves it (not always there) |
| ← → ↑ ↓ | Moves it (not always there) |
| Esc | Puts it away (not always there) |
| **With a finger** |  |
| Tap the heading | Folds it (not always there) |
| Tap the power sign | Off, and on again (not always there) |
| Drag the heading | Moves it (not always there) |

## pro-row

A label and what it is about.

```html
<pro-row label="Position" hint="From the middle of the picture">
  <pro-field short="X" value="0" unit="px"></pro-field>
  <pro-field short="Y" value="0" unit="px"></pro-field>
</pro-row>
```

In a narrow panel all its rows put their labels above, together. A row whose control is a number
needs no `pro-row`: those controls have their label in the same column.

An app that has the label of a control beside it, as `<label for="speed">Speed</label>`, gives it
`slot="label"`. It is drawn in the column of labels and names its control, and the row is no group:
that would say the name twice. A `<span slot="label">` does the same for what is only read.

| Attribute | Takes | At first | What it does |
| --- | --- | --- | --- |
| `label` | words |  | What a person reads, and its name for a screen reader. |
| `hint` | words |  | A sentence under them, that is read out with the label. |
| `note` | words |  | A word or two beside them. |
| `for` | words |  | The id of the control its label presses, where that does not stand in it. |
| `top` | yes or no |  | The label stands at the top, beside something high. |
| `changed` | yes or no |  | It is not as it was at first: an arrow tells `reset`. |
| `value` | words |  | A text to be read, in place of a control. |
| `stack` | yes or no |  | The label stands over them. |

| Event | `detail` | When |
| --- | --- | --- |
| `reset` | none | The arrow of `changed` was pressed. |

| Slot | What stands there |
| --- | --- |
| none | The controls. |
| `label` | A `<label for>` of the app, in place of `label`: it names its control to a screen reader, and the row is no group then. |

| With a mouse and keys | What happens |
| --- | --- |
| Click the label | Goes to its control |
| Click the arrow | Puts it back (not always there) |
| **With a finger** |  |
| Tap the arrow | Puts it back (not always there) |

## pro-pages

Goes into a detail and back, in the same place.

```html
<pro-pages value="main">
  <section page="main" heading="Settings">
    <pro-button data-pro-page="keys">Keys</pro-button>
  </section>
  <section page="keys" heading="Keys">Every key.</section>
</pro-pages>
```

| Attribute | Takes | At first | What it does |
| --- | --- | --- | --- |
| `value` | words |  | The page that is shown. |

| Property | Type | What it holds |
| --- | --- | --- |
| `pages` | `HTMLElement[]` | The pages in it. Only to read. |

| Method | What it does |
| --- | --- |
| `go(page: string): void` | Goes into a page. |
| `back(): void` | Goes back to the one before. |

| Event | `detail` | When |
| --- | --- | --- |
| `choose` | `{ value: string }` | Another page is shown. |

| Slot | What stands there |
| --- | --- |
| none | An element with `page="name"` and a `heading` for each. `data-pro-page="name"` on a button in one goes to it. |
| `tools` | Buttons at the end of its head. |

| With a mouse and keys | What happens |
| --- | --- |
| ← | Back |
| Esc | Back |
| **With a finger** |  |
| Swipe from the left edge | Back |

## pro-palette

Every command by its label: type a part of it and press Enter.

```html
<pro-palette>
  <pro-item value="split" keys="s" icon="cut">Split</pro-item>
  <pro-item value="tempo" takes="number" unit="BPM" min="20" max="300">Tempo</pro-item>
</pro-palette>
```

- Commands are `pro-item` in it, and any button of ours elsewhere that has the attribute
  `command`.
- With `takes` an item asks for a number or a word first, and `pick` has it as `argument`.
- `sources` finds what is not a command: each has a `find(words)`, at once or later.

| Attribute | Takes | At first | What it does |
| --- | --- | --- | --- |
| `keys` | words | `mod+k` | What opens it. |
| `placeholder` | words | `Type a command` | What stands in it while it is empty. |
| `label` | words | `Commands` | What a person reads, and its name for a screen reader. |
| `keep` | words |  | Remembers the ones used last, in this browser, under this name. |
| `free` | words |  | Offers what was typed as it is: `Ask the agent: {words}`. |
| `keys-from` | words |  | Has the keys of the page too, such as `page`. |
| `open` | yes or no |  | It is unfolded, or shown. |
| `modal` | yes or no | yes | The work behind it waits. |
| `stays` | yes or no |  | It stays open after a command. |

| On a `pro-item` in it | What it does |
| --- | --- |
| `takes` | It takes something typed behind its name: `number`, `text` or `choice`. |
| `unit` | The unit of that number. |
| `min` | The least it can be. |
| `max` | The most it can be. |
| `keywords` | Other words it is found by. |

| On any control of it | What it does |
| --- | --- |
| `command` | It is in the palette too, and is pressed from there. |

| Property | Type | What it holds |
| --- | --- | --- |
| `sources` | `{ label?: string; find(words: string): (Choice \| Element)[] \| Promise<(Choice \| Element)[]> }[]` | Where else it finds, at once or later. |
| `table` | `ProKeys \| undefined` | Whose keys it has, where that is not the table of the page. |
| `items` | `ProItem[]` | The lines in it. Only to read. |

| Method | What it does |
| --- | --- |
| `show(): void` | Opens it. |
| `close(value?: string \| null, how?: How): void` | Closes it. |

| Event | `detail` | When |
| --- | --- | --- |
| `pick` | `{ value: string; item: Element \| Choice \| null; argument?: string \| number; words?: string }` | A command is to be run. `argument` is what was typed behind it, `words` what was typed for `free`. |
| `aim` | `{ item: Element \| Choice \| null; value: string }` | A line is lit. |
| `refused` | `{ why: string }` | It is off and was pressed. `why` is the reason, if it has one. |
| `closed` | `{ how: How; value: string \| null }` | It has closed. This does not bubble. |

| Slot | What stands there |
| --- | --- |
| `foot` | At its foot. |

| With a mouse and keys | What happens |
| --- | --- |
| Its `keys` | Opens and closes it |
| Type | Finds |
| Enter | Runs the lit line |
| ⇧ Enter | Runs it and stays |
| **With a finger** |  |
| Type | Finds |
| Tap a line | Runs it |

## pro-bar

A row of tools. What has no room stands under More, at its end.

```html
<pro-bar label="Edit">
  <pro-button icon="cut" label="Split" keys="s"></pro-button>
  <hr>
  <pro-button icon="undo" label="Undo" gives="2"></pro-button>
  <pro-button slot="end" kind="first">Export</pro-button>
</pro-bar>
```

A child with `gives="2"` goes into the menu before one with `gives="1"`, and one with
`gives="never"` stays. One with `gives="always"` stands in the menu at every width, with its name:
that is the place for what is set once a week. The words in a `kind="title"` stay by themselves, and
are cut when there is no more to give.

- The arrows go from tool to tool, and Tab leaves the bar. A tool whose arrows change what it holds,
  such as a slider or a field, is left by Tab, which goes on to the next tool.

- A `kind="quiet"` button with a word has the ground and the edge of a button here, since a word beside
  it may also be a name or a number. A sign alone stays bare. Elsewhere a quiet button stays bare too.
- What is on in the menu has its tick there. Only what nobody may miss is said on `…` as well: that
  something records, is live or has failed.

| Attribute | Takes | At first | What it does |
| --- | --- | --- | --- |
| `label` | words |  | What a person reads, and its name for a screen reader. |
| `kind` | `tools`, `title`, `status`, `head` | `tools` | A row of tools, the bar at the top of a window, the line at its foot, or the head of a pane. |
| `down` | yes or no |  | They stand under each other. |
| `show-names` | yes or no |  | The names of its groups are drawn. |
| `wrap` | yes or no |  | Goes on to a second line, and has no menu. |
| `moves-window` | yes or no |  | In the window of an app, it is what the window is dragged by. |
| `inset` | a number | `0` | So many points stay free at the left, for the buttons of the window. |

| On any child of it | What it does |
| --- | --- |
| `gives` | Which goes into the menu first: the highest. `never` always stays, and `always` stands in the menu at every width: for what is seldom used. |

| Slot | What stands there |
| --- | --- |
| none | Buttons, groups, controls, and `hr` for a line. |
| `start` | At its beginning. |
| `context` | What is about what is chosen now. |
| `end` | At its end. |

Parts that [the help](../help.md) of an app can speak of: `more`.

| With a mouse and keys | What happens |
| --- | --- |
| ← → | From tool to tool |
| Click … | What has no room here (not always there) |
| **With a finger** |  |
| Tap … | What has no room here (not always there) |

## pro-trail

Where this is, and the way back out.

```html
<pro-trail>
  <option value="film">Film</option>
  <option value="act">First act</option>
  <option value="scene">The street</option>
</pro-trail>
```

| Attribute | Takes | At first | What it does |
| --- | --- | --- | --- |
| `label` | words | `Where this is` | What a person reads, and its name for a screen reader. |

| Event | `detail` | When |
| --- | --- | --- |
| `pick` | `{ value: string }` | A name was pressed: go back there. |

| Slot | What stands there |
| --- | --- |
| none | An `<option value>` for each, the outermost first. |

| With a mouse and keys | What happens |
| --- | --- |
| Click a name | Goes back to it |
| Click … | The names there is no room for (not always there) |
| **With a finger** |  |
| Tap a name | Goes back to it |
| Tap … | The names there is no room for (not always there) |

## pro-notice

Something the app has to say, and what can be done about it.

```html
<pro-notice kind="warning" heading="Two files are missing" removable>
  They were moved or renamed.
  <pro-button slot="action">Find them</pro-button>
</pro-notice>
```

It is read out as it comes: an error at once, and the rest when there is time. A `role` that the page
wrote on it stays, also with `quiet`. In a narrow place what can be done about it stands under the
words.

| Attribute | Takes | At first | What it does |
| --- | --- | --- | --- |
| `kind` | `info`, `done`, `warning`, `error`, `failed`, `offer` | `info` | What it is about, by a colour and a sign. |
| `heading` | words |  | What stands at the head of it. |
| `open` | yes or no | yes | It is unfolded, or shown. |
| `removable` | yes or no |  | It has a button that takes it away. |
| `icon` | words |  | A drawing, by its name: `iconNames()` lists them. |
| `slim` | yes or no |  | One line. |
| `banner` | yes or no |  | As wide as the window, without round corners. |
| `quiet` | yes or no |  | It is not read out as it comes. |
| `anchor` | words |  | A selector: it stands under that, as the reason of it. |
| `count` | a number | `1` | It came so many times. |

| Method | What it does |
| --- | --- |
| `show(): void` | Opens it again. |
| `close(value?: string \| null, how?: How): void` | Closes it. |

| Event | `detail` | When |
| --- | --- | --- |
| `closed` | `{ how: How; value: string \| null }` | It has closed. This does not bubble. |

| Slot | What stands there |
| --- | --- |
| none | What it says. |
| `action` | What can be done about it. |

| With a mouse and keys | What happens |
| --- | --- |
| Click × | Puts it away (not always there) |
| **With a finger** |  |
| Tap × | Puts it away (not always there) |

## pro-toasts

Messages that come and go by themselves.

```html
<pro-toasts></pro-toasts>
```

One stands on a page. `say(text, { history })` puts an Undo on the message. F6 goes into them and
back, and Escape closes the newest. A message stays for four seconds, or six with a button, and longer
when it is long; an error stays until it is closed.

| Attribute | Takes | At first | What it does |
| --- | --- | --- | --- |
| `label` | words | `Messages` | What a person reads, and its name for a screen reader. |
| `place` | `bottom`, `top`, `bottom-right`, `top-right` or another | `bottom` | Where they stand. |
| `most` | a number | `3` | So many are seen at once, the others wait behind them. |

| Property | Type | What it holds |
| --- | --- | --- |
| `notices` | `ProNotice[]` | The messages that are there. Only to read. |

| Method | What it does |
| --- | --- |
| `say(text: string, how?: { kind?: ProNotice['kind']; heading?: string; action?: { label: string; run(): void }; history?: ProUndoStack; time?: number; id?: string }): { element: ProNotice; close(): void; set(text: string, how?: { kind?: ProNotice['kind']; heading?: string; time?: number }): void }` | Says something for a moment. `action` is a button, `history` makes it Undo for as long as that step is the last one, and `time` is in thousandths of a second: 0 stays. |
| `close(notice?: ProNotice, how?: How): void` | Closes one, the newest unless said. |
| `clear(): void` | Closes all of them. |

| Event | `detail` | When |
| --- | --- | --- |
| `closed` | `{ how: How; value: string \| null; notice: ProNotice }` | One has left. `value` is the `id` it was given. |

| Slot | What stands there |
| --- | --- |
| none | A `pro-notice` that the app puts in itself. |

| With a mouse and keys | What happens |
| --- | --- |
| F6 | Goes to the newest, and back |
| Esc | Closes it |
| Point at it | It stays |
| **With a finger** |  |
| Tap × | Closes it |

## pro-info

Explains what is under the pointer: what it is, how it is worked, and why it is off.

```html
<pro-info></pro-info>
```

| Attribute | Takes | At first | What it does |
| --- | --- | --- | --- |
| `for` | words |  | The id of the part of the page it explains. Without it that is all of it. |
| `label` | words | `Help` | What a screen reader calls it. |

| Slot | What stands there |
| --- | --- |
| none | What it says while nothing is under the pointer. |

| With a mouse and keys | What happens |
| --- | --- |
| Rest on a control | Explains it |
| **With a finger** |  |
| Press a control | Explains it |

## pro-hints

Says how the thing under the pointer is worked.

```html
<pro-hints rest="Drag a clip onto the timeline"></pro-hints>
```

| Attribute | Takes | At first | What it does |
| --- | --- | --- | --- |
| `rest` | words |  | What it says while nothing is under the pointer. |
| `finger` | words |  | The same for a finger. Without it `rest` is said as a finger does it. |

| On anything on the page of it | What it does |
| --- | --- |
| `data-pro-hint` | Lines of your own for it: `⇧: Finer\|Esc: Puts it back`. |

| Method | What it does |
| --- | --- |
| `news(text: string): void` | Says something for four seconds. |

| Slot | What stands there |
| --- | --- |
| `start` | Before it. |
| `end` | After it. |

| With a mouse and keys | What happens |
| --- | --- |
| Point at a control | Says how it is worked |
| **With a finger** |  |
| Press a control | Says how it is worked |

## pro-help

The help of the page: point at a thing to have it explained, or ask how something is done.

```html
<pro-help keep="my-app">
  <script type="application/json">{ "split": { "label": "Split", "how": "Cuts the clip at the playhead in two.", "keys": "s" } }</script>
</pro-help>
```

| Attribute | Takes | At first | What it does |
| --- | --- | --- | --- |
| `on` | yes or no |  | Help mode: what is pointed at is explained, and a press does nothing else. |
| `open` | yes or no |  | How do I…? is open. |
| `keys` | words | `mod+/` | What turns Help mode on and off. |
| `ask-keys` | words | `mod+shift+/` | What opens How do I…? |
| `agent` | yes or no |  | There is an agent to ask: `ask` tells what. |
| `agent-why` | words |  | Why the agent cannot be asked now. |
| `keep` | words |  | Remembers what was tried, in this browser, under this name. |
| `label` | words | `How do I…?` | What stands at the head of the search. |

| Method | What it does |
| --- | --- |
| `show(text?: string): void` | Opens How do I…?, with these words in the field. |
| `close(value?: string \| null, how?: How): void` | Closes it. |
| `turn(on: boolean): void` | Goes into Help mode or out of it, as a person does. |

| Event | `detail` | When |
| --- | --- | --- |
| `change` | `{ from: { on: boolean }; to: { on: boolean }; prop: 'on' }` | Help mode went on or off. This does not bubble. |
| `ask` | `{ text: string; id?: string }` | The agent is asked this. Nothing is sent by itself. |
| `closed` | `{ how: How; value: string \| null }` | It has closed. This does not bubble. |

| Slot | What stands there |
| --- | --- |
| none | The book of the app, as JSON in a `<script type="application/json">`. |

| With a mouse and keys | What happens |
| --- | --- |
| Its `keys` | Explains what is pointed at |
| Its `ask-keys` | How do I…? |
| Hold ⌥ | A card beside a thing |
| Esc | Ends it |
| **With a finger** |  |
| Tap, while it explains | Says what a thing is |
| Tap Done | Ends that |

## pro-undo

Takes back what was done last, and does it again.

```html
<pro-undo></pro-undo>
```

Without a `history` it is about the one of the page, the last `ProUndoStack` that was made. Held, or
right-clicked, it lists the last steps.

| Attribute | Takes | At first | What it does |
| --- | --- | --- | --- |
| `label` | words |  | What it undoes, for a screen reader. |

| Property | Type | What it holds |
| --- | --- | --- |
| `history` | `ProUndoStack \| null` | What it follows, where that is not the history of the page. |

Parts that [the help](../help.md) of an app can speak of: `undo` `redo`.

| With a mouse and keys | What happens |
| --- | --- |
| Click | One step |
| Right-click | The last steps |
| ⌘Z | Undo |
| ⇧⌘Z | Redo |
| **With a finger** |  |
| Tap | One step |
| Hold | The last steps |
| Two fingers tapped | Undo |
| Three fingers tapped | Redo |

## pro-history

Every step so far, the newest at the foot. A press on one goes back or on to it.

```html
<pro-history></pro-history>
```

| Attribute | Takes | At first | What it does |
| --- | --- | --- | --- |
| `label` | words | `History` | What a person reads, and its name for a screen reader. |
| `me` | words | `You` | What the person here is called in it. |
| `who` | words |  | Shows only the steps of this one. |

| Property | Type | What it holds |
| --- | --- | --- |
| `history` | `ProUndoStack \| null` | What it follows, where that is not the history of the page. |

| Event | `detail` | When |
| --- | --- | --- |
| `pick` | `{ value: number }` | It went to this step. |

| With a mouse and keys | What happens |
| --- | --- |
| Click a step | Goes there |
| ↑ ↓ | Walk them |
| Enter | Goes there |
| **With a finger** |  |
| Tap a step | Goes there |

## pro-keys-sheet

Every key of the page, in groups. Type a word, or press a key, to find one.

```html
<pro-keys-sheet></pro-keys-sheet>
```

Its lines come from the page: all `keys` of buttons and items, the commands of the library, and
what `pageKeys().add()` was given. With `editable` a person gives a command another key, and
`change` tells it, so that the app can keep it and give it to `setKeys()`.

One key with one meaning is one line, where a command of the library, a button and an item of a
menu all have it, and it has the words of the app. They mean the same when they share a key and a
word, or when the app writes the name of the command, as in `keys="split"`: then a key that is
changed is changed there too. Two meanings of one key are two lines.

| Attribute | Takes | At first | What it does |
| --- | --- | --- | --- |
| `keys` | words | `?` | What opens it. |
| `heading` | words | `Keys` | Its title. |
| `open` | yes or no |  | It is unfolded, or shown. |
| `editable` | yes or no |  | A person can give a command another key. |

| Property | Type | What it holds |
| --- | --- | --- |
| `table` | `ProKeys` | Whose keys it shows, where that is not the table of the page. |

| Method | What it does |
| --- | --- |
| `show(): void` | Opens it. |
| `close(value?: string \| null, how?: How): void` | Closes it. |

| Event | `detail` | When |
| --- | --- | --- |
| `change` | `{ from: Record<string, string>; to: Record<string, string>; prop: string; label: string }` | A command has another key. Keep `to`, and give it to `setKeys` the next time. |
| `closed` | `{ how: How; value: string \| null }` | It has closed. This does not bubble. |

| With a mouse and keys | What happens |
| --- | --- |
| Its `keys` | Opens it |
| Type | Finds by name |
| Press the keys | Finds by key |
| Click a line | Asks for its new key (not always there) |
| Delete | Gives a line its first key back (not always there) |
| **With a finger** |  |
| Type | Finds by name |
| Tap a line | Asks for its new key (not always there) |

## pro-entry

One thing that was said or that happened.

```html
<pro-log label="Chat">
  <pro-entry by="me" time="2026-05-04T10:12">Cut the pauses.</pro-entry>
  <pro-entry label="Agent" time="2026-05-04T10:13">I took out nine.</pro-entry>
</pro-log>
```

| Attribute | Takes | At first | What it does |
| --- | --- | --- | --- |
| `by` | `them`, `me`, `app` | `them` | Who said it. |
| `label` | words |  | The name of who said it. |
| `time` | words |  | When, as `2026-05-04T10:12`. |
| `state` | `sending`, `sent`, `failed`, `streaming`, `waiting` |  | How it stands. A `waiting` one can be taken back. |
| `heading` | words |  | What it is about, for a step. |
| `foldable` | yes or no |  | It folds under its heading. |
| `open` | yes or no |  | It is unfolded, or shown. |
| `took` | a number |  | How long it took, in seconds. |

| Property | Type | What it holds |
| --- | --- | --- |
| `date` | `Date \| null` | When, as a date. Only to read. |
| `words` | `string` | What it says. Only to read. |

| Method | What it does |
| --- | --- |
| `append(...parts: (string \| Node)[]): void` | Adds words as they come, without drawing the rest again. |

| Event | `detail` | When |
| --- | --- | --- |
| `fold` | `{ open: boolean; value: string }` | It was folded or opened. |
| `take-back` | `{ text: string }` | A `waiting` one is taken back. The app takes it away. |

| Slot | What stands there |
| --- | --- |
| none | What was said. |
| `tools` | Buttons over its corner. |
| `card` | What was made, under the words. |
| `action` | What can be done about a failure. |
| `reactions` | What others think of it. |

| With a mouse and keys | What happens |
| --- | --- |
| Drag over the words | To copy them |
| Rest on it | Its tools |
| **With a finger** |  |
| Tap | Its tools |

## pro-log

What was said and what happened, the newest at the foot. It stays where you read when you scroll up.

```html
<pro-log label="Export" as-lines style="height: 120px"></pro-log>
```

`print(text, level)` with `as-lines` is for the output of a job. For a talk put `pro-entry` in it, and
`append()` to an entry as its text comes in.

`again` comes while the caret is in the field. A `pro-text` takes the words there by
`restore(text)`, or as its `value` where it is `controlled`.

| Attribute | Takes | At first | What it does |
| --- | --- | --- | --- |
| `label` | words |  | What a person reads, and its name for a screen reader. |
| `noun` | words |  | What it counts as it comes, for several of them: `messages`. |
| `follows` | yes or no | yes | It stays at its foot as it grows, until a person scrolls up. |
| `as-lines` | yes or no |  | It is the lines of a job, for `print()`. |
| `most` | a number | `5000` | So many lines are kept. |
| `for` | words |  | The id of the field it belongs to: ↑ in it brings back what was said last. |
| `open` | yes or no | yes | Folded, it is one line with the last that came. |

| Property | Type | What it holds |
| --- | --- | --- |
| `entries` | `ProEntry[]` | What stands in it. Only to read. |

| Method | What it does |
| --- | --- |
| `print(text: string, level?: '' \| 'quiet' \| 'good' \| 'warning' \| 'error' \| (string & {})): void` | One more line, or several. |
| `clear(): void` | Takes the lines out. |
| `toFoot(): void` | Goes to its foot. |

| Event | `detail` | When |
| --- | --- | --- |
| `again` | `{ entry: ProEntry; text: string }` | ↑ was pressed in the empty field: put this in it. |
| `fold` | `{ open: boolean; value: string }` | It was folded or opened. |

| Slot | What stands there |
| --- | --- |
| none | A `pro-entry` for each. |

| With a mouse and keys | What happens |
| --- | --- |
| Scroll up | It stays there |
| Click “new” | Goes to the foot (not always there) |
| ↑ in an empty field | Brings back what you said last |
| **With a finger** |  |
| Swipe | Scrolls |
| Tap “new” | Goes to the foot (not always there) |

## pro-drop

A place to put files, or things from elsewhere in the app.

```html
<pro-drop accepts="audio/*" label="Drop sounds here" many></pro-drop>
```

What is dropped anywhere on the page beside it does not open in the window. A file that is not
taken is in `refused`, with why.

| Attribute | Takes | At first | What it does |
| --- | --- | --- | --- |
| `accepts` | words |  | Files such as `image/*,.pdf`, or kinds of your own such as `clip`. Without it, any file. |
| `label` | words |  | What it says. |
| `many` | yes or no |  | Several at once. |
| `most` | a number |  | So many megabytes a file at the most. |
| `over` | yes or no |  | A file is held over it now. It says this itself. |
| `disabled` | yes or no |  | It is off. |
| `why` | words |  | Why it is off. It is then still reached by Tab, and says so. A knob, a fader, a slider and a mixer strip show it in the place of their number where it fits, so keep it to a few words. |

| Method | What it does |
| --- | --- |
| `choose(): void` | Opens the window of the system. |

| Event | `detail` | When |
| --- | --- | --- |
| `place` | `Carried & { files: File[]; refused: { name: string; why: string }[]; sifted: true }` | These came, and those were not taken. |

| Slot | What stands there |
| --- | --- |
| none | What stands in it, in place of its words. |

| With a mouse and keys | What happens |
| --- | --- |
| Drop | Puts them here |
| ⌘V | Pastes a file or a picture |
| Click the button | Chooses one (not always there) |
| **With a finger** |  |
| Tap the button | Chooses one (not always there) |

## pro-file

Chooses a file, and shows which one it is.

```html
<pro-file label="Cover" name="cover" accepts="image/*" kind="field"></pro-file>
```

In a form it sends the files themselves under its `name`. While it is `busy` it takes no other file.

| Attribute | Takes | At first | What it does |
| --- | --- | --- | --- |
| `label` | words |  | What a person reads, and its name for a screen reader. |
| `name` | words |  | What a form sends it under. |
| `accepts` | words |  | Files such as `image/*,.pdf`, or kinds of your own such as `clip`. Without it, any file. |
| `many` | yes or no |  | Several at once. |
| `most` | a number |  | So many megabytes a file at the most. |
| `value` | words |  | The names of what was chosen. |
| `kind` | `button`, `field` | `button` | A button, or a field with the name in it. |
| `folder` | yes or no |  | Chooses a folder with all that is in it. |
| `busy` | yes, or the words for it |  | It works on something. A text says what: `busy="Reading the disk"`. |
| `progress` | a number |  | How far it is, from 0 to 1. |
| `missing` | yes, or the words for it |  | What it is about is not there. A text says so in words of your own. |
| `over` | yes or no |  | A file is held over it now. It says this itself. |
| `disabled` | yes or no |  | It is off. |
| `why` | words |  | Why it is off. It is then still reached by Tab, and says so. A knob, a fader, a slider and a mixer strip show it in the place of their number where it fits, so keep it to a few words. |
| `bare` | yes or no |  | Without its label, which is still its name. |

| Property | Type | What it holds |
| --- | --- | --- |
| `files` | `File[]` | What was chosen. |
| `names` | `string` | Their names, in words. Only to read. |

| Method | What it does |
| --- | --- |
| `choose(): void` | Opens the window of the system. |
| `restore(value: string): void` | Puts back what a `change` told, and tells `input` only. |

| Event | `detail` | When |
| --- | --- | --- |
| `input` | `{ value: string }` | As it changes. |
| `change` | `{ from: string; to: string }` | Once, when it is done. |
| `refused` | `{ why: string }` | It is off and was pressed. `why` is the reason, if it has one. |

| With a mouse and keys | What happens |
| --- | --- |
| Click | Chooses a file |
| Drop | Puts one here |
| Click × | Takes it out (not always there) |
| **With a finger** |  |
| Tap | Chooses a file |
| Tap × | Takes it out (not always there) |

This part also gives [`about`](core.md#helpers), [`keepOver`](core.md#helpers) and [`tips`](core.md#helpers).
