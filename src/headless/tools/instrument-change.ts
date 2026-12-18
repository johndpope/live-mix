// A change to an instrument that was made here. What it names is different
// afterwards, and all else is as it was, to the last tenth of a dB: a piece can
// have been mixed around that. A recording that stays is measured all the same,
// so that what is said of the instrument is still true of it.

import { noteName } from '../../library/entry'
import {
  isKit,
  type OwnInstrument,
  type OwnKey,
  type Stops,
  type Take,
} from '../../library/instruments/own'
import { inWords } from '../../library/instruments/sentences'
import { type FieldReader, type Fields, inside } from '../fields'
import { readPitch } from '../music/pitch'
import { drumNamed } from '../piece/drums'
import { listedShort } from '../report/say'
import { amount, quoted } from '../say'
import {
  type AskedKey,
  type AskedTake,
  type ChangedFields,
  drumsAsked,
  NO_ROUND,
  notesAsked,
  stopsAsked,
} from './instrument-fields'
import {
  drumIn,
  type Drums,
  drumsNamed,
  keysPlanned,
  type Plan,
  type PlannedKey,
  type PlannedTake,
  stopsMeant,
  stopsOfHats,
  toldApart,
} from './instrument-plan'
import { type Finding, takeOf } from './instrument-recordings'

/** The version that a change is made to: `attic machine@2`. */
export interface Base {
  readonly called: string
  readonly instrument: OwnInstrument
}

/** What comes of it, with what is different, in a few words each. */
export type ChangedPlan = Extract<Plan, { readonly keys: unknown }> & {
  readonly changed: readonly string[]
  /** What is said for all of its held notes, now or before: whether they go round. */
  readonly loop?: boolean
}

/** A key that a change names, with what it is called: a drum by its name in the kit. */
interface Edit {
  readonly asked: AskedKey
  readonly key: number
  readonly name: string
}

/** What is different where all of its held notes are to go round, or none. */
const [ROUND, NOT_ROUND] = [
  'its held notes go round where they can',
  'none of its notes goes round',
]
/** So many of its keys, and of the recordings on one, are named in a sentence. */
const [KEYS_NAMED, TAKES_NAMED] = [12, 3]

/** The instrument that a change comes to. */
export async function changePlanned(
  change: Fields,
  base: Base,
  finding: Finding,
): Promise<ChangedPlan> {
  const { reader } = finding
  const { keys: before, stops: ended } = base.instrument
  const isDrums = isKit(base.instrument)
  tellMisplaced(change, base, reader)
  // Null takes back that none of them does.
  const loop = isDrums || change.loop === null || reader.flag(change.loop, 'change.loop')
  const edits = isDrums ? drumEdits(change, before, reader) : noteEdits(change, base, reader)
  const given = await keysPlanned(
    edits.map(({ asked }) => asked),
    new Map(edits.map(({ asked, key, name }) => [asked.word, { key, ...(isDrums && { name }) }])),
    isDrums ? 'drum' : 'note',
    finding,
  )

  const stays = before.flatMap((own) => {
    const edit = edits.find(({ key }) => key === own.key)
    return become(own, edit?.asked, given, finding)
  })
  const added = given.filter(({ key }) => before.every((own) => own.key !== key))
  const all = [...stays, ...added]
  if (all.length === 0 && !reader.stopped) {
    const one = `and an instrument has one ${isDrums ? 'drum' : 'key'} at least`
    const stay = 'One that nobody needs any more can stay: only what names it plays it'
    reader.wrong('change', `takes away all that is in it, ${one}. ${stay}`)
  }
  // Between other keys each one is played as far as halfway to the next once more.
  const isSpreadAnew = added.length > 0 || stays.length < before.length
  const { keys, right } = toldApart(
    isSpreadAnew ? all.map((own) => ({ ...own, low: undefined, high: undefined })) : all,
    reader,
  )
  return {
    ...{ keys, right },
    loop: change.loop === undefined ? base.instrument.loop : loop,
    stops: isDrums
      ? stopsAfter(change.stops, { ended, was: drumsOf(before), is: drumsOf(all) }, reader)
      : {},
    changed: [
      ...edits.map((edit) => saidOf(edit, before, given)),
      ...(change.stops === undefined ? [] : [`"stops" has ${JSON.stringify(change.stops)}`]),
      ...(change.loop === undefined ? [] : [loop ? ROUND : NOT_ROUND]),
    ],
  }
}

