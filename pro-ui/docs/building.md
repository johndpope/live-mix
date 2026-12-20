# Making a control

This is what every element here keeps to, so that a person who knows one knows
them all. [gestures.md](gestures.md) says why each gesture is as it is.

## The file

An element is one class with `static props`, `static css`, `build()` and `draw()`.

- `props` are attributes and properties at once, in kebab-case and camelCase. The
  value there is the default and its kind: a string, a number, a boolean, or `null`
  for a number that may be missing. What does not fit in an attribute (an array, a
  function) is a plain accessor, with its type in [api.mjs](../api.mjs).
- `build()` runs once and makes the shadow root's markup. `draw()` runs after any
  change, writes only what follows from the props, and never builds the markup
  anew when it can change what is there: an open menu, a focus or a drag must
  survive a `draw()`.
- Its name is `named(this)`: its label, then the page's `aria-label`, then the page's
  own `<label for>`. No element reads `this.label` for an `aria-label` itself.
- `this.hear(target, 'type', fn)` listens outside the element and stops when it
  leaves the page. Anything else that runs by itself (`onFrame`, an observer, a
  timer) stands in `this.during(() => { …; return stop; })`: it begins each time the
  element comes on the page, and `stop` is called each time it goes. A part that is no
  element uses `during(el, start)`. Nothing outside may hold an element that is gone.
- Text of the app goes in with `textContent` or through `esc()`.
- Markup that has a place or a colour of its own goes in with `setHtml(box, html)`, and
  says it in `data-css="left:4px"`. A `style="…"` in markup, or a `<style>`, does
  nothing on a page with a strict policy. A test goes over every demo with one.
- A file imports what it makes by name: `import './press.js'` where its markup has a
  `<pro-button>`. Each part of the library is also loaded alone.
- What it names in `for` it finds with `byId(this, id)` or `bySelector(this, text)`
  from [tree.js](../src/core/tree.js), also inside the shadow root of an app. What it goes along
  with it asks of `beside(this)` in every `draw()`, which also hears that an app put another in its place.
- `static says` is one sentence on what it is. `static help` is
  `{ mouse: [['Drag', 'Turns it']], finger: [['Drag', 'Turns it']] }`, by what a
  person does and what it does. What is so only of some of them has a third thing that
  asks the element: `['Drag', 'Moves it', (el) => el.order]`. A line names a sign, a
  button or a dot by what is drawn, and only while it is: `(el) => shows(el, '.x')`.
  `static words` are other words that a person may type for it in How do I…?.
- An element that is little else than the room others stand in says with
  `static explains = '.line'` which part of it is the thing: only that is explained, and
  the ring stands round it.
- A button of its own that an app may want to explain has `data-part="mute"`: the app's
  book then has help for it. [help.md](help.md) lists them all, and `PARTS` in
  [about.js](../src/elements/about.js) says what each does where a book does not. A line
  of a menu that it makes itself has its sentence in `data-pro-info`.
- `X.define('pro-x')` at the end of the file. It throws when a prop has the name of
  a method: the one would hide the other.
- No member hides one of the DOM's own (`remove`, `before`, `part`, `scrollTo`, …),
  and no element writes a private field (`_drag`, `_p`, …) that
  [element.js](../src/core/element.js) owns. A name with `_` in front is free in an
  element of its own.

## Its words, its types and its page

What the types and the pages need and the source does not say stands once, in
[api.mjs](../api.mjs): an example, what each attribute, property and method is for, the
type of what fits in no attribute, the words an attribute allows where they are not in
`static props`, each event with its detail, and the slots. What an app has no use for is
named under `inside`. `test/api.test.mjs` compares it with the source and with the
running elements, and fails for what is missing and for what is gone.

- The build writes `dist/pro-ui.d.ts`, `dist/react.d.ts` and the types of each part from it
  ([types.mjs](../types.mjs)), the pages in [elements](elements/README.md), and the sizes and
  the list of elements in [README.md](../README.md) ([pages.mjs](../pages.mjs)). Change none of
  those by hand.
- Among the parts in `dist/parts` stands only what this build made. A file of an earlier one that
  nobody imports any more is taken away by the build, and it says so.
- What a table cannot say is written by hand in [notes](notes/README.md), one file for each
  part, under the name of the element: how it is used, and what surprises. A note says
  nothing that a table says.
