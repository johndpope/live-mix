// What is worth a look in a finished piece or sound. None of it is wrong: a
// chord can be meant to grind, and a piece can be meant to stand still. It
// is what someone would ask about who listens for the first time.

import { patchDeviceParams } from '../../core/devices/patch'
import { type DeviceCategory } from '../../core/devices/registry'
import { type HandName } from '../music/performing'
import { BANDS } from '../piece/bands'
import { type PiecePart } from '../piece/format'
import { CLIP, MIX_PRESETS_SAID } from '../piece/mix-presets'
import { type PlayedPart } from '../piece/perform'
import { type PreparedPiece } from '../piece/prepare'
import { HOP_SEC, loudnessOf } from '../piece/series'
import { STOCK_DEVICES } from '../piece/sounds'
import { type Timeline } from '../piece/timeline'
import { counted, quoted } from '../say'
import { BAND_MIDDLES } from './ear'
import { lockedIn } from './groove'
import { handsIn } from './hands'
import { HELD_HARD, type HeardPiece, heldDown, meanOf } from './heard'
import { lowNoteStops } from './low-note'
import { isSilence, type SoundMeasures } from './measure'
import { barsOf, endAt, type Found, holding, joined, type Spot, tenthFrom } from './moments'
import { mudSaid } from './mud'
import { barsPlayed, playsIn, strangeNotes, strangeSpots, thirdsIn } from './notes'
import { offKeyAsHeard } from './off-key-drums'
import { clock, listedShort, rounded } from './say'
import { isDrum } from './struck'
import { type Told } from './told'
import {
  BALANCE_BANDS,
  type NoteReport,
  type PieceOutline,
  type PieceReport,
  type Remark,
  type WholeReport,
} from './types'

/**
 * A band this far over where an even mix has it, in dB, colours all of it. One
 * that holds all there is lies about ten over, since that is as loud.
 */
export const LOPSIDED = 6
/** What is this far under the whole is passed over where that is looked for, in dB: next to nothing can lie anywhere. */
const FAR_UNDER = 10
export const [CLEAR_BAND, AIR_BAND] = ['highs', 'air'].map((name) =>
  BALANCE_BANDS.findIndex(([band]) => band === name),
)
/** With so little of its highs beside an even mix, in dB, it sounds as if behind a curtain. */
export const DARK = -12
/** Whether what lies over those is far too much already. */
const isAiry = (balance: WholeReport['balance']): boolean => (balance[AIR_BAND] ?? 0) > LOPSIDED
/** Where a sound has little, that has so little of its highs. */
export const whereDark = (balance: WholeReport['balance']): string =>
  isAiry(balance) ? 'between 4 and 10 kHz' : 'over 4 kHz'
/** Sides this far under the middle are hardly heard as sides, in dB. */
const NARROW = -16
/** Sections that lie this near to each other are one loudness to an ear, in LU. */
const ONE_LOUDNESS = 2.5
/** What gives a sound a place to stand in, and what roughens it or holds it together. */
const ROOMS: readonly DeviceCategory[] = ['reverb', 'delay']
const GRIT: readonly DeviceCategory[] = ['drive', 'dynamics', 'texture']
/** A section that comes this often is known by heart. */
const OFTEN = 3
/** A bar is heard as a loop when it comes this often and nothing else does. */
const ONE_BAR = 12
const SILENCE_SEC = 1
const GAP_SEC = 3
/**
 * What lies within so many dB of the whole is still there, and what is so many
 * under it is gone, whatever hisses on. A sound that takes fewer tenths of a
 * second than this from the one to the other stops, and one that takes longer
 * dies away: a fade in a straight line does from five seconds on.
 */
const STILL_THERE = 20
const GONE = 40
const DIES_ROWS = 5
/** What is heard for less than this is struck once and is over, and has no end to speak of. */
const HAS_AN_END_SEC = 10
/** How many notes are named. */
const NAMED = 3

