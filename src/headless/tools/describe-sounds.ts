// The tool that tells all that is known of a few things at once, whether they
// come with the package, lie in the library or were made here. A name can be
// that of several. One of them is told whole: the one that nothing else leads
// to, where there is such a one. The others are told in a line each, which
// begins with what it alone is asked for by.

import { type JsonObject } from '../../core/json'
import { isId } from '../../library/entry'
import { type LibraryEntry } from '../../library/types'
import { type CatalogueEntry, catalogueEntries, describeEntry, searchCatalogue } from '../catalogue'
import { entryOfPreset } from '../catalogue/entries'
import { packedPreset } from '../catalogue/packs'
import { editDistance, nearestNames, plainName } from '../names'
import { mixPresetNamed, placeOfChain } from '../piece/mix-presets'
import { idAndName, quoted, tailOf } from '../say'
import { type BankNames, bankNames, BETWEEN, writtenOf } from './bank-names'
import { bankTold } from './describe-bank'
import { entryTold } from './describe-entry'
import { draftTold, madeLine, madeTold } from './describe-made'
import { type ToolHost } from './host'
import { type FoundOwn, type ToolLibrary } from './library'
import { WELL } from './look'
import { notesOfMade } from './made-played'
import { saidWhole } from './memory-works'
import { compared, entryNamed, isFileName, isPlace, type NamedEntry, namesIn } from './named'
import { namesMeant } from './names-meant'
import { sentenceOf } from './own-named'
import { placeNamed } from './packs'
import { goesBySaid } from './profiles'
import { type Rejected } from './rejected'
import { namesLeft, rejectedIn } from './rejections-kept'
import { bankLine } from './say-bank'
import { entryLine, type ForPiece, pieceNamed } from './say-entry'
import { rejectedMark, toldOfRejected } from './say-rejected'
import { type Meant as Sound, ofWork, withoutItsName } from './sound-names'
import { type HeadlessTool, refused, type ToolAnswer, type ToolRun } from './tool'
import { type FoundWork, type ListedWork, readWorkName } from './works'

/** What a call sends. */
interface Asked {
  readonly sounds: readonly string[]
  readonly tempo?: number
  readonly key?: string
}

const MOST = 6
/** How many letters the settings of all that is asked for may take together. */
const LETTERS = 6000
/** How many others of one name are told, and how many of each sort that are like one that nothing has. */
const OTHERS = 4
const NEAREST = 3
/** A name is misspelled with one letter wrong in so many, and is another one with more. */
const WRONG_IN = 5

/** Something that a name means. */
interface Meant {
  readonly from: 'built-in' | 'made' | 'library'
  /** What it is asked for by, with `preset` beside it where it is one. */
  readonly id: string
  readonly preset?: string
  readonly kind: string
  /** What tells whether it was rejected. Absent for a draft, which nobody has heard. */
  readonly its?: Sound
  /** It in a line, which begins with what it is asked for by. */
  readonly line: string
  /** All that is known of it. */
  tell(): Promise<string> | string
}

/** What is the same for every name of a call. */
interface Call {
  readonly host: ToolHost
  readonly run: ToolRun
  readonly piece: ForPiece
  readonly bank: BankNames
  readonly rejected: Rejected
  /** How many things are asked for. */
  readonly count: number
  /** All that was made. */
  readonly made: () => Promise<readonly ListedWork[]>
}

// --- What a name means -----------------------------------------------------------------------

