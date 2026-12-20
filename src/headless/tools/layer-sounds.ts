// What a layer of a sound plays of what was found under a name. One of the kind
// `recorded` plays a recording, and one of the kind `played` an instrument of
// the package. Whoever names the one where the other is meant is told what it
// is, and how a layer is written that plays it.

import { isJsonObject, type JsonObject, type JsonValue } from '../../core/json'
import { isId } from '../../library/entry'
import { deviceNamed } from '../devices'
import { inside } from '../fields'
import { type Issue } from '../issues'
import { nearestNames, plainName } from '../names'
import { type FoundSound } from '../piece'
import { bankPreset, bankSound } from '../piece/sounds'
import { amount, idAndName, quoted } from '../say'
import { kindOf, recipeNamed, type SoundLayer } from '../sound'
import { effectOf, RENDERED_DEVICES } from '../sound/devices'
import { cutBy } from '../sound/make-layer'
import { type FinderHost, soundFinder } from './finder'
import { type Recording, recordingOf, withWords } from './named-audio'
import { type Rejected } from './rejected'
import { recordingInside } from './rejected-parts'
import { readWorkName } from './works'

// --- A recording --------------------------------------------------------------------------

/** The recording that a layer plays, or why there is none. */
export type FoundRecording =
  | { readonly id: string; readonly recording: Recording; readonly said?: string }
  | { readonly wrong: string; readonly near?: readonly string[] }

/** What a layer plays of what was found, or why it cannot and what it could. */
export async function recordingIn(
  asked: string,
  found: FoundSound,
  host: FinderHost,
  rejected: Rejected,
): Promise<FoundRecording> {
  const { library } = host
  if ('wrong' in found) {
    // What is near to it can be an instrument as well, which would be refused in its turn. And
    // what was made is told of where nothing is like the name too, which is no help here.
    const near = found.near?.filter((each) => {
      const [name] = each.split(' ')
      if (isId(name)) return library?.get(name)?.type === 'sound'
      return !bankSound(name) && nearestNames(readWorkName(asked).name, [name]).length > 0
    })
    return near?.length === 0
      ? { wrong: withWords(found.wrong, 'find_sounds finds a recording by words') }
      : { wrong: found.wrong, near }
  }
  const { sound, said } = found
  const recording = recordingOf(sound, host)
  if (recording) return { id: sound.id, recording, said }

  // How a preset that is called so is written for a part would lead to the same instrument here.
  const isPreset = found.preset !== undefined && plainName(found.preset) === plainName(asked)
  const its = isPreset ? `${quoted(asked)} is a preset of ${sound.id}` : said
  const what = `${its === undefined ? quoted(asked) : `${its}. That`} is an instrument, and a layer of the kind "recorded" plays a recording`
  const entry = library?.get(sound.id)
  if (library && entry?.type === 'instrument') {
    const one = await recordingInside(entry, library, rejected)
    return {
      wrong: `${what}${one ? `, such as ${idAndName(one)}, which is one of this instrument` : ''}. A part of a piece plays the instrument itself, with make_music`,
    }
  }
  const {
    deviceId = '',
    preset,
    params,
  } = sound.plays.kind === 'instrument' ? sound.plays.patch.instrument : {}
  if (!RENDERED_DEVICES.ids.includes(deviceId)) {
    return { wrong: `${what}. A part of a piece plays it, with make_music` }
  }
  const layer = {
    ...{ kind: 'played', sound: deviceId, preset: found.preset ?? preset, params },
    notes: 'C4:1',
  }
  return { wrong: `${what}. One that plays notes on it is ${JSON.stringify(layer)}` }
}

/** What says which stretch of a recording a layer plays and when, and not how it is cut or treated. */
const PLAYS = ['sound', 'start', 'pitch', 'at', 'seconds', 'reverse', 'repeat']

/**
 * What there is to say of layers that are one recording cut into parts. Each is
 * brought to one loudness after its cuts, so the softer part comes back as loud
 * as the other, unless its level says how far it was under that.
 */
