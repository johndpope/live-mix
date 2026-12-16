---
title: A new reference page costs its skill's own page its first sentence
date: 2026-12-16
category: best-practices
module: skills (scripts/gen-guide.mjs)
problem_type: best_practice
component: tooling
severity: medium
applies_when:
  - A page is added under a skill's references/ folder
  - gen-guide refuses a skill whose page is over its cap
  - A skill's SKILL.md is being added to
tags: [skills, guide, generated, cap, make-music]
---

# A new reference page costs its skill's own page its first sentence

## Context

`node scripts/gen-guide.mjs` writes one guide page for each page of a skill, and
the page it writes for `SKILL.md` lists that skill's references, each with its
own first sentence. The generated page is held under 6,000 characters.

On 16 December 2026 a thread added one page, `references/learned.md`, to
`skills/make-music`, wrote nothing else into `SKILL.md`, and the generator
refused: 6,213 of 6,000. The first reading of that refusal was that `main` was
already over the cap, since nothing had been added to the file the number was
about. It was not. On `main` that page counted 5,996, four characters under,
and the new page's own first sentence was the 217 that broke it.

## Guidance

**A page under `references/` is an edit to `SKILL.md`.** Budget its first
sentence against the cap before writing it, and write that sentence short.
A skill with many references spends most of its page on the list of them.

**Read the refusal as being about the generated page, not about the tree.**
Before believing a cap was already broken, run `node scripts/gen-guide.mjs
--check` on a clean checkout of `main`. It exits 0 and says the generated files
are up to date, or it prints the count. That one command is the difference
between mending a file and mending nothing.

**Make room by moving prose out, not by cutting what the maker needs.** The
worked example in `skills/make-music/SKILL.md` was moved word for word to
`references/a-piece.md`, with a one-line link in its place. The page went from
6,213 to about 4,500, the example stayed whole, and the skill gained a page
another thread could add to. Prose that a reader reaches for once belongs in a
reference page; the steps belong in `SKILL.md`.

**Run the generator after any change to a skill's pages, and commit what it
writes.** `src/headless/tools/guide/pages.gen.ts` is generated, a test fails
when it is not what the pages give, and `--check` is the read-only form for a
review.
