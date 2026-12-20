// The tool a sound effect is made with. A whole recipe goes in, or a change to
// one: to one that was made before, or to one that comes with the package,
// which is how most sounds begin. A file for each variation, a picture and a
// report come out.

import { type JsonObject, type JsonValue, sameJson } from '../../core/json'
import { type PlanarAudio } from '../../core/render/encode'
import { FieldReader, inside } from '../fields'
import { type Issue, stops } from '../issues'
import { type JobRun } from '../jobs'
import { listed, nearestNames } from '../names'
import { effectsReady } from '../piece/change-device'
import { asMade, creditsOf, reportSound } from '../report'
import { amount, counted, quoted } from '../say'
import {
  KIND_NAMES,
  kindOf,
  readRecipe,
  recipeNamed,
  RECIPES,
  type Repeat,
  type SoundLayer,
  type SoundRecipe,
} from '../sound'
import { KINDS } from '../sound/kinds'
import { meets } from '../sound/kinds/recorded'
import { goesRound } from '../sound/read-layer'
import { type FinderHost, soundFinder } from './finder'
import { type ToolHost } from './host'
import { recordingIn, toldOfInstruments, toldOfParts } from './layer-sounds'
import { type Craft, makeWith, type Product, type Read } from './make'
import { type Nowhere } from './memory-works'
import { madeCalled, type Recording } from './named-audio'
import { playedInSound } from './played'
import { rejectedIn } from './rejections-kept'
import { changeTo } from './say-work'
import { type HeadlessTool, type ToolRun } from './tool'
import { reportOnTakes } from './variations-report'

/** How much of the way it is when all are rendered and measured. The rest goes by while the first is drawn. */
const MEASURED = 0.97

/** A recipe with the recordings in it found, so that it can be made. */
export interface Ready {
  readonly recipe: SoundRecipe
  /** Each by what its layer calls it. */
  readonly recordings: ReadonlyMap<string, Recording>
}

const SOUNDS: Craft<Ready> = {
  kind: 'sound',
  field: 'sound',
  base: ofBank,
  comesAs,
  read: readSound,
  change: changeSound,
  lacks,
  holds: (document) => `layers: ${layersSaid(document)}`,
  outline: ({ recipe }) => outlineOf(recipe),
  plays: playedInSound,
  make: makeReady,
}

// --- What it is made of ------------------------------------------------------------------

const isMap = (value: JsonValue | undefined): value is JsonObject =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const layersIn = ({ layers }: JsonObject): JsonObject => (isMap(layers) ? layers : {})

/** The layers by their names, each with the kind that it says it is. */
function layersSaid(document: JsonObject): string {
  const layers = Object.entries(layersIn(document)).map(([name, layer]) => {
    const kind = isMap(layer) ? layer.kind : undefined
    return `${name} (${typeof kind === 'string' ? kind : 'no kind'})`
  })
  return layers.length > 0 ? layers.join(', ') : 'none'
}

/** A recipe that comes with the package, by its id. */
function ofBank(name: string): { name: string; document: JsonObject } | Nowhere {
  const starting = recipeNamed(name)
  if (starting) return { name, document: starting.recipe as unknown as JsonObject }
  return {
    wrong:
      'No recipe that comes with the package is called so either, and find_sounds with "kind": "recipe" finds one by words.',
    near: nearestNames(
      name,
      RECIPES.map(({ id }) => id),
    ),
  }
}

/** The recipe that a document is, just as that comes with the package. Under another title it is another sound. */
function comesAs(document: JsonObject): string | undefined {
  const same = RECIPES.find(
    ({ recipe }) =>
      recipe.title === document.title && sameJson(readRecipe(recipe).document ?? {}, document),
  )
  return same?.id
}

