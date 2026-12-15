// The tool that plays several sounds through one passage, so that a person can
// choose between them by ear. Each is found as a part of a piece finds its
// sound, and all that is wrong with a call is told before anything is rendered.
// The answer says which is which and what was measured of each. It chooses
// none, since nobody here has heard them.

import { canonicalJson, type JsonObject, sameJson } from '../../core/json'
import { isId } from '../../library/entry'
import { factsOf } from '../catalogue/facts'
import { measuredEntry } from '../catalogue/find'
import { packedPreset } from '../catalogue/packs'
import { type Issue, issueLine } from '../issues'
import {
  asDocument,
  heardIn,
  type HeardSound,
  readTrial,
  type TrialDocument,
  type TrialHeard,
  type TrialSound,
} from '../listening/kept'
import { type FitTo, inPlainWords, isFitted, passageFor, type Range } from '../listening/passages'
import { type ReadPassage, renderTrial } from '../listening/trial'
import { keyName, readKey } from '../music'
import { listed, plainName } from '../names'
import { type FoundSound, type PartSound, presetSound, type Role, ROLES } from '../piece'
import { checkPiece } from '../piece/check'
import { bankSound } from '../piece/sounds'
import { clock } from '../report/say'
import { counted, quoted } from '../say'
import { soundFinder } from './finder'
import { type ToolHost } from './host'
import { dataOf, fileLines, isWhole } from './make'
import { type HowFar, type Order } from './making'
import { saidWhole } from './memory-works'
import { entryNamed, isPlace } from './named'
import { inSentences } from './named-audio'
import { bankName } from './say-bank'
import { pieceNamed, secondsSaid } from './say-entry'
import { asItComes, bankNamed, lacksPreset, withoutItsName } from './sound-names'
import { type HeadlessTool, refused, type ToolAnswer, type ToolRun } from './tool'
import { type KeptWork, nameOfTitle, readWorkName, versionName, type Works } from './works'

/** What a call sends. */
interface Asked extends FitTo {
  readonly sounds: readonly string[]
  readonly as?: Role
  readonly title?: string
}

/** A sound that a call names. */
interface Named {
  readonly asked: string
  readonly sound: PartSound
  /** Which preset it is heard with, for an instrument that has some. */
  readonly preset?: string
  /** What there is to say of the choice, where the name was only like one. */
  readonly said?: string
}

/** Why something cannot be tried, in a sentence that says what to send instead. */
interface Wrong {
  readonly wrong: string
}

const MOST = 6
/** A trial under this is turned up by whoever hears it, in LUFS: it lies ten under what a piece is finished at. */
const SOFT = -26

// --- What is asked --------------------------------------------------------------------------------

/** What an effect is told that is to be heard by itself. */
function noSoundOfItsOwn(id: string, preset: string | undefined): string {
  const effect = JSON.stringify({ device: id, ...(preset !== undefined && { preset }) })
  return `${bankName({ id, preset })} is an effect, and has no sound of its own. It is heard on a part of a piece: make_music plays one that has "effects":[${effect}].`
}

/** Whether something that was made here or lies in the library is called this. A part takes that before what else has the name. */
async function isOwn(name: string, { works, library }: ToolHost): Promise<boolean> {
  const made = await works.open(name)
  if ('work' in made && made.work.kind === 'sound') return true
  return library !== undefined && (await entryNamed(library, name)) !== undefined
}

/** What a part of a piece plays that names this. */
async function asInPiece(name: string, host: ToolHost): Promise<FoundSound> {
  const found = await soundFinder(host).find(name)
  if (!('wrong' in found) || (found.near ?? []).length > 0) return found
  return { wrong: `${inSentences(found).wrong} find_sounds finds one by words.` }
}

/**
 * Finds a sound as a part of a piece finds it, and by all that a list of sounds
 * calls it beside that: a device with its preset, and a sound effect by its
 * title.
 */
async function find(asked: string, host: ToolHost): Promise<FoundSound> {
  const name = withoutItsName(asked)
  if (name === '') return { wrong: 'No name was given. Each has an id or a name in find_sounds.' }
  const inPiece = (its: string): Promise<FoundSound> => asInPiece(its, host)
  if (isPlace(name) || isId(name) || readWorkName(name).version !== undefined) return inPiece(name)
  const [named] = bankNamed(name)
  if (named?.kind === 'sound') {
    const sound = bankSound(named.id)
    if (sound) return { sound, preset: named.preset }
  }
  if (await isOwn(name, host)) return inPiece(name)
  if (named?.kind === 'effect') return { wrong: noSoundOfItsOwn(named.id, named.preset) }
  if (named) return inPiece(named.id)
  const lacking = lacksPreset(name)
  if (lacking) return lacking
  // A list has the id of one that is in a pack, and in words that can be nearer to something else.
  const packed = await packedPreset(name)
  return packed?.id === name ? { sound: presetSound(packed) } : inPiece(name)
}

