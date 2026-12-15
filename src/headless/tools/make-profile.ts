// The tool that measures recordings a person names, and keeps what they have in
// common as numbers to read a piece beside. What it keeps does not say whose
// they are: what they are called is told in its answer, and nowhere else.

import { type JsonObject, type JsonValue, sameJson } from '../../core/json'
import { listed, MAX_NAME } from '../names'
import { reportSound } from '../report'
import {
  lackedBy,
  type Profile,
  type ProfileTrack,
  spansOf,
  spansSaid,
  trackOf,
} from '../report/profile'
import { amount, quoted } from '../say'
import { type ToolHost } from './host'
import { type HowFar, type Order } from './making'
import { saidWhole } from './memory-works'
import { audioNamed, type NamedAudio } from './named-audio'
import {
  EVEN_MIX,
  noneCalled,
  notUnderstood,
  profileCalled,
  profileName,
  profileRecord,
  readProfile,
} from './profiles'
import { type Records } from './records'
import { type HeadlessTool, refused, type ToolAnswer, type ToolRun } from './tool'

/** What is shorter has no loudness, in seconds: that is taken over stretches this long. */
const SHORTEST = 0.4
/** With fewer recordings than this, more of them are asked for. */
const FEW = 3
/** How much of the way it is when the recordings are found. */
const FOUND = 0.1

interface Asked {
  readonly name?: string
  readonly of?: readonly string[]
  readonly add?: boolean
  readonly forget?: boolean
}

/** A recording with what is kept of it. */
interface Row {
  readonly named: NamedAudio
  readonly track: ProfileTrack
}

const asCall = (args: JsonObject): string => JSON.stringify(args)

const recordings = (count: number): string =>
  count === 1 ? 'one recording' : `${count} recordings`

/** What finds a recording again, and what it is called. */
const called = ({ id, title }: NamedAudio): string => `${id} (${quoted(title)})`

async function profiles(
  { name, of, add = false, forget = false }: Asked,
  host: ToolHost,
  run: ToolRun,
): Promise<ToolAnswer> {
  const { records, making } = host
  if (!records) return refused('Nothing is kept here, so there are no profiles.')
  if (name === undefined && !of && !add && !forget) return listAll(records)
  const title = profileName(name ?? '')
  if (title === '') {
    return refused(
      '"name" is missing: what the person calls that music. {} lists the profiles that there are.',
    )
  }
  if (title === EVEN_MIX) {
    return refused(`"${EVEN_MIX}" stands for an even mix, so no profile is called so.`)
  }
  if (title.length > MAX_NAME) {
    return refused(`A name has ${MAX_NAME} signs at most, and this one has ${title.length}.`)
  }

  if (forget) {
    return of || add
      ? refused('"forget" deletes all of a profile, and is sent with "name" and nothing else.')
      : forgotten(title, records, host)
  }
  if (!of) {
    if (add) return refused('"add" needs "of": the recordings to add.')
    const outcome = await making.join<ToolAnswer>(whileMeasured(title), run)
    if (outcome) return 'made' in outcome ? outcome.made : stillMeasuring(title, outcome.howFar)
    const profile = await profileCalled(title, records)
    return profile
      ? { text: `${lineOf(profile)}.`, data: dataOf(profile) }
      : refused(`${await noneCalled(title, records)} With "of" one is made.`)
  }

  const order: Order<ToolAnswer> = {
    ...{ name: whileMeasured(title), content: JSON.stringify(of) },
    make: (its) => measured({ title, of, add }, host, records, its),
  }
  if (!making.hasOrder(order)) {
    const before = await profileCalled(title, records)
    if (before && !add) return refused(isTaken(before))
    if (!before && add) {
      return refused(`${await noneCalled(title, records)} Without "add" a new one is made.`)
    }
  }
  const outcome = await making.order(order, run)
  return 'made' in outcome ? outcome.made : stillMeasuring(title, outcome.howFar)
}

// --- Measured and kept -----------------------------------------------------------------------------

