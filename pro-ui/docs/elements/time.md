# Time

<!-- Written by pages.mjs from the elements, from api.mjs and from docs/notes. Change it there, and run the build. -->

A timeline and what lies on it.

`import 'pro-ui/time'`, or `dist/parts/time.js`. [What the tables say](README.md), and [what every element has](core.md#every-element).

[`pro-timeline`](#pro-timeline) · [`pro-lane`](#pro-lane) · [`pro-clip`](#pro-clip) · [`pro-transition`](#pro-transition) · [`pro-mark`](#pro-mark) · [`pro-ruler`](#pro-ruler) · [`pro-overview`](#pro-overview) · [`pro-zoom`](#pro-zoom) · [`pro-automation`](#pro-automation) · [`pro-keyframe`](#pro-keyframe) · [`pro-time`](#pro-time) · [`pro-transport`](#pro-transport)

- A place or a length is always in seconds, whatever `units` writes.
- A timeline moves, trims and fades what stands in it. What only an app can do, since it makes
  new markup, is asked for by `edit`: a split, a copy, a clip that is painted. An undo of what
  a hand did is one step.
- `pro-ruler`, `pro-overview`, `pro-zoom`, `pro-time` and `pro-transport` find their timeline by
  `for`, and need no script to follow it.

## pro-timeline

Clips on lanes against a ruler, with a playhead, a loop and a range.

```html
<pro-timeline id="cut" length="24" snap grid="auto" style="height: 220px">
  <pro-mark slot="marks" time="6" label="Verse"></pro-mark>
  <pro-lane label="Voice" controls="mute solo">
    <pro-clip id="take-1" label="Take 1" start="1" end="9"></pro-clip>
  </pro-lane>
  <pro-lane label="Music" color="3">
    <pro-clip id="song" label="Song" start="0" end="20" fade-out="3"></pro-clip>
  </pro-lane>
</pro-timeline>
```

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

| Attribute | Takes | At first | What it does |
| --- | --- | --- | --- |
| `length` | `number \| 'auto' \| null` | `60` | How long all of it is, in seconds. `auto` is as long as what is on it. |
| `fps` | a number | `30` | Frames in a second. |
| `zoom` | a number | `20` | Points for one second. |
| `snap` | yes or no | yes | What is moved is pulled to edges, marks, the playhead and the grid. |
| `label` | words | `Timeline` | What a person reads, and its name for a screen reader. |
| `units` | `timecode`, `clock`, `seconds`, `bars` | `timecode` | How a time is written. |
| `tempo` | a number | `120` | Beats in a minute. |
| `meter` | words | `4/4` | How a bar is counted, such as `3/4`. |
| `offset` | a number | `0` | Where the first bar begins, in seconds. |
| `grid` | words |  | What it snaps to: `off`, `auto`, a note such as `1/8T`, or a time such as `0.5s`. |
| `swing` | a number | `0` | How far every second line of the grid comes late, in percent. |
| `end-handle` | yes or no |  | The end of the whole can be dragged on the ruler. |
| `playing` | yes or no |  | It runs. The app moves `time`, and the view follows. |
| `follow` | `page`, `smooth`, `off` | `page` | How the view goes along with the playhead. |
| `follow-waits` | yes or no |  | The person looked elsewhere, so the view waits. It says this itself. |
| `start` | a number |  | Where play starts, drawn as a line. |
| `cue` | a number |  | Where the cue stands, drawn as a line. |
| `empty-press` | `clear`, `seek`, `both` | `clear` | What a press on an empty place does: nothing is chosen any more, the playhead goes there, or both. |
| `empty-drag` | `box`, `range` | `box` | What a drag on an empty place does. |
| `loop` | yes or no |  | It goes round between `loop-start` and `loop-end`. |
| `loop-start` | a number |  | Where the loop begins, in seconds. |
| `loop-end` | a number |  | Where the loop ends, in seconds. |
| `ranges` | yes or no |  | The upper half of the ruler takes a range, for an export or a cut. |
| `range-start` | a number |  | Where the range begins, in seconds. |
| `range-end` | a number |  | Where the range ends, in seconds. |
| `tool` | `select`, `paint`, `erase`, `razor`, `slip`, `automate` | `select` | What the hand has. |
| `paints-over` | yes or no |  | The brush paints over what is there, and `edit` says in `over` what that was. |
| `double` | `erase` |  | With `erase` a double click of the brush takes a clip off. |
| `overlap` | `allow`, `refuse`, `replace` | `allow` | What happens where one clip lies on another. With `replace` what is under it is cut. |
| `ripple` | `off`, `on`, `all` | `off` | What comes after goes along: on the same lane, or on all. |
| `gaps` | yes or no |  | An empty stretch between two clips can be chosen and closed. In the markup `gaps="always"` puts a button in each of them. |
| `edits` | words | `all` | Which keys it hears, by the names of the commands: `all`, or some of them such as `split remove`. |
| `accepts` | words |  | Kinds of things that can be put down here, such as `sound picture`. |
| `head` | a number |  | How wide the heads of the lanes are, in points. |
| `time` | a number | `0` | Where it is now, in seconds. |
| `readonly` | yes or no |  | It is read and not changed. A clip, a mark, a lane and what else stands on it can still be chosen, opened and copied. A person still plays, seeks and looks, and says by Mute, Solo and the eye of a lane what they hear and see. |
| `chooses` | yes or no | yes | What stands on it can be chosen. With `false` nothing is, by a hand or by keys: a press on a clip does what it does beside it, and a mark is still gone to. Switched off, it lets go of what was chosen. |
| `key-step` | a number |  | How far an arrow moves a clip, in seconds or beats. |
| `aside` | yes or no |  | The playhead is drawn as a dashed line, for a place that only looks. |
| `cuts` | yes or no |  | Every cut has a button that asks for a transition. |
| `lane-scale` | a number | `1` | How much taller all lanes are. |
| `wheel` | `time` |  | With `time` a plain wheel goes along in time, and with Shift from lane to lane. |

| Property | Type | What it holds |
| --- | --- | --- |
| `lanes` | `ProLane[]` | All lanes, from the top. Only to read. |
| `clips` | `ProClip[]` | All clips. Only to read. |
| `marks` | `ProMark[]` | All marks. Only to read. |
| `chosen` | `ProClip[]` | The clips that are chosen. Only to read. |
| `chosenText` | `string` | What is chosen, in words. Only to read. |
| `last` | `number` | How far the playhead can go. Only to read. |
| `whole` | `number` | The zoom at which all of it is in view. Only to read. |
| `looped` | `Looped` | The loop as `restore` takes it. Only to read. |
| `tempos` | `{ time: number; tempo?: number; meter?: string }[]` | Changes of tempo and meter on the way. |
| `places` | `{ time: number; label?: string; weight?: number }[]` | Places of the app's own that pull, after all others. |
| `veils` | `{ start: number; end: number; lane?: ProLane }[]` | Stretches that are not in play. They are dimmed, on one lane or on all. |
| `format` | `TimeWords \| null` | The app's own words for a time. |
| `brush` | `Brush \| null` | What the brush paints. |
| `rangeLanes` | `ProLane[] \| null` | The lanes that the range is on. `null` is all. |
| `view` | `TimelineView \| undefined` | How large the part of it is that is seen. It is not there until the timeline has a size. |

| Method | What it does |
| --- | --- |
| `restore(value: any): void` | Puts back what a `change` told, its `from` or its `to`: clips, marks, the order of lanes, the loop or keys. |
| `seek(time: number, free?: boolean): void` | Puts the playhead there and tells `seek`. With `free` on no frame and no place that pulls. |
| `zoomTo(zoom: number, left?: number): void` | Zooms to so many points for a second, and scrolls to `left`, in points from the beginning. For a time that is `time * zoom`. |
| `zoomBy(by: number, x?: number \| null, dx?: number): void` | Zooms so many times. What is under `x` of the window stays there. |
| `zoomStep(way: number): void` | One step nearer (1) or further (−1), about the playhead. |
| `fit(from?: number, to?: number): void` | All of it, or a part, as wide as there is room. All of it does not scroll sideways then. |
| `reveal(time?: number, how?: 'nearest' \| 'middle'): void` | Brings a time into view. Without one, the playhead. |
| `scrollFrom(time: number): void` | Moves the view, so that it begins at this time. |
| `goOn(): void` | The view follows the playhead again. |
| `at(x: number): number` | The time under a place of the window. |
| `x(time: number): number` | Where a time stands in the window. |
| `choose(clip: ProClip \| null, more?: boolean): void` | Chooses a clip, or none. With `more` beside the others. |
| `taller(by: number): void` | All lanes one step taller (1) or lower (−1). |
| `frame(time: number): number` | The time of the frame that is nearest to this one. |
| `measure(): void` | Reads its size anew, now. It does so by itself when its size changes. |
| `setLoop(loop: Partial<Looped>): void` | Sets the loop as a person does. |
| `setRange(start: number \| null, end: number \| null, how?: { lanes?: ProLane[] \| null; done?: boolean }): void` | Sets the range and tells `range`. |

| Event | `detail` | When |
| --- | --- | --- |
| `grab` | `{ value: unknown }` | A hand takes it. |
| `release` | `{ value: unknown; changed: boolean }` | The hand lets go. `changed` says whether it did anything. |
| `refused` | `{ why: string }` | It is off and was pressed. `why` is the reason, if it has one. |
| `seek` | `{ time: number }` | The person moved the playhead. |
| `zoom` | `{ zoom: number }` | It was zoomed. |
| `follow` | `{ on: boolean }` | The view stops following the playhead, or goes on. |
| `choose` | `{ value: string \| null; values: string[]; clips: ProClip[]; lanes: ProLane[] }` | Other clips or lanes are chosen, by their ids. |
| `input` | `{ value: unknown; prop: 'pieces' \| 'lanes' \| 'loop' }` | As clips move, lanes change places or the loop is dragged. |
| `change` | `{ from: any; to: any; prop: string; how?: string }` | Once, when it is done. It holds what was and what is of every clip, mark and transition it touched, and `how` says what was done: `move`, `start`, `end`, `cross`, `slip`, `fade`, `gain`, `mark`, `transition` or `ripple`. |
| `edit` | `Edit` | Asks for what only the app can do, since the markup is its own: `do` is `add`, `split`, `duplicate`, `erase`, `crop`, `close` or `transition`. |
| `remove` | `{ clips: ProClip[]; marks?: ProMark[]; transitions?: ProTransition[]; close?: boolean; moves?: { clip: ProClip; start: number; end: number }[] }` | These are to go. `moves` are those that close up. |
| `range` | `{ start: number \| null; end: number \| null; lanes: ProLane[] \| null; done?: boolean }` | A stretch of time is chosen. `done` when the hand lets go. |
| `gap` | `{ lane: ProLane; start: number; end: number }` | An empty stretch is chosen. |
| `order` | `{ lane: ProLane; before: ProLane \| null }` | A lane was put before another, or last. |
| `open` | `{ clip: ProClip } \| { transition: ProTransition }` | One was pressed twice, or Enter on it. |
| `mark` | `{ mark: ProMark }` | A mark was gone to. |
| `brush` | `{ clip: ProClip; brush: Brush }` | The brush took this clip as its own. |
| `place` | `Carried & { lane: ProLane \| null; time: number; before: ProLane \| null; clip?: ProClip }` | Something was put down on it. Without a lane it asks for a new one, and `clip` is a placeholder that it fills. |

| Slot | What stands there |
| --- | --- |
| none | Lanes, one under the other. |
| `marks` | Marks on the ruler. |
| `corner` | What stands over the heads, after the time. While a `pro-transport` shows the time of this timeline, the time is there alone and the words here are a heading over the names of the lanes. |
| `add` | A button under the last head, for one lane more. |
| `range` | What can be done with a range. It stands beside it. |
| `empty` | What to do while there is nothing on it yet. |
| `foot` | A row under all of it, for an overview. |

| With a mouse and keys | What happens |
| --- | --- |
| Drag | Moves a clip, or draws a box |
| Drag an end | Trims it |
| ⌥ drag | Copies it |
| ⌘ wheel | Zooms |
| ⇧ | Finer |
| ⌘ | No snapping |
| Esc | Puts it back |
| **With a finger** |  |
| Drag | Scrolls |
| Tap, then drag | Moves a clip |
| Hold, then drag | Moves it, or draws a box |
| Two fingers | Zoom |

## pro-lane

A row of the timeline: a track, a layer, or the marks.

```html
<pro-lane label="Voice" note="2 takes" controls="mute solo lock" color="2" rows="auto"></pro-lane>
```

- Every lane folds to one thin row, by a double click beside its name.
- `link` on neighbours joins their heads with a bracket, for a picture and its sound.
- A finger makes only the lane taller that is chosen.

| Attribute | Takes | At first | What it does |
| --- | --- | --- | --- |
| `label` | words |  | What a person reads, and its name for a screen reader. |
| `kind` | `marks`, `group` or another |  | What it holds. `marks` holds marks only, `group` holds lanes of its own, and a word of yours keeps clips from lanes of another kind. |
| `note` | words |  | A few words beside the label. |
| `icon` | words |  | A drawing, by its name: `iconNames()` lists them. |
| `color` | 1 to 8, or a CSS colour |  | 1 to 8 of the scheme, or any CSS colour. |
| `height` | a number |  | How high it is, where a lane is 48. |
| `selected` | yes or no |  | It is chosen among others. |
| `controls` | some of `mute`, `solo`, `record`, `eye`, `lock`, `fold` |  | The buttons on its head. Those that have no room are in a menu. |
| `muted` | yes or no |  | It is not heard. |
| `solo` | yes or no |  | Only this one is heard. |
| `armed` | yes or no |  | It is ready to record. |
| `shown` | yes or no | yes | It is seen. With `false` its eye is shut. |
| `locked` | yes or no |  | It stays as it is. |
| `silent` | yes or no |  | It is not heard, since another lane is solo. |
| `open` | yes or no | yes | It is unfolded. Folded it is one thin row. |
| `rows` | words | `1` | So many rows, one over another, or `auto` for as many as its clips need. |
| `tiles` | yes or no |  | Its clips stand edge to edge, as states do. |
| `magnetic` | yes or no |  | It holds its clips together: no gap stays. |
| `thin` | yes or no |  | It is a low one. |
| `empty` | words |  | What it says while nothing is on it. |
| `link` | words |  | Neighbours with the same word have one bracket over their heads. |

| Property | Type | What it holds |
| --- | --- | --- |
| `clips` | `ProClip[]` | What stands on it. Only to read. |
| `marks` | `ProMark[]` | The marks on it. Only to read. |
| `kids` | `ProLane[]` | The lanes of a group. Only to read. |
| `isGroup` | `boolean` | It is a group. Only to read. |
| `bands` | `Band[]` | What is said about it over time, behind the clips. `value` from 0 to 1 is how high it is, and `sure` how sure: `false` is hatched, `null` was not looked at yet. |
| `faults` | `Fault[]` | What is wrong with it, on its foot and in a strip under the ruler. A press goes there. |
| `heads` | `Playhead[]` | Playheads of its own. They may be set in every frame. |

| Method | What it does |
| --- | --- |
| `rename(): void` | Lets the person type its name. |
| `restore(value: Partial<ProLane>): void` | Puts back what a `change` told. |

| Event | `detail` | When |
| --- | --- | --- |
| `grab` | `{ value: unknown }` | A hand takes it. |
| `release` | `{ value: unknown; changed: boolean }` | The hand lets go. `changed` says whether it did anything. |
| `input` | `{ value: unknown; prop: string }` | As it changes. |
| `change` | `{ from: Record<string, any>; to: Record<string, any>; prop: string; alone?: boolean }` | Its name, its height or one of its buttons. `alone` where the button was pressed with Option: then the app turns the others off. |
| `fold` | `{ open: boolean; value: string; lane: ProLane }` | It was folded or opened. |
| `fault` | `{ lane: ProLane; fault: Fault }` | A fault was pressed. |

| Slot | What stands there |
| --- | --- |
| none | Clips, transitions and marks, and in a group its lanes. |
| `tools` | More on its head. |
| `meter` | A level under its name, where the lane is high enough. |
| `under` | Rows of `pro-automation`. |

Parts that [the help](../help.md) of an app can speak of: `mute` `solo` `record` `hide` `lock` `fold` `height`.

| With a mouse and keys | What happens |
| --- | --- |
| Click the head | Chooses the lane |
| Drag the head | Puts it in another place |
| Drag its lower edge | Makes it taller |
| Double-click the name | Names it |
| Double-click beside it | Folds it to one thin row, and back |
| ⌥ click a button | Only this lane |
| **With a finger** |  |
| Tap the head | Chooses the lane |
| Hold the head, then drag | Puts it in another place |
| Drag the grip beside it, once chosen | Makes it taller |
| Double-tap beside the name | Folds it, and back |

## pro-clip

A piece of sound, picture or anything else that lasts, on a lane.

```html
<pro-clip id="take-2" label="Take 2" start="4" end="11.5" offset="1.2" source="30" fade-in="0.3" note="96 bpm" takes="3" chosen-take="2"></pro-clip>
```

- As a clip gets narrower its facts go first, whole, the last one before the others. Then its name
  loses its middle.
- While it records, `push(min, max)` adds to its wave.
- `look="slopes"` draws a change that eases in, holds and eases out, by `fade-in` and
  `fade-out`.
- `roomBefore` and `roomAfter` say how far its ends can still be pulled, by the length of its
  `source`.

| Attribute | Takes | At first | What it does |
| --- | --- | --- | --- |
| `label` | words |  | What a person reads, and its name for a screen reader. |
| `start` | a number | `0` | Where it begins, in seconds. |
| `end` | a number | `1` | Where it ends, in seconds. |
| `color` | 1 to 8, or a CSS colour |  | 1 to 8 of the scheme, or any CSS colour. |
| `selected` | yes or no |  | It is chosen among others. |
| `locked` | yes or no |  | It stays as it is. |
| `peaks` | `PeaksOf \| null` |  | The wave of its whole source. In the markup numbers from 0 to 1, parted by commas. |
| `offset` | a number | `0` | Where in its source it begins, in seconds. |
| `source` | a number |  | How long its source is. It cannot be made longer than that. |
| `rate` | a number | `1` | How fast its source runs. |
| `reversed` | yes or no |  | It runs backwards. |
| `stretch` | yes or no |  | Its end stretches it, and does not show more of it. |
| `loops` | yes or no |  | Its source goes round for as long as the clip lasts. |
| `row` | a number | `0` | On which row of its lane, from 0. |
| `row-span` | a number | `1` | So many rows high. |
| `note` | words |  | A few words after its name, such as `96 bpm`. |
| `tags` | `string \| Tag[]` |  | Short facts after its name, parted by `\|`. They go first where it is narrow. |
| `look` | `media`, `plate`, `ghost`, `span`, `slopes`, `ramp`, `notes` | `media` | How it is drawn: a piece of media, a plain plate, something that is not there yet, a stretch, a change that eases in and out, a rise from `from-level` to `to-level`, or notes. |
| `from-level` | a number | `0` | Where a ramp begins, from 0 to 1. |
| `to-level` | a number | `1` | Where a ramp ends, from 0 to 1. |
| `picture` | words |  | The address of a small picture. |
| `icon` | words |  | A drawing, by its name: `iconNames()` lists them. |
| `fade-in` | a number | `0` | How long it fades in, in seconds. |
| `fade-out` | a number | `0` | How long it fades out, in seconds. |
| `curve-in` | `equal`, `line`, `slow`, `fast` | `equal` | How it fades in. |
| `curve-out` | `equal`, `line`, `slow`, `fast` | `equal` | How it fades out. |
| `gain` | a number | `0` | How much louder or softer, in dB. |
| `level-line` | yes or no |  | Has a line for its level, which is `gain`. |
| `muted` | yes or no |  | It is not heard. |
| `missing` | yes, or the words for it |  | Its file is not there. A text says so in words of your own. |
| `is-placeholder` | yes or no |  | It is still to come. Something put down on it fills it. |
| `generated` | words |  | Who or what made it, such as `Voice model`. |
| `proposed` | yes or no |  | It is only proposed. |
| `changed-by` | words |  | Who changed it since you last looked. It is gone once the person chooses it. |
| `sounding` | yes or no |  | It sounds now. |
| `upcoming` | yes or no |  | It is the next to sound. |
| `recording` | yes or no |  | It is being recorded. |
| `reading` | a number |  | How much of it is read, from 0 to 1. |
| `failed` | words |  | What went wrong with what was asked for. |
| `link` | words |  | What it goes along with: clips with the same word move together. |
| `away` | a number | `0` | How far it is out of step with what it goes along with, in seconds. |
| `takes` | a number | `0` | So many takes lie behind it. A press goes to the next. |
| `chosen-take` | a number | `1` | Which take it is, from 1. |
| `found` | yes or no |  | It is one that a search found. |

| Property | Type | What it holds |
| --- | --- | --- |
| `lane` | `ProLane \| null` | The lane it stands on. Only to read. |
| `length` | `number` | How long it lasts, in seconds. Only to read. |
| `whole` | `number` | How long its source is. Only to read. |
| `roomBefore` | `number` | How far its start can still go outward, in seconds. Only to read. |
| `roomAfter` | `number` | How far its end can still go outward. Only to read. |
| `behind` | `PeaksOf \| null` | A second wave, as an outline behind the first. |
| `notes` | `{ start: number; length: number; pitch: number }[]` | Notes that are drawn in it, in the time of its source. |
| `hits` | `number[]` | Where in its source something begins. Things snap to these. |
| `frames` | `{ time: number; url: string }[] \| ((time: number) => string) \| null` | Pictures of its source, as a strip. |

| Method | What it does |
| --- | --- |
| `push(min: number, max: number): void` | One more column of its wave, while it is recorded. |
| `turnTake(by: number): void` | Goes to another take. |

| Event | `detail` | When |
| --- | --- | --- |
| `take` | `{ clip: ProClip; from: number; to: number }` | Another take is wanted. |
| `keep` | `{ clip: ProClip }` | What was proposed is to stay. |
| `drop-it` | `{ clip: ProClip }` | What was proposed is to go. |
| `seen` | `{ clip: ProClip }` | One that somebody changed was looked at. |

| Slot | What stands there |
| --- | --- |
| none | A `pro-automation` over it. |

Parts that [the help](../help.md) of an app can speak of: `level`, the line across it.

| With a mouse and keys | What happens |
| --- | --- |
| Drag | Moves it |
| Drag an end | Makes it shorter or longer |
| ⌥ drag | Makes a copy |
| ⌘ | No snapping |
| Double-click | Opens it |
| **With a finger** |  |
| Tap | Chooses it |
| Drag when chosen | Moves it |
| Hold, then drag | Moves it at once |
| Hold | Its menu |

## pro-transition

How one clip turns into the next.

```html
<pro-transition label="Dissolve" start="8.5" end="9.5"></pro-transition>
```

| Attribute | Takes | At first | What it does |
| --- | --- | --- | --- |
| `label` | words |  | What a person reads, and its name for a screen reader. |
| `start` | a number | `0` | Where it begins, in seconds. |
| `end` | a number | `1` | Where it ends, in seconds. |
| `kind` | words |  | What it is called where it has no label. |
| `side` | `both`, `before`, `after` | `both` | Where it lies: over the cut, before it or after it. |
| `selected` | yes or no |  | It is chosen among others. |
| `locked` | yes or no |  | It stays as it is. |

| Property | Type | What it holds |
| --- | --- | --- |
| `lane` | `ProLane \| null` | The lane it stands on. Only to read. |
| `cut` | `number` | Where the two clips meet. Only to read. |

| With a mouse and keys | What happens |
| --- | --- |
| Drag an end | Both ends move alike |
| Double-click | Opens it |
| Delete | Takes it off |
| **With a finger** |  |
| Drag an end | Both ends move alike |
| Hold | Its menu |

## pro-mark

A place in time with a name.

```html
<pro-mark slot="marks" time="12" label="Chorus" number="3" text="Louder from here"></pro-mark>
```

Its presses and its moves are told by the timeline. Going to a mark that has `changed-by` clears
that, and it tells `seen`.

Its sign, its number and its name are there whole or not at all, and only the name is cut to
fewer letters. A mark with an `end` that is too short for them has them beside it, as far as the
next mark. What has no room there either is left out, and stands in its tip and in what is read out.

| Attribute | Takes | At first | What it does |
| --- | --- | --- | --- |
| `time` | a number | `0` | Where it is now, in seconds. |
| `label` | words |  | Its name. |
| `end` | a number |  | Where it ends, for a mark that is a stretch. |
| `color` | 1 to 8, or a CSS colour |  | 1 to 8 of the scheme, or any CSS colour. |
| `number` | words |  | A number or a letter on it. |
| `icon` | words |  | A drawing, by its name: `iconNames()` lists them. |
| `state` | `done`, `proposed`, `sent` |  | What became of it. |
| `text` | words |  | What it says in full, in its tip. |
| `look` | `flag`, `pin`, `notch`, `seam`, `bracket` | `flag` | How it is drawn. |
| `by` | `person`, `agent`, `outside` |  | Who made it. What an agent made is an outline with its sign. |
| `changed-by` | words |  | Who changed it since you last looked. |
| `line` | yes or no |  | A line goes down from it over the lanes. |
| `selected` | yes or no |  | It is chosen among others. |
| `locked` | yes or no |  | It stays as it is. |

| Property | Type | What it holds |
| --- | --- | --- |
| `start` | `number` | The same as `time`. |

| Event | `detail` | When |
| --- | --- | --- |
| `change` | `{ from: { label: string }; to: { label: string }; prop: 'label' }` | It was named. |
| `seen` | `{ mark: ProMark }` | One that somebody changed was gone to. |

| With a mouse and keys | What happens |
| --- | --- |
| Click | Goes there |
| Drag | Moves it |
| Double-click | Names it |
| Delete | Takes it off |
| **With a finger** |  |
| Tap | Goes there |
| Hold, then drag | Moves it |
| Hold | Its menu |

## pro-ruler

The scale of time, or of a picture, with a playhead on it.

```html
<pro-ruler length="30" zoom="24" units="clock" time="4"></pro-ruler>
```

| Attribute | Takes | At first | What it does |
| --- | --- | --- | --- |
| `start` | a number | `0` | The time at its left edge. |
| `zoom` | a number | `20` | Points for one second, or for one of `unit`. |
| `length` | a number |  | How far it can be sought. |
| `units` | `timecode`, `clock`, `seconds`, `bars` | `timecode` | How a time is written. |
| `fps` | a number | `30` | Frames in a second. |
| `tempo` | a number | `120` | Beats in a minute. |
| `meter` | words | `4/4` | How a bar is counted, such as `3/4`. |
| `offset` | a number | `0` | Where the first bar begins, in seconds. |
| `grid` | words |  | What it snaps to: `off`, `auto`, a note such as `1/8T`, or a time such as `0.5s`. |
| `swing` | a number | `0` | How far every second line of the grid comes late, in percent. |
| `time` | a number |  | Where the playhead stands. |
| `down` | yes or no |  | It stands upright. |
| `unit` | `px` |  | With `px` it measures a picture and not time. |
| `step` | a number | `1` | What a pixel ruler goes by. |
| `for` | words |  | The id of the timeline it goes along with. |
| `label` | words | `Playhead` | What a person reads, and its name for a screen reader. |
| `seeks` | yes or no | yes | It can be pressed and dragged. With `false` it only shows. |
| `key-step` | a number |  | How far an arrow goes. |

| Property | Type | What it holds |
| --- | --- | --- |
| `format` | `TimeWords \| null` | The app's own words for a time. |

| Method | What it does |
| --- | --- |
| `at(x: number): number` | The time under a place of the window. |

| Event | `detail` | When |
| --- | --- | --- |
| `input` | `{ value: number }` | As it changes. |
| `seek` | `{ time: number }` | Once, when the hand lets go. With `for` the timeline tells it. |

| With a mouse and keys | What happens |
| --- | --- |
| Press or drag | Moves the playhead |
| ⇧ | Finer |
| ← → | Ten frames, or a step of the grid |
| **With a finger** |  |
| Drag | Moves the playhead |

## pro-overview

The whole piece in one row, with a window on the part that is in view.

```html
<pro-overview for="cut"></pro-overview>
```

| Attribute | Takes | At first | What it does |
| --- | --- | --- | --- |
| `for` | words |  | The id of the timeline it is of. |
| `label` | words | `Whole piece` | What a person reads, and its name for a screen reader. |
| `tall` | yes or no |  | It is higher. |
| `seeks` | yes or no |  | A press moves the playhead, and not the view. |
| `peaks` | `PeaksOf \| null` |  | The wave of the whole, in place of its lanes. |

| Property | Type | What it holds |
| --- | --- | --- |
| `from` | `number` | Where the view begins. Only to read. |
| `to` | `number` | Where the view ends. Only to read. |

| Method | What it does |
| --- | --- |
| `span(from: number, to: number, still?: 'from' \| 'to'): void` | Shows from one time to another. `still` is the end that has to stay. |

| Event | `detail` | When |
| --- | --- | --- |
| `grab` | `{ value: unknown }` | A hand takes it. |
| `release` | `{ value: unknown; changed: boolean }` | The hand lets go. `changed` says whether it did anything. |

| With a mouse and keys | What happens |
| --- | --- |
| Drag the window | Scrolls |
| Drag its end | Zooms |
| Press beside it | Goes there |
| Double-click | Shows all, and back |
| ⌘ wheel | Zooms |
| **With a finger** |  |
| Drag the window | Scrolls |
| Drag its end | Zooms |
| Double-tap | Shows all, and back |

## pro-zoom

How far the timeline is zoomed, and the way back to all of it.

```html
<pro-zoom for="cut"></pro-zoom>
```

| Attribute | Takes | At first | What it does |
| --- | --- | --- | --- |
| `for` | words |  | The id of the timeline it zooms. |
| `label` | words | `Zoom` | What a person reads, and its name for a screen reader. |

| Event | `detail` | When |
| --- | --- | --- |
| `refused` | `{ why: string }` | It is off and was pressed. `why` is the reason, if it has one. |

| With a mouse and keys | What happens |
| --- | --- |
| Click − or + | Zooms about the playhead |
| Click the number | Shows all of it |
| **With a finger** |  |
| Tap − or + | Zooms about the playhead |
| Tap the number | Shows all of it |

## pro-automation

A value that changes over time, as a line with keys.

```html
<pro-automation label="Volume" min="-60" max="6" unit="dB" length="12">
  <pro-keyframe time="1" value="-12"></pro-keyframe>
  <pro-keyframe time="6" value="0" ease="smooth"></pro-keyframe>
</pro-automation>
```

- It stands in the slot `under` of a lane, in a clip, or alone with a `length`.
- Keys that are chosen in several rows move, copy and go together, and that is one `change` of
  the timeline with `prop` `keys`.
- A finger is held still on the line for 0.4 seconds before it sets a key, so that a swipe
  scrolls.

| Attribute | Takes | At first | What it does |
| --- | --- | --- | --- |
| `label` | words | `Automation` | What a person reads, and its name for a screen reader. |
| `min` | a number |  | The least value. Without it that of its `target`, or 0. |
| `max` | a number |  | The most. Without it that of its `target`, or 100. |
| `unit` | words |  | What stands behind the number. |
| `taper` | `linear`, `log`, `db`, `skew` |  | How the range lies along its height. |
| `step` | a number |  | How far one step goes. Without it that of its `target`, or 1. |
| `default` | a number |  | What it is where there are no keys. |
| `color` | 1 to 8, or a CSS colour |  | 1 to 8 of the scheme, or any CSS colour. |
| `value` | a number |  | What it is where there are no keys, for now. |
| `length` | a number |  | How long it is, where it stands by itself. |
| `look` | `points` |  | With `points` its keys are round. |
| `height` | a number |  | How high it is, in points. |
| `show-head` | yes or no |  | It has a head by itself too. |
| `silent` | yes or no |  | It is not heard now, and is drawn dimmed. |
| `on` | yes or no | yes | It works. With `false` the value stays where it is. |
| `target` | words |  | A selector of the control that it moves. |
| `write` | `off`, `read`, `touch`, `latch` | `off` | What a hand on the control does: nothing, only listen, write until it lets go, or write until play stops. |
| `modes` | some of `off`, `read`, `touch`, `latch` |  | Which of these can be chosen on its head. |
| `time` | a number |  | Where the playhead stands, where it is by itself. |
| `playing` | yes or no |  | It runs, where it is by itself. |
| `tool` | `select`, `paint`, `automate` |  | What the hand has. In a timeline that of the timeline. |
| `fps` | a number | `30` | Frames in a second. |
| `units` | `timecode`, `clock`, `seconds`, `bars` | `timecode` | How a time is written. |
| `tempo` | a number | `120` | Beats in a minute. |
| `meter` | words | `4/4` | How a bar is counted, such as `3/4`. |

| Property | Type | What it holds |
| --- | --- | --- |
| `list` | `Key[]` | The keys as an app keeps them. `change` and `restore` hold the same. |
| `points` | `ProKeyframe[]` | The keys, in order. Only to read. |
| `chosen` | `ProKeyframe[]` | The keys that are chosen. Only to read. |
| `control` | `Element \| null` | The control that it moves. Only to read. |
| `here` | `number` | What it is at the playhead. Only to read. |

| Method | What it does |
| --- | --- |
| `valueAt(time: number): number` | What it is at a time. |
| `setHere(value: number): void` | Sets a key at the playhead. |
| `toggleHere(): void` | Adds a key at the playhead, or takes it off. |
| `go(way: number): void` | Goes to the next key (1) or the last one (−1). |
| `resume(): void` | The line has its control again after a hand took it. |
| `restore(value: Key[] \| { on?: boolean; write?: string }): void` | Puts back what a `change` told. |

| Event | `detail` | When |
| --- | --- | --- |
| `grab` | `{ value: unknown }` | A hand takes it. |
| `release` | `{ value: unknown; changed: boolean }` | The hand lets go. `changed` says whether it did anything. |
| `input` | `{ value: Key[] \| boolean \| string; prop?: string }` | As it changes. |
| `change` | `{ from: any; to: any; prop?: string }` | Once, when it is done: two lists of keys, or `on` or `write`. Keys of several rows together are one change of the timeline, with `prop` `keys`. |
| `seek` | `{ time: number }` | An arrow beside the value went to another key, where it stands by itself. |
| `choose` | `{ value: ProKeyframe \| null; values: ProKeyframe[] }` | Other keys are chosen. |

| Slot | What stands there |
| --- | --- |
| none | Keys, as `pro-keyframe`. |

| With a mouse and keys | What happens |
| --- | --- |
| Press the line and pull | Adds a key |
| Double-click | Adds a key, or takes it off |
| ⌥ drag a key | Copies it |
| ⌥ click a key | Takes it off |
| ⌥ drag the line | Moves it up or down |
| Enter on a key | Types its value and time |
| **With a finger** |  |
| Hold the line, then pull | Adds a key |
| Double-tap | Adds a key, or takes it off |
| Hold, then drag | Draws a box |

## pro-keyframe

A value at a time, on a line of automation.

```html
<pro-keyframe time="2" value="40" ease="hold"></pro-keyframe>
```

| Attribute | Takes | At first | What it does |
| --- | --- | --- | --- |
| `time` | a number | `0` | When, in seconds. On a clip from its start. |
| `value` | a number | `0` | The value there. |
| `ease` | `line`, `hold`, `smooth`, `in`, `out` or another | `line` | How it goes on to the next key. Two arms are four numbers, such as `.3,0,.6,1`. |
| `selected` | yes or no |  | It is chosen among others. |

## pro-time

Where it is, large. It is dragged, typed in or only read.

```html
<pro-time value="83.5" fps="25" of="240"></pro-time>
```

It is as wide as the longest there is to say up to the end, so nothing beside it moves while it
plays. With another length it gets wider or narrower. Say a length that is known before play begins.

| Attribute | Takes | At first | What it does |
| --- | --- | --- | --- |
| `value` | a number | `0` | Where it is, in seconds. |
| `max` | a number | no end | The most it can be. With `for` it is the end of what it belongs to. |
| `unit` | words | `time` | It is a time. |
| `units` | `timecode`, `clock`, `seconds`, `bars` | `timecode` | How it is written. |
| `choices` | some of `timecode`, `clock`, `seconds`, `bars` |  | A button beside it goes from one of these to the next. |
| `offset` | a number | `0` | Where the first bar begins, in seconds. |
| `for` | words |  | The id of a timeline, an audio or a video. It goes along with it and moves it. |
| `of` | a number |  | How long the whole is, written after it. |
| `remaining` | yes or no |  | It counts what is left, and a time that is typed with a minus is what is left too. |
| `size` | `small` |  | How large it is. |
| `readonly` | yes or no |  | It only shows. |

It has all that [a control of a number](numbers.md#every-number) has: `name`, `min`, `step`, `default`, `taper`, `signed`, `floor`, `fps`, `digits`, `whole`, `mixed`, `disabled`, `why`, `skew`, `pan-range`, `tempo`, `meter`, `drop` and `label`, and the events `input`, `change` and `refused`. Here `label` is `Position` at first.

| Property | Type | What it holds |
| --- | --- | --- |
| `last` | `number` | How far it can go. Only to read. |

| Method | What it does |
| --- | --- |
| `type(first?: string): void` | Lets the person type a place. |

| Event | `detail` | When |
| --- | --- | --- |
| `grab` | `{ value: number }` | A hand takes it. |
| `release` | `{ value: number; changed: boolean }` | The hand lets go. `changed` says whether it did anything. |
| `units` | `{ value: string }` | It is written another way now. |

| With a mouse and keys | What happens |
| --- | --- |
| Drag sideways | Goes along, a frame for two pixels |
| ⇧ | Finer |
| Click | Types a place: 1:30, +2, −10f |
| ↑ ↓ | The part the caret is in |
| **With a finger** |  |
| Drag sideways | Goes along |
| Tap | Types a place |

## pro-transport

Play, stop, record and what belongs to them.

```html
<pro-transport for="cut" parts="start previous play next loop time" hears-keys></pro-transport>
```

What has no room goes into its menu. With `for` it plays a timeline, an audio or a video by itself.
Otherwise the app does what `transport` asks, and sets `playing` and `time`.

A time stands once. While a transport on the page shows the time of a timeline, the timeline leaves it out of
its own corner, and shows it there again once the transport is gone, hidden or has no room for it.

| Attribute | Takes | At first | What it does |
| --- | --- | --- | --- |
| `for` | words |  | The id of a timeline, an audio or a video that it plays. Without one the app does what `transport` tells. |
| `label` | words | `Transport` | What a person reads, and its name for a screen reader. |
| `parts` | some of `start`, `previous`, `play`, `stop`, `next`, `end`, `record`, `loop`, `follow`, `metronome`, `tap`, `speed`, `time`, `length` | `start play stop` | What stands in it, in this order. What has no room goes into a menu, but never play and stop. |
| `playing` | yes or no |  | It runs. |
| `record-state` | `idle`, `arming`, `waiting`, `on`, `finishing`, `refused` | `idle` | How far recording is. |
| `recorded` | a number |  | How long it has recorded, in seconds. |
| `why` | words |  | Why it cannot record. |
| `loop` | yes or no |  | It goes round. |
| `loop-length` | words |  | How long the loop is, in words. The button then says Loop, and this stands in its tip. |
| `pass` | a number |  | Which time round it is. |
| `follow` | `off`, `on`, `waiting` | `off` | Whether the view follows the playhead. |
| `metronome` | yes or no |  | The metronome is on. |
| `speed` | a number | `1` | How fast it runs. Below 0 it goes back. |
| `time` | a number |  | Where it is now, in seconds. |
| `length` | a number |  | How long it lasts, in seconds. |
| `busy` | yes, or the words for it |  | It is still loading. A press of play then waits until it can. |
| `hears-keys` | yes or no |  | It hears its keys on the whole page: Space, Home, J K L and R. |
| `push` | yes or no |  | Play can be held and pushed to the right for faster, to the left for slower and back. |
| `units` | `timecode`, `clock`, `seconds`, `bars` | `timecode` | How a time is written. |
| `fps` | a number | `30` | Frames in a second. |
| `tempo` | a number | `120` | Beats in a minute. |
| `meter` | words | `4/4` | How a bar is counted, such as `3/4`. |
| `offset` | a number | `0` | Where the first bar begins, in seconds. |

| Method | What it does |
| --- | --- |
| `shuttle(way: 1 \| -1): void` | As J and L: the first plays, each one more is faster, and the other way starts anew. |
| `go(speed: number): void` | Plays at a speed. Below 0 it goes back. |

| Event | `detail` | When |
| --- | --- | --- |
| `transport` | `{ do: 'play' \| 'pause' \| 'stop' \| 'start' \| 'end' \| 'previous' \| 'next' \| 'record' \| 'loop' \| 'follow' \| 'metronome' \| 'speed' \| 'step' \| 'seek' \| 'tap'; to?: any }` | Something of it was pressed. `to` is what is wanted: on or off, a time, a speed, or 1 and −1 for a step. |
| `refused` | `{ why: string }` | It is off and was pressed. `why` is the reason, if it has one. |

| Slot | What stands there |
| --- | --- |
| `before` | Before all of it. |
| `after` | After all of it. |

Parts that [the help](../help.md) of an app can speak of: the words of its `parts`: `play` `stop` `time` …, and `more`.

| With a mouse and keys | What happens |
| --- | --- |
| Space | Plays and pauses |
| ⇧Space | Plays from the start mark |
| J K L | Back, stop, forward; again is faster |
| K with J or L | One frame |
| ↖ | To the start |
| R | Records |
| **With a finger** |  |
| Tap | Plays and pauses |

This part also gives [`eased`](core.md#helpers), [`timeOf`](core.md#helpers), [`ticks`](core.md#helpers) and [`gridOf`](core.md#helpers).