function lacks(document: JsonObject): string | undefined {
  // What it does not say, it has from the recipe it begins with.
  if ((document.from ?? null) !== null) return undefined
  const lacking = ['title', 'layers'].filter((field) => document[field] === undefined)
  if (lacking.length > 0) return listed(lacking.map(quoted))
  const bare = Object.entries(layersIn(document)).find(
    ([, layer]) => !isMap(layer) || layer.kind === undefined,
  )
  return bare && `"kind" for its layer ${quoted(bare[0])}`
}

export async function readSound(document: JsonObject, host: FinderHost): Promise<Read<Ready>> {
  const { value, document: recipe, issues } = readRecipe(document)
  // Nothing comes of one that has a mistake in it, and its recordings are looked for all the same.
  const played = await withRecordings(recipe ?? {}, host)
  const its = await toldOfInstruments(recipe ?? {}, issues, host)
  const told = [...(await toldOfBeginning(document, its, host)), ...played.issues]
  // It is kept with what was asked for, so that what was taken for it is told when it is made.
  if (value === null || stops(played.issues)) return { thing: null, document: recipe, issues: told }
  const whole = { ...recipe, layers: played.layers }
  const { recordings } = played
  const plays = new Map(
    Object.entries(played.layers).flatMap(([name, layer]) => {
      const id = isMap(layer) && typeof layer.sound === 'string' ? layer.sound : ''
      const content = recordings.get(id)?.content
      return content === undefined ? [] : [[name, content] as const]
    }),
  )
  return {
    thing: { recipe: whole as unknown as SoundRecipe, recordings },
    document: whole,
    issues: told,
    ...{ recordings: [...plays.values()], plays },
  }
}

/** What there is to say of a document, where the recipe it begins with is none, but something that was made. */
async function toldOfBeginning(
  { from }: JsonObject,
  issues: readonly Issue[],
  { works }: FinderHost,
): Promise<readonly Issue[]> {
  const found = typeof from === 'string' && !recipeNamed(from) && (await works.open(from))
  if (!found || !('work' in found) || found.work.kind !== 'sound') return issues
  const { name } = found.work
  const message = `${name} was made here, and a recipe begins with one that comes with the package. A change to it is sent as ${changeTo(name)}`
  return [{ kind: 'wrong', path: 'from', message }, ...issues.filter(({ path }) => path !== 'from')]
}

// --- A change ------------------------------------------------------------------------------

function changeSound(
  base: JsonObject,
  change: JsonObject,
): { document: JsonObject; issues: readonly Issue[] } {
  // One that was to begin with a recipe there is none of still waits for its name.
  if (base.from !== undefined) {
    const [first, second] = [structuredClone(base), structuredClone(change)]
    const issues = effectsReady(first, second)
    return { document: inTurn(first, second), issues }
  }
  const { from = null, ...its } = change
  const read = readRecipe({ ...its, from: 'it' }, { from: () => base as unknown as SoundRecipe })
  // A change with something in it that no document can hold is told of, and changes nothing.
  const { document, issues } = { ...read, document: read.document ?? base }
  if (from === null) return { document, issues }
  const message = `stands beside a change and not in it, as in {"from": ${JSON.stringify(from)}, "change": {…}}`
  return { document, issues: [{ kind: 'wrong', path: 'from', message }, ...issues] }
}

/** Two changes as one: what the second takes away is still to be taken away from what they are made to. */
function inTurn(first: JsonObject, second: JsonObject): JsonObject {
  const both = { ...first }
  for (const [key, value] of Object.entries(second)) {
    const was = both[key]
    both[key] = isMap(was) && isMap(value) ? inTurn(was, value) : value
  }
  return both
}

// --- The recordings in it -------------------------------------------------------------------

