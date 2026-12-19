// Notes on an instrument of the package: a chime, a sting, the few notes that
// say it worked. A piece counts in beats and a sound in seconds, so one beat
// of these notes is one second.
//
// A sound of the package's bank is an instrument with its settings and what it
// goes through. It is written into the layer as that, so what is kept has
// nothing to look up.

import { type Patch, type PatchDevice } from '../../../core/devices/patch'
import { isKitInstrument } from '../../../dsp/factory/kits'
import { type PhraseNote, renderPatch } from '../../../dsp/patch-render'
import { deviceNamed, namedDevice, readSettings } from '../../devices'
import { type FieldReader, type Fields, inside } from '../../fields'
import { at } from '../../issues'
import { type Phrase, readPhrase, type Reading } from '../../music'
import { NEAR } from '../../music/bars'
import { bankPreset } from '../../piece/sounds'
import { amount, counted, quoted } from '../../say'
import { effectOf, needsSound, RENDERED_DEVICES } from '../devices'
import { ringsOut } from '../effects'
import { MOST_EFFECTS, type SoundEffectDevice } from '../types'
import { defineKind, map, text } from './kind'

export const played = defineKind({
  about: 'Notes on an instrument of the package.',
  handles: {
    sound: text(
      'the id of the instrument, or of a sound of the bank',
      'the id of an instrument',
      true,
    ),
    preset: text('one of its presets', 'the name of a preset', false),
    params: map('its controls by name'),
    notes: text(
      'what it plays, where :1 is one second: C5:0.1 E5:0.1 G5:0.4',
      'a line of notes',
      true,
      4000,
    ),
  },
  lasts: 'rings out',
  width: () => undefined,
  attack: 0.001,
  air: 0,
  detune: 0.5,
  check(layer, path, reader, longest) {
    const { sound, notes } = layer
    const kept: Record<string, unknown> = {}
    if (typeof sound === 'string') {
      const where = inside(path, 'sound')
      const bank = ofBank(sound)
      const id = bank?.instrument.deviceId ?? sound
      const device = namedDevice(id, where, 'instrument', RENDERED_DEVICES, reader)
      if (device && needsSound(device.id)) {
        reader.wrong(
          where,
          `${bank ? `${quoted(sound)} is played by ${device.id}, which` : device.id} plays a sound it is given, and a recipe gives it none. A layer of the kind "recorded" plays a sound`,
        )
      } else if (device && bank) {
        Object.assign(kept, writtenOut(bank, layer, path, reader))
      } else if (device) {
        const { preset, params } = readSettings(device, layer, path, reader)
        Object.assign(kept, { sound: device.id }, preset && { preset }, params && { params })
      }
    }
    if (typeof notes === 'string') {
      const { value, issues } = lineOf(notes)
      reader.add(...at(inside(path, 'notes'), issues))
      const all = value.notes.length
      if (all === 0 && issues.length === 0) {
        reader.wrong(inside(path, 'notes'), 'holds rests and no note, so nothing would be heard')
      }
      const late = value.notes.filter(({ beat }) => beat > longest - NEAR).length
      if (late > 0) {
        const lost =
          late === all
            ? 'none of its notes is heard'
            : `${late} of its ${all} notes ${late === 1 ? 'is' : 'are'} not heard`
        reader.mended(
          inside(path, 'notes'),
          `${lost}, as the layer is over after ${amount(longest)} s`,
        )
      }
    }
    return kept
  },
  async make({ take, span, shift, sliceMs, signal }) {
    const { sound, preset, params, notes } = take
    const { rate } = span
    // The keys of a kit pick drums: one key up is another drum and not a higher one.
    const up = isKitInstrument(sound) ? 0 : 12 * Math.log2(shift)
    const line = lineOf(notes).value
    const phrase: PhraseNote[] = line.notes.map(({ beat, beats, note, velocity }) => {
      return { atSec: beat, durSec: beats, note: note + up, gain: velocity }
    })
    const patch = {
      id: 'played',
      name: 'Played',
      category: 'instrument',
      description: '',
      instrument: {
        deviceId: sound,
        ...(preset === undefined ? {} : { preset }),
        // The reader has made numbers of the settings that were written as words.
        ...(params === undefined ? {} : { params: params as Readonly<Record<string, number>> }),
      },
      effects: [],
    }
    const { channels } = await ringsOut(line.beats * rate, span.frames, rate, (frames) =>
      renderPatch(patch, {
        durationSec: frames / rate,
        sampleRate: rate,
        phrase: { notes: phrase },
        alignLatency: true,
        sliceMs,
        ...(signal ? { signal } : {}),
      }),
    )
    return channels
  },
})

/** A sound of the bank: an instrument as it is set, and what it goes through. */
type OfBank = Patch & { readonly instrument: PatchDevice }

/** The sound of the bank that is meant, where no instrument is called so. */
function ofBank(asked: string): OfBank | undefined {
  if (deviceNamed(asked, RENDERED_DEVICES)) return undefined
  const plays = bankPreset(asked)?.plays
  return plays?.kind === 'instrument' ? plays.patch : undefined
}

/** What a layer has of a sound of the bank, with the settings and the effects of its own over and after those of that. */
function writtenOut(
  { name, maker, instrument, effects }: OfBank,
  layer: Fields,
  path: string,
  reader: FieldReader,
): Fields {
  const { deviceId: sound, preset, params } = instrument
  if (layer.preset !== undefined) {
    reader.wrong(inside(path, 'preset'), `${quoted(name)} is a preset itself, and has no presets`)
  }
  const device = RENDERED_DEVICES.describe(sound)
  const own = device && readSettings(device, { params: layer.params }, path, reader).params
  const its = effects.map(effectOf)
  const after = (layer.effects ?? []) as readonly (string | SoundEffectDevice)[]
  if (its.length + after.length > MOST_EFFECTS) {
    reader.wrong(
      inside(path, 'effects'),
      `come after the ${counted(its.length, 'effect')} of ${quoted(name)}, and there are ${MOST_EFFECTS} at most in one place`,
    )
  }
  const plain = maker
    ? `. What its ${maker.makerId} makes of the notes is left out, so they are played as they are written`
    : ''
  reader.mended(
    inside(path, 'sound'),
    `${quoted(name)} is a sound of the bank: ${sound} with settings and effects of its own, which were written in its place${plain}`,
  )
  return {
    sound,
    ...(preset !== undefined && { preset }),
    params: { ...params, ...own },
    effects: [...its, ...after],
  }
}

/** The notes of a line, each with its seconds. A line has no bars: a bar line in it is nothing, and no bar is too full. */
function lineOf(written: string): Reading<Phrase> {
  const { value, issues } = readPhrase(written.replaceAll('|', ' '), Number.MAX_SAFE_INTEGER)
  return { value, issues: issues.map(({ bar: _bar, ...issue }) => issue) }
}
