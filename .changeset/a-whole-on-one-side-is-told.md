---
'@kieranklaassen/live-mix': patch
---

A report tells when all of a sound lies on one side. `one_sided` is told of a piece, of a sound effect, of a file and of a stretch of one, where one side lies 6 dB or more under the other or has nothing on it. In a piece it names the parts that make it so, and says whether that is their `pan`, a `pan` that moves or what they play. It comes with the change that puts them in the middle: a `pan` of 0, the move taken out, or the effect `utility` with a `width` of 0, which takes the place of a `utility` or a `stereo-widener` that the part has already. In a sound effect it is the `width` of each layer that plays a recording, and `stereo-widener` where none does. Where there are as many effects as there can be, no change is named, and the words say to put it in the place of one of them. A sound effect that its own recipe puts on a side is not told of, nor is a rehearsal of a game, where things stand where they stand.

A stretch of a piece that `measure_audio` is given, and a reel that is cut from one, are told of their sides where the whole piece is. The stretch has the parts and the change of that report, and the reel says that it has them.

`gone_in_mono` was told of the tones of a part alone. It is told of a whole as well now, of a piece, a sound effect or a file, where 6 dB or more of it are lost once left and right come out of one speaker. Where a part is named for it already, the whole is not told of besides.

Every report has how far a sound leans as `whole.lean`: by how many dB its right side is louder than its left, and under 0 where the left is the louder one. Beside a report that was kept from before it had that figure, neither is told as new. The report of a file or of a sound effect does not say any more that nobody looked at its sound in mono, and that of a piece says so of its parts alone. That of a rehearsal says it as before. Where a version leans to the other side than the one before it, the line on both names the two sides.
