// An instrument out of one recording that somebody played: its strokes are
// found, and the clean ones are what the instrument is made of. What cannot be
// used is told with its reason, and so is a recording that has something else
// in it than notes, with what can be made of that.

import { type PlanarAudio } from '../../core/render/encode'
import { noteName } from '../../library/entry'
import { dieAway } from '../../library/instruments/dies-away'
import { type MeasuredKey } from '../../library/instruments/even'
import { farOffSaid, leftOutSaid } from '../../library/instruments/left-out'
import { LEAST_HELD_SEC } from '../../library/instruments/let-go'
import { partName } from '../../library/instruments/own'
import { inWords } from '../../library/instruments/sentences'
import { type Stroke } from '../../library/instruments/stroke'
import { type Ending, endingOf } from '../../library/instruments/struck'
import { type LibrarySound } from '../../library/types'
import { type FieldReader } from '../fields'
import { quoted, shown } from '../say'
import { type ToolHost } from './host'
import { besideSaid, noisesSaid, noneSaid } from './instrument-none'
import { type Finding, isLoopOrBeat, soundNamed } from './instrument-recordings'
import { type ToolLibrary } from './library'
import { type ToolRun } from './tool'

/** The keys that were found in a recording, with how they end, what was done to them, and what there is to say of the rest of it. */
export interface TakenKeys extends Ending {
  /** They are the best that were found for each key, and one that is worse than another can still go. */
  readonly isChosen: true
  readonly keys: readonly MeasuredKey[]
  readonly right: readonly string[]
  readonly weak: readonly string[]
}

/** How much of the work is reading the recording, as far as anybody waits for it. */
const READ = 0.1
/** So many recordings are named that belong in another field. */
const NAMED = 4
/** What an instrument is called says how its notes end, on whatever key they are. */
const ANY_KEY = 60
/** Over so many seconds an end is faded that is cut here. */
const FADE_SEC = 0.02

/** The name or the id that "of" has, also where it stands in a list by itself or was sent as a number. */
export function takeWord(of: unknown): string | undefined {
  const words: readonly unknown[] = Array.isArray(of) ? of : [of]
  const [word, ...others] = words.map((each) => (typeof each === 'number' ? String(each) : each))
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
  const one = { key: ANY_KEY, takes: [{ take: { sound: sound.id, name: sound.name } }] }
  // As it would be if all of it was one note that is as loud all along.
  const even = { ...sound, heard: { ...sound.heard, loudestDb: sound.heard.lufs } }
  const goesOn = !dieAway(sound.heard, audio) && endingOf(name, [one], () => even).goesOn
  const heardAs = goesOn ? even : sound
  const { isStruck } = endingOf(name, [one], () => heardAs)
  const beat = isLoopOrBeat(sound) ? { tempo: sound.tempo?.value } : undefined
  const job = { audio, heard: sound.heard, ending: { isStruck, isHeld: goesOn }, beat }
  const found = await workers.run('strokes', job, { signal })
  const none = noneSaid({ asked, name, sound }, found)
  if (none !== undefined) {
    reader.wrong('of', none)
    return { isChosen: true, keys: [], right: [], weak: [] }
  }
  const { strokes } = found
  const measuredIn = { frames: audio.channels[0].length, sampleRate: audio.sampleRate }
  const kept = strokes.flatMap(({ atSec, kept: one }) => (one ? [{ atSec, ...one }] : []))
  const takeIn = ({ atSec, rung, stroke: { from, to } }: (typeof kept)[number]) => ({
    ...{ sound: sound.id, name: partName(sound.name, hundredth(atSec)), from, to },
    ...(rung && { rung }),
  })
  const ending = endingOf(
    name,
    kept.map((one) => ({ key: one.key, takes: [{ take: takeIn(one) }] })),
    () => heardAs,
  )
  const keys = new Map<number, MeasuredKey['takes'][number][]>()
  const letGo = new Set<string>()
  for (const one of kept) {
    const { key, stroke, rest, startsOff, isRolled } = one
    const at = letGoAt(stroke, audio.sampleRate, ending)
    if (at !== undefined) letGo.add(noteName(key))
    const isOver = ending.isHeld === true || isLetGoSoon(stroke, audio.sampleRate)
    const whole = isOver ? untilGone(stroke, audio.sampleRate) : stroke
    const its = at === undefined ? whole : await upTo(at, stroke, audio, { workers, signal })
    const take = takeIn({ ...one, stroke: its })
    const heardIn = { restDb: rest.all, startsOff, isRolled }
    keys.set(key, [...(keys.get(key) ?? []), { take, stroke: its, ...measuredIn, ...heardIn }])
  }
  const played = strokes.filter(({ stray }) => stray === undefined)
  const weak = [
    besideSaid(sound, found),
    leftOutSaid(sound.name, played),
    farOffSaid(sound.name, played, [...keys.keys()]),
    ...noisesSaid({ asked, name, sound }, found, audio.sampleRate),
  ]
  return {
    ...ending,
    isChosen: true,
    keys: [...keys].map(([key, takes]) => ({ key, takes })),
    right:
      letGo.size === 0
        ? []
        : [
            `On ${inWords([...letGo])} a note was stopped while it rang, so it is played up to there and rings on from there.`,
          ],
    weak: weak.filter((said) => said !== undefined),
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

/** Whether a stroke was let go so soon that nobody can tell how it would have rung on. */
const isLetGoSoon = ({ from, letGo }: Stroke, sampleRate: number): boolean =>
  letGo !== undefined && letGo.at - from < LEAST_HELD_SEC * sampleRate

/** What a bow or a breath kept going is over soon after it was let go, and so is what was let go at once: what is heard from there to the next stroke is the room, or what rang before. */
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