- A helper that an app may use is exported in `src/parts/core.js`, or in the part it belongs
  to, with its type and a sentence in [helpers.d.ts](../helpers.d.ts). `src/parts` names all
  that a part gives. What is not there is for inside, and may change.
- [test/types/app.ts](../test/types/app.ts) uses every element, as `tsc --strict` reads it.

## One word for one thing

A person who knows one element guesses the next. `test/names.test.mjs` holds what
can be held.

| Word | Says |
| --- | --- |
| `label` | What a person reads. In data too: `{ value, label, note, icon }` |
| `value` | Which one it is, or what it holds. `name` is the form's, and which drawing it is on `pro-icon` |
| `on` | Switched on. A check or an option that is ticked is `checked` in the browser's own elements only |
| `selected` | Chosen among others |
| `open` | Unfolded, or shown: to set and to read, true where a thing begins so |
| `color` | 1 to 8 of the scheme, or any CSS colour. Drawn with `tint(this.color)`, and `inkFor(this.color)` is written on it |
| `busy`, `missing`, `show-label` | Yes, or the words for it: `wordsOf(this.busy, stateWord('busy'))`. `busy=""` is yes |
| `state` | One word of a few that has a sign. Words of the app's own are `state-label` |
| `note`, `detail` | Beside the label, and under it |
| `heading` | What stands at the head of something that holds other things |
| `wrong`, `failed` | What is wrong with a value, and with what was asked for |
| `why` | Why it is off |
| `min`, `max` | The ends of a value. `most` is a count: so many lines, so many files |
| `length`, `start`, `end`, `time` | In seconds. A note is `{ start, length, pitch, velocity }`, in beats |
| `tempo`, `picture`, `peaks`, `removable`, `keys` | Not bpm, thumb, wave, dismiss, hotkey |
| `format`, `units` | A function `(value) => text`, and the word for one of ours |

What is yes or no on one element is no word or number on another. A word that is
taken gets a second one: `show-count` beside `count`, `level-line` beside `level`.
What it does or does not do is a verb: `moves`, `follows`, `eases`, `syncs`.

| Method | Does |
| --- | --- |
| `show()`, `close(value)` | Opens and closes what opens, `close(value)` of tabs a tab. `show()` does nothing else |
| `reveal(what)` | Brings it into view |
| `scrollFrom(from)` | Moves the view, so that it begins there |
| `feed(data)` | Hands readings to a display |
| `rename()` | Begins renaming by hand |
| `paint` | What an app hands a display to draw with |
| `restore(from)` | Puts back what a `change` told |

| Event | Its detail |
| --- | --- |
| `input` | `{ value }`, and `prop` where it is not the element's value |
| `change` | `{ from, to }`. With `prop` both are `{ [prop]: value }`: `this.tells({ start: was })` makes them from what is now |
| `choose` | `{ value, values }`: what is chosen among others |
| `pick` | `{ value }`: a line that is run or taken |
| `fold` | `{ open, value }` |
| `closed` | `{ how, value }`, once, and it does not bubble. `how` is `escape`, `outside`, `button` or `picked` |
| `zoom`, `follow` | `{ zoom }`, `{ on }` |

What may be refused asks first: `if (!this.emit('close-tab', { value }, { asks: true })) return;`
That is so for `beforechange`, `beforeclose`, `close-tab`, `send`, `open` of a menu, and
`remove`, `keep` and `drop-it` of a chip, and `key` of a text. With `within: true` a control that
stands in another element of the library asks that one alone, as `beforechange` and `key` do.
What an app keeps itself is `controlled`: ask `may(this, from, to)` in `elements/lines.js` before
a pick, and set a value that is typed or dragged with `offer(this, v, tell)` in `core/element.js`.

A gesture in a line of help begins with the same words everywhere, "Double-click",
"Right-click", "Hold, then drag", and a key is "Delete", "Enter", "Esc" or its sign.
The list is in the test. `{keys}` stands for the keys the element has in its property of
that name, and any other name, as `{play}`, for the keys of the command.

## In a form

- `static formAssociated = true` is all that most controls need: `form`, `labels`,
  `validity`, `reset`, `disabled` by a `<fieldset>` and coming back to a page are in
  the base. `static formKey` names the property that is sent, `value` when nothing is said.
