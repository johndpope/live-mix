# Writing help

An app says what its things are once, in one book. The tip, the card, Help mode, How do
I…?, the line of hints, Show me and an agent all read it there. This is how to write it
and how it is shown.

## The book

An entry has an id, for the code, and what a person reads:

```js
import { help } from 'pro-ui';

help.add({
  split: {
    label: 'Split',
    how: 'Cuts the clip at the playhead in two. Press {split}.',
    keys: '{split}',
    after: 'Drag one of the two away, or press Delete.',
    where: 'The bar over the timeline',
    words: ['cut', 'razor', 'divide'],
    picture: 'split',
    parts: { left: { label: 'Split and keep left', how: 'Takes away what comes after the playhead.' } },
  },
});
```

A thing on the page says which entry it is with, and no more: `data-pro-help="split"`, or
`data-pro-help="split.left"` for a part. It may be an element of this library, a plain
button, or what is around one.

- `label` is two or three words, as they stand on the control.
- `how` is one to three sentences: what it does first, then how it is done.
- `keys` is written as everywhere here, `s` or `mod+z`. `{split}` is the keys that the
  command of that name has now in `ProKeys`, in `keys` and in any sentence.
- `after` is what to do next. `first` is what to do before the thing is there or can be
  used. `where` is its place in the window.
- `words` are the other words that a person types for it, one or a few together: `go back`.
- `picture` is a word of the [pictures](../src/core/help-pictures.js), or an address.
- `parts` are entries of their own under it. A part has from the whole what it does not
  say, but never its keys and its picture.
- `open` is a function that brings the thing on the page, for what the library cannot
  open by itself. A book in JSON has none.

A button of an element is the part of its name, so that `lane: { parts: { mute: … } }`
explains the M of every lane with `data-pro-help="lane"`:

| Element | Its parts |
|---|---|
| `pro-segment`, `pro-tabs` | the `value` of each choice, the `tab` of each page |
| `pro-undo` | `undo` `redo` |
| `pro-line`, and a list of them | `fold` `power` `star` `hide` |
| `pro-panel` | `power` `reset` |
| `pro-slider` | `reset` |
| `pro-device`, and a chain of them | `power` `fold` `order` `more` |
| `pro-bar` | `more` |
| `pro-lane` | `mute` `solo` `record` `hide` `lock` `fold` `height` |
| `pro-strip` | `level` `pan` `mute` `solo` `record` `effects` `peak` |
| `pro-clip` | `level`, the line across it |
| `pro-lfo`, and a device with one in it | `shape` `rate` `depth` `sync` |
| `pro-transport` | the words of its `parts`: `play` `stop` `time` …, and `more` |

In an element of your own, `data-part="mute"` on a button in its shadow root does the same.
Where the book has no such part, the library says what each of these buttons does, and the
card names the whole that it is a part of. A control in a thing with an entry that has no
words of its own says what the whole does, with the name of the whole before it.
A part with any other name is what can be done with the thing, such as `clip.trim`: it is
found by the search and shown on the whole. Where a thing stands many times, a part is shown
on one that has it, and on the one that is selected before the others.
A line of a menu is explained by its own `data-pro-help` or `data-pro-info`, else by the
entry that has its key and one of its words.

A key belongs to the button that it presses: `undo: { parts: { undo: { keys: 'mod+z' } } }`,
and not to the whole, of which nobody knows which button is meant.

`help.add()` gives back a function that takes the book out again. A later book wins over
an earlier one, field by field and part by part: what it does not say stays as it was. So a
package can bring its own help and an app can change one sentence of it.

A server writes the book on the page, and a new text there takes the place of the old one:

```html
<pro-help><script type="application/json">{ "split": { "label": "Split", "how": "Cuts …" } }</script></pro-help>
```

It is data and not a script, so it needs nothing of a Content-Security-Policy. A number or a
yes in it is read as text, and what cannot be is left out: `help.check()` says which.

Without an entry a thing is explained by its label and by what the element says of itself
(`static says`, `static help`). `data-pro-tip="Split|Cuts the clip|s"` and
`data-pro-info="…"` give a page with no book its words. An entry wins over both, and the
gestures of the element stand under it.

An element of the library says itself why it is off (`why`) and what its value is. Anything
else says it with `data-pro-says`: `<button disabled data-pro-help="split"
data-pro-says="Choose a clip first.">`, or `data-pro-says="−6 dB"` on what is not off.

## The words

- Say what happens to the person's work, not what the control is. “Cuts the clip in two”,
  not “A tool for splitting”.
- The first sentence stands alone. The line of hints shows only that one.
- At most four words in a label, with no full stop. At most three sentences in `how`.
- A key is its sign: `⌘Z`, `⌥`, `{split}`. Each machine shows its own, so a key that is
  written out in words is wrong on half of them.
- No “simply” and no “just”. What is simple does not need to say so.
- The same word for the same thing everywhere: what the button calls a clip is a clip.
- A gesture that the element has by itself is not written again. It is there already.
- `first` says what to do, not what is missing: “Choose a clip.”

`help.check()` finds what breaks these rules, what is no text or no function where that is
meant, what can be pressed and has no label or no sentence, what has an entry on the page
and none in the book, and a key on a thing of several buttons. `lacks: 'words'` is a control
that says only what the library knows of all of its kind: give it an entry, or put it in a
thing that has one. Put `check()` in the app's own test:

```js
assert.deepEqual(help.check(), []);
```

## How it is shown

- **The tip.** Rest on a thing, or come to it by the keys, and it says its label and its
  key. A finger holds still on it for the same. A box with several controls in it has
  none: there it would be in the way. A line of a list has its own, or none. A clip and a
  mark say which one they are, and their card says what a clip is. What comes under a
  pointer that lies still is not named until the pointer moves, and nothing is named while
  it moves or while the person is in another window.
