---
'@kieranklaassen/live-mix': patch
---

A wind, a singer and a lone string player who perform a part (`performing`) sound one note at a time, also where what plays them is a recording: a note ends where the next one is struck, where both were heard for about a fifth of a second. A piece in which one of them performs on recordings is made again, once, and sounds different there. `"performing": { "hand": "strings", "solo": true }` says that one player plays the part, and `"solo": false` that several do.

A wind, a singer and a lone string player sound one note at a time, also where what plays them is a
recording. A note used to ring on under the next one for as long as its instrument takes to let go,
so that both were heard for about a fifth of a second at every join. Now a note ends where the next
one is struck, and both are heard for 60 ms or less at most joins. Before a recording that comes up
slowly a note takes longer to go, so that the dip between the two stays about as deep as it was. Notes
that are written together still sound together, and so does a note that is held under those that follow
it, or under another line. A `release` that a piece sets or moves itself still says how long the notes
of that part ring on. Recordings that are taken in turn still go round, though among very short notes one
of them can come twice in a row more often than before.

Winds are taken for one player, unless the name or the tags of the recording say that it is a
section or an ensemble. Strings are taken for several, unless these say `solo`. A part can say it
itself: `"performing": { "hand": "strings", "solo": true }`, or `"solo": false`.

A part that no such player performs is exactly what it was, and so is one that an instrument of the
package plays. A piece in which a wind or a lone string player performs on recordings is made again,
once, also where a take of it was kept from before.
