// All that is known of a sound of a person's own, for whoever is about to use
// it: what it is and who says so, how it measures, on which beats its hits are,
// where it lies, and what is written to play it in a piece.

import { keyName, noteName, pitchClassName, rootName } from '../../library/entry'
import { beatsTake, type LoopFacts, planFit } from '../../library/fit'
import { GUESS } from '../../library/judge-claims'
import { isDrum, isHeld, loopOf } from '../../library/loop'
import { type HeardIn } from '../../library/playable'
import {
  type Fact,
  type FactSource,
  type HeardSound,
  type LibraryEntry,
  type LibraryInstrument,
  type LibrarySound,
  type SoundFamily,
} from '../../library/types'
import { readKey } from '../music'
import { speedFor } from '../piece/cut-plan'
import { noteOf, tuneOf } from '../piece/shelf'
import { drumsOf } from '../piece/shelf-kit'
import { settlesKey } from '../piece/takes'
import { listedShort, percent } from '../report/say'
import { amount, counted } from '../say'
import { orAsInstrument } from './as-instrument'
import { besideBeat } from './beside-beat'
import { type ToolLibrary } from './library'
import { placesOf } from './named'
import { ownOf, ownTold, type Telling } from './own-named'
import { rootsOf } from './roots'
import {
  awaySaid,
  fitSaid,
  type ForPiece,
  notesSaid,
  orKind,
  playedOnce,
  RUN,
  secondsSaid,
  stepsOf,
  STRUCK,
  SURE,
} from './say-entry'
import { lastsSaid, rangeSaid } from './say-instrument'

/** Who says so. */
export const SOURCES: Readonly<Record<FactSource, string>> = {
  person: 'as a person said',
  model: 'as a model said',
  file: 'as its file says',
  name: 'by its name',
  sound: 'by its sound',
}

/** From here on it is told that a sound is heard later than it starts, in seconds. */
const LATE_SEC = 0.02
/** How many hits are told, and how many places. */
const HITS = 48
const PLACES = 3
/** A hit this near to a sixteenth is on it, in beats. */
const ON_IT = 0.04

/** An entry with all that is known of it. `piece` is the one it is for. */
export async function entryTold(
  library: ToolLibrary,
  entry: LibraryEntry,
  piece: ForPiece = {},
  beside: Telling = {},
): Promise<string> {
  // What was made here has more to say of itself than anybody could read out of its zones.
  const own = await ownOf(library, entry)
  if (library.instruments && own) {
    return (await ownTold(library, library.instruments, own, beside)).join('\n- ')
  }
  const { id, name, tags } = entry
  const credit = library.credit(id)
  return [
    `${id} ${JSON.stringify(name)}, in the library:`,
    ...(entry.type === 'sound' ? soundTold(entry, piece) : instrumentTold(library, entry)),
    ...(tags.length === 0 ? [] : [`words: ${tags.join(', ')}`]),
    ...(credit === undefined ? [] : [`to be said wherever it is heard: ${credit}`]),
    ...liesIn(library, entry),
    ...(await awaySaid(library, id, beside.isLeft)),
  ].join('\n- ')
}

/** A fact with who says so, and what another says where that is something else. */
function factSaid<T>(label: string, fact: Fact<T> | null, said: (value: T) => string): string[] {
  if (!fact) return []
  const { value, from, sure, also } = fact
  const other = also ? ` (${said(also.value)} ${SOURCES[also.from]})` : ''
  return [`${label}: ${sure < SURE ? 'perhaps ' : ''}${said(value)}, ${SOURCES[from]}${other}`]
}

/** What it is, with the other thing that it may be. */
const kindSaid = (family: Fact<SoundFamily>, or = ''): string[] =>
  family.value === 'unknown'
    ? ['kind: nobody knows']
    : factSaid('kind', family, (kind) => (kind === family.value ? `${kind}${or}` : kind))

// --- A recording ------------------------------------------------------------------------------

