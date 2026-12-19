// The tool that makes an instrument out of a person's own recordings: a kit,
// one with notes, or one out of a single recording that somebody played. What
// it makes is a file of the library that names its recordings by their ids, so
// nothing is copied and nothing of the person's is changed. Each change is a
// version of its own: a piece that was made with the one before stays as it is.

import { canonicalJson, type JsonObject, type JsonValue } from '../../core/json'
import { type PlacedKey } from '../../library/instruments/assembled'
import { type Measured } from '../../library/instruments/even'
import { keysHeard, saidOf } from '../../library/instruments/heard-keys'
import { isKit, type OwnInstrument } from '../../library/instruments/own'
import { comparedName, ownFile, versionIn, versionName } from '../../library/instruments/own-file'
import { endingOf } from '../../library/instruments/struck'
import { isId, noteName } from '../../library/entry'
import { type LibrarySound } from '../../library/types'
import { FieldReader, inside } from '../fields'
import { type Issue, stops } from '../issues'
import { listed } from '../names'
import { quoted } from '../say'
import { type ToolHost } from './host'
import { type ChangedPlan, changePlanned } from './instrument-change'
import { NO_ROUND } from './instrument-fields'
import { kitPlanned, notesPlanned, type Plan, type PlannedTake } from './instrument-plan'
import { type Finding, measured } from './instrument-recordings'
import { assembledInRounds, halvesOf, type Said } from './instrument-round'
import { strokesTaken, takeNamed, takeWord } from './instrument-take'
import { mendedLines, wrongLines } from './issue-lines'
import {
  type KeptVersion,
  namedFolders,
  type OwnInstruments,
  playedBy,
  type ToolLibrary,
} from './library'
import { type HowFar, type MakeRun } from './making'
import {
  changeOf,
  fileOf,
  ownCalled,
  type OwnNamed,
  ownTold,
  playedAs,
  standingLines,
  takenBy,
} from './own-named'
import { type PlayedAt } from './played'
import { type Rejected } from './rejected'
import { rejectedIn } from './rejections-kept'
import { awaySaid } from './say-entry'
import { noFolders } from './say-folders'
import { instrumentLines, sizeSaid, staySaid } from './say-instrument'
import { madeAnyway } from './say-rejected'
import { type Meant } from './sound-names'
import { type HeadlessTool, refused, type ToolAnswer, type ToolRun } from './tool'

/** What a call sends. */
interface Asked {
  readonly name?: string
  readonly drums?: JsonValue
  readonly notes?: JsonValue
  readonly of?: JsonValue
  readonly stops?: JsonValue
  /** Whether its held notes go round in their recordings. */
  readonly loop?: boolean
  readonly from?: string
  readonly change?: JsonObject
  readonly check?: boolean
}

/** Where it is made, and what is offered to nobody there. */
interface Place extends Pick<Finding, 'host' | 'library' | 'rejected'> {
  readonly own: OwnInstruments
}

/** What it is made of: recordings on their keys, or one that is looked through. */
type Source = { readonly plan: Plan | ChangedPlan } | { readonly take: LibrarySound }

/** What is to be made, as far as a call says it. */
interface Work {
  readonly asked: Asked
  readonly name: string
  /** What it is changed from. */
  readonly base?: OwnNamed
  /** What there is to say of the call already. */
  readonly issues: readonly Issue[]
}

/** What the work came to: an instrument, with the version that it was kept as and all there is to say beside, or what is wrong. */
type Made =
  | { readonly wrong: readonly Issue[] }
  | (Pick<Work, 'name' | 'base' | 'issues'> & {
      readonly instrument: OwnInstrument
      readonly kept?: KeptVersion
      /** What is different from what it was changed from. */
      readonly changed: readonly string[]
      /** Whether each of its held notes was looked at for a stretch to go round in. */
      readonly isLookedAt: boolean
      /** Whether the call has asked for that. */
      readonly isAskedFor: boolean
    })

