---
title: Headless Engine for LLMs - Plan
type: feat
date: 2026-12-13
artifact_contract: ce-unified-plan/v1
product_contract_source: ce-plan-bootstrap
execution: code
---

# Headless Engine for LLMs - Plan

## Goal Capsule

- Objective: a person asks an LLM for a piece of music, a sound effect or the sound of a whole game, and gets finished files back, made from live-mix's own instruments, recorded libraries that are free to use and the person's own samples, with no browser open and nobody at a mixing desk.
- Means: the whole engine runs in Node on an offline Web Audio context of live-mix's own (KTD1), three JSON formats say what to make (KTD4, KTD9, KTD16), and one list of tools serves MCP and the command line (KTD18).
- Authority: the owner's request, then this plan's Requirements, then `AGENTS.md`, then `docs/contributing.md` and `docs/decisions.md` where `AGENTS.md` is silent, then the Planning Contract.
- Stop conditions: the engine cannot be made to sound the same on the headless context as in a browser within the tolerances of the Verification Contract; a runtime dependency turns out to be needed; an existing entry would have to change what it exports or how it sounds; `pnpm check` cannot pass without skipping or weakening a test.
- Execution profile: one delivery on one branch (`claude/project-thread-5zp49m`), no pull request. `AGENTS.md` asks for `pnpm check`, a fetch of `main`, and a merge into `main` by the agent that did the work.
- Nobody can listen in this environment. The work measures what it makes and says so. How a piece, an effect or a game sounds is for the owner's ear.

---

## Product Contract

### Summary

Add to live-mix what a model needs to make sound with it. A model writes a piece, a sound effect or a game's bank of sounds as JSON and gets back WAV files with a report of what it cannot hear: how loud, how bright, which part hides which. It finds instruments, effects and samples by asking for them in words. A person points the engine at folders of samples, and a scan works out what each file is. Someone who has none can have a free recorded library fetched by its name. The audio engine of the owner's game becomes a general game engine in the package. All of it is reachable as functions, from a command line, and from an MCP server.

### Problem Frame

live-mix has 197 instruments and effects, 1,908 presets, loudness and onset analysis, and a score document that a model can already write. Only a browser can play them together: mixing needs an audio context, and Node has none. One instrument with its effects can render without one, but the function that does it fails in plain Node, because it fetches its modules by address. The score holds no notes, so a model would have to send each one live. Raw presets differ by more than 30 dB in loudness, and a model cannot hear that. Asked in ordinary words, the bank often has no answer: of 65 everyday requests such as "grand piano" and "explosion", 33 matched nothing. The package knows nothing of a person's own samples beyond files a host hands it. And the owner's game has about 20,000 lines of audio engine beside live-mix that no other project can use.

### Requirements

**Making music**

- R1. A piece written as one JSON document renders to a WAV file in Node, with no browser, display or audio device.
- R2. A part of a piece plays a stock instrument or kit with any preset, a preset of the bank, a made sound effect, a sound of the person's library, or a file beside the piece.
- R3. A part's music is written as short text, as an exact list of notes, as drum steps, or as a way to follow the section's chords.
- R4. A piece that says nothing about levels comes out balanced: each part sits at a level for its role, and the whole reaches a stated loudness under a stated peak.
- R5. A piece can ask for effects, shared spaces, moves over time, ducking, changes of tempo, and a loop with no seam.
- R6. A piece with mistakes renders nothing and lists every mistake at once, each with its place, what was read and the nearest thing that exists. A slip that has one sensible reading is mended and said.
- R7. The same document, seed, sample files, version of live-mix and version of Node give the same samples again.
- R8. A piece is changed by sending only the changes, a refused one included, and only the parts that changed are rendered again while the others are still held.
- R9. Every render is kept as a numbered version beside the one before it, with the document that made it.

**Making sounds**

- R10. A sound effect written as one JSON recipe, from nothing or from a named starting recipe with changes, renders to a WAV file.
- R11. One recipe gives as many seeded variations as asked for, and a loop with no seam.
- R12. The package carries at least sixty starting recipes with tags, across interface, objects, people, weather, water, fire, machines, impacts and transitions.

**What a model is told about the result**

- R13. Every render answers with a report that opens with what is wrong and the change that answers it, then gives loudness of the whole, of each section and of each part, peaks, spectral balance and width, and what the notes themselves show: what repeats, what clashes with the chord, who plays when.
- R14. Every render leaves a picture of the waveform, the spectrum over time and the notes of each part, and a model can ask to be shown it.
- R15. Any audio file gets the same report, and two files can be compared.

**Finding a sound**

- R16. An instrument, preset, effect, starting recipe, made sound or library sound is found by ordinary words, and each hit says in one line what it is and how it measures: loudness, brightness, attack, tail and range.

**The person's own sounds**

- R17. A scan of a folder says of every sound what it is, whether it is a loop, its note or key, its tempo, its length, its loudness and its brightness.
- R18. Each of those facts carries where it came from and how sure it is, and a correction by the person or a model outlives every later scan.
- R19. A later scan reads only new and changed files, a moved file keeps its id, a scan that was cut off goes on where it stopped, and a folder on a drive that is not there keeps its entries.
- R20. A scan writes nothing inside a sample folder, sends nothing over a network, and opens nothing outside the folders the person named, whatever a file in them points to.
- R21. Files named by note, `.sfz` files and `.dspreset` files become instruments a part can play, and a loop is fitted to the piece's tempo and key or refused with the reason.
- R22. A sound bought through Splice's own MCP server can be taken into the library by the link it returns or from the folder it was saved to, and Splice's desktop folder is scanned as any other. The guide has a model search the person's own sounds first and ask before anything that costs credits. live-mix never asks for, holds or sends a Splice sign-in.
- R35. A person with no samples can have one of a short list of freely licensed recorded libraries fetched by its name, after its licence and its size were shown. None is inside the package. What is made with one says the credit it owes.

**Game audio**

- R23. A game plays music, ambience, effects and spoken lines from one bank through one object, in a browser.
- R24. Cues are limited by gap, count and priority, and one can be held while its source lasts and follow it; sounds are placed by direction and distance and muffled by walls; rooms cross over; spoken lines turn the rest down; music changes at the end of a phrase, gains and loses layers with the game's dials, and makes way for a stinger.
- R25. A bank's pieces and recipes are rendered ahead of time to files a game ships, with a manifest. A recipe can also be rendered when the bank loads, and music can be played note by note while the game runs, by instruments or a player the game hands in.
- R26. A game's audio runs in Node from a script of timed cues, with no game and no browser, and gives a WAV file and a report of what played, what was dropped and why.
- R27. The game engine never throws into the game. Without worklets, without a file or without permission to play it goes on with what it has, and its state says what is missing.
- R28. Nothing of the game the engine came from is in the repository: no name, story, character, recording, music or text.

**Reaching a model**

- R29. The same tools are offered as functions with the schemas models take, on the command line, and by an MCP server over standard input and output.
- R30. A model that has seen none of this learns the formats from the tools alone.
- R31. The tools write only inside their output folder and the library's own folder for its index, and never over a file they did not make.
- R32. Work that takes longer than a client waits is not lost: the tool answers with how far it is, and the same call picks it up. Work can be called off.

**Packaging**

- R33. The package gains no runtime dependency, the existing entries keep what they export and what they load, and no entry meant for a browser reaches a Node module.
- R34. The docs say what ran, where, and what has not been heard or tried.

### Success Criteria

- A client with no knowledge of live-mix connects to the MCP server, reads the guide, and gets a piece of a minute or more, a sound effect and a game's bank as files on disk.
- An eight-part piece of three minutes renders in under 30 seconds on the four-core machine this is built on.
- Of about 150 everyday requests for a sound, written by models that have seen nothing of the bank, half are kept aside while the search is tuned. At least nine in ten of that half find a fitting sound in the first eight hits. Of the 65 requests counted in the Problem Frame, 33 find nothing today.
- On a labelled set of sounds, the scan tells loops from one-shots, names pitches and finds tempos at the floors of the Verification Contract, and the docs print the measured figures, the misses included.

### Key Flows

- F1. A model makes a piece
  - **Trigger:** a person asks for music in a chat or a coding session.
  - **Steps:** the model reads `music_guide`; asks `find_sounds`; sends a piece to `make_music`; reads the report; sends changes to the version it got; stops when no problem is left or after three rounds; tells the person where the file is and asks them to listen.
  - **Covered by:** R1 to R9, R13 to R16, R29 to R32.
- F2. A person's samples become usable
  - **Trigger:** a person names a folder.
  - **Steps:** the scan answers with counts while it goes on; the model searches; a piece names a sound by its id; the part plays it at the piece's tempo and key; the person says a label is wrong and it is corrected.
  - **Covered by:** R16 to R21.
- F3. A sound is bought
  - **Trigger:** nothing in the library fits, and the person has a Splice account.
  - **Steps:** the model searches on Splice's server; names the sound and the cost and asks; downloads it there; hands the link or the file to live-mix; uses the id it gets back.
  - **Covered by:** R22.
- F4. A game gets its sound
  - **Trigger:** a person building a game asks a coding agent for its audio.
  - **Steps:** the agent writes a bank; rehearses it from a script of cues; reads the report and changes the bank; bakes it into the output folder, which the person has set to a folder of the game; the game loads it with `createGameAudio`.
  - **Covered by:** R23 to R28.