function soundTold(sound: LibrarySound, piece: ForPiece): string[] {
  const { family, heard, note, tempo, beats, doubts } = sound
  const loop = loopOf(sound)
  const placed = loop === undefined || loop === 'bed' ? undefined : placedIn(loop, piece)
  return [
    ...kindSaid(family),
    ...playsSaid(sound, loop),
    ...beatsSaid(beats, placed),
    ...factSaid('tempo', tempo, (bpm) => `${amount(Number(bpm.toFixed(1)))} BPM`),
    ...keySaid(sound),
    ...factSaid('note', note, noteName),
    lengthSaid(sound),
    ...levelSaid(heard),
    ...hitsSaid(sound, placed),
    ...(loop === 'bed' ? [] : besideBeat(heard.onsetsSec, piece.bpm, placed)),
    ...(doubts.length === 0 ? [] : [`in doubt: ${doubts.join('; ')}`]),
    ...inPiece(sound, piece, placed),
    `to play it: a part with ${written({ sound: sound.id })}, and in a section ${howPlayed(sound, placed)}`,
  ]
}

const written = (value: object): string => JSON.stringify(value)

/** Its key, or the root of it where no more is known, and then what was heard beside that and how it is settled. */
function keySaid({ key, keyRoot, heard }: LibrarySound): string[] {
  if (!keyRoot) return factSaid('key', key, keyName)
  const { value, from, also } = keyRoot
  const others = [
    ...(also ? [`${pitchClassName(also.value)} ${SOURCES[also.from]}`] : []),
    ...(heard.key && heard.key.sure >= GUESS ? [`${keyName(heard.key.value)} by its sound`] : []),
  ]
  const other = others.length === 0 ? '' : ` (${others.join(', ')})`
  return [`key: ${rootName(value)}, ${SOURCES[from]}${other}. ${settlesKey(value)}`]
}

/** Once, round or on. What goes on does so by its kind, whatever is said of it. */
function playsSaid(sound: LibrarySound, loop: ReturnType<typeof loopOf>): string[] {
  if (isHeld(sound)) return ['plays: a note that can be held, as its file says']
  if (loop === 'bed') return ['plays: on and on, with no beat']
  return factSaid('plays', sound.loop, (goesRound) => (goesRound ? 'as a loop' : 'once'))
}

/** How many beats a loop has. Where nobody knows it they are counted in a piece, so its tempo is asked for. */
function beatsSaid(beats: LibrarySound['beats'], placed: Placed | undefined): string[] {
  if (beats || !placed || placed.beats !== undefined) return factSaid('beats', beats, amount)
  return ['beats: nobody knows. With the "tempo" of a piece it is told how many it has there']
}

function lengthSaid({ heard, format, bits }: LibrarySound): string {
  const { seconds, channels, sampleRate, speaksSec = 0, attackSec, tailSec, onsetsSec } = heard
  const file = [
    channels === 1 ? 'mono' : channels === 2 ? 'stereo' : counted(channels, 'channel'),
    `${amount(sampleRate / 1000)} kHz`,
    // One that is packed has no width of its own.
    ...(bits ? [`${bits} bit`] : []),
    format,
  ]
  const isLate = speaksSec >= LATE_SEC
  const rise = secondsSaid(attackSec)
  return [
    `length: ${secondsSaid(seconds)} (${file.join(', ')})`,
    ...(isLate ? [`heard from ${secondsSaid(speaksSec)} on`] : []),
    // Of one with several sounds in it these are the figures of the loudest alone.
    ...(onsetsSec.length > 1
      ? []
      : [
          `at its loudest ${isLate ? `${rise} later` : `after ${rise}`} and gone after ${secondsSaid(tailSec)}`,
        ]),
  ].join(', ')
}

/** How loud it is, and where in the spectrum it lies. */
function levelSaid({ lufs, loudestDb, peakDb, brightnessHz, shares }: HeardSound): string[] {
  if (loudestDb === null || peakDb === null || brightnessHz === null) return ['level: silent']
  const [low, mid, high, air] = shares.map(percent)
  const levels = [
    ...(lufs === null ? [] : [`${lufs.toFixed(1)} LUFS`]),
    `${loudestDb.toFixed(1)} dB where it is loudest`,
    `peaks at ${peakDb.toFixed(1)} dB`,
  ]
  return [
    `level: ${levels.join(', ')}`,
    `spectrum: centred on ${Math.round(brightnessHz)} Hz, with ${low} under 150 Hz, ${mid} up to 2 kHz, ${high} up to 8 kHz and ${air} over that`,
  ]
}