- What a form gets that is not one word is `get formValue()`. It is told where the
  value changes, by `touch()`, and never in `draw()`, which comes later than a page's
  own `change`. A setter that calls no `touch()` calls `tellForm()`.
  A button is in it only when it is what sent the form, as the browser's own.
- A form that is off turns off what stands in it and leaves `disabled` as the app set
  it: read `this.disabled`, which knows both, and style `[disabled]`, which finds both.
- `static presses = '.main'` names the part that a click on the page's `<label for>`,
  or `el.click()`, presses.

## Who changes the children

A container that moves, adds or takes out children by hand does it itself, for plain
HTML and for the page of a server. An app that keeps the list, as React does, says
`data-pro-controlled` once, on its root. Then the children are back as they were
before the container tells `change`, `add`, `remove`, `move` or `order`, and the app
makes the change.

- Only `putIn(parent, el, before)` and `takeOut(el)` from
  [children.js](../src/core/children.js) move a child of the page. Never `append`,
  `before` or `remove`.
- Work out `from` and `to` before the first event: after it the children are back.
- While it is dragged, `input` tells what it looks like for now. An app changes the
  children at `change`, not at `input`.
- `childrenFor(list, have, keys, make)` finds the children for a list of values, so
  that each keeps its own. `heirOf(el)` is what the app made in the place of `el`.
- What was chosen or had the focus is chosen and has it in what the app makes.
- An undo by `ProUndoStack` is a `change` too there, with `from` and `to` the other way round.

## Sizes and colours

- Only tokens from [tokens.css](../src/tokens.css). No colour, no font and no size
  of text is written in an element.
- `8u` in a stylesheet is eight units, which grow with `--pro-scale` and under a
  finger. A line that is one pixel stays `1px`.
- Everything pressed is a row high (`--pro-row`) or `--pro-small` with room around
  it. Under a finger a target is 44 points, also when what is drawn is smaller:
  `--pro-grip` and `--pro-reach` are for that. A button is taken two points beyond what
  is drawn, by the base sheet. `--beyond` says how far instead, as in `inset`: `0px`
  where its neighbour begins at once, or where a box around it scrolls.
- What stands in `@hover { … }` is for a pointer that can hover. Nothing is only
  in there: what hovering shows can also be reached by keys and by a finger.
- Text is one of the four sizes, at the least `--pro-hint-size`. It reads at 4.5 to
  1 and an edge that says where a control is at 3 to 1, in both schemes.
- A number, a time and a key are written in `--pro-figures`: the letters of the words, with
  figures of one width, which the sheet adds by itself. Only code, as the lines of a log,
  is in `--pro-code`. A width in `ch` counts figures; `broad(text)` from
  [value.js](../src/core/value.js) reckons the room that words and signs need.
- What is typed into or chosen from stands on `--pro-field`, which is white in the light
  schemes. A grey one looks switched off, so there grey is only for what is off. Rails,
  meters, pads and what is only read lie on `--pro-sunken`.
- What is off, muted or proposed is quieter by its colour (`--pro-muted`, `--pro-off`)
  and never by `opacity` on words, which then read at less than 4.5. Fills, rings and
  signs may be dimmed. A label is as dim as what it names: the base sheet dims the `.label`
  of what is off, and over several controls `idle` says whether all of them are. What dims
  a part of a thing, as a veil on a timeline, lies under its words and not over them.
  `t.reads('pro-clip')` in a test measures every letter as it is drawn.
  `t.colours([[x, y]])` gives the colour that is drawn at a place, to say that something is
  there or filled, and `t.colour('accent')` that of the library beside it.
- `contrast(a, b)`, `inkOn(ground)`, `mix(a, b, n)` and `readColour(text)` from
  [colour.js](../src/core/colour.js) are all there is to reckon with colours.
- With the colours of a person's own system the tokens are those colours, so a token is
  right there too. What the library puts beside its elements, outside a shadow root,
  says `forced-color-adjust: none`.
- `padding`, `margin` and `border` of a `:host` or `::slotted` rule become `!important`
  by themselves in `sheet()`, since a reset on the page would win over them.
