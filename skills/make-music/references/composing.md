# Composing

The piece as a short film in words first, then as music.

## The story

First write ten sentences: who it is, which small thing they want, what stands in the way, the one act by which it turns, the last picture. Build it on one thing that music can do: come nearer, wait, fall out of step over a bass that keeps it, break off, be silent before an answer. Soft, a rise, a stop and then, at two thirds, all at once is what everybody writes.

Somebody carries a ladder upstairs at night, alone, and knocks against the wall. A door opens: "Wait, I'll take the other end." Two carry it up.

The story gives the arc, not new material for each scene: three or four scenes a minute, which share twelve parts at most. Then the lead sheet, a line for each scene: how long, who plays, how high, how loud, who is silent, how it lets go, what opens in it and what stops once that is open ([movement](movement.md), [pedal](pedal.md)). Ask of every stretch: what do I wait for now?

- stairs, 12 s: the tune, low and alone. A knock breaks it off. Does it go on?
- door, 8 s: a second voice takes up its last notes, higher. It waits.
- both, 15 s: the two side by side, hands, bass. It opens to the sides.
- end, 23 s: the first notes again, slower, over a chord they never had, and then at home.

## One tune

Take a sentence out of the story: its stresses are the long notes, and it rises and falls as the voice does. The first that comes is everybody's: write three, and keep what you know after four notes. It has one highest note and uneven breaths.

It is heard whole within the first half minute. Then it goes, and comes back at least three times, told differently each time: [variation](variation.md). What never stops cannot come back, and just before it does, nobody plays its first notes. The best return stands on other ground: the same notes over other chords, as in [a-piece](a-piece.md).

**The chords** have thirds, are struck by a hand and change by one habit: on the bar line, half a beat late, as here, or over a drum machine in one figure ([grooves](grooves.md)). They lead somewhere: what one asks for comes within eight seconds.

**Do not send this as your piece.** It shows how one is written: yours has a tune, chords and sections of its own.

```json piece
{
  "title": "The other end",
  "tempo": 72,
  "meter": "3/4",
  "key": "Eb major",
  "parts": {
    "one": {
      "sound": "Upright piano",
      "role": "lead",
      "pedal": { "change": "chords", "depth": 0.5 },
      "send": "room"
    },
    "two": {
      "sound": "chamber-strings",
      "params": { "players": 1, "attack": 0.15 },
      "role": "lead",
      "level": -2,
      "send": "room"
    },
    "hands": {
      "sound": "felt-piano",
      "performing": true,
      "pedal": "chords",
      "send": "room"
    },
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
      "play": { "two": "r:1 Eb4:.5 Ab4:.5 G4:7", "hands": "r:4 [C3 Eb3 Bb3]:5" }
    },
    "both": {
      "bars": 6,
      "chords": "Abmaj7 | Bb/Ab | Fm7 | Eb/G | Cm7 | Ab",
      "play": {
        "one": "C5:2 Eb4:.5 G4:.5 | F4:1 G4:.5 F4:.5 Bb3:1 | C5:2 Eb4:.5 Ab4:.5 | G4:1 Bb4:.5 C5:.5 Eb5:1~ | Eb5:1 D5:.5 C5:.5 G4:1 | Eb4:3",
        "two": "Eb5:2 G4:.5 C5:.5 | Bb4:1 C5:.5 Bb4:.5 F4:1 | Ab4:2 C5:.5 Eb5:.5 | Eb5:2 G5:1~ | G5:1 F5:.5 Eb5:.5 D5:1 | C5:3",
        "hands": "r:.5 [Eb3 G3 C4]:2.5 | r:.5 [D3 F3 Bb3]:2.5 | r:.5 [C3 Eb3 Ab3]:2.5 | r:.5 [Bb2 Eb3 G3]:2.5 | r:.5 [C3 Eb3 G3]:2.5 | r:.5 [C3 Eb3 Ab3]:2.5",
        "low": "Ab1:3 | Ab1:2 Bb1:1 | F1:3 | G1:2.5 r:.5 | C2:2 Bb1:1 | Ab1:3"
      },
      "moves": { "two.pan": 0.8, "hands.pan": -0.8, "one.level": 3, "low.level": -4 }
    },
    "end": {
      "bars": 7,
      "tempo": [64, 46],
      "play": {
        "one": "C4:2 Eb3:.5 G3:.5 F3:1 r:17",
        "two": "r:4 G4:.5 F4:.5 Eb4:4 Eb4:12",
        "hands": "r:5 [B2 Gb3 Bb3]:4 [Eb3 G3 Bb3]:12",
        "low": "r:5 B1:4 Eb1:12"
      },
      "moves": { "low.level": -5, "mix.level": [0, 0, -45] }
    }
  },
  "form": "stairs door both end",
  "mix": { "loudness": -24 }
}
```

## What makes it arrive

`both` is 8 dB louder than `door`, 7 on a phone. The second voice and the hands gave most of it, the sides 2, the bass half of one and on a phone nothing.

Write the biggest scene first, and keep out of the others what only it may have: the lowest note, the highest, the sides, the open filter. Except in dance music it is under a third of the piece. Before it take something away, in each piece another: a beat of nothing while the room rings, or one voice alone. Or take nothing.

## While you write

- The bass is a second tune: one held note at first, a walk in the big scene. Its beat is heard: eight notes half a beat late made a whole band stumble. Under B flat 2 no two notes lie closer than a fourth.
- Each voice has its own octave, and answers in the gaps of the tune.
- From one chord to the next a hand keeps the notes that both have and moves the others by a step.
- Not all enter on beat 1 and play to the end: each rests one bar in four.

## The end

Somebody plays the end, and it rings. Take parts away scene by scene, and slow down, by `tempo` or by `"performing": true` on the piece, not by both. Or stop at the top, and let that chord ring. A held tone between 200 Hz and 2 kHz carries the last seconds on a phone. Two beats before the last player stops it already stands at its full level, at most 4 dB under them, or the piece ends as they stop. Then all goes down together, the lowest voice too, by 3 to 6 dB a second for about ten. Where drums leave, a crash 4 to 6 dB under the mix covers them.