async function named(asked: string, host: ToolHost): Promise<Named | Wrong> {
  const found = await find(asked, host)
  return 'wrong' in found ? { wrong: saidWhole(inSentences(found)) } : { asked, ...found }
}

/** What a call names, each sound of it once. */
interface Once {
  readonly all: readonly Named[]
  /** What is wrong: a name for a sound that has one already. Another was meant by one of the two. */
  readonly wrong: readonly string[]
  /** What there is to say of an instrument that is named as it comes, and with the preset it comes with. A list has both. */
  readonly left: readonly string[]
}

function onceEach(named: readonly Named[]): Once {
  const seen = new Map<string, Named>()
  const wrong: string[] = []
  const left: string[] = []
  for (const its of named) {
    const { sound, preset } = its
    const key = bankName({ id: sound.id, preset: preset ?? asItComes(sound.id) })
    const before = seen.get(key)
    if (!before) seen.set(key, its)
    else if (before.preset === preset) {
      const both = `${quoted(before.asked)} and ${quoted(its.asked)}`
      wrong.push(`${both} are the same sound, ${bankName({ id: sound.id, preset })}. Name it once.`)
    } else {
      const number = [...seen.keys()].indexOf(key) + 1
      left.push(
        `${bankName({ id: sound.id, preset })} was left out, since number ${number} is the same sound: ${sound.id} comes with that preset.`,
      )
    }
  }
  return { all: [...seen.values()], wrong, left }
}

/** What notes an instrument of the package is of use in. One of a pack is measured for it. */
async function rangeOf(
  { sound, preset }: Named,
  { workers }: ToolHost,
  { signal }: ToolRun,
): Promise<Range | undefined> {
  if (sound.range || sound.drums || sound.plays.kind === 'recording') return undefined
  const known = factsOf({ kind: 'sound', id: sound.id, preset })
  const packed = known ? undefined : await packedPreset(sound.id)
  const facts = packed ? (await measuredEntry(packed, { workers, signal })).facts : known
  const { lowest, highest } = facts ?? {}
  return lowest === undefined || highest === undefined ? undefined : [lowest, highest]
}

/** What was mended in a passage, for whoever knows neither it nor its parts. That is how a loop comes to its tempo. */
const mendedSaid = (name: string, issues: readonly Issue[]): string[] => [
  ...new Set(
    issues.map(({ message }) => inPlainWords(message.replace(`${quoted(name)} is a loop: `, ''))),
  ),
]

/** The passage of a sound as a piece that can be rendered. */
async function passageOf(
  its: Named,
  as: Role,
  fit: FitTo,
  host: ToolHost,
  run: ToolRun,
): Promise<ReadPassage | Wrong> {
  const { sound, preset } = its
  const passage = passageFor({ sound, preset, range: await rangeOf(its, host, run) }, as, fit)
  if ('wrong' in passage) return passage
  const finder = { find: () => Promise.resolve({ sound }) }
  const { piece, document, issues } = await checkPiece(passage.document, { finder })
  if (!piece || !document) {
    const wrong = issues.filter(({ kind }) => kind === 'wrong').map(issueLine)
    return { wrong: `No part of a piece can play ${quoted(its.asked)}: ${wrong.join('. ')}` }
  }
  return { piece, document, said: [...passage.said, ...mendedSaid(sound.name, issues)] }
}

const isWrong = (its: object): its is Wrong => 'wrong' in its
const isFine = <T extends object>(its: T | Wrong): its is T => !isWrong(its)

const notMade = (wrong: readonly string[]): ToolAnswer =>
  refused(
    [
      `Nothing was made: ${wrong.length === 1 ? 'one thing is' : `${wrong.length} things are`} wrong.`,
      ...wrong.map((each) => `- ${each}`),
    ].join('\n'),
  )

/** What a trial is kept under where nothing is said: `Trial of chords`. */
const titleOf = (as: Role): string => `Trial of ${/s$|^percussion$/.test(as) ? as : `${as}s`}`

// --- The same again ------------------------------------------------------------------------------

/** What was tried, without what came of it. */
const askedOf = ({ heard: _, ...asked }: JsonObject): JsonObject => asked

/** A trial that was made, with what came of it. */
interface Kept {
  readonly work: KeptWork
  readonly trial: TrialDocument
  readonly heard: TrialHeard
}