/** Measures all of a call, and keeps it where nothing is wrong with any. */
async function measured(
  { title, of, add }: { readonly title: string } & Required<Pick<Asked, 'of' | 'add'>>,
  host: ToolHost,
  records: Records,
  { signal, onProgress }: Required<ToolRun>,
): Promise<ToolAnswer> {
  onProgress(0, 'looking for the recordings')
  const found = await Promise.all(of.map((each) => audioNamed(each, host)))
  const lost = found.flatMap((each) => ('wrong' in each ? [saidWhole(each)] : []))
  if (lost.length > 0) return notKept(lost, of.length)

  const rows: Row[] = []
  const wrong: string[] = []
  // One after another: a long one takes some hundred megabytes while it is measured.
  for (const [index, named] of found.entries()) {
    signal.throwIfAborted()
    onProgress(
      FOUND + ((1 - FOUND) * index) / found.length,
      `${index} of ${found.length} recordings are measured`,
    )
    if ('wrong' in named) continue
    const its = await trackIn(named, host, signal)
    if ('track' in its) rows.push({ named, ...its })
    else wrong.push(`${called(named)}: ${its.wrong}`)
  }
  if (wrong.length > 0) return notKept(wrong, of.length)
  return inTurn(records, () => {
    signal.throwIfAborted()
    return kept({ title, add, rows }, records)
  })
}

/** What is kept of a recording, or why there is nothing to keep. */
async function trackIn(
  { title, work, read }: NamedAudio,
  { workers }: ToolHost,
  signal: AbortSignal,
): Promise<Pick<Row, 'track'> | { readonly wrong: string }> {
  const measure = async () => {
    const { channels, sampleRate } = await read()
    const audio = { channels: channels.slice(0, 2), sampleRate }
    return (await reportSound(title, { audio }, { workers, signal })).report
  }
  try {
    // What was made here was measured when it was made.
    const { whole } = work ? work.report : await measure()
    if (whole.loudness !== null) return { track: trackOf(whole) }
    return {
      wrong:
        whole.seconds < SHORTEST
          ? `it lasts ${amount(whole.seconds)} s, and what is shorter than ${SHORTEST} s has no loudness`
          : 'nothing is heard in it',
    }
  } catch (error) {
    return { wrong: error instanceof Error ? error.message : String(error) }
  }
}

/** Keeps what was measured with what is there already. A recording that was counted before is not counted again. */
async function kept(
  {
    title,
    add,
    rows,
  }: { readonly title: string; readonly add: boolean; readonly rows: readonly Row[] },
  records: Records,
): Promise<ToolAnswer> {
  const before = await profileCalled(title, records)
  // Another call can have kept one under this name while these were measured.
  if (before && !add) return refused(isTaken(before))
  const tracks = [...(before?.tracks ?? [])]
  const lines = rows.map(({ named, track }) => {
    const isKnown = tracks.some((each) =>
      sameJson(each as unknown as JsonValue, track as unknown as JsonValue),
    )
    if (!isKnown) tracks.push(track)
    const lacks = lackedBy(track)
    const said = [
      ...(isKnown ? ['is counted already'] : []),
      ...(lacks.length > 0 ? [`has no ${listed(lacks, 'or')}`] : []),
    ]
    return `- ${called(named)}${said.length > 0 ? `, which ${listed(said)}` : ''}`
  })
  const profile = { title, tracks }
  const isMore = tracks.length > (before?.tracks.length ?? 0)
  await records.keep('profiles', title, profileRecord(profile))
  return {
    text: [
      headOf(profile, before, isMore),
      ...lines,
      `With some room on both sides the profile spans ${spansSaid(tracks)}.`,
      `${asCall({ profile: title })} in make_music or measure_audio reads a piece beside it, and each version that comes after that one.`,
      ...(tracks.length < FEW
        ? [
            `Three to ten of one kind are best, and the room narrows with each more. ${asCall({ name: title, add: true, of: ['…'] })} adds some.`,
          ]
        : []),
    ].join('\n'),
    data: dataOf(profile),
  }
}

function headOf({ title, tracks }: Profile, before: Profile | undefined, isMore: boolean): string {
  const count = recordings(tracks.length)
  if (before) {
    return isMore
      ? `${quoted(title)} is made of ${count} now.`
      : `Nothing was added: ${quoted(title)} is made of ${count}, as before.`
  }
  const what =
    tracks.length === 1 ? 'measures, and not whose it is' : 'measure, and not whose they are'
  return `${quoted(title)} is kept: what ${count} ${what}.`
}

/** What is being kept in each place, so that of two calls that add to one profile neither loses what the other has added. */
const turns = new WeakMap<Records, Promise<unknown>>()

/** Does something after all that was begun before it. */
function inTurn<T>(records: Records, work: () => Promise<T>): Promise<T> {
  const done = (turns.get(records) ?? Promise.resolve()).then(work)
  turns.set(
    records,
    done.catch(() => undefined),
  )
  return done
}

