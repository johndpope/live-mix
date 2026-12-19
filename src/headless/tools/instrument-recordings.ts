// The recordings that an instrument is made of: found in the library by what a
// call names them, looked at for whether each is one stroke, and read to be
// measured. They lie where they lie, and stay as they are.

import { type PlanarAudio } from '../../core/render/encode'
import { type Measured, SURE } from '../../library/instruments/even'
import { partName, type Take } from '../../library/instruments/own'
import { movedOn } from '../../library/instruments/stroke'
import { type LibrarySound } from '../../library/types'
import { type FieldReader } from '../fields'
import { counted, idAndName, quoted } from '../say'
import { type ToolHost } from './host'
import { type AskedTake } from './instrument-fields'
import { type ToolLibrary } from './library'
import { sideBySide } from './make-sound'
import { entryNamed, placeOf, recordingNamed } from './named'
import { type Known, nearestLying } from './named-units'
import { placeNamed } from './packs'
import { type Rejected } from './rejected'
import { recordingInside } from './rejected-parts'
import { secondsSaid } from './say-entry'
import { withoutItsName } from './sound-names'
import { type ToolRun } from './tool'

/** What a recording is to be in the instrument. */
export type Part = 'drum' | 'note'

/** What recordings are looked for in, and what is told of it. */
export interface Finding {
  readonly host: ToolHost
  readonly library: ToolLibrary
  readonly reader: FieldReader
  /** What the instrument is to be called. */
  readonly name: string
  /** What a person said no to, which is taken where it is named, and offered to nobody. */
  readonly rejected: Rejected
}

/** A recording that is longer than this is no one stroke, in seconds. A note can be held. */
const LONGEST: Readonly<Record<Part, number>> = { drum: 20, note: 60 }
/** Nor is one that is struck this often. A clap is several strokes, and so is a flam. */
const MANY = 6
/** One that is struck less often than once in so many seconds is a song, as far as anybody can tell, and nobody could tell the drums in it. */
const ONE_IN_SEC = 10
/** A stroke that stands for an example is as long as this at least, and at most, in seconds. It begins a little before it is heard. */
const [LEAST_SEC, MOST_SEC] = [0.1, 2]
const BEFORE_SEC = 0.01
/** So many are told of that are like one that is not there. What its words find is like it from so much on. */
const NEAREST = 3
const LIKE = 0.5
/** So many names that lead to more than one sound are told of by themselves: a folder can have all of its sounds in two kinds of files. */
const CHOICES = 3

// --- Found in the library --------------------------------------------------------------------

/** The sounds that some takes are of. What cannot be had, or is no stroke, is told of where it stands in the call. */
export async function soundsOf(
  takes: readonly AskedTake[],
  part: Part,
  finding: Finding,
): Promise<ReadonlyMap<AskedTake, LibrarySound>> {
  const { library, reader, name } = finding
  const found = await Promise.all(
    takes.map(async (take) => ({ take, its: await soundNamed(take.sound, part, finding) })),
  )
  const sounds = new Map<AskedTake, LibrarySound>()
  const chosen: { readonly path: string; readonly said: string; readonly sound: LibrarySound }[] =
    []
  for (const { take, its } of found) {
    const { path } = take
    if ('wrong' in its) {
      reader.wrong(path, its.wrong, its.near)
      continue
    }
    const { sound, said } = its
    if (said !== undefined) chosen.push({ path, said, sound })
    const wrong = whyNoStroke(sound, take, { part, name })
    if (wrong === undefined) sounds.set(take, sound)
    else reader.wrong(path, wrong)
  }
  const isMany = chosen.length > CHOICES + 1
  for (const { path, said } of isMany ? chosen.slice(0, CHOICES) : chosen) reader.mended(path, said)
  if (isMany) {
    const { path, sound } = chosen[CHOICES]
    const more = `${chosen.length - CHOICES} more names lead to a sound in the same way`
    const one = quoted(placeOf(library, sound))
    reader.mended(path, `${more}. One file is meant by its folder and its name, such as ${one}`)
  }
  return sounds
}

/** The recording that a name leads to, or why it leads to none and what does. */
export type NamedSound =
  | { readonly sound: LibrarySound; readonly said?: string }
  | { readonly wrong: string; readonly near?: readonly string[] }

/** What a drum or a note is said to be. */
const ONE: Readonly<Record<Part, string>> = {
  drum: 'a drum is a recording',
  note: 'a note is a recording',
}