/** What is kept as a trial, or undefined where that can no longer be told or heard. */
function asKept(work: KeptWork): Kept | undefined {
  const trial = readTrial(work)
  const heard = trial && isWhole(work) ? heardIn(trial) : undefined
  return trial && heard && { work, trial, heard }
}

/** A trial, and whether it was made just now or was there already. */
interface Made {
  readonly kept: Kept
  readonly isNew: boolean
}

/** The last trial of a title that was made of this very document. */
async function madeOf(document: TrialDocument, works: Works): Promise<Kept | undefined> {
  const newest = await works.newest({ kind: 'trial', title: document.title })
  if (!newest) return undefined
  const { name, version } = readWorkName(newest.name)
  for (let number = Number(version); number > 0; number -= 1) {
    const found = await works.open(versionName(name, number))
    const kept = 'work' in found ? asKept(found.work) : undefined
    if (kept && sameJson(askedOf(kept.work.document), asDocument(document))) return kept
  }
  return undefined
}

// --- What is said --------------------------------------------------------------------------------

/** How a sound is written, and what it is called where that says more. */
function called({ id, preset, name }: TrialSound): string {
  const isCalledSo = preset !== undefined || plainName(name) === plainName(id)
  return isCalledSo ? bankName({ id, preset }) : `${id} ${quoted(name)}`
}

/** How loud all of them are, and why where that is soft. */
function loudSaid({ loudness, sounds }: TrialHeard): string {
  const ticks =
    sounds.length === 1
      ? 'One tick comes before it.'
      : 'As many ticks come before each as its number.'
  if (loudness === null) return ticks
  const heard = sounds.filter(({ overLoudness }) => overLoudness !== null)
  const all = heard.length === sounds.length ? 'All' : 'All that can be heard'
  const loud =
    heard.length === 1
      ? `It is at ${loudness} LUFS, and has no peak held down.`
      : `${all} are equally loud, at ${loudness} LUFS, and none has its peaks held down.`
  if (loudness >= SOFT) return `${ticks} ${loud}`
  const over = ({ overLoudness }: HeardSound): number => overLoudness ?? -Infinity
  const { number, overLoudness } = heard.reduce((most, each) =>
    over(each) > over(most) ? each : most,
  )
  return `${ticks} ${loud} That is soft, so ask the person to turn it up: the peaks of number ${number} stand ${overLoudness} dB over how loud it is, and they are as high as they can be.`
}

/** What to do with a trial. */
function nextSaid({ work: { name }, trial: { sounds } }: Kept): string {
  const call = (its: JsonObject): string => JSON.stringify({ of: name, said: '…', ...its })
  const nobody = 'Nobody has listened to this: what is said here was measured.'
  return sounds.length === 1
    ? `${nobody} Give the person the file and ask what they think of it. Their words go to keep_verdict, with "1" in "liked", or in "reject" where they never want to hear it again: ${call({ liked: ['1'] })}.`
    : `${nobody} Give the person the file with the names by their numbers, and ask which they like and which they never want to hear again. Their words go to keep_verdict, with the numbers: ${call({ liked: ['…'], reject: ['…'] })}.`
}

/** A trial for the call that asked for it. */
function answered({ kept, isNew }: Made, asked: Asked, { all, left }: Once): ToolAnswer {
  const { work, trial, heard } = kept
  const { report, name, files } = work
  const what = `${counted(trial.sounds.length, 'sound')} heard as ${trial.as}${trial.sounds.length === 1 ? '' : ', one after another'}, ${secondsSaid(report.whole.seconds)}`
  const lines = trial.sounds.map((sound, index) => {
    const { from, said } = heard.sounds[index]
    const { said: taken } = all[index]
    const more = [...(taken === undefined ? [] : [`${taken}.`]), ...said]
    return [`${sound.number}. ${called(sound)}, from ${clock(from)}.`, ...more].join(' ')
  })
  const unused = (['tempo', 'key'] as const)
    .filter((field) => asked[field] !== undefined && trial[field] === undefined)
    .map(quoted)
  return {
    text: [
      isNew
        ? `${name} is made: ${what}.`
        : `It is the same as ${name}, so nothing was made: ${what}.`,
      ...fileLines(files),
      '',
      loudSaid(heard),
      ...(unused.length === 0
        ? []
        : [`${listed(unused)} changed nothing, since none of these is a loop with a beat.`]),
      ...lines,
      ...left,
      ...(report.credits
        ? ['', `to be said wherever it is heard: ${report.credits.join('; ')}`]
        : []),
      '',
      nextSaid(kept),
    ].join('\n'),
    data: {
      ...dataOf(work),
      sounds: trial.sounds.map((sound, index) => {
        const { from, to } = heard.sounds[index]
        return { ...sound, from, to }
      }),
    },
  }
}

