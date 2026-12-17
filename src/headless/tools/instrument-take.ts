// An instrument out of one recording that somebody played: its strokes are
// found, and the clean ones are what the instrument is made of. What cannot be
// used is told with its reason, and so is a recording that has something else
// in it than notes, with what can be made of that.

import { type PlanarAudio } from '../../core/render/encode'
import { noteName } from '../../library/entry'
import { type MeasuredKey } from '../../library/instruments/even'
import { leftOutSaid } from '../../library/instruments/left-out'
import { LEAST_HELD_SEC } from '../../library/instruments/let-go'
import { partName } from '../../library/instruments/own'
import { inWords } from '../../library/instruments/sentences'
import { type Stroke } from '../../library/instruments/stroke'
import { type FoundDrum, type FoundStrokes } from '../../library/instruments/strokes'
import { type Ending, endingOf } from '../../library/instruments/struck'
import { type LibrarySound } from '../../library/types'
import { type FieldReader } from '../fields'
import { quoted, shown } from '../say'
import { type ToolHost } from './host'
import { type Finding, isCalledLoop, soundNamed } from './instrument-recordings'
import { type ToolLibrary } from './library'
import { type ToolRun } from './tool'

/** The keys that were found in a recording, with how they end, what was done to them, and what there is to say of the rest of it. */
export interface TakenKeys extends Ending {
  readonly keys: readonly MeasuredKey[]
  readonly right: readonly string[]
  readonly weak: readonly string[]
}

/** How much of the work is reading the recording, as far as anybody waits for it. */
const READ = 0.1
/** What is no louder than this at its loudest than over the whole of it is as loud all along, in dB. */
const EVEN_DB = 2
/** The key of a note that nobody knows. */
const MIDDLE_C = 60
/** So many recordings are named that belong in another field. */
const NAMED = 4
/** Over so many seconds an end is faded that is cut here. */
const FADE_SEC = 0.02

/** The name or the id that "of" has, also where it stands in a list by itself. */
export function takeWord(of: unknown): string | undefined {
  const words: readonly unknown[] = Array.isArray(of) ? of : [of]
  const [word, ...others] = words
  return typeof word === 'string' && others.length === 0 && word.trim() !== '' ? word : undefined
}

/** The recording that is meant. Undefined where there is none, which is told. */
export async function takeNamed(of: unknown, finding: Finding): Promise<LibrarySound | undefined> {
  const { reader } = finding
  const asked = takeWord(of)
  if (asked === undefined) {
    const names = Array.isArray(of) ? of.slice(0, NAMED).map((each) => JSON.stringify(each)) : []
    const those = [...names, ...(Array.isArray(of) && of.length > NAMED ? ['…'] : [])].join(',')
    reader.wrong(
      'of',
      names.length > 1
        ? `is one recording in which somebody plays all of the notes. Recordings of one note each are "notes":[${those}]`
        : `is ${shown(of)}, where the name or the id of one recording is meant`,
    )
    return undefined
  }
  const its = await soundNamed(asked, 'note', finding)
  if ('wrong' in its) {
    reader.wrong('of', its.wrong, its.near)
    return undefined
  }
  if (its.said !== undefined) reader.mended('of', its.said)
  return its.sound
}

/** The strokes of a recording that an instrument can be made of, each on its key. Where there are none, it is told why. */
export async function strokesTaken(
  { asked, name, sound }: { asked: string; name: string; sound: LibrarySound },
  {
    library,
    workers,
  }: Pick<ToolHost, 'workers'> & { readonly library: Pick<ToolLibrary, 'audio'> },
  reader: FieldReader,
  { signal, onProgress }: Required<ToolRun>,
): Promise<TakenKeys> {
  onProgress(0, `reading ${quoted(sound.name)}`)
  const audio = await library.audio(sound.id)
  onProgress(READ, `looking for the strokes in ${quoted(sound.name)}`)
  const job = { audio, heard: sound.heard }
  const { plays, strokes, drums } = await workers.run('strokes', job, { signal })
  if (plays === 'strokes') {
    reader.wrong('of', drumsSaid({ asked, name, sound }, drums))
    return { keys: [], right: [], weak: [] }
  }
  const measuredIn = { frames: audio.channels[0].length, sampleRate: audio.sampleRate }
  const kept = strokes.flatMap(({ atSec, kept: one }) => (one ? [{ atSec, ...one }] : []))
  const takeIn = ({ atSec, rung, stroke: { from, to } }: (typeof kept)[number]) => ({
    ...{ sound: sound.id, name: partName(sound.name, hundredth(atSec)), from, to },
    ...(rung && { rung }),
  })
  const ending = endingOf(
    name,
    kept.map((one) => ({ key: one.key, takes: [{ take: takeIn(one) }] })),
    () => sound,
  )
  const keys = new Map<number, MeasuredKey['takes'][number][]>()
  const letGo = new Set<string>()
  for (const one of kept) {
    const { key, stroke } = one
    const at = letGoAt(stroke, audio.sampleRate, ending)
    if (at !== undefined) letGo.add(noteName(key))
    const whole = ending.isHeld ? untilGone(stroke, audio.sampleRate) : stroke
    const its = at === undefined ? whole : await upTo(at, stroke, audio, { workers, signal })
    const take = takeIn({ ...one, stroke: its })
    keys.set(key, [...(keys.get(key) ?? []), { take, stroke: its, ...measuredIn }])
  }
  if (keys.size === 0) reader.wrong('of', noneSaid({ asked, name, sound }, strokes))
  const left = leftOutSaid(sound.name, strokes)
  return {
    ...ending,
    keys: [...keys].map(([key, takes]) => ({ key, takes })),
    right:
      letGo.size === 0
        ? []
        : [
            `On ${inWords([...letGo])} a note was let go while it rang, so it is played up to there and rings on from there.`,
          ],
    weak: left === undefined ? [] : [left],
  }
}