/** The layers with the recordings they play found, each called by what finds it again. */
async function withRecordings(
  recipe: JsonObject,
  host: FinderHost,
): Promise<{
  layers: JsonObject
  recordings: ReadonlyMap<string, Recording>
  issues: readonly Issue[]
}> {
  const layers = layersIn(recipe)
  const asked = Object.entries(layers).flatMap(([name, layer]) =>
    isMap(layer) && kindOf(layer) === 'recorded' && typeof layer.sound === 'string'
      ? [{ name, layer, sound: layer.sound }]
      : [],
  )
  const finder = soundFinder(host, { namesAreNames: true })
  // Looked up side by side, since a library may have to be asked, and told of in the order of the layers.
  const heard = await Promise.all(
    asked.map(async (each) => {
      const made = await madeCalled(each.sound, host)
      const its = await finder.find(made?.name ?? each.sound)
      const said = made && `${quoted(each.sound)} is the ${made.kind} ${made.name}`
      return { ...each, its: made && 'sound' in its ? { ...its, said } : its }
    }),
  )
  const rejected = await rejectedIn(host)
  const found = await Promise.all(
    heard.map(async ({ its, ...each }) => ({
      ...each,
      its: await recordingIn(each.sound, its, host, rejected),
    })),
  )
  const reader = new FieldReader()
  const recordings = new Map<string, Recording>()
  const named: JsonObject = { ...layers }
  for (const { name, layer, its } of found) {
    const path = inside('layers', name)
    if ('wrong' in its) {
      reader.wrong(inside(path, 'sound'), its.wrong, its.near)
      continue
    }
    const { id, said } = its
    if (said !== undefined) reader.mended(inside(path, 'sound'), said)
    const recording = recordings.get(id) ?? its.recording
    const begun =
      typeof layer.start === 'number' && layer.start > 0
        ? await begunAt(layer.start, recording, { id, path: inside(path, 'start'), reader })
        : recording
    recordings.set(id, begun)
    const over = await overInRound(layer, begun, recipe)
    if (over !== undefined) reader.mended(inside(path, 'sound'), over)
    named[name] = { ...layer, sound: id }
  }
  return {
    ...{ layers: named, recordings },
    issues: [...reader.issues, ...(await toldOfParts(named, recordings))],
  }
}

/**
 * A recording that a layer begins somewhere in, with the takes that are not
 * over by then. How long they are is only known once they are read.
 */
async function begunAt(
  start: number,
  recording: Recording,
  {
    id,
    path,
    reader,
  }: { readonly id: string; readonly path: string; readonly reader: FieldReader },
): Promise<Recording> {
  const takes = await recording.takes()
  const lasting = takes.filter(
    ({ channels, sampleRate }) => Math.round(start * sampleRate) < channels[0].length,
  )
  if (lasting.length === 0) {
    const seconds = takes.map(({ channels, sampleRate }) => channels[0].length / sampleRate)
    reader.wrong(
      path,
      `is ${amount(start)} s into a sound that is ${amount(Math.max(...seconds))} s long`,
    )
    return recording
  }
  if (lasting.length < takes.length) {
    reader.mended(
      path,
      `the takes of ${id} that are over by ${amount(start)} s are left out, which leaves ${lasting.length}`,
    )
  }
  return { ...recording, takes: () => Promise.resolve(lasting) }
}

/** Seconds by which a recording is to be longer than the loop it goes round in: its end is folded over its start. */
const FOLDED = 0.25

/** What there is to say where a recording is to go round with a loop, and is over before the loop is. */
async function overInRound(
  layer: JsonObject,
  recording: Recording,
  { loop, seconds }: JsonObject,
): Promise<string | undefined> {
  const { start = 0, pitch = 0 } = layer
  if (typeof seconds !== 'number' || typeof start !== 'number' || typeof pitch !== 'number') return
  if (!goesRound(KINDS.recorded, layer, { loop: loop === true, seconds })) return
  const takes = await recording.takes()
  const lengths = takes.map(({ channels, sampleRate }) => channels[0].length / sampleRate - start)
  const lasts = Math.min(...lengths) / 2 ** (pitch / 12)
  // One that was cut as a loop goes round where it is as long as that: its end meets its start.
  const isRound = ({ channels, sampleRate }: PlanarAudio): boolean =>
    Math.abs(lasts - seconds) * sampleRate < 1 && channels.every((x) => meets(x, sampleRate))
  if (lasts > seconds || (start === 0 && takes.every(isRound))) return
  const most = Math.floor((lasts - FOLDED) * 100) / 100
  const longest = most > 0 ? `. A loop of ${amount(most)} s has none` : ''
  return `is over after ${amount(lasts)} s in a loop of ${amount(seconds)} s, so it is heard once in each round, with a gap before the next${longest}`
}

