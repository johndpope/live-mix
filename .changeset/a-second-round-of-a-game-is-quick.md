---
'@kieranklaassen/live-mix': minor
---

A second rehearsal of a game makes only what is different in it. What was made for it is held in
memory for as long as the program runs, beside the stretches of pieces and under the one limit of
`HeldRenders`. So a cue that moved makes nothing, another sound makes that one, and
`bake_game_audio` only packs and writes what was just rehearsed. The answers say how many things
were made and how many were there from before. A change of the room, of the ambience or of the music
can take a time of its own: `audio.room('hut', { over: 0 })` in a game, and `"over": 0` beside it in
a cue of a script. 0 is at once, and music waits for the end of no phrase then: what plays goes to
nothing in that time, and the next piece begins when it is gone. `"ceiling"` in the `mix` of a bank
is the true peak over which nothing of a game comes out, -1 dBTP unless given. A bake with
`"check": true` says what is wrong, what it would make and what stands, and makes nothing. One with
`"tidy": true` takes away the files of earlier bakes that the bank does not name, once it is baked.
**Breaking:** for that a `GameFolder` of your own needs `remove(file)`, which takes a file away and
answers how many bytes it had, or `undefined` where there is no such file. A note that begins less
than 0.01 beats before its section, which was refused, is taken to begin with it, in a piece of
`make_music` too. Of a piece in a bank with `"loop": false` the answers say that a game plays its
music round and round all the same.