- What reaches an edge of the screen keeps `--pro-safe-top`, `-right`, `-bottom` and
  `-left` free, and what fills its height is at most `--pro-seen-height`. Both follow the
  keyboard on the screen. `seen(this)` from [float.js](../src/core/float.js) is the box that
  a person sees, for what is placed by script, with the dock that an app declares around it.
- A token that is reckoned from another one is written for `:root, [data-pro-scheme]` or
  `:root, [data-pro-size]` and not for `:root` alone, where it would keep what the page says
  when an app says something else at a root of its own.
- A colour never stands alone: what is on, muted, recording or wrong has a shape
  or a word too. The accent means chosen, or a value. Yellow is solo, orange mute,
  red recording or an error, violet automation, green right. A value that automation or
  modulation moves by itself is drawn in violet too, for as long as it does.
- What is chosen has one look everywhere: the solid accent. A part that holds more than
  words gets it from [tint.js](../src/core/tint.js): `filled` on the part turns every colour
  in it round, `kept` stands on the element around it, and `unfilled` gives what opens
  there, or is typed in, the colours of the page again.
- A hand that is down on something is seen in it: `pressed(ground)` from the same file on
  what is filled or has an edge, `pressed()` on what has no ground at rest, and
  `pressedPicture` on a picture or a colour. A plain button goes under, on `--pro-sunken`.
  A small button that stands on one ground and another has `down`, which lies over any of
  them, and `downCss` from `element.js`, first in `static css`, gives it to every button
  that an element draws itself.
- A quiet button has some of its own ink behind it under the pointer, `--pro-quiet-over`, which is
  seen on any ground. What opens and a notice say `var(--pro-sunken)`, and a plate that a page
  draws under the pointer itself reads the same token.
- Text is cut with an ellipsis and has the whole as its tip. A name of a file, a take or
  a lane is cut in its middle by `middleCut(el, text)`, or by `cutName()` where it is
  measured in another way: a third of the room at least is the beginning, and the end
  begins with a word. Two texts never
  overlap; what does not fit is left out, whole.

## Hands

- Follow a pointer with `drag`, `hold`, `pinch` and `wheel` from
  [gesture.js](../src/core/gesture.js) and with nothing else.
- `axis` says the one way it moves, `swipe` what a finger leaves to the page, and
  `touch-action` in the CSS says the same as `swipe`.
- `g.path` is what the press is on, also for a finger that has moved off it.
- Shift is ten times finer, ⌘ or Ctrl is free of snapping, ⌥ makes a copy or, on a
  click, resets. Escape puts back exactly what was. A double click resets a value,
  or opens a thing.
- A press that opens or does something does it once. A key held down does it once.
- `input` while it moves, `change` once with `from` and `to`, nothing when nothing
  changed. `restore(from)` puts it back and tells `input`, never `change`.
- `this.take()` when a hand takes it and `this.leave()` when it lets go; a
  `ValueElement` does both in `begin()` and `done()`. `drag(el, { for: this })` and
  `carry(el, { for: this })` do both around a whole drag. `get handled()` is what the
  hand changes there, where that is not `value`: `release` says by it whether it did.
- `double` is also an ⌥ click, for every drag. An element where ⌥ means something
  else says `option: () => false`.
- The click that a browser sends after a drag never arrives, also when Escape has
  put it back. No element keeps a mark of its own for that.
- Keys that change something come in runs: `this.run(from, (from) => this.emit('change', …))`
  tells one change for a run. A `ValueElement` has `nudge()` for it, and `byKey(e)`
  for all its keys.
- Under a finger, `readout.at(g, text)` shows the number above it, `readout.hide()`
  takes it away. It lies over nothing that is held: a third and a fourth number say how
  high on the screen that reaches and where it begins. With a mouse a fifth,
  `stands(w, h)`, may give a place of its own for a box of that size: it is taken where it is
  clear of the hand and inside the window.
- While something is held, what is in the hand is the only handle that is drawn, and it is
  filled: `data-hand` names it. It goes on every way out, also with Escape.

## Keys and screen readers

- Tab stops once at a thing with many parts, and the arrows walk them: `roving`. Where
  the focus stays in a field above them it is `walker`, and both ask `nextOf(key, i, n)`
  in [roving.js](../src/core/roving.js) where a key goes. No element has a table of its
  own for a list.
