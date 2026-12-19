# The elements

<!-- Written by pages.mjs from the elements, from api.mjs and from docs/notes. Change it there, and run the build. -->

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

## All 104 by their name

| Element | What it is |
| --- | --- |
| [`pro-ask`](frame.md#pro-ask) | Asks before it does what cannot be taken back. |
| [`pro-automation`](time.md#pro-automation) | A value that changes over time, as a line with keys. |
| [`pro-badge`](frame.md#pro-badge) | How many there are of something, or that there is something new. |
| [`pro-band`](music.md#pro-band) | One band of an equalizer. |
| [`pro-bar`](frame.md#pro-bar) | A row of tools. What has no room stands under More, at its end. |
| [`pro-bars`](music.md#pro-bars) | A row of values, painted in one stroke. |
| [`pro-box`](picture.md#pro-box) | Something on the picture. It is moved, sized and turned where it stands. |
| [`pro-button`](press.md#pro-button) | Does one thing, or stays down until it is pressed again. |
| [`pro-cells`](music.md#pro-cells) | A field of steps or notes, drawn by hand. |
| [`pro-chain`](music.md#pro-chain) | The effects a sound passes, in their order. |
| [`pro-check`](press.md#pro-check) | Takes one thing in or leaves it out. |
| [`pro-chip`](press.md#pro-chip) | A small thing with a name. |
| [`pro-clip`](time.md#pro-clip) | A piece of sound, picture or anything else that lasts, on a lane. |
| [`pro-colour`](press.md#pro-colour) | A colour, typed, chosen or taken from the screen. |
| [`pro-compare`](picture.md#pro-compare) | Shows two pictures of the same thing against each other. |
| [`pro-curve`](picture.md#pro-curve) | A line through points that are dragged. |
| [`pro-device`](music.md#pro-device) | One instrument or effect: its name, its power and its controls. |
| [`pro-dialog`](frame.md#pro-dialog) | A window over the work that asks for something, and gives the work back when it is closed. |
| [`pro-display`](music.md#pro-display) | A picture of what a device does. Where it is bound to two knobs, dragging in it turns them. |
| [`pro-drawer`](frame.md#pro-drawer) | A panel beside the work. In a narrow window it comes over it. |
| [`pro-drop`](frame.md#pro-drop) | A place to put files, or things from elsewhere in the app. |
| [`pro-dynamics`](music.md#pro-dynamics) | How a compressor, a gate or an expander answers to the level that comes in. |
| [`pro-empty`](frame.md#pro-empty) | Nothing is here yet, and what to do about it. |
| [`pro-entry`](frame.md#pro-entry) | One thing that was said or that happened. |
| [`pro-envelope`](music.md#pro-envelope) | How a sound comes up, stays and dies away. |
| [`pro-eq`](music.md#pro-eq) | What an equalizer does to every frequency, drawn from its bands. |
| [`pro-fader`](numbers.md#pro-fader) | Holds a level. Its cap is moved along a line. |
| [`pro-field`](numbers.md#pro-field) | Holds a number that is typed, or dragged like a knob. |
| [`pro-file`](frame.md#pro-file) | Chooses a file, and shows which one it is. |
| [`pro-group`](press.md#pro-group) | Controls that belong together. |
| [`pro-help`](frame.md#pro-help) | The help of the page: point at a thing to have it explained, or ask how something is done. |
| [`pro-hints`](frame.md#pro-hints) | Says how the thing under the pointer is worked. |
| [`pro-history`](frame.md#pro-history) | Every step so far, the newest at the foot. A press on one goes back or on to it. |
| [`pro-icon`](numbers.md#pro-icon) | A drawing in the colour of the words around it. |
| [`pro-info`](frame.md#pro-info) | Explains what is under the pointer: what it is, how it is worked, and why it is off. |
| [`pro-item`](press.md#pro-item) | A line of a menu, a palette or a picker. Items in it are a menu of their own. |
| [`pro-jobs`](frame.md#pro-jobs) | The jobs that run behind the work, and how they went. |
| [`pro-jog`](press.md#pro-jog) | Is pulled aside and springs back when it is let go. |
| [`pro-keyboard`](music.md#pro-keyboard) | Piano keys that are played, or on which notes are chosen. |
| [`pro-keycap`](frame.md#pro-keycap) | A key or keys, as they are on the keyboard. |
| [`pro-keyframe`](time.md#pro-keyframe) | A value at a time, on a line of automation. |
| [`pro-keys-sheet`](frame.md#pro-keys-sheet) | Every key of the page, in groups. Type a word, or press a key, to find one. |
| [`pro-knob`](numbers.md#pro-knob) | Holds one number, or one of a few names, and is turned. |
| [`pro-lane`](time.md#pro-lane) | A row of the timeline: a track, a layer, or the marks. |
| [`pro-launch`](music.md#pro-launch) | A grid of pads that start and stop clips, scenes or sounds. |
| [`pro-lfo`](music.md#pro-lfo) | A wave that goes round and moves what it is tied to. |
| [`pro-line`](frame.md#pro-line) | One thing in a list. |
| [`pro-list`](frame.md#pro-list) | Things in an order. What is chosen is filled. |
| [`pro-list-head`](frame.md#pro-list-head) | A heading in a list. It folds what stands under it. Outside of a list it is a heading and no more. |
| [`pro-log`](frame.md#pro-log) | What was said and what happened, the newest at the foot. It stays where you read when you scroll up. |
| [`pro-map`](music.md#pro-map) | Ties a control to a knob or a key of your own. |
| [`pro-mark`](time.md#pro-mark) | A place in time with a name. |
| [`pro-menu`](press.md#pro-menu) | What can be done here. |
| [`pro-meter`](frame.md#pro-meter) | How loud it is now, with the highest it was. The light at its end stays lit once it went over. |
| [`pro-mixer`](music.md#pro-mixer) | The channels of a song side by side, each with its level. |
| [`pro-mod`](music.md#pro-mod) | Something that moves by itself. Pull its plug onto a control and it moves that. |
| [`pro-note`](music.md#pro-note) | One note. |
| [`pro-notice`](frame.md#pro-notice) | Something the app has to say, and what can be done about it. |
| [`pro-option`](press.md#pro-option) | One of a few, with a sentence on what it means. |
| [`pro-options`](press.md#pro-options) | One of a few, each with a sentence on what it means. |
| [`pro-overview`](time.md#pro-overview) | The whole piece in one row, with a window on the part that is in view. |
| [`pro-pad`](numbers.md#pro-pad) | Holds two numbers at once: a point that is moved over a plane. |
| [`pro-pad-button`](music.md#pro-pad-button) | A pad that starts and stops one thing. |
| [`pro-pages`](frame.md#pro-pages) | Goes into a detail and back, in the same place. |
| [`pro-palette`](frame.md#pro-palette) | Every command by its label: type a part of it and press Enter. |
| [`pro-panel`](frame.md#pro-panel) | A group of controls that belong together, folded away under its heading when it is not needed. |
| [`pro-path`](picture.md#pro-path) | The way something goes over the picture, and when it is where. |
| [`pro-picker`](press.md#pro-picker) | Finds one of many by its name. |
| [`pro-popover`](frame.md#pro-popover) | A few more settings, beside the control they belong to. |
| [`pro-progress`](frame.md#pro-progress) | How far a job is, how long it still takes, and whether it went well. |
| [`pro-row`](frame.md#pro-row) | A label and what it is about. |
| [`pro-ruler`](time.md#pro-ruler) | The scale of time, or of a picture, with a playhead on it. |
| [`pro-scopes`](picture.md#pro-scopes) | Measures a picture: how light it is and which colours it has. |
| [`pro-scrub`](picture.md#pro-scrub) | Where the player is. Press to be anywhere in it. |
| [`pro-search`](press.md#pro-search) | Finds by words, in any order. |
| [`pro-segment`](press.md#pro-segment) | One of a few choices that are all in view. |
| [`pro-select`](press.md#pro-select) | One of a list. |
| [`pro-slider`](numbers.md#pro-slider) | Holds one number, or the two ends of a range, along a line. |
| [`pro-speaker`](picture.md#pro-speaker) | Who speaks in a transcript, and in which colour. |
| [`pro-split`](frame.md#pro-split) | The line between two parts of the window. |
| [`pro-stage`](picture.md#pro-stage) | The picture, with everything on it that can be moved. |
| [`pro-state`](frame.md#pro-state) | What state a thing is in, by a shape, a colour and a word. |
| [`pro-strip`](music.md#pro-strip) | One channel of a mixer: its effects, its place, its level. |
| [`pro-swatch`](press.md#pro-swatch) | A colour to choose. |
| [`pro-switch`](press.md#pro-switch) | Turns one thing on or off. |
| [`pro-tabs`](frame.md#pro-tabs) | Several panes in one place. The chosen one is underlined. |
| [`pro-tap`](press.md#pro-tap) | Finds a tempo from how fast it is tapped. |
| [`pro-text`](press.md#pro-text) | Something written in words. |
| [`pro-tile`](press.md#pro-tile) | A picture to choose, with its name. |
| [`pro-tiles`](press.md#pro-tiles) | Pictures to choose from. |
| [`pro-time`](time.md#pro-time) | Where it is, large. It is dragged, typed in or only read. |
| [`pro-timeline`](time.md#pro-timeline) | Clips on lanes against a ruler, with a playhead, a loop and a range. |
| [`pro-toasts`](frame.md#pro-toasts) | Messages that come and go by themselves. |
| [`pro-trace`](music.md#pro-trace) | A line that shows how a value went over the last seconds. |
| [`pro-trail`](frame.md#pro-trail) | Where this is, and the way back out. |
| [`pro-transition`](time.md#pro-transition) | How one clip turns into the next. |
| [`pro-transport`](time.md#pro-transport) | Play, stop, record and what belongs to them. |
| [`pro-undo`](frame.md#pro-undo) | Takes back what was done last, and does it again. |
| [`pro-value`](frame.md#pro-value) | A number to read. It is measured, not set. |
| [`pro-viewer`](picture.md#pro-viewer) | Finished pictures, large, two beside each other, or as small as they will be seen. |
| [`pro-wave`](picture.md#pro-wave) | A sound, drawn by how loud it is. |
| [`pro-word`](picture.md#pro-word) | One word of a transcript, or a few. |
| [`pro-words`](picture.md#pro-words) | A transcript that is the edit: what is taken out of it goes out of the picture too. |
| [`pro-zoom`](time.md#pro-zoom) | How far the timeline is zoomed, and the way back to all of it. |