export async function toldOfParts(
  layers: JsonObject,
  recordings: ReadonlyMap<string, Recording>,
): Promise<readonly Issue[]> {
  const parts = new Map<string, [name: string, layer: SoundLayer][]>()
  for (const [name, layer] of Object.entries(layers)) {
    if (!isJsonObject(layer) || kindOf(layer) !== 'recorded') continue
    const its = JSON.stringify(PLAYS.map((field) => layer[field] ?? null))
    parts.set(its, [...(parts.get(its) ?? []), [name, layer as unknown as SoundLayer]])
  }
  const told: Issue[] = []
  for (const together of parts.values()) {
    const isCut = ([, { lowCut, highCut }]: (typeof together)[number]) =>
      lowCut !== undefined || highCut !== undefined
    const recording = recordings.get(String(together[0][1].sound))
    if (together.length < 2 || !together.every(isCut) || !recording) continue
    const [{ channels, sampleRate }] = await recording.takes()
    const { pitch = 0 } = together[0][1]
    const speed = typeof pitch === 'number' ? 2 ** (pitch / 12) : 1
    const cuts = together.map(([, layer]) =>
      cutBy(layer, { channels, sampleRate: sampleRate * speed }),
    )
    const most = Math.max(...cuts)
    const [loudest, { level: beside }] = together[cuts.indexOf(most)]
    const from = typeof beside === 'number' ? beside : 0
    for (const [n, [name, { level }]] of together.entries()) {
      const under = Math.round(10 * (cuts[n] - most)) / 10
      if (level !== undefined || under > -1) continue
      told.push({
        ...{ kind: 'mended', path: inside('layers', name) },
        message: `is another part of the recording that ${quoted(loudest)} plays, and each layer is brought to one loudness after its cuts. In the recording it is ${amount(-under)} dB softer than that one: "level": ${amount(Math.round(10 * (from + under)) / 10)} puts the two together as they were`,
      })
    }
  }
  return told
}

// --- An instrument ------------------------------------------------------------------------

/**
 * What there is to say of a sound, where a layer of notes in it names what is no
 * instrument of the package: what that is, and what plays it.
 */
export async function toldOfInstruments(
  recipe: JsonObject,
  issues: readonly Issue[],
  host: FinderHost,
): Promise<readonly Issue[]> {
  const layers = Object.entries(isJsonObject(recipe.layers) ? recipe.layers : {})
  const told = async (issue: Issue): Promise<Issue> => {
    const [, layer] = layers.find(([name]) => soundOf(name) === issue.path) ?? []
    if (issue.kind !== 'wrong' || !isJsonObject(layer) || kindOf(layer) !== 'played') return issue
    const { sound: asked } = layer
    if (typeof asked !== 'string' || deviceNamed(asked, RENDERED_DEVICES) || bankPreset(asked)) {
      return issue
    }
    const { kind, path } = issue
    // The finder would make a recipe, to tell how long it is.
    const recipe = recipeNamed(asked)
    const its = recipe
      ? recordingSaid(asked, recipe.id)
      : instrumentIn(asked, layer, await soundFinder(host).find(asked), host)
    return { ...{ kind, path }, ...its }
  }
  return Promise.all(issues.map(told))
}

const soundOf = (layer: string): string => inside(inside('layers', layer), 'sound')

/** Why a layer of notes does not play what is no instrument, and what does. */
function recordingSaid(asked: string, sound: string): Pick<Issue, 'message'> {
  const recorded = JSON.stringify({ kind: 'recorded', sound })
  return {
    message: `${quoted(asked)} is a recording, and a layer of the kind "played" plays notes on an instrument. One that plays a recording is ${recorded}`,
  }
}

/** Why a layer of notes does not play what was found, and what does. */
function instrumentIn(
  asked: string,
  layer: JsonObject,
  found: FoundSound,
  { library }: FinderHost,
): Pick<Issue, 'message' | 'near'> {
  const none = `there is no instrument ${quoted(asked)}`
  const byWords = `${none}. find_sounds with "kind": "instrument" finds one by words`
  if ('wrong' in found) {
    return { message: byWords, near: found.near?.filter((each) => bankSound(each)) }
  }
  const { sound, preset } = found
  // It has another name, and the words only led to it.
  const isNear = found.said !== undefined
  if (sound.plays.kind === 'recording' || library?.get(sound.id)?.type === 'sound') {
    return isNear ? { message: byWords } : recordingSaid(asked, sound.id)
  }
  const { instrument, effects } = sound.plays.patch
  if (!RENDERED_DEVICES.ids.includes(instrument.deviceId)) {
    if (isNear) return { message: byWords }
    return {
      message: `${quoted(asked)} is an instrument that plays recordings, and a layer of the kind "played" has none to give it. A part of a piece plays it, with make_music`,
    }
  }
  if (isNear && bankSound(sound.id)) return { message: none, near: [sound.id] }
  const written: Record<string, JsonValue | undefined> = {
    ...layer,
    ...{ sound: instrument.deviceId, preset: preset ?? instrument.preset },
    params: instrument.params,
    effects: effects.length > 0 ? (effects.map(effectOf) as JsonValue) : undefined,
  }
  const what = isNear ? `${none}, and the nearest to it is ${sound.id}. That` : quoted(asked)
  return { message: `${what} is written out in a layer: ${JSON.stringify(written)}` }
}
