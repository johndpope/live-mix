// How the figures of hearing the labelled set are said: so many of so many,
// and what was missed by its name.

import { type HeardSound } from '../../types'
import { type RenderedSound } from '../rendered-set'

/** Prints how many of `of` were right, with the misses, and gives the share. */
export function printed(what: string, of: number, misses: readonly string[]): number {
  const share = (of - misses.length) / of
  console.log(
    [
      `${what}: ${of - misses.length} of ${of}, ${(100 * share).toFixed(1)} percent`,
      ...misses.map((miss) => `  missed ${miss}`),
    ].join('\n'),
  )
  return share
}

/** The least and the most that the hearing was sure of anything it said. */
export function rangeOfSure(
  heard: readonly { readonly is: HeardSound }[],
): readonly [least: number, most: number] {
  const sures = heard.flatMap(({ is }) =>
    [is.pitch, is.key, is.tempo, is.loop, is.family].flatMap((said) => (said ? [said.sure] : [])),
  )
  return [Math.min(...sures), Math.max(...sures)]
}

/**
 * Prints how many families were right, and how sure the hearing was of the
 * right ones and of the wrong ones. No floor is held: from measurements alone
 * a family is often a guess.
 */
export function familyFigures(
  heard: readonly { readonly sound: RenderedSound; readonly is: HeardSound }[],
): void {
  const right = heard.filter(({ sound, is }) => is.family.value === sound.family)
  const wrong = heard.filter(({ sound, is }) => is.family.value !== sound.family)
  const sure = (part: typeof heard): string =>
    (part.reduce((sum, { is }) => sum + is.family.sure, 0) / Math.max(1, part.length)).toFixed(2)
  const mistakes = new Map<string, number>()
  for (const { sound, is } of wrong) {
    const mistake = `${sound.family} heard as ${is.family.value}`
    mistakes.set(mistake, (mistakes.get(mistake) ?? 0) + 1)
  }
  console.log(
    [
      `the family (no floor): ${right.length} of ${heard.length}, sure ${sure(right)} where right and ${sure(wrong)} where wrong`,
      ...[...mistakes].sort((a, b) => b[1] - a[1]).map(([what, times]) => `  ${times} ${what}`),
    ].join('\n'),
  )
}
