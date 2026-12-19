// What a document written by a model is told about itself. Every reader in
// this entry collects these and none of them throws over what was written: a
// model that hears of one mistake at a time needs a call for each.

/**
 * `wrong` stops the work, since putting it right would be a guess. `mended`
 * had one sensible reading, which was taken, and is said so it can be checked.
 */
export type IssueKind = 'wrong' | 'mended'

/** One thing to say about a document. */
export interface Issue {
  readonly kind: IssueKind
  /** Where in the document: `parts.bass.preset`, `sections.A.play.keys`. Empty for all of it. */
  readonly path: string
  /** What was read and what would be right, in words that can be read alone. */
  readonly message: string
  /** The bar it is in, counted from 1, for what is written in bars. */
  readonly bar?: number
  /** What exists and is spelled most like what was written, the nearest first. */
  readonly near?: readonly string[]
  /**
   * Whether it is no more than what is usual, as that what is shorter than
   * its section comes again to fill it. A piece says so of dozens of rows,
   * and it is told after all else.
   */
  readonly usual?: true
  /** What comes again until its section is full, where that is all there is to it. */
  readonly repeats?: Repeats
}

/** Something that has so many bars of its own in a section of so many, and goes into it evenly. */
export interface Repeats {
  readonly bars: number
  readonly of: number
  /** What of it is meant, where that is not all of it: ` of kick and snare`. */
  readonly what?: string
}

/** An issue as a reader of one text gives it: the caller knows where the text stood. */
export type TextIssue = Omit<Issue, 'path'>

/** `issues` of one text, put at `path`. */
export function at(path: string, issues: readonly TextIssue[]): Issue[] {
  return issues.map((issue) => ({ ...issue, path }))
}

/** Whether any of them stops the work. */
export function stops(issues: readonly Pick<Issue, 'kind'>[]): boolean {
  return issues.some((issue) => issue.kind === 'wrong')
}

/** One issue as a line: `sections.A.play.keys, bar 3: holds 5 beats where 4 fit`. */
export function issueLine(issue: Issue): string {
  const place = [issue.path, issue.bar === undefined ? '' : `bar ${issue.bar}`]
    .filter((part) => part !== '')
    .join(', ')
  const near = issue.near && issue.near.length > 0 ? ` Nearest: ${issue.near.join(', ')}.` : ''
  const end = near !== '' && !/[.!?]$/.test(issue.message) ? '.' : ''
  return `${place === '' ? '' : `${place}: `}${issue.message}${end}${near}`
}
