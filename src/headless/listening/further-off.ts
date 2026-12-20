// How far off something is by the figures of a report, and how much further than
// what they heard. A no is one to what they heard, so it is none to what is worse
// by now.

import { type Problem, type ProblemCode, type RemarkCode } from '../report'
import { BANDS } from '../report/profile'
import { CLEAR_BAND } from '../report/remarks'
import { type Claim } from './questions'
import { type Asked, isOnePlace, OF_SECTION, type Placed, saidOf, whomSaid } from './same-place'
import { type Label, type ReportSaid } from './verdicts'

/** What says how far off something is: the figures of a problem, how long it lasts, and which section or band it is of. */
interface Figures extends Pick<Problem, 'measured' | 'wanted'> {
  readonly lasts?: number
  readonly who?: string
  /** The section that it is looked at in. Without one all of them are. */
  readonly section?: string
}

/**
 * How far off something is, in dB, by its own figures and by a report. NaN where
 * nobody knows. A kept report can have been changed by hand, so nothing that was
 * measured of the whole has to be there.
 */
type FarOff = (its: Figures, report: ReportSaid) => number

const apart: FarOff = ({ measured = NaN, wanted = NaN }) => Math.abs(measured - wanted)
/** Further down than it may be. A section by itself can be less far down than that, though a bar of it is. */
const under: FarOff = ({ measured = NaN, wanted = NaN }) => wanted - measured
/** So many times as much, in dB: twice is three. */
const inDb = (times: number): number => 10 * Math.log10(times)
/** By a figure that counts: the seconds, the cents, or the places it is heard in. */
const asMuch: FarOff = ({ measured = NaN }) => inDb(Math.abs(measured))
const asLong: FarOff = ({ lasts = NaN }) => inDb(lasts)
/** A level of a report, which has null where there is nothing to hear of it. */
const levelOf = (level: number | null | undefined): number =>
  level === null ? -Infinity : (level ?? NaN)

/** How far off each thing is. Of what is not here no figure says that. */
const FAR_OFF: Readonly<Partial<Record<ProblemCode | RemarkCode, FarOff>>> = {
  // Without a figure it makes no sound at all.
  silent_part: (its, report) => (its.measured === undefined ? Infinity : under(its, report)),
  far_part: under,
  crowded_low_end: apart,
  loudness_missed: apart,
  hidden_part: ({ measured = NaN, wanted = NaN }) => inDb(wanted / measured),
  empty_section: asMuch,
  clipped: asMuch,
  cut_ending: ({ measured = NaN }) => -measured,
  clash: asMuch,
  clash_in_part: asMuch,
  overtone_clash: asMuch,
  tone_outside: asMuch,
  out_of_tune: asMuch,
  chord_rings_on: apart,
  gone_in_mono: apart,
  one_sided: apart,
  limited: (_, { limited = NaN }) => limited,
  too_peaky: (_, { overLoudness }) => overLoudness ?? NaN,
  lopsided: ({ who = '' }, { whole }) => levelOf(whole?.balance?.[BANDS.indexOf(who)]),
  dark: (_, { whole }) => -levelOf(whole?.balance?.[CLEAR_BAND]),
  narrow: (_, { whole }) => -levelOf(whole?.width),
  wet: (_, { late = NaN }) => late,
  over_full_scale: (_, { whole }) => levelOf(whole?.peak),
  silence_before: asLong,
  silence_inside: asLong,
  hollow: ({ section }, { sections = [] }) => {
    const those = sections.filter(({ name }) => section === undefined || name === section)
    const holes = those.flatMap(({ hole }) => (hole ? [hole.deep] : []))
    return holes.length > 0 ? Math.max(...holes) : NaN
  },
  same_again: ({ who = '' }, report) => {
    const isSaid = whomSaid(OF_SECTION, report).includes(who)
    const played = (report.sections ?? []).filter(({ name }) => name === who).length
    return isSaid && played > 0 ? inDb(played) : NaN
  },
}

/** What is asked about in each of its sections and has one figure for all of them. */
const OF_ALL: readonly Claim['code'][] = ['crowded_low_end', 'loudness_missed']

/**
 * What was measured of something in a section, or of all of it without one. Undefined where nobody
 * knows: a report from before has one figure for several sections, and it is that of the first
 * time that it tells of.
 */
function figuresIn(
  its: ReportSaid['problems'][number] | Claim,
  section: string | undefined,
): Pick<Problem, 'measured' | 'wanted'> | undefined {
  if (!('measured' in its)) return {}
  const { code, at, wanted, bySection } = its
  if (section === undefined || OF_ALL.includes(code)) return its
  const there = bySection?.find((each) => each.section === section)
  if (there) return { wanted, ...there }
  return at?.[0]?.section === section ? its : undefined
}

/**
 * How much oftener than then the notes of a place are heard, in dB: in its section, or anywhere
 * where they said no to all of it. Others that are wrong are none of what they heard. Undefined
 * where a report has not kept each place with its notes.
 */
function oftenerBy(
  { at: place, section, heard }: Label,
  { claim, at }: Asked,
  said: readonly (ReportSaid['problems'][number] | Claim)[],
  then: ReportSaid,
  now: ReportSaid,
): number | undefined {
  const isWhole = [claim, ...said].every(({ at: places = [], ...its }) => {
    const all = 'measured' in its ? its.measured : undefined
    return all !== undefined && all <= places.length && places.every(({ notes }) => notes)
  })
  if (!at || !isWhole) return undefined
  const isOfAll = !heard && !place && section === undefined
  const often = (its: typeof said, laid: ReportSaid, like: Placed): number =>
    its
      .flatMap((each) => each.at ?? [])
      .filter((each) => {
        const isOne = isOnePlace(claim, [each, laid], like)
        return isOfAll ? isOne !== undefined : isOne
      }).length
  const before = often(said, then, place ? [place, then] : [at, now])
  return inDb(often([claim], now, [at, now]) / before)
}

/**
 * How much further off something is than what they spoke of, in dB, in the section that they heard
 * it in. NaN where no figure says how far off that is, and undefined where nobody knows what it was
 * in there. In words of their own they said it of all there was: a no is one to the worst and the
 * longest of that as well, and a yes one to whatever was the least.
 */
export function furtherBy(
  label: Label,
  asked: Asked,
  then: ReportSaid,
  now: ReportSaid,
): number | undefined {
  const { at: place, heard } = label
  const { claim, at, who } = asked
  const farOff = FAR_OFF[claim.code]
  if (!farOff) return NaN
  const said = saidOf(asked, then)
  const oftener = oftenerBy(label, asked, said, then, now)
  if (oftener !== undefined) return oftener
  const all = then.remarks.flatMap((its) => (its.code === claim.code ? (its.at ?? []) : []))
  const long = (place ? [place] : all).map(({ lasts = NaN }) => lasts)
  const lasts = long.length === 0 ? NaN : heard ? Math.min(...long) : Math.max(...long)
  const section = place?.section ?? label.section ?? (heard ? at?.section : undefined)
  const isIn = section === undefined ? undefined : at?.section
  const there = said.filter((its) => its.at?.some(({ seconds }) => seconds === place?.seconds))
  const those = !heard ? said.slice(0, 1) : there.length > 0 ? there : said
  const was = (those.length > 0 ? those : [undefined]).map((its) =>
    its ? figuresIn(its, section) : {},
  )
  const is = figuresIn(claim, isIn)
  if (!is || was.includes(undefined)) return undefined
  return (
    farOff({ ...is, who, lasts: at?.lasts, section: isIn }, now) -
    Math.min(...was.map((each) => farOff({ ...each, who, lasts, section }, then)))
  )
}