/** A file is called by so many signs, and names that are alike in all of these would be one. */
const MOST_SIGNS = 60

const EXAMPLES = {
  drums: '{"name":"attic machine","drums":{"kick":"BD 04","snare":["SD 1","SD 2"]}} is a kit',
  notes:
    '{"name":"evening guitar","notes":{"E2":"low e","A2":"open a"}} has a recording on each key',
  of: '{"name":"evening guitar","of":"guitar take 3"} is made of the notes that are played in one recording',
} as const
const A_CHANGE = '{"from":"attic machine","change":{"drums":{"open hat":{"level":-2}}}}'
type Way = keyof typeof EXAMPLES
const WAYS = Object.keys(EXAMPLES) as readonly Way[]

/** Answers one call. */
async function make(sent: Asked, host: ToolHost, run: ToolRun): Promise<ToolAnswer> {
  const { library } = host
  const own = library?.instruments
  if (!library || !own) {
    return refused('An instrument is made of the sounds in a library, and there is none here.')
  }
  const reader = new FieldReader()
  const asked = oneWay(sent, reader)
  if (typeof asked === 'string') return refused(asked)
  await library.refresh()
  if (namedFolders(library).length === 0) return refused(noFolders(host))

  const place = { host, library, own, rejected: await rejectedIn(host) }
  const base =
    asked.from === undefined
      ? undefined
      : await ownCalled(asked.from, library, own, leftBy(place.rejected))
  if (typeof base === 'string') return refused(base)
  if (base && asked.change === undefined && asked.name === undefined && !asked.check) {
    return told(place, base)
  }
  const name = await nameFor(asked, base, place, reader)
  const outcome = await host.making.order(
    {
      name: `instrument ${comparedName(name)}`,
      content: JSON.stringify(canonicalJson({ ...asked })),
      // The same call again waits for this. What it would read by then is what came of this one.
      make: (making) => worked({ asked, name, base, issues: reader.issues }, place, making),
    },
    run,
  )
  if ('howFar' in outcome) return stillMaking(name, outcome.howFar)
  const { made } = outcome
  return 'wrong' in made ? notMade(made.wrong) : answered(made, place)
}

/**
 * Makes one from what a call says. A change to one that somebody else has
 * changed meanwhile, as another call can that was sent with it, is made to what
 * came of that.
 */
async function worked(work: Work, place: Place, run: MakeRun): Promise<Made> {
  const { asked, name, base } = work
  const { library, own } = place
  const reader = new FieldReader()
  const source = await sourceOf(asked, base, { ...place, reader, name })
  const issues = [...work.issues, ...reader.issues]
  if (stops(issues) || !source) return { wrong: issues }
  const found = new FieldReader()
  const instrument = await instrumentOf(source, { name, asked }, { place, reader: found }, run)
  if (found.stopped) return { wrong: [...found.issues, ...issues] }
  run.signal.throwIfAborted()
  const plan = 'plan' in source && 'changed' in source.plan ? source.plan : undefined
  const isAskedFor = (plan ?? asked).loop === true
  const looks = { isLookedAt: !base || isAskedFor, isAskedFor }
  const made = { ...{ name, base, issues, instrument }, changed: plan?.changed ?? [], ...looks }
  if (asked.check) return made
  const after = base && isNewestMeant(asked, base) ? base.version : undefined
  await run.turn()
  const kept = await own.keep(name, (called) => ownFile(called, instrument), after)
  if (!kept.isOvertaken) return { ...made, kept }
  const newest = await ownCalled(name, library, own)
  return typeof newest === 'string'
    ? { wrong: [{ kind: 'wrong', path: 'from', message: newest }] }
    : worked({ ...work, base: newest }, place, run)
}

/** Whether something may be told of as near to what is not there. */
const leftBy =
  (rejected: Rejected) =>
  (id: string): boolean =>
    rejected.by({ id }) === undefined

