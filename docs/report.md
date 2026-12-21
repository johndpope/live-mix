# The report, and how far it can be believed

`make_music`, `make_sound` and `measure_audio` answer with a report: what is
wrong with a piece and what answers that, how loud it and each of its parts
are, and what its notes show. Whoever made the piece cannot hear it, and works
from this. The report is measured and nobody listened, so this page says what
it rests on: when in a piece it speaks of, whether its notes go together, what it
compares with, how a person is asked, what their answers are kept for, what it says of
two versions, and how often it stays silent.

## When it is heard

A problem or a remark that is heard somewhere has `at` in the report: its times,
three at the most. The worst of all comes first, then the worst of each other
section, since whoever heard it in one has not heard it in the next, and then
what is left by how bad it is. No two of them begin in one bar, or within two
seconds where a sound has no bars.

```json
{
  "code": "hidden_part",
  "said": "\"pad\" is covered in 2 bars of B: 4% of its loudness is left …",
  "at": [{ "seconds": 20, "lasts": 4, "section": "B", "bar": 11 }]
}
```

`seconds` is where that begins in the file and `lasts` how long it goes on, both
to a tenth of a second. `bar` is counted from 1 over the whole piece, as the
table of sections counts, and what is struck on a beat has its `beat` too. A
sound that is no piece has seconds alone. Where a remark names some parts and not
all of them are meant at one of its times, that time has those that are, as
`parts`. A time at which notes do not go together has those as `notes`, as in
`["Eb4", "D4"]`, first the one that has to give way, and where that is wrong by
itself the chord it is heard over as `over`. A remark has every section that it is
heard in as `sections`, and so has a problem of a part: also those that none of its
times is in. Where the figure of a problem, `measured`, is that of the worst of
them, counts the places of all or is over the whole piece, `bySection` has what was
measured in each. `same_again` has none, since it is said of a section, and neither
has `loudness_missed`, which is said of the whole piece. The words of a report say
the worst time of each problem that they tell in full, `at 0:20 (bar 11)`, or
`worst at` where there are more, and no time of a remark. What is wrong with [the
notes](#whether-the-notes-go-together) names its place and its time in what is said
of it, so they are not said again after that.

A time is found by what found the problem, from the figures it had already. In a
piece that is done bar by bar. Bars that follow on each other are told as one
stretch, from where the first of them begins, and it counts for as much as the
worst of them. For `crowded_low_end` and `lopsided` bars shorter than two seconds
are taken together until they last that long. A piece that does not go round is
over with its last sound: a time that goes on to the end of the last section ends
where the file does, and one that begins after that is left out.

| What is said                              | When that is                                                                           |
| ----------------------------------------- | -------------------------------------------------------------------------------------- |
| `silent_part`                             | The bars in which the part plays and is not heard. Worst where it is made strongest    |
| `hidden_part`                             | The bars in which too little of the part is left beside the rest                       |
| `far_part`                                | The bars in which its moves, or stepping back for another part, take too much of it    |
| `crowded_low_end`                         | The bars in which both are strong down there, or the beat on which the two are uneven  |
| `empty_section`                           | The longest silence of the section, each time it is played                             |
| `loudness_missed`, `limited`, `too_peaky` | The peaks that are held down hard, each on its beat                                    |
| `clipped`, `over_full_scale`              | The tenth of a second in which it is flat, or goes over full scale                     |
| `cut_ending`, `sudden_end`                | The last two seconds. In words it is the second at which the sound ends                |
| `clash`, `clash_in_part`, `tone_outside`  | Each place where it sounds. The longest, the lowest and the loudest first              |
| `chord_rings_on`                          | Each change of the chord over which it rings. The loudest first                        |
| `overtone_clash`, `close_tones`           | Each place where the two sound together. The plainest first                            |
| `out_of_tune`                             | Each note that is off, or all that the part plays where all of it is off               |
| `unwritten_notes`                         | Where such a note is in the way of another, or else each time one sounds               |
| `gone_in_mono`                            | Each note of a part that is gone there. None where all of the sound is                 |
| `wrong_notes`, `rubbing_notes`            | Each of those notes, wherever it is played. The longest first                          |
| `low_thirds`                              | The bars in which one begins                                                           |
| `drum_off_key`                            | Each stroke of that drum that rings outside the key. The hardest first                 |
| `muddy_pedal`                             | Each harmony into which low notes ring on. The most, the longest and the hardest first |
| `lopsided`                                | The bars in which the band that is furthest over an even mix is over it                |
| `same_again`                              | Each time the section is played from the third on. The last time first                 |
| `one_bar`                                 | From the twelfth bar on in which the part plays its one bar. The longest stretch first |
| `silence_before`, `silence_inside`        | That silence                                                                           |
| `ringing_stroke`                          | Each of those ticks, the one that stands out most first                                |
| `held_noise`                              | From where to where it stands so near to the mix that it is noticed                    |
| `off_the_beat`                            | The strokes that are far from their places, each on the beat it belongs to             |
| `hollow`                                  | The bars that have the hole. The deepest first                                         |
| `bare_tone`                               | Each phrase of such notes. The one that has most of them first                         |
| `low_note_stops`                          | The moment at which that note is let go                                                |
| `wet`                                     | Each section in which the rooms ring over the limit. The one where they do most first  |

`silent`, `one_sided`, `dark`, `dry`, `clean`, `narrow`, `one_loudness` and `all_play` are
true of all of a piece, so they have no time. `struck_at_once`, `one_touch`,
`no_figure` and `bare` are true of all that a part plays, and have none either. Nor has
`too_peaky` where no peak is held down so hard that `limited` is said too.

`hidden_part` is said where too little of a part is left over a whole section,
and also where that is so for two bars in a row that last two seconds together.
So a part behind a filter that opens slowly is told of for the bars in which the
filter is closed, and one whose level swells, or was put down for some bars, for
the bars in which it is lost. Three things are passed over:

- **A part that comes in or dies away.** Its level goes one way over 15 dB or more,
  and at the highest level of that way it would be heard. What it jumps is no part
  of the way, and where it goes back by 15 dB or more between two bars the way is
  over. It can go on from one section into the next, and over the end of a piece that
  goes round. Where it stays down for two bars beside those it is told of for these,
  unless it is less than a tenth as loud there as where it is loudest: then it waits
  to come in, or is gone. A deep and slow wave on a level counts as coming in and
  dying away too: from about 12 dB on, where one round of it takes four bars.
- **A part that was taken out.** Its level lies 60 dB under its highest.
- **A part that is there for others to step back for.** It is named in a
  [`duck`](./pieces.md#duck), and its `level` with that of its group is -30 dB or less.
  `silent_part` is not said of it either. It strikes one sound, or drums that are each named
  there: a whole kit and a bass have more to play than that, and are told of.

Parts that play the same thing together, note for note or in octaves, are one voice to an
ear, as a flute is with the violins. What is left is asked of all of them at once, and they
are told of together: `"pad", with "flute" along`. In the bars in which one of them does
nothing, the other is told of by itself.

The change that a report names for a part that is covered is for those bars, and
leaves the others as they were written wherever it can. A move turns a part up
by 12 dB at the most: where all of a section is meant and that is not enough, the
rest is put on the part itself, and is heard in its other sections as well. The
level is held in those bars to one that uncovers the part, and for as much longer as
it takes to come to that by itself. Where the part comes in or dies away among them
it goes on doing that, also from one of those sections into the next, and only its
highest level on that way is brought up. Where that leaves too little of it, it does so
in each of them by itself. It has one level all along where that is too little as well,
or where it is as far down beside those bars, or further, and has to be heard in these
too. A section that is not told of stays as it was written, also where the part begins to
die away in it: the bars of it that were passed over for that can be told of in the next
report, with a change of their own.

Which of the two levels changes depends on what covers the part. What leads the piece, and what
keeps one [figure](#whether-the-chords-go-round) in it, as its chords may, stays as loud as it
is, and the hidden part comes up beside it, to a `level` of 6 at the most. Where that is not
enough the change is in words: move the hidden part an octave away, or let it rest while the
other one plays. What leads or keeps the figure goes down only where its own `level` is over 6.
Beside anything else, and where the hidden part is itself the tune, a part that was turned down
goes back up first, then one that was turned up goes back down, and only then does either of
them leave the `level` of 0 that its role gives it.

What the change leaves of the part was worked out from what was measured: half as
much again as has to be left. A fifth more does where no level leaves that, for some
bars of a section or where only one of the two levels can be changed, and there also
before anything is put on the part itself. It is never less than a tenth more in two
bars in a row. In bars in which the part comes in or dies away it is its highest level
on that way that leaves so much, and over all of a section it is the part as it comes
and goes. Where no level does that the report says so, and what to do instead.

A level that [moves over the whole piece](./pieces.md#over-the-whole-piece) is answered in
the section as well. What it does there is written out with the stretch in which it has to
stay, and the report says that this takes the place of what it does over the whole piece. A
section that is `like` that one gets what it had. A move that bends or goes by an LFO cannot
be written out so, and neither can a long one that comes to something else each time the
section is played. Then it is the other of the two parts whose level is changed. Where a
section is covered from end to end, one level for all of it can stand in for a long one, and
for no move that is written in the section itself. Where no level in such a section makes room
for the part, neither its own nor that of the other one, all of the part is turned up, and what
moves it goes along.

What is written in a section is done each time it is played. One time differs from another
where something moves over the whole piece, or where chance draws a wave in the section:
then enough is left each time by itself, but for a time at which next to nothing of the part
is there, as where its group is gone. A part that comes in at one of those times alone,
because its group does, is asked about at its highest level that time and all along at the
others. A bar can be covered at one of those times and heard well at another, a tenth or more
over the limit. A single bar like that is left as it is, and from then on it is among what
came near.

The answer is in words where two such bars lie in a row, where no two in a row are covered
each time, and where none of the above can be written. It says which level goes up or down in
those bars, one of two or both, and what a move there would take the place of. Where not all
of the bars are covered each time, the move belongs in a new section that is `like` this one.
Where it is only chance that draws another wave each time, it would do so in a new section
too. The change is then for every bar that is covered at one time or another.

A part is not heard where it lies more than 35 dB under the whole, counted with all
that its [spaces](./pieces.md#spaces) give back of it. One that is turned far down and
sent to a room can be heard through that alone, and is no problem then. Its line in the
table of the parts has both figures, `-57.6, -33.9 with its spaces`, and in the report it
has the second as `withSpaces`. The ten pieces with nothing wrong send 15 parts to a
space. At a `level` of -40 and sent at 12, each was also mixed by itself: the second
figure was 0.5 dB off that on average, and 1.7 dB at the most.

A part that is not heard at all, and a section that is silent, are answered by what does it.
For the part that is whatever takes the most from it: its level or that of its group, its
moves, stepping back for another part, or what moves the mix. Where that alone does not
bring it back, the next report names what takes the most then. Where all of them together
would not, the effects of its group, those of the mix or both take it away. The report says
which, and has no change for them, since it does not know what of them does it. Where the
part would not be heard without those effects either, the change for whatever takes the most
of the rest stands beside that. Where nothing takes it away and all else is turned up that
far over it, it is turned up itself, as far as its level goes. For a section in which
something is played it is a level that goes so far down there over the whole piece, that of
a part, a group or the mix. Any other section is left out of the form at the times when it
is silent. Where it is played several times in a row, one right beside those can be heard
only for what rings on out of the time before it, or for what leads into the time after it.
It would be as silent without that, and is left out too.

What came near to being a problem is in `close`, with its times: a part that is
covered for one bar alone, or while it comes in or dies away, and a figure within a
tenth of its limit. The words of a report have nothing of it. Of the 494 bars in
which a part sounds in the ten pieces with nothing wrong, none lies under the limit
of `hidden_part` at the -14 LUFS they come out at. At -16 LUFS one does.

How loud its loudest moment is, a report says of a sound, a take and a game over two
lengths of time. `whole.loudest` is over 50 ms, since a tick lasts no longer, and by that
the layers of a [sound recipe](./sound-recipes.md#how-a-sound-is-made) are brought to one
loudness. `whole.momentary` is over 400 ms, which is what a meter calls momentary, and a
sound that is shorter has none. Of a game there are its three loudest moments with who made
them in `game.loudest`, and in `game.rounds` how long a round of each bed and of each held
sound lasts and when the first one began ([more of both](./game-audio.md#bake-and-rehearse)).

A kick and a bass stand in `close` as `crowded_low_end` too, where a beat that they strike
together is more than 4 dB stronger under 112 Hz in one bar than in another with the same
notes. That is measured in the first tenth of a second of the stroke, and the line says what
can hold it still. Bars with other notes or strengths are not held against each other, nor are
those in which a move stands elsewhere, in which the piece comes in or goes out, or in which a
third part is strong down there. For six seconds after a setting of names was switched, as
where a record was stopped, a bar is held only against one that comes as long after such a
switch. A part that is performed is passed over.

A report that was kept before there were times has neither `at` nor `close`, and
is read as it always was.

## Whether a hand plays it

Two remarks are about how notes are struck. They are known before any of it is heard,
so `"check": true` tells them as well.

`struck_at_once` says that the notes of each chord of a part begin in one instant. It
is said of a part with eight chords or more where the middle one of them takes less
than 10 ms from its first note to its last. In 88 recorded performances by 22 pianists
(the corpus that [performing](performing.md) names) that is so of 3 in a thousand
stretches of eight chords, and of no performance as a whole: in the closest of them the
middle chord takes 17 ms. A part that is told to be played by hand is passed over, since
its `performing` says how far apart its chords are struck.

`one_touch` says that a part strikes all of its notes about as hard. It is said from
twelve strikes on, a chord being one of them and counted by its hardest note. A tenth of
them is left aside at either end, the softest and the hardest. What is left is even
where the hardest of it is less than one and a half times the softest. None of 44
recorded performances of two slow pieces was as even as that: the most even of them came
to 1.6. In two other pieces of that corpus the strengths lie on another scale, so they
were left out. Of twelve strikes in a row four in ten stretches were as even, so it
says less of a short phrase than of a whole piece.

A part that a hand performs is counted by how far apart its strikes lie as well.
A hand makes each step of them heard, on most instruments as a quarter or a
third of a decibel ([performing](performing.md)). So such a part is even only
where fewer than 13 of 127 lie between the two as well. The least that any of
the 88 performances had was 15. With a hand on it `one_touch` means a line that
stays where it is.

Of a part whose [figure](#whether-the-chords-go-round) goes round with the drums, in half
or more of the bars that it plays in, it asks something else. Each round of a figure is to
be as strong as the one before it, so nothing is said of a part because it keeps that up
for a whole piece. What is asked is whether the strokes inside of the figure differ. Each
of them counts as hard as it is struck in the middle one of all its rounds, so what the
`feel` adds to one of them, or a section that is louder, makes no accent. All of them are
alike where the softest and the hardest lie less than 1.5 dB apart. Where a hand performs
the part, a third of a decibel is reckoned for each of 127, as above, and it has to be as even
by the rule above as well, for a hand strikes a figure another way each time. The figure has to
have three strokes or more in a bar, and to be played in eight bars or more. The remark has its
own words then:

```
"keys" strikes all 5 strokes of its figure about as hard: "@" behind a note, or X, x and o in a "rhythm", say how hard
```

Where others are told of beside it, `"keys" (in its figure)` stands among them.

A figure of four strokes a bar for which nothing is written comes out 1.4 dB apart by its
`feel`, and 3.3 dB with one `X` in it. In the ten pieces that faults are planted in there are
four such figures, with nothing written for any of them, and they lie 0.3 to 1.5 dB apart.

It is never said of a bass that a hand plays, or that plays with drums. The one goes
half as deep as the others on purpose, the other is meant to be as even as the drums are,
and to be steady is no fault in either. A bass with neither a hand nor a drum is a voice
like any other. It is said of an organ as
of any other, though that is hardly louder where it is struck harder: what is
counted is how a part is struck, and nothing there knows how its instrument
answers.

In the ten pieces that [faults are planted in](#how-often-it-stays-silent) the hardest
notes of a part are 1.3 to 1.55 times its softest, counted in this way. That is what the
`feel` makes of notes for which nothing is written, and it is said of 9 of the 10
parts that are looked at. So expect it wherever nobody wrote how hard a note is struck
and no hand performs it.

Both leave out a kit, what lies behind the others by its role, an instrument that grows
into its notes, and pieces of a recording. Neither is a fault. A stab can be meant to
be as even as that, and a line for a synthesizer as well.

Both say that `performing` has a hand play the part. That is left out where the line of
the part has a [figure](#whether-the-chords-go-round) and the drums go round in half or
more of the bars that it plays in. Such a figure is to come the same each time, while a
hand rolls its chords, and slows the end down where no drum plays there. If a tune beside
it is struck as evenly, the remark names the tune as what a hand can play.

Which notes rub (`rubbing_notes`) and which low ones lie a third apart (`low_thirds`) is
read off how long each is written, whoever plays them. A hand that holds a note into the
next makes no rub that is not in the music, and one that lets go of it before its end
takes none away. The problems [further down](#whether-the-notes-go-together) go by what
sounds instead.

## A drum that rings at notes of its own

A drum has no notes in a piece, and most of them ring at none that could be named. The ride
of `club-kit` and of its presets does: at D7, A7, E8 and G8 in every key, moved by the `tune`
of the kit and by nothing else. `drum_off_key` says so once for each part that strikes it
where one of the three strongest, A7, E8 and D7, lies outside the key of the section. It
names each of the four that does, and a ride that has no note, `ride-cymbal`.

- Before a piece is made, with `"check": true`, it goes by how loud such a stroke is written:
  no more than 14 dB under the depth of the role, with the `level` and with how hard it is.
- In a piece that is made it goes by what is heard. Up to sixteen of those strokes are looked
  at, each for 85 ms from 30 ms after it. It is said where in more than half of them one of
  these notes stands more than 14 dB over what lies within a sixth of an octave around it.
  In plain noise that comes to 3 dB, and to 7 dB once in a hundred times.

It goes by the key alone and not by the chord, and in a piece with no `key` nothing is said.
A tom or a conga has a pitch as well, and so can a recording. The notes of that ride are the
only ones that are known, so nothing else is looked at.

## Whether the chords go round

Beside a machine that plays its bars again and again the chords and the bass are mostly
one figure of a bar or two each, and what changes is something else. How many bars of a
part are different says nothing of that, since another chord lies under each of them. So
the rhythms of its bars are set side by side. Notes that begin within 70 ms of each other
are one stroke, and a stroke stands on the step that it is written nearest to: on a
sixteenth, or on a third of a beat where the strokes of that part lie nearer to those. How
far the part lies behind the steps or before them, as a whole, is taken off first. A hand
that comes late, a chord that is rolled, a swing and a tempo that moves make no other
rhythm of it.

A rhythm of one to four bars goes round where it is the very same in more than half of the
stretches of so many bars. It also does where it is nearly so in three quarters of them:
with one stroke more or less, or with all of its strokes and up to half as many in between.
A cell that runs on over the bar lines is a rhythm too, where it begins on the one again
after 5, 7, 9, 11, 13 or 15 bars, as one of five sixteenths does after five.

The line of a part says so from the third time on, behind the count of its bars. `16, 7
different, 1-bar figure` has one rhythm in each of its bars. With `2-bar figure 4 of 5` one
stretch of five is another, and with `2-bar figures` each section has its own. `16, all
alike` says it already. In the report the part has its `figure`, with the rhythm as a row
of steps and with what was counted. Nothing is said of drums, of a tune, of what lies
behind the others by its role, of an even pulse, or of a part with no more than three
strokes in two bars.

`no_figure` says that over drums that go round the chords never settle on a rhythm. That is
a law of a style and not of music, so it is said only where all of this is true:

- **The drums are a machine.** The beat is the kick, the snare and all else that is no hat,
  no cymbal and no percussion. Those are played beside it, and a hand can play them another
  way each time. Each drum of the beat is taken by itself and counts for as many bars as it
  plays in, and nine tenths of that is played by drums that go round, the very same each
  time. A single drum whose strokes lie two beats apart or more is a heart and no beat. A
  beat that somebody recorded goes round where its loop comes three times, or where it is
  cut and its bars come three times, one with another.
- **The chords lie over it.** A part carries the chords where a sixth of its strokes or more
  have three tones. Where no part does, hands with two tones each can have them together.
  The bass is never one of these, whatever it strikes. Eight bars of such a part have to lie
  over those drums, and half of all that it plays, with more than three strokes in two bars.
  Where the chords are dealt out and no part strikes as often, this is asked of all those
  parts together.
- **Nothing comes back.** No rhythm is in four tenths of what these parts play there, be it
  all of them together or by itself one that strikes often. Nor is so much of it like the
  stretch before or behind it.

The limits were set beside finished pieces that are not in this repository, some of them
versions of one piece. In nine whose chords had been played freely over such drums the
rhythm that came most often was in 19 to 28 of 100 stretches, and in ten whose chords go
round in 87 or more. It was said of the nine alone. Of a piano over a slow beat, where 54 in
100 of the beat goes round, nothing is said, and nothing of a piano alone, of recordings
that are cut into phrases, or of fast breaks. Where chance throws the strokes of eight bars,
their best rhythm is in no more than 38 of 100 stretches in 95 of 100 tries, and in fewer
where there are more bars.

What is known to be told for nothing, or to be missed:

- A cell that runs on over the bar lines and begins anew inside of a section, as after a
  turn, can be told of as if it never came back. Where each time is a section of its own it
  is not.
- A figure of which a hand leaves out another stroke in every bar is told of as well.
- Four bars that are played again at once are a figure of four bars, however they are
  struck.
- Over drums that are exact a part can be meant to be free. It is told of all the same, and
  there the remark is to be left.
- A recorded loop is taken for no beat that goes round where nothing says how many beats it
  has.
- An instrument that grows into its notes is left out, so chords on a synthesizer that does
  are not looked at.

## Whether anybody joins them

Drums that go round, a bass and one figure in the chords are what a groove stands on.
Where nobody else plays, little lies between their strokes. `bare` says so. It is counted
from the notes alone, so `"check": true` says it before anything is made. Once the piece is
made, its sound is measured as well, and that decides:

- **Where the middle of it falls away** between the strokes for sixteen bars or more, the same
  sentence says [how deep that hole is](#how-much-is-left-between-the-strokes), where in every
  two bars, and what fills it.
- **Where it does so for fewer bars, or for none**, since a room or the long tail of a sound
  fills it, nothing is said, however few of them play.
- **Where the chords have no figure** there is nothing to measure it by, and what the notes show
  is said.

It looks at the bars in four-four time in which chords are struck over drums that go round,
both as they are told above. The chords have to have a rhythm there: more than three strokes
in two bars, and no even pulse. The chords of a waltz leave the first beat to the bass, those
of a march come on two and four, and some come only now and then. There a gap belongs to the
rhythm, and nothing is said of it. In each of the bars that are left it counts who joins in:

- **Whoever has a rhythm of its own.** Two with one rhythm are one. Whoever strikes with the
  chords makes them thicker and joins nobody.
- **Whoever moves all through the bar**, which is in more than half of its steps. Hats and a
  shaker that both do are one, and of the bass only this counts.
- **Whoever still sounds**, for a beat or longer into a later bar.
- **A recording.** Nobody knows from the notes what is played in it, so one of percussion or
  hats is taken for somebody who moves, and any other for somebody who holds.
- **Nobody** is the beat, hats that do not move, and whatever has the role `texture` or
  `effect`.

A bar is bare where no more than two join in. It is not where one holds a tone for two beats
or longer and another one moves, nor where the chords themselves move all through it. How
long a tone is held is read off what is written, whoever plays it. The remark is made where
there are sixteen of those bars or more and more than half of them are bare. So a beginning,
a break and an end can be as empty as they like. It says in how many bars that is so, and
which of three are missing: a chord that is held, a shaker in sixteenths, a voice that
answers where the chords rest.

The limits were set beside finished pieces that are not in this repository. In two grooves
that a listener found empty every bar was bare, and in fuller versions of the same two 16
and 18 of 100. It is said of no piece without such drums.

What it does not know:

- Whether it is meant. A groove can be bare on purpose, and then this is no fault.
- How loud anybody is. A part that is too soft to hear has joined in as well, and is told of
  as a `hidden_part` once the piece is made.
- In which octave they play. Three that join in down in the lows can leave the middle empty.
  That is measured in the finished sound, and is what the next part tells of.

## How much is left between the strokes

Who joins a groove can be counted. Whether that fills it cannot. A pad that is too soft or
lies too low has joined in, and between the strokes of the chords everything from the bass to
the hats can still fall away, in every round. So this is measured in the finished sound, with
all that a room and an echo add to it.

What is measured is how strong 250 to 2,500 Hz are in each sixteenth, two bars at a time, where
chords that have a figure lie over drums that go round. Four such rounds in a row are laid over
each other, and at each sixteenth the middle of the four counts, so that a fill, or a voice
that comes in once, moves it by little. A round is as strong as its sixth strongest sixteenth.
How far the emptiest two sixteenths in a row lie under that is the depth. From 10 dB on it is
a hole.

A cymbal fills none. A ride that rings on from one stroke to the next lies there too, but it is a
crowd of tones and holds no chord. So as long as a cymbal rings, what counts is all that the
others come to there, with what their rooms give back, and the remark says `from 250 to 2500 Hz
beside the cymbals`. A kit is made as one sound. While a ride or a crash of it rings, for four
seconds at the most, only the first 0.12 seconds of each stroke of its other drums count. Its
hats hardly reach down there and are left in.

Sixteen bars of a groove had a hole of 37 dB by themselves, and of 39 with a ride over them, with a
ride twice as dense and louder, with a crash and with a swell. Those 2 dB are what the last limiter
takes off the strokes and not off what lies between them: at a `loudness` of -26, where it holds
nothing down, there were 39 without a cymbal as well. With the ride of its own kit on every
sixteenth the groove had 36, and with the open hat of that kit between all beats it had 33. With
its chords in a hall the hole was 22 dB deep, with a ride and without one.

Each section has its depth as `hole`, with the bar of the two and the beat on which it begins,
also where it is no hole. A line under the balance has them all:

```
between the strokes of the chords 250 to 2500 Hz falls, in dB: a 8, b 35, c 8
```

That is a figure, and it is there for good music too. The remark is `hollow`:

```
between the strokes of "keys" what lies from 250 to 2500 Hz falls by 14 dB for two sixteenths or longer, in every two bars from beat 3.25 of the first, and so in 24 bars: unless that is the point, turn up "pad", which holds there and is too soft, to a "level" of 2
```

It is made where 16 bars or more have such a hole, in a row or not, since eight that are open are
how many a piece begins. And it is made only for the bars that `bare` looks at too, in four-four
time and with a rhythm in the chords. A waltz whose chords leave the first beat to the bass has
30 dB in its line and no remark.

What fills it is said so that it can be written. Where a part that is no bass, no drum, no
texture and no effect holds in the holes, it is that one, with the level at which the middle
falls by no more than 8 dB. Of several it is the one that has to be turned up least. Where
nobody holds, or where it would take a level over 12, two others are named: a left hand that
holds the chords until the next stroke, and a part of its own that holds two tones of each,
with its sound, its level and its range:

```
fill that with a left hand on a sound that does not die away, which holds the two lowest notes of each chord until the next stroke, 4 dB under the chords and with a "duck" under the kick, or with a part like {"sound":"choir","preset":"Humming","level":3} that plays {"follow":"chords","range":"G3-Eb4","voices":2}
```

Where hardly anybody joins the groove as well, `bare` tells all of this in its own sentence,
and `hollow` is not said a second time.

What was measured. In a groove of tones that a test makes, a part that holds one tone was
turned up step by step. The middle fell by 31 dB with the `level` of that part at -40, by 10
dB at -4 and by 5 dB at 2. Six grooves were planted by somebody who had not built this. Three
of them have the hole for 16 bars or more, and they are told. In one a long room fills it, one
is open for eight bars and in a break, and one is a piano alone, with no drums. Nothing of a
hole is said of these.

In sixteen bars with short chords of an organ at 138 BPM the middle fell by 27 dB in the first
half and by 23 in the second. Beside a left hand as it is named, on the same organ, it fell by 9.6
and 8.5 dB, and beside the hum by 5.1 and 4.8. On a tine piano, which dies away, a left hand 5.5
dB under the chords left 17 to 18 dB in a longer version of the same piece.

What it does not know:

- Whether it is meant. Holes can be what a groove is made of. Then this is no fault.
- What another tempo or another metre asks for. The limits were found on grooves in four-four
  time that are neither slow nor fast. In a slow one two sixteenths are longer. In any other
  metre only the line of figures says how deep it is. A groove in three beats, with a hole of 10
  dB that was put there, is one of those, and it gets no remark.
- What lies between 9 and 11 dB. No answer on the grooves that it was set by hangs on where
  in there the limit is, so a depth close to it says little.
- What an effect of a group or of the whole mix adds as long as a cymbal rings, for the others are
  added up as they go into it. With a hall at the end of the mix the middle of the groove above
  fell by 18 dB, and by 37 with the ride.
- A groove over a beat that somebody recorded is measured as any other, with a ride that is in
  that recording, and chords that were played freely over it are not looked at.

## Whether a tune has overtones

`bare_tone` says that the notes of a tune are nearly plain sines: one tone each, as that of a
test is, with next to nothing over it. A sound that is full around middle C can come to that two
octaves further up, since what it has over its lowest partial goes away there. The remark names
what gives it more:

```
"lead" plays 46 notes from C5 up that are nearly plain sines, with all their overtones together 38 dB under the note itself: unless that is the point, {"device":"saturator","params":{"curve":"Tube","driveDb":18}} at the end of its "effects" gives them more, and "preset": "Barking stage" has more of its own
```

It looks at each part with the role `lead` or `voice`, and at its notes from C5 up. Of each it
adds up what lies at the partials over the first one, and sets that beside the first. Whoever
strikes the same key at the same moment is one tone with it, so a tune that is doubled is
measured with who doubles it. A note is plain where its overtones together lie more than 28 dB
under the first partial. A phrase ends where 4 seconds pass before the next note, and where a
section does, since a filter can close there or somebody who doubled the tune can rest. One of
three notes or more is plain where seven tenths of it are, and the remark is made where such
phrases have eight notes or more. They must not lie far under the others: in the middle of them
no more than 14 dB under everything else from 200 to 5,000 Hz.

A bell and a bar that is struck are left out, for their partials do not lie where those of
a string do. So are a cymbal, a recording that nobody told the note of, and what lies under C5,
where a plain tone is common and mostly meant, as in a sub bass.

What was measured, at C5, G5, C6 and G6. The tine piano as it comes has its overtones 29, 32,
34 and 38 dB down, and with its preset "Barking stage" 15, 17, 19 and 22. Fifty other
instruments were tried as they come. None of them is that plain at all four keys, and five are
at one or two of them. The clarinet has its overtones 11 to 13 dB down all the way. A plain
sine has them 20 dB down behind the drive that is named, and 41 behind one of 6 dB. Out of two
tones at once a drive makes others that belong to neither. In a tune in thirds on a soft recorder
the second partials came from 31 to 27 dB under the louder tone, and the tones at the sums and the
differences of the two from 33 to 53 dB under it to 19 to 25. So of a tune with two notes at once
only the other sound is named.

A filter can take away what a sound has. A move closed the one of a soft piano to 450 Hz, and its
overtones lay 45 dB down. With the drive behind that filter they still lay 39 dB down, and those
of a clarinet in its place 44. So where a low-pass filter in the effects of the part ends
under the second partial of most of the notes, no other sound is named, but that filter and the
setting that opens it up to their fourth partial: `open its "auto-filter", which takes them away,
to a "cutoffHz" of 3200 or more`. At that setting nothing was said of the piano any more.

Seven tunes were planted. One is plain all through, one where it goes up an octave, and in one it
is the second of two leads that take turns. These are told, each in its bars. Of a soft piano, a
tune that is doubled, a music box that answers and a tune on struck bars nothing is said.

What it does not know:

- Whether it is meant. A whistle, a test tone or an old toy can be the point.
- What lies near the limit. Nobody has said of a tune there whether it is plain to them, so the
  28 dB are a first guess.
- How a tone is played. One that swells, shakes or slides is measured as any other.
- A tune in a part of another role, such as `keys`.

## Whether the last chord keeps its low note

A chord that rings out stands on its lowest note. Where that one is let go first, or was
written shorter, all that lies over it goes on with nothing under it. `low_note_stops` says
that of the last chord of a piece:

```
"bass" lets go of C2 under the last chord, the rest of which rings on for 5.9 s, and what lies from 30 to 120 Hz falls by 25 dB more than that rest: write that note 11 beats longer, or end the others with it
```

The last chord is the last time that three keys or more sound together, and a cymbal has no key.
In it, it looks at each note under C3 that is held for a second or longer, at the moment where
that is let go. The note stops where 30 to 120 Hz falls by 10 dB more in four tenths of a second
than 200 to 5,000 Hz does, and stays as far down for a second more, while the rest goes on for a
second and a half or longer before it is 25 dB softer. It is measured in the finished sound, so
another part that takes the note over, or a room that carries it, counts as well.
A note that a pedal holds is over once the pedal lets it go. How much longer it is to be written
is counted from its key.

Nothing is said where the low note dies away while it is held, as those of most instruments do,
where all of the chord is let go at once, however long its room rings on, where a low note is
only struck, where it lies more than 15 dB under the rest of the chord as an ear weighs the two,
where the piece goes round, or while anybody still strikes something: a bass that rests in the
middle of a piece is no end. So an end is missed where one more stroke comes after
the low note is gone, such as a bell over the last chord. Nor is it said of a note that is told
[to be another one, or to end sooner](#whether-the-notes-go-together): that comes first.
`sudden_end` is of the end of the whole file.

It is a small thing, so it stands last, and the first line of a report does not name it. Seven
endings were planted. It is said of the three in which the low note is let go, by a part of its
own and by the left hand of an organ, and of none of the other four.

## Whether the rooms ring on into what comes next

A piece has too much room where the last note still stands in it when the next one comes. How loud
its rooms are does not say that by itself, since what comes back at once belongs to the note. So
`wet` goes by how loud they still are half a second after something is played, beside what is played
by then:

```
its rooms ring on into the next note: half a second after one they are still 24 dB under what is played by then, and 27.5 dB under leaves it alone. It is most in "B". Most of it is "guitar" in "plate": {"spaces":{"plate":{"params":{"decay":0.54}}}} is short enough
```

It is the other side of `dry`. A long room can be meant, so it is a remark and no problem, and a no
to it holds until the rooms are more than 3 dB louder than they were then. A piece that drowns is
heard to do so from its first bars on, so it is told ahead of the other remarks, right behind [what
is heard at once](#what-is-heard-at-once).

- **How it is counted.** Each part is [tried in each of its spaces](./pieces.md#spaces) before a
  piece is rendered, which says how much of it comes back. When it comes back is asked with a knock:
  a tenth of a second of noise goes into each space by itself, and is heard for four seconds after
  that in 25 bands, since low tones ring on for longer than high ones in most rooms. Where a part
  lies among the bands says when it gets back what it sends. A part that hardly ever rests cannot
  say that by itself, since what comes back of one note is heard under the next. What comes back
  half a second after it was played, or later, is held against what is played just then, both
  weighted as loudness is. That is done for each 0.4 seconds in which something lies within 30 dB of
  the loudest, and the figure is the mean of those in dB, none of them taken as less than -40 or as
  more than 20. So one section that is drowned on purpose does not speak for the rest, unless it is
  about a third of the piece. A rest in which the room is heard counts as well, and for much.
- **What a room is.** A space with a reverb in it. An echo is none: where one gives back more so
  late than the rooms do, the remark names it and does not count it. A space with neither in it,
  such as a drive beside the part, is heard at once and counts as what is played. A reverb among
  the effects of a part, a group or the mix is not heard as a room, so nothing is said of it.
- **What is held.** Strings that hold a chord go on over their own room, and nobody hears it ring.
  So of a part whose sound lasts for as long as its keys are held, what comes back before they
  change is not counted. A chord that still stands in the room under the next one is.

A piece has the figure as `rooms`, and so has each of its sections: `all` that they give back, the
`late` part of it, and the `space` and the `part` that give most of that. When two reports of a
piece are compared, the late part is told where it moved by 1 dB or more: `its rooms -4.2 dB half a
second after something is played`.

The limit was measured on finished pieces that a listener had judged: the rooms of five were
too much, and those of four others were liked. -27.5 dB lies 1 dB over the loudest of those
four. One of the five is over it, by hardly anything, and so is none of eleven more. So `wet`
finds a piece that drowns, and is silent about rooms that are only longer than somebody likes.
How long they ring stands in the piece itself: each of the five sends two to five parts into a
hall that rings for 3.8 seconds, and no hall of the four rings for more than 2.6.

A listening study of 80 mixes of ten songs counted all of a reverb, and not only what comes late
("Perceptual Evaluation and Analysis of Reverberation in Multitrack Music Production", 2017). A mix
whose reverb lay 9 LU under the rest or less was always too reverberant, 14 LU under it seemed to be
what was wanted, and there as well how long it rings counted beside how loud it is.

The change is a smaller room, and not none:

1. The room that gives most of it is made shorter, where its device says in seconds how long it
   rings, or by a control that can be reckoned in seconds, as the `decay` of the plate can. The
   shorter room is then knocked on as well, twice at the most, and only where the remark is made. A
   room is never made to ring for less than half as long as it did, or for less than 0.4 seconds,
   since that would be another room.
2. Where half as long is not enough, it is made half as long and its `level` goes down by what is
   still missing. The `level` makes up as well for what the second try still lacks. Where a move is
   on that control, or where there is none, only the `level` goes down.
3. Where that room alone is not enough, or would have to go down by more than 12 dB with others
   beside it, all of them go down alike, and the one is made shorter as well.

How near the figure comes was measured in the sound itself. What was sent to the rooms was cut off
half a second before each of some twenty moments of a piece, so that all that was still heard was
late, and what a note that is still held had sent was left out of it as well. Seven of the eight
[pieces with nothing wrong](#how-often-it-stays-silent) that have a room lie within 0.7 dB of that.
The eighth, bells and a pad in a bloom of five seconds, is told 6.5 dB too loud at twenty moments
and 3.6 dB at ten: that room gives back 2 to 3 dB more of the twelve seconds in which its parts are
tried than of the whole piece. Six short pieces were made to be hard on the figure: a piano by
itself, a slow one with rests, four bowed strings, a drum machine with keys, sixteenths that never
rest in a plate of one second, and a tune in a hall that rings for more than four. They lie within
1.6 dB of what is there. By what comes back of the parts alone, with no knock, the same six were
told 3.6 to 11.5 dB too loud, since hardly any of them rests, and four of them were told as `wet`
that are not now.

A knock says nothing of a room that gives back more of one tone than of another: three pure tones
that take turns in a hall are told 2.2 dB too soft. Nor does it of one that swings as it rings:
`fdn-reverb` gives back 3.6 dB more of a stroke at one moment than at another, and the figure is a
mean of that. How much comes back of a part after its loudest twelve seconds is not known either,
since they are all that is tried of it. In a space with a gate or a compressor what comes back hangs
on how loud a part goes in, and a knock is about as loud as a stroke is where a part is tried. A
snare in a hall behind a compressor is told 2.3 dB too loud.

`wet` is said of five of the eight that have a room. In three of them a hall, a plate or a bloom
rings on for 2 seconds or longer under a part that is struck, 3.5 to 9 dB over the limit. The other
two, a slow piano over an organ and a waltz of a harp and a flute, lie within half a decibel of it.
Whether anybody would mind is not known, since nobody has listened to them. Of the three that are
under the limit one is told once its room is 6 dB louder, and where it rings one and a half times as
long. Another is at -27.9 with 12 dB more, just under the limit. The third is not told with 24 dB
more, nor where its room rings four times as long: one note is held all through it, and is still
there when the room gives it back.

## The kick over the bass, and what a small speaker leaves

These are figures and no remarks, since a piece can be meant to be either way. They stand in
the lines under the balance:

```
kick over what plays between its strokes, from 30 to 120 Hz and before the finish: +6.3 dB
on a small speaker: a loses 11 dB more than the others and 99% of "bass" is lost, with nobody who plays its line higher
```

- **`kickOver`** of the piece is how far the kick stands over what the others play between its
  strokes, from 30 to 120 Hz: the loudest moment in the 0.12 s from each stroke on, beside the
  loudest from 0.18 s after it to the next one. Of all strokes the middle one counts. It is
  measured as the parts go into the effects of their groups and of the mix. A ready chain over
  the whole presses the two together, so in the finished file the kick stands less far over. It
  is left out where the kick strikes no more than eight times, and where nothing else plays down
  there between its strokes.
- **`small`** of a section is how strong it is over 200 Hz beside the loudest tenth of the piece
  there. A speaker as small as that of a phone leaves about that much of it. What is soft is soft
  on any speaker, so the line goes by what is lost: it names a section whose `small` lies 8 dB or
  more further under its loudness than that of the section that loses least, and by how much.
  Here little but the bass and the kick plays in "a".
- **`low`** of a part is how much of its power lies under 250 Hz, in per cent, where the middle
  one of its notes lies under C3. `higher` names whoever strikes half of those notes with it, an
  octave or two higher. The line names a bass that has 95 of 100 parts of its power down there
  and nobody who does.

Where the kick is to lead, whoever made the piece has to know for which place it is made. The
report does not, so it names no limit.

## What a tick is told by

How loud a part is says how much of it there is over time. A hat, a shaker or a rim is over in
a few hundredths of a second and silent up to its next stroke, so it can be soft by that figure
and stand high over all the rest at each stroke. A closed hat of `club-kit` that lies 8 dB
under a section of held strings peaks 5.6 dB over it. Its line then says so behind its
loudness: `-33.0, peaks 5.6 dB over the rest in B`. In the report the part has `peaks`, with
the `section` in which that is most and by how much it is `over`.

- It is told from 3 dB on, and of a part whose strongest stroke is over within six hundredths
  of a second, as that of a hat, a shaker, a rim or a short snare is. A clap and a kick last
  longer, and their loudness says how strong they are.
- What the strokes are held against is the finished piece between them, second by second. The
  second in the middle counts, so one crash beside them changes little. In a long section five
  of its seconds are looked at, and one that is played more than once is looked at where the
  part is strongest beside the whole.
- Where they are alone in a section nothing is told of that section.
- Where a limiter holds the strokes down, what counts is how high the finished piece goes at
  them, with all that sounds there.

`clear` in that line says that enough of a part is left beside the others. It says nothing of
how far its strokes stand out.

## What the kick rings on

The kick of a computed kit rings on a note, and the key and the bass of a piece are often laid
out by it. A move of the character of the kit, `"kick.kit"`, or of its `tune` can take the
kick to another note, and nothing in what is written shows to which. So where a piece has such
a move the note is measured, from a tenth of a second after a stroke on, when its fall is
over. It is the lowest strong tone that is there, since no drum of a kit lies under the kick,
and the line under the part says it section by section:

```
  kick rings on: F1 in A and C, G1 in B, F1 and then G1 in D
```

`G1 all along` says that the character was moved and the kick stayed where it was. In the
report the part has `kick`, a list with each `section` and the notes it is `on`, one after
another. A section that is not the same each time it is played is in it more than once.

The first stroke after a move can still ring as it was before, or half way to what the move
does. Then its section has both notes, as D above. Where a move only sets a value as its section
begins, all the strokes behind the second ring as that one does, so only the first two are
measured there, and each that is written on another key than the one before it. Where a move goes
on through a section every stroke is.

A stroke is measured up to the next kick, snare, tom or hand drum of the same part, whose blow
lies down there too. Where that comes within 0.22 seconds it is passed over, and a section in
which this is so of every kick is left out. `"check": true` makes no sound, so it says nothing of
this, and of a piece without such a move nothing is told.

## Whether the notes go together

Each part of a finished piece is also heard by itself, as loud as it is in the mix, and
what sounds in it is held against what sounds in the others at that moment: which notes,
from when to when, how loud, and how far each of them lies from its key. What is written,
and what was read of a recording, helps to find them, but what counts is what sounds. So
a note counts for as long as it rings, under a pedal as well, a part that has faded away
is in nobody's way, and an instrument that sounds another note than the one it is given is
found out. Where the chords of a part go over into each other
([which do](./pieces.md#following-the-chords)), what is held on under the next chord is none of
its notes. Eight things are told as problems:

| What is said      | What is wrong                                                                                                                                                                            |
| ----------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `clash`           | Notes of two parts are a half step apart, in whichever octave, and the music has no reason for it                                                                                        |
| `clash_in_part`   | Two notes that one part plays are so, and the lower of them lies under D4                                                                                                                |
| `chord_rings_on`  | A low note of the chord before is still louder than the new note beside it, 0.2 seconds after the change, because it is held, or because a room gives it back                            |
| `overtone_clash`  | The third or the fifth partial of a note under D3 is as loud as a note of another part, and a half step beside it                                                                        |
| `out_of_tune`     | A part lies 15 cents or more beside the others as a whole, or one of its notes beside the rest of it each time, or a held note beside the same note, a fourth or a fifth of another part |
| `tone_outside`    | A note is held for a beat or longer that neither the chord nor the scale around it has                                                                                                   |
| `unwritten_notes` | An instrument sounds other notes than are written, or a second note with each                                                                                                            |
| `gone_in_mono`    | Half of what a part plays is softer by 6 dB or more where left and right come out of one speaker                                                                                         |

A clash lasts for 0.4 of a beat or longer, and for three quarters of a beat where its two
notes lie further apart than two octaves and a half step. A shorter one is told where the
same two notes meet in three bars or more. The two are no more than 20 dB apart, and neither
lies more than 22 dB under all that sounds then. What is wrong with one part is one problem,
however often it comes. It is told by its worst place, and the report has the others as well.

What a room gives back is in none of the parts, so it is looked for in the finished mix, and
only of the parts that can ring on there. Those are the parts that are sent to a space, and
those whose group, or the whole mix, goes through an effect that holds a sound on, such as a
room or an echo. A part that would ring on as well without that is told by itself, since less
of a room takes nothing of it away.

### What has a reason

Two notes a half step apart are often what somebody wants. So it is no problem where the
chord that is written, or heard, has both of them, and none where one of the two

- is a colour of the chord, such as its ninth,
- is held, or struck again and again, while the chords change over it,
- is passed by a line that comes to it and leaves it by a step, or leads on by a half step, and
  stays for a little over a beat at most,
- falls by a step to a note of the chord within two beats,
- is held over from the chord before, and goes on by a step within two beats of the change,
- is of the chord after, and comes no more than a beat before it,
- is in a voice that goes up or down by half steps,
- is a blue note,
- doubles one of two notes that another part has right beside each other,
- only rings on after its key, and is on its way out,
- comes from an instrument that plays notes of its own under the key it is given.

The plainest of these are told in one remark, `close_tones`, with their reason, so that
a person can be asked about them.

A note that another part holds a half step under or over one that the tune holds, for a beat
or more, has a line of its own under that name, also where the chord has both. The tune is a
part whose role is `lead` or `voice`. The line says what to write: the nearest note that rubs
with nothing there, which in place of a major seventh is the sixth where the key has it, or
the same note an octave lower.

A voice goes by half steps where three of its notes follow each other so in one direction,
or four where the chord is written. It stays on each of them for a little over four beats at
most.

A note that neither the chord nor the scale has is passed by half steps only, as E flat is on
the way from E to D. One that a line comes to or leaves by a whole step stands where a note of
the scale should be. A note that is passed so, that leads on by a half step, that is a blue note
or that is in a voice that goes by half steps is no `tone_outside` either.

A bass that walks passes more notes that neither the chord nor the scale has. Such a note
stays a little over a beat at most, comes half a beat after the chord or later, and is come
to by a step and left by one. To the last note before the next chord the bass may leap. Its
overtones go with it. A part that follows the chords and walks plays such notes by itself. In
a recording such a note has no reason, because nobody chose it for these chords. A part is
taken for a bass where the middle one of its notes lies under C3, and the lowest line of a
piece also where that lies under G3.

A chord with a seventh has more notes in it than its name may say. One that is written without
its minor seventh has it where the part that plays its third plays that as well, for half of
the chord or longer, and where no part plays the major seventh. Its flat ninth is a colour
where the scale has that note, as on the way home in minor. And what one hand plays over the
root itself is right in any key: the major third and the minor seventh, and with them a ninth
that is a half step lower or higher than the plain one.

It is a blues where six in ten of the chords near have a major third and a minor seventh. It
is one as well where somebody wrote a part two or three of the notes that a blues has and the
key lacks, and no other that the key lacks. The minor third, the flat fifth and the minor
seventh of the key are blue notes there. A line may have a minor seventh over any other major
chord too, as long as that has no major one. `wrong_notes` still names it, and nothing else
does.

Beside a note under B flat 3 a colour is a reason only where the chord has it in its name,
or where the two are a major seventh apart and more of their chord sounds with them.

Where no chord is written, one is read of what sounds in each half of a bar. The key that
is written has a say in it, and so has the chord before, so that one wrong note makes no
other chord of it. The scale around a chord is the one that takes in the most of the chords
within eight bars of it. Where several take in as many, it is the one with more of what is
played, and then the one that is nearest to the key, or to the key of the first chord where
none is written. A drum has no say in any of this. It is held against the chord and the
scale as any note is, and has no line that would excuse it: it is no blue note, and it does
not lead to another one.

A cymbal has no note, so nothing of it is held against anything, however strong a low line of
it is: what is called one and nothing else, by itself or in a kit, what was
[made as one](./sound-recipes.md#cymbal), and a recording with any other name that rings as one
does. Such a recording has at least 16 lines over 1,480 Hz beside most of the notes that are
heard in it, with a third of the power, and a fifth of all its lines belong to no note. A
recording that is only called a cymbal has its notes where chords, or three notes or more,
are read in it with 85 percent or more: `Joy Ride` can be the name of a tune.

Where a chord is only read, two notes of the scale may rub for 0.65 seconds, because nobody
can say there what they are on the way to. In the lows they may do so where all that sounds
is 14 dB louder.

Down low no chord is a reason. A half step is told where both notes lie under D4, a half
step and an octave where the lower one does, and a major seventh where both lie under D3.
That is so from a quarter of a second on, and where neither is more than 10 dB softer than
the other. What counts there is how much of each note lies low: one whose lows are cut off
is heard further up. These are left alone:

- the flat ninth of a chord that has its third as well,
- a half step from E3 up in one hand that strikes three different notes or more, unless one
  of the two only rings on from the chord before and is not in the new one,
- a note that only doubles one that another part has in such a half step of its own, in
  whichever octave,
- a note that is held through the chords, that a walking bass passes, or that is in a voice
  that goes by half steps,
- where no chord is written, a colour of the chord that a line passes, or holds over the
  change and leaves by a step, and a note from which a line falls by a step to the other
  one in another octave.

Where both notes lie under D3 only a bass that walks is left alone, and a note of the chord
after comes three quarters of a beat before it at most.

### What answers it

Each problem says what would answer it. What can be written as a change stands in `try`,
and can be sent as it is. What another note should be is for whoever wrote it to choose, so
that is told in words: `Write D4 or F4 for Eb4 in A, bar 2, beat 1`. A motif is the
exception. Changed there, the note would be another one in every section that plays it, so
where it is right in one of them the change has the notes of the motif written out for the
section in which it is wrong, with the first of the two notes that would fit.

| What is wrong with                                 | What answers it                                                                                           |
| -------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| A note that is written                             | The two nearest notes that would fit there, or the beat before which it has to end                        |
| A note of a motif that is right in another section | The motif as it is, and its notes written out where they are wrong                                        |
| A part that is a half step beside the key          | All of its notes in that section a half step up or down                                                   |
| A part that follows the chords                     | A note less in each chord, or another range: the smallest such change after which no two of its notes rub |
| A drum that rings on a note                        | Another note for all of its strokes, another tuning of its kit, or another sound                          |
| A recording                                        | The height at which most of it fits, or the piece of it to leave out                                      |
| A note that only its pedal holds                   | A pedal that comes up with the harmony, or the beat on which to let it up                                 |
| A chord that rings on                              | Notes that end sooner, or less of the room that gives it back                                             |
| An overtone                                        | A narrow cut at that overtone, or a shorter note over it                                                  |
| A part, or a note of a recording, that is off tune | By how many `semitones` it has to be moved, or how its instrument is tuned                                |
| An instrument that sounds other notes              | Another height for its notes, or another sound                                                            |
| A part that is gone on one speaker                 | Another sound, or none of what widens it                                                                  |

One change can answer two problems, and the second says so then.

Of two notes that rub, the one that lies further outside the chord and the scale has to
change. Where no chord is written and one of the two is out of a recording, that is the
written one, as long as the scale has the other: a written note can be another one, and a
recording can only be cut or moved as a whole.

### One fault, told once

The report also reads what is written, and finds some of the same faults in that. Each is
told once, by whichever names the other note, the place and the change.

- `wrong_notes` and `rubbing_notes` leave out every note that a problem or `close_tones`
  speaks of, every note outside the chord that rubs with one that sounds, for one of the
  reasons above, and every note that a line passes by half steps. They still name a wrong note
  that is over before it is told as one, and one beside a note of the chord that no part plays.
  So they do with a note that the scale lacks and that only leads on by a half step, because a
  slip that is put right with the next note looks the same.
- Where no chord is written, `wrong_notes` leaves out a note outside the key that has its
  chord in what is heard: the root and two more notes of that chord are played while it
  sounds, or another part plays the same note with it, or it stands on a root that is such a
  note itself. And a part that the piece itself tunes to other keys is held to key and chord
  by the notes that it sounds, and called by the ones that are written.
- `low_thirds` is about thirds. Two notes of one part a half step apart, as low, are a
  `clash_in_part`.
- `muddy_pedal` leaves out the harmonies in which a note that the pedal holds is told of
  already, and the sections in which the change of a problem has that pedal come up with
  the harmony.
- A note outside the scale that rubs with another is told with that, and is no
  `tone_outside` besides. An overtone is not told where one of its two notes has to go
  anyhow, and a note that nobody wrote is `unwritten_notes` whatever it rubs with.
- A note that rubs in its own hand and with another part is told as a `clash`, with both.
- A part that lies beside the others as a whole is told of for that, and not for each of
  its notes. So is one that lies a half step beside the key in all of a section: four
  different notes of it or more are outside the key there, and right a half step further,
  while the others are in the key.
- Two notes that an instrument sounds in more than one octave are one place.

### Before anything is rendered

With `"check": true` a piece is held to the same rules before it is made. For that a few
keys of each instrument are struck through the effects of its part and heard, so that it is
known what the instrument adds to a key and how long and how loud it sounds, and what was
read of a recording stands for it. Every note is as loud as its role, its moves and the mix
have it, comes when a hand plays it, and rings for as long as its pedal is down. In a part
that a hand [performs](./pieces.md#performing) it is struck as hard as that hand comes to
strike it, and counts as loud as its instrument was heard to be for that. `make_music` does
the same while it makes a piece, and says it with how far it is, so that a piece that needs
another note can be ended and mended first. Behind what is found stands [what the person
said of it](#what-is-told-of-it-afterwards) in a version before, as in a report.

What only the finished sound shows is left to its report: how a note rings on once it is
damped, what a room gives back, the overtones of a recording, what the effects behind a
recording or a group do to its notes, and what a drum rings on, whether of a kit or by
itself. Of those effects only the low cut of an equaliser is reckoned with before. The check
ends with what of that a piece has, and with the parts in which a recording plays whose notes
nobody could read, in the words of the report: `not made out: the notes in "pads", which is a
recording.` Once the person has said of a version that they fit, neither its report nor a check
of it says so any more. How loud a note comes to be is known less well before it is rendered,
and one that was read of a recording counts as loud until it is over, though it may have died
away by then. So what lies right at a limit can be told by one of the two alone. In the ten
pieces [with nothing wrong](#how-often-it-stays-silent) neither of them tells of a problem
between their notes.

### How far it can be believed

It was tried on 164 short pieces that were made for it, some of notes that are written and
some of recordings, in which every note is known. They are not in the repository. In 83 of
them something is wrong on purpose: a bass that is a half step off for a bar, a wrong third
in the chords, a loop moved by five half steps, a part 17 to 43 cents beside the others, an
instrument with a fifth over every key. One half of them was at hand while the rules were
written. The other was kept aside for trying them, and was looked at again when they were
brought into this version.

| What                                                                         | The first half | The second half |
| ---------------------------------------------------------------------------- | -------------- | --------------- |
| Faults that are told                                                         | 42 of 42       | 39 of 41        |
| Places of a clash of a beat or longer, its two notes within 10 dB            | 85 of 91       | 95 of 107       |
| Of these the ones with the lower note under C3                               | 37 of 41       | 31 of 38        |
| Places where two held notes lie 15 cents or more beside each other           | 134 of 135     | 132 of 134      |
| Notes that an instrument adds and nobody wrote                               | 70 of 70       | 73 of 73        |
| Places told where nothing is wrong, in pieces with nothing wrong             | 0 in 174 bars  | 0 in 176 bars   |
| Places told where nothing is wrong, in the other bars of pieces with a fault | 0 in 164 bars  | 10 in 164 bars  |

Of those 10 nine are of one guitar, which plays in two of the pieces.

In whole pieces it is known less well what is right. 22 finished ones of 0:19 to 2:43 were
held to these rules, which are younger than the pieces. In 13 of them nothing is told as a
problem once they are rendered. In the other nine there are 20 problems: nine times a part or
a note lies 15 to 43 cents beside the others, nine times two notes rub, and two notes are
outside the chord and the scale. Each of the 20 was looked for at the place it names by
another transform than the one of the check, and was there. Which of them a person minds,
nobody has said yet.

Faults of six kinds were then put into three of these pieces and one that was made for it,
eight in all: a part a half step up in one section, a loop 40 cents high, a wrong root in the
bass, a major third in the chords over a minor one, a pedal held over two harmonies, and a
kick that rings on a note beside the key. Each was told once, at its place, and was gone with
the change that was named. The kick and the pedal were told only in the finished piece.

Which of two notes is the wrong one is known best where the key and the chords are written.
Of 600 little pieces that were put together by chance, those in which no problem was told had
one of their notes moved by a half step:

| What is written        | Notes that were moved | A problem names that note | It names another one | No problem is told |
| ---------------------- | --------------------: | ------------------------: | -------------------: | -----------------: |
| The key and the chords |                   180 |                       145 |                    0 |                 35 |
| The key                |                   174 |                       108 |                    7 |                 59 |
| The chords             |                    63 |                        50 |                    0 |                 13 |
| Neither                |                    64 |                        31 |                    6 |                 27 |

A note that was moved can still fit, so not every one that no problem names was missed, and
ten of them are named by `wrong_notes`. Of the notes that were named in its place 671 take the
rub away, and 5 do not.

Then 102 turns of music that are right were held to the rules, of four bars each, all with a
half step in them or a note outside the key: suspensions, ninths, leading notes, voices that go
by half steps, blues, chords out of other keys. Of these a problem is told in a few all the
same, and 22 such turns in which none is told are among the tests:

| What is written                                          | Turns in which a problem is told |
| -------------------------------------------------------- | -------------------------------: |
| The key and the chords                                   |                         3 of 102 |
| The key and the chords, without what a hand adds to them |                         5 of 102 |
| The chords                                               |                         3 of 102 |
| The key                                                  |                         3 of 102 |
| Neither                                                  |                         2 of 102 |

What a part that [follows the chords](./pieces.md#following-the-chords) plays by itself was
held to the rules as well, over chords made by chance: 40 pieces of 32 bars with a bass that
walks, and 30 each with a bass on roots, on fifths and on octaves, and with chords that are
struck, broken and strummed. Nothing is told of them.

It costs time, more beside a fast render than beside a slow one. In seconds of one processor:

| A piece                                          | Its render | Reading and checking its notes before | Hearing them after |
| ------------------------------------------------ | ---------- | ------------------------------------- | ------------------ |
| 2:03, 14 parts, all of them out of recordings    | 121        | 7                                     | 6                  |
| 2:20, 16 parts, 11 of them out of recordings     | 62         | 6                                     | 7                  |
| 2:03, 22 parts, 12 of them out of recordings     | 61         | 8                                     | 8                  |
| 3:01, 8 parts of what comes with the package     | 31         | 6.7                                   | 7.1                |
| 2:20, 6 parts, all of them out of recordings     | 27         | 13                                    | 3                  |
| 1:18, 4 parts of what comes with the package     | 6.9        | 3.1                                   | 2.2                |
| 0:47, 4 such parts: [the kettle](./pieces.md)    | 4.2        | 3.0                                   | 1.7                |
| 0:30, 4 such parts: [First light](./headless.md) | 2.7        | 2.3                                   | 0.6                |

Where most of a piece is recordings that is 6 to 47 in 100 of its render before it, and 5 to
12 in 100 after it. Where no part is one, the two together take a little less than half of the
render of three minutes, three quarters of that of 1:18, and a little more than that of the two
short pieces: what is struck before a render goes by how many keys the parts play, and not by
how long they play. A server holds what it heard for as long as it runs: a part that a change
left as it was, or only made louder or softer, is not listened to again.

What is known to be missed:

- A drum under A2 is a note only where it rings within 15 cents of a key for 0.6 seconds
  or longer, and the row of the twelve notes goes by the same. A kick that is over sooner,
  or that lies between two keys, is not held against the bass. Its pitch falls while it
  sounds, and which note a person hears in it was not tried.
- A recorded cymbal that no name calls one is known by how it rings in eight of nine. Of 63
  whose names were taken away 7 were still held against chords in some of the 24 keys, before
  the render or after it. A gong is no cymbal by its name, and is held to what it rings on. One
  that is struck hard can ring as a cymbal does, and is then heard as one.
- A recorded chord of a pad whose lows are cut away can ring on as many lines as a cymbal
  does. In a finished piece it is taken for one, and `unseen` names its part. Before a render
  its notes count where they are surely read, as those of six chords of one such pad are.
- In a recording a note an octave or a twelfth over a louder one is taken for its overtone.
- An instrument that sounds another note than the key it is given is found out where that
  note is less than an octave away and lies within 30 cents of a key. One that sounds an
  octave over its keys is taken for one that sounds them, and so, most of the time, is one
  that sounds a fifth under them, because these notes share overtones with the keys. Where
  the note lies between two keys it can be that no tone is heard in it at all, and then
  nothing that it plays is held against the rest.
- Two notes of one part a half step apart under D4 can be heard as one in the finished
  piece, and the one that only rings can be heard softer than it is. Where a pedal holds
  them `muddy_pedal` still names them, by what is written.
- Where no chord is written it is read from what sounds. A wrong note can be taken for one
  of the chord then.
- A wrong note that by chance lies between two notes of its line, a half step from each, looks
  like one that the line passes.
- Of the notes of a bass that follows the chords and walks, over chords made by chance, 9 in
  100 are in neither the chord nor the scale. Two in three of these go on by a half step.
  None of them is told, and nobody has listened to how the others sound.
- A note that lies right at a limit is told in one version and not in the next. The limits
  are figures: 0.4 of a beat, 10 dB, 15 cents.

What is known to be told though it is right:

- A figure that goes on as it is while the chords change, where one of its notes rubs with the
  new chord. That note looks like a wrong one there.
- The third of a minor chord that a tune has an octave and a half step over its ninth, low down,
  in a chord that is built of fourths.
- A major seventh over a minor chord whose name leaves it out.
- A raised fourth over a major chord, and a row of whole steps, where no chord is written: what
  is read there has neither.

Nobody has listened. That two notes a half step apart in the lows are mud to a person was
said of finished pieces by whoever asked for this check, and the figures above say how often
such places are found. They do not say how often a person minds them.

## What lies on one side

Two problems are told of the two sides of a whole. Both are told of a piece, of a sound
effect, and of a file or a stretch of one that `measure_audio` is given.

| What is said   | What is wrong                                                               |
| -------------- | --------------------------------------------------------------------------- |
| `one_sided`    | One of its sides lies 6 dB or more under the other                          |
| `gone_in_mono` | It loses 6 dB or more where left and right come out of one speaker together |

The first goes by `lean` in the report: by how many dB the right side is louder than the left
over all of the sound. It is under 0 where the left is the louder one, which is the side of a
`pan` of -1. Where one side is empty it is 200 or -200, and a sound in one channel has none.
The second follows from how strong the sides are beside the middle. One side alone loses 3 dB,
as two sides that share nothing do. Where one side is the other upside down, nothing is left.

On 163 finished pieces of music neither was over 3.4 dB, in their softest eight seconds
either. Of 6,006 recordings in two channels two had a side that was empty, and nine more
leaned by 13 to 22 dB, all of them short strokes. Neither is told of any of the 236 recipes
of the bank: the one that leans furthest does so by 5.1 dB, and none loses more than 2.5 dB.

In a piece the parts are measured as they are in the file. The ones that make it lean are
named, and no more of them than it takes to leave the rest within 3 dB. Where every part
lies 6 dB or more to that side, all of them are named:

| What puts a part there                                                                | What the report names                                                                                                                     |
| ------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| Its `pan`                                                                             | `"pan": 0`. Or something as loud as far on the other side                                                                                 |
| A `pan` that moves                                                                    | The same without the move. Or a move that goes as far to the other side                                                                   |
| Its sound: what it plays, or its own effects, by 6 dB or more wherever it is put      | `{"device": "utility", "params": {"width": 0}}` as the last of its effects, which puts the same on both sides. A `pan` of up to 0.2 stays |
| No part, or no more than some of it: the effects of the mix, of a group or of a space | Those effects, in words                                                                                                                   |

In a sound effect, which can have no `utility`, the `width` of each layer that plays a recording
is set to 0. That puts the same on both sides as well. Where no layer plays one,
`{"device": "stereo-widener", "params": {"width": 0}}` goes behind its other effects. This one
draws the sides of what is low together no more than some of the way. Of a tone on the left
alone, the right side then still lies 17.2 dB under the left at 40 Hz, 7.7 dB at 130 Hz and
2.9 dB at 300 Hz.

A change that is named can be sent as it is. Where a part has a `utility` or a `stereo-widener`
already, a `utility` with that `width` stands in the place of the last of those, with what else
it was set to. Where a move drives one of these, another comes last. Where that is one too many,
no change is named: a part can have sixteen effects, where a chain counts as one, and a sound
effect six, where it counts with all of its own. The report says in words that this effect has
to stand in the place of one of them, and what else has to be changed with it.

For a file that was not made here the report says what whoever has it can do: turn the softer
side up, put the louder one on both where the other is empty, or turn one of the two upside
down. A softer side can be the other one upside down as well. Turned up alone it would be as
strong and opposite, and nothing would be left on one speaker. Where the two sides would lose
6 dB or more once they are even, the report says to turn it up and upside down.

What stands on a side because somebody put it there is not told:

- Parts that are far apart and even out, such as one at -1 and one as loud at 1.
- A sound effect that its own recipe puts there: where a `pan` of one of its layers, or the
  `spread` of one that is repeated, makes half of what it leans or more. So it is with one of
  its variations, measured by itself.
- A stretch that leans in a piece that does not, such as a solo on the left, where a part of
  the piece has such a `pan`.
- A rehearsal of a game, where things stand where they stand.

Of a stretch of a piece nobody knows which parts it lies on. Where the report of the whole
piece has one of the two problems, and the stretch leans to the same side, it is told of the
stretch as well: with its own figure, `as in all of it`, and with the parts and the change of
that report. Another part can play in the stretch, so whose doing it is is said of the whole
piece. A reel is changed by nobody. It is told of what its piece is told of, and says
that the report of that piece has what answers it.

Where the notes of a part [tell that it is gone](#whether-the-notes-go-together) on one
speaker, that part is named, and the whole is not told of besides.

## What being loud takes from a big section

A piece that is asked to be loud has its peaks held down by [a last limiter](./headless.md#how-it-renders).
It turns the piece down for about a tenth of a second at each of them. In a big section with
a stroke on each beat that comes up often, and in a soft one never, so what is loud loses more
of itself than what is soft.

`liftLost` in the `piece` of a report says how much that was. It is how far the loudest two
seconds stood over the rest before the peaks were held, less how far they do now, in dB. A
stretch of two seconds is taken at each tenth of a second. What lies 30 dB and more under the
loudest of them is not counted, and the rest is the softer half of the others. Where one gain
was enough it is 0.

From 1.5 dB on the text has a line for it, with what gives it back:

```
lift: holding its peaks down took 1.8 dB from how far its loudest two seconds stand over the rest: ask for a lower "mix.loudness", or hold them down in the parts they come from
```

Seventeen finished mixes of 4 to 52 seconds were brought to three loudnesses with their peaks
under -1 dBTP. At -16 LUFS none of them lost more than 0.9 dB, and at -14 none more than 1.3.
At -12 one of them had the line, for 1.5 dB. One more was a low stroke alone over a soft bed,
and had it at -16 already, for 1.8 dB. One that came with a
[ready chain](./pieces.md#a-chain-by-name) had nothing to hold, and lost nothing.

What it does not know:

- What a big section lost before that, in the effects of the mix. It begins at the last limiter.
- Much of a piece that is loud for more than half of the time. The softer half of that is loud
  as well. In one that was asked to be at -9 LUFS the loudest section came 1.6 dB nearer to the
  softest, and the figure was 0.3. How loud each section is stands in the table of them.
- Anything of a report from before it was kept. There the figure is absent, and nothing is said.

## The seconds in doubt

`make_reel` cuts the seconds that a report is in doubt about out of the finished
file, as one short file for a person to hear:

```json
{ "of": "harbour-at-six@2" }
```

`of` takes what `measure_audio` takes: something that was made, a sound of the
library, a file by its place. What was made here is known by the place of its file
as well as by its name. What comes out is about 25 seconds long, or as long as
`seconds` says, from 8 to 60, and shorter where there is less to ask about.

As many ticks come before each place as its number. They have no pitch, so that
none of them is a wrong note, and lie 12 dB under the loudest moment of what is
heard. A place is what the finished file has there, to the sample, but for the
20 ms in which it is let in and out. Of a file with more than two channels it has
the first two. What a 32-bit float file has over full scale is cut off, and the
answer says in which places.

A place lasts three to five seconds, and is about one thing: a yes to two at once
says nothing of either. What it asks about begins 0.3 to 1.6 seconds into it,
because what is wrong somewhere is heard against what came before that. What comes at
the very start of a sound has less before it. What comes in its last seconds has
more, up to three seconds, and in a blind file up to five: there a place begins
sooner, so that it still lasts three seconds, or as long as the others of a blind
file. Where a bar line lies so long before it the place begins just before that line,
and else just before the beat that leaves the nearest to a second. Where a sound has
no beats the place begins a second before. A section that comes again is asked about
from its own first bar on, and a sudden end in about the last three seconds of the
sound. The answer has the time and the bar of what was found, and the document has
the seconds that were cut out for it as well, as `cut`.

The worst time of each problem comes first, then that of each remark, then what
only came near, and then their second times. The places are as long as leaves room
for the most of these things, so a longer file never asks about fewer.

The answer names what is not asked about, with its part or its section where it has
one: what is heard in the place of another, what is too near to another for a place
of its own, and what there was no room for. It has the call that asks about those,
but for one that is of the same part in the same section as what was asked about.
`{"of": "harbour-at-six@2", "only": ["hidden_part pad"]}` asks about some of a
report alone: `only` takes codes, and a code with a part after it, with a section,
or with both. With a section it asks at the times in there alone. A call for a
section that the report names and has no time in is turned down, and the answer
says so.

What the person said no to is not asked about again, in any version of it: a place of a
reel that they answered with no, and a code in `fine`. A no counts for what they were
asked and for nothing else. At a place that is each part that the question names, in
that section, wherever the section is played by now. Of `crowded_low_end` it is those
two parts together, and neither of them beside a third. Of a wrong or a rubbing note it
is that bar of the section alone, and of `lopsided` the one band that the question is
about. Of a `clash`, a `clash_in_part`, an `overtone_clash`, a `tone_outside` and of
`close_tones` it is the notes that they heard there, in whichever bar of that section
and whichever parts are named beside the one that gives way: other ones are asked about,
in the very same bar as well. In that bar they are the same in another octave, and so is
the one that gives way where it is told by itself now: a report has the worst alone of
what is wrong with a note at one time, and a check can take another for that than the
piece that is made of it. One that is wrong by itself is the same over the same chord,
or in the same bar. Where a report is from before the notes were kept with their time,
it goes by the bar, and a `clash` is the same where all the parts that the one report
names are in the other as well. A code in `fine` is a no to all that the report said
under it then: of every part, in every section and in every band, and of those notes
where the report had the time of each. In another section the same thing is asked about
once there is nothing else left to ask.

Of several words on one place the one on this very version counts, or else the one on
the version that was made last. Of two on one version it is the later one. So a yes to
an old reel of the first brings no question back on a second in which they called it
fine. A no to one place, one part, one section or one variation of a sound counts there
also where they had called all of it wrong before. A yes to one place of a reel and a no
to another are two answers, and neither takes the other back.

It is asked about again where it had only come near to being a problem and is one by
now, where the same part has another wrong note in the same bar, where a band stands out
that the report did not name then, and where it is over 3 dB further off by now than it
was then, in the section that they heard. A silence that lasts twice as long is that,
and so are a section that is played twice as often, a part that is twice as far out of
tune, and notes that do not go together in twice as many places: the same ones, where
the report had the time of each. The 3 dB are a choice that nothing was measured for.
`crowded_low_end`, `loudness_missed`, `clipped` and `gone_in_mono` have one figure for
the whole, and are held against that. Where a report is from before it kept what was
measured in each section, its figure counts for the section of its first time alone, and
a no in another one is asked for once more. A report has no figure for how far off
`low_thirds`, `drum_off_key`, `muddy_pedal`, `close_tones`, `one_bar`, `all_play`,
`one_loudness`, `struck_at_once`, `one_touch`, `no_figure`, `bare`, `dry`, `clean` and
`sudden_end` are, so a no to one of these holds however much of it there is by now. Of
`ringing_stroke`, `held_noise`, `off_the_beat`, `bare_tone` and `low_note_stops` it has
one in words alone, and a no to those holds in the same way. So does one to
`unwritten_notes`, whose figure says which other note sounds and not how often.

What they said yes to is not asked about again either, for as long as it is there as it
was: they would say yes once more, and it waits to be mended. That is a place of a reel
that they answered with yes, and a code in `wrong`, of the part, in the section and of
the notes that a no there would be of. It is asked about once it is over 3 dB nearer by
the same measure, and where the report only comes near to it by now. So it is once one
of the notes in that bar is another one, and once one of the parts that the question
named is mended, since that can be the one they heard. Of what has no figure no report
tells that a change has helped, so there the reel is asked for it by its name. A yes in
a blind reel was to whatever is wrong there, and what the report says there is asked
about by its name.

The versions of a piece are those with its title, so for a no "Etude 1" and "Etude 2" are
two pieces. What they called wrong and what they liked goes along such numbers all the
same: whoever makes "Etude 2" is told it as said of an earlier one of this piece, since a
line too many costs little. A no that went along them would silence the report on a piece
that they never heard. So two pieces that are no versions of one another get names, and
not numbers.

A piece in another folder can have the same title, and a no counts for [the one
that they said it of](#which-one-it-is-of) alone, also once the version that they heard
was thrown away. Of a sound in several variations a reel is cut from one, and a no at a
place of it is on that one alone. A file has no versions: what they answered to a reel of
it counts for the same file, wherever that lies by now, and not for another one in its
place.

The answer names what it leaves out, with what they said and the version they said it
of: `Not asked about again, because they said yes to it in harbour-at-six@1: hidden_part
of "pad" at 0:40 (bar 21). Mend it first.` Of a thing that is asked about at another
time it names the time. For a thing that is left out altogether it has the call that
asks about it all the same: what `only` names is asked about without the times that they
answered, and where that is each of them, at all of them again. A name with a section,
such as `low_thirds A`, goes by the times in there. Where they answered each of those it
is asked about at those again, whatever is still open in another section. A blind file
leaves the same out, and its answer says nothing of that.

Nothing is made of a sound that is over in ten seconds, or of one with nothing to ask
about: the answer says to let the person hear it whole. What they say of the whole is
kept where it was made here. Of a file, or of a sound of the library, no more is kept
than what they say at a reel of it: what they [answer by number](#answers-by-number),
and their words, which are told of that reel alone. A report from before there were
times is measured again for it, and the one that is kept stays as it was. A piece is
made once more for that. Where it does not come out as it was, or cannot be made any
more, the file is measured as it lies there: that says nothing of the parts, and the
answer tells why.

### What is asked

The answer has a question for each number, which a person answers with yes, no or
cannot tell. "Yes" agrees with the report in each of them, and none has a word that
only a report uses. Where something only came near, the answer and the document
(`near`) say so: a yes there means that the report missed it.

| What is said                                  | What is asked                                                                                                                                                                                                                       |
| --------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `silent_part`                                 | Do you find the pad too soft to hear here?                                                                                                                                                                                          |
| `hidden_part`                                 | Do you find the pad hard to hear here?                                                                                                                                                                                              |
| `far_part`                                    | Do you find the pad too far away here?                                                                                                                                                                                              |
| `crowded_low_end`                             | Is it muddy down low here, where the pad and the bass play?                                                                                                                                                                         |
| `empty_section`, `silence_inside`             | From here on it is silent for 6 seconds. Is that too long?                                                                                                                                                                          |
| `loudness_missed`                             | Do the loudest moments stick out too far here?                                                                                                                                                                                      |
| `limited`                                     | Do the hits sound pressed flat here?                                                                                                                                                                                                |
| `too_peaky`                                   | Do the hits stick out from the rest here? Or, where they lie no further over the rest than those of the recordings: Do the hits sound pressed flat here?                                                                            |
| `clipped`, `over_full_scale`                  | Does it crackle or sound torn here?                                                                                                                                                                                                 |
| `cut_ending`, `sudden_end`                    | It ends here. Does it stop too suddenly?                                                                                                                                                                                            |
| `clash`, `close_tones`                        | Do the notes of the keys and the lead clash here?                                                                                                                                                                                   |
| `clash_in_part`                               | Do two notes of the keys clash with each other here?                                                                                                                                                                                |
| `chord_rings_on`                              | Do the notes of the keys ring on for too long here?                                                                                                                                                                                 |
| `overtone_clash`                              | Does something in the sound of the bass clash with the pad here?                                                                                                                                                                    |
| `out_of_tune`                                 | Do you find the strings out of tune with the rest here?                                                                                                                                                                             |
| `tone_outside`                                | Does a note of the lead sound wrong here?                                                                                                                                                                                           |
| `unwritten_notes`                             | Do the notes of the lead sound like the wrong ones here?                                                                                                                                                                            |
| `wrong_notes`                                 | Does a note of the lead sound wrong here?                                                                                                                                                                                           |
| `rubbing_notes`                               | Does a note of the lead clash with the others here?                                                                                                                                                                                 |
| `low_thirds`                                  | Do the low notes of the pad sound muddy here?                                                                                                                                                                                       |
| `drum_off_key`                                | Does something in the hats ring out of tune here?                                                                                                                                                                                   |
| `muddy_pedal`                                 | Do the low notes of the keys ring on for too long here?                                                                                                                                                                             |
| `lopsided`, by the band that is furthest over | Does it rumble too much here? Is there too much bass here? Does it sound boomy here? Does it sound boxed in here, as if through a telephone? Is it hard on the ear here? Does it sound too sharp here? Is there too much hiss here? |
| `same_again`                                  | By the time the piece gets here, have you heard what plays here too often?                                                                                                                                                          |
| `one_bar`                                     | By the time the piece gets here, do you miss a change in the hats?                                                                                                                                                                  |
| `silence_before`                              | It begins with 2 seconds of silence. Is that too long?                                                                                                                                                                              |
| `ringing_stroke`                              | Do you hear a short tick in the drums that sticks out here?                                                                                                                                                                         |
| `held_noise`                                  | Is there a noise under it here that you would rather not hear?                                                                                                                                                                      |
| `off_the_beat`                                | Does the guitar come too early or too late here?                                                                                                                                                                                    |
| `hollow`                                      | Is it empty here each time between the chords of the keys?                                                                                                                                                                          |
| `bare_tone`                                   | Is the lead as plain as a whistle to you here?                                                                                                                                                                                      |
| `low_note_stops`                              | Does the bass stop too early here, before the rest?                                                                                                                                                                                 |
| `wet`                                         | Does one note ring on into the next here, as if the room were too big?                                                                                                                                                              |

What is true of all of a sound, or of all that a part plays, is heard as much in one
place as in the next. The answer names it, and has a question about the whole. In front
of that stands the name that an answer to it goes by: the code, with the part or the
section behind it where the report says the same of another one.

```
gone_in_mono: pad: Do you miss the pad when you play it on one speaker?
gone_in_mono: bass: Do you miss the bass when you play it on one speaker?
```

A yes goes to `wrong` and a no to `fine`, by that name, with the name of that sound in
`of` and not of the file that was cut out of it. What no name tells apart is asked about
in one question. Of a rehearsal a question names the sound, the line or the piece of
music that it is about, as in `Do you miss "gull" in it?` The calls that are shown for
what the person says, at a place or of the whole, have none of it in them yet, and one
that is sent as it stands is refused. Where there is nothing else to ask about no file
is made, and the answer has those questions alone. Of a sound or a file of which no
answer is kept it has none.

| What is said     | What is asked about the whole                                                      |
| ---------------- | ---------------------------------------------------------------------------------- |
| `silent`         | Is there nothing to hear in it, from beginning to end?                             |
| `one_sided`      | Does nearly all of it come from one side, left or right?                           |
| `gone_in_mono`   | Do you miss the pad when you play it on one speaker?                               |
| `struck_at_once` | Do the chords of the piano sound to you as if a machine strikes them?              |
| `one_touch`      | Do the notes of the piano sound too even to you, all about as loud?                |
| `no_figure`      | Over these drums, do you miss a rhythm in the chords of the piano that comes back? |
| `bare`           | Over these drums, does it sound empty to you between the chords of the piano?      |
| `dark`           | Does all of it sound dark to you, as if from behind a curtain?                     |
| `dry`            | Does all of it sound dry to you, as if there were no room around it?               |
| `clean`          | Does all of it sound too clean to you, with nothing rough or warm in it?           |
| `narrow`         | Does all of it sound narrow to you, as if it came from one spot?                   |
| `one_loudness`   | Does it stay equally loud to you, from beginning to end?                           |
| `all_play`       | Do you miss a stretch of it in which something stays out for a while?              |

Of `gone_in_mono` where no part is named it asks: `Is most of it gone when you play it on
one speaker?`

What the report has no time for is asked about the whole as well, in the words that a
place would be asked in, without the `here`. So it is of `lopsided` where another band
stands out beside recordings than beside an even balance: `Does it sound too sharp, or is
there too much hiss?` names each band that the report tells of. Where a question would
say how long something lasts, or where it is, the one about the whole does not:

| What is said                      | What is asked about the whole               |
| --------------------------------- | ------------------------------------------- |
| `empty_section`, `silence_inside` | Is it silent for too long anywhere in it?   |
| `silence_before`                  | Is it silent for too long before it begins? |
| `cut_ending`, `sudden_end`        | Does it stop too suddenly?                  |
| `same_again`                      | Do you hear the same too often in it?       |
| `one_bar`                         | Do you miss a change in the hats?           |

### One place that was spoilt on purpose

Somebody who is asked whether a part is hard to hear listens for that, and may
find it whether it is there or not. So every fourth file is a blind one without
being asked for. `blind` asks for one, or says that it is to be none.
One place in it was spoilt on purpose, one is where nothing was found, and the
report speaks of the others. All are asked the same: "Does anything sound wrong
to you here?" The person has to be told that before they listen, and the answer
says so. They can answer one place at a time. Of two that are asked for at the same
moment each can be the fourth.

What each place is, nobody is told before every place has an answer. The tool
answers a model, and one that knew would lead the person. So the answer and the document
of a blind file have numbers and that one question, and no time, section, bar or
code: beside the report a time would say as much as a name. All places are as
long as each other, and their order is drawn. Nothing measures such a file or reads
its notes, and nothing that is measured plays it: `measure_audio`, `read_notes`,
`make_reel`, `make_sound`, `make_music`, `try_sounds` and the sound of a game do not
take it, by its name or by its place, because a report would say at which second
something is wrong, and so would its notes.
`describe_sounds` tells what it asks and nothing of what was measured. A profile
takes it, as twelve numbers of all of it, which say nothing of a place.

What each was is kept with the records, where `keep_verdict` finds it by the
name and the document of the file. Another file can have that name, in another
folder or once the first was thrown away, so the document has a `digest` of its
own, which says nothing of what was spoilt. What was spoilt is written down
before there is a file, and where that cannot be done no blind one is made.
Where it is gone since or cannot be read, what they answer is kept and counts
for nothing. `keep_verdict` says so, and of one that cannot be read why and what
to do. Once that can be read again it tells the call that sends those answers once
more, and then they count. A file that is not blind is handed over all the same,
and the answer says that it is not counted. All this guards against a slip and not
against intent, because the record lies on the disk for whoever goes looking. The
file is known by its name, so a copy under another one is a file like any other,
and so is one in a folder of the library.

- **How a place is spoilt.** One of the faults that are done to a part or to one place
  in it ([below](#how-often-it-stays-silent)) is planted in the document and the piece
  is rendered again. The two renders are brought to one level and one is taken from
  the other, and the place is one of those where most is left of that, as the ear
  weighs it. Another fault is tried where what is left lies 25 dB under what is heard
  there, or where nothing but the spoilt part is heard. A part that is turned down
  leaves the others a little louder at the end of the mix, also where it rests, so the
  place is one in which it plays. That a part comes late is heard where one of its
  notes begins beside one of another part, so the place has both, and both are of
  parts that are played in time: a voice, a pad, a drone, a texture and an effect
  swell or have no beat, so nobody could say that they are late. Where notes were
  changed one of those begins in the place: a bass of one voice goes on in another
  phase after them, which is left over just as much and which nobody hears. A hand
  gives and takes time by what it plays, so with another note all that comes after it
  can move, in one of the ten pieces by 0.8 seconds. A fault that moves a bar is
  passed over, since every place after it would differ as much as its own.
- **For how long that is heard.** Whoever listened is told afterwards that a part was
  turned down in that place, so it has to play there. What is done to all that a part
  plays, `turned_down`, `turned_up`, `second_bass` and `late`, is heard through half of
  the place at the least. A drum that plays all through a place sounds in a third of it
  or less, so each stroke counts for a second after it. A `wrong_note`, `low_thirds` and
  a `rest` are over sooner, and are heard for a third of a second at the least. Around
  each place it is silent, so a `rest` at an end of one would pass for a place that
  begins late or is over early: something is heard for as long before it and after it,
  or half of what is heard there is gone. A pause that the piece has there by itself
  counts for neither. What comes in the last half second of a place counts for none of
  them. It counts as heard in a tenth of a second where it lies no more than the same
  25 dB under what is heard just then, and under what is heard in all of the place.
- **What it does not ask about.** `same_again`, `one_bar`, `sudden_end` and
  `cut_ending`. That a piece ends there, or what it has played by then, is heard in a
  few seconds only by somebody who is told to compare it. A file that is not blind asks
  about them. Where there is nothing else to ask about the fourth file is no blind one,
  and one that is asked for with these alone in `only` is not made.
- **Where it may lie.** Outside every bar of which anything is said, and not only
  outside the three times a report keeps, and outside what came near. So does the
  place in which nothing was found. Both keep clear of the places that a file that
  is not blind would ask about, so that those are in it too. Where there is room for
  one of the two alone, or something is said of nearly every bar, there is no place
  in which nothing was found. The answer says so and why, and where nothing is free
  the one that is spoilt lies anywhere. Then the report can have something to say of
  the very seconds that were spoilt. That is kept with what was done to them, since [a
  yes there can be about it](#answers-by-number).
- **What is left to chance.** The fault, its strength, the places and their order
  are drawn anew each time. What was done in the last blind file of the piece is not
  done in the same place again, unless nothing else can be.
- **Where there is none.** Of a sound or a file, which has no document to plant
  anything in, where no records are kept, where two places have no room, where
  nothing that is planted would be heard, and where the piece does not come out as
  it was, because a recording that it plays is another one now, or is played in
  another way since. The answer says which it is where one was asked for, and makes
  one that is not blind where it was only its turn.

### What was tried

Everything on this page above was measured and tried in tests and with the
program as a client starts it (`live-mix mcp`), on a machine with four cores.
Nobody listened. A piece of three minutes with four parts was made in 15 to 36
seconds there, the longer the more the machine had to do beside it. A file of its
seconds in doubt took half a second to three and a half, and a blind one 14 to 28,
because the piece is rendered twice for it. Of each of the ten pieces with
nothing wrong three blind files were made, and each had its spoilt place and its
clean one. In 40 pieces that were drawn by chance, in which a part that is sent to
no space is covered while its level moves, the change that the report names answered
it at once. In 160 more, in most of which a part comes in or dies away, one was covered
67 times, and each time the change answered it.

Of those ten pieces and of two longer ones forty more blind files were worked out each,
with and without the limits on how long a fault is heard and on who comes late. Without
them the place would have been one in which it is heard for less in about 9 of the 480,
mostly because the part comes in at the end of it. In 17 a part would have come late that
swells, or that has only such parts beside it. No piece is left without a blind file for
the limits, and 1.1 faults were planted for one on average with them as without.

What a silence has to have beside it was tried by itself. In those ten pieces and in three
longer ones 72 can be planted that are heard in a place. Without the limit 36 draws in 100
would have given a place with the silence at one of its ends and less than half of it
silent, and with it none does. Seven of the 72 have no other place, so another fault is
tried there. Twenty more blind files were worked out of each of these pieces and of one
that takes no silence, and each had its spoilt place. None of these pieces pauses by itself
in such a place. In four short ones that do, a silence that runs into a pause at an end of
the place would have been taken in 7 of 158 files, and it is in none.

Not known is whether three to five seconds are enough to judge a place by, whether
the ticks are counted without trouble, whether a question means to a person what
the report means, and whether a person hears what was spoilt at each strength.

## Beside recordings

The balance of a piece is told beside an even mix, which falls 4.5 dB with each
octave. That is a slope, and no kind of music. Where a person names recordings,
a piece is read beside those. `make_profile` measures them once, and keeps what
they measure under what the person calls that music:

```json
{ "name": "quiet piano records", "of": ["~/Music/one.wav", "~/Music/two.wav"] }
```

`of` takes files, sounds of the library, what was made here, and a folder for
the sound files that lie in it. Those that lie in a folder further in are left
out, and the answer names the folders that lead to one, so that each can be named
as well. One of which only some files were named is told too. With none in a folder
itself nothing is measured, and the answer also says how many others there are in
it and how many of those it [did not look into to the end](./mcp.md#what-it-answers).

`"add": true` adds to a profile. `"forget": true` takes out what `of` names, and
without `of` it deletes the profile and ends what is still being measured for it.
What measures the same is one recording to a profile, whatever it was named as
when it was added, so naming a copy takes the recording out. The answer says so,
with the call that brings it back. A call with nothing in it lists all profiles,
with what the recordings reached and how much room there is past that.

`make_music` and `measure_audio` take the name as `profile`. The report then says
where the piece lies, in its first line and in one of its own:

```
Harbour at six: no problem found, but outside "quiet piano records" in air, sub and highs. 11.8 s, 4 bars, 84 BPM, D minor

too_peaky and lopsided beside "quiet piano records", 3 recordings: outside in air +8.0, sub +4.4 and highs +4.3 dB from the nearest; at -13 LUFS its last limiter holds 8.2 dB and makes it 6 dB denser, as dense as they are: leave 4.6 dB of that to the limiter, and 1.4 dB to drive on parts, groups or the mix; an EQ that lowers "low" and "air" brings it nearer; duller sounds, a filter that closes, or a "parametric-eq" on the mix that lowers 6500 Hz take back its highs
balance, in dB beside their middle: sub +5.1, bass -0.1, low mids +0.2, mids -1.3, upper mids +5.7, highs +12.9, air +13.5
```

Each distance is told from the lowest or the highest of the recordings, and
never from the edge of [the room](#how-far-they-span) past them. The line begins
with the codes that [an answer](#what-a-person-said) can give for what it says,
where there is one. What lies in that room is near enough, and is told as that,
with how far it is. What cannot be compared is named after it: what the piece has
and none of the recordings has, and what nobody knows of it, as the loudness of a
sound of a quarter of a second. For a piece the line ends with [what brings it
nearer](#what-brings-it-nearer), and with [how it gets as
dense](#as-loud-and-as-dense). A file is what it is, and is told nothing of that.
The line under it has each of the seven bands beside the middle one of the
recordings.

A report is to get no more than 250 characters longer than it is beside an even
mix, not counting what [the person said of it](#what-is-told-of-it-afterwards). Where
there is no room for all of it, what is near enough goes first where
something else lies outside, and then the words get fewer. What lies least far
outside is counted then and not named, but how loud the piece is and what the line says
what to do about are named before the rest. Of what else is worth a look one thing is
told in full, and then no more than the codes, but what the person heard keeps its
words. What to do about three of the figures stays longer than that, and the codes of
the line itself go at the very end. `measure_audio` names each figure that lies outside,
however many there are, and what it says can get longer for that.

Three things that are said beside an even mix are said beside the recordings
alone: `lopsided` is a band over what they span, `dark` is highs under it, and
`narrow` is sides under it. In the text they are part of the line above, and are
not told again among what is worth a look. What the person heard of one of them, or of
`too_peaky`, stands behind its code there, and so does that it is fine by them. Then the
line still tells how far off that lies, but nothing to do about it, and a piece that is
outside in nothing else is not asked to come nearer. Of several bands a reel asks about
one, so a no there is on that one alone: `lopsided (the person said of slow-lamp@7 that
this is fine in sub)`. The others keep what there is to do about them, without what would
take one that is fine by them much further out.

Some other advice would lead away from the recordings, so it is changed or left out. A
piece that has to stay as loud is not told to come down because its peaks are held
hard, or for [what that took from a big
section](#what-being-loud-takes-from-a-big-section), but what leaves its last limiter
less to do. One that did not come to the loudness it was asked for, and would be
louder or denser than they are with it, is told to ask for what it came to, and not to
soften what strikes. One that is wider than all of them is not told that nothing
stands in a room.

Nothing is rendered or measured again for this, so what was made last week can
be read beside recordings that are named today. One of the recordings itself is
read beside the others, which the line says. It is known by what it measures. So
that is also how to find out whether a recording is in a profile, which keeps no
names: `measure_audio` with the recording as `of` and the name as `profile`.

### What brings it nearer

What the line tells to do about a band was tried on the sixty pieces that [the
room](#how-far-they-span) was measured with: on those that lie outside in it beside
three of the others. Each got as many dB of it as it lay outside by. 52 of these tries
were on pieces that lay outside in little else, most of them by no more than 5 dB. For
the other 43 chance picked among those that lay 5 to 12 dB out. This is how much of that
way it went, and how often another figure had come to lie outside:

| Outside in            | What is told                                           | Tries | Of the way it had to go | Another outside |
| --------------------- | ------------------------------------------------------ | ----: | ----------------------: | --------------: |
| Sub, by 10 dB or less | `low` of an `ambient-eq` on the mix                    |    24 |            0.43 to 0.86 |               8 |
| Low mids              | its `body`                                             |    13 |            0.38 to 0.63 |               3 |
| Upper mids            | its `presence`                                         |    20 |            0.72 to 0.89 |               1 |
| Highs                 | a `parametric-eq` on the mix, with `band3Freq` at 6500 |    20 |            0.56 to 0.77 |               2 |
| Air                   | `air` of an `ambient-eq` on the mix                    |    18 |            0.72 to 0.91 |               0 |

All but four were near enough in that figure then. Those had 9 to 11 dB to go in their
highs, and still lay up to 0.6 dB outside. One more, a piece of the tests that
lacked 6 dB of its sub, or of its low mids, still lay 0.2 dB outside. In the piece above
three were done at once, `low` at -4.4, `air` at -6.9 and the `parametric-eq` at -3.6 dB,
and it came out near enough in everything.

`presence` takes the highs along, in thirty tries by 0.26 to 0.68 dB for each dB of it.
So for the highs it is told only where the upper mids lie outside on the same side. Where
the highs lie on the other side, the line tells the `parametric-eq` with it, and by how
many dB: by what the highs lie off, and by half of what `presence` has to do. Where they
are near enough there and stay so, it tells `presence` alone. In ten tries they were near
enough there. `presence` alone took them outside in eight of those, and with what the line
says they and the upper mids were near enough in all ten. In ten more they lay outside.
`presence` alone took them 0.9 to 2.7 dB further out. With what the line says they came
nearer in all ten and near enough in eight, and so did the upper mids in eight.

Highs that lie inside have some way to go before they lie outside on the far side, and
the line counts that. Where half of what `presence` has to do leads past the last of the
recordings by more than the room, it tells the `parametric-eq` too: by twice what is over
the room, or by all that is past that recording where this is less. That was tried 27
times, on ten of the sixty pieces beside three, five and eight others. `presence` alone
took the highs outside in 13 of these, and with what the line says that was so in none.
The upper mids came nearer in all 27. Both were near enough in 11 then, and in 7 with
`presence` alone.

More than 10 dB of sub is too much for `low`: of 24 pieces that lay further out one came
near enough with it at its end. For a piece that is further over, the line says that
`lowCut` has to stand at 80. That took 10 to 24 dB from twelve pieces. Six were near enough
then, five still lay over the recordings and one under them, and in six another figure had
come to lie outside. Their bass 12 dB softer brought none of the twelve near enough. A
piece that is further under plays next to nothing there, and an EQ finds nothing to lift.
If it has a bass, the line says to play that an octave lower. Four pieces that lacked 10 to
14 dB came 7 to 9 dB nearer by it, and two of them near enough. If it has none, the line
asks for a soft part an octave under the lowest. With one 12 dB under what it goes along
with, eight pieces that lacked 10 to 27 dB came 8 to 25 dB nearer, and four of them near
enough. One as loud as that went past the recordings on the other side in 13 of 21 tries.

`low` takes the bass along, 1 to 7 dB of it from those twelve pieces with `low` at its end.
So it is not told where the bass lies outside on the other side. Of up to 10 dB too much
sub the line says nothing then, and where sub lacks it asks for the lower part. `lowCut` at
80 moved the bass by less than 1 dB in eleven of the twelve and by 4 dB in the other, so it
is told there as well.

What moves have turned over the whole piece is taken into account. A knob at its end is not
told again. `low` that was turned the other way can go back, so it reaches as much further,
up to 20 dB. Where sub lacks under a `lowCut` over 40, only that brings it back, so the
line says where it has to stand then: an octave lower for each 15 dB that is lacking, and
never under 20. Nine pieces that lacked 5 to 27 dB under one at 80 to 120 were near enough
in sub with that. From 60 down an octave gives back less, and what still lacks then is told
again. Back at 20 a piece would have all the sub again that was too much. What is written
in an effect itself is not in a report, so the line knows nothing of it.

Eight pieces that were too narrow came near enough in two ways. With every part but the
bass and the drums at a `"pan"` of 0.5, by turns to the left and to the right, they were
1.0 to 8.0 dB wider, and with a space at -4 dB on those parts 0.7 to 10.2. For one that is
too wide the line says where a `spread` has to stand. At 0.5 each of ten pieces came out
6 dB narrower. A report does not have the places of one that is on the mix already, so the
line tells them as so many times what they are. At 0.5 times ten pieces came out 6.0 to 7.1
dB narrower.

The line says nothing of what to do about the bass, the mids and the range. A
`parametric-eq` moved the bass by 0.15 to 0.51 of the way in ten pieces and the mids by
0.23 to 0.52 in ten. The level of the part that has most of a band did it by anything
from nothing to 0.87, and the level of a section moved the range by no more than 0.54 of
the way in four. Where the line has nothing to do about what lies outside, the report asks
for no change at its end.

### What is kept of a recording

Twelve numbers: its loudness, its range, how strong its sides are beside the
middle, how far its peak lies over its loudness, its seven bands beside an even
mix that is as loud, and how long it is. Its name, its place and its title are
told in the answer to `make_profile` and kept nowhere, and neither is any of its
sound.

A profile is a file in the folder `profiles` beside the library's index: in
`~/.live-mix`, or in the folder that `LIVE_MIX_HOME` names. The folder that what
is made goes to has nothing of it, since others may read that one. The report
that lies there with a piece is always the one beside an even mix. live-mix
sends none of this anywhere.

### How far they span

A figure lies inside where it is between the lowest and the highest of the
recordings. On both sides of that there is some room, in which it is near
enough, and what is further lies outside. A few recordings are not all that
there are of their kind, so the room is there, and it narrows with each more:
with `n` of them it is the one below times `2 / (n + 1)`. That is all of it
beside one, half of it beside three and a third beside five.

| Figure                                                | Room beside one |
| ----------------------------------------------------- | --------------: |
| Loudness                                              |            3 dB |
| How far the peak lies over it (`peaks over loudness`) |            3 dB |
| Range                                                 |            4 LU |
| Sides beside the middle                               |            6 dB |
| Each of the seven bands beside an even mix            |            6 dB |

They were tried on sixty pieces that the engine made for it: ten kinds, and of
each kind six with other sounds, levels, tempos and loudness.

| Outside in    | Beside the five others of its kind | Beside the six of another kind |
| ------------- | ---------------------------------: | -----------------------------: |
| Nothing       |                           26 of 60 |                      10 of 540 |
| One figure    |                                 19 |                             20 |
| Two           |                                  8 |                             38 |
| Three or more |                                  7 |                            472 |

So one piece in four lies outside of its own kind in two figures or more, most
often in its air and its highs. What lies outside is a place to look at, and no
mistake. With 12 dB of room for a band 52 of the 60 would lie outside in one
figure at most, and only 413 of the 540 in three or more.

One recording that is unlike the others widens the span for all of them: what lies
between it and the others is near enough then. So where a profile of three or more is
made or added to, `make_profile` says which one lies outside the others in the most
figures, if those are four or more and more than any other of them has. It names three
of the figures and has the call that takes the recording out. No report says it again.
This was tried on the same sixty pieces. Of the 420 sets of three to six pieces of one
kind 7 to 14 in 100 got that sentence. Of 3,000 sets for each size with one piece of
another kind among them, 62 to 71 in 100 got it for that piece, and 3 or 4 for a wrong
one.

### What a piece goes by

A piece goes by the profile that `make_music` was last given for it. That is
kept in the folder `beside` next to the profiles. The piece is read beside those
recordings from then on, and so is each version after it, whether it is changed
from that piece, written anew under its title, or put right from a draft.
`profile` names another one, and `"none"` goes back to an even mix. Where that
changed anything the answer says so, with the call that brings the recordings back.
`describe_sounds` says which one a piece goes by. Where it cannot be kept, as on
a full disk, the answer says so. Where it cannot be read, the piece is read beside
an even mix, and the answer says that and what to do. Where that is so of a draft,
what is made of it goes by the same as the version before it, and the answer names
that.

`make_reel` and `keep_verdict` go by the report that was told, so they say so too.
Nobody can tell then whether it said `too_peaky`, `lopsided`, `dark` or `narrow`,
unless the one beside an even mix does as well. What a person says of such a code
takes back what they said of it before. Where there is nothing to take back it
counts for nothing until it is sent again, and the answer says so.

`measure_audio` reads a piece beside what it goes by, all of it or a stretch.
With `profile` it reads it beside that once and keeps nothing, and the answer
says what the piece goes by and how to change it. A file and a sound effect go
by nothing, and can be read beside recordings in the same way.

A stretch, which `from` and `to` cut out, is held against recordings that are whole,
and a stretch of any of those can lie outside them too. So of one the line says that and
where it lies, and nothing else: it has no code, the range is not compared, and nothing is
asked for that would bring it nearer.

A profile is meant by its name whatever its capitals, accents and signs are.
With a name that no profile has, or that of one that cannot be read, nothing is
made, and the piece is kept as a draft, so that only the name has to be sent
again. Where a profile was deleted since, a piece that goes by it is read beside
an even mix, and its report says so, until there is one of that name again.

### As loud, and as dense

The less the peaks of a sound lie over its loudness, the denser it is. A piece
that is asked to be loud gets there through a last limiter, which holds its
peaks down and makes it denser by that, and more than 6 dB of it is told as
`limited`. `too_peaky` says that those 6 dB would not make the piece as dense as
the recordings are. It takes how far the peaks of the piece lie over its
loudness before the limiter, and how far they may: as far as they do in the
finished piece where that is near enough to the recordings, and else as far as
in the least dense of them. In the lines above the piece came out as dense as
they are, and there are 5.8 dB between the two. The limiter can take 3.8 of
them, and 2 are left for the piece itself. All of that is so at the loudness that
is named: the one that was asked for, or the one that the piece came to where it
missed that, as here, where -12 LUFS were asked. A piece that is denser than each
of the recordings is told nothing of this, and neither is one that is near enough
to them where less than half a dB is left for drive.

The limiter takes less than it holds, because loudness goes along with the
peaks. Held down by 6 dB, twelve mixes came out 4.1 to 5.5 dB denser. How much
it is for a piece is worked out from what the limiter did to that very piece.
Where it held the peaks down by 6 to 12 dB, that was within half a dB of what was
measured. Where it held them by less, it was up to 1.3 dB too much, so a little
that is missing can go unsaid there.

Drive and tape bring the peaks nearer to the loudness. The compressor does so
too, and mostly by less. On the mix of ten pieces of the tests it was 1.0 to
3.5 dB, and 0 to 4.2 dB with its preset "Limit", where tape with "Hot glue" did
it by 2.8 to 7.9 dB. On what strikes in them it was 1.3 dB at most, and with
"Glue" no more than 0.4 dB in either place. Here is how far the peaks lie over
the loudness in three of the ten, before the limiter:

| Added to it                                  |  `four` | `harbour` | `bedroom` |
| -------------------------------------------- | ------: | --------: | --------: |
| Nothing                                      | 19.8 dB |   19.2 dB |   19.7 dB |
| `tape`, "Hot glue", on what strikes          |    16.3 |      18.2 |      18.4 |
| `analog-drive`, "Warm glue", on what strikes |    18.0 |      16.7 |      18.3 |
| `compressor`, on what strikes                |    19.7 |      17.9 |      19.3 |
| `compressor`, "Limit", on what strikes       |    19.3 |      18.2 |      19.2 |
| `compressor`, "Glue", on what strikes        |    20.0 |      19.1 |      19.7 |
| `analog-drive`, "Warm glue", on the mix      |     9.3 |       9.9 |       8.2 |
| `tape`, "Hot glue", on the mix               |    12.1 |      13.6 |      11.8 |
| `saturator`, "Warm glue", on the mix         |    15.5 |      15.5 |      15.4 |
| `compressor`, on the mix                     |    16.7 |      16.0 |      16.2 |
| `compressor`, "Limit", on the mix            |    15.8 |      15.2 |      15.5 |
| `compressor`, "Glue", on the mix             |    19.6 |      18.9 |      19.4 |

The text names drive alone, since a tape as it comes hisses on after the last
note: on the mix it made these three 1.5, 4.3 and 5.8 seconds longer. With its
`hiss` at 0, as it is in "Hot glue", it makes them no longer.

Only a piece that was made here has this figure. A file went through a limiter
of its own, and nobody knows what was before it. A piece that an earlier version
made has none either. Nothing is said of these.

### What it does not know

The rooms, what brings a piece nearer and which recording is unlike the others were
measured on pieces that this engine made, and on no recording. A profile of recordings
that have little in common spans nearly everything, and no more is told of that than
the one that stands out. A recording is known again by its figures alone, so a copy
that was changed counts as another one.

Ten recordings of five minutes took a minute, and up to 1.9 GB of memory, on a
computer with four cores that had other work as well. A call waits 40 seconds
and then says how far it is, and the next one waits for the rest. A recording that
such a call added, and that was taken out since, is added again by the same call.
The tests make their recordings themselves, in memory and on a disk, and the tools
were also used on the command line and through `live-mix mcp`. Nobody has listened
to any of it.

## Sounds side by side

Several sounds would do for a part, and which one is right is for an ear to say.
`try_sounds` plays up to six of them through one and the same passage, alone and
then with a few others, one after another in one file:

```json
{
  "sounds": ["felt-piano", "organ: Harmonium", "lib:abcdefghijkl"],
  "as": "chords"
}
```

Before each come as many ticks as its number. The answer has a line for each
number, with what it is and what was measured of it, and it chooses none. Before
those it says [who plays along](#who-plays-along). What the person says of them
goes to [`keep_verdict`](#what-a-person-said) with the numbers: those they like
in `liked`, and in `reject` those they [never want to hear
again](#left-out-of-every-search).

A sound is named as a part of a piece names it, with its preset after it. An
instrument that is named by itself is told with the preset that it comes with.
What `find_sounds` calls a sound by can be sent as it stands. All names are
looked up before anything is rendered, and one that leads nowhere is answered
with what is near it. An effect such as a reverb has no sound of its own, and the
answer says how it is heard on a part.

### One passage for all of them

A passage is a small piece of four bars at 88 beats a minute, eleven seconds
long, and there is one for each role. `as` names the role, and without it the
role of the first sound counts. All of them are one tune over the same chords.
The sound is alone for two bars: it begins softly and goes up to where its
phrase is fullest. In the last two it has two others under it, whose places in
the mix lie 6 LU or more under its own, and it comes home with them. All of it
goes into one small room, at -14 dB.

A hand plays every part, as in a piece that asks for one with `performing`
([performing.md](./performing.md)), and each sound has the hand that it is
played by there. Only the pace is left even, so that one sound comes in at the
same moment as another.

<!-- table: passages -->

| Heard as                              | What it plays                                                                                                                                                             | What is under it                   |
| ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------- |
| `chords`                              | The tune with its chords under it, as two hands play them                                                                                                                 | `string-bass`, `drum-kit: Brushed` |
| `pad`                                 | The chords, each held for a bar                                                                                                                                           | `string-bass`, `drum-kit: Brushed` |
| `drone`                               | A low note that lies on, and others that come over it                                                                                                                     | `string-bass`, `drum-kit: Brushed` |
| `lead`, `voice`                       | The tune                                                                                                                                                                  | `felt-piano`, `string-bass`        |
| `pluck`, `bell`                       | The chords broken up, with the tune at their top, and an octave higher for a bell                                                                                         | `organ`, `string-bass`             |
| `bass`                                | A line of a bass                                                                                                                                                          | `felt-piano`, `drum-kit: Brushed`  |
| `drums`                               | A beat of its low drum, its snare and its hats                                                                                                                            | `felt-piano`, `string-bass`        |
| `kick`, `snare`, `hats`, `percussion` | A figure of that one drum                                                                                                                                                 | `felt-piano`, `string-bass`        |
| `effect`, `texture`                   | A recording from its start, alone for as many bars as it takes, up to three, and once more with the others. A longer one goes on under them. An instrument two long notes | `felt-piano`, `string-bass`        |

From one sound to the next nothing changes but the part that plays it. Only a
recording that is heard as an effect or a texture is alone for as long as it
needs, and not for two bars. The others are rendered once, and they are the same
to the sample under each sound until the whole of its passage is turned up or
down.

Not every sound has the notes of its passage. All of it is moved by the same
number of octaves to where the sound has it, and is one line still. Where the
sound has not so many notes, each phrase is moved by itself, or each chord, or
each note, and so are the phrases where all of it together would lie too low to
be heard, under E0, or clash more with what is under it. A note that the sound
has in no octave is left out. So is one of a chord that lies a semitone from
another there, or that and some octaves. A tune of one note at a time loses none
for that, so a very low or a very high sound can still clash with what is under
it. An instrument that is heard as an effect, a texture or a drum loses none at
all: in place of a note that it has in no octave it plays the nearest one. A
recording whose note nobody knows is struck alike all the way. A kit that has no
snare plays the nearest of its drums. The answer says so of each sound for which
that was done. A sound that has nothing left to play in one of the two halves is
refused, with what it can be heard as.

A loop with a beat is played as it is: at its own tempo and pitch, with nothing
under it, for as many bars, of 1, 2, 4 and so on, as come nearest to eight
seconds. A bar is as long as its file says, where that makes whole bars of the
loop: one of 9/8 is four and a half quarter notes. Else it has as many beats as
make 1, 2, 4 or 8 bars of it: twelve beats are four bars of three, and not three
of four. With `tempo`, with `key` or with both it is fitted to them as a piece
fits it. Then it is alone for the first half and has others under it for the
second: notes under a beat, and a beat under notes. What rings on in its file
after its last beat is not heard. A loop without a beat, such as rain, goes on
through all four bars.

### Who plays along

A person hears the others too. What they say of a bass can be of the one that
plays under every number, and is then no word on the sound. So the answer names
the others, for whoever passes on the names by number:

```
From the middle of each place the bass and the drums play along, the same each time.
```

It says `Later in each place` where a sound is alone for fewer or for more bars
than the two that the others play in, as an effect can be. Where only some of
the sounds have others under them, or not all have the same ones, a sentence
names them by their numbers. Nobody plays along with a loop that is played as it
is. Loops that keep a tempo or a key of their own can have the same others under
them that do not play the same. Then it is not said that they do.

What was [rejected](#left-out-of-every-search) does not play along either.
Another one of its kind has the same notes in its place:

<!-- table: in their place -->

| Plays along         | In its place                  |
| ------------------- | ----------------------------- |
| `string-bass`       | `fm-bass`                     |
| `felt-piano`        | `prepared-piano: Plain piano` |
| `organ`             | `rose-window: Night organ`    |
| `drum-kit: Brushed` | `club-kit: Warm and soft`     |

The answer names that one, since it can be rejected as well:

```
The piano is "prepared-piano: Plain piano" here, since "felt-piano" was rejected.
```

Where both are out nobody plays that part, and the other one goes on alone, as
loud as it was. Three of those in the second column are 1 to 3 dB softer than the
first ones, so that they cover no more of what is tried. How much of its loudness
is left beside them was measured for each of the 42 sounds in the table below. It
was as much as beside the first ones or more, but for `footstep-gravel`: 58% with
the other bass, and 59% with the first. Nobody has listened to them.

### As loud as each other

A louder sound is taken for a better one, so all of a trial are equally loud.
None of them is held down by the limiter that a finished piece goes through,
since a snare whose peaks are held is not that snare any more. So all are as
loud as the one can be whose peaks stand highest over its loudness, with that
peak at -1 dB. One trial for each passage came out at:

| Heard as     | The sounds                                                              | How loud   | How long | Work   |
| ------------ | ----------------------------------------------------------------------- | ---------- | -------- | ------ |
| `chords`     | `felt-piano`, `tine-piano`, `organ`, `choir`, `harp`, `chamber-strings` | -18.8 LUFS | 74 s     | 11.4 s |
| `pad`        | `choir`, `chamber-strings`, `aurora`, `organ`                           | -15.6 LUFS | 48.6 s   | 7.3 s  |
| `drone`      | `tanpura`, `organ`, `sub-bass`                                          | -15.3 LUFS | 36.1 s   | 5.7 s  |
| `lead`       | `flute`, `string-machine: Muted violins`, `shellac-trumpet`             | -13.7 LUFS | 36.1 s   | 7.2 s  |
| `voice`      | `choir`, `flute`                                                        | -13.7 LUFS | 23.9 s   | 5.3 s  |
| `pluck`      | `harp`, `acoustic-guitar: Nylon dusk`, `felt-piano`                     | -17.4 LUFS | 36.1 s   | 8.0 s  |
| `bell`       | `modal-bells`, `mallets: Celesta`, `fm-glass`                           | -14.1 LUFS | 36.1 s   | 6.8 s  |
| `bass`       | `string-bass`, `sub-bass`, `acid-bass`                                  | -17.9 LUFS | 36.1 s   | 6.7 s  |
| `drums`      | `drum-kit`, `club-kit`                                                  | -23.6 LUFS | 23.9 s   | 4.9 s  |
| `kick`       | `drum-kit`, `club-kit`                                                  | -20.9 LUFS | 23.9 s   | 4.9 s  |
| `snare`      | `drum-kit`, `club-kit`                                                  | -22.9 LUFS | 23.9 s   | 5.0 s  |
| `hats`       | `drum-kit`, `club-kit`                                                  | -23.9 LUFS | 23.9 s   | 5.0 s  |
| `percussion` | `drum-kit`, `yarn-marimba`                                              | -17 LUFS   | 23.9 s   | 5.2 s  |
| `effect`     | `door-close`, `whale-song`, `footstep-gravel`                           | -23 LUFS   | 30.6 s   | 11.7 s |
| `texture`    | `rain-light`, `radio-static`                                            | -20.2 LUFS | 23.9 s   | 7.3 s  |

Another program's loudness meter was held to each stretch of these files by
itself. It was within 0.1 dB of what the answer says for every one of them, and
the highest true peak it found was -1.0 dB. The last column is how long the
processors of a computer worked for it. With much else to do at the same time
that computer took between 7 and 17 seconds for each.

Under -24 LUFS, ten less than a piece comes out at that names no loudness, the
answer says that it is soft, and which number is the reason, so that the person
turns it up. None in the table is. A trial of `club-wide-tops` alone as `hats` is,
at -24.4 LUFS: its peaks stand 23.4 dB over its loudness.

### What is said of each

- What was done so that it could be played: notes that were moved, replaced or
  left out, a loop that was fitted, how much of a long one is heard.
- What the report on its own passage found of it, such as that it makes no
  sound, or is hard to hear when the others play.
- How it is spread from low to high for as long as it is alone: the bands that
  lie more than 6 dB over an even mix that is as loud, and highs that lie more
  than 12 dB under one. These are the limits that a report has for a whole
  piece, and a single sound is past one of them more often than not: 31 of the
  42 sounds in the table have little over 4 kHz. So that is no fault of a sound,
  and the figure is for setting one beside another.

One that was [rejected](#left-out-of-every-search) before is played all the
same, since it was named. The answer says so before all else, with its number
and what was said against it.

The file `trial-of-chords@1.json` beside the sound has what was done and found
of each too, and when each number begins and ends, in seconds, under `heard` in
its `document`, and under `instead` who took the place of one that was rejected.
The same call again is answered from there, and nothing is rendered for it,
unless another one plays along by now, or a sound that was made here is
[another one](#where-a-rejection-is-kept) than the one that was heard.

### Left out of every search

What a person never wants to hear again goes to `keep_verdict` in `reject`: by
its number in a trial, by its id, or by its whole name. A name that is only like
one is not taken, because what is rejected is not seen again. The near ones are
told, and one of them can be sent as it is written there:
`lib:abcdefghijkl ("Piano")`. Case makes no difference, nor the space, `_` or
`-` between two words. Any other sign does, the minus before a number too, in a
name and in each folder of a path: `808 C#` is not `808 C`, and `Bass C-1` is
not `Bass C1`. What is written just as it was sent is meant before all else. All
of this goes for a library. What comes with the package is known by the letters
and digits of its name alone, so `Owl!` is `owl` and `FeltPiano` is
`felt-piano`. What was made here is known by the words of its title, whatever
signs stand in or between them: `Bell C#` is `bell-c`, and `BellC` is not. With
such a sign it is a sound of the library that is called just so, where there is
one. Where one is only as like it, nothing is rejected and the answer tells
both. Where a piece has the same title, the sound is meant: `Foggy pier` is
`foggy-pier-2` where the piece was made first. After a number can stand what was
said of that one alone: `"3: sounds like a toy"`. The reason of all the others
is `said`. Many files are called by a number with a zero before it, and `01` is
the sound of the trial that has just this name. Where none has, it is number 1.
A number that is written in another way, such as `"3) like a toy"`, is not
taken, and the answer shows how it is.

| What is sent                                                 | What is rejected                                                                                                              |
| ------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------- |
| A recording, a sound effect, or something that was made here | That one                                                                                                                      |
| An instrument of a person's own library                      | It, and every recording it plays. One that `make_instrument` made goes alone, as its recordings belong to other folders       |
| A preset, or the number of an instrument that has presets    | The preset that was named or heard, and what plays it as it is with effects behind it. The instrument keeps its other presets |
| An instrument of the package, by its id or its name          | It, with all of its presets. One that they heard in `of` goes as they heard it                                                |
| The path of a folder                                         | All that lies in it and in the folders in it                                                                                  |
| With `"whole": "folder"`                                     | The same of the folder that a sound lies in, or of one that is named without its path                                         |
| With `"whole": "series"`                                     | All in that folder whose files have the same name but for their numbers                                                       |
| With `"whole": "instrument"`                                 | The instrument that the preset or the recording belongs to                                                                    |

With `of`, a name is looked for first in what they heard: among the sounds of a
trial, in a piece by the names of its parts and spaces and then among what plays
there, in a sound effect by its layers and in a game by its places. Of a reel
that is the piece it was cut from. "the kick" is `kick` there. The name means
what was heard, as a number does, also where that only plays inside of a sound
effect or in the piece that a game names: an instrument or an effect with the
preset that plays there, and with `"whole": "instrument"` all of it. A sign too
many makes no difference there, nor does the name of a file: `Slow drip!` is the
version that plays there, and `Kick 1.wav` the file of that name that does. The
answer to a part says what it plays:
`"wide" plays dusk with the preset "Wide pulse" there, and that is not offered again`.
Where two sounds of a trial have the name, nothing is rejected, and the answer
has their numbers. `allow` reads a name in the same way.

What is called so and was not in there is rejected as it is without `of`, and
the answer says that it is not in there. By the name of what is made right there
nothing is rejected, since no search offers that: a layer that makes its own
sound, a group of parts or a section. The answer says where their words go.
Where nothing is called so at all, it tells the nearest, and what they heard
comes before all else: "the kit" and "the drums" are answered with the kit that
plays there. Where `of` itself is the name of nothing, it is about that alone.

A name that something made here shares with something of the package means both,
and with a version, as in `owl@1`, only what was made here. One drum of a kit of
the package cannot be rejected by itself, and the answer says what can: the kit
that they heard, where that has such a drum. In a kit of their own a drum is a
recording, and that goes alone. Where they heard kits of both kinds that have such
a drum, nothing is rejected, and the answer names both. An answer writes a series
with a sign for its number, such as `Kick #`, and it is meant by that too, with
the path of its folder before it or with `whole`. Only a sound that is called just
that comes first, and a folder that has just that path. Of a sound that lies in
several folders `whole` means the one that its path names, and by its name, its id
or a number the first of them. The answer says which. Where `whole` can mean
nothing of one of the names, nothing is rejected, and the answer has the two calls
to send in place of the one. Nor is anything rejected where a sound that is in
`liked` would go with it. Then `allow` in the same call keeps that sound, also by
the name that all of it has. This rejects dusk but for the preset that they heard:

```json
{ "of": "night-walk@1", "reject": ["dusk"], "whole": "instrument", "allow": ["dusk"] }
```

Sent by itself later, `"allow": ["dusk"]` brings back all of dusk, also where the
part that they heard has that name.

What comes into a rejected folder or series later is rejected too. `allow`
offers again what it names, and no more. A sound that was rejected with its
folder comes back alone, and the rest of the folder stays out until the folder
is named itself. So one call can reject a folder but for one sound in it:

```json
{ "of": "trial-of-keys@1", "reject": ["1"], "whole": "folder", "allow": ["3"] }
```

That sound is an exception until the folder itself is offered again, until the
sound is rejected by itself, or until something that it goes with is rejected by
a call that does not allow it: the folder once more, one over it, or an
instrument that plays the sound. The answer says then what that ends and what to
send to keep it, and no answer goes on telling it as offered. The answer to
`allow` says what is offered again, and what still keeps some of it out where
more than one rejection is of it. A file can be called just as the id of what
comes with the package, such as `owl`. By that name the one of the package comes
back, and the answer gives the ids of those in the library that stay out. Where a
name in `allow` is that of nothing that was rejected, it tells the nearest that
are, and those too that went with a folder, a series or an instrument.
`keep_verdict` with nothing in it [lists all that was rejected](#what-comes-of-it).

What they said against a sound in a trial, with its number in `wrong`, is no
rejection and is not lifted with one. Where it stands, the answer to `allow` says
so, with the call that takes its place once they like that sound.

From then on a search leaves it out, and says how many were left out, why in the
person's own words, and what to send to have them again:

```
12 were left out, because they were rejected: the folder "Old Piano" ("tinny, like a toy"). keep_verdict {"allow":["/home/me/Pianos/Old Piano"]} offers them again.
```

A model can turn a sound of a library down too, with
[`label_sound`](./sound-library.md#putting-it-right). That is left out as
well, but it is not the word of the person, and nothing here tells it as theirs.
Wherever it is told it says `(a model said "it hums")`, and the call beside it is
the one that takes a label back.

The same holds wherever a sound is asked for in words: in a part of a piece, in
a layer of a sound effect and in a trial. What was rejected is passed over, the
next nearest is played, and the answer says what it would have been:

```
"piano" would be lib:abcdefghijkl "Piano", which was rejected with the folder "Old Piano" ("tinny, like a toy"): keep_verdict {"allow":["lib:abcdefghijkl"]} offers it again. The next nearest was taken: lib:mnopqrstuvwx ("Upright Piano")
```

The word for a kind of sound and no more, such as `piano`, is taken for words
where the sound of the library that is called just that was rejected. Of several
sounds that have the name that is sent, one that was not rejected is played, and
that is the one that `reject` means by it. Where nothing else is near, nothing
is made, and the answer says what was passed over. Where a name has a letter
wrong, no sound and no effect that was rejected, at once or take by take, is told
as near to it, but by `keep_verdict` and `label_sound`, which can take that back.

What only lies beside something that was rejected, in its folder, in its series
or among the presets of its instrument, is still offered, after what is as good
and lies elsewhere.

So is the preset that a rejected sound is made of, since they did not hear that
by itself. `drum-felt-small-room` is the preset `Felt kit` of `drum-kit` with a
little room behind it, and no more. The answer to `reject` says that this is
still offered and what turns it down too. Where it is an instrument as it comes
and none of its presets, such as `club-kit`, `"whole": "instrument"` takes it
along. Whoever finds, describes, hears or plays the preset later is told what they
said of it with those effects:

```
They turned down the same as parts.drums.sound with effects behind it: drum-felt-small-room "Felt kit small room" ("too dull").
```

Where the sound has one or two settings of its own, which mostly are its level
or its width, it is called nearly the same. One with more of them, with notes of
its own or with a second instrument is another sound, and nothing is said of its
preset.

An instrument of a person's own is left out as well where every recording in it
is, whatever those went with: another instrument that plays them, a folder, or
each by itself. The answer counts it by its own name, and `allow` brings it back
alone. One that `make_instrument` made is offered from then on with each change
to it, until they turn that down, and what it was made of before is not told as
rejected again. Where only some of its recordings are out it is offered, and a
search says how many. `allow` offers those again too, whatever was allowed of
them before, and the rest of what they went with stays out. Only a recording
that was rejected by itself does not come back with it, nor a series that has
nothing but some of its recordings: the answer says what brings these back. A
sound that was made here is offered too for as long as one of its takes is left,
whether each of the others was rejected or all of it but for that one, and its
line in a search ends with `2 of its 3 takes were rejected`. The same goes for
what comes with the package and has an instrument in it. With all of `mallets`
out, `ui-cancel` is out as well, since nothing else plays in it, and
`ui-confirm` is offered and says what it has of that, until `allow` names it.

An instrument can be cut out of a longer recording. To the library each stretch
that it plays is a sound of its own, and these go with the recording, whether
that was rejected by itself or with its folder, its series or an instrument. An
answer names the recording then, and not each of them. A stretch that is
rejected by itself leaves the recording and its other stretches on offer. So
does an instrument that is rejected: it takes along what it plays, and not all
of the recording.

What is named by its id or its whole name is played, whatever was said of it: as
the sound of a part, in a trial, as a layer of a sound effect, as a recording of
an instrument that is made, in the bank of a game, as the recipe or the version
that a new one begins from, as what a reel is cut out of, and as an effect
behind any of these. The answer says so before all else and each time, with the
place where each stands:

```
They asked never to hear this again, and it is played all the same:
- parts.keys.sound: felt-piano with the preset "Bare" was rejected ("it clacks")
Take another in its place. Only if they say that it may come back does keep_verdict {"allow":["felt-piano: Bare"]} offer it again.
```

Of what a model turned down it says that the person did not.

A sound that is offered can have something in it that they turned down: one of
several takes of what was made here, a recording that an instrument of their own
plays, or an instrument that plays in a sound effect of the package or beside
the one of a preset. It is played in its turn, and told of after all that was
rejected itself, with the takes that are left:

```
Something that was rejected is in what is played here:
- parts.hit.sound: door@1 plays door@1-2 too, which was rejected ("that one squeaks"); door@1-1 and door@1-3 are left
Take one that is left by its name, such as "door@1-1", or another sound.
```

Where there are many, a few are named and the others counted. A recording that
went with one instrument is told of wherever another one plays it.

A few presets are written just as the id of a sound that begins from them, and a
piece that asks for `aurora: Wide strings` plays `aurora-wide-strings`. Where
that preset was rejected, the answer says that what plays begins from it.

`sound_folders` goes on counting all there is. What lies in one folder is told
without what was rejected, and that is named with how it is offered again.
`describe_sounds` goes on telling all of what it is asked for. Both say of a
folder and of a sound that it was rejected and why, of a folder how many of its
sounds were, and of a sound which of its takes, its recordings or its presets.
No search names what went with a folder, a series or an instrument. Asked for one
folder with `in`, `sound_folders` does, so that one of these can be had back by
its name, also where something of the package has that too. The call that it gives
has the id of one whose name is that of another that is out as well:

```
Rejected, by name. keep_verdict {"allow":["Piano C2"]} offers one of them alone:
- piano (6): "Piano C2", "Piano C3", "Piano E2", "Piano E3", "Piano G#2" and "Piano G#3"
- instrument (1): "Piano"
```

`fetch_sounds` says it of a sound that it has just brought, which is out with the
folder that it was put into, and it and `add_sounds` say it of a folder that was
just read. With nothing rejected every search answers as it did
before.

What was made before is not looked into again. A piece that a game takes by its
name, and a sound effect with a layer that was rejected since, are played with
no word of that. A change to such a piece or sound effect says it, and so does a
reel of one, since all of its document is read then.

### Where a rejection is kept

Each is a file of its own in the folder `rejections` beside the library's index:
in `~/.live-mix`, or in the folder that `LIVE_MIX_HOME` names. It has what is
rejected, what the person said, what they heard it in, when, and what of it is
offered all the same. The same thing rejected again is the same file with the
later reason, and the answer says what that takes the place of: the reason
before, and what they had heard it in. Said again without a reason, the first
one stays, with what it was said of. live-mix sends none of it anywhere. A host
of your own keeps them in memory for as long as it runs, once it is given
[`records`](./headless.md#the-tools-as-functions). Without that it keeps no
rejection, and says so. Calls that are sent at once are kept one after another,
also by two programs, so none of them undoes another.

One whose file cannot be read does not count, and nothing stops for that.
Whatever searches, makes, tries or describes a sound says before all it tells of
sounds that what was turned down may come up again, which file it is and what to
do ([more](./headless.md#what-is-kept-and-where)). The answer to what they chose
in a trial does as well. What is offered again meanwhile can be left out once
more as soon as its file can be read. Where that is so the answer says it, with
that file and with what to send then.

That of a sound or an instrument of a library stands beside it in the library as
well, where `find_sounds` tells of it, and `sound_folders` for the folder that
it lies in. It counts there whether or not its file can be read, and no answer
says otherwise. So `label_sound` with `rejected` is the same no, and is left out
by every search too. For a folder, and for what comes with the package or was
made here, it answers with the call of `keep_verdict` that keeps one. `allow`
takes either back. So does `label_sound` with `"rejected": null`, and with
`"person": true` where a person had said it, as they have in all that
`keep_verdict` was told: no word of a model stands over theirs. Where they turn
down without a word what a model had labelled, the reason of the model does not
become theirs. What they allowed by its own name no model turns down, and no
recording of an instrument that they allowed so: the answer of `label_sound`
says that it stays on offer. Nor does it go with an instrument that plays it, or
the same recordings, where `label_sound` turns that down, for them or for a
model, and the answer names it. It is the same with what had been turned down by
itself and can be used since, by whichever of the two calls that was said. What
was allowed out of a folder is as all else in it once the whole of that is
offered again. The library has the first 200 letters of a long reason, and here
all of it is kept and told.

Where the library cannot be written to, since a newer live-mix wrote it, what
the person said is kept all the same and counts. The answer says then that the
library was not told, and that the call is to be sent again once it can be.

A recording goes by what is in it and not by where it lies, whether a library
has it or not. So a file that was rejected in a trial stays rejected under
another path, and once its folder is added to the library. Another recording that
is put in its place was not rejected.

A series goes by the names of its files, and not by what a label calls a sound.
So one of `Kick #` stays out under any other name that it is given, and nothing
goes with the series for a name that a label gave it. An instrument, and a sound
that is a stretch of a longer file, have no name of a file and go by what they are
called. So does all of a series that an earlier live-mix kept, where no file in
the folder has its name. A stretch goes with the series of its file besides.

What was made here goes by what it was made from, and not by its name alone. Each
folder numbers for itself what is made in it, and the next sound of a title gets the
number of one that was thrown away. So where `door@1` was rejected in one folder, the
`door@1` of another is still offered, and so is the next one in the same folder that
gets that name. The same recipe made again is the one that was rejected, whatever number
it got. It is told and allowed by the name that it has there, and its takes are as well. A
version of which every take was rejected, one by one, is left out as a whole. By its number
in a trial the sound that they heard is meant, whatever has its name by now. `allow`
takes back the one that has the name here. Where that was not rejected and another one
of its name was, it takes nothing back and says so, and where nothing here has the
name, it takes back all that had it. A rejection that an earlier live-mix kept, and a
number in a trial that one made, do not know what the sound was made from. They count
for every sound of that name, as they did, until it is allowed, or rejected again. From
then on it is that one alone which is rejected, and the answer says so.

A folder goes by the one that was named to the library and the way from there. So of
two packs that each have a folder `Kicks` one can be rejected and the other not. A
sound that lies in both is still offered from the other. It stays rejected where the
folder over the one that was named, or one in it, is named in the place of that. For
as long as it is where it was, all that is put into it is out too.

It stays rejected as well wherever it goes on the disk, and whatever it is called
there: at another place in the folder that was named, in another one that was, or in
one that is named to the library later, also where the old one was taken out before.
It is known again by what lay in it. Up to 32 of those sounds are kept with the
rejection, some of each folder in it as far as they go round, each with the way to it
and with how many it stands for. A folder that is called as the rejected one was is
taken for it where most of what is left of that lies together, or half of it, and where
most of all that lies there is of it. One with another name must have nearly all that
was in it, or at least half of that and hardly anything else, and what lay together in
it must lie together there still. Where two such folders lie in one another it is the
one with more of it and less of anything else. So a pack that is put among all their
music stays out, and nothing else goes with it.

The library sees that a folder was moved once the one that it was in is named again, or
is taken out. Until then the rejected one is where it was, and is on offer at its new
place. Where something was put into it or thrown away as well, and it has another name
there, name the folder that it was in before the new one. The other way round it is taken
for a copy, and stays on offer.

For as long as something of it is at its place, that is where it is. What was taken out
of it is on offer where it lies now, also once the rest is thrown away. A sound that
lies in a folder of their own as well says nothing of where the rejected one is, unless
nearly all of it has such a copy. So the few that they put aside for themselves stay on
offer when the pack is taken out of the library, and a copy of the whole pack does not.

What is poured out among as many other sounds as it has itself, or more, is no
folder any more and is offered again. So is one that is parted in two halves, and
one whose files are put right into the folder over it. An earlier live-mix did not
keep how many there were. Where it kept eight of them, the folder must have its old
name, or lie in one that the library itself knows again at its new place.

Where nobody can look at the place that it had before, since that was taken out of the
library or is on a disk that is away, that place is kept with it too. A copy that
still lies there is out as well, once that is named again. One that was moved from
there in the meantime is not known again. What is put in the place of a folder that was
moved is out until that one is found where it lies now, and on offer from then on. Where
one folder of a rejected pack is named to the library by itself, or goes elsewhere under
its own name while nobody sees the rest, it is out too, unless it has a single sound in
it. What they allow of it is allowed of that alone: the rest of the pack stays out, once
it comes in sight again. What went elsewhere is on offer from then on, as all is that was
taken out of the pack.

The same folder can lie in two places. Each of the two is rejected by itself, and
allowed by itself. Where they allow one of them, that one stays on offer and the other
one stays out, wherever either goes. While the one that they allowed is out of sight and
the other one is not where it was, nobody can tell which of the two a folder with the
same sounds is. It is on offer until the one that they allowed is in sight again. One
that gets the very name of the one that they allowed is taken for that. What they reject
last counts: the one that they had allowed is out from then on, also where it was moved
since.

What they allowed in it is known again by its own sounds, and counts for nothing
where the rest is looked for. So the one good folder of a rejected pack stays on
offer where only that is kept, or it and the folder around it, and the rest stays
out wherever that goes. Whenever a folder is named to the library or taken out of
it, each rejection is brought up to date with where its folder lies then and what is
in it. So it is known again after the next change as well. Where that cannot be
written, the answer says so and why, since what was rejected there may be offered
again then.

An instrument that was not made here goes by the recordings that it plays, and one
with a file of its own, such as an `.sfz`, by its name and the kind of that file as
well. It stays rejected when one more recording comes into its folder, or when its
file is changed, for as long as one such instrument plays more than half of those it
had. Its id changes with them. Where none does any more, what it played stays rejected
all the same. So what `label_sound` says against one is kept here as well, as the word
of whoever said it. And what takes a no back takes away all that was kept of it, also
under an id that it had before.

### What it does not know

One person has listened to one trial, through a passage that this one has taken
the place of, and nobody to a trial through this one. Whether eleven seconds are
enough to choose by, whether the tune suits each kind of sound, and whether 6 LU
leave it enough room is not known. Equally loud is what a meter says over all of
a passage. A drum that is struck a few times and a pad that is held can be as
loud as each other there and not seem so to an ear.

Whether two sounds are one to an ear is not known either. 155 of the 1,909
sounds of the bank that are built on an instrument of the package play one of
its presets with no setting changed, and go with that preset. 463 more change
nothing but how loud it is. They count as other sounds and are still offered.

The tests make their recordings themselves, in memory, and use sounds that come
with the package. The tools were also used through `live-mix mcp`, from an empty
folder, with a library of 29 recordings that were made for it.

A search of a library of 50,000 made-up entries took 0.12 to 0.50 seconds of a
processor's time with nothing rejected, and 0.19 to 0.66 with 75 rejections. A
piece with one part that asks for its sound in words took 0.4 to 0.6, and 0.9 to
1.2 with them.

## What a person said

What a person says of something that was made is kept beside what the report
said of that very version. `keep_verdict` takes all of it in one call:

```json
{
  "of": "harbour-at-six@1",
  "said": "nice, but the claps come late, and where did the bass go",
  "liked": ["the groove"],
  "wrong": ["timing: late claps", "hidden_part: bass"],
  "fine": ["narrow"]
}
```

`said` has their own words, whole and in their language, and the lists have
what can be counted of them. `of` is the version they heard, by its name or by
the place of its file, as an answer gives both. A name without its number will do
where there is only one version. Where there are more, where a sound and a piece
both have that title, or where the one that is named is not there, the answer
names those that are, and nothing is kept: words beside another version than the
one they were said of are worse than none. "The foggy one" is no name either,
and is answered with what has a word of it in its title. Nothing is kept of any
other file either, a copy of one that was made here among them. The same goes for
the rest of a call. It is read whole, and where a part of it is wrong nothing of
it is kept and all that is wrong is told at once. An entry of `liked` or `wrong`
with no letter and no digit in it, such as `"?!"`, says nothing of anything and
is wrong in that way.

What each thing in the lists comes to depends on what the report said:

| What is sent                                     | Where the report said it | Where it did not                       |
| ------------------------------------------------ | ------------------------ | -------------------------------------- |
| A code in `wrong`, or a place of a reel in `yes` | heard: it was right      | it missed that                         |
| A code in `fine`, or a place of a reel in `no`   | not heard                | no answer, though it takes back a miss |
| Other words in `wrong`                           | nobody can tell          | a complaint                            |

What they liked is kept and is no answer to the report, and neither is what they
said nothing of.

A code is read as a report writes it, `hidden_part`, or as words, "hidden part".
As words it has to stand alone or have a sign behind it: "dry" is a code, and
"dry vocals" is not. An entry has one code. One with several is turned down, and
of one that goes on with something else, "dry, and the claps come late" or
"dry: it hurts and the claps come late", the code alone is counted and the answer
says so. Where a part or a section is called like a code, "clean: too loud" is
about that part. The codes of the remarks stand over them in a report, so that an
answer can name them. Words without a code are answered with all the codes that a
report on such a thing can have. Sent again with one of those in front, they
stand under that code alone.

The names behind a code say whom and where it is of. This is an answer for each of
the two parts, in that section and in no other:
`hidden_part: bass and claps in the bridge`. Where more is said of the second one,
"the bass and the claps come late", that can be something else. So the bass alone
is counted, and the answer says so. An entry is of whoever is named first, and in the
same way where. Where the report says it only of somebody who is named later, as in
"the claps are buried under the bass", nothing is kept, and the answer asks which one
they mean, with a call for each. An entry with several parts in several sections,
`hidden_part: the claps in the chorus and the bass in the verse`, is turned down too,
and the answer asks for one for each. Under a code that nothing looks for, such as
`timing`, each of the two is kept with its own section. Where the second one has words
of its own, "the claps come late in the chorus, the bass drags in the verse", it goes
in an entry of its own. One word behind its section is enough for that: "the claps come
late in the chorus and the bass in the verse again". Sent as one, either of these is of
the claps alone, as the answer says: a complaint is on both sections, and `fine` on the
first. What is said behind both, "the claps in the chorus and the bass in the verse come
late", is of each. A section that stands alone in front, "the verse and the claps in the
chorus", is all of that section. "The claps, not the bass" is one for the claps.
"Everything but the bass" is not on the bass, and in `fine` it takes nothing back. "The
bass in verse 1 and 2" is one for each of those two. A section that is called "A" or "2"
is meant by "A has no bass" and by "the bass in 2", and not by "A lot of it" or by "2
dB". So "the lead 2 dB too low" is of the lead, also where another part is called "lead
2". Where a part and a section are both called "hook", it is the section behind another
part and an "in", "the bass in the hook", and the part everywhere else. A code alone is
one for every part and every section that the report said it of. Where a report says
that a part is covered `with "flute" along`, it says it of the flute too. A person can
hear something in the verse and not in the chorus: both are kept, and the report was
right, since one place is enough. If it spoke of the chorus alone, it missed the verse.
Of a rehearsal the names are those of the sounds, the lines and the music that it was
asked for, and any other that its report has: `never_heard: night train`.

A sound can have several variations, and its report is on the first, with what
is wrong with the others and how loud each of them is. What is said of
`footstep@1-3` is held against a report on the third, which is measured for that,
and leaves what was said of the second. `fine` on the third leaves what was said of
all of them as well. The answer says that this still stands, with the call that takes
it off them all, for as long as the sound is there. The answers to a reel
that was cut from the third are on the third in the same way, and so are the words
that come with them.

What a report says of the balance is said of bands, and an entry can name one:
`lopsided: too much bass`. Where the report tells of other bands it did not say
that. It counts as missed then, and the answer says of which bands the report
speaks. Where an entry names none, it is on all that the report tells of. A part
that is called like a band is the band there, since the balance is that of the
whole. One that is named beside a band is where they hear it, and is not
counted: `lopsided: the pad has too much bass` is one for the bass.

### What takes a word back

What they say later takes the place of what they said before on the same thing,
and of no more than that. So a bass that is fine in the chorus is still gone in
the verse. A complaint on two parts stands until both are fine, and is told in all
of its words until then. In `fine`, the very words of an entry take it off, with its
code or without. That is all of its words: "the chorus" is none on
`hidden_part: the bass in the chorus`. A code alone takes off everything that was
said under it before, what the report had missed as well. What they called wrong by a
code alone goes once each part is fine that they had named under that code another time.
The answer says what was taken back. Where an entry in `fine` takes nothing back and is
no answer to the report either, it says what still stands. A complaint that nothing
looks for is also taken back by its very words in `liked`. What is said again after that
counts again.

Few people say it in the same words again. "the piano is too loud" takes off
`loud: the piano is too loud`, whose front is no code of a report, and so does "piano is
too loud", as long as one complaint alone has these words. An entry in the very words of
something that they had called wrong is on that alone, whichever version they said it of,
also where it stands no more. Behind a code that a report looks for it goes by whom it
names: `hidden_part: the kick` is the code alone where no part has or had that name.
Where an entry in `fine` has other words and takes nothing back, the answer does not
guess. It names what the entry can mean, each with the call that takes it off: what was
said under the same code, or what has a word in common with it, and where nothing has the
newest that stand. Three are named and the others are counted. Whoever heard the person
sends the one they mean.
What was last said of a version made later than the one they speak of is named apart,
since the call for that is a word on the piece as a whole. What the same message says of
such a version, or of one that only the number in its title tells from this, is not named:
they tell the two apart themselves.

Of two words on one matter in two versions of a piece the one on the version that was
made later counts, whichever of them was said first. `fine` takes off what was said of
that version and of those before it, and leaves what stands on a later one. So "in the
first one the bass was fine" is no word on the second, and a yes to an old reel of the
first brings back nothing that they called fine in the second. The answer says so, with
the call for the newest version that is here, which goes as well where they mean the
piece as a whole. It does not where the same message speaks of that later one too, or
of one made after it, since that tells them apart. Whoever makes the next version is told
what stands, and with it in which older one they called it fine.

That something is fine by now is a word on what they hear now. So every call that is
offered for it has the newest version in `of`, and of `Slow tide` and `Slow tide 2` the
newest of the one that was kept last. It takes off that one complaint and no other, and
is no answer to what the report on that version says of somebody else: a yes to a place
that asked about the bass goes with `hidden_part: bass`, and not with the code alone.
Where some of their words for it name nobody, as `hidden_part: you can't hear it`, it goes
with the code alone, as long as that report says it of nobody else. Where they named nobody
at all, or somebody who is not in that version, the code alone can be all that takes it
off. The call says then whom that report says it of: `which is a no to its report on
"strings" as well`.

Sent of the version that they called wrong, it is an answer to the report on that one,
and says that they never heard it there. It is kept all the same, since it is their word.
The answer says then what it turned round, with a call for each of their first words that
puts it right again, and the one for the newest version to be sent after that. A yes to a
place is sent to that reel again. Where the reel was thrown away, or was a blind one that
was told, it is a word on the version that it was cut from:
`{"of":"tide@1","wrong":["hidden_part: bass"]}`.

That something is fine in one piece says nothing of another one that they called it
wrong in. There it stands until they say so of that one: whoever makes it again is told,
and `{}` names it as `of rainy-window alone`. But no other piece is held to it any more
where the word is plainly meant of more than what they heard. It is so in the very same
words, by the code alone, and by the code of what a report looks for with a part of the
same kind. The answer says both. What they call wrong in a third piece after that begins
anew.

What is made `from` an older version begins with all that this one has. So whoever makes
that is told what they called wrong in it and in those before it, also where they called
it fine in a later one, whose name stands beside it: `in tide@2 they called it fine`.
What they liked in the older one is to be kept there, whatever they said of a later one.
That goes on for all that is made of it afterwards: a word on a version that [this one is
not made from](#what-is-told-of-it-afterwards) takes nothing off. What they liked in such
a version comes behind the rest and says so, since it may have to be brought over.

A number does not always tell which of two was made later. A version that is thrown away
gives up its number, and the next one gets it. What is there by now was made after that
one where it has the same number or a higher one, and of a lower one nobody knows. Nor
does anybody of two numbers in a title, since "Etude 1" can be made again once "Etude 4"
is there. Then the word that was said later counts.

### Which one it is of

What they say is of the very thing that they heard, and a name does not say which that
is. What is made gets its name in the folder that it is kept in, and what a person says
is kept for them, in one place for all their folders. So a piece in another folder can
have the title of this one, and a sound in this folder can have it too.

A verdict has the mark of the folder that it was said in: twelve signs that tell it from
any other and do not say where it is. What was said in this folder is of the piece here,
also where the version that they heard was thrown away, and where the next one has its
number by now.

A folder that has another name or another place by now has another mark, and so has a
copy of it. It is known by what lies in it. Where one of the versions that they spoke of
there is here as they heard it, all that they said there of that title is of what is
here. So a piece that was copied with its files is one piece in both places. What they
say of it from then on has the marks that its folder had before as well. By those it
stays one piece also once these versions are thrown away. Whoever works in any other
folder is told of one piece too, and of nothing that they took back since.

Where its versions were thrown away before they spoke of it again, it is known by
something else that they heard in that folder and that came along, as long as this
folder has come to their numbers and nothing else has them now. Where nothing of all
that they heard there is left, nobody can tell it from a piece in another folder, and
what they said before is told as of one.

What was kept before there was a mark goes by what they heard. Where that is not here
any more, what else they said of that very version can say which folder it is in. Where
nothing does, its number decides. One that this folder has come to, and that nothing has
now, is taken for a version that was thrown away here. One that something else has by
now, or a higher one, is taken for a version in another folder. If they spoke of that
title in one other folder alone, it is taken for a version in that one, unless something
else has its number there too.

A finished file lies in none of these folders, and a reel that was cut from it does.
What they said at one is of the folder that has that very reel, which is known by its
places and by the file.

Whoever makes a piece is told first what was said of it in this folder. What was said of
a piece of its title in another folder comes next, under a heading that says so: it can
be the same one, begun again or moved to another place, and it can be another one. What
is named and is of another folder has that behind its name, wherever it is told. Of a
trial that is not here that is said only where a mark says so, since it can have been
thrown away. A word that something is fine takes off what was said of the piece that it
is on. What was said of the one in the other folder goes with it only where it would for
a piece of any other title: in the very same words, by the code alone, or by the code of
what a report looks for with a part of the same kind and no place.

What was said of a sound, or of the rehearsal of a game, is of things of that kind
alone. Nobody who makes a piece is told it, it bears out nothing that was said of a
piece, and it takes nothing of that back. That is so too where the one was thrown away
and its name went to the other.

### Where it is kept

What is said in one call is a file of its own, in the folder `verdicts` beside
the library's index: in `~/.live-mix`, or in the folder that `LIVE_MIX_HOME`
names. Nothing that is said later changes it. The file is not kept beside what was
made, since that folder can be one that others read, and live-mix sends none of it
anywhere. What turns a call down leaves out what a person said, and so does an
error. It tells back only what is to be put right, such as a name that nothing has,
or a code that is written wrong.

A call that comes again within 20 seconds and says the same of the same thing is
that one call, since a program sends one again where its answer was lost. It is
kept once, and has the answer of the first, also where both come in one moment, to
one program or to two that share a home. Only of a sound that it allows the second
one says that it is not rejected, since it was allowed by then. Where more was said
of any version of that thing in between, it is said again and counts again.

The file has their words, what was counted of them, the mark of
[the folder](#which-one-it-is-of), those that it had before as far as that is known, and
a copy of what the report said: each problem and remark with its times, what was
measured and what was wanted, the figures of the whole, the bands that `lopsided` named,
where each section begins, the profile it was read beside and the version of live-mix
that made it. An answer to a reel of a sound in several variations has the one that it
was cut from, and is of the sound that this is one of. One to a reel of a file has the
place that the file had, as the reel has it, and what tells it from another file at that
place. So it still counts when the piece or the sound was thrown away, and a limit can
be looked at again with the figures that were held against it. What a report said is
what was told of the piece, which can be something else beside recordings than beside an
even mix. A host without a disk keeps them in memory, for as long as it runs. One that
keeps no records says that nothing was kept. What cannot be read of what they said does
not count, and a report, a reel and `keep_verdict` say so in a line, with the file and
what to do ([more](./headless.md#what-is-kept-and-where)). What they say meanwhile comes
after all of it, also once that can be read again.

### What is told of it afterwards

A report on something that was spoken of ends with that, whichever tool tells it:
when they heard it, their words, what was wrong, what they liked and what was
fine. That has 320 characters at most, so what is long is cut there. Of a list
that has no room it names the first few and counts the others, and what was wrong
goes before the rest. It does not say then that nobody has heard it, and asks
nobody to listen. Where they answered no more than a reel of it, it says that they
heard places of it, and of a sound in several variations a report on the one that the
reel was cut from says so. A new version is heard by nobody yet, whatever was said of
the one before.

What they said no to is told all the same, and as long as [that no
holds](#the-seconds-in-doubt) the report says so behind it: `(the person said of
slow-lamp@7 that this is fine)`. Of one variation of a sound that has the name of that one,
`ember@2-3`. Where the one they heard was thrown away and this one has its number by now, the
name is `slow-lamp@7 (thrown away since)`. That comes after all else of its kind. A problem
that is fine by them needs no answer, so no change is told for it.

A thing is fine by them where they said no to all that it is of: to each of its times,
to each section and each part that it names, and to each note and each band. Until then
the report says of which of these they did, `that this is fine, here at 0:43 (bar 17)` or
`that this is fine in sub`, and the thing keeps its place and what to do about it. The
time behind `here` is that of the piece in hand: in the version they spoke of the same can
have come at another. A report keeps three times of a thing and no two in one bar, and no
reel asks about more. So what is heard in four sections stays open in one of them until its
code comes in `fine`, and so does a second wrong note in one bar where another part plays
it, or `one_bar` where a part comes in after its three times. `loudness_missed` is of the
whole piece and names no section, so there a no to each of its times is enough.

What they heard is told first, as long as [their yes holds](#the-seconds-in-doubt). The
report says behind it where they heard it, `(the person heard this in slow-lamp@7, here at
0:27 (bar 9))`, and names no place where they called all of it wrong. That is a yes to a
place of a reel that is not blind, or a word in `wrong` that begins with its code. A yes to
one place and a no to another stand there together: `(the person heard this in slow-lamp@7,
here at 0:27 (bar 9), and said of slow-lamp@10 that it is fine, here at 0:13 (bar 5))`. A
remark that they heard comes before the others, however seldom they hear what is said by
that code. The first line names it ahead of what is [heard at once](#what-is-heard-at-once),
and the last one asks for an answer to it, whether that was meant or not. Problems keep their
order. What is told by its name alone has one version behind it and no place. So has all that
they heard in a report that would pass 3,800 characters with every place in it and stays
under that without them. There `and some of it is fine` stands for the noes, and what is only
fine at some of its times has those without their bars. A report that is longer than that
without the places as well has every one.

A piece that is only checked is told the same of what its notes show by then, as the
version that is made of it will be, and so is whoever waits while it is made. The two can
differ where a render finds something in more places or in fewer than the notes show, or
beside another note. The report on a stretch says nothing of all this.

With `of` and nothing else the tool tells everything that was said of that one,
the newest first: each time by itself, with its date and their words whole, and
then what there still is to send. An answer by number has what the place asked about and
when that is in the piece: `Yes at: 1 (low_thirds of "keys" at 0:22, B, bar 7)`. A place
of a blind reel has what it was, once each of them has an answer. A version that was
thrown away, or a reel, has what they said of it told by its name as well. Where another
one has that number by now, it stands below what they said of the one that is here. What
they heard in another folder is told by its name too, below a line that says that it is
not in this one. Where they said nothing of a name, the answer says so.

With the name of a piece and no version, `{"of":"rainy-window"}`, it tells what they
said of every version, each time with the one it is of, and what they answered to a
reel in its place among that. What they called wrong in the piece and stand by comes
first, as whoever makes its next version is told it. What they said yes to in a reel has
its place there, since the same can be fine in another bar: `low_thirds of keys, last
said of rainy-window@8 in a reel, at 0:22 (B, bar 7)`. Of several places in that version
two are named and the others are counted. All of it has some 4,000
characters. Words longer than 200 are cut there, and what has no room is counted with
the versions it is of, each of which tells its own whole. That is so with one version
alone as well, and where every one of them was thrown away or is in another folder. A
version of which they said nothing yet says so and leads to the same. So do the names of
a sound, of a trial and of the reels of something. Where they say anything beside such a
name it is refused as long as it can mean several: it has to be known which one they
heard.

What they called wrong in a version may be mended in one that was made of it and that
nobody has heard. So each line says how many of those there are, `last said of
rainy-window@8, 2 renders since`. Not every version is made of the one before it:
somebody goes back to an older one, or makes two of the same. So what is counted is what
lies on the way from the version that they spoke of to the one that the next is made
from, with that one itself. The way goes by what each was changed from, or its draft
begun from, and one that was written whole counts as made of the version before it. From
a version that was thrown away the way goes on by the numbers.

Where the one that they spoke of is not on the way, the line has `which this one is not
made from` in the place of a number: what was changed after that one is not in this one.
Such a line comes behind all that is on the way. Where they had said the same of a
version that is on it, this one has it from there, and both are named: `last said of
rainy-window@9, which this one is not made from, and before that of rainy-window@8, 2
renders since`. Where the one that they spoke of was thrown away, another one can have
its number by now and say what it was made from. If that is not the one they heard, the
line has `(thrown away since)` behind the name as well, and counts nothing. The same
stands behind a later one that they were silent on, `not said again of rainy-window@9
(thrown away since)`, and behind any that they liked something in. The very answer that
gives the number to the next one says so too, whatever that is made from.

A version that is only looked at, by its name in `make_music` with no change or in
`measure_audio`, has what they called wrong in that piece and stand by told before
its report, but for what the last line of the report names. What that line only
counts, as `and 2 more`, is told above it. As long as there is any of that, a report
with nothing else to answer does not end with asking them to listen. It ends with
`See that what they called wrong before is mended, then ask the person to listen.`
What is only worth a look is told to the person as well: with a problem the last line ends
with `then ask the person to listen, and say what is left`, and with none it is `Ask the
person to listen, and say what is above`.

### What comes of it

Called with nothing in it, the tool tells what has come of all that was said so
far. Here it is after twelve verdicts, which are made up:

```
They spoke of 6 works.
What the reports said was right 4 of 10 times. Each code counts once for each version:
- narrow: heard 1 time, not heard 4 times, no answer 1 time. It is told after the other remarks now. Beside recordings it stays in the line on them, with this count
- hidden_part: heard 1 time, not heard 1 time
- dark: heard 1 time, not heard 1 time
- dry: heard 1 time, no answer 2 times
They heard what the report did not say: crowded_low_end in 1 version.
What nothing looks for, in their words, the newest first:
- arcade@1: "sharp at the top"
- bedroom@1: "hit_pitch: the kick"
- waltz@1: "it goes nowhere for a minute"
- station@1: "timing: the clap drags"
- harbour-at-six@1: "timing: late claps"
One is taken off by its very words in "fine", with the newest version of that title in "of". The name in front of it in "of" alone tells them whole. One with no version here stays.
Of what a report does not look at they spoke of timing in 2 versions and hit_pitch in 1: a look at timing would have caught most.
10 lessons from what they said and stand by:
"timing: late claps" of claps, said once. If they say it is fine now: keep_verdict {"of":"harbour-at-six@1","fine":["timing: late claps"]}.
"hidden_part: bass" of bass, said once. If they say it is fine now: keep_verdict {"of":"harbour-at-six@1","fine":["hidden_part: bass"]}.
"timing: the clap drags" of station, said once. If they say it is fine now: keep_verdict {"of":"station@1","fine":["timing: the clap drags"]}.
"dark" of station, said once. If they say it is fine now: keep_verdict {"of":"station@1","fine":["dark"]}.
"it goes nowhere for a minute" of waltz, said once. If they say it is fine now: keep_verdict {"of":"waltz@1","fine":["it goes nowhere for a minute"]}.
"narrow" of waltz, said once. If they say it is fine now: keep_verdict {"of":"waltz@1","fine":["narrow"]}.
and 4 more
10 lessons with no later word at all.
What they liked, the newest first:
- mill@1: "the wheel"
No answer yet to one_bar in arcade@1 and to all_play in mill@1, which no place shows by itself. Ask about the whole of it: a yes goes to "wrong" and a no to "fine", by the name in front of the question.
one_bar: Do you miss a change in the hats?
all_play: Do you miss a stretch of it in which something stays out for a while?
```

One version counts once for each code, however often they speak of it. Four versions of
one piece count four times, and the first line says then that they are versions of one
work. Where a report said something of two parts and they heard it of one, it was right.
What was said of a version that was thrown away goes on counting, and nothing is asked
about it any more. The same goes for one that is in another folder, whatever has its
name here. Nor is anything asked about what they answered in another version, for as
long as [that answer holds](#the-seconds-in-doubt): it is counted as without an answer,
and no reel would ask about it.

What has no answer yet stands at the end, what is in the most versions first. Each has
the version to ask it of, the newest one they spoke of that has it: `low_thirds (5
versions) and dry in rainy-window@8`. That goes by what the report says of that version
now, beside the recordings it goes by, and so does a reel of it. So what is named there
for `make_reel` has a place in that reel, or the answer names it among what there was no
room for. Of a sound in several variations each goes by the report on that very one, as it
was kept with what they said of it. As long as there is anything that they never said a
word on, nothing else is named. There are eight at most, and fewer where the names are
long, and the others are counted. What no place shows has [the question about the
whole](#what-is-asked) behind it. Three questions are there at most, and fewer where a
page has no room for them.

What nothing looks for is listed as long as they stand by it. How much of that they
called fine since, in whichever version, is told by its number alone.

All that they called wrong and stand by is told as lessons, which the next piece is held
to: where each holds, how often they said it, and how it is taken off once they say that
it is fine. Six have a line, and the others are counted. How many of them nobody has
spoken of since comes after that, and is no sign that they are mended. Of all that they
spoke of again and no longer call wrong, the three that they had said last are named and
the others counted. Each has the version it was said of behind it, which tells it whole.

What they liked is a sound of a trial with what it was heard as, or anything else in
their words. There are a dozen of them at most, and fewer where there is much else to
tell, since all of it is to stay about a page. For the same reason eight codes at most
have a line of their own, those with the most answers, and any other line names nine at
most and counts the rest. What they did not like in trials comes before what they liked,
the newest three of it: a sound, or in their words all of a trial. That is no rejection,
and such a sound is still offered.

Before that come the sounds they [never want to hear
again](#left-out-of-every-search), the newest first: each as `allow` takes it,
with all they said against it, what they heard it in and when, and what of it is
offered all the same. Something that was made says so too where another one has
its name here, or nothing has. A dozen are told like that, and the others are counted.
What a model turned down comes after them, under a heading of its own. A sound that they
turned down stands there and in neither of the other two lists, whatever they said of it
before. That is kept, the name of the trial in `of` tells it, and it stands in its list
again once the sound may be offered again.

The score moves one thing in a report. A remark that has an answer in four
versions or more, and was heard in a quarter of them at most, is told after the
other remarks and with its count: `(heard 1 time in 5)`. One of those that are
[heard at once](#what-is-heard-at-once) is then no longer named in the first line. Both
figures are choices that nothing was measured for. What is part of [the line on
recordings](#beside-recordings) stays in it, and has its count there. By that count
a problem keeps its place whatever they hear, and no limit of a report moves: the
answers of one person are too few for that. One that they said no to themselves is
told [after the others and without its change](#what-is-told-of-it-afterwards), and a
remark that they said yes to before all others.

### Answers by number

The places of a reel are answered in `yes` and `no`, and in `unsure` where they
cannot tell. Each answer is on what the report says there, of the part that the
question names. At a place that the report only came near to, a yes says that it
missed something. Where two reels ask about the same moment, the later answer
counts. `unsure` counts for nothing and against nothing, and takes back what was
answered to that place before. A place without an answer is named, so that nobody
takes it for a no.

A place of a blind reel can be spoilt, so an answer to it is no word on what the
report says. These are counted by themselves: how often they said yes to what was
spoilt, to what the report speaks of, and to what was clean. What each place was
is told once every one of them has an answer in one of the three lists, in as
many calls as that takes, because each one that is known gives the others away.
Until then an answer says which places are open and nothing else, no count has
any of it, and a place can be answered anew. Then it is told when each place is
in the piece, what was done to it and how strong, and whether they heard it. The
name of the reel alone in `of` tells all of that again on another day. What
is said after that is kept and not counted. Other words that come with the
answers are held against the places at the end as well. Nothing is asked about
them, since a question would tell what the report says. They count for the piece
in one case: where they name a code that the report has at one of the places, and
that place was answered in the same way.

Two things are remembered of the answers themselves, once every place has one. They were
asked whether anything sounds wrong there, so a no at a place that the report speaks of
is one to the thing that the place was cut for, and [no later version asks about
that](#the-seconds-in-doubt). It also [takes back what they had called wrong
there](#what-takes-a-word-back), as a no in any other reel does, and the answer that
tells what each place was says so. What else the report says of the same seconds is
still asked about. A yes there since takes such a no back, and then what they had called
wrong stands again. What is made `from` a version before that yes goes by the no.

A yes at a place that was not spoilt says that something is wrong there, and nobody asked
what. So it is no lesson and counts for no code, but whoever makes that piece again is
told when it was and what the report says there: `In a blind reel of rainy-window@6 they
heard something wrong at 0:33 (C, bar 10), where the report says muddy_pedal`. That stands
behind what they called wrong in it in words, two such places at most, for as long as they
spoke of no later version [on the way](#what-is-told-of-it-afterwards) to the one that the
next is made from. What they heard in the last one of all is told behind that where it is
not on the way, and says so. Where a reel that is not blind asked about the very same
thing since, or they called it fine in words, what they said then takes its place.

Both count only where they said yes to what was spoilt in that same reel. The
spoilt place is there to show whether an ear hears a fault that nobody names to it, and
whoever did not hear that one has shown nothing by the other answers. They are counted with
the answers to blind reels, and that is all: the report goes on saying what it said,
with what to do about it, and a reel that is not blind asks about it by its name. The
answer says so where it was like that. Of what a blind reel [does not ask
about](#one-place-that-was-spoilt-on-purpose) an answer that was given before is counted
nowhere, neither a yes nor a no.

Where the report says something of the very seconds that were spoilt, a yes there can be
about that, and shows as little of their ear. The answer says what the report says there.
Such a yes is not counted among what they heard of what was spoilt, and the noes of that
reel count as if they had not heard it. A no there counts as at every spoilt place. What a
blind reel does not ask about changes nothing in this, since a few seconds do not show it.

A reel says which piece it was cut from: by its name, and by what tells that
very one from another that gets the name later. That tells the reel itself from
another one of its name as well, also where both ask the same. A yes and a no
are on what the report said then. So they count also where the piece goes by
other recordings by now and its report does not say that any more, and where it
was thrown away. The names of its parts went with it then: words on two of them
are told apart by the words alone, and of a number and words under the same code
the later one counts. Where another piece has the name by now, the answer says
so, and what they say counts for the one that they heard. A reel from before
this was kept has the name alone. Where it asks about something that is wrong,
and the report on what has the name now says nothing of what it asks about, the
answers are kept and do not count. By a reel that asks about remarks alone the
two cannot be told apart.

A reel can be cut from a file or from a sound of the library too. What they
answer there counts for how often the reports are right, and is no lesson for
anything that is made here: nobody who makes a piece is told of it. A file is
known by what is in it and not by its place. So two that lay at one place, one
after the other, are two, and one that was moved is still the same. An answer
calls it by its name, without the folder that it lies in. What nothing looks for
is listed under the name of the reel, and that name in `of` takes it off.

In a trial, `liked` and `wrong` take the numbers of its sounds. One that is fine but for
something is liked, with their words behind the number, as `"2: but too bright"`, and
whoever is told that they liked it is told those as well. What they chose is kept by the
sound and its preset, with what it was heard as. A file goes by what is in it there as
well, and what was made here by what it was made from. A sound they did not like is
still offered, and `reject` is for what they never want again. Whoever makes a piece in
which a part plays one of these, as what it was heard as, is told so with their words,
and can take another. Of what they liked nobody who makes a piece is told a sound that
was rejected since. Where they like one that is, the answer says that it is still left
out, and why, with the `allow` that offers it again: a liking takes no rejection back.

What they liked in a blind reel is told to nobody who makes a piece, since it can be
what was spoilt there. With nothing in it the tool tells it, under the name of the reel.

### What was not looked at

A report that says nothing of a thing reads as if that were in order. `unseen`
in the report names what nothing looked at, as far as this piece has it, and its
text says it in a few words of its own:

| Code             | In the text                                 | What was not looked at                                                                                                                                                                                                     |
| ---------------- | ------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `timing`         | its timing                                  | Whether what is struck comes in time, but for a recording that plays beside a drum or beside another part ([below](#a-take-that-strays-from-the-beat))                                                                     |
| `one_speaker`    | its parts in mono                           | What is left of each part where both sides come out of one speaker, but for its notes. Of the whole it [is measured](#what-lies-on-one-side)                                                                               |
| `rooms`          | how the rooms of its recordings go together | Whether the rooms its recordings were made in go with each other and with the rest                                                                                                                                         |
| `hit_pitch`      | the tuning of its drums and hits            | Whether its drums and its hits are in tune with the rest, but for two cases                                                                                                                                                |
| `material`       | how clean its recordings are                | Whether its recordings are good ones, with no clicks and no wrong cuts in them. Only a [tick](#a-tick-at-one-pitch) that comes back at one pitch and a [noise](#a-noise-that-stands-still) that never stops are looked for |
| `recorded_notes` | whether the notes in "strings" fit          | The notes of a recording that could not be made out. A sound effect or a piece that was made here counts as well, and is called what it is. A cymbal has none                                                              |

A drum or a hit is held against the rest in two cases. One is where its tone rubs with
another note, an octave and a half step away at the most. The other is where it lies under
A2, on a key that neither the chord nor the scale has, and rings on there for a beat. A
drum down there that is over within 0.6 seconds is left out of both, because its pitch
still falls.

All that is true of a piece stands in one sentence, in words that can be passed on
to somebody who asks what nobody checked:

```
Nobody looked at its timing, its parts in mono or the tuning of its drums and hits.
```

Where the report has something of one of them all the same, it ends with
`, but for what the report says of them.` That is a take that strays from the beat, a
part that is gone in mono, a drum whose tone rubs or lies outside the key, or a tick or a
noise in a recording.

It is told once of a piece, of the version that was changed from no other, where a
version is told again as it is, and wherever `measure_audio` tells of something that
was made here. Of a stretch of a piece that says what is true of all of it: nobody
looked at more there. The versions after the first have a line for the notes alone
that could not be made out, since a person can be asked whether those fit. One or
another of the rest is true of nearly every piece, and a line that is always there is
not read any more.

Neither names a part that is not heard, which is a problem of its own. Once they
heard that very version nobody is asked, and what they said is `fine` or `wrong` is
left out: `timing` by its code, and notes by the part they are in, as in
`recorded_notes: strings`. A complaint can be given under each of the six, as
`timing` is above, and the score tells which of them would have caught most.

A sound that is no piece has no `unseen`, since nothing is known of what plays in
it. What is left of it on one speaker [is measured](#what-lies-on-one-side), but nothing is
told of the sides of a rehearsal. Where those are not the same, `measure_audio` ends what it
says of one with `Nobody looked at its sound in mono.` What it says of a sound that was not
made here ends with a sentence of its own: that nobody looked at its notes, at its timing,
or for noise and clicks in it.

### What it does not know

One person listens, and nobody is asked who spoke. Nobody is asked what they
listened on either: a question at every answer is one too many. A bass that the
speaker of a phone does not play counts against a report that was right. Their
words are kept whole, so where they say what they heard it on, it can be read
there.

The tests keep made-up words on made-up reports and on small pieces that they
make themselves, in memory and on a disk. The tool was also used through
`live-mix mcp`, from an empty folder, on pieces, reels and a trial that the tools
made there, the way `src/node/__tests__/by-ear.test.ts` goes. Of what people
really said it has kept a few words so far, which is too little for any count to
mean something.

Reading and counting a thousand verdicts took 0.1 to 0.3 seconds from a disk and
about 0.1 seconds from memory, on a computer with four cores that had other work
as well. Where all of them are on one version it depends on what is in them, since
each thing that was said there is held against all the others. From a disk that
took up to 0.2 seconds with one or two things in each, 0.4 with three codes in
each and 1.3 with two complaints beside those. The longest was 3.6 seconds, with
ten things in each. Every answer that has a report in it does that once. What they
said no to is then looked for in all that was said of that one piece, which took
about as long again where all thousand were on one version of it.

What `keep_verdict` tells without a name took longer, since it holds each code that has
no answer yet against all that they said of that piece. Over 1,200 verdicts on 600
versions of 120 pieces that was 0.3 seconds of one core from memory and 0.5 to 0.9 from
a disk, where the first answer came after 1.8 seconds and the next ones after about one.

## What is different since the version before

Where a piece is made anew, a line that begins with `since` says what is
different from the version it was changed from. With `"against"`,
`measure_audio` says the same of any two sounds, in a line that begins with
`beside`. Both are worked out from the two reports and, of what was made here,
from the two documents. Whatever is another in those is named or counted. A change
that the line has nothing of was not taken, or it left every note as it was. A field
that is written out at the value it has anyway, such as `"fadeIn": 0`, is named all the
same, though nothing sounds different.

| What is told                                             | From how much on |
| -------------------------------------------------------- | ---------------- |
| The loudness of the whole                                | 0.2 dB           |
| A part against the rest, and a section against the whole | 0.5 dB           |
| The highest peak over the loudness                       | 0.5 dB           |
| How far the last limiter holds the peaks of a piece down | 0.5 dB           |
| A band of the balance                                    | 1.5 dB           |
| The range                                                | 1 LU             |
| The sides                                                | 1 dB             |
| The length                                               | 0.05 s           |

Of a piece only the two bands that moved most are named, and the others are
counted, since each part that moves colours the whole. The sides, the middle or a
band that only one of the two has are `new` or `gone`, and have no figure. A section
is as loud as all the times together that it is played, since what moves over the
whole piece can make one of them louder than another.

Parts of one role share [one place in the mix](./pieces.md#roles), so one is turned down
when another comes into that place, and up when one goes or takes another role. Behind
the decibels of such a part the line says so, once for all that moved for one reason, as
in `"tune" -1.7 dB against the rest, since "answer" shares the place of its role`. Where
"answer" went it says `no longer shares`, and with `"against"` `here shares` or `there
shares`. What a part plays does not move it, so one that plays something else has the
reason too. One whose level, sound, role or another field of its own was changed has
none, and neither has one that moved the other way. The rest are the parts that nobody
touched, and of those the ones whose place is as it was, where there are any.

Of a piece these are named as well:

- another tempo, another key and another form. Where both forms begin with the same
  twelve sections or more, those are counted and what comes after them is named, as in
  `its form after the first 12 sections B and C, before C and B`,
- a part that came or went,
- one that has another sound or another preset,
- one that plays another recording under the same name, as in
  `another recording for "take"`, where another file lies at the place by now. Where
  [what a sound of the library is](./sound-library.md#putting-it-right) was put right
  since, it reads `the sound of "bells" is taken for something else`,
- one that plays something else, as in `"piano" plays something else (in Landing)`,
  or the same notes harder or softer. What it plays is read from both documents: on
  which beat each note is struck, how long it lasts, which one it is and how hard it
  is played, and of a recording the pieces it is cut into. The same notes in another
  spelling are no change, and a third of a beat is the same as `1/3` and as `.33`,
- a section that is silent now, or no longer is,
- a [sustain pedal](./pieces.md#the-sustain-pedal) that a part has now, has no
  longer or uses in another way, as in `a pedal now for "keys" (in B)`,
- another range from soft to hard, as in
  `from pp to ff: "flute" 24 dB (before as it comes)`,
- which of the twelve notes are heard more or less, from 5 % of the time on, and from
  2 % where the note is outside the key and is heard more, as in
  `notes heard: F# 4 to 10% (outside D minor)`,
- how much is left of something that is still wrong with [the
  notes](#whether-the-notes-go-together) or with [the two
  sides](#what-lies-on-one-side), where that is another figure than before, as in
  `still: clash "keys" in 1 place (before 3)`. Where the other side is the louder one now
  it names both, as in `still: one_sided by 8 dB to the right (before 12 to the left)`,
- what [moves](./pieces.md#moves) now, moves no longer or moves in another way, of
  a part, a group, a space or the mix, as in
  `moves now: "pad.level" (in waves, over the whole piece)`. How it goes is told
  where that is no straight way: `in waves`, `on a curve` or `in steps`.

The range, the pedal and what moves are read from the documents of both, since a report
has too little of them. No section is named where it is so wherever the part plays, and
of a pedal where it is so in all that both versions play. A pedal that comes up on the
same beats and goes as far down is no other one, whatever it is called: `"bars"` does
what `"chords"` did where the harmony changes once a bar. Of a part that came or went
nothing more than that is told.

Every other field that is another is named after these, by whose it is and by the key
it stands under in the document:

```
since first-light@2: "keys" and "bass" (in B) play something else; also changed: "keys" (params, effects), section B (chords) and the mix (fadeIn); 0.1 s shorter; no other figure moved by much
```

What it was and what it is now is not told, since that stands in the documents. A
group, a space or a section that only one of the two has is `new` or `gone`, unless
the form tells of that section. What is another in a section that both have is told
also where only one of them plays it. Six are named and the others are counted. Of a
sound its layers are named in this way, and `the sound` where a field says something
of all of it. Of two pieces with different titles that differ in more than six,
`beside` has no list, and says that `much else is different`.

Of two that say the same in every field the line says `nothing in it is different`.
Another title is told only there, as in `nothing in it is different but its title`.
Neither is said of two that play something else under the same names. Two that
`measure_audio` sets side by side, and two versions of a rehearsal, are not told by the
part: `a sound in it is another one under the same name, or is taken for something else`.
Where another live-mix made one of the two, nothing is said of that, since it can hear the
same file otherwise. A file, one variation of a sound and a stretch of something longer
have no document here, and those of two kinds, such as a sound and a trial, have nothing
in common: of all these only the figures are told.

Each problem and each remark that came or went is named by its code and the part
it is of, so of two parts with wrong notes the one that was mended is told. Where the
earlier of two reports was made before a report could say a thing, or when it said it
in fewer cases, the line does not tell that thing as new. Of two that were both made
then it tells whatever one of them says alone. A report from before its notes were
heard is not compared in them, and one from before `lean` was measured not in that. What was worth a look in the notes of a part and is a
problem of the same part now is told as new, and not as gone besides. How loud each
part is behind the effects of the `mix` was once read off the finished file. Beside such
a version the line says so, and not which parts are louder or softer.

A piece beside a file, a rehearsal or a stretch is not told to have alone what no report
on the other can say. `dry`, `limited` and `struck_at_once` are looked for in a piece and
in nothing else. How the two end is not compared where one of them stops short of its end.

[Beside recordings](#beside-recordings) both are read beside the same ones, and
the line names each figure that lies outside of those in one of the two alone, as
in `no longer outside: loudness; outside now: bass`. One that is itself among the
recordings is read beside the others, and so not beside the same as the other
sound. The line then says nothing of what lies outside, nor of `too_peaky`,
`lopsided`, `dark` and `narrow`, which hang on it.

Of two sounds that were not made one from the other nothing came or went, so with
`"against"` the same is told as `outside there alone: loudness; outside here
alone: bass`, where `there` is the sound that the other is set against. So it is
with a pedal, `a pedal here alone for "keys"`, and with what moves.

The line ends with `no other figure moved by much`, or with `no other figure is
much different` where it began with `beside`. That says nothing of whether anybody
hears what is different.

## What is heard at once

Seven remarks are of what can strike a person the first time that they hear a piece, and of
what no figure of loudness or of balance shows. Two of them are counted from the notes:
[chords that never settle on a rhythm](#whether-the-chords-go-round) over drums that go
round, and [a groove that nobody joins](#whether-anybody-joins-them). Five are found in
the sound. Two of these have a part of their own, [the hole between the strokes of a
groove](#how-much-is-left-between-the-strokes) and [a tune that is nearly a plain
sine](#whether-a-tune-has-overtones). The rest of this part is about the other three: a short
tone that ticks, a noise that never stops, and a take that stumbles over the beat or over
another part. Each of the seven is said once, however often it happens, and in a report before
all other remarks. In a check, which knows only the two of the notes, wrong notes and a drum
outside the key come before them. Only `off_the_beat` is said once of each kind that it knows,
and `bare_tone` once of each tune. What is in the sound is looked for in what each part plays by
itself and never guessed from the mix. Only the hole is one of the whole mix. The remark names
the part, and says what to do in words that can be copied into the document:

```
"drums" strikes one short tone of 8500 Hz 16 times, up to 4.1 dB over the whole mix around it, which is heard as a tick: {"device":"parametric-eq","params":{"band4Freq":8500,"band4Gain":-10,"band4Q":8}} at the end of its "effects" takes it out
```

They are said of a piece alone. A sound effect can be nothing but a tick or a noise, and
of a file from elsewhere nobody knows the parts. None of the seven is a problem, since
each can be meant, and what follows tells how a document says that it is. But a report
that has one does not end as if nothing were left to do. Its first line reads
`no problem found, but look at ringing_stroke first`, and its last one asks for an
answer to it before anybody listens. One that the person has mostly
[not heard](#what-comes-of-it) when they were asked is not named there, and any remark that
[they heard](#what-is-told-of-it-afterwards) in a version before is named ahead of them. No
code is named twice there. And `clean` is not said of a piece that has `held_noise`.

### A tick at one pitch

`ringing_stroke` looks at what is struck between 4 and 14 kHz, 11 milliseconds at a
time. A stroke is a tick where more than 60 in 100 of what it has up there lies at one
pitch, where that is no more than 3 dB under all that sounds in the five seconds to each
side, and where it is 10 dB down again within 60 ms. The strongest pitch of a noise has
a twentieth of it, and that of a hat with a ring to it a third. What lasts longer is a
note, however high. The remark is made where more than five such ticks lie within a
semitone.

A part that has other things in it gets a cut at that pitch, as deep as it takes. A part
is brought back to its loudness behind its effects, so a cut would take nothing away
from one that is little else than the tick. There the remark names a lower `level`, or
another sound. A part with the role `effect` or `texture` is there for such sounds, and
nothing is said of its ticks. So a metronome or a cricket that is meant gets one of
those roles.

### A noise that stands still

`held_noise` takes two seconds at a time, and of each third of an octave from 2.2 to 11
kHz what is there nine tenths of that time. A band counts where it hardly moves and has
no tones in it, so hats that fall by 12 dB from one stroke to the next are no such
noise. What these bands have together is taken to be noticed from 18 dB under the whole
mix on, and to be there from 27 dB under it. The remark is made where the noise is
noticed in more than 14 in 100 of a piece and is there in more than 40.

The second of the two is for what is meant. Rain that opens a piece and goes, a long
crash, and rain far under the rest are all let be. So a document says that such a noise
is meant by playing it in no more than a third of the piece, or by a lower `level`. In a
piece whose parts are all textures or effects it is let be as well, since such a piece
is made of these sounds. So are the breath of an instrument, a cymbal that rings on under
its next stroke, as `ride-cymbal` does, and brushes that are stirred, whose noise goes up
and down by more than 2 dB with the hand. What an effect adds to the breath or to the cymbal
is told of all the same.

Whose noise it is, is looked for just as closely in what each part plays: a tenth of a
second of fast hats is as full up there as one of rain. The figure and the times that
are told are of where those parts play. What there is to do depends on the part. A
texture or an effect is played for less of the piece, or turned down. Out of a recording
of something else the noise is taken with `de-noise`. And where an effect makes it, such
as a tape with its `hiss` up, the remark names the setting and where that effect stands.

### A take that strays from the beat

`off_the_beat` holds the strokes of each recording against a drum that keeps the beat. A
drum does that which has eight strokes, three quarters of them within 15 ms of their
places. While it plays, each stroke of a recording belongs to the nearest sixteenth, to
the nearest eighth where all of them are near to one, or to triplets or fives where they
lie clearly nearer to those. What a take has in common at one place of the beat is taken
off first, so a hand that is late every time is let be, and so is one that swings. Only
what is left is told: the remark is made where the latest tenth of the strokes lies more
than 40 ms behind the earliest. There have to be twelve different strokes. A loop that
goes round plays the same ones again and again, and among a few of them a single one
that is meant to come early decides the figure.

What only looks like it is let be:

- Five notes in the time of four beats fall on none of those places. Where some strokes
  divide the time between two beats evenly, each of them within 15 ms, that is where
  they belong. The two beats may lie four apart at the most.
- An echo that was recorded with a take comes back in a time of its own. It is known by
  being softer than a stroke before it, and as late behind that each time.
- A tremolo is one note that is repeated six times a second or faster, in no time of the
  beat, and it is heard as one long sound. It is known by gaps that are even, also where
  some of its strokes were not heard.
- Drums are not told of, and neither is what has no moment at which it is struck: a
  voice, a pad, a drone, an effect, a texture, and a stroke that swells.

A part that is meant to stray gets `"loose": 0.5` or more in its `feel`, and is then let
be too.

A cut with `"tight": 1` brings a take in time, since it lays each of its strokes on the
beat ([a cut](./pieces.md#a-cut)). The remark says it as it is written for that take:
`{"cut": "0-8", "tight": 1}` in place of `"hold"`. A take that keeps no beat of its own
cannot be laid like that. It is cut from each stroke to the next, and the remark shows one
such piece where there is one that leaves no hole. `describe_sounds` lists the hits of a
loop on its beats, 48 of them at the most, so that the rest can be written like it. `"late"`
in the `feel` of a part moves all of it, and helps none of this.

A take that goes further and further from the beat has another tempo than it is taken
for. It is followed however far it goes, on triplets as on sixteenths, and the remark
says from where to where, and how much slower or faster it is. Nothing is said of one
that goes no more than 40 ms from its start to its end. A loop is taken to be in time
where its recording begins, and a recording with no beats of its own where it is cut in.
Such a take needs fewer cuts. Each piece lasts from one beat to four bars, as long as it
stays within 35 ms of the beat, and the next one begins on the beat again. The remark
shows the first two. Where they would leave a hole of 10 ms or more, as they do in a take
that is faster, it names `"tight": 1` in place of them. Another tempo on the label of a loop
changes nothing, since a loop is laid by its whole length.

`describe_sounds` says the same of a recording before a piece is made of it, when it is
given a `tempo` ([the library](./sound-library.md#what-is-worked-out-about-a-sound)). It
knows how far each hit is from the beat and not how loud it is, so there an echo counts
as a hit.

### Two parts that do not come together

`off_the_beat` is said of two parts as well, where each may be in time by itself and is not
beside the other. One of the two is a recording, since what is written is as it was meant.

- **Triplets over eighths or sixteenths.** A recording goes in triplets while another part
  goes in eighths or in sixteenths, each with eight strokes off the beat or more, and both
  with two of them or more in each of two bars. The remark names the `swing` that lays what is
  written on the triplets, or asks for two loops that go alike.
- **The same beat apart.** A recording of drums strikes 20 to 45 ms before or behind another
  part of the drums, six times or more, and mostly as far to within 6 ms. The remark says how
  far, on which beats, and which `cut` or which `late` brings the two together. Where it is
  off on some of its beats and in time on others, that is `"tight": 1`. Two parts that a
  `late` of their own sets apart are let be.
- **A take beside no drum.** Where no drum keeps the beat, a take comes more than 22 ms before
  or behind the part that strikes most often, on the whole of eight strokes or more that
  both have. A `late`, or a cut that begins so much further in, brings it there.

### Pieces that begin inside a phrase

A line that is cut out of a recording can have one more fault that is heard at once: a
piece begins in the middle of a phrase, as if its beginning had been cut off. That is no
remark, because no figure here tells such a slip from a chop that is meant. It is
counted instead, for a part with the role `lead` or `voice`. The table of the parts says
it behind the number of pieces, as in `14 pieces, 9 begin inside a phrase`, and the
report has it as `inside`.

A piece begins inside a phrase where the recording was no 10 dB softer in the third of a
second before that place than in the one after it. A piece is not counted that is let in
softly, that goes on where the one before it ended, or that is played backwards. A piece
that is counted is mended by beginning it earlier, where its phrase does.

What the number is worth depends on the line. In a tune or a song whose phrases should
be heard whole it is worth a look, though a few of them are counted there as well, where
one phrase runs into the next. A riff that never rests has nearly all of its pieces
counted, however well it is cut, and so has a voice that is cut at its words. There the
number says nothing.

### What was measured of them

Twenty-four pieces of sixteen bars were made for this, six for each of the four things.
In three of the six the fault was planted, and in three something only looks like it: a
tick far under the rest, a hard rim, rain that opens and goes, a take that is laid back
and swings, whole phrases. The report tells the nine faults that have a remark, each
with its part. It says none of the three codes of a tick, a noise and a take of the other
fifteen, nor of the ten pieces with nothing wrong. Each of the nine was then changed once as its remark says,
and the remark was gone. In the three lines that were cut badly every piece is counted,
22, 64 and 18 of them. In the line made of whole phrases 2 of 8 are, and in the riff
that was chopped on purpose all 13.

Those pieces are plain. So somebody who had built none of this made twenty more, and
wrote down what is wrong with each before the first of them was measured. Ten had one
fault, and ten were fine and hard: a rim that cracks, a tune over a filter that opens
for a minute, a fast waltz, a piano alone, an echo in a loop, a very quiet piece, a beat
at twice the pace, a pad as wide as can be, a breakdown, brushes that are stirred. The
report tells seven of the ten faults, and counts every piece of the lines in two more.
It misses one, the hiss of a tape that goes all through a piece, 23 dB under the whole.
After that came 33 pieces that were aimed at what might fool it, four of them with a
fault. It tells two of the four. It misses a take whose every second bar is 78 ms late,
and a tick that is heard out of a room alone.

It also cried at three of the 39 fine ones: it took an echo and a tremolo for strokes
that come late, and stirred brushes for a hiss. All three are let be now, and nothing is
said of any of the 39. But the rules were changed with those pieces at hand, so that is
no proof for the next one. A remark on lines that are cut badly was tried as well. It
cried at three more fine pieces and is a count for that reason. Nobody has listened to
any of these pieces.

The limits were set beside finished music that one person had listened to, which is not
in this repository. For most of them a single piece lay on the far side, so each limit
is a first guess and not a finding.

What is known to be missed, or said for nothing:

- A take that is late as a whole beside a drum is let be. So is one with fewer than a tenth
  of its strokes out of time, however far they are, such as one in each bar of sixteenths.
- Where whole bars of a take are late by 60 ms or more, their strokes can lie nearer to
  other places of the beat. The take is then thought to play those, and is let be.
- A take that strays and has fewer than twelve different strokes, as a loop of a bar or
  two can, is not told of.
- In a take that has sixteenths, a stroke that is more than half of one from its place
  counts for the place beside that, and in a take on eighths so does one that is more
  than three tenths of an eighth from it. Such a take is told of as straying by less
  than it does, and the cut that is named for a stroke can lay it on the wrong place.
- A loop whose echo is not found is told of as astray. Of 6,000 loops with an echo that
  were worked out to try it that was so for 195, and it would be for 1,273 if no echo
  were looked for.
- A tremolo that is nearly as fast as the sixteenths or the triplets of the piece is told
  of as a take of another tempo. A take on either of those that has six strokes in a
  second or more, and is more than a twentieth off its tempo, is let be as a tremolo.
- A take of another tempo that mixes triplets with eighths is told of as one that
  strays, and not by how much it is slower or faster.
- A recording with a slow attack has few strokes that count, and a loop of drums that
  itself strays is not looked at.
- A very short hat that is nearly one tone is a tick to this, and so is a click that is
  meant and has not the role of an effect. Of ticks at two pitches one is told, and the
  other once that is gone. One that is in no part is not told: a room can make it alone,
  and so can an equaliser over the whole that lifts one narrow place of a stroke.
- A hiss that lies between 18 and 27 dB under the whole is there and is not told, and
  one under hats that are louder than it is and strike eight times a second or more can
  go unheard.
- A noise is told of wherever it is loud enough to be noticed. One that is soft and goes
  all through can be there for the room it makes.
- A take that drifts by little more than 40 ms from one end to the other is told of, and
  nobody knows from where on that is heard.

## How often it stays silent

A report that says nothing leaves two things open: that nothing is wrong, or
that something is and it did not see it. To tell the two apart, faults are
planted where there are none. There are nineteen of them
(`src/headless/faults/`), each at four strengths from slight to gross, and ten
pieces in which the report finds no problem
(`src/headless/__tests__/report-pieces.ts`). None of the ten says anything of its
mix, so each comes out at -14 LUFS with no chain. One fault at a time is planted,
the piece is rendered, and what the report says of it is set beside what it said
of the piece before.

A miss is a fault of which the report says nothing new, and any fault that
nothing looks for, whatever else is said. Where the report says something else
that is new it is no miss, but whoever reads it is not told what is wrong.

<!-- survey:start -->

Of 1225 faults that were planted the report missed 639, which is 52 in 100.

| What the report says of a fault                                  | Faults | Missed |
| ---------------------------------------------------------------- | -----: | -----: |
| What it is                                                       |    442 |      0 |
| Something else that is new                                       |    144 |      0 |
| Nothing new, and it said the same of the piece without the fault |     70 |     70 |
| Nothing new                                                      |    493 |    493 |
| No code looks for it                                             |     76 |     76 |
| All                                                              |   1225 |    639 |

At how many of the places where it was planted the report says what the fault is, at each strength. `turned_down`, `turned_up`, `silenced`, `emptied`, `tilt` are planted at each place that they fit: each part, each section or each band. The others are planted once in a piece: at its first place in the first piece, at its second in the second and so on, or at the next one that they fit. Another part, note, chord or moment of a piece may be told of from another strength on.

| Fault              | What is done                                                              | Looked for by                                           | Weakest      | Second       | Third        | Strongest    |     Missed |
| ------------------ | ------------------------------------------------------------------------- | ------------------------------------------------------- | ------------ | ------------ | ------------ | ------------ | ---------: |
| `turned_down`      | a part turned down (dB)                                                   | `hidden_part`, `silent_part`                            | 6: 2 of 40   | 12: 8 of 40  | 18: 16 of 40 | 24: 24 of 40 |  82 of 160 |
| `turned_up`        | a part turned up over the others (dB)                                     | `hidden_part`, `crowded_low_end`                        | 3: 0 of 40   | 6: 1 of 40   | 9: 3 of 40   | 12: 6 of 39  | 103 of 159 |
| `wrong_note`       | a written note a half step off its chord and its key (beats)              | `clash`, `clash_in_part`, `tone_outside`, `wrong_notes` | 0.25: 9 of 9 | 0.5: 9 of 9  | 1: 8 of 9    | 2: 9 of 9    |    1 of 36 |
| `second_bass`      | a second part that plays as low as the bass (dB beside the bass)          | `crowded_low_end`                                       | -12: 0 of 9  | -6: 3 of 9   | 0: 9 of 9    | 6: 9 of 9    |    9 of 36 |
| `late`             | a part that comes late (ms)                                               | nothing                                                 | 15: 0 of 9   | 30: 0 of 9   | 45: 0 of 9   | 60: 0 of 9   |   36 of 36 |
| `low_thirds`       | two low notes a third apart where one stood (beats)                       | `low_thirds`                                            | 1: 7 of 9    | 2: 7 of 9    | 4: 6 of 8    | 8: 5 of 7    |    2 of 33 |
| `rest`             | everything silent for a moment in the middle of a section (beats)         | nothing                                                 | 1: 0 of 10   | 2: 0 of 10   | 4: 0 of 10   | 8: 0 of 10   |   40 of 40 |
| `silenced`         | a part turned far down (dB)                                               | `hidden_part`, `silent_part`                            | 28: 31 of 40 | 32: 37 of 40 | 36: 39 of 40 | 40: 36 of 36 |   8 of 156 |
| `one_bar`          | a part that plays one of its bars over and over (bars in a row)           | `one_bar`                                               | 4: 0 of 7    | 8: 0 of 5    | 12: 1 of 2   | 16: 5 of 5   |    5 of 19 |
| `emptied`          | a section that falls silent before it is over (% of its bars)             | `empty_section`                                         | 25: 0 of 14  | 50: 0 of 14  | 75: 13 of 14 | 100: 7 of 8  |   12 of 50 |
| `too_loud`         | the mix asked louder than it was (LUFS)                                   | `limited`, `loudness_missed`                            | -12: 1 of 10 | -10: 6 of 10 | -8: 10 of 10 | -6: 10 of 10 |   13 of 40 |
| `filtered`         | a filter over the whole that takes away its highs (octaves under 8000 Hz) | `dark`                                                  | 1: 5 of 10   | 2: 5 of 10   | 3: 5 of 10   | 4: 5 of 10   |   19 of 40 |
| `tilt`, bass       | one band of the whole lifted over the others (dB)                         | `lopsided`                                              | 3: 0 of 10   | 6: 0 of 10   | 9: 0 of 10   | 12: 0 of 10  |   33 of 40 |
| `tilt`, low mids   | one band of the whole lifted over the others (dB)                         | `lopsided`                                              | 3: 0 of 10   | 6: 1 of 10   | 9: 4 of 10   | 12: 8 of 10  |   24 of 40 |
| `tilt`, mids       | one band of the whole lifted over the others (dB)                         | `lopsided`                                              | 3: 0 of 10   | 6: 0 of 10   | 9: 4 of 10   | 12: 6 of 10  |   29 of 40 |
| `tilt`, upper mids | one band of the whole lifted over the others (dB)                         | `lopsided`                                              | 3: 0 of 10   | 6: 0 of 10   | 9: 0 of 10   | 12: 1 of 10  |   39 of 40 |
| `tilt`, highs      | one band of the whole lifted over the others (dB)                         | `lopsided`                                              | 3: 0 of 10   | 6: 0 of 10   | 9: 0 of 10   | 12: 0 of 10  |   40 of 40 |
| `tilt`, sub        | one band of the whole lifted over the others (dB)                         | `lopsided`                                              | 3: 0 of 10   | 6: 0 of 10   | 9: 0 of 10   | 12: 0 of 10  |   35 of 40 |
| `to_the_middle`    | everything moved to the middle (% of the sides taken away)                | `narrow`                                                | 50: 5 of 10  | 75: 7 of 10  | 90: 7 of 10  | 100: 7 of 10 |   14 of 40 |
| `no_rooms`         | its rooms turned down, and at last taken away (dB)                        | `dry`                                                   | 6: 0 of 8    | 12: 0 of 8   | 24: 0 of 8   | 60: 8 of 8   |   22 of 32 |
| `loud_rooms`       | its rooms turned up (dB)                                                  | `wet`                                                   | 6: 1 of 8    | 12: 1 of 8   | 18: 2 of 8   | 24: 2 of 8   |   20 of 32 |
| `long_rooms`       | its rooms made to ring for longer (times as long)                         | `wet`                                                   | 1.5: 1 of 7  | 2: 1 of 7    | 3: 1 of 7    | 4: 1 of 7    |   24 of 28 |
| `short_fade`       | the end faded out, and faster than it died away (halvings of 32 beats)    | `sudden_end`                                            | 1: 0 of 9    | 2: 1 of 9    | 3: 4 of 9    | 4: 8 of 9    |   23 of 36 |
| `thrown_rhythm`    | chords that are struck somewhere else each time (bars of every 4)         | `no_figure`                                             | 1: 0 of 3    | 2: 0 of 3    | 3: 2 of 3    | 4: 2 of 3    |    6 of 12 |

Where each code begins to speak: the weakest strength at which it is said at any of those places, and the one from which on it is said at half of them and at all of them.

| Code              | Fault              | Counted in                | Speaks first at | At half of them from | At all of them from |
| ----------------- | ------------------ | ------------------------- | --------------: | -------------------: | ------------------: |
| `hidden_part`     | `turned_down`      | dB                        |               6 |                   24 |               never |
| `silent_part`     | `turned_down`      | dB                        |              24 |                never |               never |
| `hidden_part`     | `turned_up`        | dB                        |               6 |                never |               never |
| `crowded_low_end` | `turned_up`        | dB                        |           never |                never |               never |
| `clash`           | `wrong_note`       | beats                     |               1 |                    2 |               never |
| `clash_in_part`   | `wrong_note`       | beats                     |           never |                never |               never |
| `tone_outside`    | `wrong_note`       | beats                     |               1 |                never |               never |
| `wrong_notes`     | `wrong_note`       | beats                     |            0.25 |                never |               never |
| `crowded_low_end` | `second_bass`      | dB beside the bass        |              -6 |                    0 |                   0 |
| `low_thirds`      | `low_thirds`       | beats                     |               1 |                    1 |               never |
| `hidden_part`     | `silenced`         | dB                        |              28 |                never |               never |
| `silent_part`     | `silenced`         | dB                        |              28 |                   32 |                  40 |
| `one_bar`         | `one_bar`          | bars in a row             |              12 |                   12 |                  16 |
| `empty_section`   | `emptied`          | % of its bars             |              75 |                   75 |               never |
| `limited`         | `too_loud`         | LUFS                      |             -12 |                   -8 |               never |
| `loudness_missed` | `too_loud`         | LUFS                      |             -10 |                   -6 |                  -6 |
| `dark`            | `filtered`         | octaves under 8000 Hz     |               1 |                    1 |               never |
| `lopsided`        | `tilt`, bass       | dB                        |           never |                never |               never |
| `lopsided`        | `tilt`, low mids   | dB                        |               6 |                   12 |               never |
| `lopsided`        | `tilt`, mids       | dB                        |               9 |                   12 |               never |
| `lopsided`        | `tilt`, upper mids | dB                        |              12 |                never |               never |
| `lopsided`        | `tilt`, highs      | dB                        |           never |                never |               never |
| `lopsided`        | `tilt`, sub        | dB                        |           never |                never |               never |
| `narrow`          | `to_the_middle`    | % of the sides taken away |              50 |                   50 |               never |
| `dry`             | `no_rooms`         | dB                        |              60 |                   60 |                  60 |
| `wet`             | `loud_rooms`       | dB                        |               6 |                never |               never |
| `wet`             | `long_rooms`       | times as long             |             1.5 |                never |               never |
| `sudden_end`      | `short_fade`       | halvings of 32 beats      |               2 |                    4 |               never |
| `no_figure`       | `thrown_rhythm`    | bars of every 4           |               3 |                    3 |               never |

Each fault in each piece, from its weakest strength to its strongest. Where each part or each section has its turn it has four signs of its own, in the order in which the piece names them. `x`: the report says what the fault is. `o`: it says something else that is new. `=`: it says nothing new, and said what the fault is of the piece without it. `.`: it says nothing new. `-`: the fault fits nowhere.

| Fault              | harbour             | glasshouse          | station                  | waltz               | bedroom                  | arcade                   | alone | chapel              | four                     | loop                |
| ------------------ | ------------------- | ------------------- | ------------------------ | ------------------- | ------------------------ | ------------------------ | ----- | ------------------- | ------------------------ | ------------------- |
| `turned_down`      | ooox ...x .... ...x | .... .... ..xx .xxx | oooo .ooo .xxx .oxx xxxx | ooxx .xxx .xxx .... | ..ox .... oooo oooo ...x | ooxx .xxx ...x xxxx ..xx | ----  | ..oo .xxx .... ..oo | ..xx .... ...x .... .... | .... ...x ..xx ..xx |
| `turned_up`        | ..oo .... .... .ooo | .... .... ..oo .ooo | oooo ..xx oxxx ..xx .... | ...o .ooo ooox .ooo | oooo ..oo .... ...o .... | ...o oooo ...x .... ..oo | ----  | ...x .... ...o .... | .... ...o ...o .... .... | ..oo .... ..oo ...- |
| `wrong_note`       | xxxx                | xxxx                | xxxx                     | xxxx                | xx.x                     | xxxx                     | xxxx  | xxxx                | ----                     | xxxx                |
| `second_bass`      | .xxx                | ooxx                | oxxx                     | oxxx                | ..xx                     | ..xx                     | ----  | ..xx                | ..xx                     | ooxx                |
| `late`             | ....                | ....                | ....                     | ....                | ....                     | ....                     | ----  | ....                | ....                     | ....                |
| `low_thirds`       | xxxx                | oooo                | xx--                     | xxxx                | xxxx                     | ----                     | xxx-  | xxxx                | xxxx                     | .o.o                |
| `rest`             | ....                | ...o                | ....                     | ....                | ....                     | ....                     | ....  | ....                | ....                     | ....                |
| `silenced`         | xxxx xxx- xxxx xxxx | xxxx .xx- xxxx xxxx | xxxx xxxx xxxx xxxx xxxx | xxxx xxxx xxxx .xxx | xxxx ..xx xxxx ooxx xxxx | xxxx xxxx xxxx xxxx xxxx | ----  | xxxx xxxx .xx- ooox | xxxx .xxx xxxx xxxx .xxx | .xx- xxxx xxxx xxxx |
| `one_bar`          | oo-x                | o-x-                | ooox                     | .--x                | =--x                     | o--x                     | -.--  | -.--                | ----                     | .o--                |
| `thrown_rhythm`    | ----                | ----                | .oxx                     | ----                | .oxx                     | ----                     | ----  | ----                | ....                     | ----                |
| `emptied`          | ooxx ..xx           | ooxx ..xx           | ..xx oooo                | oox-                | ..xx ooxx                | oox-                     | oox-  | oox-                | ..x-                     | ..x-                |
| `too_loud`         | =xxx                | .xxx                | xxxx                     | ..xx                | ==xx                     | .xxx                     | ..xx  | ..xx                | =xxx                     | .xxx                |
| `filtered`         | ====                | ====                | xxxx                     | ===o                | xxxx                     | xxxx                     | ....  | ====                | xxxx                     | xxxx                |
| `tilt`, bass       | ....                | ....                | ..oo                     | ..oo                | ...o                     | ...o                     | ....  | ....                | ....                     | ...o                |
| `tilt`, low mids   | ..xx                | ..xx                | .oox                     | ..xx                | ...x                     | .o..                     | .xxx  | ....                | ...x                     | ...x                |
| `tilt`, mids       | ....                | ..xx                | ..ox                     | ..xx                | ....                     | ..xx                     | ....  | ...x                | ....                     | ..xx                |
| `tilt`, upper mids | ....                | ...x                | ....                     | ....                | ....                     | ....                     | ....  | ....                | ....                     | ....                |
| `tilt`, highs      | ....                | ....                | ....                     | ....                | ....                     | ....                     | ....  | ....                | ....                     | ....                |
| `tilt`, sub        | ....                | ....                | ..oo                     | ...o                | ...o                     | ...o                     | ....  | ....                | ....                     | ....                |
| `to_the_middle`    | ====                | .xxx                | xxxx                     | xxxx                | ====                     | xxxx                     | xxxx  | xxxx                | ====                     | .xxx                |
| `no_rooms`         | ..ox                | ...x                | ...x                     | ...x                | ...x                     | ----                     | ..ox  | ...x                | ----                     | ...x                |
| `loud_rooms`       | ==oo                | ====                | xxxx                     | ===o                | ===o                     | ----                     | ====  | ..xx                | ----                     | ..oo                |
| `long_rooms`       | ====                | ====                | xxxx                     | ====                | ====                     | ----                     | ====  | ----                | ----                     | ....                |
| `short_fade`       | ..xx                | ...x                | ..xx                     | ..xx                | ...x                     | .xxx                     | ...x  | ...x                | ..==                     | ----                |

What is new where the report says something else. One fault can bring more than one of them.

| What else is new  | Faults |
| ----------------- | -----: |
| `wet`             |     28 |
| `sudden_end`      |     25 |
| `dark`            |     24 |
| `close_tones`     |     18 |
| `clash`           |     17 |
| `lopsided`        |     16 |
| `narrow`          |     15 |
| `one_touch`       |      8 |
| `limited`         |      7 |
| `hidden_part`     |      3 |
| `bare`            |      3 |
| `rubbing_notes`   |      2 |
| `struck_at_once`  |      2 |
| `loudness_missed` |      2 |
| `chord_rings_on`  |      1 |
| `silent_part`     |      1 |

<!-- survey:end -->

`SURVEY=write npx vitest run src/headless/__tests__/report-survey.test.ts`
plants every fault in every piece, keeps what came of each in
`report-survey.txt` beside that test, and writes the lines and tables above from
it. Without the variable the same test fails where a figure of them is not what
follows from what is kept. It also plants the weakest and the strongest of each
fault at one place of one piece, and fails where a report says anything else of
them than what is kept.

### What it does not see

- **When something plays.** Beside a drum that keeps the beat nothing looks for a
  take that comes late as a whole, and nothing ever looks for a moment in which
  everything is silent. `off_the_beat` is said of a recording that comes now early
  and now late and of [two parts](#two-parts-that-do-not-come-together) that strike
  one beat apart, and `silence_inside` of a sound, never of a piece.
- **Where a part lies among the others.** The report asks whether a part can be
  heard, and not whether it is as loud as it should be. One that nothing covers
  can be turned down until it lies 35 dB under the whole before it is spoken of.
  One that is turned up is told of only where it covers another, or where it
  comes to be as strong as the bass in the low end.
- **Which band is lifted.** `lopsided` is said of a band that lies 6 dB over an
  even mix, and not of one that lies higher than it did. Most bands of a piece
  lie so far under that mix that they can be lifted a long way first. Lifted by
  12 dB, neither the bass nor the highs nor the sub is told of in any of the ten
  pieces.
- **Two players on one key.** Two sounds of one pitch can take from each other, and
  nothing tells of that but for a kick with a bass. Four pairs of instruments played the
  same 16 notes, each pair on one key and as loud: 15 of those 64 came out 3 dB or more
  under what the two have together, and the worst of them 9.5. With the second 10 dB
  softer it was 3 of them, and with it an octave higher none. Nobody has listened to that.
- **A section that lies on one side.** `one_sided` and `gone_in_mono` go by [all of a
  sound](#what-lies-on-one-side). A piece that leans to the left in one section and as far
  to the right in the next is told of in neither. And of a part whose notes tell nothing,
  such as a drum or a noise, nothing says that it is gone on one speaker as long as the
  whole is not.
- **What is held.** `wrong_notes`, `rubbing_notes` and `low_thirds` read the
  notes that are struck, and not what a part holds with `hold`. So a third over a
  held bass is missed. A half step beside it is not, because what sounds is
  [heard as well](#whether-the-notes-go-together). `muddy_pedal` reads what is
  held too.
- **What nobody spoilt.** Not every code has a fault that should raise it. Among
  those with none are `far_part`, `cut_ending`, `rubbing_notes`, `drum_off_key`,
  `muddy_pedal`, `same_again`, `one_sided`, `gone_in_mono`, `hollow`, `bare_tone` and
  `low_note_stops`, so how often they stay silent is not known. That each is said and
  goes again is held ([below](#what-holds-it-to-its-claims)). How often a wrong note
  that sounds is told of was counted [in other pieces](#how-far-it-can-be-believed)
  than these ten.
- **How little there is of a room, and one that is no space.** `dry` and `clean` read
  what the sounds go through, and not how much of it is heard. A room that is turned
  down 24 dB is still a room. The one that the felt piano has of its own counts where
  more of it is mixed in than the piano comes with, and so does the drive that some
  instruments have of their own.
  [`wet`](#whether-the-rooms-ring-on-into-what-comes-next) hears how much there is of
  the `spaces` that parts are sent to, and of no other room: not of a reverb among the
  effects of a part, of a group or of the whole mix, nor of the room that is in an
  instrument or in a recording.
- **Just what a room or an effect makes of one part.** How much a room gives
  back of a part, and when, is read off the two by themselves, and taken to be
  so for low and high tones alike. In a room that swallows the highs that is not
  so: the drums of `harbour`, 32 dB down, are called hidden with 5% of their
  loudness left, and have 9%. What the effects of a group make of each band is
  read off the group by itself, where it is loudest, and taken to be so wherever
  it plays. What the effects over the whole give back of each band, and when, is
  read off two short noises that go through them by themselves, a soft one and a
  loud one. Where the effects move, that is done in each place where they turn,
  and in three more between two that are far apart. What comes back is not
  always the same: a compressor lets less of the loud one through, and a filter
  less in the one place than in the next. Then the file says where between the
  two each band lies. What it has over both, such as a hiss that an effect puts
  out, is of no part, as long as it is no more than a quarter of all there is.
  Nor are all parts together said to be more than 1 dB louder than the file was
  before its limiter. All of that is near the truth and no more. In 114 pieces
  each part was also mixed by itself, to know what of it is in the file. Of 485
  parts 13 were called by another word than the true one, such as "clear" for
  "behind", and one was called hidden that is not. How loud a part is said to be
  behind an effect over the whole was 0.3 dB off on average, and 2.1 dB at the
  most. With each of the five [ready chains](pieces.md#a-chain-by-name) on each
  of the ten pieces with nothing wrong the report found no problem.
- **What an effect over the whole takes away of a wrong note.** A clash is looked
  for in each part by itself, before the effects of its group and of the whole mix.
  A half step at 540 Hz that an equaliser over the whole takes down by 18 dB is
  told of in the same words as without it.
- **What an effect over the whole makes of a sound that is no noise.** A tone that
  is held can come out of a reverb 3 dB louder or softer than a noise does. What
  an effect brings to another pitch is told of where it was, and behind one that
  plays all of it at half speed a part can be told as 4 dB louder than it is.
  Behind filters that are shut below the lowest notes it can be more than 10 dB
  off, and a part that nobody hears there can be told as heard. In 67 mixes with a
  part turned down behind a reverb or an echo, and in 30 in which an effect over
  the whole moves, 11 of 421 parts were called by another word than the true one.
  How loud they are said to be was 0.5 dB off on average, and 3.7 dB at the most.
  In 52 behind effects that shift a sound in time or in pitch it was 11 of 234
  parts, 0.9 dB on average and 5.6 dB at the most. In 28 behind effects that put
  out a noise of their own it was 19 of 112 parts, 1.2 dB and 12 dB.
- **What an effect over the whole gives back of music, and not of a short
  noise.** Some effects give next to nothing back of the two noises, and of
  music all that there is: one that swells in, one that waits for a tone to
  last, one that takes hold of a moment and plays it on. Most of the file is
  then over what the noises told. Where that is more than a quarter of it, it is
  shared out: in each band by how much was told of each part there, and where
  next to nothing was, by how much of the part goes in. Such an effect can also
  put out a tone in a band where only a soft part lies. So no part gets back
  more than one and a half times what all of them together do, each for what it
  puts in. In 18 mixes behind nine such effects no part that is heard was called
  hidden or silent, and three that are hardly heard were told as heard. Of 72
  parts 14 were called by another word than the true one. How loud they are said
  to be was 3.3 dB off on average, and 15 dB at the most, behind an effect that
  lets only the tails of what is struck through. A part some 30 dB under the
  others can be told as 4 to 12 dB louder than it is behind an effect that holds
  a sound on without an end, or puts out octaves of it. Behind one that brings
  whatever goes in to a level of its own, such as a reverb that feeds on itself,
  it can be more than 20 dB off, and there what is of which part is no clear
  question any more.
- **A noise that sleeps.** `noise-floor` puts its noise out only once something
  goes through it. Where an effect before it lets next to nothing of the two
  short noises through, it sleeps while they are sent, and what it puts out
  later is taken for something of the parts. A noise 10 dB under the music made
  about 1 dB of difference then, and one as loud as the music up to 5 dB.
- **What the last limiter holds down.** How loud each part is said to be is as it
  was before that limiter, with effects over the whole and without. In ten pieces
  made for -14 LUFS it held the peaks of three down by 8 to 10 dB. All the parts
  of each of those together are told as 3.5 to 4.7 dB louder than its file.
- **How a piece ends.** Its file ends with its last sound, so nothing is said of
  a last section that falls silent early, or is silent all through. A piece that
  goes round and one with a `fadeOut` last to the end of their last bar, and
  there it is told of.
- **A loop beside other bars, and one drum that goes round.** `one_bar` is said of a
  part that plays one bar, twelve times at least, and nothing else in all of the
  piece. A figure of the drums that goes round is what a groove is, so of drums it is
  said only where nothing changes in any of them from the first bar of the piece to
  its last: no fill, no rest, and none that comes in later.
- **A piano by itself that is darker than a piano.** `dark` is not said of a piece in
  which all that plays is one kind of sound and no drum, since most of those are dark
  by themselves and are meant to be. So a filter that takes the highs off such a piece
  is not told of. Two pianos are one kind, and so are strings by themselves. An organ
  and a choir are two, and so are a harp and a bass.
- **Chords that lose their figure in half of their bars.** `no_figure` is said where
  they never settle, and in the other half they still do.
- **A wrong note that a line passes by half steps.** One that lies a half step
  under the note before it and a half step over the note after it, or the other way
  round, is taken for a note on the way, however it came there. One of the planted
  ones is such a note, for a beat, and is not told.
- **More of what was so before.** Some of the pieces are dark, narrow or dry as
  they are, one ends suddenly, in three the limiter holds the peaks down by more
  than 6 dB, in five the rooms ring on into what comes next, and in seven a part
  strikes all of its notes about as hard. A fault that makes one more so brings
  nothing new.

A miss is not a failing each time. At its weakest a fault may be too slight for
an ear, and nobody has listened to any of them.

### What holds it to its claims

For every problem and every remark, and for every figure that a report has of the
whole, of a section, a part, a stretch, a note or a problem,
`src/headless/__tests__/report-claims.ts` has a piece or a sound in which it
holds, and a change that takes away what it measures. A test then requires that
the claim is gone, or that the figure has moved as far as it has to. `missing`,
`never_heard`, `covered_line`, `held_down`, `cut_music`, `gap_in_music` and `as_made`
are only said of the rehearsal of a game. Each of them has a bank and a script in
`game-rehearse.test.ts`, as they are and once more with that put right. A code or
a figure without such a row does not compile. What is only given back, such as a
name, a tempo or the level of a part, is measured of nothing and has no row.
`at`, `close`, `profile` and `unseen` have none either.

That shows that a claim can go, and not that a test would notice if its detector
broke ([why that is another question](solutions/best-practices/mutation-check-a-measuring-harness.md)).
So the detectors were changed on a copy, one line at a time, in 112 places that
were chosen before looking at which test would notice: a limit moved, a condition
turned round or left out, another band, another section, a sum without its last
row. The tests that were there noticed 81 of them. Of the other 31 most were
limits of the remarks and the problems, and how the change is worked out that a
problem names. With the table of claims and `report-answers.test.ts` all 112 were
noticed. Then somebody else chose 38 more, of which 25 were noticed. Eleven of the
other 13 have tests now. One of the two that are left changes nothing that is
said. Under the other a group is named, and not the part in it, where both are
turned down by as much.

The code that hears the notes of a piece, judges them and writes them out was
changed in the same way when it came into this version, in 77 places. The tests
that were there noticed 71 of them, and the other six have tests now.

All of this ran on Linux with Node 22, with sounds that come with the package or
are made by the tests. On four cores that others used as well the whole survey
took about an hour, and the part of it in the suite a minute or two. What
a person hears of these faults is another question, and nothing here answers it.

## What ran, and what nobody has heard

All of this ran on Linux with Node 22, on four cores that had other work as
well, with the sounds of the package and with sounds that the tests make.

- Every part of `pnpm check` passes.
- Thirty pieces and sounds were rendered without what this page tells of and
  with it, and are the same to the last sample.
- All that the examples of the guide make and the pieces under
  [examples/](../examples/), 50 pieces and 39 sounds, was rendered with the version
  from before the notes were listened to and with this one, and 83 of them are the
  same to the last sample. In the other six a part
  [follows the chords](./pieces.md#following-the-chords), and no two of its low notes
  rub any more. With that taken out again those six are the same as well.
- `src/node/__tests__/by-ear.test.ts` goes three ways with the tools alone, each
  from an empty folder: a piece is asked about where it is in doubt, with a blind
  reel at the end; a sound is chosen among three, and one of them is turned down
  for good; and a piece is read beside three recordings. A program that sent each
  call as an answer had given it went the same ways through `live-mix mcp`.
- `measure_audio`, `make_profile` and `make_reel` ran on finished pieces of music
  as well, that were read from MP3 files and are not in this repository.
- Somebody who had built neither `hollow` nor `bare_tone` nor `low_note_stops` made
  twenty pieces for them and for `bare` and `one_touch`, and wrote down what is
  wrong with each before the first was measured. Ten had one fault. Ten were fine
  and hard, such as a waltz, a slow groove with long rests, a plate that fills short
  chords, a tune that is whistled, and an end at which all stop in a hall. At first
  eight of the ten faults were told, and the waltz and the slow groove were called
  bare. Limits were changed with these pieces at hand, so what comes of them now is
  no proof for the next one: eight of the ten faults are told, and of the ten fine
  ones none is told as bare, hollow, a plain tone or a low note that stops. The two
  that are missed are a hole in a groove in three beats, which has its depth in the
  line of figures alone, and a last low note over which a bell is still struck.
  `one_touch` was said of seven of the fine ones, for nobody had written there how
  hard a note is struck. That was while it was still said of a bass that plays with
  drums. Nobody has listened to any of the twenty.
- Others than those who wrote them used each of these parts by this page and by
  what the tools answer, and changed them one line at a time to see whether a
  test notices. What they found is mended, or stands on this page as a limit.
- Seven agents that had seen neither the code nor this page used these parts
  together, each with the tools alone and for a listener who was made up. What
  they ran into is mended, or stands on this page as a limit as well.

Nobody has listened to a reel, and one person to one trial. The questions of a
reel, how long a place of it is, how strong a planted fault has to be to be
heard, the room there is beside recordings and the loudness of a trial were set
by measuring and by thought. The first answers of a person will say more about
them than all of the above.
