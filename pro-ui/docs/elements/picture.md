# Picture

<!-- Written by pages.mjs from the elements, from api.mjs and from docs/notes. Change it there, and run the build. -->

What stands on a picture, and what a recording is looked at and cut with.

`import 'pro-ui/picture'`, or `dist/parts/picture.js`. [What the tables say](README.md), and [what every element has](core.md#every-element).

[`pro-stage`](#pro-stage) · [`pro-box`](#pro-box) · [`pro-path`](#pro-path) · [`pro-curve`](#pro-curve) · [`pro-scrub`](#pro-scrub) · [`pro-wave`](#pro-wave) · [`pro-scopes`](#pro-scopes) · [`pro-word`](#pro-word) · [`pro-speaker`](#pro-speaker) · [`pro-words`](#pro-words) · [`pro-compare`](#pro-compare) · [`pro-viewer`](#pro-viewer)

- A place on a picture is in percent of it, so that it holds at every size. `size="1920x1080"` on
  the stage makes a person read it in pixels.
- `pro-scrub`, `pro-wave`, `pro-words` and `pro-scopes` follow a player by `for`, and move it.

## pro-stage

The picture, with everything on it that can be moved.

```html
<pro-stage label="Preview" size="1920x1080" safe="title">
  <img src="frame.jpg" alt="">
  <pro-box id="logo" label="Logo" x="6" y="6" w="16" h="12"></pro-box>
</pro-stage>
```

- The picture stands in it as any markup does: an `img`, a `video` or a `canvas`, and the boxes
  after it, the last one on top.
- With `tool="arrow"` and its like a hand draws, and `draw` says what. Its `mark` has the
  attributes of a `pro-box` that looks the same.
- Copying, pasting, taking out and what lies over what is asked for by `edit`.
- With `for` a `pro-list` and the stage light each other: a line that is pointed at shows its box.

| Attribute | Takes | At first | What it does |
| --- | --- | --- | --- |
| `aspect` | words | `16/9` | Its shape, such as `16/9`, where `size` does not say it. |
| `size` | words |  | The pixels of the picture, such as `1920x1080`. Places and sizes are then read in pixels. |
| `snap` | yes or no | yes | What is moved is pulled to edges, middles, guides and equal gaps. |
| `label` | words | `Preview` | What a person reads, and its name for a screen reader. |
| `zoom` | a number | `0` | 0 is as large as it fits, else percent of the picture's own pixels. |
| `pan-x` | a number | `0` | How far it is moved to the side. |
| `pan-y` | a number | `0` | How far it is moved up or down. |
| `zooms` | yes or no |  | Has a list of zooms in its corner. |
| `rulers` | yes or no |  | Has rulers along two sides. A guide is pulled out of them. |
| `guides` | words |  | Lines to stand on, such as `x:50 y:20`, in percent. |
| `lock-guides` | yes or no |  | The guides stay where they are. |
| `safe` | words |  | Where a title and an action are safe, or other shapes: `title action`, or `4:5 9:16`. |
| `thirds` | yes or no |  | Shows the thirds. |
| `centre` | yes or no |  | Shows the middle. |
| `grid` | a number | `0` | Shows a grid of so many percent. |
| `ground` | `scheme`, `black`, `grey` | `scheme` | What is round the picture. |
| `empty` | words |  | What it says while there is no picture. |
| `busy` | yes, or the words for it |  | It waits for a picture. A text says so in words of your own. |
| `rest` | a number | `0` | After so many seconds without a move the handles and badges go. |
| `accepts` | words |  | What can be put down here: kinds of your own such as `sound`, or files such as `file:audio/*`. |
| `for` | words |  | The id of a `pro-list` whose chosen line is the chosen box. |
| `tool` | `pen`, `highlighter`, `box`, `oval`, `arrow`, `line`, `text`, `pin`, `eraser`, `crop` |  | What the hand has. Empty chooses and moves. |
| `once` | yes or no |  | After one is drawn, the hand chooses again. |

| Property | Type | What it holds |
| --- | --- | --- |
| `pen` | `Pen` | What a tool draws with. What is left out stays as it is by itself. |
| `guideList` | `{ axis: 'x' \| 'y'; at: number }[]` | The guides as a list. |
| `boxes` | `ProBox[]` | What stands on it. Only to read. |
| `chosen` | `ProBox \| null` | The first that is chosen. Only to read. |
| `chosenAll` | `ProBox[]` | All that are chosen. Only to read. |
| `pixels` | `{ w: number; h: number }` | The size of the picture in its own pixels. Only to read. |
| `percent` | `number` | The zoom as percent of the picture's own pixels. Only to read. |

| Method | What it does |
| --- | --- |
| `restore(value: any): void` | Puts back what a `change` told. |
| `zoomTo(how: 'fit' \| 'chosen' \| number): void` | All of it, what is chosen, or percent. |
| `zoomBy(by: number, x: number, y: number, dx?: number, dy?: number): void` | Zooms so many times. What is under the point of the window stays there. |
| `viewTo(zoom: number, panX: number, panY: number): void` | Goes to a view. |
| `align(how: 'left' \| 'centre' \| 'right' \| 'top' \| 'middle' \| 'bottom' \| 'spread-across' \| 'spread-down'): void` | Lines up what is chosen. One alone is lined up on the picture. |
| `choose(box: ProBox \| null, more?: boolean): void` | Chooses a box, or none. With `more` beside the others. |

| Event | `detail` | When |
| --- | --- | --- |
| `refused` | `{ why: string }` | It is off and was pressed. `why` is the reason, if it has one. |
| `grab` | `{ value: unknown }` | A hand takes it. |
| `release` | `{ value: unknown; changed: boolean }` | The hand lets go. `changed` says whether it did anything. |
| `choose` | `{ value: string \| null; values: string[]; box: ProBox \| null; boxes: ProBox[] }` | Other boxes are chosen, by their ids. |
| `aim` | `{ value: string; box: ProBox \| null }` | The pointer is over another box. |
| `under` | `{ boxes: ProBox[]; x: number; y: number }` | A right click where several lie over each other. |
| `zoom` | `{ zoom: number; panX: number; panY: number }` | It was zoomed or moved. |
| `input` | `{ value: unknown; prop?: 'boxes' \| 'guides' }` | As it changes. |
| `change` | `{ from: any; to: any; prop?: 'boxes' \| 'guides' }` | Once: several boxes together, or the guides. What one box changes, the box tells. |
| `draw` | `Drawn` | Something was drawn. The app adds it, with `mark` as the attributes of a new `pro-box`. |
| `tool` | `{ tool: string }` | With `once`: the hand has another tool. |
| `edit` | `{ do: 'remove' \| 'duplicate' \| 'copy' \| 'cut' \| 'paste' \| 'forward' \| 'backward' \| 'to-front' \| 'to-back'; boxes: ProBox[]; places?: Record<string, number>[] }` | Asks for what only the app can do, since the markup is its own. |
| `place` | `Carried & { x: number; y: number }` | Something was put down on it, in percent. |

| Slot | What stands there |
| --- | --- |
| none | The picture, then the boxes over it. |
| `tl` | A badge in the corner. |
| `tr` | A badge in the corner. |
| `bl` | A badge in the corner. |
| `br` | A badge in the corner. |
| `zoom` | A list of zooms of your own. |

| With a mouse and keys | What happens |
| --- | --- |
| Click | Chooses. Again in the same place, the one below |
| ⇧ click | Chooses one more |
| Drag | Moves it. In an empty place, a box round several |
| ⌥ drag | Moves a copy |
| ⌘ wheel | Zooms about the pointer |
| Space and drag | Goes about |
| Double-click an empty place | Fits, and back |
| Drag out of a ruler | Lays a guide (not always there) |
| **With a finger** |  |
| Tap | Chooses |
| Drag what is chosen | Moves it |
| Hold, then drag | Moves any, or draws a box round several |
| Two fingers on a box | Move, size and turn it |
| Two fingers beside it | Zoom, and go along |

## pro-box

Something on the picture. It is moved, sized and turned where it stands.

```html
<pro-stage>
  <pro-box label="Camera" x="70" y="66" w="26" h="28" radius="12" selected></pro-box>
</pro-stage>
```

```html
<pro-stage>
  <pro-box label="Look here" mark="arrow" from="20,30" to="60,50" color="3"></pro-box>
</pro-stage>
```

- With `crop`, or after a double click on a picture, the hand is on the picture inside the box.
  Enter keeps that and Escape does not.
- With `is-text` its words are written where they stand.
- Two fingers on it move, size and turn it.

| Attribute | Takes | At first | What it does |
| --- | --- | --- | --- |
| `x` | a number | `25` | Where its left edge is, in percent of the picture. |
| `y` | a number | `25` | Where its upper edge is. |
| `w` | a number | `50` | How wide it is, in percent. |
| `h` | a number | `50` | How high it is, in percent. |
| `turn` | a number | `0` | How far it is turned, in degrees. |
| `selected` | yes or no |  | It is chosen among others. |
| `locked` | yes or no |  | It is seen and chosen, and stays where it is. |
| `label` | words |  | What a person reads, and its name for a screen reader. |
| `ratio` | `keep`, `free` or another | `keep` | Its shape as it is sized: it is kept, free, or one such as `16/9`. |
| `handles` | `all`, `corners`, `sides`, `x`, `top`, `none` | `all` | Which handles it has. |
| `axis` | `x`, `y` |  | It moves only this way. |
| `stays-within` | yes or no |  | It stays on the picture. |
| `min` | a number | `0` | The least size, in percent. |
| `max` | a number | `1000` | The most size, in percent. |
| `radius` | a number |  | How round its corners are, in percent. Without it they cannot be rounded. |
| `focus-x` | a number | `50` | What of its own picture is in the middle, from 0 to 100. |
| `focus-y` | a number | `50` | The same up and down. |
| `inner` | a number | `100` | How large its own picture is in it, in percent. |
| `crop` | yes or no |  | The hand is on the picture inside it. |
| `pivot-x` | a number | `50` | The point it turns about, in percent of the box. |
| `pivot-y` | a number | `50` | The same up and down. |
| `is-text` | yes or no |  | It holds words, which are written where they stand. |
| `words` | words |  | The words in it. |
| `letters` | a number | `5` | How large the letters are, in percent of the picture. |
| `hidden-now` | yes or no |  | It is not on the picture at this time, and is drawn as an outline. |
| `tag` | words |  | What stands over its edge in place of its label. |
| `changed` | yes or no |  | Somebody changed it since you last looked. |
| `proposed` | yes or no |  | It is only proposed. |
| `missing` | yes, or the words for it |  | What it is about is not there. A text says so in words of your own. |
| `aimed` | yes or no |  | It is pointed at in a list. |
| `why` | words |  | Why it is locked. |
| `dims` | yes or no |  | All round it is dimmed. |
| `number` | words |  | A number outside its first corner. |
| `mark` | `arrow`, `line`, `box`, `oval` |  | It is drawn, in its own colour. |
| `from` | words |  | Where an arrow or a line begins, as `x,y`. |
| `to` | words |  | Where it ends, as `x,y`. |
| `start-corner` | `nw`, `ne`, `sw`, `se` | `nw` | The corner an arrow or a line begins in. |
| `color` | 1 to 8, or a CSS colour |  | 1 to 8 of the scheme, or any CSS colour. |
| `width` | a number | `6` | How thick a mark is, in pixels of the picture. |
| `edge` | yes or no | yes | A dark line lies under a mark, so that it is read on any colour. |

| Property | Type | What it holds |
| --- | --- | --- |
| `value` | `Record<string, number \| string>` | All its numbers. Only to read. |
| `stage` | `ProStage \| null` | The stage it stands on. Only to read. |
| `picture` | `Element \| null` | The picture in it. Only to read. |

| Method | What it does |
| --- | --- |
| `set(value: Partial<ProBox>, letters?: number): void` | Sets several of its numbers at once. |
| `goIn(): boolean` | Goes to its words, or to its picture. False when it has neither. |
| `goOut(keep: boolean): void` | Leaves its picture, and keeps what was done or not. |
| `write(): void` | Lets the person write its words. |
| `restore(value: Record<string, number \| string>): void` | Puts back what a `change` told. |

| Event | `detail` | When |
| --- | --- | --- |
| `grab` | `{ value: unknown }` | A hand takes it. |
| `release` | `{ value: unknown; changed: boolean }` | The hand lets go. `changed` says whether it did anything. |
| `input` | `{ value: unknown; prop?: string }` | As it changes. |
| `change` | `{ from: Record<string, any>; to: Record<string, any>; prop?: string }` | Once: all its numbers as two of `value`, or its `words`. |
| `refused` | `{ why: string }` | It is off and was pressed. `why` is the reason, if it has one. |

| Slot | What stands there |
| --- | --- |
| none | A picture, a video, a canvas or anything else that it holds. |
| `note` | What is written about it. It stands beside it. |

| With a mouse and keys | What happens |
| --- | --- |
| Drag | Moves it |
| Drag a corner | Sizes it (not always there) |
| ⌥ and a corner | Sizes it about its middle (not always there) |
| Drag the round handle | Turns it (not always there) |
| ⌘ | Nothing snaps |
| Double-click | Goes to the picture or the words inside |
| ← → ↑ ↓ | Move it, with ⌘ size it, with ⌥ turn it |
| Drag an end | Moves that end, by keys with ⌘ or ⌥ (not always there) |
| **With a finger** |  |
| Drag when chosen | Moves it |
| Hold, then drag | Moves it at once |
| Two fingers | Move, size and turn it |
| Double-tap | Goes to the picture or the words inside |

## pro-path

The way something goes over the picture, and when it is where.

```html
<pro-stage>
  <pro-box id="card" x="10" y="40" w="20" h="20"></pro-box>
  <pro-path for="card" points="20,50,0 80,50,2" ghosts="4" time="1"></pro-path>
</pro-stage>
```

It stands in a `pro-stage` beside the box that it moves.

| Attribute | Takes | At first | What it does |
| --- | --- | --- | --- |
| `points` | words | `20,50,0 80,50,2` | Where it is and when: `x,y,seconds`, parted by spaces. The place is that of the middle, in percent. |
| `eases` | yes or no |  | It comes and goes softly at each place. |
| `for` | words |  | The id of the box that goes. Without it the chosen one. |
| `time` | a number |  | Where it is now, in seconds. It may be set in every frame. |
| `ghosts` | a number | `0` | So many of it at equal times, faint. |
| `label` | words | `Path` | What a person reads, and its name for a screen reader. |
| `disabled` | yes or no |  | It is off. |

| Property | Type | What it holds |
| --- | --- | --- |
| `list` | `number[][]` | The points as `[x, y, seconds]`. |
| `box` | `ProBox \| null` | The box that goes. Only to read. |

| Method | What it does |
| --- | --- |
| `at(time: number): { x: number; y: number }` | Where it is at a time. |
| `restore(value: string): void` | Puts back what a `change` told. |

| Event | `detail` | When |
| --- | --- | --- |
| `grab` | `{ value: unknown }` | A hand takes it. |
| `release` | `{ value: unknown; changed: boolean }` | The hand lets go. `changed` says whether it did anything. |
| `input` | `{ value: string }` | As it changes. |
| `change` | `{ from: string; to: string }` | Once, when it is done. |

| With a mouse and keys | What happens |
| --- | --- |
| Drag a key | Moves that place |
| Double-click the line | Adds a key |
| ← → ↑ ↓ | Move it, with ⌥ earlier and later |
| Delete | Takes the key out |
| Page Down | Goes to the next key |
| **With a finger** |  |
| Drag a key | Moves that place |
| Double-tap the line | Adds a key |

## pro-curve

A line through points that are dragged.

```html
<pro-curve label="Tone" points="0,0 .3,.2 .7,.85 1,1" smooth style="width: 240px; height: 180px"></pro-curve>
```

```html
<pro-curve label="Ease" mode="ease" points=".25,.1 .25,1" presets="Ease:.25,.1,.25,1 Slow end:0,0,.2,1" style="width: 200px; height: 200px"></pro-curve>
```

`behind` is a histogram under the line, of any length. `channels` gives several lines of which one is
worked on. An `aria-label` of the page is its name for a screen reader, in the place of the `label`
that is drawn.

| Attribute | Takes | At first | What it does |
| --- | --- | --- | --- |
| `label` | words |  | What a person reads, and its name for a screen reader. |
| `points` | words | `0,0 1,1` | The points of the line: `x,y`, parted by spaces. `x,y,hold` stays at its height up to the next one. For an ease, its two arms. |
| `min` | a number | `0` | What stands at its foot. |
| `max` | a number | `1` | What stands at its top. |
| `length` | a number | `1` | What stands at its right end. |
| `step` | a number | `0.01` | How finely a point is set. |
| `unit` | words |  | What stands behind the number. |
| `lines` | a number | `4` | So many lines across. |
| `disabled` | yes or no |  | It is off. |
| `why` | words |  | Why it is off. It is then still reached by Tab, and says so. A knob, a fader, a slider and a mixer strip show it in the place of their number where it fits, so keep it to a few words. |
| `mode` | `line`, `ease` | `line` | A line through points, or the ease of a move with its two arms. |
| `smooth` | yes or no |  | The line is round. |
| `snap` | yes or no |  | A point is pulled to the lines. |
| `presets` | words |  | A list to choose from: `Ease:.25,.1,.25,1 Slow end:0,0,.2,1`. |
| `channel` | words |  | Which of `channels` is worked on. |
| `now` | a number |  | Where the playhead stands on it. It may be set in every frame. |
| `readonly` | yes or no |  | It is read and not changed. |
| `default` | words |  | The points that a double click puts it back to. |
| `mixed` | yes or no |  | It stands for several things that differ. |
| `said` | words |  | A sentence under it. |

| Property | Type | What it holds |
| --- | --- | --- |
| `list` | `number[][]` | The points as `[x, y, hold]`. |
| `behind` | `ArrayLike<number> \| null` | What is drawn behind it, such as a histogram, from 0 to 1. |
| `channels` | `{ value: string; color?: string; points: string }[] \| null` | Several lines, of which one is worked on. |
| `value` | `string` | The same as `points`. Only to read. |

| Method | What it does |
| --- | --- |
| `at(x: number): number` | How high the line is at a place. An app that draws or plays by it gets the same. |
| `reset(): void` | Puts it back to its `default`. |
| `play(seconds?: number): void` | A dot runs along it, once. |
| `restore(value: string \| { channel: string; points: string } \| null): void` | Puts back what a `change` told. |

| Event | `detail` | When |
| --- | --- | --- |
| `grab` | `{ value: unknown }` | A hand takes it. |
| `release` | `{ value: unknown; changed: boolean }` | The hand lets go. `changed` says whether it did anything. |
| `input` | `{ value: string \| { channel: string; points: string } \| null; mixed?: boolean }` | As it changes. |
| `change` | `{ from: any; to: any }` | Once: the points, and with `channels` of which line. |
| `refused` | `{ why: string }` | It is off and was pressed. `why` is the reason, if it has one. |

| With a mouse and keys | What happens |
| --- | --- |
| Press the line and pull | Adds a point |
| Double-click | Adds a point, or takes one away |
| Drag a point | Moves it, with ⌘ free of the grid |
| Drag beside the line | Chooses several |
| ⌥ click | Back to how it began |
| Page Down | Goes to the next point |
| Enter | Types its two numbers |
| H | Holds until the next point |
| **With a finger** |  |
| Drag a point | Moves it |
| Double-tap | Adds a point, or takes one away |

## pro-scrub

Where the player is. Press to be anywhere in it.

```html
<pro-scrub length="92" time="31" buffered="60" in="10" out="80"></pro-scrub>
```

`frames` gives the address of a small picture for a time, which is shown over the line.

| Attribute | Takes | At first | What it does |
| --- | --- | --- | --- |
| `time` | a number | `0` | Where it is now, in seconds. |
| `length` | a number | `0` | How long it lasts, in seconds. |
| `fps` | a number |  | Frames in a second. With it a time is a timecode, and the arrows go by frames. |
| `in` | a number |  | Where what is kept begins, in seconds. |
| `out` | a number |  | Where what is kept ends, in seconds. |
| `buffered` | a number | `0` | How far it is loaded, in seconds. |
| `label` | words | `Position` | What a person reads, and its name for a screen reader. |
| `for` | words |  | The id of an audio or a video. It goes along with it and moves it. |
| `near` | yes or no |  | It comes when the pointer is near, or when it does not play. |
| `over` | yes or no |  | It lies over a picture. |
| `disabled` | yes or no |  | It is off. |
| `why` | words |  | Why it is off. It is then still reached by Tab, and says so. A knob, a fader, a slider and a mixer strip show it in the place of their number where it fits, so keep it to a few words. |

| Property | Type | What it holds |
| --- | --- | --- |
| `bands` | `{ start: number; end: number; kind?: 'kept' \| 'cut' \| 'chapter' \| 'speaker'; label?: string; color?: string }[]` | Stretches along it. |
| `marks` | `{ time: number; label?: string; kind?: string }[]` | Places along it, which pull. |
| `frames` | `((time: number) => string) \| null` | The address of a small picture for a time, for its tip. |
| `value` | `{ in: number \| null; out: number \| null }` | What is kept. Only to read. |

| Method | What it does |
| --- | --- |
| `restore(value: { in: number \| null; out: number \| null }): void` | Puts back what a `change` told. |

| Event | `detail` | When |
| --- | --- | --- |
| `grab` | `{ value: unknown }` | A hand takes it. |
| `release` | `{ value: unknown; changed: boolean }` | The hand lets go. `changed` says whether it did anything. |
| `seek` | `{ time: number; scrub: boolean }` | The person goes somewhere. `scrub` while the hand is down. |
| `input` | `{ value: { in: number \| null; out: number \| null } }` | As it changes. |
| `change` | `{ from: { in: number \| null; out: number \| null }; to: { in: number \| null; out: number \| null } }` | Once, when it is done. |
| `refused` | `{ why: string }` | It is off and was pressed. `why` is the reason, if it has one. |

| With a mouse and keys | What happens |
| --- | --- |
| Click | Goes there |
| Drag | Scrubs. Further from the line, slower |
| ⇧ | Ten times finer |
| I and O | Set where it begins and ends |
| ← → | Ten frames, with ⇧ one |
| 0 to 9 | Tenths of the whole |
| Double-click an end | Takes it away |
| **With a finger** |  |
| Tap | Goes there |
| Drag | Scrubs. Pull away from the line for slower |
| Double-tap an end | Takes it away |

## pro-wave

A sound, drawn by how loud it is.

```html
<pro-wave label="Take 1" peaks="0,.2,.6,.9,.5,.7,.3,.8,.4,.1" length="8" start="1" end="6.5" fade-in="0.4" fade-out="0.8" style="height: 90px"></pro-wave>
```

- With `for` it reads the time of the player. `peaks` are the app's to work out:
  `peaks()` in the core reads any list of numbers.
- `hits` are the seconds that an end is pulled to. An app that has the sound can give `crossing`, a
  function from a time to the nearest one where the wave goes through nought, so that a cut does not
  click.

| Attribute | Takes | At first | What it does |
| --- | --- | --- | --- |
| `label` | words | `Sound` | What a person reads, and its name for a screen reader. |
| `length` | a number | `0` | How long the sound is. Without it, as long as its `peaks` and their `rate` say. |
| `offset` | a number | `0` | Where in the whole it begins, for the times it writes. |
| `time` | a number |  | Where it is now, in seconds. |
| `start` | a number |  | Where what is kept begins. Set, its ends can be dragged. |
| `end` | a number |  | Where what is kept ends. |
| `fade-in` | a number |  | How long it fades in, in seconds. Set, its corner can be dragged. |
| `fade-out` | a number |  | How long it fades out, in seconds. |
| `gain` | a number |  | How much louder or softer, in dB. |
| `loop` | yes or no |  | It goes round between `loop-start` and `loop-end`. |
| `loop-start` | a number |  | Where the loop begins, in seconds. |
| `loop-end` | a number |  | Where the loop ends, in seconds. |
| `seam` | yes or no |  | Shows the end of the loop and its beginning, one after the other. |
| `zoom` | a number | `0` | 0 is all of it, else points for one second. |
| `channels` | a number | `1` | `2` draws two, one over the other. |
| `rate` | a number |  | So many peaks a second, where they do not say it. |
| `state` | `reading`, `recording`, `missing`, `silent`, `empty` |  | What it is, where it is not a wave. |
| `progress` | a number | `0` | How much of it is read, from 0 to 100. |
| `words` | words |  | What it says for its `state`. |
| `look` | `fill`, `bars`, `small` | `fill` | How it is drawn. |
| `level-line` | yes or no |  | Draws how loud it is on average over its peaks. |
| `press` | `seek`, `range`, `play`, `none` | `seek` | What a press does: moves the playhead, chooses a stretch, sounds for as long as it is held, or nothing. |
| `range-start` | a number |  | Where the chosen stretch begins. |
| `range-end` | a number |  | Where the chosen stretch ends. |
| `peaks` | `PeaksOf \| PeaksOf[] \| null` |  | What it is drawn from, two of them for two channels. In the markup numbers from 0 to 1. |
| `points` | words |  | Where it is cut into slices, in seconds. |
| `slices` | yes or no |  | Its slices are shown and can be dragged. |
| `step` | a number | `0.01` | How far an arrow goes, in seconds. |
| `for` | words |  | The id of an audio or a video. It goes along with it and moves it. |
| `readonly` | yes or no |  | It is read and not changed. |
| `disabled` | yes or no |  | It is off. |
| `why` | words |  | Why it is off. It is then still reached by Tab, and says so. A knob, a fader, a slider and a mixer strip show it in the place of their number where it fits, so keep it to a few words. |

| Property | Type | What it holds |
| --- | --- | --- |
| `heads` | `Playhead[]` | Playheads of what sounds from it at once. They may be set in every frame. |
| `hits` | `number[]` | Where something begins, in seconds. Ends snap to these. |
| `crossing` | `((time: number) => number) \| null` | The nearest place where the sound goes through nought, which only the app can say. |
| `value` | `WaveValue` | All that can be changed on it. Only to read. |
| `from` | `number` | The time at its left edge. Only to read. |

| Method | What it does |
| --- | --- |
| `at(x: number): number` | The time under a place of the window. |
| `push(min: number, max: number): void` | One more column while it is recorded, from −1 to 1. |
| `clear(): void` | Begins anew. |
| `zoomBy(by: number, x?: number, dx?: number): void` | Zooms so many times. |
| `scrollFrom(time: number): void` | Moves the view, so that it begins at this time. |
| `reveal(time?: number): void` | Brings a time into view. Without one, the playhead. |
| `restore(value: Partial<WaveValue>): void` | Puts back what a `change` told. |

| Event | `detail` | When |
| --- | --- | --- |
| `grab` | `{ value: unknown }` | A hand takes it. |
| `release` | `{ value: unknown; changed: boolean }` | The hand lets go. `changed` says whether it did anything. |
| `seek` | `{ time: number; scrub: boolean }` | The person goes somewhere. `scrub` while the hand is down. |
| `play-from` | `{ time: number }` | With `press="play"`: it is to sound from here. |
| `lift` | `{ time: number }` | The hand lets go, so it is to stop. |
| `range` | `{ start: number \| null; end: number \| null }` | A stretch is chosen. |
| `zoom` | `{ zoom: number; from: number; to: number }` | The view is another. |
| `input` | `{ value: WaveValue }` | As it changes. |
| `change` | `{ from: Partial<WaveValue>; to: Partial<WaveValue>; prop: string }` | Once, when it is done. |
| `refused` | `{ why: string }` | It is off and was pressed. `why` is the reason, if it has one. |

| With a mouse and keys | What happens |
| --- | --- |
| Press | Goes there, or plays from there while held |
| Drag an end | Trims it, with ⌘ free of hits |
| ⌥ drag | Moves the kept part |
| ⌘ wheel | Zooms about the pointer |
| Wheel | Goes along |
| Double-click | Adds a slice, or marks between two hits. On a handle, puts it back |
| ← → | From slice to slice, with ⌥ moves one |
| **With a finger** |  |
| Tap | Goes there |
| Drag an end | Trims it |
| Hold a slice | Moves it, and so the level |
| Two fingers | Zoom, and go along |

## pro-scopes

Measures a picture: how light it is and which colours it has.

```html
<pro-scopes kind="parade" for="shot" style="height: 160px"></pro-scopes>
```

Of a canvas it is told by `read()` that something new was drawn, or it reads all the time with
`live`. It can only read a picture that the page may read: one from another site needs CORS.

| Attribute | Takes | At first | What it does |
| --- | --- | --- | --- |
| `kind` | `waveform`, `histogram`, `parade`, `vectorscope` | `waveform` | What it shows. |
| `kinds` | some of `waveform`, `histogram`, `parade`, `vectorscope` |  | Which of them its list offers. With none it has no list. |
| `for` | words |  | The id of a video, a canvas or an img. |
| `rate` | a number | `15` | It reads at most so often in a second. |
| `label` | words |  | What a person reads, and its name for a screen reader. |
| `gain` | a number | `1` | How bright its trace is. |
| `live` | yes or no |  | It reads a canvas all the time. |
| `region` | words |  | The part of the picture it reads: `x,y,w,h`, in percent. |
| `disabled` | yes or no |  | It is off. |
| `why` | words |  | Why it is off. It is then still reached by Tab, and says so. A knob, a fader, a slider and a mixer strip show it in the place of their number where it fits, so keep it to a few words. |

| Property | Type | What it holds |
| --- | --- | --- |
| `pointer` | `{ x: number; y: number } \| null` | A pixel of the picture, in percent, that is marked in it. |
| `summary` | `string` | What it shows, in words. Only to read. |

| Method | What it does |
| --- | --- |
| `read(): void` | Reads again, after something was drawn on a canvas. |
| `feed(image: ImageData \| CanvasImageSource): void` | A picture as it is, in place of `for`. |
| `restore(value: { kind?: string; gain?: number }): void` | Puts back what a `change` told. |

| Event | `detail` | When |
| --- | --- | --- |
| `grab` | `{ value: unknown }` | A hand takes it. |
| `release` | `{ value: unknown; changed: boolean }` | The hand lets go. `changed` says whether it did anything. |
| `input` | `{ value: unknown; prop: 'kind' \| 'gain' }` | As it changes. |
| `change` | `{ from: { kind?: string; gain?: number }; to: { kind?: string; gain?: number }; prop: 'kind' \| 'gain' }` | Once, when it is done. |
| `refused` | `{ why: string }` | It is off and was pressed. `why` is the reason, if it has one. |

| With a mouse and keys | What happens |
| --- | --- |
| Point | Reads the level there |
| Wheel, once it has the focus | Brightens the trace |
| ↑ ↓ | The same |
| Double-click | Puts the brightness back |
| **With a finger** |  |
| Press | Reads the level there |
| Double-tap | Puts the brightness back |

## pro-word

One word of a transcript, or a few.

```html
<pro-words><pro-word start="0" end="0.4" speaker="Host">Welcome</pro-word></pro-words>
```

| Attribute | Takes | At first | What it does |
| --- | --- | --- | --- |
| `start` | a number | `0` | When it is said, in seconds. |
| `end` | a number | `0` | When it is over. |
| `speaker` | words |  | Who says it. |
| `state` | some of `removed`, `filler`, `proposed`, `doubtful`, `corrected`, `quiet`, `marked` |  | What is known of it. |
| `note` | words |  | Why, for a word that is proposed or doubtful. |
| `color` | 1 to 8, or a CSS colour |  | The colour of its mark. |

| Slot | What stands there |
| --- | --- |
| none | The word. |

## pro-speaker

Who speaks in a transcript, and in which colour.

```html
<pro-words>
  <pro-speaker label="Host" color="2"></pro-speaker>
  <pro-word start="0" end="0.4" speaker="Host">Welcome</pro-word>
</pro-words>
```

| Attribute | Takes | At first | What it does |
| --- | --- | --- | --- |
| `label` | words |  | The name, as the words have it in `speaker`. |
| `color` | 1 to 8, or a CSS colour |  | 1 to 8 of the scheme, or any CSS colour. |

## pro-words

A transcript that is the edit: what is taken out of it goes out of the picture too.

```html
<pro-words time="0.5" style="height: 160px">
  <pro-speaker label="Host" color="2"></pro-speaker>
  <pro-word start="0" end="0.4" speaker="Host">Welcome</pro-word>
  <pro-word start="0.4" end="0.7" speaker="Host" state="filler">um</pro-word>
  <pro-word start="0.9" end="1.3" speaker="Host">back.</pro-word>
</pro-words>
```

```js
talk.words = [{ id: 1, text: 'Good', start: 0.2, end: 0.5, speaker: 'Ann' }, { id: 2, text: 'morning', start: 0.5, end: 0.9 }];
talk.addEventListener('remove', ({ detail }) => { for (const w of detail.words) if (!w.pause) w.state = 'removed'; talk.words = [...talk.words]; });
```

A `state` is one or more of the words of `pro-word`. What is taken out stays in the text, struck
through, until `hide-removed` hides it. A `pro-search` whose `for` names the transcript finds in it as
is typed, counts, and goes on by Enter and back by Shift and Enter.

| Attribute | Takes | At first | What it does |
| --- | --- | --- | --- |
| `label` | words | `Transcript` | What a person reads, and its name for a screen reader. |
| `time` | a number |  | Where the playhead stands. The word that is said is marked. It may be set in every frame. |
| `for` | words |  | The id of a player, or of a timeline. It goes along with it, and the marked words are its range. |
| `follows` | yes or no |  | The word that is said stays in view. |
| `pause` | a number | `1` | A rest of so many seconds is written between the words. |
| `hide-removed` | yes or no |  | What is taken out is not seen. |
| `moves` | yes or no |  | Marked words can be carried to another place. |
| `readonly` | yes or no |  | It is read and not changed. |
| `on-lane` | yes or no |  | It lies in a lane, each word at its time. |
| `empty` | words | `No words yet` | What it says while there are no words. |
| `disabled` | yes or no |  | It is off. |
| `why` | words |  | Why it is off. It is then still reached by Tab, and says so. A knob, a fader, a slider and a mixer strip show it in the place of their number where it fits, so keep it to a few words. |

| Property | Type | What it holds |
| --- | --- | --- |
| `words` | `Word[]` | The words, in the order they are said. What is set takes the place of the markup. |
| `speakers` | `{ label: string; color?: string \| number }[]` | Who speaks: the name as the words have it in `speaker`, and its colour. |
| `cuts` | `{ start: number; end: number }[]` | Stretches that are out. |
| `run` | `{ from: number; to: number; words: (Word \| Pause)[]; start: number; end: number } \| null` | What is marked. Only to read. |
| `value` | `{ start: number; end: number } \| null` | The time of what is marked. Only to read. |

| Method | What it does |
| --- | --- |
| `select(from: number, to?: number): void` | Marks words by their place. |
| `selectTime(start: number, end: number): void` | Marks what is said between two times. |
| `clear(): void` | Marks nothing. |
| `find(text: string, still?: boolean): { count: number; at: number }` | Finds words that follow each other. |
| `next(by?: number): { count: number; at: number }` | Goes to the next that was found, or with −1 to the last one. |
| `restore(value: { word: string \| number; text: string }): void` | Puts back what a `change` told. |

| Event | `detail` | When |
| --- | --- | --- |
| `grab` | `{ value: unknown }` | A hand takes it. |
| `release` | `{ value: unknown; changed: boolean }` | The hand lets go. `changed` says whether it did anything. |
| `seek` | `{ time: number }` | A word was pressed. |
| `range` | `{ start: number; end: number } \| null` | Other words are marked. |
| `remove` | `{ words: (Word \| Pause)[]; start: number; end: number }` | These are to go out. |
| `bring-back` | `{ words: (Word \| Pause)[]; start: number; end: number }` | These are to come back. |
| `place` | `{ words: (Word \| Pause)[]; start: number; end: number; before: Word \| null }` | These are to stand before another. |
| `accept` | `{ words: Word[]; start: number; end: number }` | What was proposed is wanted. |
| `leave` | `{ words: Word[]; start: number; end: number }` | What was proposed is not wanted. |
| `speaker` | `{ speaker: string; start: number; end: number }` | The head of a speaker was pressed. |
| `follow` | `{ on: boolean }` | The person looked elsewhere, or wants it to follow again. |
| `input` | `{ value: unknown }` | As it changes. |
| `change` | `{ from: { word: string \| number; text: string }; to: { word: string \| number; text: string }; prop: 'text'; word: Word }` | A word was written over. |
| `refused` | `{ why: string }` | It is off and was pressed. `why` is the reason, if it has one. |

| Slot | What stands there |
| --- | --- |
| none | Words and speakers, as `pro-word` and `pro-speaker`. |
| `range` | What can be done with what is marked. It stands at its end. |

| With a mouse and keys | What happens |
| --- | --- |
| Click a word | Goes there |
| Drag | Marks a run of words |
| ⇧ click, ⇧ ← → | Makes the run longer |
| ⌥ click | Marks the sentence |
| Delete | Takes the words out, or brings them back |
| Double-click, Enter | Corrects a word |
| Click a speaker, F2 | Tells the app, to name them |
| Click what is proposed | Takes it out, or leaves it |
| ⌘F | Finds |
| **With a finger** |  |
| Tap a word | Goes there |
| Hold, then drag | Marks a run of words |
| Double-tap | Corrects a word |
| Tap what is proposed | Takes it out, or leaves it |

## pro-compare

Shows two pictures of the same thing against each other.

```html
<pro-compare label="Grade" names="Before,After">
  <img slot="a" src="before.jpg" alt="Before">
  <img slot="b" src="after.jpg" alt="After">
</pro-compare>
```

Two videos with `syncs` play, stop and seek together. In `way="mix"` the value is how much of the
second is seen.

| Attribute | Takes | At first | What it does |
| --- | --- | --- | --- |
| `value` | a number | `50` | Where the line stands, in percent, or how much of the second is seen. |
| `way` | `wipe`, `side`, `flip`, `mix` | `wipe` | How the two are shown: with a line between them, beside each other, one at a time, or one through the other. |
| `names` | words | `Before,After` | What the two are called, parted by a comma. |
| `down` | yes or no |  | The line lies, and moves up and down. |
| `syncs` | yes or no |  | Two videos play as one. |
| `zoom` | a number | `1` | How far it is zoomed: 1 is all of it. |
| `pan-x` | a number | `0` | How far it is moved to the side. |
| `pan-y` | a number | `0` | How far it is moved up or down. |

It has all that [a control of a number](numbers.md#every-number) has: `label`, `name`, `min`, `max`, `step`, `taper`, `signed`, `floor`, `fps`, `digits`, `whole`, `mixed`, `disabled`, `why`, `skew`, `pan-range`, `tempo`, `meter`, `drop`, `default` and `unit`, and the events `input`, `change` and `refused`. Here `default` is `50` and `unit` is `%` at first.

| Method | What it does |
| --- | --- |
| `zoomBy(by: number, x: number, y: number, dx?: number, dy?: number): void` | Zooms so many times. What is under the point of the window stays there. |

| Event | `detail` | When |
| --- | --- | --- |
| `grab` | `{ value: number }` | A hand takes it. |
| `release` | `{ value: number; changed: boolean }` | The hand lets go. `changed` says whether it did anything. |
| `press` | `{ value: 'a' \| 'b' }` | With `way="flip"`: the other one is shown. |
| `zoom` | `{ zoom: number; panX: number; panY: number }` | It was zoomed or moved. |

| Slot | What stands there |
| --- | --- |
| `a` | The first. |
| `b` | The second. |

| With a mouse and keys | What happens |
| --- | --- |
| Drag the line | Uncovers the one or the other |
| ← → | The same, ⇧ finer |
| Double-click the line | Puts it in the middle |
| Hold the picture or Space | Shows the other, where it flips |
| ⌘ wheel | Zooms both |
| **With a finger** |  |
| Drag the line | Uncovers the one or the other |
| Hold the picture | Shows the other, where it flips |
| Two fingers | Zoom both |

## pro-viewer

Finished pictures, large, two beside each other, or as small as they will be seen.

```html
<pro-viewer heading="Covers" sizes="Album:300 Phone:96">
  <img src="one.jpg" alt="One">
  <img src="two.jpg" alt="Two" data-note="Chosen">
</pro-viewer>
```

Its pictures are the `img` and `canvas` in it, with `data-note` for a word beside the name. ← → go
round, ⇧ ← → turn the one on the right, and a finger swipes.

| Attribute | Takes | At first | What it does |
| --- | --- | --- | --- |
| `view` | `one`, `two`, `small` | `one` | One picture large, two beside each other, or each at its real sizes. |
| `at` | a number | `0` | Which picture it shows, from 0. |
| `other` | a number | `1` | Which one stands beside it. |
| `sizes` | words | `Large:360 Small:246 Phone:168 List:120` | The sizes they will be seen at: `Album:300 Phone:96`, in points. |
| `empty` | words | `No pictures yet` | What it says while there is no picture in it. |

It has all that [`pro-dialog`](frame.md#pro-dialog) has: `heading`, `note`, `open`, `width`, `kind`, `modal`, `busy`, `changed`, `hides-close` and `size`, and the events `beforeclose` and `closed`. Here `size` is `full` at first.

| On an `img` in it | What it does |
| --- | --- |
| `data-note` | A word beside the name. |

| Property | Type | What it holds |
| --- | --- | --- |
| `pictures` | `Element[]` | The pictures in it. Only to read. |

| Method | What it does |
| --- | --- |
| `showAt(at: number, opener?: Element): void` | Opens it at a picture. |
| `step(by: number, right?: boolean): void` | Goes to another picture. With `right`, the one beside it does. |

| Event | `detail` | When |
| --- | --- | --- |
| `choose` | `{ value: number; values: number[] }` | Another picture is shown, by its place. |

| Slot | What stands there |
| --- | --- |
| none | Pictures, as `img` or `canvas`. `alt` is the name. |
| `foot` | Its buttons. One with `data-pro-close="save"` closes it with that value. |
| `state` | At the right of its head. |
| `over` | What `keepOver` puts there. |

| With a mouse and keys | What happens |
| --- | --- |
| ← → | The one before, the next one |
| ⇧ ← → | The same for the one at the right |
| Esc | Closes it |
| **With a finger** |  |
| Swipe | The next one |
| Tap outside | Closes it |
