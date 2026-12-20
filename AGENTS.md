# AGENTS.md

The guide for agents and people working in this repository. `CLAUDE.md` is a
symlink to this file. [README.md](README.md) says what the engine is, and
[CONCEPTS.md](CONCEPTS.md) its ideas. What lies in [skills/](skills) is for agents
that make music with the package, not for work on it: after a change to a page
there, run `node scripts/gen-guide.mjs`.

Before you change an area, look in [docs/solutions/](docs/solutions) for what went
wrong there before. Each page there is one problem that was solved, and what it taught.

`pro-ui/` is a copy and is not changed here: [docs/pro-ui.md](docs/pro-ui.md)
says where it is worked on and how a newer one is brought.

## Checks before a merge

`pnpm check` runs the typecheck, the lint, the tests, the build and the
package check. Run it yourself; do not count on CI to have run it.

## Contributing from outside

Before starting work here, read `welcome` in compound.yaml
on the main branch. If your kind of work is
not listed there, stop.

Work that a teammate asked you for directly is not from outside.

## Git

External contributors open a pull request on a branch per `compound.yaml`.

Maintainers with push access work on a branch, and when the work is done and
`pnpm check` passes, merge it into `main` directly. Commit nothing to `main`
directly. Fetch `main` just before and bring it into the branch if it moved.
A change a user of the package sees carries a changeset (`pnpm changeset`).
The app in kieranklaassen/ambient-live pins a commit of `main`, so a merge
here reaches it only when that pin moves.

A commit's subject is a plain sentence about what the engine does now. It has
no `feat:` or `fix:` in front.
