# Concepts

> Shared domain vocabulary for this project: entities, named processes, and status concepts with
> project-specific meaning. Seeded with core domain vocabulary, then added to as learnings are
> written under `docs/solutions/`; direct edits are fine. Glossary only, not a spec or catch-all.

## Voices and notes

### Note id

The number a host gives a key when it sends a note on, and the only handle the note off carries.

An id is not a pitch. A host may send the same id again at another pitch with no note off between, and one note off must then end everything that id plays.

### Voice pool

The bookkeeping an instrument with many voices shares: which voice plays which Note id, and which voice a new note takes.

A new note takes an idle voice first, then the quietest voice that has been let go, then the quietest Held voice, the oldest on a tie. The pool only picks. The instrument starts and stops the voice.

### Held voice

A voice that is sounding and has not been let go.

A note off finds one voice: the newest Held voice of its Note id. An instrument therefore keeps at most one Held voice for an id. A second one has no note off that can end it. A voice that carries a Waiting note counts as held.

### Waiting note

A note parked in a voice that was taken from another note, until the old note has faded out.
_Avoid:_ pending note, parked note

The voice counts as a Held voice while the note waits, so that a note off can find it and end the note before it sounds. A Restrike of the same Note id during the wait replaces the Waiting note. It does not take a second voice.

### Restrike

A note on for a Note id that still has a sounding voice. The devices write it as a key "struck again".

The instrument decides what it does: play on in the voice that stands at that pitch, or let the old voice go and start another. Either way the id is left with one Held voice.

## The lessons site

### Lab

One lesson's C++ file under `site/labs/`: the engine's own code with a Tap on every stage, built to WebAssembly and run in the lesson's page and in its tests.

A lab renders again on every move of a control. It says of each stage where it comes from: read from the running device, computed by a kit class, computed by a function of the engine called on its own, made by the engine's TypeScript, or written for the lesson. Its build path puts the technique together a piece at a time, beside the main path.

### Tap

A named signal a Lab writes at one stage on every render: sound, a value over time, a curve, a spectrum or a picture made of columns.

A figure draws taps, and a tap that is sound can be heard. A tap whose id begins `built` belongs to the build path and changes with the step. The others never do.

### Claim

A quantity a lesson states as measured, written `<Claim id="…">` in its text and held by a test whose title names that id.

The test measures the quantity on a render of the Lab, or in a browser where only a browser can measure it, and holds it to the rounding of the number as the lesson writes it. A number read off the code beside a link to its line, and a number printed from a Set, are not claims.

### Still

A picture of one or more Taps, rendered from the Lab when the site is built and set in the page as it stands.

A still is there with scripts off and costs the browser nothing. It shows the Lab at its starting values or at a Set, and does not follow the controls as a live figure does. A lesson's tile on the map carries one.

### Set

A named, complete group of settings in a lesson's settings file: values for the Lab's controls and, where it names them, the source to play and the Tap to hear.
_Avoid:_ preset

A card plays a set. A control the set does not name goes to the Lab's starting value, so a card sounds the same whatever the reader did before it. A preset is a device's own, in its descriptor.

### Family

One of the eight groups of four lessons on the map, `site/src/content/families.json`.

A lesson's number is its place in the map, and its family gives its page and its tile their colour. The device pages group devices in families too: those are the library's categories of device, and have nothing to do with these.

## Stem separation

### Stem

One of the sounds a finished track is taken apart into, each under a name. A separator that names none answers four: vocals, drums, bass, and other, which is everything a model does not put in the first three. One that names its own answers those: a guitar, a piano, a kick.

A stem has the track's sample rate, length and channel count. It is a model's answer and can be wrong: a voice in the drums, a cymbal in the other. Its name is a lower-case letter followed by lower-case letters, digits or hyphens, and serves as the stem's key, its id on a score and its file name. The engine also calls the tracks of a mix bounced one at a time stems (`renderStems`). Those are made by the desk and are exact.

