# Record an instrument in an evening

What to play, how long, and in which order.

Give the person the first two parts before they begin. Three rounds of a piano are ten minutes of playing.

## The room and the phone

- The quietest room at its quietest hour, with the fridge, the heating and the phone's own sounds off. Take curtains and a carpet over bare walls: a room that was recorded stays in every note, and the piece adds its own.
- A phone will do. Lay it on a cushion an arm's length away, and do not move it until the last note. If its recorder has a setting for quality, choose the one without loss.
- Nobody touches the stand of the microphone or the table that it is on, and feet stay where they are, until the last note is gone.
- With a microphone, record WAV at 44.1 or 48 kHz. Play the loudest note first, and let its peak be at about -6 dB. What went over the top stays broken.
- Every note is brought to one loudness later, and the hiss of a soft one comes up with it. So "soft" is how one plays for somebody in the room, and not the softest there is.

## What to play

- **Piano, guitar, marimba, bells:** C, D#, F# and A in each octave. Then no recording is moved by more than one semitone. Two octaves below the middle and two above it are 17 notes. Let each ring until it is gone, or for 8 seconds.
- **Voice, bow, breath:** every second semitone, held steady for one breath or 10 seconds, and never for less than 4. Then a note goes round in its steady part, and a piece holds it for as long as it wants.
- **Glasses, bowls, pans:** five to eight of them, each struck once softly and once hard. Water makes a glass lower.
- **Drums:** a file for each of them, struck four times softly, four times in the middle and four times hard, and each time left to ring out. Then no two strokes are the same.

One round goes from the lowest note to the highest at one strength: first all of them softly, then all in the middle, then all hard. Once a note is gone the hands are still for two seconds before the next. Nobody speaks, counts or clicks. A note that went wrong is played once more: up to four of a key are kept, and the clean ones are taken.

All rounds of an instrument go into one file, for soft and hard are told apart by what lies beside them. It may last ten minutes. If that is not enough, leave out the round in the middle. The name says what it is, such as `Old upright.wav`.

## What you do with it

```json make_instrument
{ "name": "old upright piano", "of": "Evening take" }
```

1. Add the folder, and send this. A take of 15 notes in three rounds came out as 15 keys. Eleven of them had a recording of each round, and the four highest had one softer and one harder.
2. Compare the keys with what was played. What was left out stands under `weak`, with its time and the reason, and so does a key that stays with something wrong: another note that still sounds in it, a slide into its note, an end that comes too soon. Keys that lean far to one side stand there too where they are a quarter of all or more. Most often a note was let go too soon, or the one before it still rang. A note that was struck more than once, and that no key is near to, is named. A step or a chair after the last note is told as a noise, with the call that takes it in all the same. One that rang for half a second before a finger came off it is no loss: it is played up to there, and rings on from there.
3. The person plays such a note once more into a file of its own, and a change puts it on its key: `{"notes": {"F#3": "F sharp once more"}}`. Or `null` takes the key out, and the notes beside it play it as well.
4. Play every key as it is said in [make-instruments-from-samples](../SKILL.md), and have the person listen.

A voice, a bow or a breath begins softly, and is found all the same: 26 notes of a bow in two rounds gave all 13 keys. With a click of the fingers before each note one key was lost, for every click is a stroke as well.

## How long a held note lasts

`make_instrument` looks in each new recording of a bow, a breath or a voice for a stretch that its note can go round in, where both ends are alike. The answer says what came of it:

> A4, C5 and A5 go round in their recordings, so a note of them lasts for as long as it is held. E5 is over after 1.5 s: a recording of it that is held steadily for 4 s or longer can go round.

- A piece says it when a note is held for too long: "E5 at 16 s is over 4.6 s too soon". Write that one shorter, or have it recorded once more. One that swells, fades or slides all the way comes nowhere back to what it was.
- `{"from": "evening flute", "change": {"loop": false}}` has none of them go round, and `null` in its place takes that back. On a key it does so for that one: `{"sound": "Flute low", "loop": false}`.
- `"loop": true` in a change looks at an instrument that was made before notes went round, and at one whose name does not say whether it was held, such as "hundred pipes".
- In a piece a long note of a bow, a breath or a voice grows to its middle and falls again by itself: one of twelve seconds by 7 dB and by 9. With `"feel": {"shape": 0}` on its part it stays level.
- No number says how it is heard where a note goes round. Let the person hear the first long one.

## Drums and an old piano

A drum goes into a kit by its strokes. `describe_sounds` tells when each begins, and each is a stretch: `"snare": [{"sound": "Snare take", "from": 1, "to": 1.9}, …]`. They are played in turn, and where they are 6 dB apart, softly and hard: [kits](kits.md).

An old piano needs no tuner. A note that is up to half a semitone off is put right by itself.