/** Whether a change is one to an instrument as it is now: it names no version, and makes no other one of it. */
const isNewestMeant = ({ from = '', name }: Asked, base: OwnNamed): boolean =>
  !isId(from.trim()) &&
  versionIn(from).version === undefined &&
  (name === undefined || comparedName(name) === comparedName(base.name))

// --- What is asked for ----------------------------------------------------------------------

/** A call that says one thing to make, or else what it would have to say. */
function oneWay(asked: Asked, reader: FieldReader): Asked | string {
  const { from, change, drums, notes, of, stops, loop, ...its } = asked
  const ways = WAYS.filter((way) => asked[way] !== undefined)
  if (from === undefined) {
    if (change !== undefined) {
      return `"change" needs "from": the name of the instrument that it changes, such as ${A_CHANGE}.`
    }
    if (ways.length === 1) return asked
    const said =
      ways.length === 0
        ? 'What the instrument is made of is not said'
        : `${listed(ways.map(quoted))} are each an instrument of its own, so one of them is sent`
    const three = WAYS.map((way) => `- ${EXAMPLES[way]}`)
    return [`${said}:`, ...three, `- ${A_CHANGE} is a change to one that was made`].join('\n')
  }
  if (of !== undefined) {
    return '"of" makes a new instrument, and "from" is one that was made and is to be changed. Send one of the two.'
  }
  const beside = { drums, notes, stops, loop }
  const those = Object.entries(beside).filter(([, value]) => value !== undefined)
  if (those.length === 0) return asked
  const fields = those.map(([field]) => field)
  const right = JSON.stringify({
    from,
    change: Object.fromEntries(fields.map((each) => [each, each === 'loop' ? loop : {}])),
  })
  if (change !== undefined) {
    return `What is to be different stands in "change", and ${listed(fields.map(quoted))} beside it: ${right.replaceAll('{}', '{…}')} has all of it.`
  }
  // Nobody names an instrument to change it, and then means another one.
  reader.mended(
    fields[0],
    `stands beside "from", so it was read as a change: ${right.replaceAll('{}', '{…}')}`,
  )
  return { ...its, from, change: Object.fromEntries(those) as JsonObject }
}

/** What it is called. It has to be a name that leads to it, and to nothing else. */
async function nameFor(
  { name: asked }: Asked,
  base: OwnNamed | undefined,
  { host }: Place,
  reader: FieldReader,
): Promise<string> {
  if (asked === undefined) {
    if (base) return base.name
    reader.wrong(
      'name',
      'is missing: it is what a piece calls the instrument by, such as "attic machine"',
    )
    return ''
  }
  const { name, version } = versionIn(asked)
  if (comparedName(name) === '') {
    reader.wrong('name', `is ${quoted(asked)}, and a name has a letter or a digit in it`)
    return ''
  }
  const signs = [...name]
  if (signs.length > MOST_SIGNS) {
    const short = JSON.stringify(signs.slice(0, MOST_SIGNS).join('').trim())
    const long = `is ${signs.length} signs long, and it has ${MOST_SIGNS} at most`
    reader.wrong('name', `${long}: ${short} would be one`)
    return ''
  }
  if (version !== undefined) {
    reader.mended('name', `versions are numbered as they are made, so it is called ${quoted(name)}`)
  }
  const whose = await takenBy(name, host.works)
  if (whose !== undefined) {
    const other = quoted(`my ${name}`)
    reader.wrong(
      'name',
      `${quoted(name)} is ${whose}, and a piece that says it plays that. Another name is free, such as ${other}`,
    )
  }
  return name
}

/** What it is to be made of, with its recordings found. Undefined where there is none, which was told. */
async function sourceOf(
  { drums, notes, of, stops, loop, change }: Asked,
  base: OwnNamed | undefined,
  finding: Finding,
): Promise<Source | undefined> {
  const { reader } = finding
  if (base) return { plan: await changePlanned(change ?? {}, base, finding) }
  if (drums !== undefined && loop !== undefined) reader.wrong('loop', NO_ROUND)
  if (drums !== undefined) return { plan: await kitPlanned({ drums, stops }, finding) }
  if (stops !== undefined) {
    reader.wrong(
      'stops',
      'is for a kit: it says which of its drums ends another one. An instrument with notes has none',
    )
  }
  if (notes !== undefined) return { plan: await notesPlanned(notes, finding) }
  const take = of === undefined ? undefined : await takeNamed(of, finding)
  return take && { take }
}

