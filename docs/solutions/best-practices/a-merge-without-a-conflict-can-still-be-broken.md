---
title: A merge without a conflict can still be broken
date: 2026-12-19
category: best-practices
module: merging branches that changed the same code (src/headless)
problem_type: best_practice
component: development_workflow
severity: high
applies_when:
  - Two branches that both changed src/headless are merged, or a newer main is brought into one
  - Git reports no conflict, or marks another place than the one that is wrong
  - A text is too long after a merge and was short enough on each side
tags: [git, merge, branches, typecheck, tests, text-limits]
---

# A merge without a conflict can still be broken

## Context

Git compares lines. It marks two changes to the same lines, and it says nothing
of a line that is wrong now because of a change somewhere else. This repository
has 260 merges between 15 and 19 December 2026, and in 32 of them the merge
commit also changes a file in which git had marked nothing. These are the kinds
of break that were met, each in a place without a mark:

- **A name was moved.** Three files of the tests took `verdictsOrNone` from
  `src/headless/listening/verdicts.ts`, and the other side had moved it out of
  that file (`06e17e6e`, mended in `fa2dbee7`).
- **An object that a test builds by hand lacked a field.** One side wrote
  `({ part, bands }) as unknown as PartRows`, and the other had given every such
  row a field `wet`. The cast hides this from the types too, so only running
  that test shows it (`e214651f`).
- **A test wanted what the other side had changed on purpose:** a sentence that
  was worded anew (`35dbfe77`), or a call that now waits for somebody's answers
  before it is sent (`ca07b6e4`).
- **A text was over its length.** Each side had added to one page of the guide
  and stayed within its 6,000 characters. Together they came to 6,113, in a
  merge with no conflict at all (`043833ae`).
- **One thing was there twice.** Both sides had built the same step for a change
  to a piece, each in a new file of its own. Git kept both, and `changePiece`
  called one after the other (`856fe912`).
- **Two rules, each of them right, gave a false answer together.** On one side,
  whoever asks for a piece by its title alone starts from no version of it. The
  other side says of a remark whether the version in hand was made from the one
  that it is on. After the merge (`6b316444`, mended in `c1729819`) an answer to
  a title alone said "which this one is not made from", with none in hand.
- **Two rules answered one question.** One side told by their numbers which
  version comes after another, and the other by what each was made from
  (`06e17e6e`). The merge kept the second rule, which is right, but no row of
  `said-no-blind.test.ts` told the two apart until `f951aec3` added one.

## Guidance

**Before the merge, read what both sides did to the files that both changed.**
For the branch in hand and the `main` that was just fetched, this lists them:

```sh
base=$(git merge-base origin/main HEAD)
comm -12 <(git diff --name-only $base origin/main | sort) <(git diff --name-only $base HEAD | sort)
```

The list is short: 12 to 26 files in five of the merges above, where one side
had changed up to 652. The last three breaks above were all in files of such a
list. Read the whole file, also where git has marked a part of it. In `6b316444`
the mark was in one function of `src/headless/tools/still-wrong.ts`, and the
false answer came out of another one.

**Of each rule that both sides touched, ask in which case the two would answer
differently, and write that case as a row of a test.** The rows of the two sides
do not have it. In `said-no-blind.test.ts` each version was made from the one
before it, and there both rules say the same. The new row makes a third version
from the first one. With the rule by number put back, it is the only one of the
35 rows of that file that fails.

**Then check the types, before any long run of tests.** `pnpm typecheck` also
goes over the tests, the playground, the browser tests and the examples. Vitest
reads no types, so test files that do not reach the broken line go on passing.
The types find what the list above does not show, such as a moved name in a file
that only one side has. Check each side by itself too: of the seven type errors
after `06e17e6e`, two had been on one side before the merge.

**Then run what holds a text, a list or an offered call.** That is
`node scripts/gen-guide.mjs --check`, and in `src/headless/__tests__/` the files
`tools-list`, `tools-music-guide` and `report-words`. `report-clean` beside them
and `by-ear` in `src/node/__tests__/` render sound and take longer. Where a text
is too long, say it shorter. The limit stands for what a reader can take in.

**At the end run `pnpm check`, and compare what ran with what was to run.**
Vitest that is given the names of test files runs those that it finds, says
nothing of the others and ends with 0. So a list from before the merge can run
fewer files than it names.

## Why this matters

`pnpm check` finds what a type or a test holds, which is most of the list above.
It does not find two rules that meet in a false answer. Each side wrote its
tests before it knew of the other rule, and whoever makes the merge is the first
to have both in front of them.

## When to apply

- At every merge of two branches that both changed `src/headless`, and each time
  that a newer `main` is brought into a branch.
- When you read a merge that somebody else made. `git show --remerge-diff` and
  its hash show what was changed by hand, against what git alone makes of it.

## Related

- [A new reference page costs its skill's own page its first sentence](./a-new-reference-page-costs-its-skill-its-first-sentence.md):
  how to make room on a page of the guide.
