# Record an instrument in an evening

What to play, how long, and in which order.

Give the person the first two parts before they begin. Three rounds of a piano are ten minutes of playing.

## The room and the phone

- The quietest room at its quietest hour, with the fridge, the heating and the phone's own sounds off. Take curtains and a carpet over bare walls: a room that was recorded stays in every note, and the piece adds its own.
- A phone will do. Lay it on a cushion an arm's length away, and do not move it until the last note. If its recorder has a setting for quality, choose the one without loss.
- With a microphone, record WAV at 44.1 or 48 kHz. Play the loudest note first, and let its peak be at about -6 dB. What went over the top stays broken.
- Every note is brought to one loudness later, and the hiss of a soft one comes up with it. So "soft" is how one plays for somebody in the room, and not the softest there is.

## What to play

- **Piano, guitar, marimba, bells:** C, D#, F# and A in each octave. Then no recording is moved by more than one semitone. Two octaves below the middle and two above it are 17 notes. Let each ring until it is gone, or for 8 seconds.
- **Voice, bow, breath:** every second semitone, steady, for one breath or 10 seconds. A note can never be held for longer than it was recorded.
- **Drums:** each of them four times softly, four times in the middle and four times hard, and each left to ring out. Then no two strokes are the same.
- **Glasses, bowls, pans:** five to eight of them, each struck once softly and once hard. Water makes a glass lower.

One round goes from the lowest note to the highest at one strength: first all of them softly, then all in the middle, then all hard. Between two notes the hands are still for two seconds. Nobody speaks. A note that went wrong is played once more, and written down.

Each round is a file of its own, with no more than 48 notes in it and no longer than ten minutes. Its name says what is in it, such as `Old upright soft.wav`, and all of them go into a folder of their own.

A voice, a bow and a breath begin so softly that no beginning is found. So the person clicks their fingers before each of those notes.

## What you do with it

1. Add the folder, and let `describe_sounds` tell you where each note begins. Count them. There are as many as were played, or something else was heard as one.
2. Write one `.sfz` for all rounds, with a `<region>` for each note. How that is done is in [instrument-file](instrument-file.md). Where there are clicks, begin 0.2 s after each of them. The silence before the note is left out when it is played.
3. Two rounds share the keys with `hivel=63` and `lovel=64`. Three have `hivel=42`, then `lovel=43 hivel=84`, then `lovel=85`.
4. Play every note once, as it is said in [make-instruments-from-samples](../SKILL.md), and have the person listen.
5. If a note is spoiled, take its `<region>` out. The notes beside it play its keys as well.

An old piano needs no tuner. A note that is up to half a semitone off is put right when it is played.
