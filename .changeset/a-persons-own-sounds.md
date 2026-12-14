---
'@kieranklaassen/live-mix': minor
---

A person's own sounds, found by what they are. `DiskLibrary` (`./node`) is handed a folder
and reads every sound file in it: WAV, AIFF, FLAC and, where ffmpeg is installed, the rest. It
hears what each one is (a kick or a pad, a hit or a loop, its note, key and tempo) and keeps that
with how sure it is and where it knows it from: what a person said, what the file says of itself,
its name, or its sound alone. Files named by note, and SFZ and DSPRESET files, become
instruments. `search` finds a sound by words, by key and tempo, or by another that it should be
like, `audio` has its samples, and `correct` takes a person's word over everything else. The
files stay where they are and are never written to. What was found is kept in `~/.live-mix`, or in
the folder that `LIVE_MIX_HOME` names, and the next scan reads only what has changed.

`./library` is the part of it that needs no disk, for a page that is handed files: `decodeSound`,
`hearSound`, `SoundLibrary`, and `planFit` with `fitLoop`, which bring a loop to another tempo and
key.