- F5. A recorded instrument is fetched
  - **Trigger:** a person asks for a recorded grand piano, and the library has none.
  - **Steps:** the model finds the free library that has one; says its size, its licence and where it comes from, and asks; fetches it by its name; the scan reads it; a part plays it; the answer says the credit it owes.
  - **Covered by:** R21, R35.

### Acceptance Examples

- AE1. Covers R6, R8.
  - **Given:** a piece whose `bass` part names a preset its instrument does not have, and whose third bar of `keys` holds five beats in 4/4.
  - **When:** it is sent to be rendered.
  - **Then:** nothing is rendered; the answer lists both mistakes, `parts.bass.preset` with the nearest three preset names and `sections.A.play.keys` bar 3 with 5 beats where 4 fit; and a change that mends only those two renders it.
- AE2. Covers R6.
  - **Given:** a one-bar drum pattern in a four-bar section.
  - **When:** the piece is rendered.
  - **Then:** the pattern plays four times, and the answer says so under what was mended or filled.
- AE3. Covers R8, R9.
  - **Given:** a piece of six parts that was just rendered as version 1.
  - **When:** the change `{"parts": {"pad": {"level": -4}}}` is sent against it.
  - **Then:** no part is rendered again, only the mix is; version 2 stands beside version 1; and the report names what moved in loudness.
- AE4. Covers R18, R19.
  - **Given:** a file scanned as a snare that the person calls a clap.
  - **When:** the correction is made, the file is moved to another scanned folder, and both folders are scanned.
  - **Then:** one entry is left, under the same id, at the new place, and it is a clap because the person said so.
- AE5. Covers R21.
  - **Given:** a two-bar drum loop at 120 BPM in the library and a piece at 96 BPM.
  - **When:** a part plays it as a loop.
  - **Then:** its hits fall on the piece's grid, and no hit is pitched down.
- AE6. Covers R19.
  - **Given:** a piece that used a library sound whose file has since been deleted.
  - **When:** the piece is rendered again.
  - **Then:** it is refused, with the sound's name, where it was last seen, and the three sounds most like it.
- AE7. Covers R24.
  - **Given:** music that is 5 seconds from the end of a phrase.
  - **When:** the game asks for other music and keeps asking for it.
  - **Then:** the old music ends with its phrase, the new begins after the gap, and the two never sound at full level together.
- AE8. Covers R31.
  - **Given:** a folder `rain` in the output folder that the person put there.
  - **When:** a sound titled "Rain" is made.
  - **Then:** nothing of the person's is touched, the new files have names that were free, and the answer says which.
- AE9. Covers R32.
  - **Given:** a client that gives up on a call after 60 seconds and a piece that takes longer.
  - **When:** the piece is sent.
  - **Then:** the first answer comes before 60 seconds and says how far the render is, and asking again by the piece's name waits for the same render.
- AE10. Covers R5.
  - **Given:** a piece whose pad goes through the auto-filter, with a move of its cutoff from low to high over eight bars.
  - **When:** it is rendered.
  - **Then:** the last of those bars is measurably brighter than the first.
- AE11. Covers R8.
  - **Given:** a piece whose section `B` is written as like `A`, where `A` has drums.
  - **When:** the change `{"sections": {"B": {"play": {"drums": "off"}}}}` is sent, and later the same change with `null`.
  - **Then:** `B` has no drums after the first, and has the drums of `A` again after the second.
- AE12. Covers R24.
  - **Given:** a game that holds the sound of a passing van and sends where the van is.
  - **When:** the game stops sending.
  - **Then:** the sound has followed the van, and is let go within two seconds of the last word of it.

### Scope Boundaries

- No neural network makes or labels sound here, and no model file is downloaded.
- No speech or singing is made. A game's spoken lines are recordings it brings.
- No live performance, no plug-in hosting and no screen. The desk stays in the apps.
- No upload, no hosted service and no account.

#### Deferred to Follow-Up Work

- Moving the owner's game onto `./game`. It is another repository, it asks not to be committed to, and the move needs an ear.
- Giving Ambient Town's agent these tools, or moving that app's pin. Its live site follows its `main`.
- Publishing the package to npm, so that an install needs no build. Publishing is the owner's.

#### Considered and not built

- A neural audio tagger for the scan. It needs a runtime and tens of megabytes of weights. Evidence that would change the call: the owner's folders are full of files whose names say nothing, and the measured families are wrong too often.
- A connection to Splice inside live-mix. Splice runs an MCP server of its own, signs a person in itself and charges a credit per new sound. A second client would need the person's sign-in and add nothing.
- A small language in place of JSON for pieces. Models write JSON, clients check it against a schema, and a merge patch works on it. Text is used only where it is shorter: notes, chords and steps.
- Encoders for compressed formats. Files are written as WAV, and other formats go through `ffmpeg` when the machine has it.
- Recorded libraries inside the package. They would make it hundreds of times larger and bring other people's licences into it. R35 fetches one when it is asked for.
- Stems and MIDI files of a piece. They would be two more things to keep, and nothing in the request needs them. Evidence that would change the call: a person wants to carry a piece on in another program.
- A kept copy of rendered parts on disk. Evidence that would change the call: people who use the command line, where every run starts cold, wait too long on changes.
- A page that plays every version of a piece. The files open in any player.

---

## Planning Contract

### Key Technical Decisions

