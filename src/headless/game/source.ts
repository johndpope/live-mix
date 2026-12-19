// What a sound of a bank is made from. A bank names a recipe of the package, a
// sound that was made before or one of the person's library, or it holds a
// recipe whole. Whatever it is, it is found here with all that decides how it
// sounds, and can then be made, one variation after another.

import { type JsonObject, type JsonValue } from '../../core/json'
import { type PlanarAudio } from '../../core/render/encode'
import { type Issue, issueLine, stops } from '../issues'
import { type JobRun } from '../jobs'
import { nearestNames } from '../names'
import { truePeakOf } from '../piece/finish'
import { gainOf } from '../piece/series'
import { read } from '../piece/takes'
import { recipeNamed, RECIPES } from '../sound'
import { LONGEST, LONGEST_LOOP } from '../sound/read-layer'
import { type SoundRecipe } from '../sound/types'
import { type ToolHost } from '../tools/host'
import { readSound, type Ready, variationsOf } from '../tools/make-sound'
import { isFileName, isPlace } from '../tools/named'
import { audioNamed } from '../tools/named-audio'
import { whyUnmeasured } from '../tools/unmeasured'
import { type KeptWork, readWorkName } from '../tools/works'
import { fromElsewhere, GAME_RATE, type UsedSound } from './thing'
import { versionOf, versionSaid } from './versions'

/** The highest peak of a recording, in dBTP. One that is softer stays as it is. */
const PEAK = -1
/** What a recipe says that is not heard in its sound. How many there are of it is the bank's to say. */
const UNHEARD = ['title', 'about', 'tags', 'variations']
/** What a loop of a recording is shorter than that by, in seconds: its end is folded over its start. */
const FOLDED = 0.25

const isMap = (value: JsonValue | undefined): value is JsonObject =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

/** What a sound comes from, ready to be made. */
export interface Source {
  /** All that decides how it sounds. */
  readonly content: JsonValue
  readonly uses: readonly UsedSound[]
  /** How many different ones there are, where the bank does not say. Absent for one that is always the same. */
  readonly variations?: number
  /** How long it goes on by its recipe, in seconds. What rings on after that is not counted. Absent for a recording. */
  readonly lasts?: number
  /** Its end, as its recipe has it. Absent for a recording, which has to be heard for that. */
  readonly end?: Ending
  /** Gets ready what it is made with. */
  readonly open: () => Promise<Opened>
}

export interface Ending {
  /** Whether it runs into the beginning. */
  readonly round: boolean
  /** What makes it do so where it does not, for so many seconds where it has no length of its own, in words that follow on what is said of it. */
  readonly toLoop: (seconds: number) => string
}

export interface Opened extends Ending {
  /** Makes one variation, from 0. */
  readonly variation: (variation: number, run?: JobRun) => Promise<PlanarAudio>
}

export interface FoundSource {
  readonly source?: Source
  /** Their places are counted from where the sound is named. */
  readonly issues: readonly Issue[]
  /** What was asked for, written so that it means the same for good: `gull@2` for `gull`. */
  readonly kept?: string | JsonObject
}

/** Finds what `asked` is to be made from. `title` is what a recipe is called that has no title of its own. */
export async function sourceOf(
  asked: string | JsonObject,
  title: string,
  host: ToolHost,
): Promise<FoundSource> {
  if (typeof asked !== 'string') {
    const { thing, document, issues } = await readSound({ title, ...asked }, host)
    const toLoop = () => '"loop": true with "seconds" in its recipe makes one that goes round.'
    return {
      issues,
      ...(thing && { source: ofRecipe(thing, host, toLoop), kept: withFound(asked, document) }),
    }
  }
  const name = asked.trim()
  const made = isPlace(name) ? undefined : await soundCalled(name, host)
  if (made) return ofWork(made, name, host)
  const starting = isPlace(name) ? undefined : recipeNamed(name)
  if (!starting) return ofRecording(name, host)
  const toLoop = (seconds: number) =>
    `${JSON.stringify({ from: name, loop: true, seconds })} in the place of its name makes one that goes round.`
  return {
    source: ofRecipe({ recipe: starting.recipe, recordings: new Map() }, host, toLoop),
    ...{ issues: [], kept: name },
  }
}

/** A recipe as it was written, with each recording in its layers called by what finds that again. */
function withFound(asked: JsonObject, read: JsonObject | null): JsonObject {
  const found = read?.layers
  if (!isMap(asked.layers) || !isMap(found)) return asked
  const layers = Object.entries(asked.layers).map(([name, layer]) => {
    const its = found[name]
    const isNamed = isMap(layer) && layer.sound !== undefined && isMap(its)
    return [name, isNamed ? { ...layer, sound: its.sound } : layer]
  })
  return { ...asked, layers: Object.fromEntries(layers) as JsonObject }
}

/** The sound that was made under a name. A piece can be called after a sound that is in it, and is not meant then. */
async function soundCalled(name: string, { works }: ToolHost): Promise<KeptWork | undefined> {
  const found = await works.open(name)
  if ('work' in found && found.work.kind === 'sound') return found.work
  return readWorkName(name).version === undefined
    ? works.newest({ kind: 'sound', title: name })
    : undefined
}

