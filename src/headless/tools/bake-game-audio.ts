// The tool that makes the sound of a game into files. A bank goes in, whole or
// by the name of a rehearsal of it, and a folder comes out that the game ships
// as it is. It is the same folder each time, so a bake makes only what was
// changed since the one before it. A game can have hundreds of lines, each of
// them a file that is read whole, so all that a bank names is read by the bake,
// which goes on while calls come and go, and by none of them.

import { canonicalJson, type JsonObject } from '../../core/json'
import { readBank } from '../../game/bank'
import { type GameBank } from '../../game/types'
import { bake, type Bake, foresee } from '../game/bake'
import { type Clashes, clashesToMend } from '../game/clashes'
import { withFolderSaid } from '../game/line'
import { type Games } from '../game/games'
import { type MusicStrength } from '../game/gaps'
import { type GameFormat } from '../game/pack'
import { BakeRecord, BANK_FILE, RECORD_FILE } from '../game/record'
import { type Thing } from '../game/thing'
import { thingsOf } from '../game/things'
import { toMend } from '../game/to-mend'
import { pinned } from '../game/versions'
import { type Issue, stops } from '../issues'
import { plainName } from '../names'
import { messageOf } from '../say'
import { changeNotMade } from './drafts'
import { type ToolHost } from './host'
import { mendedLines, onceEach, wrongLines } from './issue-lines'
import { type HowFar, type Order, whileMade } from './making'
import { nameInTurn, saidWhole } from './memory-works'
import { playedInBank } from './played'
import { bakeData, bakeText, foreseenData, foreseenText, type Found } from './say-bake'
import { baseOf, playText } from './say-game-code'
import { playedAnyway } from './say-rejected'
import { asCall } from './say-work'
import { type CallRun, type HeadlessTool, refused, type ToolAnswer } from './tool'
import { type Draft, type KeptWork, MAKERS, nameOfTitle, readWorkName } from './works'

/** What a game and its rehearsals are kept as. */
const KIND = 'rehearsal'

interface Asked {
  readonly bank?: JsonObject
  readonly from?: string
  readonly format?: GameFormat
  readonly folder?: string
  readonly tidy?: boolean
  readonly check?: boolean
  readonly stop?: boolean
}

/** What a bake comes to, with what was found before it, or all the mistakes of a bank that nothing is made of. */
type Baked =
  | { readonly mistakes: readonly Issue[] }
  | (Found & {
      readonly baked: Bake | { readonly wrong: string }
      /** What is said of all in it that was rejected. */
      readonly anyway: readonly string[]
    })