// --- What becomes of it ------------------------------------------------------------------------

/** The instrument, with all of its recordings measured and put right. What cannot be used is told. */
async function instrumentOf(
  source: Source,
  { name, asked: { of, ...asked } }: { readonly name: string; readonly asked: Asked },
  { place: { host, library }, reader }: { readonly place: Place; readonly reader: FieldReader },
  whole: Required<ToolRun>,
): Promise<OwnInstrument> {
  const loop = 'plan' in source && 'changed' in source.plan ? source.plan.loop : asked.loop
  const isDrums = 'plan' in source && 'keys' in source.plan && isKit(source.plan)
  // What was measured of notes may be looked at once more.
  const [run, after] = isDrums || loop === false ? [whole, whole] : halvesOf(whole)
  const inRounds = (keys: readonly PlacedKey[], said: Said): Promise<OwnInstrument> =>
    assembledInRounds(keys, said, loop, { library, workers: host.workers }, after)
  const soundOf = (id: string): LibrarySound | undefined => {
    const entry = library.get(id)
    return entry?.type === 'sound' ? entry : undefined
  }
  if ('take' in source) {
    const { workers } = host
    const its = { asked: takeWord(of) ?? source.take.id, name, sound: source.take }
    const { keys, ...said } = await strokesTaken(its, { library, workers }, reader, run)
    return inRounds(keys, said)
  }
  const { plan } = source
  if ('heard' in plan) {
    const asSaid = plan.heard.map((one) => ({ ...one, said: saidOf(one) }))
    const all = await measured(asSaid, library, host, run)
    const silent = all.filter(({ stroke }) => stroke?.silent).map(({ take }) => quoted(take.name))
    const { keys, right, weak } = keysHeard(all.filter(({ stroke }) => !stroke?.silent))
    const nothing =
      silent.length === 0
        ? []
        : [`There is nothing to hear in ${listed(silent)}, so it is left out.`]
    if (keys.length === 0) reader.wrong('notes', [...weak, ...nothing].join(' '))
    return inRounds(keys, {
      ...{ right, weak: [...weak, ...nothing] },
      ...endingOf(name, keys, soundOf),
    })
  }
  const flat = plan.keys.flatMap(({ key, drum, takes }, at) =>
    takes.map((one) => {
      // One that is moved to its key was the note that lies as far from it.
      const said = drum === undefined ? key - Math.round(one.take.tune ?? 0) : undefined
      return { ...one, at, said }
    }),
  )
  const all = await measured(flat, library, host, run)
  for (const one of all) tellSilent(one, reader)
  const keys = plan.keys.map(({ key, drum, low, high }, at) => ({
    ...{ key, drum, low, high },
    takes: all.filter((one) => one.at === at),
  }))
  return inRounds(keys, {
    ...{ stops: plan.stops, right: plan.right },
    ...endingOf(name, keys, soundOf),
  })
}

function tellSilent(
  { stroke, stays, take, path = '' }: PlannedTake & Measured,
  reader: FieldReader,
): void {
  if (stroke?.silent && stays !== true)
    reader.wrong(path, `there is nothing to hear in ${quoted(take.name)}`)
}

// --- Answers -------------------------------------------------------------------------------------

/** What is said, and under it what was mended in the call. */
const withMended = (lines: readonly string[], issues: readonly Issue[]): string =>
  [...lines, ...mendedLines(issues)].join('\n').trimEnd()

