---
title: An offered call is tested by sending it where two things stand
date: 2026-12-19
category: best-practices
module: tests of the headless tools (src/headless/__tests__)
problem_type: best_practice
component: testing_framework
severity: high
applies_when:
  - An answer of a tool ends in a call that can be sent as it stands
  - A word of a person takes back or confirms something that was said before
  - A rule is trusted because random talks found nothing against it
  - A test hands a tool a library that is held in memory
tags: [headless, tools, verdicts, offered-calls, random-tests, stand-ins]
---

# An offered call is tested by sending it where two things stand

## Context

Many answers of the headless tools end in a call that can be sent as it stands,
such as `keep_verdict {…}` to say that something is fine by now. Its words can
be right while what comes of it is wrong. Four faults like that went past every
test in December 2026, more than 400 random talks among them. Readers found
them by thinking of two things that stand side by side:

- **Two complaints about one part, under one code.** The call that says that the
  first is fine by now took the second one off as well (`ac11d691`).
- **Two parts of which a report says the same.** Both were asked about by one
  name, so an answer about one of them was kept for both (`a1bb9cc7`).
- **A wrong note, and another one in that section of the next version.** A no to
  the first held for the second too, so no reel asked about it (`b11a167f`).
- **A sound that was turned down, and a program that was just started.** Nothing
  had opened its library yet, so it offered that sound again (`aaaf8507`).

## Guidance

**Send the call as it stands, and compare all that stands before and after.** In
`verdicts-now.test.ts`, `linesIn` has the lines of an answer that offer a call,
`offeredIn` reads the call out of one, and `left` has the complaints that stand.
`asideOf` in `talks-support.ts` gives each call its own copy of what was said:

```ts
for (const line of await linesIn(host)) {
  const said = offeredIn(line) ?? {}
  const aside = await asideOf(host)
  vi.setSystemTime(Date.now() + DAY)
  const { text } = await callTool(keepVerdict, said, aside)
  const others = all.filter((words) => !line.startsWith(`"${words}"`))
  expect(await left(aside), text).toEqual(others)
}
```

A call that waits for an answer nobody gave yet is sent as well. It has to be
refused and to keep nothing (`isRefused` in `verdicts-by-name.test.ts`).

**Put a second thing beside the one that is meant.** The text of the call in the
second fault was held for a report with two codes. With one code for two parts
it had that code both under `wrong` and under `fine`, which is refused as soon
as somebody sends it. These situations were met, and each has a row by now,
which is one case of a test:

- two complaints about one part under one code, and a part or a section that the
  newest version no longer has (`verdicts-now.test.ts`);
- one code for two parts or two sections (`verdicts-by-name.test.ts`);
- other wrong notes in the same section (`said-no-notes.test.ts`);
- a version made from an older one than the last (`said-no-blind.test.ts`);
- a piece of the same title in another folder (`verdicts-whose.test.ts`).

**Random talks find only what they can draw.** `randomTalk` in
`talks-support.ts` draws pieces, their reports and what somebody says of them.
Before the first fault was mended, a test sent each offered call of sixty such
talks, compared what was left and passed. Only one of the sentences to draw from
was under `timing`, and the fault needs two. `OF_FEW` beside it has four, and on
the old source the ninth talk that drew from it failed. So ask of each list that
a talk draws from which two things in it can meet. Count how often they did, and
let the test fail where that is seldom, as `verdicts-left-to-ask.test.ts` does.

**Write by hand what they do not draw.** Today no random talk names the notes
that are wrong, makes a version from an older one than the last, or has a second
folder. A rule that goes by the numbers of the versions passes all twelve talks
in `said-no-blind.test.ts`. Only the row with such a version fails.

**Let a stand-in begin as closed as the real thing.** `libraryOf` in
`tools-support.ts` knows its folders from the start. The library of a real
program, `onDemand` in `src/node/host.ts`, answers `rejected()` and `get()` with
nothing until something has opened it. So a tool that forgets
`await library.refresh()` is right in the test and wrong in a program that was
just started. `tools-label-sound.test.ts` has a library that begins empty, made
with `libraryOf(DISK, [])` and a `refresh` that adds the folder. `host.test.ts`
in `src/node/__tests__/` asks real programs that were just started.

## Why this matters

The next version is made with what still stands. A complaint that was taken off
by mistake is told to nobody any more, and after a no that was laid to the wrong
note no reel asks about that one. The person has to find it and say it again.

## When to apply

- When an answer gets a new call, or a call gets other words.
- When a rule decides which of the things said before a new word is on.
- When a tool reads the library.

## Related

- [A merge without a conflict can still be broken](./a-merge-without-a-conflict-can-still-be-broken.md):
  two rules need a row in which they differ.
- [A line that no test notices is a missing row, a useless line or a fault](./a-line-that-no-test-notices-is-a-missing-row-a-useless-line-or-a-fault.md):
  how to see whether a row holds anything.