// --- A loop in the piece it is for ---------------------------------------------------------------

/** A loop where it is to play. */
interface Placed {
  /** How many beats it holds there. Undefined where nothing says it. */
  readonly beats?: number
  /** How long those last in the recording, in seconds. */
  readonly seconds: number
  /** Whether it goes round there as it is. If not, it can be cut. */
  readonly goesRound: boolean
  /** The speed it is cut at, where it comes to the tempo of the piece at no other. */
  readonly speed?: number
  /** What has to be done to it, or why it does not go round. */
  readonly said?: string
}

function placedIn(loop: LoopFacts, { bpm, key }: ForPiece): Placed {
  const seconds = beatsTake(loop)
  const own = loop.beats ?? (loop.tempo === undefined ? undefined : (loop.tempo * seconds) / 60)
  if (bpm === undefined) return { beats: own, seconds, goesRound: seconds === loop.seconds }
  const plan = planFit(loop, { bpm, key })
  if ('beats' in plan) return { beats: plan.beats, seconds, goesRound: true, said: plan.said }
  const inKey = key && readKey(keyName(key))
  const { beats = own, speed } = speedFor(loop, { bpm, key: inKey }) ?? {}
  const said = `it does not go round, since ${plan.refused}`
  return { beats, seconds, goesRound: false, said, ...(speed !== 1 && { speed }) }
}

function inPiece(
  sound: LibrarySound,
  { bpm, key }: ForPiece,
  placed: Placed | undefined,
): string[] {
  const said = placed?.said ?? fitSaid(sound, { key })
  const at = [
    ...(bpm === undefined ? [] : [`at ${amount(bpm)} BPM`]),
    ...(key === undefined ? [] : [`in ${keyName(key)}`]),
  ]
  return said === undefined ? [] : [`in a piece ${at.join(' ')}: ${said}`]
}

/** Where something in it begins: on which of its beats, or after how many seconds. */
function hitsSaid({ heard: { onsetsSec } }: LibrarySound, placed: Placed | undefined): string[] {
  if (onsetsSec.length < 2) return []
  const { beats, seconds = Infinity } = placed ?? {}
  // What is struck after its last beat is never heard when it goes round.
  const said =
    beats === undefined
      ? onsetsSec.filter((sec) => sec < seconds).map((sec) => `${hundredths(sec)}s`)
      : onsetsSec
          .map((sec) => onSixteenth((sec * beats) / seconds))
          .filter((beat) => beat < beats)
          .map(amount)
  const where =
    beats === undefined ? 'after' : `on these of its ${counted(hundredths(beats), 'beat')}`
  const more = said.length > HITS ? ` and ${said.length - HITS} more` : ''
  return [`hits, ${where}: ${said.slice(0, HITS).join(' ')}${more}`]
}

const hundredths = (value: number): number => Number(value.toFixed(2))

/** A beat as a cut takes it: the sixteenth that it is on, or as near as it was heard. */
function onSixteenth(beat: number): number {
  const sixteenth = Math.round(beat * 4) / 4
  return Math.abs(beat - sixteenth) < ON_IT ? sixteenth : hundredths(beat)
}

/** What a section has for a part to play it. */
function howPlayed(sound: LibrarySound, placed: Placed | undefined): string {
  if (placed) return loopPlayed(placed)
  if (loopOf(sound) === 'bed') {
    return `${RUN} to let it go on, or {"cut":"0s-4s"} for a piece of it`
  }
  const own = noteOf(sound)
  const note = own === null || isDrum(sound) ? undefined : noteName(Math.round(own))
  const tune = tuneOf(sound)
  const notes = tune ? `notes from ${notesSaid(tune)}` : 'notes'
  if (isHeld(sound)) return `${notes}, each held for as long as it lasts: "${note ?? 'C4'}:4"`
  const isStruck = isDrum(sound) || playedOnce(sound.heard.seconds) === STRUCK
  return [
    isStruck
      ? `${STRUCK} to strike it as it was recorded`
      : `${RUN} to play it once from its start, or {"cut":"0s-2s"} for a piece of it`,
    ...(note === undefined
      ? []
      : [`${notes} to play it higher and lower than its own "${note}:2"`]),
    ...orAsInstrument(sound),
  ].join(', or ')
}

