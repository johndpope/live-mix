<!-- Written by hand. The build puts it into docs/elements: what stands before the first heading at the head of the page, and the rest under the element of that name. -->

- A place or a length is always in seconds, whatever `units` writes.
- A timeline moves, trims and fades what stands in it. What only an app can do, since it makes
  new markup, is asked for by `edit`: a split, a copy, a clip that is painted. An undo of what
  a hand did is one step.
- `pro-ruler`, `pro-overview`, `pro-zoom`, `pro-time` and `pro-transport` find their timeline by
  `for`, and need no script to follow it.

## pro-timeline

```js
timeline.addEventListener('edit', ({ detail }) => {
  if (detail.do === 'split') for (const clip of detail.clips) {
    const right = clip.cloneNode(); right.id = crypto.randomUUID();
    right.start = detail.time; right.offset = clip.offset + detail.time - clip.start;
    clip.end = detail.time; clip.after(right);
  }
});
timeline.addEventListener('remove', ({ detail }) => {
  for (const gone of [...detail.clips, ...detail.marks ?? [], ...detail.transitions ?? []]) gone.remove();
});
```

- After a `remove` that closes the gap, the timeline moves the rest by itself, as `moves` says. An
  app that keeps its own list does that in the list.
- For what plays, set `playing` and `time` from your clock, or give `pro-transport` the player.
- With a finger a clip moves at once when it is chosen, or after it was held still for 0.4
  seconds. Otherwise the finger scrolls. Two fingers zoom.
- `fit()`, `zoomTo()`, `zoomBy()`, `scrollFrom()` and `reveal()` may be called as soon as there is
  a project. A timeline that is not on the page yet, or stands in a panel that is shut, does what
  was asked once it has a size, before it is seen. The same goes for what zooms and scrolls in the
  other elements.
- With `length="auto"` what an app put on it, changed or took off counts at once, so all of a film
  that was only just put in is in view after one `fit()`.
- What an edge or a clip in the hand takes hold of is said at the line: `Snapped to Interview, end`.
  Where there is no room for that, as on a phone, only the name is said.
- While a hand moves, trims, fades, levels or slips a clip, and while the menu of a clip is open, every
  other clip steps back and only what is chosen is lit. At rest all are drawn in full.
- What is chosen is in view when a timeline is first seen and when it gets less room, as a mixer opens
  under it. It does not move while it plays, while something is held, or once a person has scrolled
  since they chose. When the room comes back it goes back to where it was.
- `veils` dims what is not in play, and presses go through it. A veil lies under the words, as a
  range, a fade and a crossfade do, so a name reads as well there as anywhere.
- ⇧Delete takes out what is chosen and closes the gap this once. `ripple` does so always.
- What has `slot="empty"` is seen as long as there is no clip. In little height its words stand
  beside its buttons, or in one line that is cut, or only the buttons are seen.
- `readonly` and `chooses` are two things. What is only read can still be chosen, since what is chosen
  can be opened, copied and told about: a clip, a mark, a lane, a transition and a key alike, by a
  press and by keys, and none of them changes. How a person listens and looks stays theirs. Mute,
  Solo and the eye of a lane work and tell `change`, and a lane is folded and all of it zoomed.
  Record, Lock, the next take, and whether and how a line of automation is used are off.
- With `chooses="false"` none of them is chosen, a press on a clip does what it does beside it, and
  no `choose` is told. Where a clip may be changed a hand still moves the one it holds. Switched off
  while something is chosen, it lets go of that, and one `choose` with nothing in it tells so. What an
  app itself says is chosen after that, by `selected` or `choose()`, stays until the app takes it back.

```html
<!-- For a player: a press anywhere goes there, and nothing is chosen. -->
<pro-timeline readonly chooses="false" empty-press="seek" length="60">
  <pro-mark slot="marks" time="12" label="Second scene"></pro-mark>
  <pro-lane label="Picture"><pro-clip label="Opening" start="0" end="12"></pro-clip></pro-lane>
</pro-timeline>
```

## pro-lane

- Every lane folds to one thin row, by a double click beside its name.
- `link` on neighbours joins their heads with a bracket, for a picture and its sound.
- A finger makes only the lane taller that is chosen.

## pro-clip

- As a clip gets narrower its facts go first, whole, the last one before the others. Then its name
  loses its middle.
- While it records, `push(min, max)` adds to its wave.
- `look="slopes"` draws a change that eases in, holds and eases out, by `fade-in` and
  `fade-out`.
- `roomBefore` and `roomAfter` say how far its ends can still be pulled, by the length of its
  `source`.

## pro-mark

Its presses and its moves are told by the timeline. Going to a mark that has `changed-by` clears
that, and it tells `seen`.

Its sign, its number and its name are there whole or not at all, and only the name is cut to
fewer letters. A mark with an `end` that is too short for them has them beside it, as far as the
next mark. What has no room there either is left out, and stands in its tip and in what is read out.

## pro-automation

- It stands in the slot `under` of a lane, in a clip, or alone with a `length`.
- Keys that are chosen in several rows move, copy and go together, and that is one `change` of
  the timeline with `prop` `keys`.
- A finger is held still on the line for 0.4 seconds before it sets a key, so that a swipe
  scrolls.

## pro-time

It is as wide as the longest there is to say up to the end, so nothing beside it moves while it
plays. With another length it gets wider or narrower. Say a length that is known before play begins.

## pro-transport

What has no room goes into its menu. With `for` it plays a timeline, an audio or a video by itself.
Otherwise the app does what `transport` asks, and sets `playing` and `time`.

A time stands once. While a transport on the page shows the time of a timeline, the timeline leaves it out of
its own corner, and shows it there again once the transport is gone, hidden or has no room for it.
