// The tool that measures recordings a person names, and keeps a few figures of
// each to read a piece beside. What it keeps does not say which recordings they
// were: what they are called is told in its answer, and nowhere else. So one is
// known again by what it measures alone.

import { type JsonObject, type JsonValue, sameJson } from '../../core/json'
import { listed, MAX_NAME } from '../names'
import { reportSound } from '../report'
import {
  isSameTrack,
  lackedBy,
  oddOneOut,
  type ProfileSpan,
  spansOf,
  trackOf,
} from '../report/profile'
import { type Profile, type ProfileTrack } from '../report/profile-figures'
import { roomSaid, spansSaid } from '../report/profile-words'
import { clock, listedShort } from '../report/say'
import { amount, counted, idAndName, messageOf, quoted } from '../say'
import { type InFolder, type ToolHost } from './host'
import { type HowFar, type Making, type Order, type Outcome } from './making'
import { saidWhole } from './memory-works'
import { isPlace } from './named'
import { audioNamed, channelsSaid, type NamedAudio } from './named-audio'
import {
  EVEN_MIX,
  isBeingMeasured,
  meantIn,
  noneCalled,
  notUnderstood,
  notYet,
  notYetThere,
  profileCalled,
  profileInstead,
  profileName,
  profileRecord,
  readProfile,
  recordings,
  whileMeasured,
} from './profiles'
import { inTurn, type Records, type Unread } from './records'
import { asCall } from './say-work'
import { type HeadlessTool, refused, type ToolAnswer, type ToolRun } from './tool'
import { unreadSaid } from './unread'

/** How many recordings one call takes. */
const MOST = 24
/** How many letters the names of what lies in a folder may take. */
const NAMES_ROOM = 3000
/** What is shorter has no loudness, in seconds: that is taken over stretches this long. */
const SHORTEST = 0.4
/** With fewer recordings than this, more of them are asked for. */
const FEW = 3
/** How many of the figures in which one is unlike the others are named. */
const NAMED = 3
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
  /** What nobody could know of how it was found and measured, in sentences. */
  readonly about: readonly string[]
}

/** What came of a call for some recordings. */
interface Done {
  readonly answer: ToolAnswer
  /** What was put into the profile, or taken out of it, where the answer does not say that it failed. */
  readonly tracks: readonly ProfileTrack[]
}

/** What finds a recording again, and what it is called. */
const called = ({ id, title }: NamedAudio): string => idAndName({ id, name: title })

/** What is said of a recording, and after that what nobody could know of it. */
const withAbout = (said: string, about: readonly string[]): string =>
  about.length === 0 ? said : [/[.?!]$/.test(said) ? said : `${said}.`, ...about].join(' ')

async function profiles(
  { name, of, add = false, forget = false }: Asked,
  host: ToolHost,
  run: ToolRun,
): Promise<ToolAnswer> {
  const { records, making } = host
  if (!records) return refused('Nothing is kept here, so there are no profiles.')
  if (name === undefined && !of && !add && !forget) return listAll(records, making)
  const its = profileName(name ?? '')
  if (its === '') {
    return refused(
      '"name" is missing: what the person calls that music. {} lists the profiles that there are.',
    )
  }
  if (its === EVEN_MIX) {
    return refused(`"${EVEN_MIX}" stands for an even mix, so no profile is called so.`)
  }
  if (its.length > MAX_NAME) {
    return refused(`A name has ${MAX_NAME} signs at most, and this one has ${its.length}.`)
  }
  if (add && forget) {
    return refused('"add" puts recordings in, and "forget" takes them out. Send one of the two.')
  }
  const title = await meantIn(its, records, making)

  if (!of) {
    if (forget) return forgotten(title, records, making)
    if (add) return refused('"add" needs "of": the recordings to add.')
    const outcome = await making.join<Done>(whileMeasured(title), run)
    return outcome ? answered(title, outcome, records, making) : asItIs(title, records, making)
  }

  const named = await outOfFolders(of, host)
  if ('wrong' in named) return refused(named.wrong)
  const what: What = { ...named, title, add, forget }
  const order: Order<Done> = {
    name: whileMeasured(title),
    content: JSON.stringify(forget ? { forget: what.of } : what.of),
    make: (call) => measured(what, host, records, call),
  }
  const isBegun = making.hasOrder(order)
  const wasMade = making.isMade(order)
  if (!isBegun) {
    const before = await profileCalled(title, records)
    if (before && !add && !forget) return refused(isTaken(before))
    // The same call, sent twice at once, can have begun it while this one looked.
    if (!before && !making.hasOrder(order)) {
      if (isBeingMeasured(title, making)) {
        return refused(
          forget
            ? `${notYet(title)}, and then some can be taken out.`
            : `${notYet(title)}, and then "add": true adds to it. Another name makes another one.`,
        )
      }
      if (add || forget) {
        const none = await noneCalled(title, records, making)
        return refused(add ? `${none} Without "add" a new one is made.` : none)
      }
      // One that came to nothing is not asked for any more: from now on its name is that of this one.
      making.stop(order.name)
    }
  }
  const outcome = await making.order(order, run)
  if ('made' in outcome) {
    if (!isBegun) return outcome.made.answer
    // It was done before this call came, and undone since: this one asks for it once more. That is held no longer.
    if (wasMade && !(await isStillSo(outcome.made, what, records))) {
      return profiles({ name, of, add, forget }, host, run)
    }
  }
  return answered(title, outcome, records, making)
}

