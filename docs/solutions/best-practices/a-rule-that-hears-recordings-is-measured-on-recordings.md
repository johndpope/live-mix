---
title: A rule that hears, cuts or moves recordings is measured on recordings, and on the kinds it was not made for
date: 2026-12-19
category: best-practices
module: hearing, cutting and moving recordings (src/library)
problem_type: best_practice
component: testing_framework
severity: high
applies_when:
  - A rule is written or changed that labels, cuts, tunes or moves recordings
  - All tests beside it play sounds that they compute themselves
  - A limit was read from one kind of recording, such as drum loops
  - A new way is to take the place of the one that is in main
tags: [recordings, loops, instruments, thresholds, computed-sounds, measuring]
---

# A rule that hears, cuts or moves recordings is measured on recordings, and on the kinds it was not made for

## Context

No recording is in this repository, so everything under `src/library` that hears, cuts or moves one is tested on sounds that the tests compute. These tests hold a rule once it is right. They do not show that it is right. In December 2026 two rules passed all of theirs and would have done harm in `main`:

**A loop that is moved to another tempo or key.** A new way of moving it kept each stroke on its pitch and at its length. On 142 recorded loops that held as well: from a stroke to 60 ms before the next one the pitch was off by 1.6 cents in the middle, where `main` was off by 5.9. But in the last 190 ms before the next stroke, where a stroke that is made longer has its joint, there were 7,400 holes and bumps, and `main` had 6,669. A computed note stands alone and dies away evenly. In a recording something nearly always rings on over the joint. With a new joint, measured on the same loops before the merge, it is 6,320, and a stroke is 1.8 cents off in the middle.

**The snare of a kit that is cut out of a drum loop.** The rule was read from 44 recorded loops: a snare is among the loudest strokes, and it comes again. There it gave 12 right snares and none that was wrong, where `main` gave 14 right ones, 2 that were half right and 12 wrong ones. The same code also cuts recordings in which somebody strikes every drum of a set by itself. In 108 takes of that kind, laid together out of recorded strokes, `main` found 77 right snares, and the rule left 38 of them.

Both were found before the merge, by somebody who had not written the rule and who held it against recordings.

## Guidance

**Hold it against what `main` does today, place by place.** A mean hides the places that got worse, and so does "better than my last version": the version of the loops before that one had 5,172 holes and bumps in the same places, fewer than `main`. So each new step is held against `main` and against every step before it.

**Measure where the rule can go wrong, and not only where it was made to work.** The new way was made for the middle of a stroke, and there it was right from the start. It went wrong at the seam.

**Ask which other recordings go through the same code, and try ten of each kind.** Loops, breaks, takes of single strokes, one voice or one string that plays a phrase, a soft take in a noisy room. Where no whole one is at hand, one that is laid together out of recorded strokes will do, and there it is known what is right.

**Where a neighbour fails, look for what tells the two kinds apart before you move a limit.** No level and no pitch told a beat from a row of single strokes. The order did: whoever records a set goes through it drum by drum, or round by round.

**Bring the case back as a computed sound.** Once a recording has shown what is hard, a test can compute just that: a note that rings on over a joint, five drums one after another. `sure-snare.test.ts` and `fit-joint.test.ts` are made of such cases.

**Keep the counts and leave the recordings.** How many of how many were right may stand in a doc or a comment. Names of files, packs and folders of whoever lent the library may not.

## Why this matters

A person hears a wrong snare, or a bump before each note, at the first try, and no test here can. The computed sounds were made by whoever wrote the rule, so they hold what that person already knew to be hard.

## When to apply

At each change of a limit or of a way in `src/library/hear`, `src/library/instruments` and the files `src/library/fit*.ts`, before it goes into `main`. A change that only renames or moves code needs none of it: there, the answers before and after are held against each other to the letter.
