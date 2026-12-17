---
'@kieranklaassen/live-mix': minor
---

A game plays all of its sound out of one document. `./game` is an audio engine for a page:
`createGameAudio({ bank })` is told what happens, by name (`play`, `hold`, `music`, `ambience`,
`room`, `dial`, `sting`, `say`), and decides what of it is heard, when and how loud. The bank is
JSON and is changed without touching the game. It has sound effects in several variations, with a
least time between two of one and a limit to how many sound at once, sounds that go round for as
long as something lasts and stand somewhere in the world, music that changes at the end of a phrase
and whose parts come in and leave with what happens, short pieces laid over it, ambience, rooms,
and spoken lines that the rest steps back for.

It begins with the first press, as a browser asks, and stands still while nobody looks at the page.
It loads what the first minute needs and the rest as it is asked for, and beside what plays it keeps
up to `budgetBytes` of decoded sound. No call throws: `state()` says what is heard, what was dropped
and why, and what is missing. `readBank` says what is wrong in a bank and where, and `SPACES` has
the places that a room can be, which a sound effect can be made in as well. A sound that has no file
yet can be made in the page with `renderSound` of `./headless`.

Two tools make a bank ready for a game. `rehearse_game_audio` plays it from a script of what the game
does, before there is a game, and reports when music changed, how loud it was with each set of its
layers, what was dropped and how far the rest was under each spoken line. `bake_game_audio` makes the
files, packed, with `bank.json` beside them, and after a change only what was changed. See
docs/game-audio.md.