- KTD1. **The engine runs in Node on an offline Web Audio context of live-mix's own.** The engine touches Web Audio only through about fifteen factories on a context it is handed, and `RenderOptions.createContext` already lets a host supply one. Writing that context in TypeScript keeps one mixer for the browser and for Node, adds no dependency, and gives the same samples on every run. `web-audio-api` (48 packages, message ports that answer later) and `node-web-audio-api` (46.8 MB of native binaries) were read and left: the first is not repeatable and the second is a native dependency. A second mixer that sums parts beside the engine was left because it would drift from the engine, could not run a device's parameters over time, and could not rehearse a game. Serves R1, R7, R26, R33.
- KTD2. **The context keeps to the standard's processing model.** Blocks of 128 frames, parameters with the standard's automation, cycles only through a delay, channel counts mixed by the standard's rules. Worklet scripts are evaluated with the worklet globals set only while one of their own calls runs. Messages are delivered at block boundaries in the order they were sent, and never from a timer. The engine runs its whole clock before the first block of a render, so in a browser every message to a device arrives at once, and a control that should move over eight seconds sounds at its last value from the start (162 messages, in a probe of the built package). Here a message posted before the render carries the engine's time when it was posted, and is delivered at that time. Serves R1, R5, R7.
- KTD3. **Files reach the engine through one reader the host sets.** `compileWasm` fetches an address today, and Node's `fetch` does not read `file:` addresses. One additive function in `src/dsp/assets.ts` takes a reader, `./node` sets one that reads the package's own files, and a browser host changes nothing. Serves R1, R33.
- KTD4. **A piece is one JSON document of maps keyed by name, with its music as short text.** Names as keys make a JSON merge patch a usable edit: `null` takes a key away, and a part is never addressed by its place in a list. A part that rests in a section, or a layer a recipe leaves out of the one it comes from, is written `"off"`, because a `null` kept in a document is lost in the next change. A change is text a stranger may have written, and a plain merge of one with a `__proto__` key ran as code in a worker thread when it was tried: such keys are refused at any depth before anything is merged, merges build new objects, and names are held to letters, digits and a few signs. Note text costs a fraction of the tokens of note objects. `docs/agent-authored-scores.md` set the precedent in this package: a schema, checks that answer with a place, a compile to a score. Serves R2, R3, R6, R8.
- KTD5. **The notation has one reading.** A `:1` is a quarter note in every meter, C4 is MIDI 60, a bar line is a check and not a separator, and one step is a sixteenth unless the pattern says otherwise. In steps `x` is a hit, `X` an accent, `o` a soft hit, and both `.` and `-` are rests: the library's own kits write `-` for a soft hit, and drum tabs use it for a rest, so taking it as a hit would fill every rest without an error. A pattern shorter than its section repeats, a short bar is padded, and a bar with too many beats is refused. Serves R3, R6.
- KTD6. **A piece compiles to a `Score`, and the score's own renderer mixes it.** Each part is rendered dry by `renderPatch` (its preset's own effects included) into clips, one clip per stretch that sounds, and everything else of the piece is the score's own: strips, sends, returns, lanes, master inserts. The same score opens on a live engine. A move takes one of three ways: on a strip or a native device it is on the timeline; on a WebAssembly effect it is messages that carry their time (KTD2); on a part's own instrument or its preset's effects it goes to `renderPatch` as changes at block boundaries, by one additive option. Serves R1, R5.
- KTD7. **Parts render on several threads in Node.** A preset renders between 11 and 75 times faster than it plays on one thread of this machine (48 presets measured, median 55 with four notes held), so eight parts of three minutes take about half a minute one after another. A pool of `worker_threads` behind one interface takes the parts, and the same pool hears the files of a scan. Where there is no pool, in a browser or a test, the work runs in slices on the calling thread. Serves R7, R17, R32.
- KTD8. **Balance is measured, then set by role.** Each rendered part's loudness is measured and its strip is set so that its role lands at its place under the mix. Parts that share a role are set level with each other and moved by one amount, so that four parts of drums are together as loud as one kit. A part's `level` counts from there in dB, so `0` means "where it belongs". The role is the one the part names, else the category of the bank preset it plays, else what a table gives its instrument, because all 89 stock instruments share the one category `instrument`. The places are choices of this package, kept in one small table and said to be so. The finished mix is brought to the target loudness and held under the peak by the true-peak limiter over the file (`limitRendered`). A loop is limited with its own end placed before it, or the limiter would start fresh at a join it had left half closed (a step of up to 3.4 dB, measured). Serves R4, R5.
- KTD9. **A sound effect is layers of physical kinds, made by arithmetic.** Struck, rubbed, poured, blown, burst, scattered, humming, walking: each kind is a small seeded generator over a `Float32Array`, with attacks of at least 4 ms and ends at zero. They are generalised from the owner's game, which makes its effects this way. A sound counts in seconds, where a piece counts in beats. Effects and spaces on top are the engine's devices through `renderPatch`. Serves R10, R11, R12.
- KTD10. **Randomness is seeded by place.** Feel, chances, strums and variations draw from `seededRandom(seed, ...)` (`src/core/clips/chance.ts`) keyed by part, section and bar, so a change in one part leaves the others as they were. `convolver-reverb`, the one stock device that draws its sound from `Math.random`, is handed a seeded source in the registry a render uses. A missing seed becomes a fixed one written into the kept document. A part's render is held in memory under a hash of everything it depends on, which is how R8 skips work, up to a budget in bytes: the least recently used are dropped first, and never those of the piece at hand. Serves R7, R8.
- KTD11. **The report is written to be acted on.** It opens with a verdict and a short list of problems from a closed set of codes, each with its place, what was measured, what was wanted, and a change ready to send back. Softer observations follow, then the tables, in about 2,500 characters. It says "measured, not heard", and tells the model to stop and ask the person when no problem is left or after three rounds. A code is in the set only when a planted fault raises it and a clean piece does not, because a false "hidden" makes a model spoil a good mix. Masking compares each part with the rest of the mix in bands a third of an octave wide. An effect shorter than 400 ms has no integrated loudness, so effects lead with peak and their loudest 50 ms. Serves R13, R15.
- KTD12. **A search reads a table of measured facts and a table of synonyms.** A script renders every preset of the bank and every device's own presets once and writes loudness, brightness, attack, tail and range to a generated file. The synonyms map everyday words ("grand piano", "808", "whoosh") to what the bank calls them. A word that is nowhere in the bank is looked for in the packs, whose 25,000 presets load from disk in half a second in Node and hold a harpsichord, a banjo and a bassoon where the bank has none. A preset found there is measured when it is first returned. A part's `sound` may be plain words: they are resolved once by the same search, the id is written into the kept document, and the report says which was chosen. Serves R16, R4.
- KTD13. **The scan believes the person, then what the file says of itself, then names, then the sound.** A tempo or a root note stored in a file was put there by its maker, with one exception: a stored root of C4 counts as not set unless the name or the pitch agrees, because a common writer of such files puts it there when nobody chose one. Sample packs name their files for what they are, and a snare cannot be told from a clap by measurement with any certainty. Measurement settles what the rest leaves open and marks what cannot be true, such as a kick of nine seconds. Each field keeps its value, its source and a confidence, with the runner-up when it is close. Serves R17, R18.
- KTD14. **A sound's id is a hash of its samples, and the index is a folder outside the samples.** A renamed or moved file is the same sound, two copies are one entry with two places, and tags in the file do not change the id. No id is ever made from a path: a search in the middle of a scan has the files it is about to return read first. A file whose path, size and time of change are known is not read again. The index lives in `~/.live-mix/library` unless told otherwise, is written whole to a new file and renamed at intervals during a scan, and has one writer at a time under a lock that names its process. Corrections are a file of their own, kept by id. Serves R18, R19, R20.
- KTD15. **Loops are fitted by what they are, and refused when they cannot be.** A loop's count of beats comes from its file, its name or its length, so a tempo read at half or double is settled by the piece. A loop with hits is cut at its onsets and the slices are moved, never shifted in pitch. A sustained one is stretched by overlapping pieces matched in phase, and moved to the piece's key only when its own key is known. Past 25 percent, or where no whole number of beats fits, the part is refused with the loops that fit better. The engine's own stretch rests on an optional peer that a plain install does not have, so it is not used. Serves R21.
- KTD16. **`./game` stands on the engine and not on the bank.** A game that ships baked files should not load three megabytes of presets. What renders a recipe is handed in, so a game that wants recipes at load passes it. Music comes in two ways under one director: as baked files, or as notes played while the game runs, by instruments or by a player the game hands in. The game this engine comes from composes as it plays and ships no music file, so a director for files alone would leave its music behind. Rendering minutes of music while a game loads is too slow and is not offered. Serves R23, R25, R33.
- KTD17. **Every decision of the game engine is a plain function of time and state.** Gates, the line queue, the dials, the layers and the music's changes take a clock value and answer with what to do, and a thin layer turns answers into audio. Music is a grid of phrases and layers. A phrase is anything that can be started at a time, scheduled ahead and ended. For baked music a piece's sections are rendered apart with their tails, and each group of parts apart, so the next phrase is chosen at a phrase's end and a layer fades without stopping another. That is how the decisions are tested without sound and how a rehearsal runs on virtual time. Serves R24, R26, R27.
- KTD18. **One list of tools, three ways in.** A headless tool is a name, a schema, hints on what it may touch and an asynchronous `run` over a host interface. `ToolSpec` in `src/agent` is synchronous and needs an open document, so its schema type, validator and exporters are used and not its runner. The command line makes one command of each tool from its schema, and the MCP server serves the same list. Names carry their subject, because a client shows a model the names first, beside every other server's. Tools that read are apart from tools that write, and what opens a new folder or reaches the network is a tool of its own, so a person can allow one and be asked for the other. Serves R29, R31.
- KTD19. **The MCP server is written here and speaks both generations of the protocol.** The revision of 2026-07-28 drops the opening handshake, and clients of the revisions before it still send one. The official SDK would be the package's first runtime dependency, and as an optional peer it would have to be installed by hand beside it. The owner's desktop app already has a small dependency-free bridge of the older kind, which is the model for this one. It answers other calls while a render runs, reports progress and takes cancellation. Serves R29, R32, R33.
- KTD20. **A making call answers within 40 seconds, and the work goes on.** Making is a job known by its content. A call that outlives the limit answers with how far it is, the next call for the same thing joins it, and progress is sent to a client that asks for it. A client can cancel only a call it still waits for, so the making tools take `"stop": true` with the name of the work. A file is written under a temporary name and renamed, so it is there whole or not at all. Serves R31, R32.
- KTD21. **A link is taken in narrowly.** Third parties who list Splice's tools say its download returns a short-lived link and writes no file, so a chat client without file access could spend a credit and have nothing. `fetch_sounds` takes one `https` address: public addresses only, 100 MB at most, kept only when it decodes as sound, saved into the `samples` folder of the output folder under a name from the call, and the address is never logged or kept. It is a tool of its own, and its description says that the address is contacted from the person's computer. A client with file access saves the file there itself. Serves R22.
- KTD22. **The build puts right where a script looks for its files.** The existing entries each hold their own device code at a known depth. New entries that share it make the bundler move that code into shared chunks at another depth, where `../wasm/x.wasm` is nothing (`docs/factory.md`, "The layout of the build"). A step after the bundle rewrites each such address for where its script landed, and `pack:check` already fails when one misses. Serves R33.
- KTD23. **A free library is fetched by its name from a list in the package.** The list gives each library's address, as its makers publish it, with its licence, size and credit. The archive is unpacked by a small reader of the package's own that writes plain files inside the library's folder and nothing else, and the scan then treats it as any other folder. Some of these libraries keep their sounds as FLAC, so the package decodes FLAC itself and does not ask for `ffmpeg`. Serves R21, R35.

### High-Level Technical Design

The sketches show shape and direction. Names and fields may move in the building, and the docs of U13 are the reference once written.

What stands on what:

```mermaid
flowchart TB
  MODEL[An LLM] -->|MCP over stdio| MCP[node: MCP server]
  MODEL -->|shell| CLI[node: command line]
  APP[An app or a script] -->|functions| TOOLS
  MCP --> TOOLS[headless: tools and guide]
  CLI --> TOOLS
  TOOLS --> PIECE[headless: pieces]
  TOOLS --> SOUND[headless: sound recipes]
  TOOLS --> BANKS[headless: banks, rehearsal]
  TOOLS --> FIND[headless: catalogue]
  TOOLS --> LIB[library: decode, label, search, fit]
  SCAN[node: scan, index on disk] --> LIB
  PIECE --> PATCH[dsp: renderPatch, on the pool]
  SOUND --> PATCH
  PIECE --> SCORE[score: its renderer]
  BANKS --> GAME[game: engine]
  GAME --> CORE[core: engine]
  SCORE --> CORE
  CORE --> CTX[headless: offline audio context]
  CORE --> WEB[a browser's audio context]
  PIECE --> REPORT[headless: report and picture]
  SOUND --> REPORT
  BANKS --> REPORT
```

How a piece becomes a file:

