---
'@kieranklaassen/live-mix': minor
---

A big section stays big in a piece that is made loud: the last limiter turns down for about a tenth
of a second at each peak, where it held a whole loud passage down. In a piece whose loudest two
seconds stand 5.6 dB over the rest, -14 LUFS takes 0.5 dB of that, where it took 1.6. A piece that
was made before and whose peaks have to be held sounds different when it is made again: its loudest
places are louder beside the rest, and the whole is mostly a little nearer to the loudness asked
for.

The last limiter of a piece held a whole loud
passage down and not only its peaks, so what was loud no longer stood as far over what was soft. The
whole piece is there before the limiter begins, so it now works out beforehand where to turn down and
by how much. It does so for about a tenth of a second at each peak, and cuts off the little that is
still over. In a piece whose loudest two seconds stand 5.6 dB over the rest, -14 LUFS took 1.6 dB of
that and takes 0.5 now. In one where they stand 20 dB over it, -12 LUFS took 3.8 dB and takes 0.8. What
the limiter adds beside the music is less as well: by 10 to 14 dB in fourteen of seventeen mixes at
-14 LUFS, and by 6 or 7 dB in the other three.

A piece that was made before, and whose peaks have to be held, comes out otherwise in its loudest
places when it is made again. They are louder beside the rest, and the whole comes mostly a little
nearer to the loudness that was asked for: in six pieces with -11 to -13 LUFS, by 0.1 to 2.6 dB. Its
report can name fewer decibels that were held down than before.

Where the kicks are the peaks, their first ten milliseconds stand otherwise against what lies between
them. In eleven mixes with kicks they lost up to 0.7 dB more than before at -14 LUFS, or up to 0.3 dB
less, and at -12 LUFS up to 1.6 dB more, or up to 0.4 dB less. In a twelfth, with its drums on one side
alone and 12 dB of peaks to hold, they lost 2.4 dB more. A piece whose peaks need no holding is the
same, sample for sample.

A lone stroke over a soft bed is no longer held down so far that the piece comes out softer than it
was. One that asked for -14 LUFS came to -28.7, and to -17.7 with nothing held. It is at -16.2 now.

The report says what being loud took from the lift of a piece. `renderPiece` gives `liftLostDb`, and
the `piece` of a report has `liftLost`: how much less its loudest two seconds stand over the rest than
before its peaks were held, in dB. From 1.5 dB on a line that begins with `lift:` says so and what to
do: ask for a lower loudness, or hold the peaks down in the parts they come from. A report from before
has no such figure, and nothing is said of it.