async function ofWork(work: KeptWork, asked: string, host: ToolHost): Promise<FoundSource> {
  const { name, document } = work
  const { thing, issues } = await readSound(document, host)
  if (!thing) {
    // What was mended in it was told when it was made.
    const wrong = issues.filter((issue) => stops([issue])).map(issueLine)
    const message = `${name} cannot be made again. ${wrong.join('. ')}`
    return { issues: [{ kind: 'wrong', path: '', message }] }
  }
  const toLoop = (seconds: number) =>
    `make_sound makes one of it that goes round, with ${JSON.stringify({ from: name, change: { loop: true, seconds } })}.`
  const { variation } = readWorkName(asked)
  return {
    source: ofRecipe(thing, host, toLoop, variation),
    issues: await versionSaid(asked, work, host),
    kept: versionOf(work, variation),
  }
}

/** Of a sound with several variations, `only` is the one that is meant, from 1. */
function ofRecipe(ready: Ready, host: ToolHost, toLoop: Opened['toLoop'], only?: number): Source {
  const { recipe, recordings } = ready
  const { variations = 1 } = recipe
  const heard = Object.entries(recipe as unknown as JsonObject).filter(
    ([field]) => !UNHEARD.includes(field),
  )
  const end = { round: recipe.loop === true, toLoop }
  return {
    content: {
      recipe: Object.fromEntries(heard),
      recordings: [...recordings].map(([id, { content = id }]) => [id, content]),
      only: only ?? null,
    },
    uses: fromElsewhere(
      [...recordings].map(([id, { credit }]) => ({
        id,
        credit,
        name: host.library?.get(id)?.name,
      })),
    ),
    ...(only === undefined && { variations }),
    ...{ lasts: lengthSaid(recipe), end },
    open: async () => {
      const render = await variationsOf(ready, host)
      return {
        ...end,
        variation: (index, run) => render(only === undefined ? index : only - 1, run),
      }
    },
  }
}

/** Until when a recipe has something to do, in seconds: its own length, or the end of the last of its layers. */
const lengthSaid = ({ seconds, layers }: SoundRecipe): number =>
  seconds ??
  Math.max(
    ...Object.values(layers).map(({ at = 0, seconds: its = 0, repeat }) => {
      const again = repeat ? (repeat.times ?? Infinity) * Math.max(...[repeat.every].flat()) : 0
      return Math.min(LONGEST, at + again + its)
    }),
  )

/** A sound that was recorded: of the library, a file, or a piece that is played as a sound. */
async function ofRecording(name: string, host: ToolHost): Promise<FoundSource> {
  const found = await audioNamed(name, host)
  if ('wrong' in found) {
    const ids = RECIPES.map(({ id }) => id)
    const near = [...(isPlace(name) ? [] : nearestNames(name, ids)), ...found.near]
    return { issues: [{ kind: 'wrong', path: '', message: found.wrong, near }] }
  }
  const message = whyUnmeasured(found.work)
  if (message !== undefined) return { issues: [{ kind: 'wrong', path: '', message }] }
  const { id, title, said, credit, content = id } = found
  return {
    source: {
      content: { recording: content, round: found.round },
      uses: fromElsewhere([{ id, name: title, credit }]),
      open: async () => {
        const round = found.round && (await joins(id, host))
        const audio = forGame(await found.read(), round)
        const seconds = audio.channels[0].length / audio.sampleRate
        // Of a short one half is folded over the other.
        const lasts = Math.min(LONGEST_LOOP, Math.max(seconds - FOLDED, seconds / 2))
        const recipe = {
          ...{ loop: true, seconds: Math.floor(lasts * 100) / 100 },
          layers: { it: { kind: 'recorded', sound: id } },
        }
        return {
          ...{ variation: () => Promise.resolve(audio), round },
          toLoop: () =>
            `${JSON.stringify(recipe)} in the place of its name makes one that goes round.`,
        }
      },
    },
    issues: said === undefined ? [] : [{ kind: 'mended', path: '', message: said }],
    kept: id,
  }
}

/** A file of wind is taken for one that goes on, as wind does. Whether its ends join is heard in it. */
async function joins(id: string, { hearFile }: ToolHost): Promise<boolean> {
  if (!hearFile || !(isPlace(id) || isFileName(id))) return true
  return (await hearFile(id)).heard.loop.value
}

/** A recording as a game has it: at its rate, in two channels at most, and with no peak that is cut off. */
export function forGame(recorded: PlanarAudio, round: boolean): PlanarAudio {
  const sampleRate = GAME_RATE
  const channels = [...read(recorded, 0, sampleRate, { goesRound: round })]
  const gain = Math.min(1, gainOf(PEAK) / truePeakOf({ channels, sampleRate }, round))
  return {
    channels: gain === 1 ? channels : channels.map((each) => each.map((x) => x * gain)),
    sampleRate,
  }
}
