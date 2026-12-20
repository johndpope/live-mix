// A hole in the music of a game, in words: with which dial, in which sections, for
// how long and what is left there. Whoever wrote the music took its sections for
// states of the game, one for the calm and one for the danger. So it is told what
// has no notes there, since that is what is to be written. Where a dial stands between
// the ranges of its layers, no notes would help, and the two ends are told.

import { listed } from '../names'
import { amount, quoted } from '../say'
import { type GameReport, type GapReport } from './game'
import { listedShort, rounded } from './say'
import { type Problem } from './types'

/** How many parts are named in one place: a danger can have ten. */
const PARTS = 8

const inSec = (seconds: number): string => amount(rounded(seconds))

/** With which dials it is so, how far down which sections are then and for how long, and what is left in them. */
export function gapSaid(gap: GapReport): string {
  const { dials, loudest, sections, roundSec, atSec, unmet } = gap
  const since = atSec === undefined ? '' : `, from ${inSec(atSec)} s on`
  if (unmet) return `with ${betweenOf(unmet)} none of its layers is in, so it is silent${since}`
  const [name, is] = sections.length === 1 ? ['section', 'is'] : ['sections', 'are']
  const under = Math.min(...sections.map(({ underDb }) => underDb ?? Infinity))
  const far =
    under === Infinity
      ? 'silent'
      : `${sections.length === 1 ? '' : 'at least '}${Math.round(under)} dB softer than ${quoted(loudest)}`
  const lasts = sections.reduce((sum, { seconds }) => sum + seconds, 0)
  const heard = [...new Set(sections.flatMap((each) => each.heard))]
  const left = heard.map((layer) => (layer === '' ? 'what is always there' : quoted(layer)))
  const silent = sections.filter((each) => each.heard.length === 0)
  const nothing =
    silent.length === 0 ? '' : `, and nothing in ${listed(silent.map((each) => quoted(each.name)))}`
  return [
    `with ${listed(Object.entries(dials).map(([dial, at]) => `${quoted(dial)} at ${amount(rounded(at, 2))}`))} its ${name} ${listed(sections.map((each) => quoted(each.name)))} ${is} ${far}, for ${inSec(lasts)} of every ${inSec(roundSec)} s${since}`,
    ...(left.length > 0 ? [`only ${listed(left)} is heard there${nothing}`] : []),
  ].join(': ')
}

/** All of them in one sentence that stands by itself. */
export function gapsSaid(gaps: readonly GapReport[]): string {
  const said = gaps.map(gapSaid).join(', and ')
  return `${said.charAt(0).toUpperCase()}${said.slice(1)}.`
}

/** One that somebody can have meant, with what to write where nobody did. */
export const gapInDoubtSaid = (gap: GapReport): string =>
  `${gapsSaid([gap])} That is fine as a break. Else write notes ${lackedIn([gap])}.`

/** Where no layer is in: from the end of one range to the beginning of the next. */
const betweenOf = ({ dial, from, to }: NonNullable<GapReport['unmet']>): string =>
  `${quoted(dial)} between ${amount(from)} and ${amount(to)}`

/**
 * What to do about them: first where the ranges of layers do not meet, then what to write.
 * `place` is a sentence on where in the bank that goes.
 */
export function gapMended(gaps: readonly GapReport[], place?: string): string {
  const unmet = gaps.flatMap((gap) => gap.unmet ?? [])
  const met = unmet.map(
    ({ dial, from, to }) =>
      `Let the ranges of ${quoted(dial)} meet in the "when" of its layers: write ${amount(to)} in the place of ${amount(from)}, or ${amount(from)} in the place of ${amount(to)}`,
  )
  const holes = gaps.filter((gap) => gap.unmet === undefined)
  return [...new Set(met), ...(holes.length === 0 ? [] : [toWrite(holes, place)])].join('. ')
}

/** What has no notes, and where: `for "bows" and "drums" in "calm"`. */
function lackedIn(gaps: readonly GapReport[]): string {
  const places = new Map<string, Set<string>>()
  for (const { name, rest } of gaps.flatMap(({ sections }) => sections)) {
    places.set(name, new Set([...(places.get(name) ?? []), ...rest]))
  }
  const each = [...places].map(
    ([name, parts]) => `for ${listedShort([...parts].map(quoted), PARTS)} in ${quoted(name)}`,
  )
  return listed(each)
}

/** What to write, where it goes, and why it is not there. */
const toWrite = (gaps: readonly GapReport[], place?: string): string =>
  [
    `Write notes ${lackedIn(gaps)}`,
    ...(place ? [place] : []),
    'Sections go round whatever a dial says, so each layer needs notes in every one',
    'Where a rest is meant, let every layer rest there',
  ].join('. ')

/** The holes that were heard in a rehearsal, all of one piece of music in one. */
export function gapsInMusic({ gaps = [] }: GameReport): Problem[] {
  return [...new Set(gaps.map(({ music }) => music))].map((name) => {
    const its = gaps.filter(({ music }) => music === name)
    return {
      ...{ code: 'gap_in_music', parts: [name] },
      said: `the music ${quoted(name)} has a hole: ${its.map(gapSaid).join('. And ')}`,
      how: gapMended(its),
    }
  })
}