async function bakeNamed(
  { bank, from, format, folder: lines, tidy = false, check = false, stop = false }: Asked,
  host: ToolHost,
  run: CallRun,
): Promise<ToolAnswer> {
  const { games, making } = host
  if (!games) {
    return refused(
      'Nothing is written to a disk here, so no game could ship what is baked. It is baked where live-mix runs on a computer: from a terminal, or as a server of tools.',
    )
  }
  if (bank && from !== undefined) {
    return refused('"bank" is a whole one, and "from" is the name of one. Send one of the two.')
  }
  if (from === undefined) {
    if (stop) return refused('"stop" needs "from": the name of what is being baked.')
    if (!bank) return refused('Send "bank", or in "from" the name of a rehearsal that has one.')
  }
  const asked = from === undefined ? undefined : readWorkName(from, KIND)
  if (asked && stop) return stopped(asked.name, making)
  // A name with no version is the newest one, and that is the one being baked. With
  // more than the name it is asked for in another way than it may be made in.
  const isMore = format !== undefined || lines !== undefined || tidy || check
  if (asked && asked.version === undefined && !isMore) {
    const outcome = await making.join<Baked>(whileBaked(asked.name), run)
    if (outcome) return answered(asked.name, outcome)
  }
  const isNewest = asked !== undefined && asked.version === undefined
  // The bank of the rehearsal that is being made is not there yet, and that is the one that is meant.
  const first = isNewest ? await rehearsedFirst(asked.name, host) : undefined
  if (first !== undefined) return refused(first)

  const named: Named = from === undefined ? { bank } : await bankCalled(from, host.works, games)
  if ('wrong' in named) {
    const isBaking = isNewest && making.isGoingOn(whileBaked(asked.name))
    return refused(isBaking ? beingBaked(asked.name) : named.wrong)
  }
  // A rehearsal says where it had its lines from.
  const folder = lines ?? named.folder
  const { value, issues } = readBank(named.bank)
  const { title = '' } = value ?? {}
  const untitled: Issue = {
    ...{ kind: 'wrong', path: 'title' },
    message: 'is missing, and the folder of the game is called by it, such as "Harbour town"',
  }
  const before = [
    ...(run.mended ?? []),
    ...(value && title === '' ? [untitled] : []),
    ...withFolderSaid(issues),
  ]
  if (!value) return notBaked(onceEach(before))
  if (title === '') {
    const { issues: inThings } = await thingsOf(value, host, { folder, signal: run.signal })
    return notBaked(onceEach([...before, ...inThings]))
  }

  const name = await nameFor(title, games)
  /** What is wrong with the notes of its music. What the last bake found is read from its folder. */
  const clashesIn = async (things: readonly Thing[], signal?: AbortSignal): Promise<Clashes> => {
    const record = await BakeRecord.open(games.folder(name))
    return clashesToMend(value, things, host, {
      signal,
      before: (path) => ('wrong' in record ? undefined : record.get(path)?.wrong),
    })
  }
  if (check) {
    if (making.isGoingOn(whileBaked(name))) return refused(beingBaked(name))
    const { things, missing, ...found } = await thingsOf(value, host, {
      ...{ folder, signal: run.signal },
    })
    const all = onceEach([...before, ...found.issues])
    if (stops(all)) return notBaked(all)
    const seen = await foresee(games.folder(name), { things, format }, host, run.signal)
    if ('wrong' in seen) return refused(`Nothing was baked. ${seen.wrong}`)
    // Where a dial leaves a hole is only heard once the music is made.
    const { clashes } = await clashesIn(things, run.signal)
    const mends = await toMend(value, things, { clashes })
    const about = { issues: all, missing, source: named.source, toMend: mends }
    return { text: foreseenText(name, seen, about), data: foreseenData(name, seen, about) }
  }
  // What was baked without a word on what goes is not what is asked for with one.
  const its = {
    ...{ bank: named.bank ?? {}, format: format ?? null, folder: folder ?? null },
    ...(tidy && { tidy }),
  }
  const order: Order<Baked> = {
    name: whileBaked(name),
    content: JSON.stringify(canonicalJson(its)),
    make: async (how) => {
      how.onProgress(0, 'what it names is being read')
      const { things, missing, ...found } = await thingsOf(value, host, {
        ...{ folder, signal: how.signal },
      })
      const all = onceEach([...before, ...found.issues])
      if (stops(all)) return { mistakes: all }
      // What was rejected goes by what finds it again, and a bank can have that by its name alone.
      const anyway = await playedAnyway(playedInBank(pinned(value, things)), host)
      const its = games.folder(name)
      const explain = (shipped: GameBank): string => playText(baseOf(its.path, name), shipped)
      const wrong = async () => (await clashesIn(things, how.signal)).found
      const toBake = { bank: value, things, format, tidy, explain, wrong }
      const baked = await bake(its, toBake, host, how)
      // That is kept by now, so no instrument is struck a second time.
      const { clashes } = await clashesIn(things, how.signal)
      const mends = await toMend(value, things, { strengths: strengthsIn(baked), clashes })
      return { baked, issues: all, missing, anyway, source: named.source, toMend: mends }
    },
  }
  if (making.has(order.name) && !making.hasOrder(order)) {
    if (making.isGoingOn(order.name)) return refused(beingBaked(name))
    // What came of the bank before this one is not asked for any more: from now on its name is that of this one.
    making.stop(order.name)
  }
  return answered(name, await making.order(order, run))
}

/** How strong the music of a bake is, by its name. Music that stood there already is told of as well. */
const strengthsIn = (baked: Bake | { readonly wrong: string }): Map<string, MusicStrength> =>
  new Map(
    ('wrong' in baked ? [] : baked.things).flatMap(({ thing, kept: { strength } }) =>
      thing.kind === 'music' && strength ? [[thing.names[0], strength]] : [],
    ),
  )

/** What a game is called while it is baked. Its rehearsal is something else. */
const whileBaked = (name: string): string => `game ${name}`

/**
 * What is to be done about a rehearsal that is being made, before its bank is
 * baked. Undefined where none is. The second thing of a title has a number in
 * its name, and is made under the title alone.
 */
