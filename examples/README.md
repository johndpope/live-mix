# Examples

What the docs show, as files. Each one stands on a page exactly as it is here,
and a test fails when only one of the two is changed.

| Folder      | What it holds                                               | The page it stands on                                                                                                                                                          |
| ----------- | ----------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `pieces/`   | Pieces of music                                             | [Pieces](../docs/pieces.md)                                                                                                                                                    |
| `sounds/`   | Sound effects                                               | [Sound recipes](../docs/sound-recipes.md)                                                                                                                                      |
| `banks/`    | The sound of a game, each in one document                   | [The sound of a game](../docs/game-audio.md)                                                                                                                                   |
| `scripts/`  | What happens in a game, with which such a bank is rehearsed | [The sound of a game](../docs/game-audio.md#bake-and-rehearse)                                                                                                                 |
| `headless/` | Code for Node and for a game                                | [Without a browser](../docs/headless.md), [a person's own sounds](../docs/sound-library.md), [the sound of a game](../docs/game-audio.md) and [the MCP server](../docs/mcp.md) |
| `library/`  | Calls that name a person's own sounds                       | [A person's own sounds](../docs/sound-library.md)                                                                                                                              |
| `readme/`   | The first piece and the code in the repository's README     | [README](../README.md)                                                                                                                                                         |

The program takes a piece or a sound as it is ([how to install
it](../docs/headless.md#install-it)). From this folder:

```sh
live-mix make-music piece=pieces/kettle-on-the-stove.json
live-mix make-sound sound=sounds/three-knocks.json
```

Two of the pieces need another one to be made first. `dusty-bars-cut-up.json`
cuts what `two-dusty-bars.json` makes, and `kettle-late-at-night.json` changes the
piece above. That one is a whole call and not a piece, so it is given with no
name before it: `live-mix make-music pieces/kettle-late-at-night.json`.

What holds them:

- `*.ts(x)` import the package by its public entries, which
  [`tsconfig.json`](./tsconfig.json) maps onto `src/`, so that they are
  type-checked against the current source by `pnpm typecheck`.
- `src/__tests__/readme-examples.test.ts` compares every block in the README
  with its file. Each block is preceded by
  `<!-- example: examples/readme/<name> -->`, and every file in `readme/` has to
  be on it. The piece there has to be right as well, and as long as the page says.
- `src/headless/__tests__/docs-examples.test.ts` and
  `src/__tests__/headless-docs.test.ts` do the same for the pages of the docs.
  They also read every document in the other folders with what reads its kind,
  and make the shortest piece into sound.
- `src/node/__tests__/docs-library.test.ts` calls the tools with the files in
  `library/`, over a library with made-up sounds of the names in them.

To change an example, edit the file, run `pnpm format`, and paste the result into
the block of its page, or let the test tell you which block is stale.