function notMade(issues: readonly Issue[]): ToolAnswer {
  const wrong = issues.filter(({ kind }) => kind === 'wrong')
  const many = wrong.length === 1 ? 'one thing is' : `${wrong.length} things are`
  const lines = [`Nothing was made: ${many} wrong.`, ...wrongLines(issues)]
  return refused(withMended(lines, issues))
}

/** What it plays, each recording once, by the first place that it has there. */
function recordingsIn(
  { keys }: OwnInstrument,
  library: ToolLibrary,
): readonly (Meant & Pick<PlayedAt, 'path'>)[] {
  const paths = new Map<string, string>()
  for (const { key, drum, takes } of keys) {
    const path = drum === undefined ? inside('notes', noteName(key)) : inside('drums', drum)
    for (const { sound } of takes) paths.set(sound, paths.get(sound) ?? path)
  }
  return [...paths].flatMap(([id, path]) => {
    const entry = library.get(id)
    return entry ? [{ id, name: entry.name, entry, path }] : []
  })
}

/** What an instrument plays that is offered in it: all of that, where they allowed it by its name. */
function allowedIn({ entry }: OwnNamed, rejected: Rejected): readonly string[] {
  const out = rejected.partsOut(entry).map(({ its }) => its.id)
  return playedBy(entry).filter((id) => !out.includes(id))
}

/** What is said before all else of one that is made of what was turned down, or of one that was. */
function anywayLines(
  { instrument, name, base }: { readonly instrument: OwnInstrument } & Pick<Work, 'name' | 'base'>,
  { library, rejected }: Place,
): string[] {
  // One that is out with what it plays is told of by that.
  const isOut = base !== undefined && rejected.through(base.entry).length === 0
  const from = isOut
    ? [{ id: base.entry.id, name: base.name, entry: base.entry, path: 'from' }]
    : []
  // A change to one is that one still, and only what is new in it can be news to them.
  const isChange = base !== undefined && comparedName(base.name) === comparedName(name)
  const known = isChange ? allowedIn(base, rejected) : []
  const its = recordingsIn(instrument, library).filter(({ id }) => !known.includes(id))
  const lines = madeAnyway([...from, ...its], rejected)
  return lines.length === 0 ? [] : [...lines, '']
}

async function answered(
  made: Exclude<Made, { readonly wrong: unknown }>,
  place: Place,
): Promise<ToolAnswer> {
  const { host, library, own, rejected } = place
  const { name: asked, base, issues, changed, instrument, kept, isLookedAt, isAskedFor } = made
  const { works } = host
  const anyway = anywayLines(made, place)
  const size = sizeSaid(instrument)
  const different = changed.length === 0 ? [] : [`changed: ${changed.join(', ')}`]
  if (!kept) {
    // One that is there and stays as it is.
    const looked = base?.name === asked && changed.length === 0 ? base : undefined
    const head = looked
      ? `${looked.called} was checked anew, by what live-mix knows today, and nothing was kept: it is ${size}.`
      : `${quoted(asked)} would be ${size}. It was only checked, and nothing was kept: the same call without "check" makes it.`
    const away = looked ? await awaySaid(library, looked.entry.id, leftBy(rejected)) : []
    // One that is not kept has no id that a part could play it by where its name is another's.
    const played = (await takenBy(asked, works)) === undefined ? asked : undefined
    const lines = [head, ...different, ...instrumentLines(instrument, played), ...away].join('\n- ')
    return {
      text: withMended([...anyway, lines], issues),
      data: { name: asked, checked: true },
    }
  }
  const { name, version, isNew, before } = kept
  const called = versionName(name, version)
  const found = own.named(called)
  if (!found || !('entry' in found)) {
    return refused(
      `${called} was written, and it cannot be played: ${found?.wrong ?? 'it is not there any more'}`,
    )
  }
  const { entry } = found
  const where = `(${called}, ${entry.id})`
  const head = isNew
    ? `${quoted(name)} is ${doneSaid(kept, base, changed)}: ${size}${staySaid(instrument)} ${where}.`
    : `${quoted(name)} is that already, so nothing was written: ${size} ${where}.`
  const older =
    before === undefined
      ? ''
      : ` What was made with ${versionName(name, before)} plays that as before.`
  const its = { entry, instrument, isLookedAt, isAskedFor }
  const lines = [
    `${head}${older}`,
    ...(isNew ? different : []),
    ...standingLines(library, own, its, await playedAs(name, entry, works)),
    `a change to it: ${changeOf(name, instrument)}`,
  ]
  return {
    text: withMended([...anyway, lines.join('\n- ')], issues),
    data: {
      ...{ name, version: called, id: entry.id, file: fileOf(library, own, entry) },
      ...countsOf(instrument),
    },
  }
}

