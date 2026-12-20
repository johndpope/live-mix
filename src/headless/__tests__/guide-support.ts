// Runs the examples of a page under skills/, and looks up what its text names.
//
// A block of code says what it is behind its first ```, and is then done with
// as an agent would do it:
//
//   json piece           what is sent as "piece" to make_music
//   json sound           what is sent as "sound" to make_sound
//   json change          what is sent as "change", to what was made last on the page
//   json find_sounds     all that is sent to the tool of that name, as with every tool
//   json bank            the bank of a game, whose sounds, pieces and files all have to be there
//   json script          what a game does, with the bank before it on the page
//   js                   the code of a page that plays what was baked before it
//   notes                a phrase in each line, in bars of four beats
//   sfz                  an instrument in the file of a sampler
//   sfz Mine/Bowls.sfz   the same at this place among the sounds of the person, so that
//                        what comes behind it on the page can play it by its name
//   sh                   what is typed, where all of it is `live-mix`
//
// A block that is not run says why, in one of the words of `NOT_RUN` at its
// end: `sh install`. Whatever else a block says is a mistake, and so is one
// that says nothing.
//
// What is made is right when nothing in it had to be mended and its report
// finds no problem. A piece or a rehearsal that is longer than `SHORT` is only
// checked, and what that has to say of the notes of a piece is wrong with it as
// well. A row that comes again, a loop that is fitted, a file that the library
// has too, a chain of the mix that is written out, the version of what a bank
// names or that a name stands for, the drums that end others and the length of a
// script are no mistakes, though the answer tells of them. The sounds of a
// person that the examples name are in guide-sounds.ts, and what is done with the
// bank of a game in guide-game.ts.

import { EventEmitter } from 'node:events'
import { readdirSync, readFileSync } from 'node:fs'
import { posix } from 'node:path'
import { PassThrough, Readable } from 'node:stream'
import { text as allOf } from 'node:stream/consumers'

import { type JsonObject, type JsonValue } from '../../core/json'
import { parseSfz } from '../../dsp/zones/sfz'
import { type GameBank, readBank } from '../../game'
import { dullNoise, RATE } from '../../library/__tests__/fixtures/made-audio'
import { readInstrumentFile } from '../../library/instrument-file'
import { type MadeInstrument, type NamedSound } from '../../library/instrument-host'
import { isOwnMark } from '../../library/instruments/own-file'
import { treated } from '../../library/instruments/treated'
import { type LibraryInstrument, type LibrarySound, type SoundStretch } from '../../library/types'
import { command } from '../../node/command'
import { catalogueEntries } from '../catalogue'
import { readScript } from '../game/script'
import { at, type Issue, issueLine } from '../issues'
import { readPhrase } from '../music'
import { listed } from '../names'
import { checkPiece } from '../piece'
import { outlinePiece, PROBLEMS, REMARKS, type Report, UNSEEN } from '../report'
import { quoted } from '../say'
import { soundFinder } from '../tools/finder'
import { type ToolHost } from '../tools/host'
import { type ToolLibrary } from '../tools/library'
import { HEADLESS_TOOLS } from '../tools/list'
import { bakeGameAudio } from '../tools/bake-game-audio'
import { makeMusic } from '../tools/make-music'
import { makeSound } from '../tools/make-sound'
import { rehearseGameAudio } from '../tools/rehearse-game-audio'
import { callTool, type HeadlessTool } from '../tools/tool'
import { heldGames, UNPACKED } from './game-support'
import { lackedBy, readWhole } from './guide-game'
import { SOUNDS, SOUNDS_FOLDER } from './guide-sounds'
import { ownInMemory } from './own-support'
import { filed, type Filed, type FiledInstrument, hostOf, libraryOf } from './tools-support'
import { workOf } from './works-cases'

/** The tools of the server of Splice that texts send an agent to. Nothing here can say what they do. */
const OF_SPLICE: readonly string[] = [
  ...['describe_a_sound', 'find_similar_sounds', 'find_compatible_sounds'],
  ...['download_asset', 'share_stack'],
]

