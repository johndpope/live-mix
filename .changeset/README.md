# Changesets

Every change that a user of the package sees adds a changeset (`pnpm changeset`).
While the package is `0.x`, a **minor** bump means breaking and a **patch** bump
means everything else; both consumer apps pin exact versions and migrate one at a
time per breaking bump.

Merging the pull request "chore: version packages (merging it publishes to npm)", which
the release workflow opens, does what its title says once the run after it is approved:
[Releasing](../docs/contributing.md#releasing).
