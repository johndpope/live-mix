---
'@kieranklaassen/live-mix': minor
---

A model makes music and sound effects, and finds the sounds for them. `./headless` is the engine
with no browser. A piece of music is a document: its parts with their sounds and effects, its
sections with the notes, chords, steps and loops they play, its form and its mix. `checkPiece`
reads one and says what is wrong where, with the nearest thing that is right, and `renderPiece`
makes the samples, the same ones every time. `renderSound` does so for a recipe of a sound
effect, and 236 of those are in `RECIPES`. `reportPiece` and `reportSound` say what came out:
loudness, the balance of the parts, what hides what, and the problems worth mending, measured and
never heard.

All of it renders on `HeadlessContext`, an offline audio context that needs no browser.
`headlessContext()` hands one to `renderOffline` and `renderScore`, so a graph or a score of your
own renders in Node as well, and `bounceScore` does that for a score in one call. `Pool`
(`./node`) spreads the work over a thread for each core.

`HEADLESS_TOOLS` puts that in a model's hands as tools, each with its description, the JSON schema
of what it takes, and the function that does it. They find a sound in plain words and tell what is
known of it (`find_sounds`, `describe_sounds`), make music and sound effects and change what was
made (`make_music`, `make_sound`), measure any of it (`measure_audio`), and write out its notes
(`read_notes`). For a person's own sounds they take in a folder and list what is there
(`add_sounds`, `sound_folders`), fetch more from a link (`fetch_sounds`), and put right what the
library says of a sound or mark it as not to be used (`label_sound`). For a game they play all of
its sound with a script of what happens in it (`rehearse_game_audio`), and make the files that it
ships (`bake_game_audio`). There are three ways in. Code calls `callTool` over a host, which is
`nodeHost({ out })` of `./node` on a person's machine. A terminal runs the package's new program,
`live-mix <tool> <arguments>`. And a client of the Model Context Protocol starts `live-mix mcp`, or
is answered by `serveStdio`. What is made lands in one folder as numbered versions of a WAV, its
document, its report and a picture, with the notes of a piece as a MIDI file beside them, and
nothing that is there already is ever written over. Only the files that a game ships keep their
names, and a bake writes over those of the bake before it.

See docs/headless.md, docs/pieces.md, docs/sound-recipes.md and docs/mcp.md.
