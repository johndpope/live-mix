// What is left to ask of something that a report says, once it is known what a
// person said of it before: at which of its times they said no, or yes to what is
// there as it was, and in which of its places nobody asked them.

import { type Moment, type Report } from '../report'
import { bandsTold } from '../report/profile'
import { type FineBand, type SaidOf } from '../report/score'
import { sectionsAt } from './claims'
import { type Claim, type Laid, notesIn, questionOfAll } from './questions'
import { OF_BANDS } from './same-place'
import { isOfNotes } from './standing'

/** A no to something that a report says. */
export interface SaidNo {
  /** The version they said it of, or the one variation of it that they spoke of. */
  readonly of: string
  /** Whether it is of that very place. Else it is of another one in the piece. */
  readonly isHere: boolean
}

/** What they said to something that a report says where that leaves nothing to ask: a no, or a yes to what is there as it was. */
export interface Said extends SaidNo {
  /** They said yes to it there, and nobody can have mended it since. */
  readonly isYes?: true
  /** That yes was to a place, or on the section that they named, and not to all of it. */
  readonly isOfPlace?: true
}

/** What they said no to of a claim, at one of its times or, without one, of all of it. */
export type NoTo = (claim: Claim, at?: Moment) => SaidNo | undefined

/** The same with what they said yes to. */
export type SaidTo = (claim: Claim, at?: Moment) => Said | undefined

/** What they said no to, of all that they said. */
export const noesOf =
  (saidTo: SaidTo): NoTo =>
  (claim, at) => {
    const said = saidTo(claim, at)
    return said?.isYes ? undefined : said
  }

/** When a claim is asked about: at each of its times, or once where that is as a whole. */
export const timesOf = (claim: Claim): readonly (Moment | undefined)[] => {
  const { at = [] } = claim
  return questionOfAll(claim) === undefined && at.length > 0 ? at : [undefined]
}

/** What they said of each time of that, with the version they said it of. */
export const saidAt = (
  claim: Claim,
  saidTo: SaidTo,
): readonly (Omit<Said, 'isHere'> & { readonly at?: Moment })[] =>
  timesOf(claim).flatMap((at) => {
    const said = saidTo(claim, at)
    return said?.isHere ? [{ at, of: said.of, isYes: said.isYes }] : []
  })

/** The version of which they said so of all that is asked about a claim. Undefined where something is left to ask. */
export function answeredIn(claim: Claim, saidTo: SaidTo): string | undefined {
  const all = saidAt(claim, saidTo)
  return all.length === timesOf(claim).length ? all[0].of : undefined
}

/**
 * The same where that is all that a claim is of. A report keeps three times of it
 * and names every section, every part and every note, so each of those needs a no
 * as well.
 */
export const deniedIn = (claim: Claim, noTo: NoTo, report: Report): string | undefined =>
  untimedOf(claim, report).every((places) => places.some((at) => noTo(claim, at)?.isHere))
    ? answeredIn(claim, noTo)
    : undefined

/**
 * In which of the bands that a claim tells of it is fine by them: all of that,
 * or at some of its times. Nothing where it tells of one alone.
 */
export function fineBandsIn(claim: Claim, noTo: NoTo, report: Report): readonly FineBand[] {
  const bands = bandsOf(claim, report)
  if (bands.length < 2) return []
  return bands.flatMap(({ band, places }) => {
    const noes = places.flatMap((at) => {
      const no = noTo(claim, at)
      return no?.isHere ? [{ band, of: no.of, at }] : []
    })
    return noes.length === places.length
      ? [{ band, of: noes[0].of }]
      : noes.filter(({ at }) => !Number.isNaN(at.seconds))
  })
}

/**
 * Where they heard what a claim says and it is there as it was, each time with the
 * version they said it of: at which of its times, in which of the sections that have
 * none, and in which of its bands where it tells of several. Without a place where
 * they called all of it wrong.
 */
export function confirmedIn(claim: Claim, saidTo: SaidTo, report: Report): readonly SaidOf[] {
  const bands = bandsOf(claim, report)
  if (bands.length > 1) {
    return bands.flatMap(({ band, places }) =>
      heardAt(claim, places, saidTo).map((each) => ({ ...each, band })),
    )
  }
  const isOfAll = questionOfAll(claim) !== undefined
  return heardAt(claim, [...timesOf(claim), ...(isOfAll ? [] : untimedIn(claim))], saidTo)
}

function heardAt(
  claim: Claim,
  places: readonly (Moment | undefined)[],
  saidTo: SaidTo,
): readonly SaidOf[] {
  const yeses = places.flatMap((at) => {
    const said = saidTo(claim, at)
    return said?.isYes ? [{ ...said, at }] : []
  })
  const isAll = yeses.length === places.length && yeses.every(({ isOfPlace }) => !isOfPlace)
  return isAll
    ? [...new Set(yeses.map(({ of }) => of))].map((of) => ({ of }))
    : yeses.map(({ of, at }) => ({ of, ...(at && { at }) }))
}

/** Each band that a claim tells of, at each of its times and in each section that has none. */
function bandsOf(
  claim: Claim,
  report: Report,
): readonly { readonly band: string; readonly places: readonly Moment[] }[] {
  if (claim.code !== OF_BANDS) return []
  const all = [...(claim.at ?? []), ...untimedIn(claim)]
  return bandsTold(report).map((band) => ({
    band,
    places: (all.length > 0 ? all : [{ seconds: NaN }]).map((at) => ({ ...at, parts: [band] })),
  }))
}

/** A place in each section that a claim names and has no time in. */
function untimedIn(claim: Claim): readonly Moment[] {
  const named = 'sections' in claim ? (claim.sections ?? []) : []
  const timed = sectionsAt(claim.at ?? [])
  return named
    .filter((section) => !timed.includes(section))
    .map((section) => ({ seconds: NaN, section }))
}

/** A place for each part that a claim names and that is meant at none of its times. No report says which section that is in. */
function unmeantIn({ at = [], parts = [] }: Claim): readonly Moment[] {
  const meant = at.flatMap((each) => each.parts ?? parts)
  return parts
    .filter((part) => !meant.includes(part))
    .map((part) => ({ seconds: NaN, parts: [part] }))
}

/**
 * What a claim is of and is asked about at none of its times: each section it
 * names that has none, each part that is meant at none, each band, and each
 * note, wherever the section of that is played.
 */
function untimedOf(claim: Claim, report: Report): readonly (readonly Moment[])[] {
  const laid: Laid = report.piece ?? {}
  if (isOfNotes(claim.code)) {
    return notesIn(claim, undefined, laid).map(({ part, section, bar }) =>
      (laid.sections ?? []).flatMap((its) =>
        its.name === section
          ? [{ seconds: NaN, section, bar: its.bar + bar - 1, parts: [part] }]
          : [],
      ),
    )
  }
  return [
    ...[...untimedIn(claim), ...unmeantIn(claim)],
    ...bandsOf(claim, report).flatMap(({ places }) => places),
  ].map((at) => [at])
}