### Remainder

The track minus every Stem, sample by sample: the last part of a separation, and the one part no Separator gives.

The stems and the remainder added together are the track, whatever the stems got wrong and however many there are, so a separation laid on a score and left untouched bounces back to the track. What a model missed, what lies above the frequency a model is cut off at, what two resamplings lost and a recording's offset from zero are all in the remainder. A separation has one, and a Split leaves it as it is. It is a track on the desk like the others and is not an error.

### Separator

Whatever takes a track at one sample rate, in two channels, and answers with the Stems it names.

A model run a segment at a time in the browser is one, so is a host's call to a service of its own, and so are several separators joined as one, each kept for some of its stems. One that names no stems answers the four. The Remainder is never a separator's to give: it is taken from the track and the stems after the separator has answered.

### Split

One part of a separation taken apart further by a second Separator: the drums into a kick, a snare, toms and cymbals.

The part is replaced, in its place, by the second separator's Stems and by what they leave of the part. Those add up to the part, so the parts still add up to the track, and the Remainder is not touched. What is left keeps the part's own name unless the host gives it another: after a split of the drums, the part named drums is only what the kick, the snare, the toms and the cymbals left of them.

## Music and sound written by a model

### Piece

A document a model or a person writes to say what music to make: its Parts, its Sections with their chords, the order of the sections, and how it is mixed.

A piece is not a score. It has bars, chords and notes, where a score has clips in seconds and no notes. Rendering a piece makes a score of it on the way. Everything in it goes by name, so a change is the same shape as the piece with only what differs in it.

### Section

A stretch of a Piece under a name: how many bars it has, their chords, and what each Part plays in them.

The form of the piece is the order of its sections, in which one may come several times. A section that is `like` another says only what differs in it.

### Part

One voice of a Piece under a name: the sound it plays, where it sits in the mix, and through its Sections what it plays.

A part's level counts in decibels from where its Role puts it in a mix, so 0 is where it belongs and not full scale. Two other things in the engine are called parts: the voices of a note maker, and what a Separator leaves on the desk.

### Play

What one Part does in one Section: notes, rows of steps, the chords followed in some way, a Motif, one sound that is held, or a Cut.

A part that a section says nothing of rests in it. Several plays in a list sound together.

### Motif

A short tune of a Piece under a name, which its Sections play by that name.

A Play can move it up or down, turn it upside down, run it backwards or stretch it. The motif itself stays as it is written.

### Role

What a Part is in the mix, in one word: a lead, a bass, a pad.

It says how far under the whole mix the part lies before its `level` counts. Where it is not written it is read from the name of the part, and else from what plays it. The depths are a choice of this package and no standard.

### Ready chain

The loudness, the peak and the effects of the whole mix of a Piece, and how loud it comes to them, under one name, chosen for a kind of music.

A mix names it as its `preset`. What is kept is what the name stands for, so a piece stays as it was made. A ready chain is a start: it brings a mix to its loudness and holds it together, and mends no balance. A chain that stands among the `effects` of a Part is something else: a row of devices, with no loudness of its own.

### Space

A room or an echo that several Parts of a Piece share, each as far as its `send` says.

Only what the space makes comes back from it, since the part itself is heard already. The `space` of a Recipe, and that of a room in a Bank, is something else: it names a Place.

### Place

One of the rooms that ship under a name, from a box to a cathedral, each with its measures.

A Recipe can be made in one and the player of a game can stand in one, and then both ring alike. A Piece has no places: its Spaces are devices.

### Recording

What a Part plays that is no instrument: a file, a sound of the library, a Recipe that ships, or something that was made before.

It is struck, held or cut, and one that has a note of its own is also played up and down by notes. A loop that is held or cut comes to the tempo and the key of the piece.

### Cut

Stretches of one Recording, played in an order of their own.

Each is written from where it begins to where it ends, in beats for a loop and in seconds for any other recording. Such a stretch is called a piece of the recording, and has nothing to do with a Piece.