/** Whether what a call did is still so: what it put in is there, and what it took out is not. That something failed is told in any case. */
async function isStillSo(
  { answer, tracks }: Done,
  { title, forget }: What,
  records: Records,
): Promise<boolean> {
  if (answer.failed) return true
  const now = (await profileCalled(title, records))?.tracks ?? []
  return forget
    ? !tracks.some((track) => isAmong(now, track))
    : tracks.every((track) => isAmong(now, track))
}

/** What a name stands for now. */
async function asItIs(title: string, records: Records, making: Making): Promise<ToolAnswer> {
  const profile = await profileCalled(title, records)
  return profile
    ? { text: `${lineOf(profile)}.`, data: dataOf(profile) }
    : refused(`${await noneCalled(title, records, making)} With "of" one is made.`)
}

/**
 * The answer to a call that waits for what an earlier one began. That can be
 * done for long, and more can have come to the profile since: then it is told
 * as it is now.
 */
async function answered(
  title: string,
  outcome: Outcome<Done>,
  records: Records,
  making: Making,
): Promise<ToolAnswer> {
  if ('howFar' in outcome) {
    const isThere = (await records.get('profiles', title)) !== undefined
    return stillMeasuring(title, outcome.howFar, isThere)
  }
  const { answer } = outcome.made
  if (answer.failed) return answer
  const now = await asItIs(title, records, making)
  return sameJson(answer.data, now.data) ? answer : now
}

// --- What lies in a folder -------------------------------------------------------------------------

/** The recordings that a call names. */
interface Recordings {
  readonly of: readonly string[]
  /** Whether some of them are there for the folder they lie in, and nobody was told what they are called. */
  readonly isInFolder: boolean
  /** What is said of the folders in those: what lies in them is not among the recordings. */
  readonly leftOut: readonly string[]
}

/** Something that a call names, with what lies in it where it is a folder. */
interface Found {
  readonly place: string
  readonly inIt?: InFolder
}