// --- What it comes to -------------------------------------------------------------------------

function outlineOf(recipe: SoundRecipe): string {
  const { title, seconds, loop = false, variations = 1, space, effects = [], layers } = recipe
  const about = [
    seconds === undefined
      ? 'as long as it rings'
      : `${loop ? 'goes round every ' : ''}${amount(seconds)} s`,
    counted(variations, 'variation'),
    ...(space === undefined ? [] : [spaceSaid(space)]),
    ...(effects.length === 0
      ? []
      : [
          `through ${listed(effects.map((each) => (typeof each === 'string' ? each : each.device)))}`,
        ]),
  ]
  return [
    `${title}: ${about.join(', ')}`,
    ...Object.entries(layers).map(([name, layer]) => `- ${name}: ${comes(layer)}`),
  ].join('\n')
}

/** Where a sound is heard. */
function spaceSaid(space: NonNullable<SoundRecipe['space']>): string {
  const { name, decaySec } = typeof space === 'string' ? { name: space } : { ...space }
  const its = name === undefined ? 'a space' : `the space ${quoted(name)}`
  return `in ${its}${decaySec === undefined ? '' : ` that rings ${amount(decaySec)} s`}`
}

/** What a layer is and when it comes. */
const comes = ({ kind, at = 0, seconds, repeat }: SoundLayer): string =>
  [
    ...[kind, `at ${amount(at)} s`],
    ...(seconds === undefined ? [] : [`for ${amount(seconds)} s`]),
    ...(repeat ? [howOften(repeat)] : []),
  ].join(', ')

const howOften = ({ times, every }: Repeat): string =>
  `${times === undefined ? 'again and again' : counted(times, 'time')}, every ${[every].flat().map(amount).join(' to ')} s`

// --- The making --------------------------------------------------------------------------------

/** Reads the recordings of a sound, and gives what makes one of its variations, from 0. */
export async function variationsOf(
  { recipe, recordings }: Ready,
  { workers }: Pick<ToolHost, 'workers'>,
): Promise<(variation: number, run?: JobRun) => Promise<PlanarAudio>> {
  const played = await Promise.all(
    [...recordings].map(async ([id, { takes }]) => [id, await takes()] as const),
  )
  const make = (variation: number, run?: JobRun, first?: PlanarAudio): Promise<PlanarAudio> => {
    // Where there are several takes, each variation plays the next one.
    const recorded: Record<string, PlanarAudio> = Object.fromEntries(
      played.map(([id, takes]) => [id, takes[variation % takes.length]]),
    )
    return workers.run('sound', { recipe, variation, recorded, first }, run)
  }
  let first: Promise<PlanarAudio> | undefined
  return async (variation, run) => {
    // Every later one is as loud as the first, which is made once for all of them.
    first ??= make(0, run).catch((error: unknown) => {
      first = undefined
      throw error
    })
    const made = await first
    return variation === 0 ? made : make(variation, run, made)
  }
}