async function rehearsedFirst(
  asked: string,
  { works, making }: ToolHost,
): Promise<string | undefined> {
  const found = await works.open(asked)
  const own = 'work' in found ? found.work : 'draft' in found ? found.draft : undefined
  const title = own?.kind === KIND ? own.title : asked
  const its = whileMade(nameOfTitle(title, KIND), KIND)
  if (!making.isGoingOn(its)) return undefined
  const kept = making.keptOf(its) ?? asked
  const before = await works.newest({ kind: KIND, title })
  return [
    `${readWorkName(kept).name} is being made. Wait for it with rehearse_game_audio and ${asCall({ from: kept })}, and then bake.`,
    ...(before
      ? [`The version before it can be baked now: ${asCall({ from: before.name })}.`]
      : []),
  ].join(' ')
}

async function stopped(name: string, making: ToolHost['making']): Promise<ToolAnswer> {
  const its = whileBaked(name)
  // It can have come to its end since the last call waited for it.
  if (await making.madeAs<Baked>(its)) {
    return {
      text: `The baking of ${name} is over already, so there is nothing to stop. ${asCall({ from: name })} answers with what came of it.`,
    }
  }
  const failed = making.failedAs(its)
  const how = failed ? `had failed already: ${messageOf(failed.why)}\n` : 'was ended. '
  return making.stop(its)
    ? { text: `The baking of ${name} ${how}The next one goes on from there.` }
    : refused(`Nothing is being baked under the name ${name}.`)
}

const beingBaked = (name: string): string =>
  `${name} is being baked. Wait for it with ${asCall({ from: name })}, and then bake again: both would write into one folder.`

/** So many names past the first that is free are looked under for the folder that a title has already. */
const PAST_FREE = 4

/**
 * The folder of a title: the one that it was baked into before, or else the
 * first of its names under which no other game was. The bank that is there is
 * gone once one is baked over it, so here two titles that only come to the same
 * name are two. One title that is spelled in another way stays one. Whoever ships
 * a game can take its folder away, and the name that is free then is not that of
 * the game which has the next one.
 */
async function nameFor(title: string, games: Games): Promise<string> {
  let free: string | undefined
  let left = PAST_FREE
  for (let turn = 1; free === undefined || left > 0; turn += 1) {
    const name = nameInTurn({ kind: KIND, title }, turn)
    const record = await BakeRecord.open(games.folder(name))
    // What no bake wrote is told of by the bake.
    const other = 'wrong' in record ? undefined : record.shipped?.title
    if (other !== undefined && isOneTitle(other, title)) return name
    if (free !== undefined) left -= 1
    else if (other === undefined) free = name
  }
  return free
}

/** Titles with no letter in them are one only as they stand. */
const isOneTitle = (one: string, other: string): boolean =>
  one === other || (plainName(one) !== '' && plainName(one) === plainName(other))

/** The bank that is meant, with the folder of its lines and what it is kept as, or why there is none. */
type Named =
  | { readonly bank?: JsonObject; readonly folder?: string; readonly source?: Found['source'] }
  | { readonly wrong: string }

/** The bank in what was kept under a name: a rehearsal, or one that was not made yet. */
async function bankCalled(from: string, works: ToolHost['works'], games: Games): Promise<Named> {
  const found = await works.open(from)
  const kept: KeptWork | Draft | undefined =
    'work' in found ? found.work : 'draft' in found ? found.draft : undefined
  // A piece can have the title of the game, and then the name alone is that of both.
  const isNamed = kept?.kind === KIND || readWorkName(from, KIND).version !== undefined
  const its = isNamed ? kept : ((await works.newest({ kind: KIND, title: from })) ?? kept)
  if (its?.kind === KIND) {
    const { title, document } = its
    const { bank, folder } = document
    const unmade = 'report' in its ? await changeNotMade(its, works) : undefined
    return {
      bank: { title, ...(bank as JsonObject) },
      ...(typeof folder === 'string' && { folder }),
      source: { name: its.name, unmade: unmade?.name },
    }
  }
  if (its) {
    const [, what] = MAKERS[its.kind]
    return {
      wrong: `${its.name} is ${what}, and a bank is baked. Send "bank" with it in there, under "music", "stings" or "sounds".`,
    }
  }
  if (!('wrong' in found)) return { wrong: `There is no bank under ${from}.` }
  const { name, version } = readWorkName(from, KIND)
  const said = version === undefined ? await saidOfFolder(name, games) : undefined
  return { wrong: said ?? saidWhole(found) }
}