/** What was done to come to it. */
function doneSaid(
  { name, before }: KeptVersion,
  base: OwnNamed | undefined,
  changed: readonly string[],
): string {
  if (!base) return 'made'
  if (base.name !== name) return `made of ${base.called}`
  if (changed.length === 0) return `${base.called} again`
  return base.version === before ? 'changed' : `changed from ${base.called}`
}

/** How many recordings each of its drums or keys has, for a program. */
const countsOf = (instrument: OwnInstrument): JsonObject => ({
  [isKit(instrument) ? 'drums' : 'notes']: Object.fromEntries(
    instrument.keys.map(({ key, drum, takes }) => [drum ?? noteName(key), takes.length]),
  ),
})

/** What one is that is there. */
async function told(place: Place, base: OwnNamed): Promise<ToolAnswer> {
  const { host, library, own, rejected } = place
  const { works } = host
  const { name, called, entry, instrument } = base
  const lines = await ownTold(library, own, base, { works, isLeft: leftBy(rejected) })
  return {
    text: [...anywayLines({ instrument, name, base }, place), lines.join('\n- ')].join('\n'),
    data: {
      ...{ name, version: called, id: entry.id, file: fileOf(library, own, entry) },
      ...countsOf(instrument),
    },
  }
}

const stillMaking = (name: string, { done, said }: HowFar): ToolAnswer => ({
  text: `${quoted(name)} is being made: ${Math.floor(100 * done)}% is done, ${said}. The same call again waits for it.`,
  data: { making: name, done },
})

// --- The tool -------------------------------------------------------------------------------------

export const makeInstrument: HeadlessTool = {
  name: 'make_instrument',
  title: 'Make an instrument of your own sounds',
  description: [
    'Makes an instrument or a kit of recordings in the library, which stay as they are. A piece plays it by its name. music_guide has more under "make-instruments-from-samples".',
    '{"name":"attic machine","drums":{"kick":"BD 04","snare":["SD 1","SD 2"],"open hat":"OH 1"}}',
    '{"from":"attic machine","change":{"drums":{"snare":{"level":-2},"open hat":null}}}',
  ].join('\n'),
  input: {
    type: 'object',
    properties: {
      name: { type: 'string', description: 'What a piece calls it.' },
      drums: {
        description:
          'A recording for each, a list to play in turn, or {"sound":"…","from":1.2,"to":1.9,"strength":[90,127],"tune":-2,"level":-3,"pan":0.2}, in seconds, half steps and dB.',
      },
      notes: {
        description: 'The same by keys, {"C4":"open c"}, or a list whose notes are heard.',
      },
      of: { description: 'One recording of single notes.' },
      stops: {
        type: 'object',
        description: 'Which drum ends which: {"closed hat":["open hat"]} unless given.',
      },
      loop: { type: 'boolean', description: 'False: no held note goes round.' },
      from: {
        type: 'string',
        description: 'One that was made, or a version: "attic machine@1".',
      },
      change: {
        type: 'object',
        description: 'What is different in its "drums", "notes", "stops" or "loop".',
      },
      check: { type: 'boolean', description: 'Only tells what would come of it.' },
    },
    additionalProperties: false,
  },
  reach: 'write',
  run: (args, host, run) => make(args, host, run),
}
