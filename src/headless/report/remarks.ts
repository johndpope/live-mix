// What is worth a look in a finished piece or sound. None of it is wrong: a
// chord can be meant to grind, and a piece can be meant to stand still. It
// is what someone would ask about who listens for the first time.

import { type DeviceCategory } from '../../core/devices/registry'
import { type PlayedPart } from '../piece/perform'
import { type PreparedPiece } from '../piece/prepare'
import { STOCK_DEVICES } from '../piece/sounds'
import { type Timeline } from '../piece/timeline'
import { counted, quoted } from '../say'
import { type HeardPiece } from './heard'
import { type SoundMeasures } from './measure'
import { lowThirds, playsIn } from './notes'
import { clock, listedShort, rounded } from './say'
import {
  BALANCE_BANDS,
  type NoteReport,
  type PieceOutline,
  type PieceReport,
  type Remark,
  type WholeReport,
} from './types'

/** Peaks that are held down by more than this lose their edge, in dB. */
export const HELD_HARD = 6
/**
 * A band this far over where an even mix has it, in dB, colours all of it. One
 * that holds all there is lies about ten over, since that is as loud.
 */
const LOPSIDED = 6
const [CLEAR_BAND, AIR_BAND] = ['highs', 'air'].map((name) =>
  BALANCE_BANDS.findIndex(([band]) => band === name),
)
/** With so little of its highs beside an even mix, in dB, it sounds as if behind a curtain. */
const DARK = -12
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
const SILENCE = -65
/** How many notes are named. */
const NAMED = 3

/** What to look at in a finished piece, what is most likely a slip first. */
export function remarksOf(
  { rendered: { prepared, heldDb, parts } }: HeardPiece,
  whole: WholeReport,
  piece: PieceReport,
): Remark[] {
  const loudness = piece.sections.flatMap((each) => each.loudness ?? [])
  const several = new Set(piece.sections.map(({ name }) => name)).size > 1 && loudness.length > 2
  return [
    ...slipsIn(parts, prepared.timeline, piece),
    ...remark(
      heldDb > HELD_HARD,
      'limited',
      heldSaid(rounded(heldDb), 'a lower "mix.loudness" gives it back'),
    ),
    ...silenceSaid(whole),
    ...balanceSaid(whole),
    ...treatmentSaid(prepared),
    ...remark(
      (whole.width ?? -Infinity) < NARROW,
      'narrow',
      `${whole.width === null ? 'left and right are the same' : `the sides lie ${rounded(-whole.width)} dB under the middle, where they are hardly heard`}: "pan" moves parts aside, and a space opens it`,
    ),
    ...remark(
      several && spread(loudness) < ONE_LOUDNESS,
      'one_loudness',
      `every section is as loud as the others, within ${rounded(spread(loudness))} LU: a part left out of one lets the next one lift`,
    ),
    ...samenessIn(parts, prepared.timeline, piece),
  ]
}

/** The notes that are most likely a slip, which nothing has to be heard for. */
export const slipsIn = (
  parts: readonly PlayedPart[],
  timeline: Timeline,
  { outside, rubbing }: PieceOutline,
): Remark[] => [
  ...notesSaid('wrong_notes', outside, 'outside both the chord and the key'),
  ...notesSaid('rubbing_notes', rubbing, 'a half step over a note of the chord, and long'),
  ...parts.flatMap((part) => {
    const bars = lowThirds(part, timeline)
    return remark(
      bars > 0,
      'low_thirds',
      `${quoted(part.part.name)} plays thirds or less under B flat 2 in ${counted(bars, 'bar')}, where they blur: an octave up they are clear`,
    )
  }),
]

