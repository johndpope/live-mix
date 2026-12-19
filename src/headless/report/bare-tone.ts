// A tune that lies high and has next to nothing over the first partial of its
// notes. Such a note is nearly a plain sine, as the tone of a test is, and an
// instrument that is full around middle C can come to that two octaves further
// up. Further down plain tones are common and meant, as in a sub bass, so nothing
// is looked at under C5, and a bell is what it is: a struck bar has no partials
// where a string has them. Whoever strikes the same key at the same moment is one
// tone with it, so what that adds counts too. A few such notes pass, and so do
// some that lie far under everything else.

import { patchDeviceParams } from '../../core/devices/patch'
import { noteFrequency } from '../../dsp/note-frequency'
import { type PartSound } from '../piece/format'
import { pathOf, valueAt } from '../piece/lanes'
import { type PlayedNote } from '../piece/perform'
import { type RenderedPiece } from '../piece/render'
import { INSTRUMENT_ROLES, type Role } from '../piece/roles'
import { asItComes, STOCK_DEVICES } from '../piece/sounds'
import { quoted } from '../say'
import { playsCymbal } from '../sheet/cymbals'
import { type HeardPiece } from './heard'
import { median } from './median'
import { type Found } from './moments'
import { overtonesIn, partialsIn } from './overtones'
import { type PartRows } from './rows'
import { rounded } from './say'
import { sharesIn, strengthOf } from './strength'
import { type Remark } from './types'

/** The key that this begins at, C5. */
const LOWEST = 72
/** The parts that somebody follows. */
const FOLLOWED: readonly Role[] = ['lead', 'voice']
/**
 * All overtones of a note together lie no more than so many dB under its first
 * partial, or it is plain: a six-hundredth of its power is left for them.
 */
const PLAIN = -28
/**
 * A phrase of so many notes and more is plain where so much of it is. A rest of so
 * many seconds comes between two of them, or a new section, for a move of a filter
 * or whoever doubles a tune can change there what it is made of.
 */
const PHRASE = 3
const MOST = 0.7
const REST_SEC = 4
/** So many notes have to lie in such phrases, */
const NOTES = 8
/** and in the middle of them all to stand no further than this under everything else that sounds with them, in dB, */
const STANDS = -14
/** in what is neither the bass nor the hats, in Hz. */
const AROUND = sharesIn([200, 5000])
/** Notes that begin within so many seconds of each other begin together. */
const TOGETHER_SEC = 0.04

/**
 * What gives any sound more of them. Each part goes into its effects at one
 * loudness, so what a drive makes of a plain tone is the same for all: with this
 * one its overtones come to 20 dB under it.
 */
const DRIVE = { device: 'saturator', params: { curve: 'Tube', driveDb: 18 } }
/** The one instrument that is no bell and is plain up there as it comes, and a preset of it that is not: 15 to 19 dB from C5 to C6. */
const PLAIN_AS_IT_COMES: Readonly<Record<string, string>> = { 'tine-piano': 'Barking stage' }
/** What leads up there in place of anything: 11 to 13 dB. */
const FULL = 'clarinet'
/**
 * The filters that let low tones through and nothing over them, each with the
 * setting that says from where on. One is closed on a note where that lies under
 * its second partial, and open enough at the fourth.
 */
const CLOSES: Readonly<Record<string, string>> = { filter: 'frequency', 'auto-filter': 'cutoffHz' }
const CLOSED = 2
const OPEN = 4

/** A note of a tune, with how its overtones lie beside its first partial and how it stands beside all the others, in dB. */
interface Tone extends Pick<PlayedNote, 'atSec' | 'durSec' | 'note'> {
  readonly overtones: number
  readonly stands: number
}

/** Every tune of a piece whose notes from C5 up have next to no overtones. */
export function bareTones(heard: HeardPiece): Found<Remark>[] {
  const starts = heard.rendered.prepared.timeline.places.map(({ startSec }) => startSec)
  return heard.masking.parts.filter(isFollowed).flatMap((rows) => {
    const plain = phrasesOf(tonesOf(rows, heard), starts).filter(isPlain)
    const tones = plain.flat()
    if (tones.length < NOTES || median(tones.map(({ stands }) => stands)) < STANDS) return []
    const { name } = rows.part.part
    const under = rounded(-median(tones.map(({ overtones }) => overtones)), 0)
    const drive = areTwo(tones)
      ? ''
      : `${JSON.stringify(DRIVE)} at the end of its "effects" gives them more, and `
    const more =
      filterOn(rows, tones, heard.rendered) ??
      `${drive}${fullerThan(rows.part.part.sound)} has more of its own`
    const said = `${quoted(name)} plays ${tones.length} notes from C5 up that are nearly plain sines, with all their overtones together ${under} dB under the note itself: unless that is the point, ${more}`
    const where = plain.map((phrase) => {
      const { atSec, durSec } = phrase[phrase.length - 1]
      return { startSec: phrase[0].atSec, endSec: atSec + durSec, weight: phrase.length }
    })
    return [{ its: { code: 'bare_tone', said, parts: [name] }, where }]
  })
}