```mermaid
flowchart TB
  DOC[Piece, or a change to a kept version or draft] --> CHECK{Check: names, bars, notes, ranges}
  CHECK -->|a guess would change the music| ANSWER[Every mistake at once. The draft is kept, nothing is rendered]
  CHECK -->|clean, or mended and said| TIME[Lay sections on a timeline of bars and seconds]
  TIME --> NOTES[Notes of each part: text, steps, followed chords, feel]
  NOTES --> PARTS[Render each changed part dry, on the pool]
  PARTS --> LEVEL[Measure each part, place it by role]
  LEVEL --> SC[Score: clips, strips, spaces, lanes]
  SC --> MIX[The score's renderer on the headless context]
  MIX --> FOLD[Fold the tail over the start when it loops]
  FOLD --> MASTER[Bring to the target loudness under the peak, a loop with its own end before it]
  MASTER --> OUT[A new version: WAV, document, report, picture]
```

How a tool call that takes long is answered:

```mermaid
sequenceDiagram
  participant C as Client
  participant S as MCP server
  participant J as Job, known by its content
  C->>S: tools/call make_music with a piece
  S->>J: start
  J-->>S: progress
  S-->>C: notifications/progress, when the client gave a token
  alt done within 40 s
    J-->>S: files and report
    S-->>C: result
  else still working
    S-->>C: result: 5 of 8 parts, ask again by the piece's name
    C->>S: tools/call make_music with the piece's name
    S->>J: join
    J-->>S: files and report
    S-->>C: result
  end
```

How a game's music changes:

```mermaid
stateDiagram-v2
  [*] --> Silent
  Silent --> Playing: music asked for
  Playing --> Wished: other music asked for
  Wished --> Playing: asked back within the dwell
  Wished --> Ending: the wish has held, and the phrase is about to end or the longest wait is over
  Ending --> Gap: the phrase has ended, its tail rings
  Gap --> Playing: the gap has passed
  Playing --> Stepped: a stinger plays
  Stepped --> Playing: the stinger is over
  Playing --> Silent: no music asked for
```

What happens to a file in a scan:

```mermaid
stateDiagram-v2
  [*] --> Seen: found in a scanned folder
  Seen --> Known: path, size and time unchanged
  Seen --> Read: new or changed
  Seen --> Passed: not sound, too long, or not on this disk
  Read --> Labelled: person, file, name, sound
  Read --> Unreadable: kept with the reason, tried again when it changes
  Labelled --> Known
  Known --> Away: not at its place, or its folder is gone
  Away --> Known: the same sound is found again
  Known --> Corrected: a person or a model says what it is
```

What a model writes. A piece, and a change to it:

```json
{
  "format": 1,
  "title": "Harbour at six",
  "tempo": 84,
  "key": "D minor",
  "parts": {
    "keys": { "sound": "felt-piano", "preset": "Close and creaky", "send": { "hall": -12 } },
    "bass": { "sound": "string-bass", "level": -1 },
    "drums": { "sound": "drum-kit", "preset": "Brushed" },
    "rain": { "sound": "sound:rain-steady", "role": "texture" }
  },
  "spaces": { "hall": { "device": "hall-reverb", "preset": "Dark hall" } },
  "sections": {
    "A": {
      "bars": 4,
      "chords": "Dm9 | Bbmaj7 | F6 | C6/9",
      "play": {
        "keys": "D4:1 F4:0.5 A4:0.5 C5:2 | D5:1.5 C5:0.5 A4:2 | [F4 A4 D5]:4 | r:1 G4:1 A4:2",
        "bass": { "follow": "bass" },
        "drums": { "steps": { "kick": "x.....x.x.......", "snare": "....x.......x..." } },
        "rain": { "hold": true }
      }
    },
    "B": { "like": "A", "chords": "Gm9 | Dm9 | Bbmaj7 | A7", "play": { "drums": "off" } }
  },
  "form": "A A B A",
  "mix": { "loudness": -16 }
}
```

```json
{ "from": "harbour-at-six@1", "change": { "parts": { "bass": { "level": -4 } } } }
```

A sound:

```json
{
  "format": 1,
  "title": "Heavy door shuts",
  "from": "door-close",
  "layers": { "latch": { "kind": "struck", "material": "metal", "size": 0.1, "at": 0.11, "level": -12 } },
  "space": "small room",
  "variations": 4
}
```

A bank, and a script to rehearse it:

```json
{
  "format": 1,
  "sounds": { "step": { "sound": "footstep-gravel", "variations": 6, "gap": 0.12, "voices": 2, "placed": true } },
  "music": { "town": { "piece": "harbour-at-six", "layers": { "beat": { "parts": ["drums"], "when": { "work": 0.4 } } } } },
  "ambience": { "quay": { "beds": { "sea": { "sound": "sea-calm" } }, "now_and_then": { "gull": { "every": [8, 30] } } } },
  "rooms": { "cellar": { "space": "stone cellar", "muffle": 0.6 } },
  "dials": { "work": 0 }
}
```

```json
{
  "seconds": 40,
  "events": [
    { "at": 0, "music": "town", "ambience": "quay" },
    { "at": 6, "play": "step", "x": -0.4, "distance": 3 },
    { "at": 12, "dial": "work", "to": 1 },
    { "at": 25, "room": "cellar" }
  ]
}
```

### The tools

| Tool | What it is for | May |
|---|---|---|
| `music_guide` | one page of how to use the rest, by topic | read |
| `find_sounds` | instruments, presets, effects, starting recipes, made sounds, library sounds and free libraries by words, filters or likeness | read |
| `describe_sounds` | controls, presets, range and facts of up to six of them, or the document and versions of something made | read |
| `make_music` | a piece, or a change to one; a check with no render when asked | write in the output folder |
| `make_sound` | a sound effect, or a change to one | write in the output folder |
| `measure_audio` | the report on anything made, anything in the library or a file, the whole or a stretch of it, or two of them compared | read |
| `sound_folders` | what folders the library has, how many sounds of each kind, and how far a scan is | read |
| `add_sounds` | add a folder or a file, scan again, forget one | open the place named, write in the index |
| `fetch_sounds` | one link to a sound, or one free library by its name | reach the network, write in the output folder |
| `label_sound` | correct what a library sound is, or tag it | write in the index |
| `rehearse_game_audio` | run a bank from a script of timed cues | write in the output folder |
| `bake_game_audio` | render a bank to files and a manifest for a game | write in the output folder |

### Assumptions

The owner settled nothing beyond the request. These are readings and choices made for him, each of which he can overturn:

- "The game engine" is the audio engine of the owner's game: its mixer, music director, ambience, placement and effects. The simulation engine of that game stays where it is.
- That game composes its music while it plays. The composing stays in the game, and the player of KTD16 is what it would move onto.
- "Including some sample libraries" is met by the person's own folders and by the free libraries of R35. No recorded sound ships inside the package.
- The machinery of that engine may be public, since live-mix is. Its content may not (R28).
- A model writes notes and recipes and the engine plays them. This is not text in and a finished recording out.
- "Maybe link it to Splice" is met by Splice's own MCP server beside this one, a link or a file it returns, and a scan of the folder its desktop app fills.
- Files are the product. Nothing plays through the speakers of the machine the tools run on.
- Defaults a person can change: 48 kHz, 24 bits, stereo, -16 LUFS for music with peaks under -1 dBTP, ten minutes a piece at most, files in `~/live-mix` for the MCP server and in `./live-mix` for the command line.

### Risks

| Risk | What is done about it |
|---|---|
| The headless context sounds unlike a browser | Each node and a whole score are rendered both ways and compared in the browser suite (U1, U2). The compressor, whose knee the standard leaves open, follows the browsers' own published source step by step |
| New entries move device code into chunks that cannot find their files | KTD22, `pack:check`, and the packed tarball installed and run from an empty folder |
| The formats read well here and badly to a model | Pieces with slips in them are the first tests of U4, and models with nothing but the tools try the first of them before anything else is built on the format (U14), and all of them before the merge |
| A scan labels a whole library wrongly | The source and confidence of each field, measured accuracy in the docs, and corrections that last. The floors are held on stock instruments, which are in tune and on the grid, so one recorded instrument is measured as well and the docs say what was not |
| A model spends a person's Splice credits | The guide says to search first, name the cost and ask. live-mix itself can spend nothing |
| What Splice's server returns is known from third parties only | Both a link and a file are taken in, and the docs say no real account was tried |
| A link handed to `fetch_sounds` reaches something private | KTD21 |
| A sample pack leads a scan to files outside the folders named | Every path a pack brings is followed to its real place and opened only inside a named folder (U9) |
| A free library moves or changes at its address | The list is data in one file, a fetch that finds nothing says so with the address, and the docs say which were fetched here |
| Names of files are text a stranger wrote | They are cut to length, shown as data, and never run through a shell |
| Rendering and mixing long pieces takes memory: eight stereo parts of five minutes are 920 MB | Nothing is rendered or held where a part is silent, a part with two equal channels is held as one, held renders have a budget (KTD10), and a piece has a longest length |
| Baked music is too heavy for a page: three pieces of two minutes in three layers are 310 MB as WAV | Compressed files when `ffmpeg` is there, the size in the bake's answer, a budget in the loader, and notes played live as the other way (KTD16) |
| Something of the private game slips into the public repository | Before every push, the added lines, the file names and the commit messages are read against a list of words kept outside the repository (R28) |

### Deferred / Open Questions

None of these stops the work. Each needs something this environment does not have.

