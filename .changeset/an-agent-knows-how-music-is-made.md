---
'@kieranklaassen/live-mix': minor
---

An agent is told how music and sound effects are made with this package. It brings six skills, plain
Markdown as the open specification of agent skills has it: `skills/make-music`,
`skills/make-music-from-a-story` for a piece that tells something and ends,
`skills/make-sound-effects`, `skills/make-game-audio` for all the sound of a game,
`skills/use-sound-libraries` for the folders of loops and samples that a person owns, and
`skills/make-instruments-from-samples`. Each has the pages it sends an agent to, and a test reads
every example in them the way the tools do. The tool `music_guide`, the first in `HEADLESS_TOOLS`,
answers with the same pages for a model that has no skill files, one page to a call. It begins with
the first one, which names all the others, when it is asked for nothing.

The repository is a plug-in of agent programs as well. `claude plugin marketplace add
kieranklaassen/live-mix` and `claude plugin install live-mix@live-mix` give an agent the skills and
start `live-mix mcp` for it, once the package is on npm.