/** What stays the same for long, which nothing has to be heard for either. */
export function samenessIn(
  parts: readonly PlayedPart[],
  { places }: Timeline,
  piece: PieceOutline,
): Remark[] {
  const times = new Map<string, number>()
  for (const { section } of places) times.set(section.name, (times.get(section.name) ?? 0) + 1)
  const oneBar = piece.parts.flatMap(({ name, notes, pieces = 0, bars, different }) =>
    notes + pieces > 0 && different === 1 && bars >= ONE_BAR ? [quoted(name)] : [],
  )
  return [
    ...[...times].flatMap(([name, count]) =>
      remark(
        count >= OFTEN,
        'same_again',
        `${quoted(name)} is played ${count} times and is written once: one that is like it with a part less or a new line keeps it alive`,
      ),
    ),
    ...remark(
      oneBar.length > 0,
      'one_bar',
      `${listedShort(oneBar)} ${oneBar.length === 1 ? 'plays the same bar' : 'play the same bar each'} over and over: a fill or a rest now and then keeps it alive`,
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

/** What to look at in a sound from anywhere. */
export function soundRemarks(measures: SoundMeasures, whole: WholeReport): Remark[] {
  const gap = longestGap(measures)
  return [
    ...remark(
      (whole.peak ?? 0) > 0,
      'over_full_scale',
      `between its samples it goes ${rounded(whole.peak ?? 0)} dB over full scale, which some players cut off`,
    ),
    ...silenceSaid(whole),
    ...remark(
      gap.seconds > GAP_SEC,
      'silence_inside',
      `it is silent for ${counted(rounded(gap.seconds), 'second')} from ${clock(gap.atSec)}`,
    ),
  ]
}

/** What is said of peaks that are held down by so many dB, with what to do about it. */
export const heldSaid = (heldDb: number, answer: string): string =>
  `its peaks are held down by ${heldDb} dB to make it this loud, which takes the edge off what strikes: ${answer}`

const remark = (holds: boolean, code: Remark['code'], said: string): Remark[] =>
  holds ? [{ code, said }] : []

const spread = (values: readonly number[]): number => Math.max(...values) - Math.min(...values)

function notesSaid(code: Remark['code'], notes: readonly NoteReport[], what: string): Remark[] {
  if (notes.length === 0) return []
  const named = notes.slice(0, NAMED).map(({ part, section, bar, beat, note, over, times }) => {
    const often = times > 1 ? `, ${times} times` : ''
    const chord = over === null ? '' : ` over ${over}`
    return `${note}${chord} (${quoted(part)} in ${section}, bar ${bar}, beat ${beat}${often})`
  })
  const more = notes.length > NAMED ? `, and ${notes.length - NAMED} more` : ''
  const are = notes.length === 1 ? 'one note is' : `${notes.length} notes are`
  return [{ code, said: `${are} ${what}: ${named.join(', ')}${more}` }]
}

const silenceSaid = ({ silence: [before] }: WholeReport): Remark[] =>
  remark(
    before > SILENCE_SEC,
    'silence_before',
    `it begins with ${counted(rounded(before), 'second')} of silence`,
  )

function balanceSaid({ balance }: WholeReport): Remark[] {
  const over = balance.flatMap((each, band) =>
    each !== null && each > LOPSIDED ? [`${BALANCE_BANDS[band][0]} (${rounded(each)} dB)`] : [],
  )
  const clear = balance[CLEAR_BAND] ?? -Infinity
  // One that has too much of its air already gets its highs from what lifts nothing else.
  const lets =
    (balance[AIR_BAND] ?? 0) > LOPSIDED
      ? 'an EQ that lifts "presence" lets'
      : 'brighter sounds, a filter that opens, or an EQ that lifts "presence" and "air" let'
  return [
    ...remark(
      over.length > 0,
      'lopsided',
      `it has far more ${listedShort(over)} than an even mix that is as loud`,
    ),
    ...remark(
      clear < DARK,
      'dark',
      `there is little over 4 kHz${Number.isFinite(clear) ? `, ${rounded(-clear)} dB less than in an even mix` : ''}, so it sounds as if behind a curtain: ${lets} it out`,
    ),
  ]
}

/** What nothing in a piece does to its sounds. What came with a sound counts as well. */
function treatmentSaid({ piece: { parts, spaces, mix }, groups }: PreparedPiece): Remark[] {
  const devices = [
    ...parts.flatMap(({ sound: { plays }, effects }) => [
      ...(plays.kind === 'instrument' ? plays.patch.effects : []),
      ...effects,
    ]),
    ...groups.flatMap(({ effects }) => effects),
    ...spaces.flatMap((space) => space.devices),
    ...mix.effects,
  ]
  const used = new Set(devices.map(({ deviceId }) => STOCK_DEVICES.describe(deviceId)?.category))
  const lacks = (kinds: readonly DeviceCategory[]): boolean => !kinds.some((kind) => used.has(kind))
  return [
    ...remark(
      lacks(ROOMS),
      'dry',
      'nothing in it stands in a room: a short one that all parts send to puts them in one place, and a long one gives some of them depth',
    ),
    ...remark(
      lacks(GRIT),
      'clean',
      'it is as clean as it was made: some drive or tape on a part, and a compressor and tape on the mix, give it character and hold it together',
    ),
  ]
}

/** The longest silence between two things that are heard. In one that goes round, its start comes after its end. */
function longestGap({ power, silence, whole, endsUnder }: SoundMeasures): {
  atSec: number
  seconds: number
} {
  const last = Math.floor((whole.seconds - silence[1]) * 10)
  let best = { atSec: 0, seconds: 0 }
  let run = 0
  for (let row = Math.ceil(silence[0] * 10); row < last; row += 1) {
    run = 10 * Math.log10(power[row]) < SILENCE ? run + 1 : 0
    if (run / 10 > best.seconds) best = { atSec: (row + 1 - run) / 10, seconds: run / 10 }
  }
  const [before, after] = silence
  const around = endsUnder === null ? before + after : 0
  if (around <= best.seconds) return best
  return { atSec: after > 0 ? whole.seconds - after : 0, seconds: around }
}