/** What to look at in a finished piece, what is most likely a slip first. Nothing is said of a note that is told of already. */
export function remarksOf(
  heard: HeardPiece,
  whole: WholeReport,
  piece: PieceReport,
  told: Told,
): Found<Remark>[] {
  const { prepared, heldDb, parts } = heard.rendered
  const loudness = piece.sections.flatMap((each) => each.loudness ?? [])
  // A section that is silent has none, and is not as loud as the others.
  const isAllHeard = loudness.length === piece.sections.length
  const several = new Set(piece.sections.map(({ name }) => name)).size > 1 && loudness.length > 2
  return [
    ...slipsIn(parts, prepared.timeline, told),
    ...offKeyAsHeard(heard),
    ...handsIn(parts, lockedIn(parts, prepared.timeline, piece)),
    ...remark(
      heldDb > HELD_HARD,
      'limited',
      heldSaid(rounded(heldDb), lessHeld(prepared)),
      heldDown(heard),
    ),
    ...silenceSaid(whole),
    ...endSaid(
      heard.measures,
      whole,
      'a last note that is held, a space that rings on or a move of "mix.level" down over ten seconds',
    ),
    ...balanceSaid(whole, heard),
    ...treatmentSaid(prepared),
    ...remark(
      (whole.width ?? -Infinity) < NARROW,
      'narrow',
      `${whole.width === null ? 'left and right are the same' : `the sides lie ${rounded(-whole.width)} dB under the middle, where they are hardly heard`}: "pan" moves parts aside, and a space opens it`,
    ),
    ...remark(
      isAllHeard && several && spread(loudness) < ONE_LOUDNESS,
      'one_loudness',
      `every section is as loud as the others, within ${rounded(spread(loudness))} LU: a part left out of one lets the next one lift`,
    ),
    ...samenessIn(parts, prepared.timeline, piece),
    ...lowNoteStops(heard, told),
  ]
}

/** The notes that are most likely a slip, which nothing has to be heard for: those that nothing was heard of. */
export function slipsIn(
  parts: readonly PlayedPart[],
  timeline: Timeline,
  told: Told,
): Found<Remark>[] {
  const { outside, rubbing } = strangeNotes(parts, timeline, told)
  return [
    ...notesSaid(
      'wrong_notes',
      outside,
      'outside both the chord and the key',
      strangeSpots(parts, timeline, 'outside', told),
    ),
    ...notesSaid(
      'rubbing_notes',
      rubbing,
      'a half step over a note of the chord, and long',
      strangeSpots(parts, timeline, 'rubbing', told),
    ),
    ...parts.flatMap((part) => {
      const bars = thirdsIn(part, timeline, told)
      return remark(
        bars.size > 0,
        'low_thirds',
        `${quoted(part.part.name)} plays thirds or less under B flat 2 in ${counted(bars.size, 'bar')}, where they blur: an octave up they are clear`,
        joined([...bars.values()]),
        [part.part.name],
      )
    }),
    ...mudSaid(parts, timeline, told),
  ]
}

/** What stays the same for long, which nothing has to be heard for either. */
export function samenessIn(
  parts: readonly PlayedPart[],
  timeline: Timeline,
  piece: PieceOutline,
): Found<Remark>[] {
  const { places } = timeline
  const times = new Map<string, number>()
  for (const { section } of places) times.set(section.name, (times.get(section.name) ?? 0) + 1)
  const again = piece.parts.flatMap(({ name, notes, pieces = 0, bars, different }) =>
    notes + pieces > 0 && different === 1 && bars >= ONE_BAR ? [{ name, bars }] : [],
  )
  // A figure of the drums that goes round is what a groove is. It is another
  // thing where nothing at all changes in them from the first bar to the last.
  const drums = new Set(parts.flatMap((part) => (isDrum({ part }) ? [part.part.name] : [])))
  const isOneBeat = [...drums].every((drum) =>
    again.some(({ name, bars }) => name === drum && bars === piece.bars),
  )
  const oneBar = again.flatMap(({ name }) => (isOneBeat || !drums.has(name) ? [name] : []))
  return [
    ...[...times].flatMap(([name, count]) =>
      remark(
        count >= OFTEN,
        'same_again',
        `${quoted(name)} is played ${count} times and is written once: one that is like it with a part less or a new line keeps it alive`,
        // The later, the more often it was heard before.
        places.flatMap(({ section, round, startSec, endSec }) =>
          section.name === name && round >= OFTEN - 1 ? [{ startSec, endSec, weight: round }] : [],
        ),
      ),
    ),
    ...remark(
      oneBar.length > 0,
      'one_bar',
      `${listedShort(oneBar.map(quoted))} ${oneBar.length === 1 ? 'plays the same bar' : 'play the same bar each'} over and over: a fill or a rest now and then keeps it alive`,
      knownByHeart(
        parts.filter(({ part }) => oneBar.includes(part.name)),
        timeline,
      ),
      oneBar,
    ),
    ...remark(
      places.length > 2 &&
        parts.length > 3 &&
        parts.every(({ part }) => places.every(({ section }) => playsIn(part, section))),
      'all_play',
      'every part plays in every section: one that comes in later is heard coming in',
    ),
  ]
}

