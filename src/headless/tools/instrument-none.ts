// What is said of a recording that has something else in it than single notes:
// drums, several notes at once, or both. That goes first, whatever else keeps its
// strokes out of an instrument, and what the library has for it stands beside
// what is heard in it. Where a kit can be made of its drums, the call that makes
// it is handed over. Only a recording of single notes is told what is wrong with
// each of them. What is taken for a noise between its notes is told with the call
// that takes it in all the same.

import { noteName } from '../../library/entry'
import { type DrumCount, type FoundDrum } from '../../library/instruments/drums-heard'
import { leftOutSaid } from '../../library/instruments/left-out'
import { inWords, tenth } from '../../library/instruments/sentences'
import { type Sign } from '../../library/instruments/strays'
import { type FoundStrokes } from '../../library/instruments/strokes'
import { type LibrarySound } from '../../library/types'
import { counted, quoted } from '../say'
import { SOURCES } from './describe-entry'
import { isCalledLoop } from './instrument-recordings'

/** A recording as a call has it, and what the instrument is to be called. */
export interface AskedRecording {
  readonly asked: string
  readonly name: string
  readonly sound: LibrarySound
}

/** What is no louder than this at its loudest than over the whole of it is as loud all along, in dB. */
const EVEN_DB = 2
/** The key of a note that nobody knows. */
const MIDDLE_C = 60
/** A recording has drums in it from so many of them on. One stroke of a note can be taken for a drum. */
const DRUMS = 4
/** What is known as a beat has no notes where it is heard to have some no surer than this: they are the tones of its drums. */
const TONES = { line: 0.5, chords: 0.25, strokes: 1, nothing: 1 } as const
/** Several notes at once are told as that where this share of the strokes has them, or where nothing else is kept and they are as sure as this. */
const [SHARE, SEVERAL] = [0.5, 0.4]

/** So many noises are told one by one. */
const NOISES = 2

const SINGLE_NOTES = 'A recording of single notes, each with some time to ring, gives an instrument'

/** The keys that are kept of a recording, and whether each of them has others in it that still sound. */
function keptOf({ strokes }: FoundStrokes): { readonly keys: number; readonly areRung: boolean } {
  const kept = strokes.flatMap((one) => (one.kept ? [one.kept] : []))
  return { keys: new Set(kept.map(({ key }) => key)).size, areRung: kept.every(({ rung }) => rung) }
}

/**
 * Whether a recording is drums and nothing else, by what is heard in it and by
 * what the library has for it. A drum that rings on can be all of its notes. By
 * its sound alone a line of a bass can be taken for a beat, and that has no drums.
 */
function isOfDrums({ family, heard }: LibrarySound, found: FoundStrokes): boolean {
  const { plays, sure, struck } = found
  if (plays === 'strokes') return true
  if (keptOf(found).keys > 1) return false
  const isCalled = family.value === 'beat' && family.from !== 'sound'
  const isHeard = heard.family.value === 'beat'
  if (isCalled && isHeard) return true
  return (isCalled || (isHeard && hasDrums(struck))) && sure < TONES[plays]
}

const hasDrums = (struck: readonly DrumCount[]): boolean =>
  struck.reduce((sum, { times }) => sum + times, 0) >= DRUMS

/** What a recording of drums can be: a kit of those that are struck by themselves in it. */
function drumsSaid(its: AskedRecording, { struck, drums }: FoundStrokes): string {
  const { asked, sound } = its
  const isLoop = sound.loop.value || sound.family.value === 'beat'
  const whose = quoted(sound.name)
  const is = `${whose} ${isLoop ? 'is a drum loop' : 'plays drums'}, and "of" makes an instrument of notes.`
  const said = isLoop ? `${is} ${knownOf(struck, sound)}` : is
  if (drums.length > 0) return `${said} ${kitOf(its, drums)}`
  const none =
    struck.length > 0
      ? 'None of them is struck by itself'
      : 'No stroke of a drum can be told from the others in it'
  const some = { sound: asked, from: 0.5, to: 0.9 }
  return `${said} ${none}, so no kit comes of it as it is. A drum of it is told by its times: ${JSON.stringify({ drums: { kick: some } })}`
}

/** `31 hats, 12 kicks and 8 snares`. */
const timesSaid = (struck: readonly DrumCount[]): string =>
  inWords(
    struck.map(({ drum, times }) => counted(times, drum)),
    Infinity,
  )

/** Which drums are heard in a loop, and what else the library has it for, with who says so. */
function knownOf(struck: readonly DrumCount[], { family, tempo }: LibrarySound): string {
  const beat = family.value === 'beat' ? [{ is: 'as a beat', from: family.from }] : []
  const bpm = tempo
    ? [{ is: `at ${Math.round(tempo.value)} beats a minute`, from: tempo.from }]
    : []
  const has = [...beat, ...bpm].map(({ is, from }, i, all) =>
    all.at(i + 1)?.from === from ? is : `${is} ${SOURCES[from]}${i + 1 < all.length ? ' and' : ''}`,
  )
  const heard = struck.length > 0 ? [`${timesSaid(struck)} are heard in it`] : []
  const known = has.length > 0 ? [`the library has it ${has.join(' ')}`] : []
  const said = [...heard, ...known].join(', and ')
  return `${said.charAt(0).toUpperCase()}${said.slice(1)}.`
}