- Enter and Space on a button are the button's, and no key of the page as well. In a
  field, undo is the page's until something is typed: a field that holds what it held
  says so in `input._was`.
- A key that is used goes no further (`preventDefault` and `stopPropagation`).
  A key that is not used is left alone, so that Space still plays.
- Whatever a drag does can be done without one: by keys, by typing, or by a menu.
- `this.standing(el)` sets what is off. Off with `why` is still reached and says so;
  begin a press with `if (this.refuses()) return false`.
- What can be asked of a control in the same task as it was set, whether it is off, pressed or
  checked, is written in `stands()`, which `touch()` calls at once: keep it to a few
  attributes. The rest waits for `draw()`. `focus()` and what else needs it now calls `this.drawn()`.
- `static passes = true` hears what the page says of the element by ARIA and by `title`, and
  `passOn(this, el, what)` in [aria.js](../src/core/aria.js) says it of the control inside, with
  `what` the element has to say itself.
- What changes by itself is told with `tell('…')`, briefly and at most once a second.
- A name for everything pressed: its words, or `aria-label`.

## What opens and what is carried

- `float(this, { side, align, role, focus })` for all that opens beside a thing. It
  stays inside the window, closes on Escape and on a press elsewhere, and gives
  the focus back.
- `carry(el, { data })` and `dropZone(el, { accepts, over, place })` for what goes
  from one element to another.
- `keyOf(this, run)` makes `keys="mod+d"` press it, `spell()` writes the key. A
  button that only shows the key of something else has `data-pro-keys="shown"`, and so has
  the page of an app that hears its keys itself: ask `onlyShown(this)` before you bind one.
  There what is open lets through each key it has no use for, so prevent what you use, also
  a letter that found a line. `float` and `pro-dialog` do the rest with `keeps(e, host)`.
- `rename(host, box, { value })` for a name that is written where it stands.
- `rank(items, words)` for every search.

## What moves by itself

- `onFrame(el, fn)` for every animation: it rests while the element is out of view.
- `canvas(host, { draw })` for what has more than some hundred parts, with
  `colour('accent')` for a token.
- With less motion asked for, nothing turns, slides or blinks.

## Safari

WebKit does these things otherwise than Chromium. `test/safari.test.mjs` holds them.

- On a Mac, an iPhone and an iPad a press gives the focus to no button, link or tick.
  [press.js](../src/core/press.js) does it for every element, last of all that hears
  `mousedown`: write no `focus()` of your own for it, and `preventDefault()` there where
  the focus shall stay. In Chromium it leaves that to the browser, which else draws a
  ring around what an app gives the focus to after the press, as WebKit does. What opens
  remembers `opener()` for the way back and never `deepActive()`: an app's own button
  that was pressed has no focus there.
- Where a script does give the focus, it writes `el.focus(softly)`, also from press.js:
  nothing scrolls, and no ring stands there while a hand was the last to press. A text field of
  the page's own that gets the focus keeps its ring, since it says where the typing goes.
- Space after a click plays, so what is pressed by the keys asks `isPress(e)`, which is Enter,
  and Space for who came by Tab. An open list asks `takesSpace(e, el)`, and so does what sounds
  or shows for as long as Space is held down: it is theirs after a click too, but for an app that
  hears its keys itself. Neither asks `:focus-visible`, which a clicked thing also is once a key
  goes down. What opens and gives
  the focus back takes `cameBy()` along, so that it is still where the click had been.
- `outerHTML` of what stands right in a shadow root throws. Write into it, or `remove()`
  it and put the new one beside.
- A state for the CSS (`:state(away)`) is written with `inState(el, 'away', on)`. WebKit
  works out the style of all that is in the element for each `states.add()`, also for one
  that was there. For the same reason measure once and not at every line that is added.
  The element holds that set itself, as `this.states`: one that nobody holds WebKit throws
  away, and the next says that no state is on, so that what is on never goes off again.
- What opens (`popover`, `dialog`) and is a grid is as high as the window there, however
  little is in it, when a row of it is `1fr`. Make it a column of `flex`.
- What changes its own size because of its size, as a panel that puts its labels above,
  hears it by `sized(el, fn)` from [sized.js](../src/core/sized.js). A `ResizeObserver` of
  its own tells the page of an error. What holds things of an app hears its size so too, for
  they may grow by theirs. All that hear one element are told once, in the order they asked:
  what only looks at it, as `keepsScroll(box)` does, looks again after what changes it.
