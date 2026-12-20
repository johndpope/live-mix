<!-- Written by hand. The build puts it into docs/elements: what stands before the first heading at the head of the page, and the rest under the element of that name. -->

- A place on a picture is in percent of it, so that it holds at every size. `size="1920x1080"` on
  the stage makes a person read it in pixels.
- `pro-scrub`, `pro-wave`, `pro-words` and `pro-scopes` follow a player by `for`, and move it.

## pro-stage

- The picture stands in it as any markup does: an `img`, a `video` or a `canvas`, and the boxes
  after it, the last one on top.
- With `tool="arrow"` and its like a hand draws, and `draw` says what. Its `mark` has the
  attributes of a `pro-box` that looks the same.
- Copying, pasting, taking out and what lies over what is asked for by `edit`.
- With `for` a `pro-list` and the stage light each other: a line that is pointed at shows its box.

## pro-box

- With `crop`, or after a double click on a picture, the hand is on the picture inside the box.
  Enter keeps that and Escape does not.
- With `is-text` its words are written where they stand.
- Two fingers on it move, size and turn it.

## pro-path

It stands in a `pro-stage` beside the box that it moves.

## pro-curve

`behind` is a histogram under the line, of any length. `channels` gives several lines of which one is
worked on. An `aria-label` of the page is its name for a screen reader, in the place of the `label`
that is drawn.

## pro-scrub

`frames` gives the address of a small picture for a time, which is shown over the line.

## pro-wave

- With `for` it reads the time of the player. `peaks` are the app's to work out:
  `peaks()` in the core reads any list of numbers.
- `hits` are the seconds that an end is pulled to. An app that has the sound can give `crossing`, a
  function from a time to the nearest one where the wave goes through nought, so that a cut does not
  click.

## pro-scopes

Of a canvas it is told by `read()` that something new was drawn, or it reads all the time with
`live`. It can only read a picture that the page may read: one from another site needs CORS.

## pro-words

```js
talk.words = [{ id: 1, text: 'Good', start: 0.2, end: 0.5, speaker: 'Ann' }, { id: 2, text: 'morning', start: 0.5, end: 0.9 }];
talk.addEventListener('remove', ({ detail }) => { for (const w of detail.words) if (!w.pause) w.state = 'removed'; talk.words = [...talk.words]; });
```

A `state` is one or more of the words of `pro-word`. What is taken out stays in the text, struck
through, until `hide-removed` hides it. A `pro-search` whose `for` names the transcript finds in it as
is typed, counts, and goes on by Enter and back by Shift and Enter.

## pro-compare

Two videos with `syncs` play, stop and seek together. In `way="mix"` the value is how much of the
second is seen.

## pro-viewer

Its pictures are the `img` and `canvas` in it, with `data-note` for a word beside the name. ← → go
round, ⇧ ← → turn the one on the right, and a finger swipes.
