// The file of an instrument that is made here: an sfz file, which a person can
// read and change. Each recording is named by its id in the library with its
// name behind it, so nothing is copied and it may lie anywhere.
//
// What a recording was put right by and what was asked for beside that are not
// the same words, so that they can be changed one without the other and asked
// for again. The format adds them up. Of a note, `amplitude` and `tune` put it
// right, and `volume` and `transpose` were asked for. A drum has no tuning that
// it was put right by, so what was asked for of it is `transpose` with the half
// steps that are whole, which is all that other programs read there, and `tune`
// with the rest.

import { formatNumber, parseKey } from '../../dsp/zones/report'
import { noteName } from '../entry'
import { type OwnFacts } from '../types'
import { cleaned, plain } from '../words'
import {
  isKit,
  layersOf,
  type Loop,
  type OwnInstrument,
  type OwnKey,
  type Stops,
  type Take,
} from './own'

/** Says that levels, tuning and names are meant as they stand here, and are not to be worked out anew. */
export const AS_WRITTEN = 'hint_as_written'
/** What does not have that anywhere is a file of somebody else, and is not looked into for more. */
const MARKED = new RegExp(AS_WRITTEN, 'i')
/** Says of a recording that the notes before it still sound in it. */
const RUNG = 'hint_rung'
/** Says of one or of all that they are played to their end, however long their key is held. */
const NO_LOOP = 'loop_mode=no_loop'
/** The modes in which the format has a recording played once, and those in which it goes round. Points alone do neither. */
const PLAYED_ONCE: ReadonlySet<string> = new Set(['no_loop', 'one_shot'])
const GOES_ROUND: ReadonlySet<string> = new Set(['loop_continuous', 'loop_sustain'])
/** What the format calls the name of a key. */
const LABEL = /^label_key(\d{1,3})$/
/** Lines that say what was put right, what is weak still, how loud the drums are beside each other, and which note the kick has. */
const [RIGHT, WEAK, LEVELS, NOTE] = ['Put right: ', 'Weak: ', 'Levels: ', 'Note: ']
/** How long a drum takes to go that another one ends, in seconds. */
const STOP_SEC = 0.012
/** A name that is longer than this is cut. */
const LONGEST_NAME = 120
/** Signs that end a word in a file or begin something else there. */
const NO_LABEL = /[=<>$#"/\\]+/g

/** What a file with that mark says of itself beside its zones. Drums have names, and what has none is played by notes. */
export type OwnMarks = Pick<OwnFacts, 'drums'>

/** How the file of a version is called: `attic machine@2`. */
const VERSIONED = /^(.*\S)\s*@(\d{1,6})$/

/** What a version is called. */
export const versionName = (name: string, version: number): string => `${name}@${version}`

/** A name as names are compared: by its letters, small and without accents, and its digits. */
export const comparedName = (name: string): string => plain(name).replace(/[^\p{L}\p{N}]+/gu, '')

/** What a drum is called by a word for it: as its file can have it, so that it is read there as it was told. */
export const labelOf = (word: string): string => cleaned(word.replace(NO_LABEL, ' '), LONGEST_NAME)

/** The name that something is called by, and which version of that where it says so. */
export function versionIn(called: string): { readonly name: string; readonly version?: number } {
  const [, name, version] = VERSIONED.exec(called.trim()) ?? []
  return name === undefined ? { name: called } : { name, version: Number(version) }
}

/** The marks of a file that was made here, or undefined for any other. */
export function ownMarksIn(text: string): OwnMarks | undefined {
  if (!MARKED.test(text)) return undefined
  const read = tokensOf(text)
  const control = new Map(
    read.flatMap(({ header, said }) => (header === 'control' ? [...said] : [])),
  )
  if (control.get(AS_WRITTEN) !== '1') return undefined
  const drums = labelsIn(control)
  if (drums.size === 0) return {}
  return { drums: Object.fromEntries([...drums].map(([key, name]) => [name, key])) }
}

/** The keys of such a file on which something was asked for, beside what puts their recordings right. */
export const askedIn = (text: string): readonly number[] => [
  ...new Set(
    readOwnFile(text)?.keys.flatMap(({ key, takes }) =>
      takes.some(({ level, tune, pan }) => level ?? tune ?? pan) ? [key] : [],
    ),
  ),
]

/** Whether something that a reader of the format has no place for was said to be read here. */
export const isOwnMark = (unread: string): boolean => {
  const name = unread.replace(/^<control> /, '')
  return name === AS_WRITTEN || name === RUNG || LABEL.test(name)
}

// --- Writing ------------------------------------------------------------------------------

/** The file of an instrument. `title` is said at its top. */
export function ownFile(title: string, instrument: OwnInstrument): string {
  const { keys, stops, right, weak, levels, note, loop } = instrument
  const kit = isKit(instrument)
  const { groupOf, endedBy, silent } = groupsOf(stops)
  const lines = [
    `// ${inComment(title)}`,
    '//',
    '// Made by live-mix out of recordings of the library, which lie where they always lay:',
    '// each is named by its id there, with what it is called behind it.',
    ...(kit ? OF_A_KIT : OF_NOTES),
    ...(keys.some(({ takes }) => takes.some(({ rung }) => rung)) ? OF_ONES_RUNG : []),
    '// A piece that was made with this plays what stands here, so change it in a copy that has',
    '// the next number, or ask for the change.',
    ...said(RIGHT, right),
    ...said(WEAK, weak),
    ...said(LEVELS, levels === undefined ? [] : [levels]),
    ...said(NOTE, note === undefined ? [] : [note]),
    '',
    '<control>',
    `${AS_WRITTEN}=1`,
    ...keys.flatMap(({ key, drum }) => (drum === undefined ? [] : [`label_key${key}=${drum}`])),
    '',
    `<global>${kit || loop === false ? ` ${NO_LOOP}` : ''} pitch_keytrack=${kit ? 0 : 100}`,
  ]
  for (const own of keys) {
    const { key, drum = '' } = own
    lines.push('', `// ${drum || noteName(key)}`)
    const ends = [
      ...(groupOf.has(drum) ? [`group=${groupOf.get(drum)}`] : []),
      ...(endedBy.has(drum)
        ? [`off_by=${endedBy.get(drum)} off_mode=time off_time=${STOP_SEC}`]
        : []),
    ]
    for (const layer of layersOf(own.takes)) {
      layer.forEach((take, i) => lines.push(regionOf(own, take, [i, layer.length], ends)))
    }
    for (const group of silent.get(drum) ?? []) {
      lines.push(`<region> key=${key} sample=*silence group=${group}`)
    }
  }
  return `${lines.join('\n')}\n`
}

/** What the words at a recording are there for. */
const OF_A_KIT = [
  '// "amplitude" brings what is played in turn to one level, and "volume", "pan", "transpose"',
  '// and "tune" are what was asked for: half steps, and the cents that are left of them.',
]
const OF_NOTES = [
  '// "tune" and "amplitude" bring it to the pitch and the level of its neighbours, "transpose"',
  '// and "volume" are what was asked for beside that.',
]
const OF_ONES_RUNG = [`// In one with "${RUNG}" the notes that were struck before it still sound.`]

const said = (start: string, all: readonly string[]): string[] =>
  all.map((sentence) => `// ${start}${inComment(sentence)}`)

/** A text that stays the comment it is in: a block of them could begin in it, and swallow what comes after. */
const inComment = (text: string): string =>
  cleaned(text, 1000).replaceAll('/*', '/ *').replaceAll('*/', '* /')

function regionOf(
  { key, low, high, drum }: OwnKey,
  take: Take,
  [turn, takes]: readonly [turn: number, takes: number],
  ends: readonly string[],
): string {
  const { sound, name, from = 0, to, cents = 0, gainDb = 0, tune = 0, level = 0, pan = 0 } = take
  const words = [sound]
  if (take.turned !== undefined) words.push(`turned ${take.turned}`)
  if (take.fade) words.push(`faded ${take.fade}`)
  const share = 100 * 10 ** (gainDb / 20)
  const steps = drum === undefined ? tune : Math.trunc(tune)
  const rest = Number((cents + 100 * (tune - steps)).toFixed(2))
  const said = [
    drum === undefined ? `lokey=${low} hikey=${high} pitch_keycenter=${key}` : `key=${key}`,
    ...(take.strength ? [`lovel=${take.strength[0]} hivel=${take.strength[1]}`] : []),
    ...(takes > 1 ? [`seq_length=${takes} seq_position=${turn + 1}`] : []),
    ...ends,
    `sample=${words.join(' ')}`,
    ...(from > 0 ? [`offset=${from}`] : []),
    // The format names the last frame that sounds.
    ...(to === undefined ? [] : [`end=${to - 1}`]),
    ...loopSaid(take.loop),
    ...(rest === 0 ? [] : [`tune=${formatNumber(rest)}`]),
    ...(steps === 0 ? [] : [`transpose=${formatNumber(steps)}`]),
    ...(gainDb === 0 ? [] : [`amplitude=${formatNumber(Number(share.toPrecision(5)))}`]),
    ...(level === 0 ? [] : [`volume=${formatNumber(level)}`]),
    ...(pan === 0 ? [] : [`pan=${formatNumber(100 * pan)}`]),
    ...(take.rung ? [`${RUNG}=1`] : []),
  ]
  return `<region> ${said.join(' ')} // ${inComment(name)}`
}

function loopSaid(loop: Take['loop']): string[] {
  if (loop === false) return [NO_LOOP]
  if (loop === undefined || loop === true) return []
  const { start, end, fadeSec } = loop
  const fades = fadeSec > 0 ? [`loop_crossfade=${formatNumber(fadeSec)}`] : []
  return ['loop_mode=loop_continuous', `loop_start=${start}`, `loop_end=${end - 1}`, ...fades]
}

/** How it is said in groups which drum ends which. */
interface Groups {
  readonly groupOf: ReadonlyMap<string, number>
  readonly endedBy: ReadonlyMap<string, number>
  /** The groups that a stroke of a drum counts for beside its own: each takes a region that nobody hears. */
  readonly silent: ReadonlyMap<string, readonly number[]>
}

/**
 * The groups that say it. A drum can be ended by one group and be in one, so
 * those that end the same ones share a group, and one that ends others besides
 * counts for the groups of those as well.
 */
function groupsOf(stops: Stops): Groups {
  const enders = new Map<string, string[]>()
  for (const [struck, those] of Object.entries(stops)) {
    for (const ended of those) enders.set(ended, [...(enders.get(ended) ?? []), struck])
  }
  const groups = new Map<string, number>()
  const [groupOf, endedBy] = [new Map<string, number>(), new Map<string, number>()]
  const silent = new Map<string, number[]>()
  for (const [ended, those] of enders) {
    const together = [...those].sort().join('\n')
    const known = groups.get(together)
    const group = known ?? groups.size + 1
    groups.set(together, group)
    endedBy.set(ended, group)
    if (known !== undefined) continue
    for (const struck of those) {
      if (groupOf.has(struck)) silent.set(struck, [...(silent.get(struck) ?? []), group])
      else groupOf.set(struck, group)
    }
  }
  return { groupOf, endedBy, silent }
}

// --- Reading ------------------------------------------------------------------------------

/** A header with what is said under it, and the comment that stands behind that. */
interface Section {
  readonly header: string
  readonly said: Map<string, string>
  comment: string
}

/** A word with the sign behind it that gives it what follows, as far as the next such word. */
const WORD = /(?:^|\s)([A-Za-z_]\w*)=/g

/** A text as its sections, each with what is said right under it. What is of another file is not looked for. */
function tokensOf(text: string): Section[] {
  const sections: Section[] = []
  for (const line of text.split(/\r\n|\r|\n/)) {
    const at = line.search(/(^|\s)\/\//)
    const [said, comment] =
      at < 0 ? [line, ''] : [line.slice(0, at), line.slice(at).trim().slice(2)]
    for (const piece of said.split(/(?=<[A-Za-z_]+>)/)) {
      const header = /^<([A-Za-z_]+)>/.exec(piece)?.[1].toLowerCase()
      if (header !== undefined) sections.push({ header, said: new Map(), comment: '' })
      const section = sections.at(-1)
      const rest = piece.replace(/^<[A-Za-z_]+>/, '')
      const words = [...rest.matchAll(WORD)]
      words.forEach(({ index, 0: word, 1: name }, i) => {
        const value = rest.slice(index + word.length, words[i + 1]?.index)
        section?.said.set(name.toLowerCase(), value.trim())
      })
    }
    const last = sections.at(-1)
    if (last && said.trim() !== '' && comment !== '') last.comment = comment.trim()
  }
  return sections
}

const labelsIn = (control: ReadonlyMap<string, string>): Map<number, string> =>
  new Map(
    [...control].flatMap(([word, name]) => {
      const key = Number(LABEL.exec(word)?.[1] ?? NaN)
      return key <= 127 && name !== '' ? [[key, cleaned(name, LONGEST_NAME)] as const] : []
    }),
  )

/** The headers that hand down what they say, the widest first. A new one starts over with all under it. */
const HEADERS = ['global', 'master', 'group', 'region']

/**
 * An instrument as its file has it, whoever wrote in that last. Undefined for a
 * file that was not made here. What it says beside what is written here is not
 * read: the engine does not play that.
 */
export function readOwnFile(text: string): OwnInstrument | undefined {
  const marks = ownMarksIn(text)
  if (!marks) return undefined
  const labels = new Map(Object.entries(marks.drums ?? {}).map(([name, key]) => [key, name]))
  const above = HEADERS.map(() => new Map<string, string>())
  const keys = new Map<string, { key: number; low: number; high: number; takes: Take[] }>()
  const groups: { readonly drum: string; readonly group?: string; readonly by?: string }[] = []
  let none = false
  for (const { header, said, comment } of tokensOf(text)) {
    const level = HEADERS.indexOf(header)
    if (level < 0) continue
    above.splice(level, HEADERS.length, said)
    while (above.length < HEADERS.length) above.push(new Map<string, string>())
    // Drums are played to their end, and it is said of a kit all the same.
    none = labels.size === 0 && isNoLoop(above[0])
    if (header !== 'region') continue
    // Asked of each section that hands down, the nearest last, and not laid together for each region.
    const all: Words = {
      get: (word) =>
        above.reduce<string | undefined>((said, each) => each.get(word) ?? said, undefined),
    }
    const place = placeOf(all)
    if (!place) continue
    const drum = labels.get(place.key)
    if (drum !== undefined) groups.push({ drum, group: all.get('group'), by: all.get('off_by') })
    const take = takeOf(all, comment, drum !== undefined)
    if (!take) continue
    const loop = loopIn(all, above[0])
    const id = `${place.key} ${place.low} ${place.high}`
    const own = keys.get(id) ?? { ...place, takes: [] }
    own.takes.push({ ...take, ...(loop !== undefined && { loop }) })
    keys.set(id, own)
  }
  const those = [...keys.values()].sort((a, b) => a.key - b.key || a.low - b.low)
  return {
    keys: those.map((own) => {
      const drum = labels.get(own.key)
      return { ...own, ...(drum !== undefined && { drum }) }
    }),
    stops: stopsIn(groups),
    ...saidIn(text),
    ...(none && { loop: false }),
  }
}

/** The sentences that such a file has at its top. */
function saidIn(text: string): Pick<OwnInstrument, 'right' | 'weak' | 'levels' | 'note'> {
  const lines = text.split(/\r\n|\r|\n/).map((line) => line.replace(/^\s*\/\/\s*/, ''))
  const those = (start: string): string[] =>
    lines.flatMap((line) => (line.startsWith(start) ? [line.slice(start.length).trim()] : []))
  const [levels, note] = [those(LEVELS).at(0), those(NOTE).at(0)]
  return {
    ...{ right: those(RIGHT), weak: those(WEAK) },
    ...(levels !== undefined && { levels }),
    ...(note !== undefined && { note }),
  }
}

/** What is said of a region, by the words for it. */
type Words = Pick<ReadonlyMap<string, string>, 'get'>

function placeOf(said: Words): { key: number; low: number; high: number } | undefined {
  const keyIn = (word: string): number | undefined => {
    const text = said.get(word)
    return text === undefined ? undefined : parseKey(text)
  }
  const key = keyIn('pitch_keycenter') ?? keyIn('key')
  if (key === undefined) return undefined
  const [low = key, high = key] = [keyIn('lokey') ?? keyIn('key'), keyIn('hikey') ?? keyIn('key')]
  return { key, low, high }
}

function takeOf(said: Words, comment: string, isDrum: boolean): Take | undefined {
  const [, sound, turned, fade] =
    /(lib:[a-z2-7]{12})(?: turned (\d+))?(?: faded (\d+))?$/.exec(said.get('sample') ?? '') ?? []
  if (sound === undefined) return undefined
  const number = (word: string, otherwise: number): number => {
    const value = Number(said.get(word) ?? otherwise)
    return Number.isFinite(value) ? value : otherwise
  }
  const [from, end, share] = [number('offset', 0), number('end', 0), number('amplitude', 100)]
  const [low, high] = [number('lovel', 0), number('hivel', 127)]
  const [cents, steps] = [number('tune', 0), number('transpose', 0)]
  const some = {
    cents: isDrum ? 0 : cents,
    gainDb: share > 0 ? Math.round(2000 * Math.log10(share / 100)) / 100 : 0,
    tune: isDrum ? Number((steps + cents / 100).toFixed(4)) : steps,
    level: number('volume', 0),
    pan: number('pan', 0) / 100,
  }
  return {
    ...{ sound, name: comment || sound },
    ...(from > 0 && { from }),
    ...(end > 0 && { to: end + 1 }),
    ...(turned !== undefined && { turned: Number(turned) }),
    ...(fade !== undefined && { fade: Number(fade) }),
    ...Object.fromEntries(Object.entries(some).filter(([, value]) => value !== 0)),
    ...((low > 0 || high < 127) && { strength: [low, high] as const }),
    ...(said.get(RUNG) === '1' && { rung: true }),
  }
}

const isNoLoop = (said: Words): boolean => PLAYED_ONCE.has(said.get('loop_mode') ?? '')

/** Where a recording goes round, or that it is not to. What the top of the file has for all of them is no word about this one. */
function loopIn(said: Words, top: Words): Loop | false | undefined {
  if (isNoLoop(said)) return isNoLoop(top) ? undefined : false
  if (!GOES_ROUND.has(said.get('loop_mode') ?? '')) return undefined
  const [start, last, fadeSec] = ['loop_start', 'loop_end', 'loop_crossfade'].map((word) =>
    Number(said.get(word) ?? 0),
  )
  return last > start && start >= 0 ? { start, end: last + 1, fadeSec: fadeSec || 0 } : undefined
}

/** Which drum ends which, by the groups they are in. Every take of a drum says it of that again. */
function stopsIn(
  regions: readonly { readonly drum: string; readonly group?: string; readonly by?: string }[],
): Stops {
  const endedBy = new Map<string, Set<string>>()
  for (const { drum, by } of regions) {
    if (by !== undefined) endedBy.set(by, (endedBy.get(by) ?? new Set()).add(drum))
  }
  const groups = new Map<string, Set<string>>()
  for (const { drum, group } of regions) {
    if (group === undefined || !endedBy.has(group)) continue
    groups.set(drum, (groups.get(drum) ?? new Set()).add(group))
  }
  return Object.fromEntries(
    [...groups].map(([struck, its]) => [
      struck,
      [...new Set([...its].flatMap((group) => [...(endedBy.get(group) ?? [])]))],
    ]),
  )
}