const drumsOf = (keys: readonly Pick<OwnKey, 'key' | 'drum'>[]): Drums =>
  Object.fromEntries(keys.flatMap(({ key, drum }) => (drum === undefined ? [] : [[drum, key]])))

// --- What a change names -------------------------------------------------------------------

/** Tells of what a change of this instrument cannot have, and where it belongs. */
function tellMisplaced(change: Fields, { called, instrument }: Base, reader: FieldReader): void {
  const there = drumsOf(instrument.keys)
  const isDrums = isKit(instrument)
  const words = ['drums', 'notes', 'stops', ...(isDrums ? [] : ['loop'])]
  reader.only(change, 'change', words, (word) => {
    if (word === 'loop') return NO_ROUND
    const isOne = isDrums ? drumNamed(word, there) !== undefined : readPitch(word) !== undefined
    const its = `{${JSON.stringify(isDrums ? 'drums' : 'notes')}:{${JSON.stringify(word)}:…}}`
    return isOne ? `stands one step further in: "change":${its}` : undefined
  })
  if (isDrums && change.notes !== undefined) {
    reader.wrong(
      'change.notes',
      `is for an instrument with notes, and ${called} is a kit. Its change has "drums"`,
    )
  }
  const forDrums = ['drums', 'stops'].filter((field) => change[field] !== undefined)
  for (const field of isDrums ? [] : forDrums) {
    reader.wrong(
      inside('change', field),
      `is for a kit, and ${called} is played by notes. Its change has "notes"`,
    )
  }
}

function drumEdits(
  { drums }: Fields,
  before: readonly OwnKey[],
  reader: FieldReader,
): readonly Edit[] {
  if (drums === undefined) return []
  const there = drumsOf(before)
  const asked = drumsAsked(drums, 'change.drums', { reader, isChange: true })
  const meant = drumsNamed(
    asked.filter((each) => 'takes' in each),
    there,
    reader,
  )
  const edits = new Map<number, Edit>()
  for (const each of asked) {
    const name =
      'takes' in each ? meant.get(each.word)?.name : drumIn(each.word, each.path, there, reader)
    if (name === undefined) continue
    const key = meant.get(each.word)?.key ?? there[name]
    const other = edits.get(key)?.asked.word
    if (other !== undefined && other !== each.word) {
      const both = `${quoted(other)} and ${quoted(each.word)} are one drum`
      reader.wrong(each.path, `${both}, so what is to be different of it is said once`)
      continue
    }
    edits.set(key, { asked: each, key, name })
  }
  return [...edits.values()]
}

function noteEdits(
  { notes }: Fields,
  { called, instrument }: Base,
  reader: FieldReader,
): readonly Edit[] {
  if (notes === undefined) return []
  const asked = notesAsked(notes, 'change.notes', { reader, isChange: true })
  const there = new Set(instrument.keys.map(({ key }) => key))
  return (asked && 'keys' in asked ? asked.keys : []).flatMap((each) => {
    if ('takes' in each || there.has(each.key)) {
      return [{ asked: each, key: each.key, name: noteName(each.key) }]
    }
    const has = listedShort([...there].map(noteName), KEYS_NAMED)
    reader.wrong(each.path, `no recording lies on that key: ${called} has ${has}`)
    return []
  })
}

// --- What becomes of it --------------------------------------------------------------------

/** What becomes of a key: it stays, it has other recordings, or its own ones with other fields, or it goes. */
function become(
  own: OwnKey,
  asked: AskedKey | undefined,
  given: readonly PlannedKey[],
  finding: Finding,
): readonly PlannedKey[] {
  if (!asked) return [{ ...own, takes: own.takes.map((take) => ({ take, stays: true })) }]
  if ('isGone' in asked) return []
  const { path } = asked
  const takes =
    'takes' in asked
      ? (given.find(({ key }) => key === own.key)?.takes ?? [])
      : own.takes.flatMap((take) => changedTake(take, asked.fields, path, finding) ?? [])
  return takes.length === 0 ? [] : [{ ...own, path, takes }]
}

