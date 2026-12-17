---
title: Lessons From What Was Heard - Plan
type: feat
date: 2026-12-16
artifact_contract: ce-unified-plan/v1
product_contract_source: ce-plan-bootstrap
execution: code
---

# Lessons From What Was Heard - Plan

## Goal Capsule

- **Objective:** a fault a person has named of more than one piece is checked against the next piece before they are asked to listen to it, and a fault named once is carried to a part of that name. They can see which of their past complaints have stopped coming back, and one later word of theirs takes a lesson off again.
- **Means:** a lesson derived from the words of their verdicts that still stand, told through the check-time `Issue` channel (KTD1, KTD2).
- **Authority:** what the person said outranks what the report measured. A lesson comes from their words in the verdicts and from nothing else, and their last word on a matter is the one that counts.
- **Execution profile:** one branch, `claude/project-thread-g7jwho`, merged into `main` by this thread once `pnpm check` and the whole test run pass. No pull request, per AGENTS.md.
- **Stop conditions:** stop and report if a lesson would need a new `ProblemCode` or `RemarkCode`, if a lesson would stop a piece from being made, or if the work would need a new field on `keep_verdict`.
- **Who finishes it:** this thread, including the merge.

---

## Product Contract

### Summary

Distil the words of a person's verdicts that still stand into lessons, and tell the maker which of them the next piece breaks, before it is rendered and before anybody is asked to listen. A lesson is derived from the verdicts that are already kept, so it is always what the person actually said and never what they have since taken back. It starts at the piece or the part it was said of, gains standing when a later verdict says the same of other material, widens as it gains standing, and goes as soon as a later verdict says the matter was fine. What was learned is also told back as a count: of the matters a later verdict spoke of, how many it no longer called wrong.

### Problem Frame

A person says what is wrong with a piece, `keep_verdict` writes it down, and nothing reads it when the next piece is made. The only importers of `src/headless/listening/verdicts.ts` are the listening modules, `keep-verdict.ts`, `take-verdict.ts` and the tests. `make_music` consults none of it. So the store is a scorecard and not an instruction: the loop closes inside one conversation, and a new session starts deaf.

One thing does carry a person's words forward today: the skill tells the maker to keep them in a `taste.md` beside the music and to read it before the next piece (`skills/make-music/references/checking.md`), and to ask after one at step 1 of `skills/make-music/SKILL.md`. That page is hand-kept prose the maker reads at its own discretion, and no tool finds it. A lesson is needed beside it, not in place of it, because a lesson is derived from the verdicts and is checked by code before a render. Where the two disagree the maker must know which to follow, which R14 settles.

The engine's own report does not close the gap either. Its survey against faults planted in the package's own material missed 539 of 1,153 of them (`docs/report.md`), and that doc says of the same measuring that nobody has listened to any of it and that what a person hears "is another question, and nothing here answers it".

One thing a person says already acts: a rejected sound is taken out of what `find_sounds` offers, and the answer counts what went and names the call that takes it back. That is the shape to generalise.

### Key Decisions