### Hit

A place in a Recording where something is struck, as the Sound library has heard it.

A loop that is struck is cut at its hits to come to another tempo. One that is bowed, blown, sung or held is stretched whole. A Cut moves to the hit it nearly falls on. What is written to be struck, an `x` in a row of steps, is a stroke.

### Recipe

A document that says how a sound effect is made: Layers of struck, rubbed, poured, blown or scattered sound, each with a time and a level, and the Place they are heard in.
_Avoid:_ sound patch, effect preset

A recipe counts in seconds, where a Piece counts in beats. Many ship with the package, each under an id such as `door-close`. Another recipe may begin from one of them and say only what differs.

### Variation

One of several sounds made of one Recipe that are alike and not the same, such as the steps of a walk.
_Avoid:_ take

`deep-snow@1-3` is the third variation of a Version, and `deep-snow@2` is another version. A take is one of several recordings of the same note.

### Layer

One of the sounds that make up a whole. In a Recipe it is one thing that happens, such as the latch of a door. In the music of a game it is one or more Parts of a Piece that come and go together. In an instrument it is the recordings of one strength, from soft to loud.

### Version

One render of a Piece or a Recipe, or one rehearsal of a Bank, kept under its name and a number, as in `harbour-at-six@2`, with the document that made it.

A version is never written over. One that was refused has no number and is kept as the draft, which a change can be sent against as if it had sounded.

### Mended

Said of a value that could not stand as it was written and had one sensible reading, which was taken: a level brought into its range, a short bar filled with a rest.

It is told, and what was asked for is made. What is wrong and has no such reading stops it, and all of that is told at once.

### Sound library

A person's own sounds and what is known of each: what it is, its note or key, its tempo, how loud and how bright.

It keeps no copy of them. A sound is known by its samples and not by where it lies, so a moved file is the same sound.

### Label

One thing the Sound library says of a sound, with how sure it is and who says so: its family, loop or one-shot, its tempo, its key, its note.

It comes from the file, from its name and its folders or from what is heard in it, all read together with its length, until a model or a person puts it right. A person's word stands over a model's, and both outlive every later scan. What is said of an Instrument from samples is kept under its id, and is gone when that changes.

### Instrument from samples

An instrument or a drum kit made of a person's own recordings: with one call that says which recording lies where, from files that are named by their notes, or from the file of a sampler.

It has the recordings with their keys, Layers, tuning and envelope, and not the filters and effects that stood beside them. Of a kit it also has which drums end which, as a closed hat ends the open one. One that was made with a call has Versions as a Piece has, such as `attic machine@2`.

### Bank

A document that names all the sound of a game: effects, music, ambience, spoken lines and rooms.

A bank as it is written says what each thing is made from, such as a Recipe or a Piece. A bake makes them and writes files in their place, and that one is what a game ships. The presets, chains and sounds that the engine ships with are the factory bank, and are never a game's.

### Cue

A game's word that something happened that has a sound. It may be dropped: one too soon after the last, one too many at once, or one that came while the game could not be heard. A dropped cue is never played later.

In a rehearsal, which plays a Bank with no game, an entry of its script is a cue as well. It says when it comes, and what the game would say then.

### Dial

A number from 0 to 1 that a game turns to say how much there is of something: rain, work, danger. Layers of music and Beds of ambience come in and leave by the dials.

### Phrase

A stretch of a game's music that makes sense to end on, made from one Section of a Piece. Music changes where a phrase ends. In the feel of a Part a phrase is something else: the notes from one rest to the next.

### Sting

A short piece over the music of a game, such as a find or a win. The music steps back under it and goes on where it would have been. A sting does not wait for a beat.

### Bed

A sound that goes round under everything else for as long as it is wanted and has no beat, such as rain or a crowd. In a game's ambience a Dial can turn it up and down.

### Moment

