<!-- Written by hand. The build puts it into docs/elements: what stands before the first heading at the head of the page, and the rest under the element of that name. -->

## every-number

- With `taper="log"` a range may not begin at 0 or go through it. It is then linear, and the
  console says so once.
- A click that moves a slider, a pad or a fader with `press="jump"` tells its `change` 0.4
  seconds later, so that a double click is one change and not two.
- A run of keys or of the wheel is one `change`, half a second after the last.
- With `controlled` a number that is typed, dragged or stepped is told in `input` and `change`, and
  is shown once the app sets `value`.

## pro-knob

`now` and `setMod()` are made for every frame: they change one line of the drawing and nothing
else.

## pro-fader

Give it a height, and it is as high as that. `limit` is for a level that another one holds down: the
cap stops there, and `limit-why` is what a person is told. `least` is its other end: the scale goes on
below it for the meter beside it, and the fader's own line ends there.

## pro-pad

A form gets `x,y`. Both numbers in its head can be typed, with Tab between them.

## pro-field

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

## pro-icon

With no `label` it is only for the eye, and a screen reader passes it. `registerIcons({ mine:
'<path d="…"/>' })` adds drawings of your own, 16 by 16.