- **The card.** Hold ⌥ and the tip grows into the whole of it: the picture, the value it
  has now, why it is off, how it is worked, what comes next. A key that is heard only where
  the focus is, such as `{range-in}` in a timeline, is told with what to press first. Let go
  and it is a tip again.
  With no tip up it takes 400 ms. A tip says “Hold ⌥ for more” until that was done three times.
- **Help mode** is `<pro-help on>`, ⌘/ on the keyboard, or `turn(true)` from a button of
  yours. What is pointed at has its card and a ring at once, and a press still presses. ⌥
  keeps the card, which then has buttons; a press that is neither on it nor on its thing
  puts it away. In an open menu or list the card stands beside it. Escape puts away the card,
  and then the mode. The mode is no change of the work: `change` is told on the `pro-help`
  alone, does not bubble, and is no step of undo. A finger cannot point without
  a press, so there a tap explains a thing and does not work it. Its card stands at the foot,
  or beside the thing on a phone on its side; a tap on the card puts it away, and one on the
  bar sends that to the other end, for what lies under them. What turned
  the mode on is still pressed, so that a switch turns it off again.
- **How do I…?** is `help.ask()`, ⇧⌘/, or a press on anything with `data-pro-ask`, which
  may hold the first words: `data-pro-ask="export"`. It searches the book, the commands of
  a `pro-palette`, the keys of the page and the controls that are on it. A command that the
  book has by another name is found there and not twice: it has the key of the entry and a
  word of it. One with no place on the page says how it is run.
- **Show me** is `help.show('split')`. It opens the tab, the panel, the line, the drawer,
  the menu or the dialog that the thing is in, rings it for eight seconds and presses
  nothing. A drawer, a menu or a `pro-dialog` that lies over the thing closes, as at a press
  beside it. Where the thing is not on the page its card stands alone and says `first`, and
  where a dialog would not close it says to close that. What the styles of the page leave
  out, as for a narrow window, or what others leave no room for, may have room in a larger
  one, and with no `first` the card says so. Such a card stays until it is put away, since a person may be doing what it says.
- **`pro-info`** explains what is under the pointer all the time, in a place of its own.
  **`pro-hints`** is the line at the foot.

Where the main pointer is a finger, or the page is in the size of a finger, all of these say
"Tap …" from the start, and "Click …" only once a mouse has pressed something. Elsewhere they say
"Click …" until a finger has touched the page. What an app wrote for a mouse, in `data-pro-hint`
or in `rest`, is said to a finger as a finger does it: a click is a tap, a right click is held,
and a line that needs a key is left out.

The tip and the card are on every page that has the library, or its part `frame.js`: the
help is in there. Without that part an app can write its book and search it, and `show()`,
`ask()` and `check()` say in the console what is missing. The rest needs one `<pro-help>`,
anywhere in the page. `help.ask()` puts one there itself, which leaves when the
app brings its own. Of two the last that came is the one that hears the keys, and under
`data-pro-keys="shown"` it hears none: open it with `show()` and `turn()`.

An app that has a help of its own turns this one off: `tips(false)`, from `pro-ui/frame`. Then
there is no tip, no card, no Help mode and nothing that listens for them. `tips('only')` leaves the
tips and turns off the rest, and `tips()` turns all of it on. What a thing is called and why it is
off is read aloud either way.

## The search

It is in the page and asks nobody. The label weighs most, then the first sentence, then
the others, then the rest. What is typed whole comes first: the thing with that label, and then
what has it in its label or as one of its `words`. “How do I”, “I want to” and the like are
taken off. Small words do not count, and the endings of English fall away: cut, cuts and
cutting are one.
In another language a word is found by how it begins, so give more of `words` there.

Where the app has an agent, `agent` on `pro-help` adds “Ask the agent”. It sends nothing.
It emits `ask` with `{ text }`, and with `{ id }` when a person asked about one thing, and
the app shows what comes of it. The text is a question and no order: “make it louder”
comes as “How do I make it louder”.
`agent-why="Sign in first"` turns it off and says so.

## What it learns

With `keep="a name"` it counts in this browser what was pressed or changed, for each
entry, and nothing else. It is sent nowhere. `help.forget()` empties it, and without
`keep` nothing is written. Where the browser refuses to keep it, it is known until the page goes.

- Who has pressed a thing three times with the pointer and never used its key is told the
  key: in `pro-hints`, or lit in the tip where none is drawn. Once a day, three times
  ever, and never after the key was used. A key was used when its thing is on the page and
  not off, and somebody took the press (`preventDefault`).
- How do I…? begins with what was not tried yet, in the order of the book, and with what
  was looked up last. So put first what a person should learn first. What the window has no
  room for is not among it.
- A press or a drag counts for what it began on: for a clip, though the timeline tells of it.
- What the page cannot see, such as a command from a menu of the system or one that has a
  key and no place, is told with `help.used('split')`.

## An agent and a test

`help.find('make it louder')`, `help.get('split')`, `help.all()` and `await
help.show('split')` give plain data: `{ id, part, label, how, keys, after, first, where,
words, picture }`. What was shown has `shown` too: whether the thing was there to point at.
Where it was not, `first` is what to do for it.
`help.show(element, 'Press this')` points at anything, with words of your own.

## A screen reader

What has the focus is described by its `how`, with its label before it when the control is
called something else. A thing with an `aria-description` or an `aria-describedby` of its
own keeps that. In Help mode a tap is read out, and so is what Show me points at, with its
place before what it does. One Tab after Show me goes to that thing. The
beginning and the end of the mode are told, that a card is kept, and how many answers there
are once the typing rests. While a dialog has the page to itself, all of it is told in there.