- **No pull request; the branch is merged into `main` by this thread once the checks pass.** (session-settled: user-directed — chosen over opening a PR for review: the owner's standing word of 30 October 2026, written in AGENTS.md.) Governs R12.
- **A person's words, their taste and their recordings stay out of this repository and live in the per-person records store.** (session-settled: user-directed — chosen over a taste file in the repository: the package is public.) Governs R1, R11.
- **A lesson gains force only from evidence in later verdicts, never from a model asserting it.** (session-settled: user-approved — chosen over promoting every remark to a rule: a rule the person did not mean would steer every later piece wrongly.) Governs R3, R4, R5.

### Requirements

**What a lesson is**

- R1. A lesson is derived from the verdicts in the records store and is kept nowhere else, so it is always what the person said and never a second copy of it.
- R2. A lesson exists whether or not the report has a code for its matter. A matter with no code is keyed by the person's own words, and two such matters are the same matter only when their words match under the package's own comparison of what a person said. Nothing looser decides it.
- R3. A lesson begins at the narrowest thing it was said of: a part of a work, else a section, else the work.
- R4. A lesson gains standing when a later verdict says the same of other material, and widens with its standing: from the part it was said of, to every part of that part's role, to the whole piece. The role is read from the part name the verdict kept; a name that names no role skips the role step.
- R5. A lesson is built from the words that still stand, so a later verdict that says the matter was fine takes its lesson off, as it already takes the complaint off what `keep_verdict` counts. Nothing else retires one, and the report's own tally cannot.

**What a lesson does when a piece is made**

- R6. A lesson that can be measured from the written piece is checked when the piece is read, before it is rendered, and the maker is told which lessons the piece breaks. What it is measured against is a figure of this package, named with its unit and its musical reason and taken from no person's recordings.
- R7. A lesson that cannot be measured is told to the maker as the person's own words, ranked by standing and few, on the same answer and before the piece is rendered.
- R8. No lesson stops a piece from being made. Every lesson is told as `mended`, never as `wrong`, and what a lesson says never crowds out what the reader itself filled in or mended. (Changed after the first run on real pieces: a real piece has more mended lines than the answer lists, so lessons that came last in that list were never told. They now have a block of their own ahead of it, each part of it with its own cap, and the call that takes a lesson off stands in `keep_verdict {}` alone. This replaces KTD2's order and the end of R9.)
- R9. A sentence that tells a broken lesson, and the words handed to the maker, quote the person's words and end with the call that bears against the lesson, which is also the call that takes it off.

**What the person is shown**

- R10. What `keep_verdict` answers to `{}` says which lessons hold, which the last pieces broke, and, of the matters a later verdict spoke of, how many it no longer called wrong. It says separately how many held lessons have had no later word of their matter at all.
- R11. Nothing a lesson writes leaves the records store. No lesson, no quoted word and no count is written where what is made goes.

**Keeping the package's contracts**

- R12. `pnpm check` passes, and the whole test run is not skipped before the merge.
- R13. No new tool and no new input on an existing tool, so the tools' texts stay within the caps `src/headless/__tests__/tools-list.test.ts` holds.

**Which word the maker follows**

- R14. The skill says which of the two the maker follows where they disagree: a lesson is derived and checked, a `taste.md` is the person's own page, and where a lesson and that page say different things of one matter the lesson is the newer word, because it is read from the verdicts as they stand.

### Success Criteria

- A piece written with a part whose phrases are cut shorter than a held lesson allows is answered, before any render, with a line naming the lesson, the part, what was measured, and the call that takes the lesson off.
- Two verdicts saying the same thing of two different works raise that lesson's standing; one verdict alone does not widen it past the part it was said of.
- One later verdict that says the matter was fine takes the lesson off, and the next piece is no longer held to it.

### Scope Boundaries

**Not built, considered**

- An enforced veto, a lesson that cannot be got round. A lesson is derived from remarks about particular pieces, so one that blocks a make would refuse music nobody refused, and the glossary says a verdict moves the order remarks are told in and never a threshold. Sound rejections stay the only veto a person has. What would change the call: the owner asking for a lesson that stops a piece.
- A lesson's own record kind in the store. Derivation cannot drift from the verdicts and needs no migration; a stored lesson would be a second copy of what the verdicts say. What would change the call: a lesson that cannot be derived, such as one a person writes by hand.
- A new `ProblemCode` or `RemarkCode` for a broken lesson. Each would force a row in `src/headless/__tests__/report-claims.ts` and a listener question in `src/headless/listening/questions.ts`, and would make the person's word part of the report's own measuring, which the glossary forbids.
- Post-render figures in a hold, such as loudness or brightness. A hold is told before anyone listens, and those need a render.
- Matching two uncoded matters by their sense rather than their words. The package compares what a person said by their words alone, and a model judging two remarks to be the same matter is what the settled decision on evidence rules out. So a matter said again in other words counts as a new matter, and standing, widening and the taking-off reach an uncoded matter only when the words match.
- A limit read from the person's own praised versions. Measuring one would mean performing the documents of versions they liked, which neither the verdicts nor this plan reads, and a figure so measured would be one person's yardstick inside a package everybody installs.

**Deferred to Follow-Up Work**

- More measurable matters. This plan builds the hold with one matter; another is a row in that table and its check. How many of a part's bars are unlike each other is the next candidate, once a verdict gives a counted reason for its figure.
- Writing a praised style into the skill pages, which is another piece of work.
- Detectors for a sound a listener does not believe, which are another piece of work.

### Outstanding Questions

- Whether the person would rather have their feedback screen which pieces reach them than steer what is made. A decision card is with them; the plan proceeds on steering what is made, which two of its three options begin with. Screening is not in this plan either way: it needs detectors another thread owns.

---

## Planning Contract

### Key Technical Decisions

- KTD1. **A lesson is derived from the verdicts at the moment it is needed, and stored nowhere.** `lessonsIn(host)` reads the verdicts through the existing `verdictsOrNone(host)` and distils the lessons that hold; standing, widening and the taking-off are pure functions of the verdict history. The words it reads are the ones that still stand, through `standingOf` in `src/headless/listening/standing.ts`, which is how `keep_verdict`'s own score already decides what a person still thinks. Chosen over a `'lessons'` record kind written when a verdict is kept: a stored lesson is a second copy of what the verdicts already say and can drift from it, its write path sits in `src/headless/tools/keep-verdict.ts`, which another branch is rewriting, and the verdicts are few enough that `make_music` already reads them through `toldBefore`. Chosen over counting bearings-out against contradictions for the taking-off: the package has one answer to which of a person's words still stand, and a second would let the make and the score disagree about what they think. Governs R1, R5.
- KTD2. **A broken lesson reaches the maker through the `Issue` channel, hooked once into `PIECES.read`.** One more `await heldBy(piece, document, host)` in the `issues` array of `src/headless/tools/make-music.ts`, after the document's own issues, as `rejectedParts` is added there. `src/headless/tools/make.ts` then supplies the deduping, the caps and the wording of the bullets. The hold's own issues are capped and come last, because `mendedLines` cuts the list in order at twelve and the reader's own "filled in or mended" lines must not be the ones that go. Chosen over a new report code: a code forces a compile-blocking row in `report-claims.ts` and a listener question per lesson, and would make a person's word part of the report's measuring. Governs R6, R7, R8.
- KTD3. **A hold is checked from `perform(piece, timeline)`, before any render.** Note length, phrase length, how long a part sounds without a gap, and notes struck together are all derivable from `PlayedPart` and `PlayedNote`, and `part.notes`, `part.bars`, `part.different`, `part.pieces` and `part.range` are already in `PartOutline`. The hook is handed the compiled piece that `PIECES.read` already has, with its timeline from `timelineOf` in `src/headless/piece/clock.ts`, so nothing is compiled twice. Chosen over the post-render figures: a hold must be told before anyone listens, and a render costs time the check does not have. Governs R6.
- KTD4. **Which matters can be held is a named table in one module, and everything else is a word.** Each row carries the figure it reads and a limit that is a named constant of this package, with its unit and a musical reason, attributed to nobody. A lesson whose matter is not in that table is handed over as the person's words. Chosen over guessing a check for any matter: a check nobody can measure would be a sentence pretending to be a figure. Chosen over a limit measured from the person's own praised material: that figure would be one person's, inside a package everybody installs, and the settled decision keeps their taste out of this repository. Governs R6, R7.
- KTD5. **Every sentence about a lesson lives in `say-lesson.ts` and ends with the call that bears against it.** It copies `src/headless/tools/say-rejected.ts`: a count, at most three named things with the person's reason in quotes, `N more`, then the literal call. For a lesson the call is `keep_verdict {"of":"<version>","fine":["<the matter>"]}`, which is the person's own word that the matter was fine; under KTD1 that one word takes the lesson off, so the sentence promises what the rule delivers. The page of U6 says the call is the person's to make and that a maker never sends it for them. Chosen over a sentence that only reports: every refusal in this package names the call that lifts it. Governs R9.
- KTD6. **Nothing new is exported from `src/headless/index.ts`.** The new modules are internal, so `headlessSymbols` in `src/__tests__/public-entry.test.ts` is unchanged. Chosen over exporting the lesson type for a consumer: nothing outside the package needs it yet.

### Assumptions

- The person's feedback is meant to steer what is made rather than to screen what reaches them. Their decision card on this is unanswered; two of its three options begin with steering.
- A matter said of two different works is better evidence than the same matter said twice of one work. The second is one listening, not two.
- "Phrases cut too short" is the first matter worth holding, because it is the one with counted evidence that it is worth holding at all: across the renders a verdict has already been written about, the longest stretch one part sounds for runs from about 15 s down to strokes of a third of a second, and the verdicts fall on opposite sides of that spread. The spread is the evidence that the matter matters; which listener said what, and of which piece, stays in their own records. The limit the table holds is the package's own, not either of them.

### High-Level Technical Design

```mermaid
flowchart TB
  V[("records, kind verdicts")] --> L[lessons.ts: what still holds]
  L --> H[holds.ts: what this piece breaks]
  L --> W[say-lesson.ts: the words]
  D[the written piece] --> P[perform, pre-render]
  P --> H
  H --> I["issues, kind mended"]
  I --> R["PIECES.read in make-music.ts"]
  R --> M["make.ts: the answer the maker reads"]
  L --> S["say-score.ts: what keep_verdict answers to {}"]
```

A lesson's life, as the verdicts decide it:

```mermaid
stateDiagram-v2
  [*] --> Narrow: a verdict names a matter of a part
  Narrow --> Role: a later verdict says it of other material
  Role --> Whole: again, of other material
  Narrow --> Gone: a later verdict says the matter was fine
  Role --> Gone
  Whole --> Gone
  Gone --> Narrow: it is said again
```

### Implementation Constraints

- `src/headless/listening/{standing,reading,verdicts}.ts` and `src/headless/tools/{keep-verdict,take-verdict,say-verdict,heard}.ts` are being rewritten on `claude/project-thread-9gqhfo`. Every new thing goes in a new file, and the two hooks into those files are one line each. U1 reads `standingOf` from one of them, so what it needs is that function's answer, which that branch is mending rather than removing. Fetch `main` just before the merge and bring it in.
- `src/headless/piece/held.ts` and `src/headless/__tests__/piece-held.test.ts` are taken: they are the in-memory cache of rendered stretches, imported by six files. The hold goes in `holds.ts` and `piece-holds.test.ts`.
- `src/headless` is linted by itself, because in one go with the rest it needs more memory than Node allows itself.
- A change a user of the package sees carries a changeset. The maker's answer gains lines, so this one does.
- After a change to a skill page, run `node scripts/gen-guide.mjs`. A page begins with a title and one sentence that stands for it, and is at most 6,000 characters.
- Every module opens with a prose `//` block saying what it is about and why. Named constants carry a `/** … */` that gives the unit and the reason.

---

## Implementation Units

### U1. What a person's words still hold

- **Goal:** the lesson itself, distilled from the verdicts, with its scope, its standing and its taking-off, as pure functions.
- **Requirements:** R1, R2, R3, R4, R5
- **Dependencies:** none
- **Files:** `src/headless/listening/lessons.ts`, `src/headless/__tests__/listening-lessons.test.ts`
- **Approach:**
  1. Define a `Lesson`: its matter (the report code where there is one, else the person's words as the package compares them), the words as they were said, the narrowest place it holds (part, section, work), its standing as a count of verdicts that bear it out on other material, and the versions it was said of.
  2. Read the words that still stand, through `standingOf` over the verdicts' labels, so a word a later verdict took back raises no lesson and sustains none. A label the person heard that was wrong is a candidate; one they said was fine takes the matter's lesson off.
  3. Widen by standing: with no bearing-out on other material a lesson holds at the part it was said of; one bearing-out, which is the second verdict, widens it to every part of that part's role; two, the third verdict, widen it to the whole piece. The role is read with `roleNamed` from `src/headless/piece/roles.ts` over the part name the label kept, since a verdict keeps a name and not a role. A name that names no role skips the role step and stays at the part until a further bearing-out widens it to the whole piece.
  4. Export `lessonsOf(verdicts)` for the pure case and `lessonsIn(host)` for the read, which goes through `verdictsOrNone(host)` so an unreadable store leaves the make alone.
- **Patterns to follow:** `src/headless/listening/standing.ts` for which of a person's words still stand and for keeping them narrow; `countedIn` for `standingOf` over `wordsIn`; `src/headless/tools/rejected.ts` for an answering object of questions read once per call, and its `lazily` idiom.
- **Test scenarios:**
  - One verdict naming a part raises a lesson that holds at that part and nowhere else.
  - A second verdict naming the same matter in another work widens the lesson to every part of that role; a second verdict naming it in the same work does not.
  - A third, of other material again, widens it to the whole piece.
  - A lesson whose kept part name names no role stays at that part on its second bearing-out, and widens to the whole piece on the third.
  - One later label saying the matter was fine takes the lesson off, and the lesson comes back when the matter is said again after it.
  - A matter with no report code is raised from the person's words, and the same words in a later verdict count as the same matter while other words for the same complaint do not.
  - A verdict of a blind reel that counts for nothing raises no lesson.
  - No verdicts at all answers no lessons and does not throw.
- **Verification:** the lessons a hand-written verdict history leaves are what the tests name, with no record written.

### U2. What a piece is held to

- **Goal:** the check, over the written piece, of the lessons that can be measured.
- **Requirements:** R6, R8
- **Dependencies:** U1, U3
- **Files:** `src/headless/piece/holds.ts`, `src/headless/__tests__/piece-holds.test.ts`
- **Approach:**
  1. A named table of the matters that can be held. It begins with one: phrases cut too short, read as the longest a part sounds without a gap and the shortest note it has. Each row carries the figure it reads and the limit it is held to, which is a named constant of this package with its unit and its musical reason, attributed to no person.
  2. `heldBy(piece, document, host)` reads the lessons, keeps those whose matter is in the table and whose scope covers a part of this piece, performs the piece once with `timelineOf(piece)`, and answers an `Issue` for each lesson the piece breaks. It answers nothing when `piece` is null, since a document that did not compile has its own issues.
  3. Every issue is `kind: 'mended'`, with `path` at the part it is of and `message` from `say-lesson.ts`. The answer is capped at a named small number with an `N more` tail, so the hold cannot fill the maker's list of what was mended.
  4. A matter that is not in the table answers no issue here; U3 hands it over as a word.
- **Execution note:** write the figures over `PlayedPart` first, against a piece whose phrases are cut short, before wiring the lessons in.
- **Patterns to follow:** `rejectedParts` in `src/headless/tools/say-rejected.ts` for walking `document.parts` and answering issues; `countNotes` in `src/headless/report/notes.ts` for reading figures off performed notes; `isHeldIn` for whether a part sounds in a bar; `listOf` in `src/headless/tools/make.ts` for the cap and its tail.
- **Test scenarios:**
  - A piece whose part is cut into strokes shorter than the held limit answers one issue naming that part.
  - The same piece with the lesson taken off answers none.
  - A lesson held at one part does not answer an issue for another part of the piece.
  - A lesson widened to the whole piece answers an issue for any part that breaks it, and no more than the cap, with a tail that counts the rest.
  - Every issue a lesson answers is `mended`, so nothing it says stops the piece being made.
  - A piece that breaks no lesson answers no issue and performs the piece once.
  - A null piece answers no issue.
  - A lesson whose matter is not in the table answers no issue.
- **Verification:** the issues are what the tests name, and nothing is rendered to produce them.

### U3. The words a lesson is told in

- **Goal:** every sentence about a lesson, in one module, each ending with the call that bears against it.
- **Requirements:** R7, R9
- **Dependencies:** U1
- **Files:** `src/headless/listening/say-lesson.ts`, `src/headless/__tests__/listening-say-lesson.test.ts`
- **Approach:**
  1. The sentence for a broken lesson: what it is of, the person's words in quotes, what was measured against what the table allows, then the call that bears against the lesson.
  2. The words for a lesson that cannot be measured: the person's words, ranked by standing, capped at a few, as one message with no place, for the maker to read before it writes.
  3. The lines for what `keep_verdict` answers to `{}`: which lessons hold with their scope, which of the last pieces broke one, how many matters a later verdict spoke of and no longer called wrong, and how many held lessons have had no later word at all.
  4. Counting and listing go through `counted`, `quoted` and `listedShort`; nothing is pluralised by hand.
- **Patterns to follow:** `src/headless/tools/say-rejected.ts` for the count, the three named things with the reason in quotes, the `N more` tail and the literal lift call; `src/headless/tools/say-score.ts` for lines held to a character budget.
- **Test scenarios:**
  - A broken lesson's sentence holds the person's words in quotes and the exact call that bears against it.
  - A lesson the person gave no words for says so rather than quoting nothing.
  - More lessons than the cap are named up to the cap with an `N more` tail.
  - The words handed to a maker are ranked by standing and cut at the cap, and carry no place.
  - The lines for `keep_verdict` name the two counts apart: matters spoken of again and no longer called wrong, and lessons with no later word.
  - No sentence names a product, a brand, a maker, an artist or a track.
- **Verification:** the sentences match the tests, and every one that tells a broken lesson ends with a call.

### U4. The maker is told before it renders

- **Goal:** `make_music` tells the maker which lessons the piece breaks, and what the person said that no figure can check, when the piece is read.
- **Requirements:** R6, R7, R8, R13
- **Dependencies:** U2, U3
- **Files:** `src/headless/tools/make-music.ts`, `src/headless/__tests__/tools-held.test.ts`
- **Approach:**
  1. One line in `PIECES.read`: `issues: [...(await rejectedParts(document, host)), ...issues, ...(await heldBy(piece, document, host))]`. The hold comes last so the reader's own lines are the ones kept when the list is cut.
  2. The words for the matters no figure checks ride the same hook, as a `mended` issue with an empty `path`, which `issueLine` writes as the message alone. So they reach a `"check": true` answer as well as a made one, since `mendedLines` is in both; a field of `WordsOptions` would reach neither, because the check path answers through `outlineText`, which takes no options, and a report exists only after the render.
  3. No tool gains an input and no tool is added, so the caps in `tools-list.test.ts` are untouched.
- **Patterns to follow:** `src/headless/__tests__/tools-rejections.test.ts` for the end-to-end shape: a `Disk`, a `libraryOf`, a `hostOf({ library })` whose `records` is already a `memoryRecords()`, then `callTool(makeMusic, …)` and assertions on the answer's text.
- **Test scenarios:**
  - A host whose verdicts hold a lesson, and a piece that breaks it, answers with that lesson in the mended lines and still makes the piece.
  - The same call with no verdicts answers as it does today, word for word.
  - A piece sent with `"check": true` is told the broken lesson, and handed the person's unmeasurable words, without rendering.
  - A piece with more mended lines of its own than the list holds keeps them and cuts the hold's.
  - A store that cannot be read leaves the make alone and says nothing of lessons.
  - The same verdict history written and then read from a fresh host, with nothing of the first call left in memory, holds the piece to the same lesson.
  - `tools-list.test.ts` still passes, with no tool added and no input added.
- **Verification:** `callTool` answers carry the lesson lines, and the existing make tests are unchanged.

### U5. The loop can be seen

- **Goal:** what `keep_verdict` answers to `{}` shows which lessons hold, which were broken, and what has stopped coming back.
- **Requirements:** R10
- **Dependencies:** U1, U3
- **Files:** `src/headless/tools/say-score.ts`, `src/headless/tools/keep-verdict.ts`, `src/headless/__tests__/tools-keep-verdict.test.ts`
- **Approach:**
  1. `scoreText` takes the lesson lines as a third argument and places them before what the person liked, which takes the room the rest leaves.
  2. One line at the call site in `keep-verdict.ts` passes `lessonLines(all)`, built from the verdicts it already reads.
  3. What has stopped coming back counts only matters a later verdict spoke of: a matter said wrong before a lesson held, named again by a later verdict of a piece, and not called wrong there. A matter nobody has spoken of since is counted apart, as a lesson with no later word, so silence is never read as repair.
- **Patterns to follow:** the budget and the caps in `src/headless/tools/say-score.ts`; `spokenLine` for how a count is said.
- **Test scenarios:**
  - A verdict history with one held lesson answers a line naming it and its scope.
  - A matter said wrong, then named by a later verdict and not called wrong, is counted as one that has stopped coming back.
  - A matter said wrong and never spoken of again is counted among the lessons with no later word, and not among those that stopped coming back.
  - A matter said wrong again after its lesson held is in neither count.
  - The whole answer stays within its character budget when there are many lessons.
  - A history with no lessons answers as it does today.
- **Verification:** the answer to `{}` carries the lesson lines and still fits its budget.

### U6. The page, the glossary and the changeset

- **Goal:** a maker reading the skill pages finds how the loop works and which word to follow, and the glossary names a lesson.
- **Requirements:** R11, R12, R14
- **Dependencies:** U4, U5
- **Files:** `skills/make-music/references/learned.md`, `skills/make-music/references/by-ear.md`, `skills/make-music/SKILL.md`, `src/headless/tools/guide/pages.gen.ts`, `CONCEPTS.md`, `.changeset/`
- **Approach:**
  1. A new page says what a lesson is, that it comes from the verdicts and from nothing else, that a broken one is told before a render, how one later word of the person's takes it off, and that a maker never sends that word itself: the call is theirs to make.
  2. The same page says which word the maker follows where a lesson and a person's own `taste.md` disagree, per R14.
  3. One link from `by-ear.md`, which no other branch is editing, and one line in `SKILL.md`, kept to a line so whoever merges second can join it by hand.
  4. A `Lesson` entry in `CONCEPTS.md`, under the section on music written by a model, beside **Verdict** and **Rejection**: it says what a lesson is, that it is derived and never kept, and that it never moves a report's threshold, which is what the **Verdict** entry already says of a verdict. The **Verdict** entry itself is left as it is.
  5. `node scripts/gen-guide.mjs`, then a changeset for the maker's new lines.
- **Patterns to follow:** the existing reference pages for the register and the length; the existing `CONCEPTS.md` entries for the shape, including the `_Avoid:_ ` line where a word would be taken for another thing.
- **Test scenarios:** Test expectation: none for the prose itself -- `src/headless/__tests__/guide-pages.test.ts` fails when `pages.gen.ts` is not what the script would write, and `guide-examples.test.ts` fails an example that is not a legal call. Both cover this unit.
- **Verification:** `node scripts/gen-guide.mjs --check` is clean and the guide tests pass.

---

## Verification Contract

| What | Command | When |
|---|---|---|
| Types, lint, tests, build, package | `pnpm check` | before the merge, whole |
| The new modules alone, while building | `pnpm vitest run src/headless/__tests__/listening-lessons.test.ts src/headless/__tests__/piece-holds.test.ts` | after each unit |
| The make path end to end | `pnpm vitest run src/headless/__tests__/tools-held.test.ts src/headless/__tests__/tools-rejections.test.ts` | after U4 |
| The guide pages | `node scripts/gen-guide.mjs --check` | after U6 |

The whole test run is not skipped before the merge: it caught a slowdown on this branch that no reader had seen. `src/headless` is linted by itself.

Measured exit: a piece that breaks a held lesson is answered with it before any render, and the answer to `keep_verdict {}` names how many matters have stopped coming back and how many lessons nobody has spoken of since.

---

## Definition of Done

- Every requirement R1 to R14 is met, and each unit's test scenarios are written as tests that fail without the unit's change.
- A lesson is nowhere in the repository: no record kind, no file, no quoted word of a person, and no limit measured from a person's recordings.
- No tool was added and no tool gained an input; `tools-list.test.ts` passes untouched.
- `src/headless/index.ts` exports nothing new, so `public-entry.test.ts` is untouched.
- The two hooks into `make-music.ts` and `keep-verdict.ts` are one line each.
- `main` was fetched and brought in just before the merge, and `pnpm check` passed on that result.
- Nothing is left in the diff from an approach that did not work out.

---

## Sources & Research

- The rejection path, which the lesson copies: `src/headless/tools/rejections.ts` (the two-phase write), `src/headless/tools/rejected.ts` (the answering object, `lazily`, `leftOutOf`), `src/headless/tools/look.ts` (`amongOwn`, the filter proper), `src/headless/tools/say-rejected.ts` (`becauseRejected`, `liftCall`, `rejectedParts`).
- Which of a person's words still stand: `standingOf`, `isTakenBack` and `compared` in `src/headless/listening/standing.ts`, and `countedIn`, which is how `keep_verdict`'s own score already reads them.
- The one hook: `PIECES.read` in `src/headless/tools/make-music.ts`, and the `Issue` type in `src/headless/issues.ts`, where `wrong` stops the work, `mended` does not, and `issueLine` writes an issue with no `path` as its message alone. `src/headless/tools/make.ts` holds the caps and the bullets: `onceEach`, `listOf`, `mendedLines` at four call sites including the check path, `MOST_MENDED = 12` and `MOST_WRONG = 24`.
- What is knowable before a render: `perform(piece, timeline)` in `src/headless/piece/perform.ts` (`PlayedPart`, `PlayedNote` with `atSec`, `durSec`, `slurred`, `swell`), `timelineOf` in `src/headless/piece/clock.ts`, `roleNamed` in `src/headless/piece/roles.ts`, `countNotes` in `src/headless/report/notes.ts`, and `PartOutline` in `src/headless/report/types.ts`. Loudness and brightness are post-render only, in `src/headless/report/measure.ts` and `WholeReport.balance`. `outlineText` in `src/headless/report/words.ts` takes no options, and `reportText`'s `WordsOptions` needs a report, which exists only after the render.
- The name that was taken: `src/headless/piece/held.ts` is the in-memory cache of rendered stretches, with its own `piece-held.test.ts`, imported by `piece/render.ts`, `piece/groups.ts`, `piece/make.ts`, `listening/trial.ts` and two test helpers.
- What already carries a person's words: `skills/make-music/references/checking.md` tells the maker to keep them in a `taste.md` and read it before the next piece, and step 1 of `skills/make-music/SKILL.md` asks after one.
- The cost of the other channel: `CLAIMS` in `src/headless/__tests__/report-claims.ts` does not compile without a row for a new code, and `QUESTIONS` in `src/headless/listening/questions.ts` does not satisfy its type without an entry.
- The caps: `src/headless/__tests__/tools-list.test.ts` holds each tool under 3,500 characters, `keep_verdict` under 1,500 with eleven inputs already, and the fourteen together under 24,000.
- The glossary: `CONCEPTS.md` **Verdict** says that how often the report was right "moves the order in which remarks are told and never a threshold", and **Rejection** is the person's own veto, which "holds until it is lifted".
- What the report missed: `docs/report.md` and `docs/status.md` carry the 539 of 1,153 planted faults, and `docs/report.md` says nobody has listened to any of that material.
- `docs/solutions/best-practices/mutation-check-a-measuring-harness.md`: a harness that claims to catch something must be checked by removing the thing it catches, and the removal must be seen to have applied. Each unit's tests are written so that they fail without that unit's change.
- `docs/solutions/best-practices/a-headroom-claim-names-the-patch-it-was-measured-on.md`: a claim holds only for what it was measured on, and a wider claim needs evidence over the wider set. This is why a lesson's standing is what widens its scope.
- `docs/solutions/logic-errors/knob-moved-while-device-sleeps-glides-under-first-note.md` and `controls-moved-while-a-kit-device-sleeps-glide-through-the-next-note.md`: state set while nothing is running takes effect on one path and is already in place on another. A lesson written by a verdict and read at the next make crosses that boundary, so U4 is tested both back to back and from a fresh host.