async function makeReady(
  ready: Ready,
  document: JsonObject,
  host: ToolHost,
  { signal, onProgress }: Required<ToolRun>,
): Promise<Product> {
  const { recipe, recordings } = ready
  const { workers } = host
  const { title, loop = false, variations = 1 } = recipe
  let done = 0
  const tell = (): void => {
    const said = done < variations ? `${done} of ${variations} variations are made` : 'drawing'
    onProgress(MEASURED * (done / variations), said)
  }
  tell()
  const render = await variationsOf(ready, host)
  const made = await sideBySide(variations, workers.width, signal, async (variation, ended) => {
    const run = { signal: ended }
    const audio = await render(variation, run)
    const { report, picture } = await reportSound(
      title,
      { audio, round: loop },
      { workers, ...run },
    )
    done += 1
    tell()
    return { audio, report: asMade(report, document), picture }
  })
  const report = await reportOnTakes(recipe, made, async (other) =>
    (await variationsOf({ ...ready, recipe: other }, host))(0, { signal }),
  )
  return {
    audio: made.map(({ audio }) => audio),
    report: { ...report, ...creditsOf(recordings.values()) },
    picture: await made[0].picture(),
  }
}

/** Does something once for each of so many, as many at once as there are workers. */
export async function sideBySide<Made>(
  count: number,
  width: number,
  signal: AbortSignal,
  work: (index: number, ended: AbortSignal) => Promise<Made>,
): Promise<readonly Made[]> {
  const failed = new AbortController()
  const ended = AbortSignal.any([signal, failed.signal])
  const made: Made[] = []
  let next = 0
  const lane = async (): Promise<void> => {
    while (next < count) {
      const index = next
      next += 1
      made[index] = await work(index, ended)
    }
  }
  try {
    await Promise.all(Array.from({ length: width }, lane))
  } catch (error) {
    // What the others do is for nothing now.
    failed.abort(error)
    throw error
  }
  return made
}

// --- The tool --------------------------------------------------------------------------------------

export const makeSound: HeadlessTool = {
  name: 'make_sound',
  title: 'Make a sound effect',
  description: [
    'Makes a sound effect from a recipe, and answers with a WAV file for each variation and what was measured of it. A recipe has layers, and each says what happens: what is struck, how large it is and when. One that is whole:',
    '{"title":"Dropped glass","layers":{"hit":{"kind":"struck","material":"glass","size":0.3},"shards":{"kind":"scattered","material":"glass","size":0.2,"density":[1,0.3,0.1],"at":0.05,"seconds":0.8,"level":-4}},"space":"tiled room","variations":2}',
    `The kinds are ${listed(KIND_NAMES)}. A list of numbers is a move: those shards get fewer. A layer of the kind "recorded" plays what its "sound" names: a sound of the library, a file by its place, or something that was made.`,
    `Most sounds are best begun from one of the ${RECIPES.length} recipes of the package. A change names only what is different:`,
    '{"from":"footstep-gravel","change":{"title":"Heavy step","layers":{"step":{"weight":1},"pebbles":{"kind":"scattered","material":"stone","size":0.1,"at":0.1,"seconds":0.4,"level":-12}}}}',
    'What is made stays, as versions of its title: heavy-step@1, and heavy-step@1-3 is its third variation. A layer that is null or "off" is taken out. "loop": true with "seconds" goes round with no seam.',
  ].join('\n'),
  input: {
    type: 'object',
    properties: {
      sound: {
        type: 'object',
        description: 'A whole new recipe: at the least {"title": "…", "layers": {…}}.',
      },
      from: {
        type: 'string',
        description:
          'What to start from: dropped-glass@2, dropped-glass for the newest, dropped-glass@draft for one that was not made, or the id of a recipe of the package.',
      },
      change: {
        type: 'object',
        description:
          'What is different from the one in "from", written as a recipe is. null takes a thing away.',
      },
      check: {
        type: 'boolean',
        description: 'Tells what is wrong with it and what it comes to, and makes nothing.',
      },
      picture: {
        type: 'boolean',
        description: 'Shows its picture, which is always kept.',
      },
      stop: { type: 'boolean', description: 'Ends the making of the one in "from".' },
    },
    additionalProperties: false,
  },
  reach: 'open',
  run: (args, host, run) => makeWith(SOUNDS, args, host, run),
}
