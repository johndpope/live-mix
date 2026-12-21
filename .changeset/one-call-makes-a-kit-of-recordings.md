---
'@kieranklaassen/live-mix': minor
---

One call makes an instrument out of recordings. The tool `make_instrument` takes the drums of a kit,
the keys of an instrument with notes, or one recording in which somebody plays single notes, and a
piece plays what it makes by its name. An `.sfz`, an `.adg` and an `.exs` can say which of their
drums end which, as a closed hat ends the open one, and that is read now. A kit whose file says so
sounds different from before, once its folder was looked through again.

The recordings can have any names and lie in any
folders of the library. They stay where they are and as they are: what is made is an `.sfz` in
`~/.live-mix/instruments` that names each of them by its id. Tuning, levels, a late start and an
end that was cut are put right by themselves, and that is told. So is what only another recording
mends, how far the note of a kick is from a key, and how loud an open hat is by the time the closed
one ends it. A note of one long recording that was let go while it rang is played up to there, and
rings on. A change is the next version, `attic machine@2`, and a piece keeps the version it was
made with. `DiskLibrary` (`./node`) has them as `instruments`.

Drums end each other. An `.sfz` says it with `group` and `off_by`, a drum rack of Live with the
numbers of its pads, and an `.exs` with those of its groups. All three are read now, so in a piece
a closed hat ends the open one, also where the hats of one kit are parts of their own, and in the
music of a game also from its last bar into its first. A zone of the zone sampler has it as
`choke`, for whoever strikes its notes: the sampler by itself plays as before. A kit whose file
says so sounds different from before, once its folder was looked through again: that reads each
instrument file of a library anew, one time. With `performing`, a kit out of a library is played
as drums are whatever it is called, so one that is named after a piano keeps time too.

Any `.sfz` of the library can name a sound by its id, `sample=lib:…`, wherever that lies.

`make_music` tells three things that it left unsaid, and plays each as before: the bars that a
motif leaves empty where it is all that a part plays, the drums that fall silent where a section
`like` another writes that kit anew, and a part that is called after one drum and is as loud as a
whole kit. In the list of what was filled in or mended, a text that only repeats to fill its
section comes last.

`skills/make-instruments-from-samples` tells an agent of all this and has a page on kits. See
docs/sound-library.md and docs/instrument-formats.md.