/** What a call names, each folder as the sound files that lie in it, or why that is not to be had. */
async function outOfFolders(
  of: readonly string[],
  host: ToolHost,
): Promise<Recordings | { readonly wrong: string }> {
  const found = await Promise.all(
    of.map(async (each): Promise<Found> => {
      const place = each.trim()
      return { place, inIt: isPlace(place) ? await host.openFolder?.(place) : undefined }
    }),
  )
  const folders = found.flatMap(({ place, inIt }) =>
    inIt ? [{ name: JSON.stringify(place), ...inIt }] : [],
  )
  if (folders.length === 0) return { of, isInFolder: false, leftOut: [] }
  const empty = folders.filter(({ sounds }) => sounds.length === 0)
  if (empty.length > 0) return { wrong: empty.map(noneIn).join('\n') }

  const all = found.flatMap(({ place, inIt }, n) =>
    inIt ? inIt.sounds.map((name) => placeIn(place, name)) : [of[n]],
  )
  if (all.length <= MOST)
    return { of: all, isInFolder: true, leftOut: await leftOutOf(found, host) }
  const room = NAMES_ROOM / folders.length
  const lines = folders.map(
    ({ name, sounds }) =>
      `- ${name} has ${counted(sounds.length, 'sound file')}: ${namesSaid(sounds, room)}`,
  )
  const wrong = `These are ${all.length} recordings, and one call takes ${MOST} at most. Three to ten of one kind are best, so name those by their places.`
  return { wrong: [wrong, ...lines].join('\n') }
}

/** The place of a folder without what it ends with. */
const bare = (folder: string): string => folder.replace(/[\\/]+$/, '')

/** The place of something that lies in a folder. */
const placeIn = (folder: string, name: string): string => `${bare(folder)}/${name}`

/**
 * What is said of the folders in those that a call names, of which nothing is
 * taken but what it names besides. One that it names itself, or all that lies
 * in it, was not left out.
 */
async function leftOutOf(
  found: readonly Found[],
  { openFolder, wholePlace = bare }: ToolHost,
): Promise<readonly string[]> {
  // The name of something that was made here is no place, and lies in no folder.
  const named = found.flatMap(({ place }) => (isPlace(place) ? [wholePlace(place)] : []))
  /** Whether something in a folder is named. */
  const hasNamed = (folder: string): boolean =>
    named.some((each) => each.startsWith(folder) && /[\\/]/.test(each[folder.length]))
  const isNamed = async (place: string): Promise<boolean> => {
    const whole = wholePlace(place)
    if (named.includes(whole)) return true
    const inIt = hasNamed(whole) ? await openFolder?.(place) : undefined
    const names = inIt ? [...inIt.sounds, ...inIt.folders] : []
    const each = await Promise.all(names.map((name) => isNamed(placeIn(place, name))))
    return names.length > 0 && each.every(Boolean)
  }
  const left = await Promise.all(
    found.map(async ({ place, inIt }) => {
      const each = (inIt?.folders ?? []).map(async (name) =>
        (await isNamed(placeIn(place, name))) ? [] : [name],
      )
      return { place, names: (await Promise.all(each)).flat() }
    }),
  )
  const those = left.filter(({ names }) => names.length > 0)
  return those.map(({ place, names }) => {
    const [its, were, them] =
      names.length === 1 ? ['The folder', 'was', 'it'] : ['The folders', 'were', 'them']
    const isPart = names.some((name) => hasNamed(wholePlace(placeIn(place, name))))
    const but = isPart ? `, but for what was named of ${them}` : ''
    return `${its} ${namesSaid(names, NAMES_ROOM / those.length)} in ${JSON.stringify(place)} ${were} left out${but}: name ${them} as well`
  })
}

/** What is said of a folder that has no sound file, with the folders in it that may have some. How many have none is told, and not what they are called. */
function noneIn({
  name,
  folders,
  others = 0,
  unseen = 0,
}: InFolder & { readonly name: string }): string {
  const cut = cutShort(unseen, others)
  if (folders.length === 0) {
    const none =
      others === 0
        ? 'no folder'
        : `none was found in ${others === 1 ? 'the folder' : `the ${others} folders`} in it${cut}`
    return `There is no sound file in ${name}, and ${none}. Name ${cut ? 'one further in by its place' : 'another one'}, or the files.`
  }
  const [its, have] = folders.length === 1 ? ['The folder', 'has'] : ['The folders', 'have']
  return [
    `There is no sound file in ${name} itself.`,
    `${its} in it${others === 0 ? '' : ` that ${have} some`}: ${namesSaid(folders)}.`,
    'Name one of them by its place, or the files.',
    ...(others === 0
      ? []
      : [
          `In the ${others === 1 ? 'other one' : `${others} others`} none was found${cut}${cut && ', so one further in can be named too'}.`,
        ]),
  ].join(' ')
}