/** The recording of the library that is called so, by its id, its name or where it lies. */
export async function soundNamed(
  written: string,
  part: Part,
  { host, library, rejected }: Pick<Finding, 'host' | 'library' | 'rejected'>,
): Promise<NamedSound> {
  const asked = await withoutItsName(written)
  const isOut: Known['isOut'] = (its) => rejected.by(its) !== undefined
  const found = await recordingNamed(library, asked, isOut)
  if (found && 'wrong' in found) return found
  if (found?.entry.type === 'sound') {
    const missing = await library.missing(found.entry.id)
    if (!missing) return { sound: found.entry, said: found.said }
    const near = missing.near.filter((id) => rejected.by({ id }) === undefined)
    const looks = 'add_sounds looks through a folder, also through one that it knows.'
    return { wrong: `${missing.said} ${looks}`, near: asWritten(library, near) }
  }
  const other = await entryNamed(library, asked)
  if (other && 'entry' in other && other.entry.type === 'instrument') {
    const one = await recordingInside(other.entry, library, rejected)
    const such = one ? `, such as ${idAndName(one)}, which is one of its own` : ''
    return { wrong: `${quoted(asked)} is an instrument, and ${ONE[part]}${such}` }
  }
  const made = await host.works.open(asked)
  if ('work' in made && made.work.kind === 'sound') {
    const { name, files } = made.work
    const file = files?.audio.at(0)
    const where = file === undefined ? '' : ` with ${JSON.stringify({ folder: folderOf(file) })}`
    return {
      wrong: `${name} was made with make_sound, and ${ONE[part]} of the library. add_sounds${where} takes it in`,
    }
  }
  const place = await placeNamed(library, asked)
  if ('within' in place && (place.within.whole || place.within.path === '')) {
    return {
      wrong: `${quoted(asked)} is a folder, and ${ONE[part]}. sound_folders with ${JSON.stringify({ in: asked })} tells what lies in it`,
    }
  }
  return {
    // A file can lie in a folder of the library and still be none of its sounds, such as one that is too long.
    wrong: `the library has no recording called ${quoted(asked)}. find_sounds finds one by words, and add_sounds with the folder it lies in takes it in or tells why it was passed over`,
    near: asWritten(library, await nearestTo(asked, library, { host, isOut })),
  }
}

/** Those that can have been meant: first what is written much like it, by the folders before it, and then what its words find. */
async function nearestTo(
  asked: string,
  library: ToolLibrary,
  known: Pick<Known, 'host' | 'isOut'>,
): Promise<string[]> {
  const { hits } = await library.search({ text: asked, type: 'sound', limit: Infinity })
  const offered = hits.filter(({ entry, away }) => !away && !known.isOut(entry))
  const entries = offered.map(({ entry }) => entry)
  const units = entries.map(({ id, name }) => ({ what: 'sound' as const, id, name }))
  const written = nearestLying(asked, units, { ...known, entries }).map(({ id }) => id)
  const found = offered.filter(({ meets }) => meets >= LIKE).map(({ entry }) => entry.id)
  return [...new Set([...written, ...found])].slice(0, NEAREST)
}

const folderOf = (file: string): string => file.replace(/[\\/][^\\/]*$/, '')

/** Entries as a call can name them, with what they are called. */
const asWritten = (library: ToolLibrary, ids: readonly string[]): string[] =>
  ids.flatMap((id) => {
    const entry = library.get(id)
    return entry ? [idAndName({ id, name: entry.name })] : []
  })

// --- One stroke --------------------------------------------------------------------------------

/**
 * Why a recording is not one stroke, with one that is in it and what finds the
 * others. A part that is asked for is taken as it is, whatever is in it.
 */
function whyNoStroke(
  sound: LibrarySound,
  { sound: asked, from, to }: AskedTake,
  { part, name }: { readonly part: Part; readonly name: string },
): string | undefined {
  const { seconds, onsetsSec } = sound.heard
  const [called, long] = [quoted(sound.name), secondsSaid(seconds)]
  if (from !== undefined && from >= seconds) {
    return `begins ${from} s into ${called}, which is ${long} long`
  }
  if (from !== undefined || to !== undefined) return undefined
  const strokes = onsetsSec.length
  const isPlayed = strokes > 1 && seconds < ONE_IN_SEC * strokes
  // A note that is held can swell again and again, as one does that is blown with a tremble.
  // The library has no note for what is several.
  const isOneNote = part === 'note' && sound.note !== null
  const isLoop = isPlayed && (isCalledLoop(sound) || (!isOneNote && isHeardToABeat(sound)))
  if (!isLoop && seconds <= LONGEST[part] && (strokes < MANY || isOneNote)) return undefined
  // As many as were heard. Of what stays as loud all through, some never are.
  const inIt = strokes > 1 ? ` with ${counted(strokes, 'stroke')} heard in it` : ''
  const one = JSON.stringify({ sound: asked, ...strokeOf(sound.heard) })
  const all = JSON.stringify({ name, of: asked, check: true })
  const tells =
    part === 'drum'
      ? 'tells the drums in it, where it plays drums'
      : 'tells which notes in it can be used'
  const others = isPlayed || part === 'note' ? `${all} ${tells}` : 'find_sounds finds one by words'
  // A roll can well be what was meant.
  const isRoll = part === 'drum' && !isLoop && seconds <= LONGEST.drum
  const whole = isRoll ? `. ${JSON.stringify({ sound: asked, from: 0 })} takes it whole` : ''
  return `${called} is ${isLoop ? `a loop of ${long}` : `${long} long`}${inIt}, and a ${part} is one stroke, such as ${one}. ${others}${whole}`
}

