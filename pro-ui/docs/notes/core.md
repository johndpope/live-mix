<!-- Written by hand. The build puts it into docs/elements: what stands before the first heading at the head of the page, and the rest under the element of that name. -->

An element of the library is made with nothing that an app cannot have. [Making a
control](../building.md) says how, rule by rule. This page is the list.

## every-element

What stands in a form with a `name` is sent, reset and switched off with it. An element with
no value of its own has nothing to send.

`focus()` on an element whose stops are in it, such as a timeline or a row of tabs, gives the
focus to the first that Tab comes to there.

## your-own

```js
import { ValueElement, drag, named, say, sheet } from 'pro-ui/core';

class MyDial extends ValueElement {
  static props = { ...ValueElement.props, notches: 5 };
  static css = sheet(':host { display: inline-block; width: 48u; } .dial { touch-action: pan-x; }');
  static says = 'A dial with notches.';
  static help = { mouse: [['Drag up', 'More']], finger: [['Drag up', 'More']] };
  build() {
    this.shadowRoot.innerHTML = '<div class="dial" tabindex="0" role="slider"></div>';
    const dial = this.$('.dial'); let at;
    drag(dial, {
      axis: 'y', swipe: 'x',
      start: () => { if (this.refuses()) return false; at = this.position; this.begin(); },
      move: (g) => this.toPosition(at - g.dy / 200, g),
      end: () => this.commit(), cancel: () => this.cancel(), double: () => this.reset(),
    });
    dial.addEventListener('keydown', (e) => this.byKey(e));
  }
  draw() {
    const dial = this.$('.dial');
    dial.textContent = say(this.value, { unit: this.unit });
    dial.setAttribute('aria-label', named(this, 'Dial')); this.aria(dial); this.standing(dial);
  }
}
MyDial.define('my-dial');
```

That is a whole control: it is dragged, reset, typed at with the arrows, sent with a form and
undone as every other.

## helpers

`drag`, `pinch`, `hold` and `wheel` are the only things here that follow a hand. What is made
with them has the gestures of all the rest. They work on any element of the page, such as a plain
`div` that a framework made:

```js
import { drag, readout } from 'pro-ui/core';

const off = drag(row, {
  axis: 'x', swipe: 'y',
  start: () => { from = left; },
  move: (g) => { left = from + g.dx; readout.at(g, `${left} px`); draw(); },
  end: () => { readout.hide(); keep(left); },
  cancel: () => { readout.hide(); left = from; draw(); },
  click: () => choose(row), double: () => open(row),
});
```

- `off()` takes it off, which an effect or a ref in React returns. What is in the hand then
  goes on to its end, and so it does when the element is drawn anew or put in another place. Taken
  off the page, it is told with `end` where it had moved and with `cancel` where it had not.
- A press on a button inside is the drag's as well, and no `click` comes to that, unless `start` gives
  back `false`: `g.path` says what was pressed. So it is for a field, whose words would be marked
  while the element moves. A handler of React's own on the button is too late to stop the press.
- Two clicks are a double click only on the same part. On a plain element all of it is one part,
  and `data-grip` on something in it makes that one of its own.
- While something is moved the keys that work on it, such as the arrows and Delete, do nothing.
  Shift, ⌘, ⌥ and Escape are the hand's.
- What `swipe` leaves to the page, the style has to leave too: `touch-action: pan-y` beside
  `swipe: 'y'`, and `none` where it says nothing.
- `readout` is there once for the whole page. Any `{ x, y }` in the window will do for a place.

## commands

What the library itself does by a key has a name. `setKeys({ split: 'mod+k' })` gives another
key, and the tips, the menus and the sheet of keys say it. What it does not name keeps its own.