/** Behind the folders in which none was found: how many of them were not looked into to the end, or nothing where all were. */
function cutShort(unseen: number, others: number): string {
  if (unseen === 0) return ''
  if (others === 1) return ', but it was not looked into to the end'
  const not = unseen === 1 ? 'one of them was not' : `${unseen} of them were not`
  return `, but ${unseen === others ? 'none of them was' : not} looked into to the end`
}

/** As many of some names as there is room for, and how many more there are. Each is told whole, since it is sent again. */
function namesSaid(names: readonly string[], room = NAMES_ROOM): string {
  const written = names.map((name) => JSON.stringify(name))
  let [left, most] = [room, 0]
  for (const name of written) {
    left -= name.length + 2
    if (left < 0) break
    most += 1
  }
  return listedShort(written, Math.max(1, most))
}

// --- Measured and kept -----------------------------------------------------------------------------

/** What a call has done with some recordings. */
interface What extends Recordings {
  readonly title: string
  readonly add: boolean
  /** Whether they are taken out of the profile, and not put into it. */
  readonly forget: boolean
}

/** Measures all of a call, and keeps it where nothing is wrong with any. */
async function measured(
  what: What,
  host: ToolHost,
  records: Records,
  { signal, onProgress }: Required<ToolRun>,
): Promise<Done> {
  const { of, forget } = what
  const rows: Row[] = []
  const done = (answer: ToolAnswer): Done => ({ answer, tracks: rows.map(({ track }) => track) })
  onProgress(0, 'looking for the recordings')
  const found = await Promise.all(of.map((each) => audioNamed(each, host)))
  const lost = await Promise.all(
    found.map(async (each, n) => {
      if (!('wrong' in each)) return undefined
      const instead = await profileInstead(of[n], host)
      return instead ? `${instead.said} Name its recordings themselves.` : saidWhole(each)
    }),
  )
  if (lost.some((each) => each !== undefined)) return done(await notKept(lost, what, records))

  const wrong: (string | undefined)[] = []
  // One after another: a long one takes some hundred megabytes while it is measured.
  for (const [index, named] of found.entries()) {
    signal.throwIfAborted()
    onProgress(
      FOUND + ((1 - FOUND) * index) / found.length,
      `${index} of ${found.length} recordings are measured`,
    )
    if ('wrong' in named) continue
    const { about, ...its } = await trackIn(named, host, signal)
    if ('track' in its) rows.push({ named, about, ...its })
    wrong.push('wrong' in its ? withAbout(`${called(named)}: ${its.wrong}`, about) : undefined)
  }
  if (wrong.some((each) => each !== undefined)) return done(await notKept(wrong, what, records))
  return inTurn(records, async () => {
    signal.throwIfAborted()
    return done(await (forget ? takenOut : kept)(what, rows, records))
  })
}

/**
 * What is kept of a recording, or why there is nothing to keep. Both come with
 * which one was taken, where another could have been meant, and with how many
 * of its channels were measured, where that is not all.
 */
async function trackIn(
  { id, title, said, work, read }: NamedAudio,
  { workers }: ToolHost,
  signal: AbortSignal,
): Promise<Pick<Row, 'about'> & (Pick<Row, 'track'> | { readonly wrong: string })> {
  const about = said === undefined ? [] : [`${said}.`]
  const measure = async () => {
    const { channels, sampleRate } = await read()
    about.push(...channelsSaid(id, channels))
    const audio = { channels: channels.slice(0, 2), sampleRate }
    return (await reportSound(title, { audio }, { workers, signal })).report
  }
  try {
    // What was made here was measured when it was made.
    const { whole } = work ? work.report : await measure()
    if (whole.loudness !== null) return { about, track: trackOf(whole) }
    return {
      about,
      wrong:
        whole.seconds < SHORTEST
          ? `it lasts ${amount(whole.seconds)} s, and what is shorter than ${SHORTEST} s has no loudness`
          : 'nothing is heard in it',
    }
  } catch (error) {
    return { about, wrong: messageOf(error) }
  }
}