/** Whether it goes round by its name, by its file, or because somebody said so. */
export const isCalledLoop = ({ loop }: LibrarySound): boolean => loop.value && loop.from !== 'sound'

/** Whether it goes round or is a beat, by whatever the library has that from. */
export const isLoopOrBeat = ({ loop, family }: LibrarySound): boolean =>
  loop.value || family.value === 'beat'

/** Whether it is heard to go round to a beat. What is held steadily goes round as well, and has none. */
const isHeardToABeat = ({ loop, tempo }: LibrarySound): boolean =>
  loop.value && tempo !== null && tempo.sure >= SURE

/** The first stroke that has some time to itself. */
function strokeOf({ seconds, onsetsSec }: LibrarySound['heard']): { from: number; to: number } {
  const hundredth = (value: number): number => Math.round(100 * value) / 100
  const begins = onsetsSec.length > 0 ? onsetsSec : [0]
  const strokes = begins.map((from, i) => ({
    from: hundredth(Math.max(0, from - BEFORE_SEC)),
    to: hundredth(Math.min(from + MOST_SEC, begins.at(i + 1) ?? seconds) - BEFORE_SEC),
  }))
  return strokes.find(({ from, to }) => to - from >= LEAST_SEC) ?? strokes[0]
}

// --- As a take ---------------------------------------------------------------------------------

/** A recording as the instrument has it, with the part of it that is played in frames. */
export function takeOf(asked: AskedTake, { id, name, heard }: LibrarySound): Take {
  const { from = 0, to, strength, tune, level, pan, loop } = asked
  const frames = (sec: number): number => Math.round(sec * heard.sampleRate)
  return {
    sound: id,
    name: from > 0 ? partName(name, from) : name,
    ...(from > 0 && { from: frames(from) }),
    ...(to !== undefined && to < heard.seconds && { to: frames(to) }),
    ...(strength && { strength }),
    ...(tune !== undefined && { tune }),
    ...(level !== undefined && { level }),
    ...(pan !== undefined && { pan }),
    ...(loop !== undefined && { loop }),
  }
}

// --- Measured ----------------------------------------------------------------------------------

/** A take that is to be measured. `stays` says that it was in the instrument before, and `moved` that it is tuned by other half steps now. */
export interface Unmeasured extends Pick<Measured, 'take' | 'stays' | 'moved' | 'wasIn'> {
  /** The note that it is said to be, where it is one. */
  readonly said?: number
}

/**
 * Measures some takes. Each recording is read once, and as many at a time as
 * there are threads. One that cannot be read is left unmeasured where it was
 * there before, and ends the work where it is new.
 */
export async function measured<One extends Unmeasured>(
  takes: readonly One[],
  library: Pick<ToolLibrary, 'audio'>,
  { workers }: Pick<ToolHost, 'workers'>,
  { signal, onProgress }: Required<ToolRun>,
): Promise<readonly (One & Measured)[]> {
  const bySound = new Map<string, One[]>()
  for (const one of takes) {
    bySound.set(one.take.sound, [...(bySound.get(one.take.sound) ?? []), one])
  }
  const found = new Map<One, Omit<Measured, keyof Unmeasured>>()
  const sounds = [...bySound]
  let done = 0
  await sideBySide(sounds.length, workers.width, signal, async (index, ended) => {
    const [id, those] = sounds[index]
    const audio = await library.audio(id).catch((error: unknown) => {
      if (those.every(({ stays }) => stays)) return undefined
      throw error
    })
    if (audio) {
      const { channels, sampleRate } = audio
      for (const one of those) {
        const { said } = one
        const its = await workers.run(
          'stroke',
          { ...partOf(audio, one.take), said },
          { signal: ended },
        )
        const { from: before = 0 } = one.take
        const { letGo } = its
        const stroke = {
          ...{ ...its, from: before + its.from, to: before + its.to },
          ...(letGo && { letGo: movedOn(letGo, before) }),
        }
        found.set(one, { stroke, frames: channels[0].length, sampleRate })
      }
    }
    done += 1
    onProgress(done / sounds.length, `${done} of ${counted(sounds.length, 'recording')} measured`)
  })
  return takes.map((one) => ({ ...one, ...found.get(one) }))
}

/** The part of a recording that a take plays, with samples of its own: a thread is sent all that lies behind them. */
function partOf({ channels, sampleRate }: PlanarAudio, { from, to }: Take): PlanarAudio {
  if (from === undefined && to === undefined) return { channels, sampleRate }
  return { channels: channels.map((channel) => channel.slice(from, to)), sampleRate }
}
