<!-- Written by hand. The build puts it into docs/elements: what stands before the first heading at the head of the page, and the rest under the element of that name. -->

Six pages, one for each part, and [core](core.md) for what they are made with:
[numbers](numbers.md), [press](press.md), [time](time.md), [music](music.md),
[picture](picture.md) and [frame](frame.md). Each element has a sentence, an example that
works as it stands, its tables, and what a hand can do with it.

## What the tables say

- **An attribute** is a property too. What is `hide-label` in markup is `hideLabel` in a
  script, and in React either will do.
- **Yes or no** is an attribute that is there or not. `flat="false"` is no, as Rails writes it,
  and that is also how one that is yes at first is taken off.
- **A property** in a table of its own fits in no attribute: a list, a function, or something
  that can only be read.
- **An event** goes up through the page, out of a component too, so one listener on the page
  hears all of them, and an element hears those of what stands in it: look at
  `event.target`. `closed` stays with what has closed. What may be refused with
  `preventDefault()` says so.
- **`change`** comes once, when a hand is done. Its `from` and `to` are the value, or with
  `prop` they are `{ [prop]: value }`. `element.restore(detail.from)` takes it back.
- **Keys** are written as on a Mac. Elsewhere ⌘ is Ctrl and ⌥ is Alt.
- The names of types, such as `Choice` or `Edit`, stand in [core](core.md#what-they-hold-and-tell).

## What an app writes on its own markup

| Attribute | On | What it does |
| --- | --- | --- |
| `data-pro-tip="Name\|\|What\|\|Keys"` | anything | Its tip. Without it a tip has the label, the key, and why it is off. `data-pro-tip-on` is what it says while it is on |
| `data-pro-help="split"` | anything | Which entry of the book of the app explains it: [help.md](../help.md) |
| `data-pro-info="…"`, `data-pro-hint="⇧: fine\|\|Esc: back"` | anything | A sentence for the card, and what the hints say of it |
| `data-pro-picture`, `data-pro-after` | anything | A picture in its card, and what it does to that picture |
| `data-pro-says="…"` | anything of the app's own | Its value now, or why it is off, for the help |
| `data-pro-opens="id"` | a button | Opens the drawer or the dialog of that id, and closes it |
| `data-pro-strip="id"` | a clip or a lane of a timeline | Which strip of a `pro-mixer` on the page it sounds through. When it is chosen that strip is chosen too, and a clip is asked before its lane |
| `data-pro-close="value"` | a button in a dialog | Closes it, with this value |
| `data-pro-page="name"` | a button in `pro-pages` | Goes to that page |
| `data-pro-drag="kind"` | a chip, a tile, or anything in what was given to `carry()` | It can be carried to what `accepts` that kind. `data-pro-value` is what is carried, where it is not the value |
| `data-pro-files="page"` | the page or a part of it | A file that comes down where no `pro-drop` and no `pro-file` takes it is the app's, and so is every event of its way there. Without it the library catches it, since the browser would open it in place of the page |
| `data-pro-controlled` | the root of an app that keeps its own lists | A hand moves no children: [in React](../../README.md#in-react) |
| `data-pro-wheel="hover"`, `"off"` | around controls | A wheel turns what is under the pointer, or nothing. Otherwise it turns what has the focus |
| `data-pro-map="name"`, `"none"`, `data-pro-mod="none"` | a control | What `pro-map` calls it, or that neither it nor `pro-mod` may tie it |
| `data-pro-keys="shown"` | a control, or anything around it up to `<html>` | Its keys, and those of its options, are drawn and press nothing. For an app that has a table of keys of its own. What is open in it keeps only the keys it uses: Space where Tab led there, the arrows of a list, Escape. The arrows of a `pro-segment` are its own where Tab led there too. Every other key reaches the window as it was. A listener on the window in the capture phase has Escape before what is open, which stays open where that stops the key. It is there from the start |
| `data-pro-keep-clear` | anything | The messages of `pro-toasts` stay off it |
| `data-pro-own-undo` | what has an undo of its own, such as an editor | ⌘Z in it is not the page's |
| `data-pro-who="Ann"` | around controls | Who a step of the undo is by |
| `data-pro-scheme`, `data-pro-size`, `data-pro-dense` | the page or a part of it | Its colours, its sizes, and less room between things. What opens over the page from that part looks like it. A token that is set on such a part counts for all in it: `--pro-font`, a colour, the `--pro-safe-bottom` of a dock. A part with a `--pro-scale` of its own has `data-pro-size` too, empty where the device says which |
