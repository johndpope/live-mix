<!-- Written by hand. The build puts it into docs/elements: what stands before the first heading at the head of the page, and the rest under the element of that name. -->

What stands in a form sends itself under its `name`. A switch or a check that is off sends
nothing, as the browser's own, unless it has an `off-value`.

## pro-button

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

## pro-switch

With `busy` the word beside it says where it is going, so set `on` once it is there. What `failed`
says stands beside it in place of Off.

## pro-segment

It is for up to five choices that fit in view. More are a `pro-select`. By the arrows its
`change` comes half a second after the last key. In an app that hears its keys itself
(`data-pro-keys="shown"`) the arrows are its own after a press, until Tab leads here. The one that is live says Live after its name, or by a
sign at its corner where that has no room.

`controlled` and drawings of your own are as in a [select](#pro-select). When it is slid over, a
controlled one asks once, for what the hand was on as it let go.

One option that is `disabled` with a `data-why` keeps its place, and says why where it is pressed or
reached. A `data-` word of the page's own on an option stands on the part that is pressed as well,
so an app that asks what was pressed finds it there.

## pro-select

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

## pro-menu

- While it is open it hears the keys beside its lines, but for an app that hears its keys itself
  (`data-pro-keys="shown"`).
- An app that keeps itself what is ticked and whether it is open writes `controlled`, opens it with
  `show()` and hears `pick` and `closed`. Its button then opens and closes it by itself.
- In a `<div row>` with a field or a number ↑ and ↓ are its own. Tab goes from one such control to
  the next, and out of the menu after the last.
- It is as long as the window has room for, and scrolls past that.
- Fill it at `open`, which says what it was opened on. Under a finger a menu with `opens-on`
  opens when the finger was held still and lets go.

## pro-tap

From the second tap on it has a tempo: the middle one of the last gaps, so one that was late does not
pull it. Its `change` comes once, two seconds after the last tap.

## pro-text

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

## pro-search

It leaves the children of what `for` names where they are and hides those that do not fit. It
finds lines inside a folded folder too, and what was open comes back once it is empty.

## pro-tiles

`pro-list-head` between the tiles makes headings that fold. A tile that is played by the app
has a canvas in its slot `live`, and is told when to begin by `play`.

## pro-colour

Taking a colour from the screen is there only where the browser can do it, which Safari cannot.

## pro-chip

The `aria-label` that a page writes on it is its name in the place of its words: a chip that reads
0:12 can be called Go to 0:12.

## pro-picker

- It draws the lines that are in view, so `items` may be five thousand.
- For the commands of an app use `pro-palette`, and for a short list `pro-select`.