- An app asks as soon as it has something: to show all of it, to bring a time in view. What of
  that needs a size (`fit`, `reveal`, `zoomBy`) is named at the end of the file in
  `waits(Class, has, { all, last, each })` from the same place. Before there is a size, also
  before the element is on the page, it is kept, and done once there is one.
- A click may not say in `pointerType` what made it: ask the `pointerdown`, or `byFinger()`.
- `e.isComposing` is right in Safari too, also of the Enter that ends a word of Japanese:
  the core sees to it. So ask it in every `keydown` with Enter, Escape or an arrow that comes
  from a field: its own, one that an app puts in it, or any on the page. A modal `<dialog>`
  says `preventDefault` to that Escape too, or Safari closes it.
- Where `scrollbar-width: none` stands, `::-webkit-scrollbar { display: none; }` stands
  beside it: Safari knows the first from 18.2 on.
- WebKit knows no `overflow-clip-margin`. What stands outside a box with `overflow: clip`
  or `content-visibility: auto` is cut at its edge there, for the eye and for the hand: a
  ring, a key at the beginning of a clip, the room a thin clip is taken by. Round the
  corners of what is in the box in place of cutting them, and let the few that have
  something outside always be drawn, as [clip.js](../src/elements/clip.js) does.
- `:host(:has(…))` makes many elements slow to come: 2400 clips took five times as long.
  Write a state where the change is heard.
- A dot in an SVG is a line that has a length, `h.01` and not `h0`. With round ends and
  `non-scaling-stroke` WebKit draws one of no length as large as the picture is stretched.
- Tab goes past buttons and links in Safari unless a person has set it otherwise, and in
  an app of your own unless its `WKPreferences` say `tabFocusesLinks`.

## What stands once

Look here before you write a small function: `deepActive`, `deepest`, `above`, `up`,
`inside`, `byId`, `beside` in `core/tree.js`; `clamp`, `pad`, `minus`, `minutes`, `timecode`,
`bent` in `core/value.js`; `calm()` in `core/clock.js`; `mod(e)` in `core/gesture.js`;
`typing(el)` in `core/keys.js`; `keepsScroll(box)` and `overPadding(el)`, how far above its place
a heading that stays in sight stands, in `core/scroll.js`; `sized(el, fn)` and
`waits(Class, has, names)` in `core/sized.js`;
`stops`, `units`, `mirror`, `shows`, `idle`, `hour`, `lasted`, `ago` in
`elements/helpers.js`;
the word, the colour and the sign of a state in the one table of `elements/state.js`, and
`signOf`, which draws that sign as large as an icon, in `elements/lines.js`: what failed is the
cross, a warning and a value that is not taken the triangle, what is missing the broken link. What two copies of the core on one page must share is made with
`shared(name, make)`.

## Its test

Beside the others in `test/`, with [tools.mjs](../test/tools.mjs): what each
gesture does, what it says, what Escape puts back, that Tab stops once, that it
works without a drag, and what it does when it is empty, off, or full. `LIB=path/pro-ui.js`
runs them on another build, which is how to see that a new test fails without its fix.

`MAC=1` runs any test in Chromium with the rule of Safari on a press: no button gets the
focus from the browser. And WebKit itself, the engine of Safari on Linux, runs them all
but the fingers', where `webkit2gtk-driver`, `xvfb` and `openbox` are:

```sh
test/webkit/run.sh > out.tap                      # all, or with the names of files
node test/webkit/again.mjs out.tap > again.tap    # what failed, further from the edge
NODE_PATH=test/webkit node --test --test-name-pattern="Space plays" test/timeline.test.mjs
```

There every position is a whole pixel, and so is the width of every letter, Tab after the
last thing on the page is at the first again, a bar for scrolling lies over the last 20 pixels
of what scrolls, and no hand gets past the edge of the page. A bar lies there over a dialog too,
since it draws without layers, and the right button gives no focus. A test that leans on none of
these runs in both. Colours are measured at `deviceScaleFactor: 2`, since letters are thin at 1.
What the stand-in for Playwright cannot do stands at the top of
[its file](../test/webkit/playwright/index.cjs).
