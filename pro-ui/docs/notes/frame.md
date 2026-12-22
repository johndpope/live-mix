<!-- Written by hand. The build puts it into docs/elements: what stands before the first heading at the head of the page, and the rest under the element of that name. -->

The help of the page comes with this part, and so do the tips: resting on a control says its name
and its key. [The help](../help.md) says what an app writes for it.

## pro-meter

`set({ level, rms, right })` is made for every frame. The highest stays until a person presses it, or
`clear()` is called.

## pro-state

It says its state, or its `label`, to a screen reader as well. The `aria-label` that a page writes on it
stays, for a name that is not drawn.

## pro-progress

How far it is follows its name on one line, and what stops it stands at the end of the bar.
`left="auto"` works out how long it still takes from its own pace. With `stop=""` it has no button of
its own, and what stands in `action` is in the place of that while the job runs. It says that a job
has started only of one that has not come any way yet.

## pro-dialog

```js
if (await ProDialog.ask({ heading: 'Throw away the take?', yes: 'Throw away', danger: true })) take.remove();
const answer = await ProDialog.ask({ heading: 'Keep the changes?', yes: 'Keep', other: 'Do not keep' }); // 'yes', 'other' or 'no'
```

- `beforeclose` can be refused. With `changed` a press beside it does nothing, so that nothing is
  lost by it. One that closes a menu or a list of it closes that alone.
- The focus goes to what is marked to have it by `autofocus`, or to the first thing that is typed or
  chosen, or to its first button. A dialog that is marked so itself has it, and takes no key but its own from the app. It goes back to what opened it. From one that leaves the work to be used, it
  goes back only where it was still inside.
- A dialog that was opened from it, such as a question, closes when it does.
- It stands in the middle of the window less what `--pro-safe-right` and its three neighbours leave
  free. Set on the dialog itself, as `style="--pro-safe-right: 320px"`, they keep it off a dock that
  stays in sight.
- From the first key or press in it, it grows downwards and its head stays where it was. It goes up
  only once there is no room left under it.
- What Tab leads to is scrolled to whole. With a margin for the scroll on a field, as
  `style="scroll-margin-top: 40px"`, its name over it comes in sight as well.
- What stands in it hears Escape before it does, also where an app listens at its root. One that has
  a use for the key stops it or prevents it, and the dialog stays.
- It goes from over the work to beside it, and back, when its `kind` changes while it is open.
- Once it is as high as the window, what stands in it keeps its height and scrolls by, a field of
  many lines too.
- `::part(box)`, `::part(body)` and `::part(foot)` are its window, what scrolls in it, and its foot,
  for a page that lays them out itself.

An open dialog makes all the rest of the page deaf and lies over it. What an app keeps over
everything, such as its own help card and its messages, it gives to `keepOver(el, { home })` of
`pro-ui/frame`: the element then stands in the dialog that is open, or in `home()` while none is, on
top of any menu that did not open from it, and a press on it closes nothing. The function that comes back takes it off the page.
It is a `popover` then, which the browser puts in the middle with an edge around it: `margin: 0` and
`border: 0` leave it where your own style has it.

## pro-popover

- With `controlled` the app opens it, by `show(button)`, and takes it away. A press on that button then closes nothing by
  itself, so the app's own press on it may do both. A press anywhere else, Escape, and Tab past the
  last thing in it close it and tell `closed`, as ever.
- The focus goes to the first thing in it, and back to what opened it.
- Without a `heading` it has no head, and `label` is what a screen reader calls it.
- `::part(body)` is what scrolls in it, for a page whose rows are as wide as it is.

## pro-ask

It stands around a button and asks in its place. `check(text)` gives what is wrong with a name, at
once or later, and `answer` comes when it was answered.

## pro-drawer

In a wide window it stands beside the work. In a narrow one it comes from below, and is dragged
taller or flicked away by its head. In a `pro-split` with `fold-under` the two go together.

A pane in it, such as `pro-tabs` or `pro-panel`, has its whole width. Controls that stand in it by
themselves have room at its sides, and stand under each other from its top.

With tabs in it, `label-page="{page} settings"` calls it by the page that is shown, and
`for="time stage"` names where a person chooses. The button that opens it then says what it opens at
that moment, such as Camera settings while a clip of the lane Camera is chosen. Where no page has the
name of what is chosen, it opens at the one that `label` says.

## pro-split

Delete puts the line back, also where a double click puts a pane away.
`alone('b')` leaves one pane, through splits in splits, and `back()` puts all as it was.

## pro-list