const kitOf = ({ asked, name }: AskedRecording, found: readonly FoundDrum[]): string => {
  const drums = Object.fromEntries(
    found.map(({ drum, fromSec, toSec }) => [drum, { sound: asked, from: fromSec, to: toSec }]),
  )
  return `A kit of what is struck by itself in it is ${JSON.stringify({ name, drums })}`
}

/** What sounds at once in a recording. Undefined where that is one note after another, as far as anybody can tell. */
function atOnceIn(found: FoundStrokes): 'drums' | 'notes' | undefined {
  const { plays, strokes, struck } = found
  if ((plays === 'line' || plays === 'chords') && hasDrums(struck)) return 'drums'
  const several = strokes.filter(({ left }) => left === 'several').length
  const areMost = several > 0 && several >= SHARE * strokes.length
  return areMost || isOneChord(found) ? 'notes' : undefined
}

/** Whether it is heard to play chords, and no more is kept of them than one key that the others sound in. */
function isOneChord(found: FoundStrokes): boolean {
  const { keys, areRung } = keptOf(found)
  return found.plays === 'chords' && found.sure >= SEVERAL && keys <= 1 && areRung
}

/** Why no instrument comes out of a recording, and what it can be instead. Undefined where there are notes to make one of. */
export function noneSaid(its: AskedRecording, found: FoundStrokes): string | undefined {
  const { asked, name, sound } = its
  const { silent, lufs, loudestDb } = sound.heard
  const whose = quoted(sound.name)
  if (silent) return `there is nothing to hear in ${whose}`
  if (isOfDrums(sound, found)) return drumsSaid(its, found)
  if (keptOf(found).keys > 0 && !isOneChord(found)) return undefined
  switch (atOnceIn(found)) {
    case 'drums': {
      const alone = found.drums.filter(({ overNote }) => !overNote)
      const kit =
        alone.length > 0
          ? kitOf(its, alone)
          : 'Each of its drums is struck with another one or over a note, so no kit comes of it as it is'
      return `drums and notes sound at once in ${whose}: ${timesSaid(found.struck)} are heard over its notes. ${SINGLE_NOTES}. ${kit}`
    }
    case 'notes':
      return `several notes sound at once in ${whose}. ${SINGLE_NOTES}`
    case undefined:
  }
  const left = leftOutSaid(sound.name, found.strokes)
  if (left !== undefined) {
    return `no note of ${whose} is struck by itself for long enough. ${left} ${SINGLE_NOTES}`
  }
  const isEven = lufs !== null && loudestDb !== null && loudestDb - lufs < EVEN_DB
  const none = `no stroke is heard in ${whose}${isEven ? ', which is as loud all along' : ''}`
  if (isCalledLoop(sound)) return none
  const key = noteName(Math.round(sound.note?.value ?? MIDDLE_C))
  return `${none}. As one note it is ${JSON.stringify({ name, notes: { [key]: asked } })}`
}

/** What sounds in a recording beside the notes that an instrument is made of. Undefined for one of single notes. */
export function besideSaid({ name }: LibrarySound, found: FoundStrokes): string | undefined {
  switch (atOnceIn(found)) {
    case 'drums':
      return `Drums are heard over the notes of ${quoted(name)} (${timesSaid(found.struck)}), and a key has those that are struck while its note sounds.`
    case 'notes':
      return `Several notes sound at once in ${quoted(name)} for the most part.`
    case undefined:
      return undefined
  }
}

/** What is taken for a noise in a recording, each with its second, with what tells it and with what takes it in. */
export function noisesSaid(
  { asked, name, sound }: AskedRecording,
  { strokes }: FoundStrokes,
  sampleRate: number,
): string[] {
  const noises = strokes.flatMap(({ atSec, stray }) => (stray ? [{ atSec, ...stray }] : []))
  const seconds = (at: number): number => Math.round((100 * at) / sampleRate) / 100
  const said = noises.slice(0, NOISES).map(({ atSec, key, sign, from, to }) => {
    const part = { sound: asked, from: seconds(from), to: seconds(to) }
    const call = JSON.stringify({ from: name, change: { notes: { [noteName(key)]: part } } })
    return `What is heard at ${tenth(atSec)} s of ${quoted(sound.name)} is taken for a noise and left out, since ${signSaid(sign)}: ${call} takes it in all the same.`
  })
  const more = noises.slice(NOISES).map(({ atSec }) => tenth(atSec))
  if (more.length === 0) return said
  const are = more.length === 1 ? 'So is what is' : 'So are those that are'
  return [...said, `${are} heard at ${inWords(more)} s.`]
}

const signSaid = (sign: Sign): string =>
  'share' in sign
    ? `no more than ${Math.round(100 * sign.share)} % of it is a note`
    : `it lies ${sign.under} half steps under all others and is ${Math.round(sign.softer)} dB softer`