- What Splice's server returns for a download, and from which host, is known from third parties only. It needs a real account.
- How well the scan labels a person's own collection. The floors are held on sounds made or recorded here, and only the owner's folders can show the rest.
- Whether the pieces, the effects and the game's sound are good. That needs an ear.

### Sources

- `docs/agent-authored-scores.md` and `src/agent/authoring/`: the precedent for a format a model writes, and `render_session` in it, which answers "rendering" and never says more, is the pattern to avoid.
- `src/dsp/patch-render.ts`, `src/core/render/OfflineRenderer.ts`, `src/core/worklet-node.ts`: the seams the headless engine uses.
- `src/core/render/encode.ts:241-266`: `decodeWav` reads 8-bit and 32-bit whole-number files as 24-bit, so the library needs a decoder of its own.
- [Splice's MCP server](https://support.splice.com/en/articles/14442749-getting-started-with-the-splice-mcp-server-beta) and [where Splice keeps its files](https://support.splice.com/en/articles/8652662-where-is-my-splice-folder). What its download returns is from two third-party listings, [one](https://docs.composio.dev/toolkits/splice_mcp.md) and [another](https://docs.scalekit.com/agentkit/connectors/splicemcp/). All read on 2026-12-13.
- The MCP revision of 2026-07-28: [what changed](https://modelcontextprotocol.io/specification/2026-07-28/changelog.md) and [the stdio transport](https://modelcontextprotocol.io/specification/2026-07-28/basic/transports/stdio.md).
- The MCP client libraries give up on a call after [60 seconds unless told otherwise](https://ts.sdk.modelcontextprotocol.io/types/shared_protocol.RequestOptions.html).

---

## Output Structure

```text
src/headless/           the entry ./headless
  context/              the offline audio context
  music/                notes, chords, steps, following, feel
  piece/                the piece: format, check, compile, levels, render
  sound/                the sound recipe: format, kinds of layer, render
    bank/               the starting recipes
  report/               measures, masking, words, picture
  catalogue/            facts, synonyms, find, describe
  game/                 bake a bank, rehearse it
  tools/                the tools and the guide
src/library/            the entry ./library: decode, label, index, search, fit
src/game/               the entry ./game: the engine a game runs
src/node/               the entry ./node: files, pool, scan, command line, MCP
```

---

## Implementation Units

| Unit | Title | Key paths | Depends on |
|---|---|---|---|
| U1 | The offline audio context | `src/headless/context/` | none |
| U2 | The engine in Node | `src/dsp/assets.ts`, `src/node/`, `scripts/` | U1 |
| U3 | Writing music | `src/headless/music/` | none |
| U4 | The piece | `src/headless/piece/` | U2, U3 |
| U5 | The report and the picture | `src/headless/report/` | U4 |
| U14 | The first tools, tried by models | `src/headless/tools/`, `src/node/` | U5 |
| U6 | Sound recipes and their bank | `src/headless/sound/` | U2 |
| U7 | Finding a sound | `src/headless/catalogue/` | U4, U6 |
| U8 | The library | `src/library/` | none |
| U9 | The library on disk | `src/node/library/` | U2, U8 |
| U10 | The game engine | `src/game/` | U1, U2 |
| U11 | Banks: baked and rehearsed | `src/headless/game/` | U4, U5, U6, U10 |
| U12 | All the tools, MCP and the command line | `src/headless/tools/`, `src/node/` | U6 to U11, U14 |
| U13 | Docs, examples and the release note | `docs/`, `README.md`, `examples/` | all |

### U1. The offline audio context

- **Goal:** an `OfflineAudioContext` in TypeScript that live-mix's engine, worklets and WebAssembly devices run on unchanged.
- **Requirements:** R1, R5, R7, R33. KTD1, KTD2.
- **Dependencies:** none.
- **Files:** `src/headless/context/` (`buffer.ts`, `param.ts`, `node.ts`, `fft.ts`, `worklet.ts`, `context.ts`, `index.ts`, and one file per family of nodes under `nodes/`); tests in `src/headless/__tests__/context-*.test.ts`; `browser-tests/harness/headless.ts`, `browser-tests/specs/headless.spec.ts`.
- **Approach:** the nodes the engine creates and no others: gain, biquad, delay, buffer source, oscillator, constant source, shaper, stereo panner, convolver, compressor, analyser, channel splitter and merger, worklet. A media element source throws, as it can play in real time only. The render walks the graph once in order per block, pulling only what reaches the destination or an analyser. `suspend` and `resume` stop at block boundaries. The context registers itself with `setWorkletNodeConstructor`. It hands the thread back by `sliceMs`, takes an `AbortSignal`, and reports progress. A host can give it a clock, and a message posted before the render then carries that clock's time. The transform is the package's own (`src/core/devices/native/cleanup/fft.ts`).
- **Patterns to follow:** `src/testing` for how the engine's use of the API is already modelled; `src/core/worklet-node.ts`; `compressorNodeCurve` in `src/core/devices/native/Compressor.ts` for the compressor's static curve.
- **Execution note:** build the parameter timeline first, against worked values from the standard, since every node reads it.
- **Test scenarios:**
  - A gain set to 0.5 halves a buffer; a linear ramp from 0 to 1 over 100 ms has the standard's value at each frame.
  - `setTargetAtTime` then `cancelAndHoldAtTime` holds the value reached at that time.
  - A value curve and an overlapping event raise the standard's error.
  - A buffer source started between two frames begins there, loops between its loop points, plays at a rate of 1.5 with interpolation, and fires `onended` once.
  - A mono source into a stereo gain is the same in both channels; a stereo source into a mono input is the mean of both.
  - A delay in a cycle works; a cycle without a delay is silent, and so are the nodes in it.
  - A convolver with an impulse of one sample returns its input at the standard's normalising scale; a long impulse equals direct convolution.
  - A worklet receives messages sent before and during the render at the next block, in order, and its answers arrive before the block after.
  - With a clock, a message posted before the render at 1.5 s reaches its worklet at the first block at or after 1.5 s, and one posted at zero is there from the first block.
  - Two contexts of different rates rendered in turn do not see each other's worklet globals.
  - Two renders of the same graph are equal sample for sample.
  - An abort in the middle of a render rejects and leaves no timer behind.
  - In Chromium, each node's output nulls against the headless one to its tolerance.
- **Verification:** the unit tests pass, and the browser spec prints the null of each node.

### U2. The engine in Node

- **Goal:** `renderPatch`, `renderScore` and the whole device bank run from the built package in plain Node, with parts spread over threads.
- **Requirements:** R1, R5, R7, R33. KTD3, KTD6, KTD7, KTD10, KTD22.
- **Dependencies:** U1.
- **Files:** `src/dsp/assets.ts`, `src/headless/index.ts`, `src/headless/render.ts`, `src/node/index.ts`, `src/node/files.ts`, `src/node/pool.ts`, `src/node/pool-worker.ts`, `scripts/build.mjs`, `scripts/check-pack.mjs`, `package.json`, `typedoc.json`, `examples/tsconfig.json`, `browser-tests/tsconfig.json`, `src/__tests__/public-entry.test.ts`; tests in `src/headless/__tests__/render-score.test.ts`, `src/headless/__tests__/support.ts`, `src/node/__tests__/pool.test.ts`.
- **Approach:** the asset reader of KTD3. The headless score render uses the builder behind `renderScore`, hands the context the engine's clock so that messages carry their time, and registers `convolver-reverb` with seeded noise. Four new entries (`./headless`, `./library`, `./game`, `./node`) and a `bin`. `node:` modules are external and reached by `./node` alone. The pool takes jobs by name with transferable results, starts threads when they are first needed, ends them when idle so a script can exit, and runs inline when asked. `check-pack` learns that no entry but `./node` reaches a Node module.
- **Patterns to follow:** `src/dsp/__tests__/render-support.ts` for reading modules from disk in tests.
- **Test scenarios:**
  - A score with two clips, a send to a plate reverb, one to a `convolver-reverb`, a lane on a filter and a true-peak limiter on the master renders in Node, is not silent, and is the same twice.
  - A lane on a WebAssembly effect's control, the auto-filter's cutoff from low to high, leaves the end of the render brighter than its start.
  - A score of the same kind in Chromium and on the headless context nulls to the tolerance of the Verification Contract. Its lanes are on strips and native devices alone, because a browser leaves a WebAssembly control still.
  - The worklet ducker turns a bed down while a voice sounds.
  - A job that throws in the pool rejects with its message, and the pool still takes the next one.
  - Cancelling a job frees its thread.
  - Importing every new entry in Node touches no `window` and starts nothing.
  - The packed tarball, installed in an empty folder, renders a score and a patch.
  - An entry for browsers that reaches `node:fs` fails `pack:check`.
- **Verification:** `pnpm build && pnpm pack:check` pass, and the install check runs from an empty folder.

### U3. Writing music

- **Goal:** the notation of a piece turns into exact notes.
- **Requirements:** R3, R6, R7. KTD5, KTD10.
- **Dependencies:** none.
- **Files:** `src/headless/music/` (`pitch.ts`, `chords.ts`, `notes.ts`, `steps.ts`, `follow.ts`, `feel.ts`, `motif.ts`); tests beside them in `src/headless/__tests__/music-*.test.ts`.
- **Approach:** each reader returns notes in beats and a list of issues with a bar and the text it read, and never throws on what a model wrote. Chords are read as ASCII and with the signs the library writes. Following gives held chords with the smallest movement between voicings, pulses, arpeggios, strums and bass lines. Feel adds swing, small shifts in time and level, seeded by place. Motifs can be named, moved by scale steps, turned upside down, reversed and stretched.
- **Patterns to follow:** `parseKey` in `src/dsp/zones/report.ts`; `keyChord` and `FACTORY_MODES` in `src/dsp/factory/key.ts`; `seededRandom`.
- **Test scenarios:**
  - `D4:1 F4:0.5 | r:1 [D4 F4 A4]:2@80` gives the notes, rests, chord and velocity it says, in beats.
  - Fractions (`1/3`), ties, `(…)*2` and an omitted length read as documented.
  - A bar of five beats in 4/4 is an issue naming the bar and both numbers; a bar of three is padded and said.
  - Three bars of 7/8 and a pickup bar land where they should.
  - `Dm9`, `F#m7b5`, `Bb13`, `C6/9`, `Gsus4`, `E7#9`, `A/C#` give the right pitch classes and bass; `H7` is an issue with the nearest readings.
  - A held chord progression never moves a voice further than the nearest chord tone allows, and keeps within the instrument's range.
  - Steps `x.x.` at sixteenths give hits at 0 and 0.5 beats; `-` is a rest; `X` is louder than `x`, and `o` softer.
  - The same seed gives the same feel; a note added in bar 8 leaves bars 1 to 7 as they were.
  - A motif moved up two scale steps stays in the key.
- **Verification:** the tests pass, and the examples of the notation in `docs/pieces.md` are read by the same tests.

### U4. The piece

- **Goal:** one call turns a piece into a balanced, finished mix, or into a full list of what is wrong with it.
- **Requirements:** R1 to R9. KTD4 to KTD8, KTD10.
- **Dependencies:** U2, U3.
- **Files:** `src/headless/piece/` (`format.ts`, `schema.ts`, `check.ts`, `change.ts`, `timeline.ts`, `sounds.ts`, `parts.ts`, `roles.ts`, `compile.ts`, `render.ts`), `src/dsp/patch-render.ts`; tests in `src/headless/__tests__/piece-*.test.ts`.
- **Approach:** `sounds.ts` turns what a part names into something that can be rendered, through a resolver the host gives for library sounds and files, so this unit needs neither U6 nor U8 to be built. Sampled sounds in a part are mixed into the part's own buffer with pitch by interpolation and one sound choking another. Moves and ducking become lanes. A move of a part's own instrument goes to `renderPatch` by its new option. A loop renders past its end, folds the tail over the start, and is limited with its own last seconds placed before it and cut off again. `roles.ts` gives each stock instrument its role.
- **Execution note:** begin with about ten pieces that each have a slip in them and the exact answer each should get. They are the first tests and the body of the guide.
- **Test scenarios:**
  - Covers AE1. Two mistakes in one piece are both listed, with paths, bars and nearest names, and nothing is rendered.
  - Covers AE2. A one-bar pattern fills a four-bar section, and the answer says so.
  - Covers AE3. A change of one level renders no part again; a change of one note renders one part.
  - Covers AE10. A move of a WebAssembly effect's control is heard, and so is a move of a control of the part's own instrument.
  - Covers AE11. `"off"` rests a part in a section that follows another, `null` brings it back, and a `null` in a whole piece is read as `"off"` and said.
  - A piece or a change with a `__proto__`, `constructor` or `prototype` key at any depth is refused, and no object's prototype has changed.
  - A piece with a pad, a bass and drums and no levels puts each part within 1.5 dB of its role's place, and the file at the target loudness within 0.5 LU and under the peak.
  - Kick, snare, hats and shaker as four parts land together within 1.5 dB of where one drum part would.
  - Every stock instrument has a role.
  - A change with `null` takes a part away, and a section that still plays it is an issue.
  - `B` written as like `A` with other chords plays A's parts over B's chords.
  - A tempo that changes at bar 9 puts bar 10 at the right second, and a lane across the change follows.
  - A looped piece joined to itself has no step at the join, and its tail is heard at its start. A held pad is at one level within 0.5 dB on both sides of the join while a hit just before it keeps the limiter working.
  - A part that rests for a minute holds no samples for that minute.
  - `duck` by the kick turns the pad down at each kick and lets it back.
  - The same piece renders equal twice, and a part is unchanged when another part's notes change.
  - A piece past the longest length, with no parts, or whose form names no section is refused in words.
  - Many pieces made in one process stay under the budget of held renders, and the one at hand keeps its own.
- **Verification:** an eight-part piece of three minutes renders within the time of the success criterion, printed by `scripts/measure-headless.mjs`.

### U5. The report and the picture

- **Goal:** a model is told what it made in words it can act on.
- **Requirements:** R13, R14, R15. KTD11.
- **Dependencies:** U4.
- **Files:** `src/headless/report/` (`measures.ts`, `masking.ts`, `problems.ts`, `words.ts`, `compare.ts`, `picture.ts`, `png.ts`, `letters.ts`); tests in `src/headless/__tests__/report-*.test.ts`.
- **Approach:** one `Report` object, one function that writes it as text, the whole of it as JSON beside the sound. Problems are codes in a closed set: a silent part, a hidden part, a part far from its place, a crowded low end, a target missed, a peak over the ceiling, an ending cut off, an empty section. Notes outside chord and key are information with a bar and a beat. The notes give repetition, density and rests. The PNG writer and its small letters are the package's own, squeezed by the platform's `CompressionStream`, and come last and small.
- **Patterns to follow:** `src/analysis` for every measure it already has.
- **Test scenarios:**
  - A part muted by its level raises "silent" with its name; a pad 12 dB over a bass in the same band raises "hidden" with the band and the sections; each carries a change that, applied, clears it.
  - Five clean pieces raise no problem.
  - A wrong note is listed with bar and beat and is not a problem.
  - An effect of 200 ms has a peak and a loudest 50 ms and no invented loudness.
  - The text of a piece of eight parts and five sections stays under its limit.
  - A file against itself with 3 dB less compares as 3 dB less and nothing else.
  - The picture decodes as a PNG of its stated size, with each part's name and bars.
- **Verification:** the planted faults and the clean pieces both pass.

### U14. The first tools, tried by models

- **Goal:** a model writes a piece from the tools alone before anything else is built on the format, and the owner has something to hear.
- **Requirements:** R29, R30, R32. KTD18, KTD19, KTD20.
- **Dependencies:** U5.
- **Files:** `src/headless/tools/` (`tool.ts`, `host.ts`, `list.ts`, `music-guide.ts`, `make-music.ts`, `measure-audio.ts`, `guide/pieces.ts`), `src/node/` (`mcp.ts`, `jobs.ts`, `output.ts`, `host.ts`); tests in `src/headless/__tests__/tools-*.test.ts`, `src/node/__tests__/mcp.test.ts`, `src/node/__tests__/output.test.ts`.
- **Approach:** the list, the guide's page for pieces and the server with three tools: `music_guide`, `make_music`, `measure_audio`. Two models, one large and one small, get them with a brief each and nothing else. What they misread is mended in the format, the messages or the guide, and the trial is run again. The owner is sent what they made, with no answer waited for. U6, U7 and U11 begin once the format has held. Each later unit brings its own tools to the list.
- **Test scenarios:**
  - A client of 2025-06-18 and one of 2026-07-28 each list the tools and call one, and an unknown version is answered as the protocol says.
  - Covers AE9. A call that outlives its limit answers with how far it is, and the next one joins it.
  - A line that is not JSON is answered with an error, and the next one still works.
  - A title of `../../x`, of only signs, and of 300 characters each give a safe folder name.
- **Verification:** both models end with a piece on disk whose report has no problem left or says why one stays, and the docs say what they got wrong at first.

### U6. Sound recipes and their bank

- **Goal:** a sound effect from words a model already has for it.
- **Requirements:** R10, R11, R12. KTD9, KTD10.
- **Dependencies:** U2.
- **Files:** `src/headless/sound/` (`format.ts`, `schema.ts`, `check.ts`, `shape.ts`, `kinds/*.ts`, `render.ts`, `spaces.ts`, `bank/*.ts`); tests in `src/headless/__tests__/sound-*.test.ts`.
- **Approach:** a recipe is layers by name, each a kind with plain handles (material, size, hardness, brightness, wetness, speed) and common fields (at, level, pan, envelope, filter, repeats, effects), then a space, a length and variations. Handles can be a number or a move between numbers. A loop's noise and grains are made round the loop, so it joins. A starting recipe is a recipe, and `from` is the same merge as a piece's change, under the same rule for names. A recipe is kept with its layers written out, so it does not change when the bank does. A loop that meets the limiter meets it as a looped piece does.
- **Patterns to follow:** the source engine's generators of textures and struck sounds, generalised (R28); `varySound` in `src/dsp/factory/vary.ts`.
- **Test scenarios:**
  - Every starting recipe renders, is finite, starts and ends at zero or loops, is neither silent nor over its peak, and holds its tags and its length.
  - Each recipe that loops joins itself with no step and no dip in level at the join.
  - Four variations differ from each other and keep the recipe's loudness within 3 dB; the same seed gives the same four.
  - A heavier size lowers the pitch of a struck layer; a wetter step is brighter in its splash.
  - An unknown kind, an unknown handle and a layer that starts after the end are listed with nearest names.
  - A recipe from `door-close` with one layer changed keeps the others, with one layer `"off"` loses it, and a `__proto__` key in it is refused.
- **Verification:** a table of all recipes with length, peak, loudness and brightness, printed by the same script that measures the bank.

### U7. Finding a sound

- **Goal:** ordinary words find a fitting sound, and each hit says how it measures.
- **Requirements:** R16, R4. KTD12.
- **Dependencies:** U4, U6.
- **Files:** `src/headless/catalogue/` (`facts.gen.ts`, `synonyms.ts`, `entries.ts`, `find.ts`, `describe.ts`), `scripts/measure-bank.mjs`; tests in `src/headless/__tests__/catalogue-*.test.ts`.
- **Approach:** one list of entries over devices, presets, kits, effects, recipes and whatever a host adds. In Node the packs are opened for a word that none of these has, and what is found there is measured as it is returned. Words are stemmed, widened by synonyms, weighed by where they match and how rare they are, and nudged by measured words such as bright, soft and long. A search is never empty: it answers the nearest hits and says which words it could not use.
- **Execution note:** two models that are shown nothing of the bank write the requests, each with the families that would answer it, before the synonyms exist. Half of them are kept aside. The search is tuned on the other half, the figure is taken once on the half kept aside, and its misses are mended after that.
- **Test scenarios:**
  - Of the requests kept aside, at least nine in ten find a fitting sound in the first eight hits. The docs give that figure, and what the same list finds with the bank's own words alone.
  - "Harpsichord", "banjo" and "bassoon" find presets of the packs by that name, and a piece plays one.
  - "808 bass" finds a sub bass, "grand piano" the felt piano, "explosion" an impact recipe.
  - A word nobody uses answers with hits for the other words and names it as unused.
  - Filters by kind, by brightness and by length hold for every hit.
  - The facts of ten presets drawn by seed, measured again, agree with the generated file.
  - `describe` on a device lists each control with its range, default and meaning, and on a kit the names of its drums.
- **Verification:** the test prints the share of requests answered, and the docs quote it.

### U8. The library

- **Goal:** what a sound is, worked out from its file with no host and no disk.
- **Requirements:** R16 to R19, R21, R35. KTD13, KTD14, KTD15, KTD23.
- **Dependencies:** none.
- **Files:** `src/library/` (`index.ts`, `decode/wav.ts`, `decode/aiff.ts`, `decode/flac.ts`, `hear/*.ts`, `names.ts`, `judge.ts`, `entry.ts`, `library.ts`, `search.ts`, `sets.ts`, `fit.ts`); tests in `src/library/__tests__/`.
- **Approach:** decoders for WAV in every depth it comes in, AIFF and FLAC, with the chunks that hold loop points, tempo, root note and markers. Hearing gives length, loudness, brightness, attack, tail, pitch with a confidence, key, tempo with its count of beats, and whether the end joins the start. `names.ts` reads words, notes, keys and tempos from a path. `judge.ts` weighs the sources by KTD13. The library object holds entries and corrections, finds sets that form an instrument, checks their names against measured pitch by whole octaves, and searches. `.sfz` and `.dspreset` text is read by the parsers of `src/dsp/zones`, with the files it names asked of the host one by one. Fitting is KTD15.
- **Patterns to follow:** `src/core/analysis` for onsets, tempo and kind; `src/dsp/zones` for instruments; `src/separation/resample.ts`.
- **Test scenarios:**
  - WAV at 8, 16, 24 and 32 bits, whole numbers and floats, mono and stereo, with odd chunks between, decodes to the same sine within its depth.
  - AIFF, AIFC in both byte orders and FLAC written by `ffmpeg` decode to the samples they were made from.
  - A cut-off file, an empty file and a text file named `.wav` are refused with a reason and no crash.
  - `Kick_Deep_01.wav`, `DUSTY_hat-loop_92bpm.wav`, `Pad Warm Am 120.wav`, `vox chop C#min.wav` and a folder named `Snares` are read for what they say; `Amen` is not A minor, and `B2B` is not a note.
  - A tempo in the file beats one in the name, and the disagreement is kept.
  - A kick of nine seconds is marked as doubtful.
  - A looped tone at F#3, named for F#, whose file says 60, is F#3; one at C4 whose file says 60 is C4.
  - Each stock kit's drums and forty presets, rendered and named with numbers only, give loops, pitches and tempos at the floors of the Verification Contract.
  - Covers AE5. A drum loop fitted from 120 to 96 has its onsets on the grid within 5 ms and the spectrum of each hit unchanged.
  - A sustained chord stretched by 10 percent keeps its pitch within 5 cents and its level within 1 dB.
  - A loop that would need 60 percent is refused, and says which would fit.
  - Twelve files named by note make one instrument; a set named an octave off is moved and said.
  - An `.sfz` with an include and a default path, and a `.dspreset`, each become one instrument that plays the right file for a note and a velocity.
  - "Dusty snare", "warm pad in D minor" and "like this one" rank as a person would expect on a made library.
- **Verification:** `scripts/measure-library.mjs` prints the table of accuracy that the docs carry.

### U9. The library on disk

- **Goal:** a person names a folder once and has a library from then on.
- **Requirements:** R17 to R22, R35. KTD7, KTD14, KTD21, KTD23.
- **Dependencies:** U2, U8.
- **Files:** `src/node/library/` (`scan.ts`, `store.ts`, `places.ts`, `inside.ts`, `ffmpeg.ts`, `take-in.ts`, `free-libraries.ts`, `unpack.ts`); tests in `src/node/__tests__/library-*.test.ts`.
- **Approach:** a walk lists files and their headers first, so a library can be searched by name within moments, then the pool hears them. What a search is about to return is read first, so that every id it gives is final. `inside.ts` follows every path to its real place, links met on the walk and whatever an instrument file names (samples, includes, default paths), and opens it only inside a folder the person named. What lies outside is counted and said. An instrument file becomes an entry of its own. Skipped and said by count: hidden folders, files that are only in a cloud, files of a kind nothing here reads, files longer than ten minutes. A whole disk, a home folder and a system folder are refused. `ffmpeg` is looked up in the folders of `PATH`, started by its absolute path with a list of arguments, and never through a shell. `free-libraries.ts` is the list of KTD23. `places.ts` knows where Splice's desktop app saves by default and offers it without reading it.
- **Test scenarios:**
  - Covers AE4. A correction outlives a move and a second scan.
  - A second scan of an unchanged folder reads no file; one changed file is read alone.
  - A scan stopped halfway leaves a library that opens, and goes on from there.
  - A folder that is gone keeps its entries as away, and they come back with it.
  - The same file in two folders is one sound with two places.
  - Two processes that scan at once leave a whole index, and the second says who holds it.
  - Nothing in a sample folder is created or changed by a scan, by its listing before and after.
  - A folder that holds a link to itself ends. A link to a file outside, an `.sfz` whose sample, include or default path climbs out or names a network place, and a `.dspreset` that does the same open nothing outside and are said.
  - A sound found and corrected while the scan runs has the same id and the same correction when the scan has ended.
  - Covers AE6. A piece whose sound is gone is refused with its name, its last place and the three sounds most like it.
  - A free library's archive, served by a test, is unpacked, scanned and playable, and its credit is in the report of a piece that uses it. An archive with an absolute path, a `..`, a link or a device in it writes nothing outside its folder.
  - An `http` address, a private address, a redirect to one, a page of text and a body over the limit are each refused; a good link is saved, and its address is in no file.
  - A home folder is refused in words that say what to name instead.
- **Verification:** a made folder of 2,000 files is scanned, and the docs say how long it took and on what.

### U10. The game engine

- **Goal:** the general form of the owner's game audio, as an object a game talks to.
- **Requirements:** R23, R24, R25, R27, R28, R33. KTD16, KTD17.
- **Dependencies:** U1, U2.
- **Files:** `src/game/` (`index.ts`, `bank.ts`, `gates.ts`, `held.ts`, `place.ts`, `dials.ts`, `layers.ts`, `director.ts`, `phrases.ts`, `notes.ts`, `lines.ts`, `ambience.ts`, `rooms.ts`, `mixer.ts`, `loader.ts`, `game-audio.ts`); tests in `src/game/__tests__/`.
- **Approach:** decisions first, in files that import no audio: what may play, where it sits, which phrase is next, which layers are in, which line is said. Then the mixer: buses for music, ambience, effects and voice, a near and a far room, the ducking, the ceiling. Then the object: `prepare`, `play`, `music`, `sting`, `ambience`, `dial`, `room`, `say`, volumes, `pause`, `state`, `dispose`. It takes its clock from outside, so a rehearsal can drive it. The director speaks to a phrase through one small interface: begin at a time, schedule up to a time, which layers are in, what the dials read, end at a time. `phrases.ts` plays baked files behind it, and `notes.ts` plays a list of notes on the engine's instrument tracks, with dials that turn their controls; a game can bring a third. The loader takes files that a decoder has padded by the start and length in the manifest, and keeps decoded sound under a budget, the music that plays and the music wished for always held.
- **Patterns to follow:** the source engine's own order of parts: gates and steady pan by id, far placement with a floor, the two low-passes of a wall, the dwell and the longest wait of a change of music, the lineup of layers, the line queue's patience, the voice that lasts and follows its source. Its tests say which rules came from use.
- **Execution note:** port each rule of the source engine's decisions with a test of it before any audio code.
- **Test scenarios:**
  - Covers AE7. The change waits for the phrase's end, then the gap, and is called off when the wish goes back within the dwell.
  - A wish that keeps changing every second never stops the music, and one that holds is met within the longest wait.
  - A cue inside its gap is dropped, one over its count takes the place of the quietest or is dropped by priority, and the state counts both.
  - Two variations in a row are never the same when there are more than two.
  - Covers AE12. A held cue follows the place and strength it is sent, ends when told to, and is let go when no word of it has come for a second and a half.
  - A sound further away is quieter, darker and wetter, and never under the floor; the same id sits in the same place every time.
  - A layer comes in when its dial passes the mark, leaves when it falls under it by a margin, and never in the middle of its swell.
  - Music played from notes changes at its phrase's end, loses a layer when its dial falls, and turns a control with a dial, under the same director as baked files. So does a player the test brings.
  - A spoken line turns music and ambience down and lets them back; a line whose file never comes is let go after its patience.
  - A cue while muted, hidden or stopped is dropped and not kept for later.
  - Without worklets, with a file that is missing, and with a context that will not start, nothing throws, what can play plays, and the state says what is missing.
  - The same seed gives the same choice of variations, phrases and singers.
  - In Chromium, a page with the built `./game` entry plays a baked bank, and its output has the music, the effect and the ducking.
- **Verification:** the decision tests run with no audio context, and the browser spec passes against the built entry.

### U11. Banks: baked and rehearsed

- **Goal:** a game's whole sound made and heard through in Node before a game exists.
- **Requirements:** R25, R26, R28. KTD16, KTD17.
- **Dependencies:** U4, U5, U6, U10.
- **Files:** `src/headless/game/` (`bake.ts`, `rehearse.ts`, `report.ts`); tests in `src/headless/__tests__/game-*.test.ts`.
- **Approach:** baking renders each recipe's variations, each bed as a loop, and each piece's sections and layers with their tails at the levels of the whole piece, or its notes when the bank asks for it to be played live, then writes a bank that names files in place of recipes, with the hash of what each was made from, so a second bake renders only what changed. Layers add up only when nothing they share works by level, so they are baked without the piece's limiter and without the compressors and saturators of its master and returns, lowered by one gain that keeps the loudest under full scale. The manifest holds that gain for the game to give back, and the answer names each device left out. Music and beds are written in a compressed format that browsers decode when `ffmpeg` is there, and as 16-bit WAV when it is not, with each file's start and length in frames, because an encoder pads its ends. The answer gives the bank's size to fetch and once decoded. A rehearsal loads the bank on the headless context, stops it at each tick, moves the game's clock and goes on.
- **Test scenarios:**
  - A bank with two effects, one bed and one piece of two layers bakes to files, and every name in the baked bank is a file.
  - The layers of a phrase summed are the phrase, rendered the same way, within the tolerance of a score.
  - In Chromium, a compressed phrase starts within a millisecond of the same phrase as WAV, and a compressed bed joins itself with no gap.
  - The same piece baked as notes plays in a rehearsal with the same notes at the same times.
  - A second bake with nothing changed renders nothing; one changed recipe renders one sound.
  - A bake never writes over a file that its manifest does not name.
  - A rehearsal of 40 s with a change of music, a run of steps, a dial and a room gives a file, and its report says when the music changed, how many steps were dropped and why, and how far under the voice the rest was.
  - The same rehearsal twice is the same.
  - A bank that uses a library sound says so, since the person has to be allowed to ship it.
- **Verification:** the example bank of the docs is baked and rehearsed by a test.

### U12. All the tools, MCP and the command line

- **Goal:** a model reaches all of it and learns it from the inside.
- **Requirements:** R22, R29 to R32, R35. KTD18 to KTD21.
- **Dependencies:** U6 to U11, U14.
- **Files:** `src/headless/tools/` (what is left of the twelve tools, one file each, `guide/*.ts`), `src/node/` (`cli.ts`, and the server, jobs, output and host of U14); tests in `src/headless/__tests__/tools-*.test.ts`, `src/node/__tests__/mcp.test.ts`, `src/node/__tests__/cli.test.ts`, `src/node/__tests__/output.test.ts`; `scripts/check-install.mjs`.
- **Approach:** a host interface supplies rendering, the library and the output folder, and the tools know no more. The descriptions carry the smallest complete example of what they take. The guide has one page per topic, each under 6,000 characters, with what a person might say and what to change for it. The output folder has one folder per title, with files named by version, claimed by creating them exclusively. One function in `output.ts` makes every name that becomes a path, from titles, parts, bank entries, references to earlier work and fetched sounds, and refuses what would leave the folder. The server writes nothing but protocol on its output and ends when its input does.
- **Patterns to follow:** `src/agent/jsonSchema.ts` and its exporters; the owner's dependency-free bridge for the shape of a stdio server.
- **Test scenarios:**
  - Covers AE8 and AE9.
  - Every tool's schema passes both exporters, and all of them together stay under 24,000 characters as JSON.
  - A piece sent as text in place of an object is read as JSON, and as anything else is answered with what was expected.
  - `../../x` as a title, a part's name, a bank entry, a piece to change and a fetched sound's name never leads outside the output folder.
  - Two servers on one output folder never write the same version.
  - What each tool may touch is what its hints say: the reading tools write nothing, and only `fetch_sounds` reaches the network.
  - `find_sounds` answers while `make_music` runs, cancelling a call stops its render, `"stop": true` stops one whose call was already answered, and progress rises to the end.
  - On the command line a bad piece exits with 1 and prints the same words the tool gives, and `--help` lists every tool.
  - Every example in the guide is run by a test.
- **Verification:** the official client library, installed outside the repository, drives the packed server through F1; and two models given nothing but the tools make a piece and a sound.

### U13. Docs, examples and the release note

- **Goal:** a person can set it up, and knows what was and was not tried.
- **Requirements:** R28, R34.
- **Dependencies:** all.
- **Files:** `docs/headless.md`, `docs/pieces.md`, `docs/sound-recipes.md`, `docs/sound-library.md`, `docs/game-audio.md`, `docs/mcp.md`, `docs/README.md`, `docs/contributing.md`, `docs/factory.md`, `docs/status.md`, `README.md`, `CONCEPTS.md`, `examples/readme/`, `examples/pieces/`, `examples/sounds/`, `examples/banks/`, `.changeset/`.
- **Approach:** one page per format with every field, written from the schema where it can be. Setting up the server is shown for the clients it was tried with and no others. The list of entries is updated in each place that has one. Each page ends with what was checked and where.
- **Test scenarios:** the examples on each page are files that a test renders or checks; `src/__tests__/readme-examples.test.ts` holds the README's.
- **Verification:** `pnpm check`, and the site's own check that every page of `docs/` builds, if it runs here.

---

## Verification Contract

| Gate | How | Proves |
|---|---|---|
| Types, lint, tests, build, package | `pnpm check` | every unit, R33 |
| The headless context against a browser | `pnpm test:browser` with the specs of U1, U2 and U10 | R1, R23, KTD2 |
| The package as a stranger gets it | `node scripts/check-install.mjs`: pack, install in an empty folder, render, scan, serve | R29, R33 |
| The server against the official client library | a script outside the repository, its result in `docs/mcp.md` | R29, R32 |
| Speed | `node scripts/measure-headless.mjs` | the success criterion on time |
| The scan's accuracy | `node scripts/measure-library.mjs` | the success criterion on labels |
| The search on words nobody tuned it for | the requests kept aside, once (U7) | the success criterion on search |
| A model from cold | two models, one large and one small, given the tools and a brief each, after U5 and again at the end | R30 |
| A recorded instrument | one set of recorded notes added as a folder, its labels checked against its names, and played in a piece | R21, R35 |
| Nothing of the private game | before every push: added lines, file names and commit messages read against a list of words kept outside the repository | R28 |

Tolerances for the comparison with Chromium, as the difference against the signal:

| What | At least this far under |
|---|---|
| Gain, pan, delay, buffer source at its own rate, constant, splitter and merger, an analyser's pass-through, shaper without oversampling, a worklet's own JavaScript | 100 dB |
| Biquad, convolver, buffer source at another rate | 80 dB |
| Oscillator, compressor, shaper with oversampling | 40 dB |
| A score with clips, sends, lanes on strips and native devices, and WebAssembly devices | 80 dB |

Floors for the scan, on sounds rendered from the stock instruments and named by number: loops told from one-shots 95 percent; the note of a pitched one-shot within 50 cents 95 percent; the tempo of a drum loop within 2 percent, half and double counted as right, 90 percent. What a sound is, from the sound alone, is printed with no floor.

## Definition of Done

- Every requirement is met and has a test or a measurement named against it, or the docs say plainly what is missing.
- Every gate of the Verification Contract ran, with its result in the docs, and a gate that could not run here is named with the reason.
- `pnpm check` passes on the branch with `main` brought in.
- Each unit's test scenarios exist as tests. A test is not skipped, weakened or left out.
- Code of attempts that were given up is gone from the diff, with scratch files and debugging.
- The new docs, the README and the glossary use the package's own words, name no product except where the code or the setup connects to it, and compare the package with nothing.
- The owner has audio files to listen to, and is told that nobody has listened to them.