- An app with thousands of lines gives `items` and `line`, which makes the line of one item. Only
  those in view are on the page.
- A `pro-line` in a `pro-line` makes a tree. A `pro-search` that names the list by `for` finds in what is
  folded too.
- Lines are carried out as `kind`, and the list takes what it `accepts`.

## pro-tabs

A page fills the height by itself and scrolls in itself. Its element says all that its tab needs:
`tab`, and the `data-` words below.

With a `data-icon` or an `<svg slot="icon-cut">` for each tab, `named="chosen"` keeps the words of the
chosen one beside its sign. The rest have their names in the tip and for a screen reader. Where
room runs out the signs stand nearer to each other, then those words are cut, then they go: a sign
never leaves. `data-count` and `data-dot` stay on each.

With `alone` it is the bar and no more. Each tab is an empty element then, `<i tab="mix"
data-label="Mix">`, and the app shows what belongs to it elsewhere. With `controlled` a press tells
`beforechange` and the bar waits for the app to set `value`, which may be `""`: then none is chosen.
Every other `data-` word on a page's element stands on its tab as well, so an app that asks what was
pressed finds its own word there.

## pro-panel

⌥ click on a heading folds all that stand beside it. `keep` remembers in this browser what was
folded. The headings of panels under each other begin on one line, also where one of them is `fixed`,
and what switches a panel off stands at its right end.

## pro-row

In a narrow panel all its rows put their labels above, together. A row whose control is a number
needs no `pro-row`: those controls have their label in the same column.

An app that has the label of a control beside it, as `<label for="speed">Speed</label>`, gives it
`slot="label"`. It is drawn in the column of labels and names its control, and the row is no group:
that would say the name twice. A `<span slot="label">` does the same for what is only read.

## pro-list-head

Outside of a `pro-list` and `pro-tiles` it is the heading of what comes after it: it folds nothing, has
no arrow and stays where it stands. Its name is its `label`, or what is written in it.

## pro-palette

- Commands are `pro-item` in it, and any button of ours elsewhere that has the attribute
  `command`.
- With `takes` an item asks for a number or a word first, and `pick` has it as `argument`.
- `sources` finds what is not a command: each has a `find(words)`, at once or later.

## pro-bar

A child with `gives="2"` goes into the menu before one with `gives="1"`, and one with
`gives="never"` stays. One with `gives="always"` stands in the menu at every width, with its name:
that is the place for what is set once a week. The words in a `kind="title"` stay by themselves, and
are cut when there is no more to give.

- The arrows go from tool to tool, and Tab leaves the bar. A tool whose arrows change what it holds,
  such as a slider or a field, is left by Tab, which goes on to the next tool.

- A `kind="quiet"` button with a word has the ground and the edge of a button here, since a word beside
  it may also be a name or a number. A sign alone stays bare. Elsewhere a quiet button stays bare too.
- What is on in the menu has its tick there. Only what nobody may miss is said on `…` as well: that
  something records, is live or has failed.

## pro-notice

It is read out as it comes: an error at once, and the rest when there is time. A `role` that the page
wrote on it stays, also with `quiet`. In a narrow place what can be done about it stands under the
words.

## pro-toasts

One stands on a page. `say(text, { history })` puts an Undo on the message. F6 goes into them and
back, and Escape closes the newest. A message stays for four seconds, or six with a button, and longer
when it is long; an error stays until it is closed.

## pro-undo

Without a `history` it is about the one of the page, the last `ProUndoStack` that was made. Held, or
right-clicked, it lists the last steps.

## pro-keys-sheet

Its lines come from the page: all `keys` of buttons and items, the commands of the library, and
what `pageKeys().add()` was given. With `editable` a person gives a command another key, and
`change` tells it, so that the app can keep it and give it to `setKeys()`.

One key with one meaning is one line, where a command of the library, a button and an item of a
menu all have it, and it has the words of the app. They mean the same when they share a key and a
word, or when the app writes the name of the command, as in `keys="split"`: then a key that is
changed is changed there too. Two meanings of one key are two lines.

## pro-log

`print(text, level)` with `as-lines` is for the output of a job. For a talk put `pro-entry` in it, and
`append()` to an entry as its text comes in.

`again` comes while the caret is in the field. A `pro-text` takes the words there by
`restore(text)`, or as its `value` where it is `controlled`.

## pro-drop

What is dropped anywhere on the page beside it does not open in the window. A file that is not
taken is in `refused`, with why.

## pro-file

In a form it sends the files themselves under its `name`. While it is `busy` it takes no other file.
