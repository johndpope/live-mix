---
'@kieranklaassen/live-mix': patch
---

The report of a piece and its check for wrong notes are right in more places. A wrong note that lasts for one beat is told wherever it stands, and low thirds are judged by the height that is heard where an instrument is tuned by an octave. A clap and a kick that are both a person's own recordings no longer count as one voice, so a clap that the kick covers is told. A change to a piece of a recording is offered only where it can be made, and `read_notes` writes out strokes that fit no usual step.

**A note is read as it sounds.** Low thirds and a pedal that blurs are judged by the height that is heard, where an instrument is tuned by an octave. A wrong note that lasts for one beat is told wherever it stands, and no longer in some bars alone. The overtones of a low note that dies away are as loud beside it as they are. A sound that slides into its note is not said to be out of tune before the render.

**Two recordings are two voices.** A clap of a person's own beside a kick of a person's own was taken for one voice with it, so nothing told that it could not be heard. Only two recordings of one kick, or of one snare, count as layers.

**What is told can be done.** A part that holds an old note as long without its room is told of its own ring, and no longer to send less to the room. A change that moves a piece of a recording is offered only where the section holds such pieces, and each one that is offered is taken. On one speaker a part is "gone" from 15 dB on, and below that it is told how much softer it is.

**The remarks.** A felt piano with more of its own room than it comes with stands in a room, and an instrument whose own drive is turned up is not clean as it was made. That all sections are as loud as each other is not said where one of them is silent. A drum outside of the key is told with each of its four strongest notes that lies outside.

**`read_notes`.** Strokes that fit no other step are written in steps that all of them fit, and those of a pickup have a bar of their own before the first. A recording that is only called a cymbal, such as "Joy Ride", keeps its notes where they are surely read. In a MIDI file with more than fifteen parts that have notes, one with a pedal has a channel of its own. The key that was heard of a sound with fewer than three notes is told only where these lie in it.

A piece sounds as it did, and a report that was kept before is read as it was.