/** When parts that play one bar over and over have done so often enough, the longest stretch of it first. */
function knownByHeart(parts: readonly PlayedPart[], timeline: Timeline): Spot[] {
  const bars = barsOf(timeline)
  const known = parts.map((part) => {
    const played = barsPlayed(part, bars, timeline)
    const again = bars.filter(({ number }) => played.has(number)).slice(ONE_BAR - 1)
    return { name: part.part.name, where: joined(again.map((bar) => ({ ...bar, weight: 0 }))) }
  })
  return known.flatMap(({ where }) =>
    where.map(({ startSec, endSec }) => {
      // One that came in later is not known by then.
      const meant = known.filter((each) =>
        each.where.some((its) => its.startSec <= startSec && its.endSec > startSec),
      )
      return {
        ...{ startSec, endSec, weight: endSec - startSec },
        ...(meant.length < known.length && { parts: meant.map(({ name }) => name) }),
      }
    }),
  )
}

/** What to look at in a sound from anywhere, which was cut out of a longer one `from` a second of it on. */
export function soundRemarks(
  measures: SoundMeasures,
  whole: WholeReport,
  { from, clockAt }: { readonly from: number; readonly clockAt: number },
): Found<Remark>[] {
  const gaps = gapsIn(measures)
  return [
    ...remark(
      (whole.peak ?? 0) > 0,
      'over_full_scale',
      `between its samples it goes ${rounded(whole.peak ?? 0)} dB over full scale, which some players cut off`,
      measures.over.map(({ atSec, over }) => tenthFrom(atSec, measures.whole.seconds, over)),
    ),
    ...silenceSaid(whole),
    ...gaps
      .slice(0, 1)
      .flatMap(({ startSec, weight }) =>
        remark(
          true,
          'silence_inside',
          `it is silent for ${counted(rounded(weight), 'second')} from ${clock(clockAt + startSec)}`,
          gaps,
        ),
      ),
    ...endSaid(measures, whole, 'a longer fade, or the time to ring out,', from),
  ]
}

/** What gives back what is held down. Four of the ready chains cut the peaks off before the limiter comes to them. */
const lessHeld = ({ piece: { mix } }: PreparedPiece): string => {
  const lower = 'a lower "mix.loudness" gives it back'
  return mix.effects.some(({ deviceId }) => deviceId === CLIP)
    ? lower
    : `${lower}, and in music with a beat a ready chain, such as "mix": {"preset": "Breaks with strings"}, leaves less to hold down`
}

/** What is said of peaks that are held down by so many dB, with what to do about it. */
export const heldSaid = (heldDb: number, answer: string): string =>
  `its peaks are held down by ${heldDb} dB to make it this loud, which takes the edge off what strikes: ${answer}`

const remark = (
  holds: boolean,
  code: Remark['code'],
  said: string,
  where: readonly Spot[] = [],
  parts?: readonly string[],
): Found<Remark>[] => (holds ? [{ its: { code, said, ...(parts && { parts }) }, where }] : [])

const spread = (values: readonly number[]): number => Math.max(...values) - Math.min(...values)

function notesSaid(
  code: Remark['code'],
  notes: readonly NoteReport[],
  what: string,
  where: readonly Spot[],
): Found<Remark>[] {
  const named = notes.slice(0, NAMED).map(({ part, section, bar, beat, note, over, times }) => {
    const often = times > 1 ? `, ${times} times` : ''
    const chord = over === null ? '' : ` over ${over}`
    return `${note}${chord} (${quoted(part)} in ${section}, bar ${bar}, beat ${beat}${often})`
  })
  const more = notes.length > NAMED ? `, and ${notes.length - NAMED} more` : ''
  const are = notes.length === 1 ? 'one note is' : `${notes.length} notes are`
  const parts = [...new Set(notes.map(({ part }) => part))]
  const said = `${are} ${what}: ${named.join(', ')}${more}`
  return remark(notes.length > 0, code, said, where, parts)
}