Where in a sound something is heard: its second, and in a Piece also the section, the bar counted from the first one, and the beat.

A report gives the worst moment first. What is true of all of a piece has none.

### Sheet

What a Piece or a recording plays, note by note: the key of each, from when to when it sounds, the chords, and the strokes of the drums.
_Avoid:_ score, which is the document that the engine plays

It goes by what sounds and not by what is written, so a Part that follows the chords stands in it with the notes it makes of them. What was read of a recording comes with how sure that is. A sheet is told as text and written as a MIDI file.

### Rub

Two notes that sound together a half step apart, in whichever octaves, with no reason for it in the music.
_Avoid:_ dissonance, which a chord can have on purpose

A colour of the chord is such a reason, and so is a note that passes on or leads to the next. Down low no chord is one. A rub is a problem of the piece and not a matter of taste, and it is told before a Piece is rendered as well as after.

### Reel

A short file of the seconds of a sound that a report is in doubt about. Each is announced by as many ticks as its number and comes with one question that is answered with yes, no or cannot tell.

A reel is cut from the file that was measured, so what is heard is what was judged. What the person answered is not asked about in a later version, for as long as it is what they heard: what they said no to until there is more of it, and what they said yes to until it is mended. An answer is on what the question named and on nothing else. In a blind reel one place was spoilt on purpose and in one nothing was found, and a no in it counts only of somebody who heard what was spoilt. It gives no times until every place has an answer, because those would tell the two apart.

### Fault

Something done to a finished Piece to make it worse, at one of four strengths, to learn whether a report or an ear notices.
_Avoid:_ bug, error

A fault knows nothing of what looks for it, and one that nothing looks for is still a fault. What is wrong with a piece without anyone having spoilt it is a problem.

### Profile

What each of the recordings a person named measures, as a few numbers: how loud, how wide and how dense it is, and how its sound is spread from low to high.

A report can be read beside a profile in place of an even mix. A piece that goes by a profile is read beside it, and so is each version after it. A profile holds no sound and does not say what it was made of.

### Passage

A few bars written once for a role, through which any sound for that role can be heard. A trial puts up to six sounds through one passage, at one loudness, in one numbered file.

A passage is the same for every sound that plays it, so what differs between two of them is the sound. A hand plays it, from soft to full and home again, since a sound is not known from one strength alone.

### Rejection

A person's word that a sound is not to be offered again: one sound, one preset of an instrument, or a whole folder, series or instrument.
_Avoid:_ refusal, which is a tool turning down a call

A rejection keeps its reason and what the sound was heard in, and holds until it is lifted. A sound that was not chosen in a trial is not rejected by that.

### Verdict

What a person said of one Version, in their own words, kept beside what the report said of that very render.

It is of what they heard and of nothing else that has its name: another folder can have a piece of the same title, and a sound can have the title of a piece. What they answer to a Reel is of what that was cut from.

Each thing they spoke of is a code of the report that they heard or did not hear, or a complaint that no code looks for. How often the report was right is counted from them. That moves the order in which remarks are told and never a threshold.

### Lesson

A matter a person called wrong and has not since called fine, read off their Verdicts and held against the next piece.
_Avoid:_ rule, which would hold of all music rather than of what they said it of

A lesson is worked out afresh from the verdicts and is kept nowhere. What was said of pieces, of sounds and of rehearsals comes to lessons of their own. A lesson begins at the parts it was said of, widens to their role and then to the whole piece as other pieces bear it out, and goes on a word of theirs that it is fine. That word takes back what they said of that version of a piece and of those before it. What they said of one that was made later stands. So does what they said of another piece, and where the word is plainly meant of more it is from then on a lesson of that piece alone. What is made from an older version is held to all that they called wrong in that one, whatever they said of a later one. Nothing a model says raises, widens or lifts one. A piece that breaks a lesson is told so while it is read, and the figure it was held to is this package's own: a lesson moves no threshold of a report, as a verdict moves none.