const stillMaking = (name: string, { done, said }: HowFar): ToolAnswer => ({
  text: `${name} is being made: ${Math.floor(done * 100)}% is done, ${said}. Send the same call again: it waits for the rest and answers with the file.`,
  data: { making: name, done },
})

// --- The call --------------------------------------------------------------------------------------

async function tryOut(asked: Asked, host: ToolHost, run: ToolRun): Promise<ToolAnswer> {
  const { workers, held, works, making, library } = host
  const piece = pieceNamed(asked)
  if (typeof piece === 'string') return refused(piece)
  const key = asked.key === undefined ? undefined : readKey(asked.key)
  // Where the library cannot be opened, all else is found without it.
  await library?.refresh().catch(() => undefined)
  const found = await Promise.all(asked.sounds.map((name) => named(name, host)))
  const once = onceEach(found.filter(isFine))
  const { all } = once
  const as = asked.as ?? all.at(0)?.sound.role
  const fit: FitTo = all.some(({ sound }) => isFitted(sound))
    ? {
        ...(asked.tempo !== undefined && { tempo: asked.tempo }),
        ...(key && { key: keyName(key) }),
      }
    : {}
  const passages =
    as === undefined ? [] : await Promise.all(all.map((its) => passageOf(its, as, fit, host, run)))
  const wrong = new Set([
    ...found.filter(isWrong).map((its) => its.wrong),
    ...once.wrong,
    ...passages.filter(isWrong).map((its) => its.wrong),
  ])
  if (as === undefined || wrong.size > 0) return notMade([...wrong])

  const given = asked.title?.trim() ?? ''
  const title = given === '' ? titleOf(as) : given
  const trial: TrialDocument = {
    ...{ title, as, ...fit },
    sounds: all.map(({ sound: { id, name }, preset }, index) => ({
      ...{ number: index + 1, id },
      ...(preset !== undefined && { preset }),
      name: preset === undefined ? name : `${name}: ${preset}`,
    })),
  }
  const order: Order<Made> = {
    name: `trial ${nameOfTitle(title, 'trial')}`,
    content: JSON.stringify(canonicalJson(asDocument(trial))),
    make: async ({ signal, onProgress }) => {
      const kept = await madeOf(trial, works)
      if (kept) return { kept, isNew: false }
      const { audio, heard, report } = await renderTrial(title, passages.filter(isFine), {
        ...{ workers, held, signal },
        onProgress: (done, mixed) =>
          onProgress(done, `${mixed} of ${counted(all.length, 'sound')} ready`),
      })
      signal.throwIfAborted()
      const document = asDocument({ ...trial, heard })
      const work = await works.keep({ kind: 'trial', title, document, report }, [audio])
      return { kept: { work, trial, heard }, isNew: true }
    },
  }
  const outcome = await making.order(order, run)
  return 'made' in outcome
    ? answered(outcome.made, asked, once)
    : stillMaking(nameOfTitle(title, 'trial'), outcome.howFar)
}

export const trySounds: HeadlessTool = {
  name: 'try_sounds',
  title: 'Hear sounds side by side',
  description: [
    'Plays up to six sounds through one and the same passage, one after another in one file, so that a person can choose by ear. Each begins with as many ticks as its number, and all are equally loud:',
    '{"sounds":["felt-piano","tine-piano","lib:abcdefghijkl"],"as":"chords"}',
    'The passage follows the role in "as", or the one of the first sound. A loop is played as it is, or fitted to "tempo" and "key" with a few parts under it. Give the file to the person with the names by number, and send what they say to keep_verdict: {"of":"trial-of-chords@1","liked":["2"],"reject":["3"]}.',
  ].join('\n'),
  input: {
    type: 'object',
    properties: {
      sounds: {
        type: 'array',
        items: { type: 'string' },
        ...{ minItems: 1, maxItems: MOST },
        description:
          'One to six, named as a part of a piece names its sound. A preset stands after its instrument: "felt-piano: Felt".',
      },
      as: {
        type: 'string',
        enum: [...ROLES],
        description: 'What they are heard as.',
      },
      tempo: {
        type: 'number',
        ...{ minimum: 20, maximum: 300 },
        description: 'For loops: beats per minute to fit them to.',
      },
      key: { type: 'string', description: 'For loops: the key to fit them to, such as "A minor".' },
      title: {
        type: 'string',
        description: 'What it is kept under. "Trial of chords" unless given.',
      },
    },
    required: ['sounds'],
    additionalProperties: false,
  },
  reach: 'open',
  run: (args, host, run) => tryOut(args as unknown as Asked, host, run),
}