/** All that has a name, what is told whole first, or why nothing has it. */
async function meantBy(asked: string, call: Call): Promise<Meant[] | string> {
  const { host, bank, rejected } = call
  const { library, works } = host
  // "~/Bell" is a file of that name, and no bell.
  const name = isPlace(asked) ? '' : plainName(asked.replace(BETWEEN, ' '))
  const ofBank = (entry: CatalogueEntry): Meant => bankMeant(entry, call)
  const written = bank.written.get(name) ?? []
  const called = bank.called.get(name) ?? []
  const made = await works.open(asked)
  const isOut = (entry: LibraryEntry): boolean => rejected.by(entry) !== undefined
  const at = library && ownAt(asked, library)
  const own = at && 'entry' in at ? at : library && (await entryNamed(library, asked, isOut))
  const found = [
    ...written.map(ofBank),
    ...madeMeant(asked, made, call),
    ...ownMeant(own, call),
    ...called.filter((entry) => !written.includes(entry)).map(ofBank),
  ]
  if (found.length > 0) return found
  // The packs take a while to open, and have no version of an instrument that was made here.
  const instrument = at ?? library?.instruments?.named(asked)
  if (instrument && 'wrong' in instrument) return sentenceOf(instrument.wrong)
  const packed = name === '' ? undefined : await packedMeant(name, call)
  return packed ? [packed] : whyNothing(asked.trim(), made, call)
}

/** The version of an instrument that was made here, by the place of its file. The answers name that, and it lies in no folder that was named to the library. */
function ownAt(place: string, { instruments }: ToolLibrary): FoundOwn | undefined {
  const names = isPlace(place) ? namesIn(place) : []
  const [, version] = /^(.+)\.sfz$/i.exec(names.at(-1)?.trim() ?? '') ?? []
  if (!instruments || version === undefined) return undefined
  const isThere = compared(names.slice(0, -1)) === compared(namesIn(instruments.folder))
  return isThere ? instruments.named(version) : undefined
}

const lettersOf = ({ count }: Call): number => LETTERS / count

function bankMeant(entry: CatalogueEntry, call: Call): Meant {
  const { id, preset, kind } = entry
  const { workers } = call.host
  return {
    ...{ from: 'built-in', id, preset, kind, its: entry, line: bankLine(entry) },
    async tell() {
      const told = await describeEntry(id, preset, { kind, workers, signal: call.run.signal })
      return told ? bankTold(told, lettersOf(call)) : bankLine(entry)
    },
  }
}

/** A preset of a pack, which is in no list. A piece takes it by its id and by its name. */
async function packedMeant(asked: string, call: Call): Promise<Meant | undefined> {
  const { workers } = call.host
  const packed = await packedPreset(asked)
  const { id } = packed ?? {}
  const told = id && (await describeEntry(id, undefined, { workers, signal: call.run.signal }))
  if (!packed || !id || !told) return undefined
  const { kind } = told.entry
  const its = entryOfPreset(packed)
  const line = bankLine(told.entry)
  return { from: 'built-in', id, kind, its, line, tell: () => bankTold(told, lettersOf(call)) }
}

function madeMeant(asked: string, found: FoundWork, { count, made, host }: Call): Meant[] {
  const isAlone = count === 1
  if ('draft' in found) {
    const { draft } = found
    const line = madeLine(draft, undefined)
    const tell = (): string => draftTold(draft, isAlone)
    return [{ from: 'made', id: draft.name, kind: 'draft', line, tell }]
  }
  if (!('work' in found)) return []
  const { work } = found
  return [
    {
      ...{ from: 'made', id: work.name, kind: work.kind },
      its: ofWork(work, asked),
      line: madeLine(work, work.report.whole.seconds),
      tell: async () =>
        madeTold(work, {
          ...{ all: await made(), isAlone, goesBy: await goesBySaid(work, host) },
          notes: await notesOfMade(work, host),
        }),
    },
  ]
}

function ownMeant(
  own: NamedEntry | undefined,
  { host: { library, works }, piece, rejected }: Call,
): Meant[] {
  if (!library || !own || 'wrong' in own) return []
  const { entry, said } = own
  return [
    {
      ...{ from: 'library', id: entry.id, kind: entry.type },
      its: { id: entry.id, name: entry.name, entry },
      line: entryLine(library, entry, { piece }),
      async tell() {
        const isLeft = (id: string): boolean => rejected.by({ id }) === undefined
        const told = await entryTold(library, entry, piece, { isLeft, works })
        return said === undefined ? told : `${told}\n- ${said}`
      },
    },
  ]
}