function loopPlayed({ beats = 4, goesRound, speed }: Placed): string {
  const run = speed === undefined ? {} : { speed }
  const all = Math.max(1, Math.round(beats))
  const part = Math.min(4, all / 2)
  return [
    `${goesRound ? RUN : written({ cut: `0-${all}`, ...run })} to let it run`,
    ...(all < 2
      ? []
      : [
          `${written({ cut: `0-${part} 0-${part} ${part}-${2 * part}`, ...run })} for pieces of it by its beats`,
        ]),
  ].join(', or ')
}

// --- An instrument ----------------------------------------------------------------------------------

function instrumentTold(library: ToolLibrary, instrument: LibraryInstrument): string[] {
  const { id, family, lowNote, highNote, notes, envelope } = instrument
  const heardIn: HeardIn = (sound) => {
    const entry = library.get(sound)
    return entry?.type === 'sound' ? entry.heard : undefined
  }
  const drums = drumsOf(library, instrument)
  const { releaseSec } = envelope ?? {}
  const middle = Math.min(highNote, Math.max(lowNote, 60))
  const played = drums ? stepsOf(Object.keys(drums)) : `notes: "${noteName(middle)}:2"`
  return [
    ...kindSaid(family, orKind(instrument)),
    madeSaid(instrument, drums ? '' : recordedAt(instrument)),
    ...(drums
      ? [`drums: ${Object.keys(drums).join(', ')}`]
      : [
          `notes: ${notesSaid([lowNote, highNote])}`,
          ...lastsSaid(instrument, heardIn),
          ...rangeSaid(instrument, heardIn),
        ]),
    ...(releaseSec === undefined ? [] : [`dies away over ${secondsSaid(releaseSec)} once let go`]),
    ...(notes.length === 0 ? [] : [`as it was read: ${notes.join('; ')}`]),
    `to play it: a part with ${written({ sound: id })}, and in a section ${played}. Its "params" are those of zone-sampler`,
  ]
}

/** From which note to which it was recorded, where it plays more than those: the lowest that it plays can be no recording. */
function recordedAt({ zones, lowNote, highNote }: LibraryInstrument): string {
  const keys = [...new Set(zones.map(({ rootNote }) => rootNote))]
  const [lowest, highest] = [Math.min(...keys), Math.max(...keys)]
  if (lowest <= lowNote && highest >= highNote) return ''
  const [from, to] = [noteName(lowest), noteName(highest)]
  return from === to ? ` at ${from}` : ` from ${from} to ${to}`
}

/** What it is made of, and how many recordings a key has for strokes of every strength. */
function madeSaid({ made, zones }: LibraryInstrument, recorded: string): string {
  const recordings = new Set(zones.map(({ sound }) => sound)).size
  const layers = Math.max(
    ...[...new Set(zones.map(({ lowNote }) => lowNote))].map((key) => {
      const onKey = zones.filter(({ lowNote, highNote }) => lowNote <= key && key <= highNote)
      return new Set(onKey.map(({ lowVelocity = 0 }) => lowVelocity)).size
    }),
  )
  const takes = zones.reduce((most, { turn }) => Math.max(most, turn?.of ?? 1), 1)
  return [
    `made of: ${counted(recordings, 'recording')}${recorded}, put together ${made === 'names' ? 'by the notes in their names' : `by its .${made} file`}`,
    ...(layers > 1 ? [`${layers} layers from soft to loud`] : []),
    ...(takes > 1 ? [`${takes} takes in turn`] : []),
  ].join(', ')
}

// --- Where it lies -----------------------------------------------------------------------------------

/** The whole path of each file it is in, once: a folder can be in the library, and one over it too. */
function liesIn(library: ToolLibrary, entry: LibraryEntry): string[] {
  const folders = rootsOf(library)
  const places = placesOf(library, entry).map(({ folder, path, stretch, away }) => {
    const over = folders.get(folder)
    const whole = over === undefined ? path : `${over}/${path}`
    const part = stretch ? ', as a part of it' : ''
    return `${JSON.stringify(whole)}${part}${away ? ', where it is not now' : ''}`
  })
  const each = [...new Set(places)]
  return each.length === 0 ? [] : [`lies in: ${listedShort(each, PLACES)}`]
}
