// What every reader of a text in bars shares: what it has to say about the
// text, the lengths and the bars in it, and how what is written goes into a
// section more than once.

import { type Repeats, type TextIssue } from '../issues'
import { counted } from '../say'

/** The most issues a text is answered with. A list of two hundred is not read to its end. */
const MOST_ISSUES = 20

/** The most notes and rests a text can come to, with its groups and its bars repeated. */
export const MOST_NOTES = 20_000

/** How near two times have to be to be one: thirds of a beat add up to that, and not to the beat. */
export const NEAR = 1e-6

/**
 * What begins less than this before a section begins with it, in beats: what counts for itself, or
 * was played by hand, is never that exact, and nobody hears it.
 */
export const JUST_BEFORE = 0.01

interface Finding {
  readonly message: string
  readonly bar?: number
  /** Asked for only when the issue is shown: looking for what is near takes long in a long text. */
  readonly near?: () => readonly string[]
  readonly usual?: true
  readonly repeats?: Repeats
}

/** What a reader has to say about a text, gathered as it goes. */
export class Findings {
  private readonly wrongs: Finding[] = []
  private readonly mends: Finding[] = []

  wrong(message: string, bar?: number, near?: () => readonly string[]): void {
    this.wrongs.push({ message, bar, near })
  }

  mended(message: string, bar?: number): void {
    this.mends.push({ message, bar })
  }

  /**
   * Says that `bars` of something, or of `what`, go into a section more than
   * once. That is as usual where they go into it evenly. Where the last time is
   * cut off, a bar may be missing, or be one too many.
   */
  repeats(bars: number, section: number, what = ''): void {
    const over = section % bars
    const end = over === 0 ? '' : `, the last time cut off after ${over}`
    const again = `${bars === 1 ? 'repeats' : 'repeat'} to fill ${section}${end}`
    this.mends.push({
      message: `${counted(bars, 'bar')}${what} ${again}`,
      ...(over === 0 && { usual: true, repeats: { bars, of: section, what } }),
    })
  }

  /** The issues, what is wrong first and each kind in the order of the bars. */
  list(): TextIssue[] {
    const place = ({ bar }: Finding): number => bar ?? Number.MAX_SAFE_INTEGER
    const issue =
      (kind: TextIssue['kind']) =>
      ({ message, bar, near, usual, repeats }: Finding): TextIssue => {
        const names = near?.() ?? []
        return {
          kind,
          message,
          ...(bar === undefined ? {} : { bar }),
          ...(names.length > 0 ? { near: names } : {}),
          ...(usual && { usual }),
          ...(repeats && { repeats }),
        }
      }
    const all = this.wrongs.length + this.mends.length
    const shown = all > MOST_ISSUES ? MOST_ISSUES - 1 : all
    const wrongs = this.wrongs.sort((a, b) => place(a) - place(b)).slice(0, shown)
    const mends = this.mends.sort((a, b) => place(a) - place(b)).slice(0, shown - wrongs.length)
    const issues = [...wrongs.map(issue('wrong')), ...mends.map(issue('mended'))]
    if (all > shown) {
      // Wrong when one that is wrong was left out, or the rest would pass for mended.
      const kind = this.wrongs.length > wrongs.length ? 'wrong' : 'mended'
      issues.push({ kind, message: `and ${all - shown} more in the same text` })
    }
    return issues
  }
}

/** A length in beats as it is written (`2`, `0.5`, `1/3`), or nothing when it is none over 0. */
export function readBeats(text: string): number | undefined {
  const match = /^(\d+(?:\.\d+)?|\.\d+)(?:\/(\d+(?:\.\d+)?|\.\d+))?$/.exec(text)
  const beats = match ? Number(match[1]) / Number(match[2] ?? 1) : 0
  return beats > 0 && Number.isFinite(beats) ? beats : undefined
}

/**
 * A text in which the bar line that ends one line of it and the one that
 * begins the next stand side by side, as a double one does, which is one.
 */
export const sideBySide = (text: string): string => text.replace(/\|[^\S\n]*\n\s*(?=\|)/g, '|')

/** The bars of a text between its bar lines. One at either end bounds no bar, and a double one is one. */
export function barsOf(text: string): string[] {
  const bars = sideBySide(text).split(/\|+/)
  if (bars.length > 1 && bars[0].trim() === '') bars.shift()
  if (bars.length > 1 && bars[bars.length - 1].trim() === '') bars.pop()
  return bars
}

/**
 * What is written for `beats`, again and again up to `end`, where what still
 * lasts is cut off. `again` is what comes after the first time, where that
 * is not the same: a pickup stands before the section once.
 */
export function filled<T extends { readonly beat: number; readonly beats: number }>(
  written: readonly T[],
  beats: number,
  end: number,
  again: readonly T[] = written,
): T[] {
  const out: T[] = []
  const times = again.length === 0 ? 1 : Math.ceil(end / beats - NEAR)
  for (let time = 0; time < times; time += 1) {
    for (const event of time === 0 ? written : again) {
      const beat = time * beats + event.beat
      const left = end - beat
      if (left <= NEAR) continue
      out.push({ ...event, beat, beats: event.beats > left + NEAR ? left : event.beats })
    }
  }
  return out
}
