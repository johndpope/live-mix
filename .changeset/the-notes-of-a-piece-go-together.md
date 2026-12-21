---
'@kieranklaassen/live-mix': minor
---

The report of a piece tells where its notes do not go together and what to change, as where two
parts lie a half step apart (`clash`) or a chord rings on over the next one (`chord_rings_on`). The
new tool `read_notes` writes out what is played in a piece or a recording. A part that follows the
chords no longer has two low notes a half step apart where the chord can be set out without them, so
a piece in which it did has other notes there now, and can have others in the chords after it.
**Breaking:** in a page, `./headless` needs a browser with WASM SIMD (Safari 16.4 or later) for every
piece, since it listens to the notes of what it renders.

An agent is told where the notes of a piece do not go together, and it gets those notes to work
from. The report hears each part of a finished piece by itself, as loud as it is in the mix, and
says where two parts are a half step apart and nothing in the music asks for it (`clash`), where
two low notes of one part are (`clash_in_part`), where a chord rings on over the next one
(`chord_rings_on`), where a strong overtone of a low note is in the way of another part
(`overtone_clash`), what is out of tune (`out_of_tune`) or outside the chord and the scale
(`tone_outside`), which instrument sounds other notes than are written (`unwritten_notes`), and
what is gone where left and right come out of one speaker (`gone_in_mono`). Each of them names the
notes, the place and what to change. Two notes that are close and likely meant so are a remark,
`close_tones`. The report also has for how much of the time each of the twelve notes is heard
(`twelve`). `wrong_notes`, `rubbing_notes`, `low_thirds` and `muddy_pedal` leave out what one of
these says already. `wrong_notes` and `rubbing_notes` also leave out a note that is close to another
for a reason, such as one that is held over from the chord before. `wrong_notes` leaves out a note
that a line passes by half steps, and where no chord is written one outside the key that has its
chord in what is played.

`make_music` with `"check": true` holds a piece to the same rules before it is rendered, and while
a piece is rendered its progress says so too. For that it strikes a few keys of each instrument.

The new tool `read_notes` writes out what is played in a piece or in any recording: the chords,
each part bar by bar, and when its pedal comes up. Of a recording it says how sure that is. It
writes the notes as a MIDI file too, and `make_music` puts such a file beside every piece. Of a
blind reel it tells nothing, since its notes would say what is wrong in it. In code these are
`sheetOf`, `sheetOfRecording`, `sheetText` and `midiOf`.

A part that follows the chords no longer has two notes low down that are a half step apart, a half
step and an octave, or lower still a major seventh, where another way to set out the chord has none.
A piece in which it did has other notes there now, and can have others in the chords after it, which
follow on from there.

See docs/report.md, docs/headless.md and docs/pieces.md.
