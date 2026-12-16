---
title: The Report Answers to an Ear - Plan
type: feat
date: 2026-12-15
artifact_contract: ce-unified-plan/v1
product_contract_source: ce-plan-bootstrap
execution: code
---

# The Report Answers to an Ear - Plan

## Goal Capsule

- Objective: whoever has a model make music with live-mix can hear in half a minute whether what the model was told about it is true, can say so once, and is offered better sounds and better advice the next time.
- Means: five additions to the headless engine, one for each thing the report lacks: proof that it can be wrong (KTD3, KTD4), a time for each thing it says (KTD5, KTD6), recordings to be read beside (KTD8), fixed passages to judge a sound by (KTD10, KTD11), and the person's answer kept beside it (KTD12, KTD13).
- Authority: the owner's request, then this plan's Requirements, then `AGENTS.md`, then `docs/plans/2026-12-13-1802-feat-headless-engine-for-llms-plan.md` for everything of the headless engine that this plan does not change, then the Planning Contract.
- Stop conditions: a piece that rendered before this work would have to sound different after it; the text of a report could not stay within the two limits its tests hold today, 3,800 characters for the longest one there is and 2,500 for each piece with nothing wrong; `pnpm check` cannot pass without skipping or weakening a test.
- Execution profile: one delivery on one branch, `claude/project-thread-9gqhfo`, which stands on the headless engine's own branch. No pull request (KTD1). What is shared is built first (U1), then five units side by side (KTD2), then the join (U7).
- Nobody can listen in this environment. The work measures what it makes and says so.

---

## Product Contract

### Summary

A report says what is wrong with a piece and what answers it. This adds what it takes to believe one. Every claim it makes gets a test that takes away the thing it measures, and a survey counts how often a planted fault goes unnoticed. Every problem says when it is heard, and a tool cuts those seconds into one short file a person can answer yes or no to. A piece can be read beside recordings a person chose, kept as numbers. Sounds are judged through passages that never change, and one that was rejected is not offered again. What the person answers is kept beside what the report said, so the report has a score, and it says what it did not look at.

### Problem Frame

Whoever makes a piece here works from a report and hears nothing. A person listens at the end, and what they say changes the next piece and nothing else.

Five things stand in the way. A report names a part and a section, and seldom a second, so checking one line of it means listening to the whole piece. It holds every mix against one even slope of 4.5 dB an octave (`FALLS` in `src/headless/report/whole.ts`), whatever kind of music it is. It measures loudness, peaks, masking and written notes, and says nothing of what it cannot measure, so silence reads as approval. A sound is chosen by words and by measured facts, and the person who finds it cheap says so again in the next piece. And nobody has counted how strong a fault has to be before the report speaks of it.

What is proven so far is one-sided. `src/headless/__tests__/report-planted.test.ts` plants nineteen faults, requires each to be named, and requires the change that the report names to clear it. Each row of `report-remarks.test.ts` has a piece of which the remark is not made. So each code has been seen to come and to go. The figures have not: nothing requires the range, the width, the balance or a part's loudness to move when what they measure is taken away. Nor is it known from which strength each code speaks.

### Requirements

**The report held to account**

- R1. For every problem, every remark and every figure of a report there is a test that takes away what it measures and requires that one to change. A code or a figure without such a test does not compile.
- R2. Faults are planted at rising strengths in every piece that is known to be good, and the docs say from which strength each is named and how often the report stayed silent.
- R3. The detectors' own code is changed one line at a time, and the docs say how many of those changes the tests noticed. A test that noticed none it should have is mended.

**When**

- R4. A problem or a remark that is heard somewhere says when, the worst place first, with the section, the bar and the beat where there are any. One that is about all of a piece has no time. A part that cannot be heard for two bars is a problem too, and not only one that cannot be heard over a whole section.
- R5. The text of a report names the worst time of each problem it tells in full.
- R6. A person gets the seconds in doubt of a piece as one short file, about 25 seconds unless asked otherwise, each announced by its number and at the level it has in the piece.
- R7. The answer to that names for each number its time in the piece and a question that can be answered with yes or no. Where one place was spoilt on purpose (R18) the times are told with the truth, once the answers are kept, because they would tell the places apart.
- R8. What came near to being a problem is in the report as data, with its time, and is in such a file when there is room.

**Beside what**

- R9. A profile is made from recordings a person names, can be added to, listed and forgotten, and holds numbers and a count: no name, no place and no sound of a recording.
- R10. A report is read beside a profile when a piece is made or at any time after, with nothing rendered or measured again, and says each time what it is read beside.
- R11. A version made from one that was read beside a profile is read beside the same one, until another is named.
- R12. The report says when the loudness that was asked and the density of those recordings cannot both be had from what the piece is made of, and how many decibels lie between.

**By ear**

- R13. Up to six sounds are heard through one passage for their role that changes in nothing but the sound, in one numbered file.
- R14. A rejection is kept with its reason and what it was heard in, for one sound, for one preset of an instrument, or for a whole folder, series or instrument, until it is lifted.
- R15. A search leaves out what was rejected, sets back what lies beside it, and says how many it left out and why. That holds where a piece asks for a sound in words, too. A piece that names such a sound by its id or its whole name is made, and is told so.

**How often it was right**

- R16. What a person says of a work is kept in their own words beside what the report said of that very version, with a label for each thing they spoke of.
- R17. The score says for each code how often the person heard it too, did not, or said nothing, how often they complained and the report was silent, and which complaints nothing looks for.
- R18. A file of seconds can hold one that was spoilt on purpose and one in which nothing was found. Neither is told apart until the answers are kept, and the person is told beforehand that this is done.
- R19. A remark that this person has mostly not heard says so and comes after the others.
- R20. A report says what was not looked at in this piece.

**All of it**

- R21. Everything is new and optional: a piece that rendered before gives the same samples, a report that was kept before can still be read, and no existing call changes what it takes.
- R22. Profiles, verdicts and rejections stay on the person's computer, outside the folder that what is made goes to, and nothing of them is sent anywhere.
- R23. The new tools are four, each under 1,500 characters as a client sees it.
- R24. The docs say what ran, where, and what nobody has heard.

