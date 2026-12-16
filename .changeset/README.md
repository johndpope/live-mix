# Changesets

Every change that a user of the package sees adds a changeset (`pnpm changeset`).
While the package is `0.x`, a **minor** bump means breaking and a **patch** bump
means everything else; both consumer apps pin exact versions and migrate one at a
time per breaking bump.

Merging the "Version Packages" PR that the release workflow opens publishes to
GitHub Packages with the workflow's own `GITHUB_TOKEN`.