/** Why a name leads nowhere, and what to do about it. */
async function whyNothing(
  asked: string,
  made: FoundWork,
  { host: { library, works }, bank, rejected }: Call,
): Promise<string> {
  // What was rejected is told to whoever names it, and is never near to anything.
  const nowhere =
    'wrong' in made
      ? { wrong: made.wrong, near: await namesLeft(made.near, works, rejected) }
      : { wrong: '', near: [] }
  if (asked === '') {
    return 'No name was given. Each is asked for by its id or its name, as find_sounds gives it.'
  }
  const { name, version } = readWorkName(asked)
  // What was made under that name has other versions.
  if (version !== undefined && !('wrong' in (await works.open(name)))) return saidWhole(nowhere)
  if (isId(asked)) {
    return `${asked} is the id of ${library ? 'nothing in the library' : 'a sound in a library, and there is none here'}.`
  }
  const place = library && (await placeNamed(library, asked))
  if (place && 'within' in place && (place.within.whole || place.within.path === '')) {
    return `${quoted(asked)} is a folder of the library. sound_folders with ${JSON.stringify({ in: asked })} tells what lies in it.`
  }
  if (isPlace(asked) || isFileName(asked)) {
    return `The library has no ${quoted(asked)}. measure_audio hears a file by its place, and add_sounds takes in the folder it lies in.`
  }
  const chain = mixPresetNamed(asked)
  if (chain) {
    return `${placeOfChain(chain)}. ${chain.about} It stands for ${JSON.stringify(chain.mix)}.`
  }
  // It is a name with a letter wrong, or else words for what a sound is to be.
  const query = { text: asked, limit: NEAREST }
  const found = await library?.search({ ...query, limit: Infinity })
  const own = (found?.hits ?? []).filter(({ entry }) => !rejected.by(entry)).slice(0, NEAREST)
  const spelled = new Map<string, string>(
    [...bank.spelled].flatMap(([name, entries]) => {
      const left = entries.find((entry) => !rejected.by(entry))
      return left ? [[name, writtenOf(left)]] : []
    }),
  )
  const misspelled = nearestNames(asked, [...spelled.keys(), ...nowhere.near]).filter((name) =>
    isMisspelled(asked, name),
  )
  const meant = await namesMeant(asked, [], works, rejected)
  const near = [
    ...misspelled.map((name) => spelled.get(name) ?? name),
    ...meant.filter((name) => !misspelled.includes(readWorkName(name).name)),
    ...own.flatMap(({ entry, meets }) => (meets < WELL ? [] : [idAndName(entry)])),
    ...searchCatalogue(catalogueEntries(), query, rejected.ofBank).hits.flatMap(
      ({ entry, meets }) => (meets < WELL ? [] : [writtenOf(entry)]),
    ),
  ]
  const wrong = version === undefined ? `There is nothing called ${quoted(asked)}.` : nowhere.wrong
  const nearest = near.length === 0 ? '' : ` Nearest: ${[...new Set(near)].join(', ')}.`
  return `${wrong}${nearest} find_sounds looks for something by what it is.`
}

const isMisspelled = (asked: string, name: string): boolean => {
  const plain = plainName(asked)
  return editDistance(plain, plainName(name)) <= Math.floor(plain.length / WRONG_IN)
}

// --- What is said ---------------------------------------------------------------------------------

/**
 * What a name led to, as what is told whole and what else has the name. An
 * effect and a sound effect can have one id, and nothing else tells the two
 * apart, so both are told.
 */
function parted(meant: readonly Meant[]): { whole: Meant[]; others: Meant[] } {
  const [first] = meant
  const isFirst = ({ id, preset }: Meant): boolean => id === first.id && preset === first.preset
  return { whole: meant.filter(isFirst), others: meant.filter((each) => !isFirst(each)) }
}

/** All that is known of something. That it was rejected comes right after what it is. */
async function wholeSaid(meant: Meant, { rejected, host }: Call): Promise<string> {
  const [head, ...lines] = (await meant.tell()).split('\n')
  const out = meant.its ? await toldOfRejected(meant.its, rejected, host) : []
  return [head, ...out.map((each) => `- ${each}`), ...lines].join('\n')
}