/** What there is to say of the folder of a game whose bank was sent whole, or undefined where nothing was baked into it. */
async function saidOfFolder(name: string, games: Games): Promise<string | undefined> {
  const folder = games.folder(name)
  const { path } = folder
  const there = await folder.files()
  const sent = 'The bank it was made from was sent whole, and only a rehearsal keeps one.'
  if (there.includes(BANK_FILE)) {
    return `${name} is baked, and what came of it is ${path}/${BANK_FILE}. ${sent} Send "bank" again to bake it with something changed.`
  }
  if (!there.includes(RECORD_FILE)) return undefined
  // Another program can still be at it.
  const held = await folder.hold()
  if ('wrong' in held) return held.wrong
  await held.release()
  return `The bake of ${name} was ended before it was done, and what was made by then is in ${path}. ${sent} Send "bank" again, and only the rest is made.`
}

// --- Answers ------------------------------------------------------------------------------

function notBaked(issues: readonly Issue[]): ToolAnswer {
  const wrong = issues.filter(({ kind }) => kind === 'wrong')
  return refused(
    [
      `Nothing was baked: ${wrong.length === 1 ? 'one thing is' : `${wrong.length} things are`} wrong.`,
      ...wrongLines(issues),
      '',
      ...mendedLines(issues),
      'Put that right in the bank, and bake it again.',
    ].join('\n'),
  )
}

function answered(
  name: string,
  outcome: { readonly made: Baked } | { readonly howFar: HowFar },
): ToolAnswer {
  if ('howFar' in outcome) {
    const { done, said } = outcome.howFar
    return {
      text: [
        `${name} is being baked: ${Math.floor(done * 100)}% is done, ${said}.`,
        // A name alone would leave out what else was sent, and leads to no bank once the server was ended.
        `Send the same call again: that waits for the rest, and answers with what came of it. ${asCall({ from: name, stop: true })} ends it.`,
      ].join('\n'),
      data: { baking: name, done },
    }
  }
  const { made } = outcome
  if ('mistakes' in made) return notBaked(made.mistakes)
  const { baked, anyway, ...found } = made
  if ('wrong' in baked) return refused(`Nothing was baked. ${baked.wrong}`)
  const text = bakeText(name, baked, found)
  return {
    text: anyway.length === 0 ? text : [...anyway, '', text].join('\n'),
    data: bakeData(name, baked, found),
  }
}

// --- The tool --------------------------------------------------------------------------------

export const bakeGameAudio: HeadlessTool = {
  name: 'bake_game_audio',
  title: 'Bake the sound of a game',
  description: [
    'Makes the files that a game ships out of its bank, and writes bank.json beside them, from which the game plays by name. Bake what was rehearsed, or send a whole bank:',
    '{"from":"harbour-town@2"}',
    '{"bank":{"title":"Harbour town","sounds":{"step":{"sound":"footstep-gravel","variations":6}}}}',
    'Each title has a folder. A bake makes again only what was changed, and writes over no file that it did not make. The answer says how much a player fetches, what stands out, whose recordings are in it, and how a page plays it.',
  ].join('\n'),
  input: {
    type: 'object',
    properties: {
      bank: {
        type: 'object',
        description: 'A whole bank. Its title names the folder.',
      },
      from: {
        type: 'string',
        description:
          'A rehearsal by its name: harbour-town@2, or harbour-town for the newest. Or a bake that is still going on, to wait for it.',
      },
      format: {
        type: 'string',
        enum: ['opus', 'mp3', 'wav'],
        description:
          'What all but short effects is written as, which are always WAV. Opus unless given.',
      },
      folder: {
        type: 'string',
        description: 'Where the files of the lines are counted from, as /home/ada/voices.',
      },
      tidy: {
        type: 'boolean',
        description:
          'true takes away the files of earlier bakes that this bank does not name, once it is baked.',
      },
      check: {
        type: 'boolean',
        description:
          'true says what is wrong, what would be made and what stands. Nothing is made or written.',
      },
      stop: { type: 'boolean', description: 'Ends the bake of the one in "from".' },
    },
    additionalProperties: false,
  },
  reach: 'open',
  // What the last bake made under a title is gone once another is written over it.
  deletes: true,
  run: (args, host, run) => bakeNamed(args, host, run),
}
