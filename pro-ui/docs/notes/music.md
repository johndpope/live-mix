<!-- Written by hand. The build puts it into docs/elements: what stands before the first heading at the head of the page, and the rest under the element of that name. -->

- Nothing here makes a sound. The elements draw, are played and tell. What sounds is the app's.
- What moves with the sound is made to be set in every frame: `lit-notes`, `progress`, `now`,
  `setLevels()`, `feed()`, `push()`.
- `noteName(60)` is C4, so `low` and `high` count as MIDI does.

## pro-keyboard

- The lower on a key it is pressed, the louder it plays. Each finger plays its own.
- `typing` hears the letters of the computer while no field is typed in.
- `bands` draws ranges under the keys, for a split. Their ends are dragged, or walked with ← →
  and moved with ↑ ↓.
- By the keys, ↑ and → go to the next higher one, ↓ and ← to the next lower one, and PageUp and
  PageDown an octave, also to keys that are out of sight.
- Where not all keys fit, it opens at the lowest that is `chosen`, or where the letters play.

## pro-launch

- With `mode="toggle"` a pad starts when a finger lifts, so that a swipe scrolls. With `gate` and
  `now` it starts as it is touched.
- A pad stands where its `row` and `column` say. One in the slot `row` stands before a row and
  starts it, and one in the slot `column` stands over a column and stops it.
- Pads that do not fit at their least width scroll sideways in the grid.

## pro-pad-button

It is stopped, waits or plays as `state` says, and the app sets that: a press only asks, by
`launch`.

## pro-cells

- Steps are `values`, which a form sends too. Notes are `pro-note` in it, or the property `notes`.
- By the keys, in steps: Space or Enter turns one on, ⌥ ↑ ↓ sets how loud. In notes: Enter adds
  one, ⌥ with the arrows moves it, ⌥ ⇧ ← → makes it longer or shorter, ⌥ ⇧ ↑ ↓ louder or softer.
- One stroke is one `change`.

## pro-device

It takes the face that a plug-in has: a `ground` and an `accent` of its own, on which it writes in
black or white, whichever is read. In a strip it shows its power and its name only.

## pro-chain

A device that is carried to another chain leaves the one with `remove`, where `moved` is said, and
comes to the other with `place`.

## pro-mixer

- A lower one leaves out the sends of its strips first and then their inserts, which are counted
  then. It is 420 points high where nothing else is said.
- With `keeps-one` a low one keeps a line of the effects and one send of each strip, down to about
  280 points, and then a line of the effects, down to its least height. What is behind a line
  scrolls, and how many more effects there are stands in the head of the strip: a press on that
  emits `open`. In the slot `inserts` stand the effects themselves, a `pro-chain`, or one box of
  yours with either in it, or with rows of your own under each other.
- If all strips of such a mixer are `wide`, and none has a number, they have no head at any height: the
  sign stands beside the name, the pan lies, and the loudest stands beside the number of the fader.
- What your app says of one part of a strip, for its own help or its tests, stands on a child that is
  not seen, `<i of="level" data-about="fader"></i>`: every `data-` of it is put on that part. The parts
  are `level`, `pan`, `mute`, `solo`, `record`, `effects` and `peak`.
- Where a low one has no room beside the faders for the second line under the names, `detail`, that
  goes from all its strips.
- Sends stand on one line at the foot of the effects of all strips. A `pro-slider` with `inside` in
  the slot `sends` is a row as wide as an effect, with its name and its number in it.
- The master and the returns are held at its end while the others scroll. Where they would leave
  no room for two other strips that are seen whole, as with wide strips on a phone, they stand last
  in the row and scroll with it. With `master-alone` the returns scroll as the others do, and the
  master is all that is held.
- `setLevels({ bass: -12, drums: { level, rms, right } })` sets the meters of all strips by their
  ids, in every frame.
- A strip that is not heard, by its own mute or by the solo of another, lies on the ground with a
  quiet name. What is heard keeps its plate. Where a solo does it, `Solo: Guest` stands in place of the
  number of its peak, so its M stays for what a hand has muted.
- A peak has no number until something was heard.
- A lower mixer of wide strips has no head over them: the sign stands beside the name, and a strip
  is carried by its name.
- `data-pro-strip="bass"` on a clip or a lane says which strip it sounds through, and that one is
  chosen when the clip or the lane is.

## pro-lfo

`wave(shape, turns, points)` is the height that is drawn, so that a sound can follow the same
line.

## pro-mod

- What can be tied has a `name`. `links` holds the depths by those names, in percent.
- Resting the plug on a control takes hold of it. From there up and down sets how far.

## pro-map

- A control counts when it has a `name` or a `data-pro-map`. The parts of a strip are
  `drums.value`, `drums.pan` and `drums.muted`, and those of an LFO `name.rate` and `name.depth`.
- Its app hears the hardware. It answers `learn` with `bind(name, 'CC 74')`, and passes on what the
  hardware says with `setByPosition(name, 0.4, { takeover: true })`. With `takeover` the control waits
  until the hardware comes past where it stands.

## pro-display

The app draws, and the element gives it the canvas, the clock, the colours and the values of the
controls it is bound to:

```js
display.paint = (ctx, { w, h, values, colour }) => {
  ctx.fillStyle = colour('accent');
  ctx.fillRect(0, h, w * values.x / 100, -h * values.y / 100);
};
```

The controls tell their own `input` and `change`, and what is drawn follows them.

## pro-trace

`push(value)` adds to what was. `feed(samples)` with `scope` shows a wave that stands still.

## pro-eq

`feed(levels, { rate, before })` draws the sound behind the line. `response(bands, frequencies)`
gives the same line as numbers.

## pro-dynamics

`transfer(level, { threshold, ratio })` gives what the line shows, as a number.

## pro-envelope

`now` holds where each voice is, one number for each. `place('decay', 0.5)` makes such a number.