/** What else has a name, in a line each. */
function othersSaid(
  whole: readonly Meant[],
  others: readonly Meant[],
  rejected: Rejected,
): string[] {
  if (others.length === 0) return []
  // A part takes what was made here before what it would begin from.
  const isPlayed = ({ from, kind }: Meant): boolean => from === 'made' && kind === 'sound'
  const played = whole[0].kind === 'recipe' ? others.find(isPlayed) : undefined
  return [
    [
      'Others are called so as well:',
      ...others.slice(0, OTHERS).map(({ line, its }) => {
        // The line of a sound in the library has what its own label says already.
        const mark = its && !its.entry?.rejected ? rejectedMark(its, rejected) : ''
        return `- ${mark === '' ? line : `${line.replace(/\.$/, '')}.${mark}`}`
      }),
      ...tailOf(others.length - OTHERS),
      ...(played ? [`A part that has this name for its "sound" plays ${played.id}.`] : []),
    ].join('\n'),
  ]
}

async function describeSounds(
  { sounds, tempo, key }: Asked,
  host: ToolHost,
  run: ToolRun,
): Promise<ToolAnswer> {
  const piece = pieceNamed({ tempo, key })
  if (typeof piece === 'string') return refused(piece)
  await host.library?.refresh()
  const names = [...new Set(sounds)]
  let made: Promise<readonly ListedWork[]> | undefined
  const call: Call = {
    ...{ host, run, piece, bank: bankNames(), count: names.length },
    rejected: await rejectedIn(host),
    made: () => (made ??= host.works.all()),
  }
  const texts: string[] = []
  const found: JsonObject[] = []
  for (const asked of names) {
    const meant = await meantBy(await withoutItsName(asked), call)
    if (typeof meant === 'string') {
      texts.push(meant)
      continue
    }
    const { whole, others } = parted(meant)
    for (const each of whole) {
      texts.push(await wholeSaid(each, call))
      found.push(dataOf(asked, each))
    }
    texts.push(...othersSaid(whole, others, call.rejected))
  }
  const text = [...call.rejected.unread, ...texts].join('\n\n')
  return found.length === 0 ? refused(text) : { text, data: { sounds: found } }
}

const dataOf = (asked: string, { from, id, preset, kind }: Meant): JsonObject => ({
  ...{ asked, from, id, kind },
  ...(preset !== undefined && { preset }),
})

export const describeSoundsTool: HeadlessTool = {
  name: 'describe_sounds',
  title: 'Tell all about a sound',
  description: [
    "Tells all that is known of up to six things a piece is made with. Of an instrument or an effect: how it is written, its presets, and every setting with its range. Of a sound of the person's own: its tempo, key and note with who says so, on which beats its hits are, what a piece has to do to it, and where it lies. Of a sound effect: its recipe, to change it. Of something that was made here: its versions and its whole document, to go on from it.",
    '{"sounds":["felt-piano","tape: Hot glue"]}',
    'With the tempo and the key of the piece it tells how a loop comes to them, and how its hits lie against the beat:',
    '{"sounds":["lib:cmvz2k5dq7xa"],"tempo":100,"key":"E minor"}',
  ].join('\n'),
  input: {
    type: 'object',
    properties: {
      sounds: {
        type: 'array',
        items: { type: 'string' },
        ...{ minItems: 1, maxItems: MOST },
        description:
          'Each by its id or its name, as find_sounds and sound_folders give it. A preset stands after its device: "tape: Hot glue". Something that was made is harbour-at-six, which is its newest version, or harbour-at-six@2.',
      },
      tempo: {
        type: 'number',
        ...{ minimum: 20, maximum: 300 },
        description: 'Of the piece they are for, in BPM.',
      },
      key: { type: 'string', description: 'Of the piece they are for: "D minor", "F# dorian".' },
    },
    required: ['sounds'],
    additionalProperties: false,
  },
  reach: 'read',
  run: (args, host, run) => describeSounds(args as unknown as Asked, host, run),
}