const hundredth = (value: number): number => Math.round(100 * value) / 100

/** Where a stroke is to end that was let go while it rang: whoever plays it makes it ring on from there, unless a bow or a breath kept it going. */
function letGoAt(
  { from, letGo }: Stroke,
  sampleRate: number,
  { isStruck, isHeld }: Ending,
): number | undefined {
  if (!letGo || isHeld || !(isStruck || letGo.ringsOn)) return undefined
  return letGo.at - from < LEAST_HELD_SEC * sampleRate ? undefined : letGo.at
}

/** What a bow or a breath kept going is over soon after it was let go: what is heard from there to the next stroke is the room. */
function untilGone(stroke: Stroke, sampleRate: number): Stroke {
  const { from, letGo, ringsSec } = stroke
  if (!letGo) return stroke
  const { goneAt: to } = letGo
  const fade = Math.round(FADE_SEC * sampleRate)
  return { ...stroke, to, fade, ringsSec: Math.min(ringsSec, (to - from) / sampleRate) }
}

/** A stroke as it is where it ends sooner. What its note is was heard over all of it, and is so still. */
async function upTo(
  at: number,
  { from, note, asSaid, bends }: Stroke,
  { channels, sampleRate }: PlanarAudio,
  { workers, signal }: Pick<ToolHost, 'workers'> & Pick<Required<ToolRun>, 'signal'>,
): Promise<Stroke> {
  const part = { channels: channels.map((channel) => channel.slice(from, at)), sampleRate }
  const its = await workers.run('stroke', part, { signal })
  return { ...its, from, to: at, note, bends, ...(asSaid !== undefined && { asSaid }) }
}

/** Why nothing in a recording is a note of an instrument, and what it can be where no stroke is heard in it. */
function noneSaid(
  { asked, name, sound }: { asked: string; name: string; sound: LibrarySound },
  strokes: FoundStrokes['strokes'],
): string {
  const { silent, lufs, loudestDb } = sound.heard
  const left = leftOutSaid(sound.name, strokes)
  const whose = quoted(sound.name)
  if (silent) return `there is nothing to hear in ${whose}`
  if (left === undefined) {
    const isEven = lufs !== null && loudestDb !== null && loudestDb - lufs < EVEN_DB
    const none = `no stroke is heard in ${whose}${isEven ? ', which is as loud all along' : ''}`
    if (isCalledLoop(sound)) return none
    const key = noteName(Math.round(sound.note?.value ?? MIDDLE_C))
    return `${none}. As one note it is ${JSON.stringify({ name, notes: { [key]: asked } })}`
  }
  const some = 'A recording of single notes, each with some time to ring, gives an instrument'
  return `no note of ${whose} is struck by itself for long enough. ${left} ${some}`
}

/** What a recording of drums can be: a kit of those that are struck by themselves in it. */
function drumsSaid(
  { asked, name, sound }: { asked: string; name: string; sound: LibrarySound },
  found: readonly FoundDrum[],
): string {
  const plays = `${quoted(sound.name)} plays drums, and "of" makes an instrument of notes`
  const drums = Object.fromEntries(
    found.map(({ drum, fromSec, toSec }) => [drum, { sound: asked, from: fromSec, to: toSec }]),
  )
  return found.length === 0
    ? `${plays}. None of them is struck by itself, so a drum of it is told by its times: ${JSON.stringify({ drums: { kick: { sound: asked, from: 0.5, to: 0.9 } } })}`
    : `${plays}. A kit of what is struck by itself in it is ${JSON.stringify({ name, drums })}`
}