/** A take with other fields. Another part of its recording is measured anew, and so is one for other strokes. All else that it was put right by stays. */
function changedTake(
  take: Take,
  fields: ChangedFields,
  path: string,
  { library, reader }: Finding,
): PlannedTake | undefined {
  const { from, to, ...others } = fields
  const its = Object.fromEntries(
    Object.entries({ ...take, ...others }).filter(([, value]) => value !== null),
  ) as unknown as Take
  if (from === undefined && to === undefined) {
    if (fields.strength === undefined) {
      return { take: its, stays: true, moved: its.tune !== take.tune, path }
    }
    // It comes in turn with others than before, so it is brought to a level with these.
    return { take: { ...its, cents: undefined, gainDb: undefined }, wasIn: true, path }
  }
  const sound = library.get(take.sound)
  if (sound?.type !== 'sound') {
    reader.wrong(
      path,
      `${quoted(take.name)} is not in the library now, so no other part of it can be taken`,
    )
    return undefined
  }
  const { sampleRate, seconds } = sound.heard
  const inSeconds = (frames: number | undefined): number | undefined =>
    frames === undefined ? undefined : frames / sampleRate
  const { strength, tune, level, pan, loop } = its
  const asked: AskedTake = {
    ...{ path, sound: take.sound, strength, tune, level, pan },
    // Where it went round lies elsewhere in another part.
    ...(typeof loop === 'boolean' && { loop }),
    from: from === undefined ? inSeconds(take.from) : (from ?? undefined),
    to: to === undefined ? inSeconds(take.to) : (to ?? undefined),
  }
  const ends = Math.min(seconds, asked.to ?? seconds)
  if ((asked.from ?? 0) >= ends) {
    reader.wrong(
      path,
      `begins at ${amount(asked.from ?? 0)} s, and ${quoted(take.name)} ends at ${amount(ends)} s`,
    )
    return undefined
  }
  const part = takeOf(asked, sound)
  return { take: from === undefined ? { ...part, name: take.name } : part, path }
}

/** Which drums end which after a change. A hat that is new does what it does in every kit, unless the change says it. */
function stopsAfter(
  asked: unknown,
  { ended, was, is }: { readonly ended: Stops; readonly was: Drums; readonly is: Drums },
  reader: FieldReader,
): Stops {
  // Both say that nothing is to end anything.
  if (asked === null || JSON.stringify(asked) === '{}') return {}
  const stops = new Map(
    Object.entries(ended).flatMap(([struck, those]): [string, readonly string[]][] => {
      const left = those.filter((name) => Object.hasOwn(is, name))
      return Object.hasOwn(is, struck) && left.length > 0 ? [[struck, left]] : []
    }),
  )
  const isNew = (name: string): boolean => !Object.hasOwn(was, name)
  for (const [struck, those] of Object.entries(stopsOfHats(is))) {
    const more = those.filter((name) => isNew(struck) || isNew(name))
    if (more.length > 0) stops.set(struck, [...new Set([...(stops.get(struck) ?? []), ...more])])
  }
  const said =
    asked === undefined ? {} : stopsAsked(asked, 'change.stops', { reader, isChange: true })
  return { ...Object.fromEntries(stops), ...stopsMeant(said, is, 'change.stops', reader) }
}

/** What is different of a key, in a few words. */
function saidOf(
  { asked, key, name }: Edit,
  before: readonly OwnKey[],
  given: readonly PlannedKey[],
): string {
  if ('isGone' in asked) return `${name} is taken away`
  if ('fields' in asked) return `${name} has ${JSON.stringify(asked.fields)}`
  const takes = given.find((own) => own.key === key)?.takes ?? []
  const names = inWords(
    takes.map(({ take }) => quoted(take.name)),
    TAKES_NAMED,
  )
  return before.some((own) => own.key === key) ? `${name} is ${names}` : `${name} is new: ${names}`
}