const isAmong = (tracks: readonly ProfileTrack[], track: ProfileTrack): boolean =>
  tracks.some((each) => isSameTrack(each, track))

/** Keeps what was measured with what is there already. A recording that was counted before is not counted again. */
async function kept(
  { title, add, leftOut }: What,
  rows: readonly Row[],
  records: Records,
): Promise<ToolAnswer> {
  const before = await profileCalled(title, records)
  // Another call can have kept one under this name while these were measured.
  if (before && !add) return refused(isTaken(before))
  const tracks = [...(before?.tracks ?? [])]
  const lines = rows.map(({ named, track, about }) => {
    const isKnown = isAmong(tracks, track)
    if (!isKnown) tracks.push(track)
    const lacks = lackedBy(track)
    const said = [
      ...(isKnown ? ['is counted already'] : []),
      ...(lacks.length > 0 ? [`has no ${listed(lacks, 'or')}`] : []),
    ]
    const line = `- ${called(named)}${said.length > 0 ? `, which ${listed(said)}` : ''}`
    return withAbout(line, about)
  })
  const profile = { title, tracks }
  await records.keep('profiles', title, profileRecord(profile))
  const isMore = tracks.length > (before?.tracks.length ?? 0)
  return madeOf(
    profile,
    headOf(profile, before),
    [...lines, ...leftOut.map((each) => `${each}, with "add".`)],
    isMore ? oddSaid(profile, rows) : [],
  )
}

/**
 * That one of them is unlike the others, where it is, with the call that takes
 * it out. One that this call did not name is known by how long it lasts alone.
 */
function oddSaid({ title, tracks }: Profile, rows: readonly Row[]): readonly string[] {
  const odd = oddOneOut(tracks)
  if (!odd) return []
  const { track, outside } = odd
  const its = rows.find((row) => isSameTrack(row.track, track))?.named
  const which = its ? called(its) : `One that was there before, ${clock(track.seconds)} long,`
  const figures = listedShort(
    outside.map(({ figure }) => figure),
    NAMED,
  )
  const out = asCall({ name: title, forget: true, of: [its?.id ?? '…'] })
  return [
    `${which} lies outside the others in ${figures}, and what lies between it and them counts as near enough now. ${out} takes it out.`,
  ]
}

/** Takes recordings out of a profile and leaves the others, or says why nothing was taken out. */
async function takenOut(
  { title }: What,
  rows: readonly Row[],
  records: Records,
): Promise<ToolAnswer> {
  const before = await profileCalled(title, records)
  // Another call can have deleted it while these were measured.
  if (!before) return refused(`There is no profile ${quoted(title)} any more.`)
  const others = rows.filter(({ track }) => !isAmong(before.tracks, track))
  if (others.length > 0) {
    return notTakenOut(
      others.map(({ named, about }) => withAbout(`${called(named)} is not one of them`, about)),
      before,
    )
  }
  const taken = rows.map(({ track }) => track)
  const profile = { title, tracks: before.tracks.filter((track) => !isAmong(taken, track)) }
  if (profile.tracks.length === 0) {
    return refused(
      `Nothing was taken out: that would leave none of ${quoted(title)}. ${asCall({ name: title, forget: true })} deletes it.`,
    )
  }
  await records.keep('profiles', title, profileRecord(profile))
  const isOne = rows.length === 1
  const back = asCall({ name: title, add: true, of: isOne ? [rows[0].named.id] : ['…'] })
  return madeOf(profile, headOf(profile, before), [
    ...rows.map(({ named, about }) => withAbout(`- ${called(named)}, which was taken out`, about)),
    // It can have been put in as another file, which whoever takes out a copy of that may not mean.
    `What measures the same is one recording here, so ${isOne ? 'it is out of the set whatever it was named as when it was' : 'they are out of the set whatever they were named as when they were'} added. ${back} brings ${isOne ? 'it' : 'one'} back.`,
  ])
}

/**
 * What is told of a profile that was made or changed: what became of it, of each
 * recording of the call, what they measure, and what there is to say `about` that.
 */