/** Deletes one, and ends what is being measured for it: that would be kept after it was to be forgotten. */
async function forgotten(
  title: string,
  records: Records,
  { making }: ToolHost,
): Promise<ToolAnswer> {
  const isEnded = making.stop(whileMeasured(title))
  if (await inTurn(records, () => records.drop('profiles', title))) {
    return {
      text: `${quoted(title)} is forgotten. What was read beside it is read beside an even mix from now on.`,
    }
  }
  return isEnded
    ? { text: `The measuring for ${quoted(title)} was ended, and nothing of it is kept.` }
    : refused(await noneCalled(title, records))
}

// --- In words --------------------------------------------------------------------------------------

/** What the measuring for a profile is called while it goes on. */
const whileMeasured = (title: string): string => `profile ${title}`

const lineOf = ({ title, tracks }: Profile): string =>
  `${quoted(title)}, ${recordings(tracks.length)}: ${spansSaid(tracks)}`

const dataOf = ({ title, tracks }: Profile): JsonObject => ({
  ...{ name: title, recordings: tracks.length },
  spans: Object.fromEntries(spansOf(tracks).map(({ figure, low, high }) => [figure, [low, high]])),
})

async function listAll(records: Records): Promise<ToolAnswer> {
  const all = (await records.all('profiles')).map(({ name, record }) => ({
    name,
    profile: readProfile(record),
  }))
  const example = asCall({
    name: 'quiet piano records',
    of: ['~/Music/one.wav', '~/Music/two.wav'],
  })
  return {
    text:
      all.length === 0
        ? `No profile was made yet. ${example} makes one of recordings that a person names.`
        : [
            `${all.length === 1 ? 'One profile is' : `${all.length} profiles are`} kept. "profile" in make_music and measure_audio reads a piece beside one.`,
            ...all.map(
              ({ name, profile }) => `- ${profile ? lineOf(profile) : notUnderstood(name)}`,
            ),
          ].join('\n'),
    data: { profiles: all.flatMap(({ profile }) => (profile ? [dataOf(profile)] : [])) },
  }
}

const isTaken = ({ title, tracks }: Profile): string =>
  `There is a profile ${quoted(title)} already, of ${recordings(tracks.length)}. "add": true adds to it, ${asCall({ name: title, forget: true })} deletes it, and another name makes another one.`

const notKept = (wrong: readonly string[], of: number): ToolAnswer =>
  refused(
    [
      `Nothing was kept: ${of === 1 ? 'the recording' : `${wrong.length} of the ${of} recordings`} cannot be measured.`,
      ...wrong.map((each) => `- ${each}`),
      `Send all of it again${of === 1 ? '' : ', with what is right in their place or without them'}.`,
    ].join('\n'),
  )

const stillMeasuring = (title: string, { done, said }: HowFar): ToolAnswer => ({
  text: [
    `${quoted(title)} is being measured: ${Math.floor(done * 100)}% is done, ${said}.`,
    `Call make_profile again with ${asCall({ name: title })} and nothing else: that waits for it, and answers with what it spans. ${asCall({ name: title, forget: true })} ends it.`,
  ].join('\n'),
  data: { making: title, done },
})

// --- The tool --------------------------------------------------------------------------------------

export const makeProfile: HeadlessTool = {
  name: 'make_profile',
  title: 'Measure recordings to read a piece beside',
  description: [
    'Measures recordings that a person names and keeps what they have in common as numbers: loudness, range, width, density and balance. A piece can then be read beside them, with "profile" in make_music or measure_audio, in place of an even mix:',
    '{"name":"quiet piano records","of":["~/Music/one.wav","~/Music/two.wav"]}',
    'Three to ten of one kind are best. Only numbers are kept: no sound, and not what the recordings are called. {"name":"quiet piano records","add":true,"of":["~/Music/three.wav"]} adds to one, {"name":"quiet piano records","forget":true} deletes it, and {} lists them.',
  ].join('\n'),
  input: {
    type: 'object',
    properties: {
      name: { type: 'string', description: 'What the person calls that music.' },
      of: {
        type: 'array',
        items: { type: 'string' },
        minItems: 1,
        maxItems: 24,
        description:
          'The recordings, named as "of" in measure_audio names one: files by their places, sounds of the library, or what was made here.',
      },
      add: { type: 'boolean', description: 'Adds "of" to the one that has this name.' },
      forget: { type: 'boolean', description: 'Deletes the one that has this name.' },
    },
    additionalProperties: false,
  },
  reach: 'open',
  run: (args, host, run) => profiles(args, host, run),
}
