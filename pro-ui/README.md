# Pro UI

Controls for professional software, as web components: knobs and faders, a timeline, a
mixer, a picture to work on, and the panels, menus and lists around them. There are
104 elements, 438 KB gzipped for all of them, or [the parts](#the-parts) you use. They
need nothing else. The same markup works in a Rails view, in React and in plain HTML,
with a mouse, with keys and with fingers.

- [Plain HTML](#in-plain-html), [Rails](#in-rails), [React](#in-react)
- [What a hand does](#what-a-hand-does), [forms](#forms), [undo](#undo), [help](#help)
- [Sizes, iPhone and iPad](#sizes-iphone-and-ipad), [colours](#colours)
- [The parts](#the-parts) and [every element](docs/elements/README.md)
- [What it has run in, and what is missing](#what-it-has-run-in)

## In plain HTML

Copy `dist/pro-ui.js` and `dist/pro-ui.css` to where your files are served from. The script
is a module and needs no build.

```html
<!DOCTYPE html>
<html lang="en">
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <title>A filter</title>
  <link rel="stylesheet" href="/pro-ui.css">
  <script type="module" src="/pro-ui.js"></script>

  <pro-knob id="cutoff" label="Cutoff" value="800" min="20" max="20000" taper="log" unit="Hz" default="1000"></pro-knob>
  <p id="heard"></p>

  <script type="module">
    const knob = document.querySelector('#cutoff'), heard = document.querySelector('#heard');
    knob.addEventListener('input', () => { heard.textContent = `Now ${Math.round(knob.value)} Hz`; });
    knob.addEventListener('change', ({ detail }) => { heard.textContent = `From ${Math.round(detail.from)} to ${Math.round(detail.to)} Hz`; });
  </script>
</html>
```

`input` comes while it moves, and `change` comes once, when it is done. That is so for every
element. What is `hide-label` in markup is `hideLabel` in a script. The stylesheet has the sizes and
the colours. A page without it gets them from the script, a moment later.

In TypeScript `document.querySelector('pro-knob')` is a `ProKnob`, and its events are known
with what they tell.

## In Rails

Put the two files where your app keeps such things, with an import map in
`vendor/javascript/pro-ui.js`, `pin "pro-ui"` in `config/importmap.rb` and `import "pro-ui"` in
`application.js`. In a view an element is a tag as any other:

```erb
<%= form_with model: @track do |f| %>
  <%= tag.pro_fader label: "Level", name: f.field_name(:gain), value: @track.gain, min: -60, max: 6, unit: "dB" %>
  <%= tag.pro_switch label: "Mute", name: f.field_name(:muted), on: @track.muted?, "off-value": "0" %>
  <%= tag.pro_button "Save", type: "submit", kind: "first" %>
<% end %>
```

A form gets them as it gets its own fields, and no script of yours is needed for that. Rails
writes yes and no as `on="true"` and `on="false"`, which is right. It keeps `_` in the name of an
attribute, so write `"off-value":` and not `off_value:`.

What stands in an element is markup too:

```erb
<pro-timeline length="<%= @edit.duration %>" fps="30">
  <% @edit.lanes.each do |lane| %>
    <pro-lane label="<%= lane.name %>">
      <% lane.clips.each do |clip| %>
        <%= tag.pro_clip id: dom_id(clip), label: clip.name, start: clip.starts_at, end: clip.ends_at %>
      <% end %>
    </pro-lane>
  <% end %>
</pro-timeline>
```

A hand that drags a clip to another lane moves the element there and tells `change`. The page is
what counts, and your script sends the change to the server.

## In React

Import it once. In TypeScript `pro-ui/react` also gives JSX the names of all elements, with their
attributes and events. The stylesheet is `pro-ui/pro-ui.css` in the package.

```tsx
import 'pro-ui/react';
import { useState } from 'react';

export function Threshold({ onSave }: { onSave(db: number): void }) {
  const [db, setDb] = useState(-24);
  return (
    <pro-knob label="Threshold" value={db} min={-60} max={0} unit="dB" default={-18}
      onInput={(e) => setDb(e.currentTarget.value)}
      onChange={(e) => onSave(e.currentTarget.value)} />
  );
}
```

- `onInput` and `onChange` are React's own. What they tell beyond the value, such as `from` and
  `to`, is in `e.nativeEvent.detail`.
- The other events are written with `on` and their name as it is: `onpick`, `onrefused`,
  `onclose-tab`. Those have `e.detail`.
- Lists and functions go in as properties: `<pro-picker items={fonts} />`.
- A control shows what a hand did until your state says otherwise. With `controlled` it shows what
  your state says and nothing else, so a choice you refuse is never seen: `<pro-select controlled
  value={font} onbeforechange={(e) => choose(e.detail.to)}>`.

An app that keeps the clips, notes, lines or tabs itself, as React does, says so once with
`data-pro-controlled`, on its root:

```tsx
import 'pro-ui/react';
import { useState } from 'react';

export function Effects() {
  const [order, setOrder] = useState(['Gate', 'Delay', 'Room']);
  return (
    <div data-pro-controlled="">
      <pro-chain moves label="Effects" onChange={(e) => setOrder(e.nativeEvent.detail.to)}>
        {order.map((name) => <pro-device key={name} value={name} label={name} />)}
      </pro-chain>
    </div>
  );
}
```

Without it a hand moves the elements themselves, as in Rails and in plain HTML. With it they are
back where they were before `change` is told, and your list moves them. So change the list at
`change`, and not at `input`, which only tells what it looks like for now. An undo is told as a
`change` too.

On a server the package loads and does nothing, so React can draw the page there. As that page
comes alive in the browser React gives an element its `onInput`, `onChange` and `onClick`, and no
more. Its own events, and what is a list or a function, come only with a later drawing. So draw
what needs those once the page is there:

```tsx
import 'pro-ui/react';
import { useEffect, useState } from 'react';

export function Fonts({ fonts }: { fonts: { value: string; label: string }[] }) {
  const [here, setHere] = useState(false), [font, setFont] = useState('inter');
  useEffect(() => setHere(true), []);
  return here && <pro-picker label="Font" value={font} items={fonts} onpick={(e) => setFont(e.detail.value)} />;
}
```

A server also writes the name of an attribute as it stands, so write `hide-label` there and not
`hideLabel`. In development React says that some attributes do not match: the elements were there
before it, and wrote on themselves what a screen reader needs. Nothing is lost or drawn twice, and
a built app says nothing. `suppressHydrationWarning` on an element quiets it for that one.

## What a hand does

One function follows the pointer for every element, so what a person learns on a knob is true of
a clip.

| Do | What happens |
| --- | --- |
| Drag up or right | More |
| Take a knob by its ring and go round | The hand stays under the pointer, finer the further out |
| ⇧ while dragging | Ten times finer |
| ⌘ while dragging, Ctrl elsewhere | No snapping |
| Esc while dragging | Everything is back as it was, and that is no step of the undo |
| Double-click, or ⌥ click | Back to the default, or opens a thing |
| Click a number | Type one, or a sum: `1920/2`, `1.2k`, `01:02:15` |
| ↑ ↓, Page Up, Page Down, Home, End | A step, ten steps, the ends |
| Wheel | Turns what has the focus, and nothing else |
| Right-click | What can be done here |

| With a finger | What happens |
| --- | --- |
| Drag along a control | The same. The page scrolls the other way |
| Pull away from a fader or a slider | Half, a quarter, a tenth of the speed |
| Double-tap | Back to the default |
| Hold still, then let go | The menu of a right click, or the name of a button |
| Hold still, then drag | Picks up a clip or a line. In an empty place it draws a box |
| Two fingers | Turn a knob, zoom a timeline, move and size a box |

[docs/gestures.md](docs/gestures.md) says why each is as it is.

## The same words everywhere

Who knows one element guesses the next. `label` is what a person reads and `value` which one it is.
`on` is switched on, `selected` is chosen among others, and `open` is unfolded or shown. What opens
has `show()` and `close()`. `color` takes 1 to 8 or any colour of CSS, and `busy` takes yes or the
words for it.

| Event | When | `event.detail` |
| --- | --- | --- |
| `input` | As it moves | `{ value }` |
| `change` | Once, when it is done | `{ from, to }`, or with `prop` both as `{ [prop]: value }` |
| `choose`, `pick` | Something is chosen, or run | `{ value, values }`, `{ value }` |
| `fold`, `closed` | It folded, or closed | `{ open, value }`, `{ how, value }` |

What may be refused with `preventDefault()` says so in [its table](docs/elements/README.md).

## Forms

An element with a `name` is sent with its form, goes back with a reset, and is off in a
`<fieldset disabled>`. A switch or a check that is off sends nothing, as the browser's own, or its
`off-value`. A slider with two ends sends `10,40`. A `pro-text` that is `needed`, or whose `check`
says what is wrong, holds the form back. A `<label for>` names an element and presses it.

```html
<form id="export">
  <pro-text label="Name" name="title" value="Take 3" needed></pro-text>
  <pro-slider label="Range" name="range" low="10" high="40" max="60"></pro-slider>
  <pro-check label="Captions" name="captions" on></pro-check>
  <pro-button type="submit" kind="first">Export</pro-button>
</form>
```

## Undo

One line gives every element on the page an undo, with ⌘Z and ⇧⌘Z:

```js
import { ProUndoStack } from '/pro-ui.js';
const history = new ProUndoStack();
```

A whole drag is one step, and so is a run of keys or of the wheel.
`history.push({ label, undo, redo })` adds a step of your own. `pro-undo` and `pro-history` show it.
In React make it in an effect, and end it there with `history.end()`.

To put back one thing by yourself, `element.restore(detail.from)` takes back what a `change` told.

## Help

Resting on a control says its name and its key. Holding ⌥ says all of it: what it does, how it
is worked, and why it is off. ⌘/ explains whatever is pointed at, and with a finger whatever is
tapped. ⇧⌘/ asks How do I…? and shows where the answer is. What an element is and how a hand works
it, it says itself. What a thing does in your app you write once, in one book:

```js
import { help } from '/pro-ui.js';
help.add({ split: { label: 'Split', how: 'Cuts the clip at the playhead in two.', keys: 's', words: ['cut'] } });
```

```html
<pro-button data-pro-help="split" icon="cut" label="Split" keys="s"></pro-button>
<pro-help keep="my-app"></pro-help>
```

`help.check()` in a test of yours says what has no words yet. `help.show('split')` opens what the
thing is in and points at it, for a tour or for an agent. [docs/help.md](docs/help.md) has all of
it.

## Sizes, iPhone and iPad

With the `viewport` line of the example above a page fills the screen up to its round corners, and
nothing else is needed. Where the pointer is a finger, what is pressed is 44 points high or stands
44 apart, and text and controls are larger.

| Say | For |
| --- | --- |
| `--pro-scale: 1.15` | Everything larger or smaller by one factor: text, controls and spaces |
| `data-pro-size="finger"`, `"mouse"` | One of the two sizes, whatever the device, on the page or on a part of it |
| `data-pro-dense` | Less room between things, on the page or on a part of it |
| `followTextSize()` | The scale follows the text size that is set on the iPhone or iPad |

A panel beside the work needs a place to go on a small screen. In a `pro-drawer` it stands beside
the work in a wide window. In a narrow one it comes from below, and is dragged taller or flicked
away by its head:

```html
<pro-split fold-under="900" size="300" unit="px" from-end>
  <main slot="a">The picture <pro-button data-pro-opens="adjust">Adjust</pro-button></main>
  <pro-drawer slot="b" id="adjust" label="Adjust"><pro-knob label="Light" value="40"></pro-knob></pro-drawer>
</pro-split>
```

## Colours

Every colour and size is a variable that begins with `--pro-`. Set them at your root:

```css
:root { --pro-accent: #e63946; --pro-on-accent: #fff; --pro-row: 28px; }
```

`data-pro-scheme="graphite"` is the dark scheme and `"paper"` the light one, on the page or on any
part of it. With `"own"` or `"own-light"` the scheme is made from three colours of yours,
`--pro-ground`, `--pro-text` and `--pro-accent`. [tokens.css](src/tokens.css) has all of them, each with
what it is for. The elements are drawn in shadow roots, so no class of the app reaches inside.

## On a strict page

- A Content-Security-Policy of `style-src 'self'` and `script-src 'self'` is enough. Nothing in
  here writes a style into markup. Link `pro-ui.css` as a file.
- A reset such as `* { margin: 0; padding: 0; border: 0 }` leaves every element its space and its
  edge.
- In the colours of a person's own system (`forced-colors`) every token is one of those colours.
- What an element names in `for` it finds by its id in the component it stands in, then around
  that, and at last in the page.

## The parts

An app that needs less loads the parts it uses, `import 'pro-ui/numbers'`, or
`dist/parts/numbers.js` in plain HTML. What they share is in files beside them that are loaded once.
Each size below is that of the part with all it brings along, so two parts together are smaller
than their sum. Load the whole or the parts, and not both, or the page pays twice.

<!-- parts: the build writes this table -->
| Part | KB gzipped | What is in it |
| --- | --- | --- |
| [Numbers](docs/elements/numbers.md) `pro-ui/numbers` | 87 | `pro-knob` `pro-fader` `pro-slider` `pro-field` `pro-pad` `pro-icon` |
| [Press](docs/elements/press.md) `pro-ui/press` | 136 | `pro-button` `pro-switch` `pro-segment` `pro-select` `pro-item` `pro-menu` `pro-tap` `pro-jog` `pro-group` `pro-text` `pro-search` `pro-check` `pro-option` `pro-options` `pro-chip` `pro-tile` `pro-tiles` `pro-swatch` `pro-colour` `pro-picker` |
| [Time](docs/elements/time.md) `pro-ui/time` | 189 | `pro-timeline` `pro-lane` `pro-clip` `pro-transition` `pro-mark` `pro-ruler` `pro-overview` `pro-zoom` `pro-automation` `pro-keyframe` `pro-time` `pro-transport` |
| [Music](docs/elements/music.md) `pro-ui/music` | 185 | `pro-keyboard` `pro-display` `pro-trace` `pro-pad-button` `pro-launch` `pro-device` `pro-chain` `pro-lfo` `pro-mod` `pro-note` `pro-cells` `pro-strip` `pro-mixer` `pro-map` `pro-band` `pro-eq` `pro-dynamics` `pro-envelope` `pro-bars` |
| [Picture](docs/elements/picture.md) `pro-ui/picture` | 181 | `pro-stage` `pro-box` `pro-path` `pro-curve` `pro-scrub` `pro-wave` `pro-scopes` `pro-word` `pro-speaker` `pro-words` `pro-compare` `pro-viewer` |
| [Frame](docs/elements/frame.md) `pro-ui/frame` | 197 | `pro-meter` `pro-state` `pro-badge` `pro-keycap` `pro-empty` `pro-value` `pro-progress` `pro-jobs` `pro-dialog` `pro-popover` `pro-ask` `pro-drawer` `pro-split` `pro-tabs` `pro-line` `pro-list-head` `pro-list` `pro-panel` `pro-row` `pro-pages` `pro-palette` `pro-bar` `pro-trail` `pro-notice` `pro-toasts` `pro-info` `pro-hints` `pro-help` `pro-undo` `pro-history` `pro-keys-sheet` `pro-entry` `pro-log` `pro-drop` `pro-file` |
| [Core](docs/elements/core.md) `pro-ui/core` | 52 | What they are made with, for a control of your own |
<!-- /parts -->

The page of a part has an example, the attributes, the properties, the methods and the events of
each of its elements. `demo/index.html` has all of them to try.

## A control of your own

The core is what the elements are made with, and it is there for an app too. `drag`, `pinch` and
`hold` alone give the same gestures to anything:

```js
import { drag } from '/pro-ui.js';
const dot = document.querySelector('#dot'); let x = 0;
drag(dot, {
  start: () => { x = dot.offsetLeft; },
  move: (g) => { dot.style.left = `${x + g.dx}px`; },
  cancel: () => { dot.style.left = `${x}px`; },
});
```

[core.md](docs/elements/core.md) has a whole control as an example, and
[building.md](docs/building.md) every rule that one keeps to.

## What stays the app's own

This is a set of controls, and not the look of an app. A picture that is about one app's subject
stays in that app: a gong, a tape, a room seen from above, the case of a plug-in. Moving to these
controls brings it along, and it is never swapped for a plain one. The controls stand around it.

- `pro-display` gives such a picture its canvas, its clock, its colours and its handles, and the
  app draws in it.
- `pro-device` takes a `ground` and an `accent`, and a knob a `cap`, for a plug-in with a face of
  its own.
- `pro-pad` holds two numbers under one point, for where a sound stands in a room.

The words of the app are its own too. What an element says by itself, such as Undo or why a drag
is refused, is short and in English.

## What it has run in

It was built and tested in Chromium, with fingers as touches that are sent to it, and in
WebKitGTK 2.52, the engine of Safari on Linux, without the fingers.

An early version ran in a `WKWebView` in a small app on two Macs, where few of the controls were
used. It has not run in Safari itself, on a real iPhone or iPad, or in Firefox, and
nobody has listened to it with a screen reader. By what it is written with (`light-dark()`,
`:state()`, popovers) it needs Safari 17.5 or later. The Rails examples ran with Action View 8.1,
and not in a whole app. The React examples ran with React 19.

What is known to be missing:

- A drag stops at the edge of the screen: the pointer is not locked.
- A clip is moved without dragging by keys (← →, `[` `]`). An app that must meet WCAG 2.5.7 also
  shows its start and its end as fields.
- The words of the library itself cannot be translated yet, and it is laid out from left to right
  only.

## Working on it

`node build.mjs` writes `dist`, the types, the pages in `docs/elements`, and the sizes in this file.
It needs rolldown. `node --test test/*.test.mjs` runs the tests, which need Playwright.
[docs/building.md](docs/building.md) says how an element is made.
