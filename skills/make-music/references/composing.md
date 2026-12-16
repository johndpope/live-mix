# Composing

The piece as a short film in words first, then as music.

## The story

First write 300 to 900 words: who it is, which small thing they want, what stands in the way, the one act by which it turns, the last picture. Build it on one thing that music can do: come nearer, wait, fall out of step and find it again, break off, be silent before an answer. Soft, a rise, a stop and then all at once is what everybody writes.

Somebody carries a ladder upstairs at night, alone, and knocks against the wall. A door opens: "Wait, I'll take the other end." Two carry it up.

Then a line for each scene: how long, who plays, how high, how loud, who is silent, how it lets go.

- stairs, 12 s: the tune, low and alone. A knock breaks it off.
- door, 8 s: a second voice with its first notes, higher. It waits, not at home.
- both, 15 s: the two side by side, hands, bass. It comes to rest.
- end, 16 s: the first notes again, slower, over a chord they never had.

## A tune of its own

The first tune that comes is everybody's: two who wrote here came to the same four notes. Take a sentence out of the story: its stresses are the long notes, and it rises and falls as the voice does. Write three, keep the one you would know after two notes. It has one highest note and uneven breaths. Here: a long note, a fall of a sixth, small steps.

Where recordings lead, each is an actor. Find the phrase that says the line and let it speak to its end. When it comes back, something has happened to it: another bass, only half of it, nobody beside it.

```json piece
{
  "title": "The other end",
  "tempo": 72,
  "meter": "3/4",
  "key": "Eb major",
  "parts": {
    "one": { "sound": "Upright piano", "role": "lead", "send": "room" },
    "two": {
      "sound": "chamber-strings",
      "params": { "players": 1, "attack": 0.15 },
      "role": "lead",
      "level": -2,
      "send": "room"
    },
    "hands": { "sound": "felt-piano", "feel": { "late": 20 }, "send": "room" },
    "low": { "sound": "sub-bass" },
    "wall": { "sound": "wood-knock", "level": -6, "send": "room" }
  },
  "spaces": {
    "room": { "device": "expanse", "params": { "size": 0.15, "decay": 1.2, "lowCut": 280 } }
  },
  "sections": {
    "stairs": {
      "bars": 5,
      "play": {
        "one": "C4:2 Eb3:.5 G3:.5 | F3:1 G3:.5 F3:.5 Bb2:1 | r:3 | C4:2 Eb3:.5 Ab3:.5 | G3:.5 r:2.5",
        "wall": "r:12.5 C4:2.5"
      }
    },
    "door": {
      "bars": 3,
      "play": { "two": "r:1 C5:2 Eb4:.5 G4:.5 F4:5", "hands": "r:4 [C3 G3 Bb3]:5" }
    },
    "both": {
      "bars": 6,
      "chords": "Abmaj7 | Bb/Ab | Fm7 | Eb/G | Cm7 | Ab",
      "play": {
        "one": "C5:2 Eb4:.5 G4:.5 | F4:1 G4:.5 F4:.5 Bb3:1 | C5:2 Eb4:.5 Ab4:.5 | G4:1 Bb4:.5 C5:.5 Eb5:1~ | Eb5:1 D5:.5 C5:.5 G4:1 | Eb4:3",
        "two": "Eb5:2 G4:.5 C5:.5 | Bb4:1 C5:.5 Bb4:.5 F4:1 | Ab4:2 C5:.5 Eb5:.5 | Eb5:2 G5:1~ | G5:1 F5:.5 Eb5:.5 D5:1 | C5:3",
        "hands": "r:.5 [Ab2 Eb3 G3]:2.5 | r:1 [Ab2 F3 Bb3]:2 | r:.5 [F2 C3 Ab3]:2.5 | r:1.5 [G2 Eb3 Bb3]:1.5 | r:.5 [C3 G3 Eb4]:2.5 | r:1 [Ab2 Eb3 C4]:2",
        "low": "Ab1:3 | Ab1:2 Bb1:1 | F1:3 | G1:2.5 r:.5 | C2:2 Bb1:1 | Ab1:3"
      },
      "moves": { "two.pan": 0.8, "hands.pan": -0.8 }
    },
    "end": {
      "bars": 5,
      "tempo": [64, 46],
      "play": {
        "one": "C4:2 Eb3:.5 G3:.5 F3:1 r:11",
        "two": "r:4 G4:.5 F4:.5 Eb4:10",
        "hands": "r:5 [B2 Gb3 Bb3]:10",
        "low": "r:5 B1:10"
      },
      "moves": { "low.level": -5, "mix.level": [0, 0, -45] }
    }
  },
  "form": "stairs door both end",
  "mix": { "loudness": -14 }
}
```

## What makes it arrive

`both` is 7 dB louder than `door`, 5 on a phone. Under 2 is none, 4 is a great one. What each gave, on large speakers and on a phone:

- the second voice and the hands 4.4 and 3.2, of it 2 and 1.3 from the sides
- the tune an octave higher 0.8 and 1.4
- the bass 1.1 and nothing: drums and bass alone do not arrive on a phone

Write the biggest scene first, and keep out of the others what only it may have: the lowest note, the highest, the sides. Before it take something away: a beat of nothing while the room rings, or one voice alone.

## While you write

- The bass is a second tune: one held note at first, a walk in the big scene. Thirds lie above B flat 2, below it only roots, fifths and octaves.
- Each voice has its own octave, and answers in the gaps of the tune.
- The same tune over another bass says something else: here the last E flat lies over B.
- Write with the notes what opens over a whole scene: a filter, a level, a `pan`.
- Not all enter on beat 1 and play to the end: one comes early, one late, each rests one bar in four.
- Nothing comes twice as it was. A loop is cut anew before its fourth round.

## The end

Take parts away scene by scene, and slow down. A held tone between 200 Hz and 2 kHz carries the last seconds, for a phone plays no deep note: here the last note of the tune. It sounds before the last player stops, or the piece ends there. Then all falls together, the lowest voice too, in a straight line: 5 dB a second for eight seconds. A `fadeOut` drops 20 dB in one second. Where drums leave, a crash 4 to 6 dB under the mix covers them.