const silenceSaid = ({ silence: [before] }: WholeReport): Found<Remark>[] =>
  remark(
    before > SILENCE_SEC,
    'silence_before',
    `it begins with ${counted(rounded(before), 'second')} of silence`,
    [{ startSec: 0, endSec: before, weight: before }],
  )

/**
 * How long a sound takes to die away, where that is hardly any time. One that
 * goes round has no end, and one that is cut off has a problem with that.
 */
function endSaid(
  { power, endsUnder, cut }: SoundMeasures,
  { seconds, loudness, silence: [before] }: WholeReport,
  how: string,
  from = 0,
): Found<Remark>[] {
  if (endsUnder === null || cut || loudness === null) return []
  const rowsUntil = (under: number): number => {
    let row = power.length
    while (row > 0 && loudnessOf(power, row - 1, row) < loudness - under) row -= 1
    return row
  }
  const [there, gone] = [rowsUntil(STILL_THERE), rowsUntil(GONE)]
  const last = Math.min(seconds, gone * HOP_SEC)
  // What comes before a stretch is heard as well.
  const heard = from > 0 ? from + last : last - before
  // It is measured in tenths, and less than one is as good as at once.
  const takes = Math.max(1, gone - there)
  return remark(
    takes < DIES_ROWS && heard >= HAS_AN_END_SEC,
    'sudden_end',
    `it is gone ${counted(rounded(takes * HOP_SEC), 'second')} after it was last within ${STILL_THERE} dB of the whole, so it stops and does not die away: ${how} lets it go`,
    [endAt(last)],
  )
}

function balanceSaid({ balance }: WholeReport, heard: HeardPiece): Found<Remark>[] {
  const over = balance.flatMap((each, band) =>
    each !== null && each > LOPSIDED ? [`${BALANCE_BANDS[band][0]} (${rounded(each)} dB)`] : [],
  )
  const clear = balance[CLEAR_BAND] ?? -Infinity
  // One that has too much of its air already gets its highs from what lifts nothing else.
  const lets = isAiry(balance)
    ? 'an EQ that lifts "presence" lets'
    : 'brighter sounds, a filter that opens, or an EQ that lifts "presence" and "air" let'
  return [
    ...remark(
      over.length > 0,
      'lopsided',
      `it has far more ${listedShort(over)} than an even mix that is as loud`,
      over.length > 0 ? lopsidedIn(heard, balance) : [],
    ),
    ...remark(
      clear < DARK && !isOneKind(heard.rendered.parts),
      'dark',
      `there is little ${whereDark(balance)}${Number.isFinite(clear) ? `, ${rounded(-clear)} dB less than in an even mix` : ''}, so it sounds as if behind a curtain: ${lets} it out`,
    ),
  ]
}

/** Two pianos are still pianos, and four bowed strings are strings. What these hands play can be a harp and a bass, or an organ and a choir. */
const OF_ANY_KIND: readonly HandName[] = ['keys', 'plucked']

/** Whether all that plays is of one kind, and no drum. A piano by itself is dark, and is meant to be. */
function isOneKind(parts: readonly PlayedPart[]): boolean {
  const kinds = parts.map(({ part: { sound } }) => {
    if (sound.hand && !OF_ANY_KIND.includes(sound.hand)) return sound.hand
    return sound.plays.kind === 'instrument' ? sound.plays.patch.instrument.deviceId : sound.id
  })
  return new Set(kinds).size === 1 && !parts.some((part) => isDrum({ part }))
}