const madeOf = (
  profile: Profile,
  head: string,
  lines: readonly string[],
  about: readonly string[] = [],
): ToolAnswer => {
  const { title, tracks } = profile
  return {
    text: [
      head,
      ...lines,
      `What ${tracks.length === 1 ? 'it measures' : 'they measure'}: ${reachedSaid(tracks)}.`,
      ...about,
      `${asCall({ profile: title })} in make_music reads a piece and each version after it beside that. In measure_audio it does so once.`,
      ...(tracks.length < FEW
        ? [
            `Three to ten of one kind are best, and the room narrows with each more. ${asCall({ name: title, add: true, of: ['…'] })} adds some.`,
          ]
        : []),
    ].join('\n'),
    data: dataOf(profile),
  }
}

function headOf({ title, tracks }: Profile, before: Profile | undefined): string {
  const count = recordings(tracks.length)
  if (before) {
    return tracks.length === before.tracks.length
      ? `Nothing was added: ${quoted(title)} is made of ${count}, as before.`
      : `${quoted(title)} is made of ${count} now.`
  }
  const what =
    tracks.length === 1 ? 'measures, and not whose it is' : 'measure, and not whose they are'
  return `${quoted(title)} is kept: what ${count} ${what}.`
}

/** Deletes one, and ends what is being measured for it: that would be kept after it was to be forgotten. */
async function forgotten(title: string, records: Records, making: Making): Promise<ToolAnswer> {
  const isEnded = making.stop(whileMeasured(title))
  if (await inTurn(records, () => records.drop('profiles', title))) {
    return {
      text: `${quoted(title)} is forgotten. A piece that goes by it is read beside an even mix until there is a profile of that name again.`,
    }
  }
  return isEnded
    ? { text: `The measuring for ${quoted(title)} was ended, and nothing of it is kept.` }
    : refused(await noneCalled(title, records, making))
}

// --- In words --------------------------------------------------------------------------------------

/** What recordings reached themselves, and how far past that a piece is near enough to them. */
const reachedSaid = (tracks: Profile['tracks']): string =>
  `${spansSaid(tracks)}. What lies past that by up to ${roomSaid(tracks)} is near enough`

const lineOf = ({ title, tracks }: Profile): string =>
  `${quoted(title)}, ${recordings(tracks.length)}: ${reachedSaid(tracks)}`

function dataOf({ title, tracks }: Profile): JsonObject {
  const spans = spansOf(tracks)
  const each = (said: (span: ProfileSpan) => JsonValue): JsonObject =>
    Object.fromEntries(spans.map((span) => [span.figure, said(span)]))
  return {
    ...{ name: title, recordings: tracks.length },
    spans: each(({ low, high }) => [low, high]),
    room: each(({ room }) => room),
  }
}

async function listAll(records: Records, making: Making): Promise<ToolAnswer> {
  const missed: Unread[] = []
  const all = (await records.all('profiles', (each) => missed.push(each))).map(
    ({ name, record }) => ({ name, profile: readProfile(record) }),
  )
  const unread = unreadSaid('profiles', missed)
  const measuredNow = notYetThere(
    making,
    all.map(({ name }) => name),
  )
  const example = asCall({
    name: 'quiet piano records',
    of: ['~/Music/one.wav', '~/Music/two.wav'],
  })
  const none =
    measuredNow.length > 0
      ? 'No profile is kept yet.'
      : `No profile is kept. ${example} makes one of recordings that a person names.`
  const count = all.length === 1 ? 'One profile is' : `${all.length} profiles are`
  // The line on one that cannot be read stands in the place of saying that there is none.
  const head =
    all.length === 0
      ? unread.length === 0 && none
      : [
          `${count} kept. "profile" in make_music and measure_audio reads a piece beside one.`,
          `Which recordings it was made of is kept nowhere on purpose: measure_audio ${asCall({ of: '…', profile: '…' })} says whether one is among them.`,
        ].join(' ')
  return {
    text: [
      ...unread,
      ...(head ? [head] : []),
      ...all.map(({ name, profile }) => `- ${profile ? lineOf(profile) : notUnderstood(name)}`),
      ...measuredNow.map((each) => `- ${each}`),
    ].join('\n'),
    data: { profiles: all.flatMap(({ profile }) => (profile ? [dataOf(profile)] : [])) },
  }
}

