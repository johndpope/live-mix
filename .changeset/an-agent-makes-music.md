---
'@kieranklaassen/live-mix': minor
---

A model makes music and sound effects, and finds the sounds for them. `./headless` is the engine
with no browser. A piece of music is a document: its parts with their sounds and effects, its
sections with the notes, chords, steps and loops they play, its form and its mix. `checkPiece`
reads one and says what is wrong where, with the nearest thing that is right, and `renderPiece`
makes the samples, the same ones every time. `renderSound` does so for a recipe of a sound
effect, and 227 of those are in `RECIPES`. `reportPiece` and `reportSound` say what came out:
loudness, the balance of the parts, what hides what, and the problems worth mending, measured and
never heard.

`HEADLESS_TOOLS` puts that in a model's hands as six tools, each with its description, the JSON
schema of what it takes, and the function that does it: `find_sounds`, `sound_folders`,
`describe_sounds`, `make_music`, `make_sound` and `measure_audio`. There are three ways in. Code
calls `callTool` over a host, which is `nodeHost({ out })` of `./node` on a person's machine. A
terminal runs the package's new program, `live-mix <tool> <arguments>`. And a client of the Model
Context Protocol starts `live-mix mcp`, or is answered by `serveStdio`. What is made lands in one
folder as numbered versions of a WAV, its document, its report and a picture, and nothing that is
there already is ever written over.