/** Where the band that is furthest over an even mix is over it, of all that is heard about as loud as the whole. */
function lopsidedIn({ looks, measures }: HeardPiece, balance: WholeReport['balance']): Spot[] {
  const most = Math.max(...balance.map((each) => each ?? -Infinity))
  const band = balance.indexOf(most)
  const [from, to] = [BALANCE_BANDS[band][1], BALANCE_BANDS.at(band + 1)?.[1] ?? Infinity]
  const inIt = BAND_MIDDLES.flatMap((hz, at) => (hz >= from && hz < to ? [at] : []))
  const { power, bands } = measures
  /** How strong the band is beside all that is heard, over some tenths of a second. */
  const share = (first: number, last: number): number => {
    let sum = 0
    for (let row = first; row < last; row += 1) {
      for (const at of inIt) sum += bands[row * BANDS + at]
    }
    return sum / (last - first) / meanOf(power, first, last)
  }
  const [heard, all] = [meanOf(power, 0, power.length), share(0, power.length)]
  const loud = looks
    .filter((look) => meanOf(power, look.from, look.to) > heard * 10 ** (-FAR_UNDER / 10))
    .map((look) => ({
      ...look,
      weight: most + 10 * Math.log10(share(look.from, look.to) / all),
    }))
  return joined(holding(loud, ({ weight }) => weight - LOPSIDED))
}

/**
 * What nothing in a piece does to its sounds. What came with a sound counts as
 * well, and what no sound goes through does not: the effects of a part that
 * plays nothing, and a space that no part is sent to.
 */
function treatmentSaid({ piece: { mix }, parts, groups, spaces }: PreparedPiece): Found<Remark>[] {
  const devices = [
    ...parts.flatMap(({ played: { part } }) => [
      ...(part.sound.plays.kind === 'instrument' ? part.sound.plays.patch.effects : []),
      ...part.effects,
    ]),
    ...groups.flatMap(({ effects }) => effects),
    ...spaces.flatMap((space) => space.devices),
    ...mix.effects,
  ]
  const used = new Set(devices.map(({ deviceId }) => STOCK_DEVICES.describe(deviceId)?.category))
  const lacks = (kinds: readonly DeviceCategory[]): boolean => !kinds.some((kind) => used.has(kind))
  const hasOwn = (control: string): boolean =>
    parts.some(({ played: { part } }) => hasMoreOf(control, part))
  return [
    ...remark(
      lacks(ROOMS) && !hasOwn('reverbMix'),
      'dry',
      'nothing in it stands in a room: a short one that all parts send to puts them in one place, and a long one gives some of them depth',
    ),
    ...remark(
      lacks(GRIT) && !hasOwn('drive'),
      'clean',
      `it is as clean as it was made: some drive or tape on a part gives that part character, and a ready chain holds the whole together, as the "preset" of the mix: ${MIX_PRESETS_SAID}. A tape hisses on after the last note unless its "hiss" is 0`,
    ),
  ]
}

/** Whether the instrument of a part has more of a control than it comes with: of a room of its own, or of a drive. */
function hasMoreOf(control: string, { sound: { plays } }: PiecePart): boolean {
  if (plays.kind !== 'instrument') return false
  const { instrument } = plays.patch
  const descriptor = STOCK_DEVICES.describe(instrument.deviceId)
  const own = descriptor?.params[control]
  return !!own && patchDeviceParams(descriptor, instrument)[control] > own.default
}

/**
 * The long silences between two things that are heard, the longest first,
 * each as heavy as it is long. In one that goes round, its start comes after
 * its end, so both are one silence: it is named where it begins.
 */
function gapsIn({ power, silence, whole, endsUnder }: SoundMeasures): Spot[] {
  const last = Math.floor((whole.seconds - silence[1]) * 10)
  const gaps: Spot[] = []
  let run = 0
  for (let row = Math.ceil(silence[0] * 10); row <= last; row += 1) {
    if (row < last && isSilence(power[row])) {
      run += 1
      continue
    }
    const [startSec, endSec] = [(row - run) / 10, row / 10]
    if (run / 10 > GAP_SEC) gaps.push({ startSec, endSec, weight: run / 10 })
    run = 0
  }
  const [before, after] = silence
  const around = endsUnder === null ? before + after : 0
  const ends = [
    { startSec: whole.seconds - after, endSec: whole.seconds },
    { startSec: 0, endSec: before },
  ].filter(({ startSec, endSec }) => endSec > startSec)
  if (around > GAP_SEC) {
    // The first of them is as heavy as both, and the other comes after it.
    gaps.push(...ends.map((end, index) => ({ ...end, weight: around - index * 1e-6 })))
  }
  return gaps.sort((a, b) => b.weight - a.weight)
}
