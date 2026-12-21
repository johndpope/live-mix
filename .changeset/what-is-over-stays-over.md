---
'@kieranklaassen/live-mix': patch
---

In a game a held sound ends again also where its id is a number or left out, and a piece that leaves
plays up to its end, where it fell silent about a second before it. In the engine without a browser,
`new Pool({ threads })` now throws a `RangeError` for less than one thread, a `channelCount` outside
of 1 to 32 throws a `NotSupportedError`, and so does `bounceScore` for a source that has only a
`url`, whose samples are to be handed in through `sources`.

In a game a sound that is held by a number, or with no id, ends again. A piece that leaves plays up
to its end and no longer falls silent about a second before it. Music that is wished for is loaded
before music that was only prepared, and `prepare()` leaves the piece that plays as it is and makes
the `rooms` that are named. What could not be had is asked for again after 30 s on a page that still
waits for its first press too, and nothing is asked for after `dispose()`.

A bake that is ended early waits for what is being written and leaves a `bank.json` that goes with
the files beside it. Two titles that come to the same name have a folder each, so that no game is
baked over another. A call with a `format` or a `folder` is no longer answered with a bake of that
game that was begun without them: it is told to wait for that one.

`live-mix` ends in good order when it is told to. A call exits with 143 then, and with 129 when its
terminal is closed, as with 130 at Ctrl-C, and the server with 0. No lock and nothing half made is
left. `new Pool({ threads })` raises a `RangeError` for less than one thread, where nothing would
ever be made, and with an `idleMs` of `Infinity` a thread no longer ends at once.

On a `HeadlessContext` nothing of an earlier sound is heard once a delay or a compressor has rested.
A loop never plays the sample behind its end, and of two ramps that end at one time both are kept.
`channelCount` takes 1 to 32 and refuses anything else with a `NotSupportedError`. `bounceScore`
refuses a source that has only a `url` with the same error, names it, and asks no address for it.

An `.sfz` file whose `#define` names make it more than 5,000,000 signs longer is read up to there,
and a warning says so. A name that ends with a sign that no name can end with is refused with a rule
that says so, and a space at an end of a name is shown.