### Success Criteria

- A person who reads one line of a report can hear the place it speaks of within one minute, without the document and without a program that edits sound.
- The survey's table in the docs has a figure for every fault at every strength, the ones that were missed included.
- Of the one-line changes to the detectors, at least nine in ten are noticed by a test, and the docs list the others by name.
- A sound that was rejected once is not in the first eight hits of any search that would have found it.

### Key Flows

- F1. A piece is checked by ear
  - **Trigger:** a report has no problem left, or one that the model doubts.
  - **Steps:** the model asks for the seconds in doubt; the person hears one short file and answers by number; the answers are kept; the score moves; the next report orders its remarks by it.
  - **Covered by:** R4 to R8, R16 to R19.
- F2. A sound is chosen by ear
  - **Trigger:** a piece needs an instrument, and several would do.
  - **Steps:** the model finds up to six; they are heard through one passage; the person says which, and which never again; the next search leaves those out.
  - **Covered by:** R13 to R16.
- F3. A piece is brought near to recordings
  - **Trigger:** a person names recordings they want it to stand beside.
  - **Steps:** a profile is made of them; a piece is made or measured beside it; the report says where it lies outside what those recordings span; the next version is read beside the same.
  - **Covered by:** R9 to R12.

### Acceptance Examples

- AE1. Covers R4, R5.
  - **Given:** a piece in which a pad is covered in the third and fourth bar of section B and nowhere else.
  - **When:** its report is read.
  - **Then:** `hidden_part` has a time inside those two bars, the text says the clock time and the bar, and no time lies in A.
- AE2. Covers R4.
  - **Given:** a piece in which nothing stands in a room.
  - **When:** its report is read.
  - **Then:** `dry` is said with no time.
- AE3. Covers R6, R7.
  - **Given:** a piece of three minutes with two problems and three remarks that have times.
  - **When:** its seconds in doubt are asked for.
  - **Then:** one file of 20 to 25 seconds has five places, the problems first, each with as many ticks before it as its number, and the answer has five questions.
- AE4. Covers R18.
  - **Given:** such a file with one place that was spoilt.
  - **When:** the tool answers, and later the person's answers are kept.
  - **Then:** the first answer says that one place is spoilt and one is where nothing was found, not which, and gives no time of any place. The second says which, what was done to it and how strong, when each place is in the piece, and whether they heard it.
- AE5. Covers R10, R12.
  - **Given:** a kept piece that is 4 dB over an even mix in the bass, and a profile whose recordings lie between 3 and 6 dB over it there.
  - **When:** it is measured beside the profile.
  - **Then:** nothing is said against its bass, the text names the profile and its count, and nothing is rendered.
- AE6. Covers R14, R15.
  - **Given:** a folder of twelve piano notes that was rejected as a whole, and another folder with one more piano.
  - **When:** a piano is searched for.
  - **Then:** the hit is the other one, and the answer says that twelve were left out, with the reason that was given. A piece that asks for "piano" plays the other one.
- AE7. Covers R9.
  - **Given:** a profile made from two files.
  - **When:** its record is read as text.
  - **Then:** neither file's name, nor its folder, nor its title is in it.
- AE8. Covers R17.
  - **Given:** a piece of which the report said nothing against the timing, since nothing measures that, and a person who says that the claps are late.
  - **When:** that is kept and the score is asked for.
  - **Then:** the complaint stands under what no code looks for, with the words that were said.

### Scope Boundaries

- What was written set against what sounded, a check of notes and keys before a render, a sheet of notes and a MIDI file are built on the headless engine's own branch. This plan reads what they give once they are there (U7) and builds none of it.
- No detector is added for what nothing measures today, such as timing against the beat or what is left on one speaker. This plan has the report say that it did not look.
- No profile and no recording comes with the package. A person makes their own.
- No sound is judged by a model. A trial is made for a person's ear.
- Nothing is learned in the sense of a trained model: a score is a count.

#### Deferred to Follow-Up Work

- Thresholds moved by the score. A handful of answers from one person is too few to move a number that every report rests on. The counts are kept so that it can be done later.
- A reel, a trial or a verdict in the apps. They have no headless tools yet.
- Detectors for the complaints that turn out to be most frequent.

---

## Planning Contract

### Key Technical Decisions