/** Why a block is not run, by the word that says so. */
const NOT_RUN: Readonly<Record<string, string>> = {
  install: 'It changes the computer that it is typed at, and gets something from the network.',
}

/** A longer piece is only checked, and so is what a game does for longer. In seconds. */
const SHORT = 30

const TOOLS: ReadonlyMap<string, HeadlessTool> = new Map(
  HEADLESS_TOOLS.map((tool) => [tool.name, tool]),
)

const skills = new URL('../../../skills/', import.meta.url)

/** The pages that are written, each with its path from skills/. */
export function writtenPages(): (readonly [path: string, text: string])[] {
  const paths = readdirSync(skills, { recursive: true, encoding: 'utf8' })
  return paths
    .filter((path) => path.endsWith('.md'))
    .sort()
    .map((path) => [path, readFileSync(new URL(path, skills), 'utf8')] as const)
}

// --- What is in a page --------------------------------------------------------------------

/** A block of code. */
interface Block {
  /** What it says it is: `json piece`. */
  readonly says: string
  readonly text: string
  /** The line of the page that it begins on. */
  readonly line: number
}

/** The blocks of a page, the one that is never closed, and the text beside them. */
function taken(page: string): { blocks: Block[]; open?: Block; beside: string } {
  const blocks: Block[] = []
  const beside: string[] = []
  let open: (Block & { readonly mark: string }) | undefined
  for (const [index, line] of page.split('\n').entries()) {
    if (line.trim() === open?.mark) {
      blocks.push(open)
      open = undefined
    } else if (open) {
      open = { ...open, text: `${open.text}${line}\n` }
    } else {
      const [, mark, says = ''] = /^\s*(`{3,}|~{3,})(.*)$/.exec(line) ?? []
      if (mark === undefined) beside.push(line)
      else open = { mark, says: says.trim(), text: '', line: index + 1 }
    }
  }
  return { blocks, open, beside: beside.join('\n') }
}

/** The names that a text has: tools anywhere, and all else between ` marks, where it stands alone or in quotes. */
const namesBeside = (text: string): string[] => [
  ...(text.match(/[a-z]+(?:_[a-z]+)+/g) ?? []),
  ...[...text.matchAll(/`([^`]+)`/g)].flatMap(
    ([, code]) =>
      code.match(/(?<=^|")[a-z][a-z0-9]*(?:-[a-z0-9]+)+(?=(?:@[a-z0-9-]+)?(?:$|"))/g) ?? [],
  ),
]

/** All that looks like a name in a text that has been found to be right. */
const namesIn = (text: string): string[] => text.match(/[a-z][a-z0-9]*(?:[-_][a-z0-9]+)+/g) ?? []

// --- Doing what it says ------------------------------------------------------------------------

let files: ReadonlyMap<string, Filed> | undefined

/** The sounds of the person by their places, heard once for all pages. */
function theirs(): ReadonlyMap<string, Filed> {
  files ??= new Map(
    Object.entries(SOUNDS).map(([path, make]) => [
      `${SOUNDS_FOLDER}/${path}`,
      filed(path, { channels: [make()], sampleRate: RATE }),
    ]),
  )
  return files
}

const fileAt = (place: string): Promise<Filed> => {
  const file = theirs().get(place)
  return file ? Promise.resolve(file) : Promise.reject(new Error(`there is no file ${place}`))
}

/** A part of a recording, as if it were a file of its own. */
function partOf({ found, audio }: Filed, stretch: SoundStretch): Filed {
  const { from, to } = stretch
  const cut = audio?.channels.map((samples) => samples.slice(from, to)) ?? []
  const channels = treated(cut, RATE, stretch)
  const path = found.place.path.replace(/(?=\.\w+$)/, ` from ${from}`)
  return filed(path, { channels, sampleRate: RATE })
}

/** Where everything comes to lie that is fetched from a link. */
const FETCHED = '~/Live Mix/Fetched sounds'
/** What any link leads to, under the name that it is fetched by. */
const rain = (name: string): Filed =>
  filed(`${name}.wav`, { channels: [dullNoise(4)], sampleRate: RATE })

/** What is wrong with an example. Nothing, where it did what it says. */
type Wrong = string | undefined

const NOTHING_FOUND = /^Nothing (?:is really that|that comes with)/m
const MENDED = /^filled in or mended:\n((?:- .*\n)+)/m
/** What is told of how something is played, and is as it should be. */
const TOLD =
  /: (?:as .+? has it, )?\d+ bars?(?: of .+?)? repeats? to fill |^- what is shorter than its section repeats to fill it, | is a loop: | is laid on the beat by | is in the library, as |mix\.preset: the chain "[^"]+" is on, |: "[^"]+" is .+@\d+$|seconds: is missing, so it is \d|^As its file says, /
/** What is numbered to be put right. That an example has the notes of an example is as it should be. */
const TO_PUT_RIGHT = /^\d+\. (?!.*? the notes of the example in music_guide ")/m
const DRAFT = /^It is kept as (\S+),/m
/** What is told of a piece that is only checked, where two of its notes rub. */
const RUBS = 'It can be made, but not all of its notes go together.'
/** The tools that make something, and say what is wrong with it. */
const MAKERS: readonly HeadlessTool[] = [makeMusic, makeSound, rehearseGameAudio, bakeGameAudio]

const saidOf = (issues: readonly Issue[]): Wrong => {
  const lines = issues.map(issueLine).filter((line) => !TOLD.test(line))
  return lines.length === 0 ? undefined : lines.join('\n')
}

const asObject = (text: string): JsonObject => JSON.parse(text) as JsonObject

/** The last second that a script names. */
const lastOf = (script: JsonValue | undefined): number =>
  Math.max(
    0,
    ...((script ?? []) as JsonObject[])
      .flatMap(({ at, until }) => [at, until])
      .filter((second) => typeof second === 'number'),
  )

/** What the file of an instrument says that nobody here understands. */
function unreadIn(sfz: string): Wrong {
  const { warnings, unsupported } = parseSfz(sfz)
  const unread = unsupported
    .filter(({ name }) => !isOwnMark(name))
    .map(({ name }) => `${name} is read by nothing here`)
  return [...warnings, ...unread].join('\n') || undefined
}

/** The words of a line as a shell takes them. */
const typedIn = (line: string): string[] =>
  (line.match(/(?:[^\s"']|"[^"]*"|'[^']*')+/g) ?? []).map((word) =>
    word.replace(/"([^"]*)"|'([^']*)'/g, '$1$2'),
  )

/** Runs the examples of one page, one after another: what one of them makes, the next can change. */
class Desk {
  /** What was made, by the names it has. */
  readonly names = new Set<string>()
  /** The folders of sounds on the person's computer. */
  private readonly disk: Record<string, (Filed | FiledInstrument)[]> = {
    [SOUNDS_FOLDER]: [...theirs().values()],
  }
  private readonly library: ToolLibrary = {
    ...libraryOf(this.disk),
    instruments: ownInMemory((text, called) => this.own(text, called)),
  }
  private readonly baked = heldGames(UNPACKED)
  private readonly host: ToolHost = hostOf({
    library: this.library,
    games: this.baked.games,
    openFile: async (place) => {
      const { audio } = await fileAt(place)
      return audio ?? { channels: [], sampleRate: RATE }
    },
    hearFile: async (place) => (await fileAt(place)).found,
    fetchSounds: ({ name, library }) => {
      this.disk[FETCHED] = [rain(name)]
      const file = library ? undefined : `${FETCHED}/${name}.wav`
      return Promise.resolve({ folder: FETCHED, file, bytes: 700_000, left: [] })
    },
  })
  private last: { readonly tool: HeadlessTool; readonly name: string } | undefined
  private bank: GameBank | undefined

  async run({ says, text }: Block): Promise<Wrong> {
    const why = NOT_RUN[says.split(' ').at(-1) ?? '']
    if (why !== undefined) return undefined
    const [, named = ''] = /^json (\w+)$/.exec(says) ?? []
    const tool = TOOLS.get(named)
    if (tool) return this.call(tool, asObject(text))
    const [, path] = /^sfz (\S.*\.sfz)$/.exec(says) ?? []
    if (path !== undefined) return unreadIn(text) ?? this.lay(path, text)
    switch (says) {
      case 'json piece':
        return this.call(makeMusic, { piece: asObject(text) })
      case 'json sound':
        return this.call(makeSound, { sound: asObject(text) })
      case 'json change':
        return this.change(asObject(text))
      case 'json bank': {
        const { bank, issues } = await readWhole(asObject(text), this.host)
        this.bank = bank
        return saidOf(issues)
      }
      case 'json script': {
        if (!this.bank) return 'is a script, and no bank is before it on this page'
        return saidOf(readScript({ script: JSON.parse(text) as JsonValue }, this.bank).issues)
      }
      case 'notes':
        return saidOf(
          text
            .trimEnd()
            .split('\n')
            .flatMap((line, index) => at(`line ${index + 1}`, readPhrase(line, 4).issues)),
        )
      case 'sfz':
        return unreadIn(text)
      case 'js':
        return (await lackedBy(text, this.baked.files)).join('\n') || undefined
      case 'sh':
        return this.type(text)
      default:
        return `does not say what it is: json piece, json sound, json change, json bank, json script, notes, sfz, js, sh, or json with the name of a tool. One that is not run says why at its end, with ${listed(Object.keys(NOT_RUN), 'or')}`
    }
  }

  /** Lays the file of an instrument among the sounds of the person, and reads it as a scan does. */
  private async lay(path: string, text: string): Promise<Wrong> {
    const made = await this.read(text, posix.basename(path, '.sfz'), posix.dirname(path))
    if (!('zones' in made)) return 'refused' in made ? made.refused : made.without
    await this.put({ path, instrument: made })
    // What there is to say of it would be wrong with it.
    return made.notes.filter((note) => !TOLD.test(note)).join('\n') || undefined
  }

  /** Takes in an instrument that a tool made out of recordings, by the text of its file. */
  private async own(text: string, called: string): Promise<LibraryInstrument> {
    const made = await this.read(text, called)
    if (!('zones' in made)) throw new Error(`the file of ${called} cannot be read`)
    await this.put({ path: `${called}.sfz`, instrument: made })
    return made
  }

  /** What the text of an instrument comes to, whose file lies in a folder of the person. */
  private read(text: string, called: string, folder = '.'): Promise<MadeInstrument> {
    const sound = async (
      { id, beside = '' }: NamedSound,
      stretch?: SoundStretch,
    ): Promise<LibrarySound | undefined> => {
      const whole =
        id === undefined
          ? theirs().get(posix.join(SOUNDS_FOLDER, folder, beside))
          : [...theirs().values()].find(({ found }) => found.id === id)
      const file = whole && stretch ? partOf(whole, stretch) : whole
      if (!file) return undefined
      if (stretch) await this.put(file)
      const known = this.library.get(file.found.id)
      return known?.type === 'sound' ? known : undefined
    }
    const host = { sound, include: () => Promise.resolve(undefined) }
    return readInstrumentFile(text, 'sfz', host, called)
  }

  private async put(file: Filed | FiledInstrument): Promise<void> {
    this.disk[SOUNDS_FOLDER].push(file)
    await this.library.add(SOUNDS_FOLDER)
  }

  /** Whether a call is for a whole new piece, or for what a game does, that would take too long to make. */
  private async isLong(
    tool: HeadlessTool,
    { piece: written, script, seconds }: JsonObject,
  ): Promise<boolean> {
    if (tool === rehearseGameAudio)
      return ((seconds as number | undefined) ?? lastOf(script)) > SHORT
    if (tool !== makeMusic || written === undefined) return false
    const { piece } = await checkPiece(written, { finder: soundFinder(this.host) })
    return piece !== null && outlinePiece(piece).seconds > SHORT
  }

  private change(change: JsonObject): Promise<Wrong> | string {
    if (!this.last) return 'is a change, and nothing was made before it on this page'
    const { tool, name } = this.last
    return this.call(tool, { from: name, change, ...(name.endsWith('@draft') && { check: true }) })
  }

  private async call(tool: HeadlessTool, sent: JsonObject): Promise<Wrong> {
    const isLong = await this.isLong(tool, sent)
    const order = isLong ? { ...sent, check: true } : sent
    const { text, data, failed } = await callTool(tool, order, this.host)
    if (failed || NOTHING_FOUND.test(text) || text.startsWith(RUBS)) return text
    const [, all = ''] = MENDED.exec(text) ?? []
    const mended = all.split('\n').filter((line) => line !== '' && !TOLD.test(line))
    if (mended.length > 0) return `had to be mended:\n${mended.join('\n')}`
    if (!MAKERS.includes(tool)) return undefined
    if (TO_PUT_RIGHT.test(text)) return text
    if (tool === bakeGameAudio) return undefined
    const { name = DRAFT.exec(text)?.[1] ?? '', report } = (data ?? {}) as {
      readonly name?: string
      readonly report?: Report
    }
    this.last = { tool, name }
    this.names.add(name.replace(/@.*/, ''))
    if (tool === rehearseGameAudio && sent.bank) this.bank = readBank(sent.bank).value ?? undefined
    // Whoever follows the page has made it, and names it in the bank of a game.
    if (tool === makeMusic && isLong) await this.keep(name)
    return report && report.problems.length > 0 ? text : undefined
  }

  /** Keeps what was only checked as if it had been made, with no sound to it. */
  private async keep(draft: string): Promise<void> {
    const found = await this.host.works.open(draft)
    if (!('draft' in found)) return
    const { title, document } = found.draft
    await this.host.works.keep({ ...workOf(title), document }, [])
  }

  private async type(text: string): Promise<Wrong> {
    for (const line of text.trimEnd().split('\n')) {
      const [program, ...args] = typedIn(line)
      if (program !== 'live-mix') {
        return `${quoted(line)} is not run here, so the block says why at its end, as in "sh install"`
      }
      const [stdout, stderr] = [new PassThrough(), new PassThrough()]
      const code = await command({
        ...{ args, stdin: Readable.from([]), stdout, stderr, signals: new EventEmitter() },
        tools: [...TOOLS.values()],
        host: () => Promise.resolve({ ...this.host, close: () => Promise.resolve() }),
      })
      const said = (await Promise.all([stdout.end(), stderr.end()].map(allOf))).join('')
      if (code !== 0 || NOTHING_FOUND.test(said)) return said
    }
    return undefined
  }
}

/**
 * All that is wrong with a page: each example that does not do what it says,
 * with the line it begins on, and each name of a tool, a sound or a page that
 * is none. Of a page that goes on from another the examples find what those of
 * the page `before` have made.
 */
export async function problemsIn(page: string, before = ''): Promise<string[]> {
  const { blocks, open, beside } = taken(page)
  if (open) return [`line ${open.line}: the block of code that begins here is never closed`]
  const desk = new Desk()
  // What is wrong with one of these is told where its own page is run.
  for (const block of taken(before).blocks) await desk.run(block).catch(() => undefined)
  const problems: string[] = []
  for (const block of blocks) {
    const wrong = await desk.run(block).catch((error: unknown) => String(error))
    if (wrong !== undefined) problems.push(`line ${block.line}, "${block.says}": ${wrong}`)
  }
  const known = new Set([
    ...['live-mix', ...OF_SPLICE, ...desk.names],
    ...Object.keys({ ...PROBLEMS, ...REMARKS, ...UNSEEN }),
    ...catalogueEntries().map(({ id }) => id),
    ...namesIn(JSON.stringify([...TOOLS.values()])),
    ...writtenPages().flatMap(([path]) => namesIn(path)),
    ...blocks.flatMap(({ text }) => namesIn(text)),
  ])
  const strange = [...new Set(namesBeside(beside))].filter((name) => !known.has(name))
  return [
    ...problems,
    ...strange.map((name) => `\`${name}\` is no tool, no sound and no page, and no example has it`),
  ]
}
