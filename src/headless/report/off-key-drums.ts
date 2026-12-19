// A drum that rings at notes of its own has the same ones in every key. The
// ride of a drum machine is one: four high tones, which are taken for a small
// bell that plays something else where they lie outside of what is played. The
// notes of a piece do not show that, as a drum has none, so it is said here,
// once for each part, with what has no note.

import { noteFrequency } from '../../dsp/note-frequency'
import { inKey, keyName, type MusicKey, pitchName, usesFlats } from '../music'
import { pingsOf } from '../piece/drums'
import { type PlayedNote, type PlayedPart } from '../piece/perform'
import { STOCK_DEVICES } from '../piece/sounds'
import { type Timeline } from '../piece/timeline'
import { listed } from '../names'
import { quoted } from '../say'
import { type HeardPiece } from './heard'
import { type Found, placeOf } from './moments'
import { Spectrum } from './spectrum'
import { type Remark } from './types'

/** Of the notes a drum rings at, the strongest first, so many are strong enough to be heard as notes. */
const STRONG = 3
/** A stroke that is written so far under a full one is passed over before anything is heard, in dB. */
const FAR_UNDER = -14
/** For no more than so many strokes it is looked at whether they are heard. */
const LOOKED_AT = 16
/** A tone is heard as one where it stands so far over what lies within a sixth of an octave around it, in dB. */
const STANDS_OUT = 14
/** When it is looked at, in seconds after its stroke, and for how long. */
const [AFTER_SEC, LOOK_SEC] = [0.03, 0.085]
/** The lines to each side of a tone that are its own. */
const OWN = 3

/** A stroke that rings outside the key, and those of its strongest notes that do. */
interface Stray {
  readonly note: PlayedNote
  readonly key: MusicKey
  readonly outside: readonly number[]
}

/** Whether a stroke is heard ringing at one of some notes. */
type IsHeard = (part: PlayedPart, stroke: Stray) => boolean

/** The parts with a drum that rings outside the key where it is struck. */
function offKeyDrums(
  parts: readonly PlayedPart[],
  timeline: Timeline,
  isHeard: IsHeard,
): Found<Remark>[] {
  return parts.flatMap((played) => {
    const { name, sound } = played.part
    if (sound.plays.kind !== 'instrument' || !sound.drums) return []
    const { deviceId, preset = '', params } = sound.plays.patch.instrument
    const { tune = 0 } = { ...STOCK_DEVICES.describe(deviceId)?.presets?.[preset], ...params }
    const { drums } = sound
    return Object.entries(pingsOf(deviceId)).flatMap(([drum, pings]): Found<Remark>[] => {
      const rings = pings.map((note) => note + Number(tune))
      const strays = straysIn(played, drums[drum], rings.slice(0, STRONG), timeline)
      const every = Math.ceil(strays.length / LOOKED_AT)
      const some = strays.filter((_, n) => n % every === 0)
      if (2 * some.filter((each) => isHeard(played, each)).length <= some.length) return []
      const [{ key }] = strays
      // Whether it is told goes by the strongest of them. Told, the weakest is not left to be taken for a note of the key.
      const outside = rings.filter((each) => !inKey(key, Math.round(each)))
      const named = (notes: readonly number[]): string =>
        listed([...notes].sort((a, b) => a - b).map((note) => pitchName(note, usesFlats(key))))
      const said = `the ${drum} of ${quoted(name)} rings at ${named(rings)} in every key, and ${named(outside)} ${outside.length === 1 ? 'lies' : 'lie'} outside ${keyName(key)}: a part of its own with "sound": "ride-cymbal" has no note`
      return [
        {
          its: { code: 'drum_off_key', said, parts: [name] },
          where: strays.map(({ note: { atSec, beat, gain } }) => ({
            ...{ startSec: atSec, endSec: Math.min(timeline.seconds, atSec + 0.5) },
            ...{ weight: gain, beat },
          })),
        },
      ]
    })
  })
}

/** The strokes of one drum that ring outside the key of the section they are in. */
function straysIn(
  { notes }: PlayedPart,
  drum: number,
  rings: readonly number[],
  timeline: Timeline,
): Stray[] {
  return notes.flatMap((note) => {
    const key = note.note === drum ? placeOf(note.beat, timeline)?.section.key : undefined
    const outside = key ? rings.filter((each) => !inKey(key, Math.round(each))) : []
    return key && outside.length > 0 ? [{ note, key, outside }] : []
  })
}

/** The same with nothing heard yet, from how loud each part is written, in dB beside where its role puts it. */
export const offKeyAsWritten = (
  parts: readonly PlayedPart[],
  timeline: Timeline,
  levelOf: (part: PlayedPart) => number,
): Found<Remark>[] =>
  offKeyDrums(
    parts,
    timeline,
    (part, { note: { gain } }) => levelOf(part) + 20 * Math.log10(gain) > FAR_UNDER,
  )

/** The same in a finished piece: those of its strokes that are heard to ring. */
export function offKeyAsHeard({ rendered }: HeardPiece): Found<Remark>[] {
  const { audio, prepared, parts } = rendered
  const seen = new Spectrum(2 ** Math.round(Math.log2(LOOK_SEC * audio.sampleRate)))
  return offKeyDrums(parts, prepared.timeline, (_, { note: { atSec }, outside }) => {
    const powers = seen.look(audio, Math.round((atSec + AFTER_SEC) * audio.sampleRate))
    return outside.some((note) => {
      const height = (noteFrequency(note) * seen.size) / audio.sampleRate
      return standsOut(powers, height) > STANDS_OUT
    })
  })
}

/** How far a tone at a height of a spectrum stands over what lies around it, in dB. */
function standsOut(powers: Float64Array, height: number): number {
  const at = Math.round(height)
  const reach = Math.max(OWN + 4, Math.round(height * (2 ** (1 / 12) - 1)))
  let [most, around] = [0, 0]
  for (let k = at - reach; k <= at + reach; k += 1) {
    if (Math.abs(k - at) <= OWN) most = Math.max(most, powers[k])
    else around += powers[k]
  }
  return 10 * Math.log10(most / (around / (2 * (reach - OWN)) + 1e-30))
}
