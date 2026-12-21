# Changesets

Every change that a user of the package sees adds a changeset (`pnpm changeset`).
While the package is `0.x`, a change that breaks something gets a **minor** bump. One
that breaks nothing may have a **minor** or a **patch** bump. With the range `^0.2.1` npm
takes the next patch version by itself and no minor one, so nothing breaks unasked. An
app that pins one commit meets a break when somebody moves its pin.

The changelog shows the first paragraph of a changeset and, where more follows, a link to
the whole. So write that paragraph for somebody who uses the package and reads nothing
else: what is new or what was wrong, and what breaks, with what to write instead. When it
ends in a colon, the list or the block of code after it is shown too. Write "Three more
reverbs" and not "There are 23 reverbs now": another change of the same version may add one
more.

Put `**Breaking:**` in front of what breaks, in that first paragraph. Whoever moves to a new
version looks for that word, since the number does not tell it. Something breaks when an app
that uses an older version, or pins an older commit of `main`, has to be changed for it: a
name is gone, an object of the app's own needs one more method, a browser no longer does.
Where only a saved piece or a stored test result comes out otherwise, the paragraph says so
without that word.

Merging the pull request "chore: version packages (merging it publishes to npm)", which
the release workflow opens, does what its title says once the run after it is approved:
[Releasing](../docs/contributing.md#releasing).