const isTaken = ({ title, tracks }: Profile): string =>
  `There is a profile ${quoted(title)} already, of ${recordings(tracks.length)}. "add": true adds to it, "forget": true takes out what is in "of", ${asCall({ name: title, forget: true })} deletes it, and another name makes another one.`

/** The answer where some of a call cannot be measured. `wrong` says of each what is wrong with it, where something is. */
async function notKept(
  wrong: readonly (string | undefined)[],
  { title, of, isInFolder, leftOut, forget }: What,
  records: Records,
): Promise<ToolAnswer> {
  const said = wrong.flatMap((each) => each ?? [])
  const before = forget && (await profileCalled(title, records))
  if (before) return notTakenOut(said, before)
  const right = of.filter((_, n) => wrong[n] === undefined)
  const again = `Send all of it again${of.length === 1 ? '' : ', with what is right in their place or without them'}`
  return refused(
    [
      `Nothing was kept: ${of.length === 1 ? 'the recording' : `${said.length} of the ${of.length} recordings`} cannot be measured.`,
      ...said.map((each) => `- ${each}`),
      ...leftOut.map((each) => `${each}.`),
      isInFolder && right.length > 0 ? `${again}: "of": ${JSON.stringify(right)}` : `${again}.`,
    ].join('\n'),
  )
}

/** The answer where something that is to be taken out of a profile is not to be found in it. */
const notTakenOut = (wrong: readonly string[], { title, tracks }: Profile): ToolAnswer =>
  refused(
    [
      `Nothing was taken out of ${quoted(title)}, which is made of ${recordings(tracks.length)}.`,
      ...wrong.map((each) => `- ${each}`),
      'What they are called is not kept. One is known by its file alone, so name that by its place, or ask the person where it is. A file that was changed since is another one.',
    ].join('\n'),
  )

/** `isThere` says that something is kept under that name already, which is then being added to. */
const stillMeasuring = (title: string, { done, said }: HowFar, isThere: boolean): ToolAnswer => ({
  text: [
    `${quoted(title)} is being measured: ${Math.floor(done * 100)}% is done, ${said}.`,
    `Call make_profile again with ${asCall({ name: title })} and nothing else: that waits for it, and answers with what it spans. ${asCall({ name: title, forget: true })} ends it${isThere ? ', and deletes all of the profile that is there already' : ''}.`,
  ].join('\n'),
  data: { making: title, done },
})

// --- The tool --------------------------------------------------------------------------------------

export const makeProfile: HeadlessTool = {
  name: 'make_profile',
  title: 'Measure recordings to read a piece beside',
  description: [
    'Measures recordings that a person names and keeps a few figures of each: its loudness, range, width, density, balance and length. A piece can then be read beside them, with "profile" in make_music, in place of an even mix:',
    '{"name":"quiet piano records","of":["~/Music/one.wav","~/Music/two.wav"]}',
    'Three to ten of one kind are best. No sound is kept, and not what the recordings are called. {"name":"quiet piano records","add":true,"of":["~/Music/three.wav"]} adds to one, {"name":"quiet piano records","forget":true,"of":["~/Music/two.wav"]} takes that out again, {"name":"quiet piano records","forget":true} deletes it, and {} lists them.',
  ].join('\n'),
  input: {
    type: 'object',
    properties: {
      name: { type: 'string', description: 'What the person calls that music.' },
      of: {
        type: 'array',
        items: { type: 'string' },
        minItems: 1,
        maxItems: MOST,
        description:
          'The recordings, named as "of" in measure_audio names one: files by their places, sounds of the library, or what was made here. A folder stands for the sound files that lie in it.',
      },
      add: { type: 'boolean', description: 'Adds "of" to the one that has this name.' },
      forget: {
        type: 'boolean',
        description:
          'Takes "of" out of the one that has this name, or without it deletes that one.',
      },
    },
    additionalProperties: false,
  },
  reach: 'open',
  deletes: true,
  run: (args, host, run) => profiles(args, host, run),
}
