---
'@kieranklaassen/live-mix': patch
---

The bank of a game takes a change to a piece that was made: `"piece": {"from": "harbour-at-six@2", "change": {"form": "A B A"}}`, in its music and in its stings. A rehearsal keeps all of that piece in the bank, so the next change to it needs no `from`, and one that names `from` again begins there anew and says so. In a rehearsal a change that is laid on the name of a piece is one to that piece, unless it has all that a piece of its own needs, and the answer says which of the two it was read as. It was taken for a whole piece before, and refused.

A piece and a sound that are written in a bank are changed as `make_music` and `make_sound` change theirs. One knob of an effect that stands alone in a list leaves its preset and its other knobs as they are, where they went without a word before, and another `sound` takes the `preset` of the one before with it, where that was refused.

What `bake_game_audio` and `rehearse_game_audio` number as to be put right in the music goes into the bank each time, with the call that was just made. For a piece that the bank has by its name it was a call of `make_music` before, and then one more. How long music goes on is counted until the last section that is new is over, in whatever order its form has them, so `A B A A B B A` is told as `A B A B` is. Music whose sections last for less than 20 s when each is counted once is told as well, however long its form is. What has 20 s or more of its own is told with a ready change, also where an instrument holds a note through its sections. For what has less, has layers or has no part that can rest, the line has the change with an empty place for each section that is still to be written, how many these are and how long each lasts. A section with the layers of a dial that all but falls silent is told from 7 dB under the others on, where it was 8.

Music of less than 15 s beside longer music, and no danger by its name, may be a tune that is heard once. Its line says how it is written under `stings` too, and a danger is held against it only where there is no other calm music.

What `bake_game_audio` says for the person who gets the folder has two things more: how long the music plays before nothing new comes, and a sentence for each thing in the music that is still to be put right.

A take of single notes that a piece only lets run is told with what to do first: make the instrument, then write the tune for it. The report says no more beside that that the same part comes by no beat, which its JSON still has.
