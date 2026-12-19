---
title: A line that no test notices is a missing row, a useless line or a fault
date: 2026-12-19
category: best-practices
module: tests of the headless engine (src/headless/__tests__)
problem_type: best_practice
component: testing_framework
severity: medium
applies_when:
  - Lines of TypeScript are changed one at a time to see whether a test notices
  - Such a run says that no test notices, or that one does
  - A row is written for a limit, or for one of two limits that stand one behind the other
  - A test measures two tones at once
tags: [mutation-testing, vitest, tests, thresholds, headless]
---

# A line that no test notices is a missing row, a useless line or a fault

## Context

[Taking each trait out of a device](./mutation-check-a-measuring-harness.md)
shows what its native harness does not measure. The tests of the headless engine
were tried in the same way: one line of its TypeScript is changed in a scratch
copy, the tests run, and the line is put back. That was done some two thousand
times in about thirty rounds, counted while it was built. Of the changes that
the writer of a part chose, about four in five were noticed at once. For most of
the others a row was missing, which is one case of a test.

## Guidance

**Run the tests on the untouched source first.** Where they do not pass there,
every change counts as noticed, and that says nothing.

**Tell a run that was ended from one that failed, and do it again.** A change to
`blindNoes` in `src/headless/listening/said-no.ts` failed two rows of
`said-no-blind.test.ts`. One of them holds that rule. The other goes through
twelve random talks, and on a busy machine it had run into the five seconds that
Vitest gives a row. With more time it passed. A run that is ended for its memory
says as little. If it ends each time with room to spare, the change hangs it.

**Before you write that nobody notices, run the whole file and the files beside
it.** Take the rule of `c5c3412f` out of `src/headless/piece/change.ts`, and all
34 rows of `piece-change.test.ts` pass. The row that holds it is in
`piece-written-out.test.ts`.

This script does the first two, and for the third it is given whole files. It
runs in a scratch copy that has a link to `node_modules`:

```bash
run() { npx vitest run --testTimeout=60000 "${tests[@]}" > run.out 2>&1; }
try() { # <file> <sed expression>
  cp "$1" kept.tmp && sed -i -E "$2" "$1"
  if cmp -s "$1" kept.tmp; then echo "changed nothing: $2"; return; fi
  run; code=$?; mv kept.tmp "$1"
  if [ $code -eq 0 ]; then echo "nobody noticed: $2"
  elif [ $code -gt 1 ] || grep -qE 'Test timed out|out of memory|Worker exited' run.out
  then echo "ended, do it again: $2"
  else echo "noticed: $2"; grep '^ FAIL ' run.out | sort -u; fi
}
tests=("$@"); run || { echo 'they fail on the untouched source'; exit 1; }
try src/headless/piece/change.ts 's/^ *if \(before\.length === 0 .*continue$//'
```

**Then find out why nobody notices, before you write a row.** Each of these was
met:

- **A row is missing.** This is the usual one. `465bddce` has the rows for six.
- **No caller has a use for the line.** Take it out, as `467fceae` did with a
  condition that nothing could reach. In one round, as counted then, six of
  thirteen were of this kind.
- **Another line does the same.** One of the two goes. `b6d3c74f` took out a
  `heard === 0` before a `takes.slice(0, heard)`, which is empty then anyway.
- **A fault makes the line useless.** In `src/headless/piece/written-out.ts` the
  default in `const [before = way] = waysIn(was)` keeps what was said of a part
  before it was said what it plays. It could be taken out, and 78 rows in four
  files passed. The reason was a rule in `change.ts`, which took such a part for
  one with another way to play and threw all of that away again. `c5c3412f`
  mends the rule, and since then a row fails without the default.

**Write a case that is right at a limit and one that is just over it.** One that
lies far beyond passes wherever the limit is. `verdicts-told.test.ts` works out
how much other text leaves room for thirteen lines on a page, and holds that one
character more leaves twelve.

**Where two limits stand one behind the other, write a row for each in which the
other one is not reached.** `likedLines` in `src/headless/tools/say-score.ts`
cuts a list to twelve, and then to the room that is left on the page. Without
the first cut the row that holds a whole page still passes, because the second
one comes after it. The row with fifteen short things does not.

**Give two test tones that sound together pitches a little apart.** At one pitch
they add up by their phase, so what a test measures of them is chance. That is
why the tones of `NEAR` in `report-answers.test.ts` lie 5 Hz and more apart.

## Why this matters

A wrong "noticed" leaves a line that nothing holds. A row that is written before
anybody asks why nothing noticed can hold a fault in its place.

## When to apply

- When a part of the engine is done and its tests pass.
- Again with changes that somebody else chooses. When all 112 changes to the
  detectors of [the report](../../report.md#what-holds-it-to-its-claims) were
  noticed, another reader chose 38 more, and 25 of those were.

## Related

- [A rule that hears, cuts or moves recordings is measured on recordings](./a-rule-that-hears-recordings-is-measured-on-recordings.md):
  a mend is held against the cases that were right before it as well.
