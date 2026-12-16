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

A document a model or a person writes to say what music to make: its Parts, its sections with their chords, the order of the sections, and how it is mixed.

A piece is not a score. It has bars, chords and notes, where a score has clips in seconds and no notes. Rendering a piece makes a score of it on the way. Everything in it goes by name, so a change is the same shape as the piece with only what differs in it.

### Part

One voice of a Piece under a name: the sound it plays, where it sits in the mix, and through its sections what it plays.

A part's level counts in decibels from the place its role has in a mix, so 0 is where it belongs and not full scale. Two other things in the engine are called parts: the voices of a note maker, and what a Separator leaves on the desk.

### Recipe

A document that says how a sound effect is made: layers of struck, rubbed, poured, blown or scattered sound, each with a time and a level, and the space they are in.
_Avoid:_ sound patch, effect preset

A recipe counts in seconds, where a Piece counts in beats. One that the package carries under a name is a starting recipe, and a recipe may begin from one and say only what differs.

### Version

One render of a Piece or a Recipe, kept under its name and a number, as in `harbour-at-six@2`, with the document that made it.

A version is never written over. One that was refused has no number and is kept as the draft, which a change can be sent against as if it had sounded.

### Sound library

A person's own sounds and what is known of each: what it is, its note or key, its tempo, how loud and how bright.

Every fact carries where it came from: a person, the file itself, its name, or the sound. A person's word outlives every later scan. A sound is known by its samples and not by its place, so a moved file is the same sound.

### Bank

A document that names all the sound of a game: effects, music, ambience, spoken lines and rooms. The presets and sounds the engine ships with are also called the bank, and are never a game's.

A bank that still holds Recipes and Pieces is raw. A baked one names files in their place, and is what a game ships.

### Cue

A game's word that something happened that has a sound. It may be dropped: one too soon after the last, one too many at once, or one that came while the game could not be heard. A dropped cue is never played later.

### Dial

A number from 0 to 1 that a game turns to say how much there is of something: rain, work, danger. Layers of music and beds of ambience come in and leave by the dials.

### Phrase

A stretch of a game's music that makes sense to end on, made from one section of a Piece. Music changes where a phrase ends.

### Moment

Where in a sound something is heard: its second, and in a Piece also the section, the bar counted from the first one, and the beat.

A report gives the worst moment first. What is true of all of a piece has none.

### Reel

A short file of the seconds of a sound that a report is in doubt about. Each is announced by as many ticks as its number and comes with one question that can be answered with yes or no.

A reel is cut from the file that was measured, so what is heard is what was judged. In a blind reel one place was spoilt on purpose and in one nothing was found. It gives no times until the answers are kept, because those would tell the two apart.

### Fault

Something done to a finished Piece to make it worse, at one of four strengths, to learn whether a report or an ear notices.
_Avoid:_ bug, error

A fault knows nothing of what looks for it, and one that nothing looks for is still a fault. What is wrong with a piece without anyone having spoilt it is a problem.

### Profile

What each of the recordings a person named measures, as a few numbers: how loud, how wide and how dense it is, and how its sound is spread from low to high.

A report can be read beside a profile in place of an even mix. A piece that goes by a profile is read beside it, and so is each version after it. A profile holds no sound and does not say what it was made of.

### Passage

A few bars written once for a role, through which any sound for that role can be heard. A trial puts up to six sounds through one passage, at one loudness, in one numbered file.

A passage is the same for every sound that plays it, so what differs between two of them is the sound.

### Rejection

A person's word that a sound is not to be offered again: one sound, one preset of an instrument, or a whole folder, series or instrument.
_Avoid:_ refusal, which is a tool turning down a call

A rejection keeps its reason and what the sound was heard in, and holds until it is lifted. A sound that was not chosen in a trial is not rejected by that.

### Verdict

What a person said of one Version, in their own words, kept beside what the report said of that very render.

Each thing they spoke of is a code of the report that they heard or did not hear, or a complaint that no code looks for. A score counts verdicts. It moves the order in which remarks are told and never a threshold.