- KTD1. **The branch is checked with `pnpm check` and merged into `main` by the agent that did the work.** (session-settled: user-directed — chosen over ending at an open pull request: the owner's standing rule, written in `AGENTS.md`.) The headless engine's branch merges first, and this one brings it in. Serves no requirement of its own.
- KTD2. **Five units are built at the same time, each in a worktree of its own, once what they share is there.** (session-settled: user-directed — chosen over building one after another, or choosing one first: the owner asked for all of them at once.) So that the join stays small, U1 puts every seam in place first: the fields, the kinds, the four tools with what they take, and the lines of the text, each calling a module that one unit owns. Serves R21, R23.
- KTD3. **A list held by the types says how each claim is taken away.** One table has a row for each problem code, each remark code and each measured field of `WholeReport`, `PieceReport`, `SectionReport` and `PartReport`: a piece in which the claim holds, a change that takes away what it measures, and which way the claim then moves. It is declared with `satisfies Record<…>` over the union of all of them, so a new code without a row does not compile. What the existing tests prove stays where it is, and a row may point at the same pieces and the same tests, so that nothing is proven twice. A claim list in words, checked by a test that reads it, was left: nothing would hold it to the code. Serves R1.
- KTD4. **Faults are one list, each with rising strengths, used by the survey and by the spoilt place of a reel.** A fault takes a finished work, its document and its report, and gives back a change to the document, as a model would send one, and what was done in words. It knows nothing of how a report finds it, and one that no code looks for says so. Where it is heard is found by rendering both and looking for the bar in which they differ most, and is not claimed by the fault. Each says whether it is done to a place or to the whole of a piece, and only those of a place are used in a reel, because a place that is as wrong as every other cannot be told apart by an ear. So the survey measures the report with the same faults a person is asked about, and the two can be set beside each other. A false negative is a planted fault, at a stated strength, of which the report says nothing. What a person hears at that strength is a different question, which only R18 answers. Serves R2, R18.
- KTD5. **A time is found by the detector that made the claim, from the numbers it already has.** `Problem.at` and `Remark.at` hold a `Moment` each (`src/headless/report/types.ts`). In a piece the unit that is looked through is the bar, since a bar is what a person and a document both count in, and bars shorter than two seconds are taken together. Where a detector sums over a section today, the same function is asked again for each bar of it: `Masking.heard` and `Masking.lossOf` already take any stretch. Three figures have to be kept that are thrown away now: the peak of each tenth of a second, where the flat samples stood, and where the last limiter held most. A second detector that looks for times was left, because the two would come to disagree. One claim is widened by it: `hidden_part` was made of a whole section, so a pad covered for two bars of eight was never spoken of. It is now also made where a part lies under the same limit for two bars in a row, by the same function. A single bar under it is not a problem and goes into `Report.close`: of the 501 bars that parts play in the ten pieces with nothing wrong, three lie under the limit and never two in a row. Serves R4, R8.
- KTD6. **The seconds in doubt are a work like any other, cut from the finished file.** A reel is kept under a name and a number, as a piece is (`reel-of-harbour-at-six@1`), with a document that says what each place asks about. Each place asks about one claim: where two lie on each other the first is asked about and the other is told as left out, since a yes to two questions at once says nothing of either. It is cut from the samples that are kept, so what is heard is what was measured. A place lasts three to five seconds and begins on a bar line where one is near, so that the ear has a beat to stand on. Its number is told by ticks and not by a voice, since no speech is made here, and the ticks have no pitch, so that they never sound wrong in the key of the piece. They lie about 12 dB under the piece, which keeps its own level. Serves R6, R7.
- KTD7. **What is spoilt in a blind reel is kept where answers are kept, and not in its document.** The tool answers the model and not only the person, and a model that knew would lead them. A time would do as well as a name: the report beside it says at which seconds something is wrong, and a place that is not among them is the one that was spoilt or the one that is clean. So the answer, the document and the data of a blind reel give numbers and one question that leads nowhere, and no time, no section and no bar. `keep_verdict` tells which was which, and when each place is, once there are answers. The spoilt place and the clean one are drawn outside every stretch in which a claim holds, and not only outside the worst three a report tells, because a clean place that is not clean would count against an ear that was right. Where no such bar is left the clean place is left out and that is said. The truth also names what the report says of the whole piece, since that is heard in every place. The fault, its strength, the places and their order are drawn from the reel's own name and version, so the next one is another. The first answer to a number counts: what is said after the truth was told is kept and not counted. The model could read the record on the disk if it went looking. It is not told where it lies, and this guards against a slip and not against intent. The tool keeps a short record of each reel it made and makes every fourth one blind where it was not told which to make, because a model that has to choose would forget, and says each time that it did. Serves R7, R18.
- KTD8. **A profile is laid over a finished report, by one pure function.** All that a profile needs is in `Report.whole` and in how far the peaks were held down. So `besideProfile(report, profile)` gives the report as it reads beside the profile, and works for a piece that was made last week, for a file, and in the moment of making. It is an argument of `make_music` and `measure_audio` and not a field of the piece, because it changes nothing of how the piece sounds, and a document that differs only in what it is read beside would be a new version with the same samples. What is kept with the work is always the plain report. Which profile a work was last read beside is a record of its own, under the work's name and a digest of its document, written each time a report is told beside one, and that is how the next version finds it (R11), also when the first was made without a profile and measured beside one later. Kept in the report instead, the figures of someone's recordings would lie in the output folder (R22), and a profile named after the making would be forgotten. `none` as a profile goes back to an even mix. A profile that was forgotten since is told as such, and the report is read beside an even mix. With a profile in force the remarks `lopsided`, `dark` and `narrow` are made beside what its recordings span, and no longer beside an even mix. Serves R10, R11, R22.
- KTD9. **What a profile spans is from its lowest to its highest recording, a little widened, and its middle is the median.** Three to ten recordings are what a person will name, and a standard deviation of three numbers means little. The widening is one amount for each figure, and smaller the more recordings there are: around one recording it is as wide as the limits an even mix has today, and with each more it narrows, by 2 over the count and one. So one recording, which has no span, does not call everything beside it wrong, and the text says that it is one. The test of it: of several recordings of one kind, each read beside a profile of the others lies outside in one figure at most. The figures are loudness, range, width, how far the peak lies over the loudness, and the seven bands beside an even mix that is as loud, which do not depend on how loud the recording is. For R12 the density of the piece is taken where it was measured already, before its gain and before the last limiter (`overLoudness`, a new figure of `finish.ts`), since a report alone gives it 3 to 8 dB too high. The recordings went through a last limiter as well, so what `limited` lets pass today, 6 dB, is counted as had: the piece's own density less that of the densest recording is the whole difference, and what is over 6 dB of it has to come from the groups and the parts. `too_peaky` is made only where that rest is more than nothing, and says both figures. A report from before the figure was kept has none. Where only the finished file is less dense than the recordings, that is one figure outside like any other, answered by a lower `mix.peak`. Serves R9, R12.
- KTD10. **A passage is a piece, written once for each role.** It is a document in the format of every piece, with the candidate as the one part that changes, so a sound is heard through the same path it takes in real music: the same levels by role, the same small room, the same finish. The candidate is heard alone first, soft and low, then plainly, then quick and high, and then with a few parts under it that come with the package. All candidates are at one loudness, because a louder sound is taken for a better one: the highest at which none of them needs the last limiter, and not the loudness a piece is finished at, since a snare that is held by 6 dB beside a pad that is not held is no longer the snare. A recording that is a loop is played as it is, at its own tempo and with nothing under it. Where a tempo and a key are given it is fitted to them as a piece fits it, with the parts under it, because that is how it will be heard. One that is struck once is struck in a figure. Serves R13.
- KTD11. **A rejection is a record of its own with a unit, and one function answers whether something is rejected.** People reject a set as often as a sound, and not for all time: the reason and what it was heard in are kept with it. The units are what a search can already tell apart. A sound of the library goes by its id. An instrument that comes with the package goes by its id and the preset it was heard with, so a no to one preset leaves the others, and the whole instrument goes only where the person names the instrument. An instrument of the library goes by its id, with every recording it plays. A folder goes by the folder the person named to the library and the path inside it, because two packs can both have a folder called `Kicks`. A series is a name without its numbers inside such a folder. The answer to a trial is kept by id and preset, and a no there is a no to that sound for that role and not a rejection, unless the person says so. Sounds are looked for in two places: `src/headless/tools/look.ts` for a search, and `src/headless/tools/finder.ts` where a piece asks for a sound in words. In both what is rejected is left out after the scores are known, and what shares a folder, a series or an instrument with it is set back as `spread` sets back the many of one kind. When the library's own corrections can say that a sound is rejected, the same function reads those too (U7). Serves R14, R15.
- KTD12. **One tool takes everything a person says.** A verdict on a piece, the answers to a reel, the choice in a trial and a rejection come in one breath, so `keep_verdict` takes them together, with the person's words as they were said. What they found wrong is given as a code of the report where one fits, and else in a few words: a complaint that fits no code is worth as much as one that does, because it shows what nothing looks for. The answers to a reel are two lists of numbers, yes and no. With nothing given it tells the score. Serves R14, R16, R17.
- KTD13. **A verdict keeps its own copy of what the report said.** A record is named after the work and a short digest of its document, since `harbour-at-six@2` can be there in two folders. It holds the codes that were said, each with its times, what was measured and what was wanted, how far the peaks were held, the figures of the whole, the profile it was read beside and the version of this package that made the report. So a score can be counted when the work itself was thrown away, thresholds can be looked at again later with the figures they were held against, and a report made by an older version counts for that version. A record is written for each thing that was said and none is changed. Where a person speaks of one thing twice, the later word counts. A verdict on a version that is not there is turned down with the versions there are, and nothing is kept: words kept beside the wrong render are worse than none. For the same reason a name without its number is turned down where there is more than one version, and every answer says which version the words were kept for. A document that differs under the same name is another version with a record of its own. Serves R16, R17.
- KTD14. **Records are one file each, in the folder that holds the library's index.** They are JSON, a few hundred bytes to a few kilobytes, written beside their place and then renamed, as the index is. They are not in the output folder, because that can be a folder of a game's repository, and a person's words do not belong there. A host without a disk keeps them in memory, and one that has neither offers the tools all the same and says that nothing is kept. Serves R9, R11, R14, R16, R22.
- KTD15. **What was not looked at is a list of codes too.** `Report.unseen` names, for this piece, the parts whose notes nobody could read because they are recordings, and what no detector exists for. The codes are the ones a complaint can be given under, so the score can say which missing detector would have caught most. The text spends one line on it. Serves R17, R20.
- KTD16. **A score is told in counts, and moves an order but no threshold.** One rule for all of it. An answer to a code is "heard" or "not heard", and saying nothing is no answer. One work counts once for each code. A blind reel tells whether an ear and a fault agree and is counted by itself: a yes there counts for a code only where the person's own words name it. With fewer than four answers to a code only the score tool shows its counts, and the text of a report has none. From four on, a remark that was heard in no more than a quarter of its answers is told after the others, with its count. A problem keeps its place whatever the score, because it is what makes a model act. Serves R17, R19.

### High-Level Technical Design

The sketches show shape and direction. Names and fields may move in the building.

How the parts hang together:

```mermaid
flowchart TB
  subgraph made[What is made]
    piece[make_music] --> report[Report]
    report --> reel[make_reel]
    trial[try_sounds]
  end
  subgraph asked[What is read beside it]
    recordings[Recordings a person names] --> profile[make_profile]
  end
  profile --> profiles[(profiles)]
  profiles -->|besideProfile| report
  faults[Faults] -->|one place spoilt| reel
  faults -->|rising strengths| survey[Survey in the docs]
  report --> survey
  reel --> person((A person listens))
  trial --> person
  piece --> person
  person --> verdict[keep_verdict]
  verdict --> verdicts[(verdicts)]
  verdict --> rejections[(rejections)]
  verdicts -->|score| report
  rejections -->|left out, set back| find[find_sounds]
  find --> trial
  find --> piece
```

A blind reel, from asking to the score:

```mermaid
sequenceDiagram
  participant M as Model
  participant T as Tools
  participant R as Records
  participant P as Person
  M->>T: make_reel, of a piece, blind
  T->>T: plant one fault, render only what it changed
  T->>R: keep which place is spoilt and which is clean
  T-->>M: file, one question for all, "one is spoilt on purpose", no times
  M->>P: the file, and that one of them is spoilt
  P-->>M: "2 and 4 are wrong, the rest is fine"
  M->>T: keep_verdict with the answers
  T->>R: read which was which, keep the answers
  T-->>M: what each was, when it is in the piece, and whether it was heard
```

What the shared types look like:

```ts
/** Kept beside the library's index. Numbers and words, never a sound. */
type RecordKind = 'profiles' | 'beside' | 'verdicts' | 'rejections' | 'reels'
interface Records {
  all(kind: RecordKind): Promise<readonly KeptRecord[]>
  get(kind: RecordKind, name: string): Promise<JsonObject | undefined>
  keep(kind: RecordKind, name: string, record: JsonObject): Promise<void>
  drop(kind: RecordKind, name: string): Promise<boolean>
}

/** Something that can be done to a finished piece to make it worse. */
interface Fault {
  readonly name: string
  readonly said: string
  readonly unit: string
  /** Weakest first. */
  readonly strengths: readonly [number, number, number, number]
  /** Done to one place, or to all of a piece. A reel uses the first kind alone. */
  readonly of: 'place' | 'whole'
  /** The codes that ought to be raised by it. None where nothing looks for it. */
  readonly raises: readonly (ProblemCode | RemarkCode)[]
  plant(piece: FinishedPiece, strength: number, pick: number): { change: JsonObject; said: string } | undefined
}

interface Report {
  readonly close?: readonly Close[] // what came near to being a problem
  readonly profile?: ProfileReport // what it was read beside
  readonly unseen?: readonly Unseen[] // what was not looked at
}

type WorkKind = 'piece' | 'sound' | 'rehearsal' | 'reel' | 'trial'
```

The four tools:

| Tool | What it takes | What it may touch |
|---|---|---|
| `make_reel` | `of`, `only`, `seconds`, `blind` | write in the output folder |
| `try_sounds` | `sounds`, `as`, `tempo`, `key`, `title` | open the places named, write in the output folder |
| `make_profile` | `name`, `of`, `add`, `forget`; with nothing it lists them | open the places named, write a record |
| `keep_verdict` | `of`, `said`, `liked`, `wrong`, `fine`, `yes`, `no`, `reject`, `whole`, `allow`; with nothing it tells the score | write a record |

And `profile` is a new argument of `make_music` and `measure_audio`.

### Assumptions

The owner chose the five additions and said to build them all. These are readings and choices made for them, each of which they can overturn:

- One person listens. Records are not kept apart by who spoke.
- A person answers in chat, in their own language, and a model passes it on. Nothing here has a screen.
- About 25 seconds is what someone will hear at once. A reel of a long list is cut to that and says what it left out.
- One blind reel in four is enough. The tool counts the reels it made. A blind one can be asked for, and ruled out.
- A rejection of a folder means what lies in it now and later.
- A profile is named by what the person calls that music. The package offers no names.

### Risks

| Risk | What is done about it |
|---|---|
| A few seconds out of their place mislead: a chord that is tense alone may be right after the one before it | A place begins a little before what it asks about and on a bar line where one is near, and its time in the piece is told, so that the person can go and hear it there |
| A question that names the fault leads the ear to it | One reel in four is blind, with one question for all places, and holds one that is spoilt and one that is clean. The score tells the two kinds apart |
| A person feels tricked by a place that was spoilt | R18: they are told beforehand that this is done, and afterwards which it was |
| The seams of U1 fit the plan and not the building | A builder may change what its unit owns, hands back every path it touched outside it, and one integrator makes the join |
| Four tools and longer texts crowd out what a model is told | R23, the test that holds all tools under 24,000 characters, and one line at most for each addition to the text of a report |
| The headless branch moves under this one while it is built | What it has open is listed and left alone. Its commits are brought in as they come, and the hooks into its new code are in U7 alone |
| Something private reaches the public repository: a person's words, the name of a recording, a figure measured from one | Tests make their own sounds. Before every push, the added lines, the file names and the commit messages are read against a list of words kept outside the repository |
| Answers of one person in one week are taken for a law | KTD16, and thresholds stay where they are |
| A bass that is not heard on the speaker of a phone counts against a report that was right | Nobody is asked what they listened on, since a question at every answer is one too many. The docs of the score say so, and a person's words are kept whole, so that it can be read there |

### Sources

- `src/headless/report/`: `problems.ts`, `hidden.ts`, `low-end.ts`, `remarks.ts` and `notes.ts` find what is said; `measure.ts`, `rows.ts` and `masking.ts` hold the numbers in tenths of a second and in 25 bands; `words.ts` is the text.
- `src/headless/__tests__/report-planted.test.ts`, `report-remarks.test.ts`, `report-clean.test.ts` and `report-pieces.ts`: what is proven, and ten pieces with nothing wrong.
- `docs/solutions/best-practices/mutation-check-a-measuring-harness.md`: 38 one-line changes to a device, of which its harness let 20 pass. R3 does the same to the detectors.
- `src/headless/tools/works.ts` and `make.ts`: names, versions and what every making tool does alike. `src/headless/tools/making.ts`: a call that outlives its wait.
- `src/headless/tools/look.ts`: where a search looks for both kinds of sound, and how the many of one series are set back. `src/headless/tools/finder.ts`: where a piece's words become a sound, with a search of its own over both.
- `src/headless/piece/finish.ts`: what is measured before the last gain and the last limiter, of which the density is thrown away today.
- `src/node/library/store.ts`: how a file of the index is written whole and then named.
- `scripts/measure-bank.mjs`: the precedent for figures that a run writes and nobody types.

---

## Implementation Units

### U1. What the five share

- **Goal:** the five units can be built side by side and joined with few conflicts.
- **Requirements:** R21, R22, R23. KTD2, KTD4, KTD6, KTD14.
- **Dependencies:** none.
- **Files:** `src/headless/tools/records.ts`, `src/node/records.ts`, `src/headless/listening/line-up.ts`, `src/headless/faults/` with `types.ts`, `document.ts`, `parts.ts`, `notes.ts` and `index.ts`; the shapes of what two units share, in `src/headless/tools/rejections.ts`, `profiles.ts` and `src/headless/listening/kept.ts`; `src/headless/piece/finish.ts` for the density before the last limiter; modules that give nothing back yet, `src/headless/report/moments.ts`, `profile.ts`, `unseen.ts` and `score.ts`; seams in `src/headless/report/types.ts`, `index.ts` and `words.ts`, `src/headless/tools/works.ts`, `memory-works.ts`, `describe-made.ts`, `host.ts`, `list.ts`, `make.ts`, `measure-audio.ts`, and `src/node/host.ts`; the headings of `docs/report.md` and the new entries of `CONCEPTS.md`; tests `src/headless/__tests__/records.test.ts`, `line-up.test.ts`, `faults.test.ts`, `src/node/__tests__/records.test.ts`, and changes to `tools-list.test.ts`.
- **Approach:** records are an interface with an implementation in memory and one on disk, and a name that comes from outside is made safe once, there, by the functions the index already has for its own files. The line-up puts sounds one after another, each after its ticks and a breath of silence, and answers with one sound and the place of each. The first five faults are a part turned down, a part turned up over another, a written note moved off its chord, a second part in the bass's place, and a part that comes late. Four shapes are read by more than one unit and are settled here, with functions that keep and read them: a rejection, which rejects nothing yet; what a blind reel keeps, with the digest of its document; the document of a reel, with a number, a second, a code and a question for each place, of which a blind one has the number and the question; and the document of a trial, with a number, an id and a preset for each sound. Each of the four tools exists with its name, its description and what it takes, and answers that it does nothing yet, so that the list, its test and the exports are settled here. The text of a report calls one function for each unit, which gives nothing back until its unit fills it.
- **Execution note:** the tests of records, line-up and faults come first.
- **Test scenarios:**
  - A record is kept, read, listed in the order of its name and dropped, in memory and on disk with the same answers.
  - A record whose name is `../../x`, empty, or a name the system keeps for itself lands inside its own folder.
  - A program that is ended while it writes a record leaves the one before it whole. Two programs that keep different records at once keep both.
  - A record file that is no JSON is passed over in a list, and named when it is asked for.
  - Three sounds of different rates and channels come out as one file, each after one, two and three ticks, with silence around them and no click at any edge, and the places that are answered are where they are.
  - The ticks have no pitch: no band of a third of an octave holds most of their power.
  - Each fault changes the document of every clean piece it fits, the changed document passes `checkPiece`, and a stronger one moves what it says it moves further.
  - A fault that fits a piece nowhere says so and gives nothing.
  - The density before the last limiter is the peak less the loudness of the mix before its gain: the same for a piece asked at -20 LUFS and at -12, and nothing for a silent one.
  - A piece rendered before and after this unit gives the same samples, and its report the same text.
- **Verification:** the suites above, the whole of `report-*` and `tools-*`, and the types.

### U2. The report held to account

- **Goal:** it is known what each claim of a report rests on, and when it stays silent.
- **Requirements:** R1, R2, R3. KTD3, KTD4.
- **Dependencies:** U1.
- **Files:** `src/headless/faults/` (the rest of the list), `src/headless/__tests__/report-claims.ts`, `report-claims.test.ts`, `report-claims-sound.test.ts`, `report-survey.ts`, `report-survey.test.ts`, `faults.test.ts`; detectors in `src/headless/report/` where one is found hollow; the figures of `docs/report.md`.
- **Approach:** the claim table comes first and shows what is missing. The list of faults grows to fifteen: also a part made silent, the mix asked too loud, a filter over the whole, everything panned to the middle, all rooms taken away, a section emptied, a rest in the middle, low thirds, one bar over and over, and a tilt towards one band. A rest in the middle and the low thirds are done to a place, the others to the whole. The survey plants each in every clean piece at its four strengths and keeps for each whether the report named it, named something else, or said nothing. That is about 600 renders. It is run whole by an environment variable, writes its table between two marks of the docs page, and in the suite only holds that table to the list of faults and runs a small part. Then the detectors are changed one line at a time on a scratch copy: at least 60 changes over `problems.ts`, `hidden.ts`, `low-end.ts`, `crowd.ts`, `masking.ts`, `remarks.ts`, `notes.ts`, `whole.ts` and `measure.ts`, each checked to have been applied.
- **Execution note:** a claim's test is written to fail first, by leaving its cause in place.
- **Test scenarios:**
  - Covers R1. For each row the claim holds before the change and does not after it, or its figure moves by more than the stated amount in the stated direction.
  - Taking a row out of the table, or adding a code without one, fails the typecheck.
  - The table in the docs names every fault and every strength of the list, and no other.
  - A fault that no code looks for is in the table with that said, and counts as a miss of the report.
  - The row of a code that needs a profile (`too_peaky`) is written by its own unit and is in the table once the units are joined.
- **Verification:** the survey run whole with its table written, the count of one-line changes that were noticed, and `report-clean.test.ts` unchanged and passing after any mend.

### U3. When it is heard, and the reel

- **Goal:** a line of a report can be heard within a minute.
- **Requirements:** R4 to R8, and R18 with the telling beforehand. KTD4, KTD5, KTD6, KTD7.
- **Dependencies:** U1.
- **Files:** `src/headless/report/moments.ts`, with changes to `problems.ts`, `hidden.ts`, `low-end.ts`, `remarks.ts`, `notes.ts`, `measure.ts`, `rows.ts`, `heard.ts` and `index.ts` beside it, `src/headless/piece/finish.ts`; `src/headless/listening/reel.ts`, `questions.ts`; `src/headless/tools/make-reel.ts`; tests `report-moments.test.ts`, `reel.test.ts`, `tools-make-reel.test.ts`.
- **Approach:** `moments.ts` has the bars of a piece as stretches, what turns a row or a beat into a `Moment`, and how a time is said. Each detector asks its own measure bar by bar and finds every stretch in which its claim holds. The report keeps the worst three, no two in one bar, and the blind reel asks for all of them. `hiddenParts` makes its claim of two bars in a row as it does of a section. `limited`, `loudness_missed` and `over_full_scale` point at the highest or most held peak, `clipped` at its flats, `cut_ending` at the last two seconds. What came near a threshold goes into `Report.close`: a single bar in which a part cannot be heard, and a figure within a tenth of its limit. The reel takes the first time of each problem, then of each remark, then what came near, then second times, until its seconds are full, with one claim for each place. A question is worded so that yes always agrees with the report. A blind one plants a fault of a place with the held renders, measures both renders, finds the spoilt bar where the two differ most outside every stretch of a claim, adds a clean place outside all of them, puts all in an order drawn from the reel's own name and version, and keeps the truth under that name with the digest of the document. Every reel leaves a short record, by which every fourth becomes a blind one where the call does not say. The person is told beforehand that this is done, in the answer of the tool. A work whose report has no times, from before this, is measured again first, and what is found is not written into it.
- **Test scenarios:**
  - Covers AE1, AE2, AE3.
  - Each problem of `report-planted.test.ts` has a time inside the section the fault was planted in, and each remark that is about a place has one inside that place.
  - A pad covered for two bars of eight has a `hidden_part` with a time in those two. Covered for one, it has none, and `close` has that bar. A wrong note and a low third in one bar of eight are found in that bar. A silence and a cut-off peak are found at their second in a plain sound.
  - Every stretch of a claim is found and not only the worst three, for a part that is covered in five places.
  - A piece with a pickup, one that goes round, and one with a change of tempo give the right bar and second.
  - A reel is as long as was asked, within one place. Its level in each place is that of the file, to the sample. A place at the very start or end of the piece is not cut into. Two claims at one second make one place, and the answer names the one that was left out.
  - A reel of a piece with nothing to ask about says so and is not made. One of a sound that is over in ten seconds says to hear it whole.
  - Covers AE4: whoever has the answer, the document and the data of a blind reel, with the report of the piece and a plain reel of it beside them, finds no place told apart: no time, no section, no bar, no question that differs, and no order that repeats over twenty names.
  - Two blind reels of one piece differ in what is spoilt or where. A piece that has a claim in every bar gives a blind reel without a clean place, and that is said.
  - The fourth reel without `blind` is a blind one and says so. With `blind` false it never is.
  - A call that is ended leaves nothing being made.
- **Verification:** the suites above, `report-clean.test.ts` and `report-planted.test.ts` as they were, and the length of the longest report's text beside what it was.

### U4. Beside recordings

- **Goal:** a piece is read beside music someone chose, and not beside a slope.
- **Requirements:** R9 to R12, R22. KTD8, KTD9.
- **Dependencies:** U1.
- **Files:** `src/headless/report/profile.ts`, `src/headless/tools/make-profile.ts`, `profiles.ts`; changes to `src/headless/tools/make-music.ts`, `make.ts` and `measure-audio.ts`, `src/headless/report/remarks.ts`, `words.ts` and `compare.ts`; tests `report-profile.test.ts`, `tools-make-profile.test.ts`, and cases in `tools-music.test.ts` and `tools-measure-audio.test.ts`.
- **Approach:** a recording is opened by the same function that `measure_audio` uses, so a file, a sound of the library and something that was made all do. Each gives one row of numbers. The rows are kept, without anything that says whose they are, so that one more can be added later. `besideProfile` takes a report and a profile, replaces the remarks that depend on it, and adds what lies outside. It is asked each time a report is told, for the version before as well, so that what changed since is told beside the same thing. The works keep the plain report, and a record of the kind `beside` says which profile a work was last read beside. The balance line of the text names what it stands beside, as it does today for an even mix. `too_peaky` is a new remark, made only with a profile, for R12: it says how much denser the piece would have to be, and how much of that is left for its groups and parts once the last limiter has had its 6 dB. It has a row in the claim table of U2.
- **Test scenarios:**
  - Covers AE5, AE7.
  - A profile of one recording, read beside that recording, finds nothing outside.
  - Of several made recordings of one kind, each read beside a profile of the others lies outside in one figure at most. A recording of another kind lies outside in more.
  - A piece inside the span of all figures has none of the three remarks, though it has them beside an even mix, and the other way round.
  - A version changed from one with a profile has it. One that names another has that one, and one that names `none` has an even mix. One that was made without a profile, measured beside one and then changed is read beside the same one. One whose profile was forgotten is read beside an even mix, and that is said. `measure_audio` with no profile tells the plain report.
  - What lies in the output folder after a piece was made beside a profile has no figure of that profile in it.
  - Naming a profile that is not there says which are, and makes nothing.
  - The same piece asked for again with a profile is not rendered again, and is told beside it.
  - A name that is taken is refused without `add`, and `forget` takes away that one alone.
  - A recording with one channel, one under 400 ms and a silent one are each refused or read with what is missing left out, and no figure is NaN.
  - A piece whose peaks were held by 8 dB, beside recordings that are as dense as it was asked to be, has `too_peaky` with 8 dB in all and 2 dB for its groups and parts. A piece that was held by less than 6 dB has none beside a profile of its own finished file. One whose report has no density from before the limiter has none, and nothing is guessed.
- **Verification:** the suites above, the text of a report with a profile within 250 characters of the same without, and the two limits of the Goal Capsule.

### U5. Passages and rejections

- **Goal:** a sound is chosen by an ear, once.
- **Requirements:** R13 to R15. KTD10, KTD11.
- **Dependencies:** U1.
- **Files:** `src/headless/listening/passages.ts`, `src/headless/tools/try-sounds.ts`, `src/headless/tools/rejections.ts`; changes to `src/headless/tools/look.ts`, `find-sounds.ts`, `make-music.ts` and, in a commit of its own that is joined in U7, `finder.ts`; tests `passages.test.ts`, `tools-try-sounds.test.ts`, `tools-rejections.test.ts`, and cases in `tools-find-sounds.test.ts`.
- **Approach:** a passage for chords, for a pad, a pluck or bell, a lead or voice, a bass or drone, a kit, one drum, a loop, and a texture or effect. Each lasts about eight seconds. The passage follows the role that is asked for, or that of the first sound. The candidates are found by the finder a piece uses, rendered side by side over the workers with the held renders, brought to the highest loudness at which none of them needs the last limiter, and lined up. The answer has a line for each: what it is, how far it lies from an even balance where that is much, and what the report on its passage found, such as notes it cannot reach. A rejection takes a number of a trial, an id, a whole name, a folder, a series or an instrument, and is turned into one unit of KTD11. In `look.ts` what is rejected is taken out after the scores, and `spread` starts its counts with what lies beside it. `finder.ts` leaves it out where words are looked up, and tells the piece what it passed over.
- **Test scenarios:**
  - Covers AE6.
  - Two candidates in one passage differ in nothing but the part that plays them: the bed alone is the same to the sample. A snare, a hat and a texture in one trial are within half a decibel of each other in loudness, and none has its peaks held.
  - A sampled instrument with a small range plays every note of the passage it has, moved by whole octaves, and the answer says so.
  - A loop at 90 BPM and one at 140 each play at their own tempo, with nothing under them, and are over at the end of a bar. With a tempo of 120 given, both are fitted to it and have the parts under them.
  - Seven sounds, none, one twice and a name that leads nowhere are refused with what to send instead.
  - A rejected instrument of the package is not found by its name in words, nor by what it is like, and is found again once that is lifted.
  - Two presets of one instrument in one trial, one chosen and one rejected: the first is still found and the second is not.
  - Two packs that have a folder and files of the same names: rejecting the folder of one leaves the other.
  - A rejected instrument of the library brings up none of its recordings, also when sounds that are struck once are searched for.
  - A piece that asks for a sound in words does not get a rejected one, and says which was passed over.
  - A sound that lies in the same series as a rejected one comes after an equal one that does not.
  - A piece that names a rejected sound by its id is made, and its answer says that it was rejected and why.
  - With nothing rejected, every search answers as it did before.
- **Verification:** the suites above, all of `tools-find*` and `catalogue-*` as they were, and one trial for each passage rendered and measured.

### U6. Verdicts and the score

- **Goal:** what a person says is kept where it can count.
- **Requirements:** R16, R17, R19, R20, and the telling of R18 afterwards, with the times. KTD7, KTD12, KTD13, KTD15, KTD16.
- **Dependencies:** U1. It calls `rejections.ts` (U5) and reads what a blind reel kept (U3), both by the shapes of U1.
- **Files:** `src/headless/listening/verdicts.ts`, `src/headless/tools/keep-verdict.ts`, `src/headless/report/unseen.ts`; changes to `src/headless/report/words.ts` and `src/headless/tools/make.ts`; tests `verdicts.test.ts`, `tools-keep-verdict.test.ts`, `report-unseen.test.ts`.
- **Approach:** `verdicts.ts` has the shape of a record, how a person's words become labels, and the score as a sum over records, all without a host. A code that the report said and the person found wrong is one it had right. One that it did not say is a miss. What is no code is a complaint, kept with its words. Answers to a reel become labels at the time they were asked about. The answers to a blind reel are counted by themselves and never as labels of a code, unless the person's words name one. Answers to a trial are kept with the sound's id and preset. The words of a report get the counts of its remarks where there are four answers or more.
- **Test scenarios:**
  - Covers AE8, and AE4 with U3's record made by hand.
  - `wrong` and `fine` with a code the report said, one it did not, and a word that is no code each land where KTD12 puts them.
  - Speaking twice of one work keeps both, and counts the later word on each thing once.
  - A verdict on a version that is not there is turned down with the versions there are, and no record is written. One without a number is turned down where there are two versions, and kept where there is one, with the version said. A document that changed under the same name gives a second record and leaves the first.
  - Answers by numbers the reel does not have, and answers to something that is no reel, are turned down with what it has. A second answer to a number of a blind reel, after the truth, is kept and not counted.
  - The score with no records says that nothing was answered yet. A code with three answers, none of them heard, is where it was and the text has no count. With four answers and one heard, and with eight and two, the remark is told last with its count. With five and two it stays. Two answers to one work count once.
  - A piece of only recordings names each part whose notes were not read. One with none does not have that line.
  - A person's words with quotes, line breaks and 5,000 letters are kept whole and told cut.
- **Verification:** the suites above, and the two limits of the Goal Capsule: the longest report of `report-words.test.ts` with every addition of this plan at its longest under the 3,800 characters that test allows, and each clean piece under 2,500.

### U7. The join

- **Goal:** the five are one thing, on top of the finished headless engine.
- **Requirements:** R15, R20, R21 to R24. KTD1, KTD11, KTD15.
- **Dependencies:** U2 to U6, and the headless engine's branch once it has its tonal check and its labels.
- **Files:** `docs/report.md`, `docs/README.md`, `CONCEPTS.md`, `.changeset/the-report-answers-to-an-ear.md`; hooks in `src/library/search.ts`, `src/headless/tools/finder.ts`, `src/headless/tools/rejections.ts`, `src/headless/report/unseen.ts`; five sentences each on the profile, the reel and the passages for the headless engine's guide and skill pages.
- **Approach:** the units are merged one by one, each checked before the next. Rejections read the library's own corrections. What was not looked at leaves out the parts whose notes the tonal check could read, and names those it was unsure of. The new problems of that branch get times, claims and rows in the survey. Then the whole is simplified, reviewed by someone who built none of it, and checked. The docs page has one part for each addition, the survey's table, and at its end what ran and what nobody heard.
- **Test scenarios:**
  - One test goes through F1, F2 and F3 with the tools alone, over a host on disk, and reads every answer.
  - A sound that is marked as rejected in the library's corrections is left out as one that was rejected here, in a search and where a piece asks in words.
  - All tools together stay under 24,000 characters.
- **Verification:** the Verification Contract, whole.

---

## Verification Contract

| Gate | How | Proves |
|---|---|---|
| Types, lint, tests, build, package | `pnpm check` on the branch with `main` brought in | every unit, R21, R23 |
| The same samples | one render of each clean piece before U1 and after U7, compared to the sample | R21 |
| The survey | the survey's environment variable set, its table written into `docs/report.md` | R2 |
| One-line changes to the detectors | the runner of U2 on a scratch copy, its counts in `docs/report.md` | R1, R3 |
| Independent check | for each of U2 to U6 someone who did not build it writes programs of their own against its requirements, and changes its code one line at a time | R4 to R20 |
| The tools as a client has them | `live-mix mcp` driven through F1, F2 and F3 from an empty folder | R6, R13, R16, R22 |
| Real music | the tools run on finished pieces and recordings outside the repository; what came of it is told to the owner and is in no file of the repository | the Success Criteria |
| Nothing private | before every push: added lines, file names and commit messages read against a list kept outside the repository | R22 |

## Definition of Done

- Every requirement is met and has a test or a measurement named against it, or the docs say plainly what is missing.
- Every gate of the Verification Contract ran, with its result in the docs, and one that could not run here is named with the reason. The gate "Real music" is the exception: its result goes to the owner alone, and the docs say only that it ran, on what kind of material, and that nobody listened.
- `pnpm check` passes on the branch with the headless engine's branch and `main` in it.
- Each unit's test scenarios exist as tests. A test is not skipped, weakened or left out.
- No tool answers that it does nothing yet.
- Code of attempts that were given up is gone from the diff, with scratch files and debugging.
- The docs use the package's own words, name no product and compare the package with nothing.
- The owner has a reel, a trial and a score from their own music, and is told that nobody has listened to them.