/** Whether a part is a tune whose keys sound at their pitch, and no bell. A cymbal has no note, whatever is heard in it. */
function isFollowed({ part: { part } }: PartRows): boolean {
  const { plays, drums } = part.sound
  const isTone =
    plays.kind === 'instrument'
      ? INSTRUMENT_ROLES[plays.patch.instrument.deviceId] !== 'bell'
      : plays.note !== null && !playsCymbal(part)
  return FOLLOWED.includes(part.role) && !drums && isTone
}

/** What has more overtones up there than a sound: another preset of its instrument, or else another instrument, or that one as it comes. */
function fullerThan({ id, plays }: PartSound): string {
  if (plays.kind === 'instrument' && plays.patch.instrument.deviceId === id) {
    const comesWith = asItComes(id)
    const fuller = PLAIN_AS_IT_COMES[id] ?? comesWith
    const { preset = comesWith } = plays.patch.instrument
    if (fuller !== undefined && fuller !== preset) return `"preset": ${quoted(fuller)}`
  }
  return id === FULL ? `the ${quoted(FULL)} without its "params"` : `a ${quoted(FULL)}`
}

/** The filter in the effects of a part that is closed on most of some notes, with what opens it. Behind that one no drive and no other sound has more of what it takes away. */
function filterOn(
  { part: { part } }: PartRows,
  tones: readonly Tone[],
  { prepared: { courses } }: RenderedPiece,
): string | undefined {
  const { plays } = part.sound
  const comesWith = plays.kind === 'instrument' ? plays.patch.effects : []
  const pitch = median(tones.map(({ note }) => noteFrequency(note)))
  for (const [n, device] of [...comesWith, ...part.effects].entries()) {
    const control = CLOSES[device.deviceId]
    const descriptor = STOCK_DEVICES.describe(device.deviceId)
    if (control === undefined || !descriptor) continue
    const { type = 0, [control]: stands = Infinity } = patchDeviceParams(descriptor, device)
    // The first device of a part is what plays its notes, and the first type lets through what is low.
    const target = { kind: 'control', of: part.name, device: n + 1, control } as const
    const path = pathOf(courses, target, stands)
    const from = median(tones.map(({ atSec }) => valueAt(path, atSec)))
    if (Math.round(type) === 0 && from < CLOSED * pitch) {
      const open = Math.ceil((OPEN * pitch) / 100) * 100
      return `open its ${quoted(device.deviceId)}, which takes them away, to a ${quoted(control)} of ${open} or more`
    }
  }
  return undefined
}

/** Every note of a tune from C5 up. */
function tonesOf(tune: PartRows, { rendered, masking: { parts } }: HeardPiece): Tone[] {
  const partialsOf = partialsIn(rendered)
  const high = parts.flatMap((rows) =>
    rows.part.part.sound.drums
      ? []
      : rows.part.notes.filter(isHigh).map((note) => ({ rows, note })),
  )
  const its = high.filter(({ rows }) => rows === tune)
  if (its.length < NOTES) return []
  return its.map(({ note: { atSec, durSec, note: key } }) => {
    const same = high.filter(
      ({ note }) => note.note === key && Math.abs(note.atSec - atSec) < TOGETHER_SEC,
    )
    const partials = same.map(({ rows, note }) => partialsOf(rows, note))
    const all = partials[0].map((_, n) => partials.reduce((sum, each) => sum + each[n], 0))
    const strong = (rows: PartRows): number =>
      strengthOf(rows, AROUND, atSec + 0.03, atSec + Math.max(0.15, Math.min(durSec, 0.4)))
    const sounding = new Set(same.map(({ rows }) => rows))
    const [own, others] = [true, false].map((isOne) =>
      parts.reduce((sum, rows) => sum + (sounding.has(rows) === isOne ? strong(rows) : 0), 1e-12),
    )
    return {
      atSec,
      durSec,
      note: key,
      overtones: overtonesIn(all),
      stands: 10 * Math.log10(own / others),
    }
  })
}

const isHigh = ({ note, cut }: PlayedNote): boolean => !cut && note >= LOWEST

/** Whether some of them begin together. A drive makes tones out of two at once that belong to neither, and more of those than overtones. */
const areTwo = (tones: readonly Tone[]): boolean =>
  tones.some(({ atSec }, n) => n > 0 && atSec - tones[n - 1].atSec < TOGETHER_SEC)

function phrasesOf(tones: readonly Tone[], starts: readonly number[]): Tone[][] {
  const phrases: Tone[][] = []
  for (const tone of [...tones].sort((a, b) => a.atSec - b.atSec)) {
    const last = phrases.at(-1)
    const before = last?.at(-1)?.atSec ?? -Infinity
    // The first note of a section can come a little before it.
    const at = tone.atSec + TOGETHER_SEC
    const isNew = starts.some((sec) => before + TOGETHER_SEC < sec && sec <= at)
    if (last && !isNew && tone.atSec - before <= REST_SEC) last.push(tone)
    else phrases.push([tone])
  }
  return phrases
}

const isPlain = (phrase: readonly Tone[]): boolean =>
  phrase.length >= PHRASE &&
  phrase.filter(({ overtones }) => overtones < PLAIN).length >= MOST * phrase.length
