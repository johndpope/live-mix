// A page of the guide. `pages.gen.ts` has them all, made by
// `scripts/gen-guide.mjs` of the Markdown under `skills/`, where they are
// written.

export interface GuidePage {
  /** What it is asked for by: `notation`. */
  readonly topic: string
  /** The whole of it, as Markdown. The first page ends with a list of the others. */
  readonly text: string
}
