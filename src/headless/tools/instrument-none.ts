// What is said of a recording that has something else in it than single notes:
// drums, several notes at once, or both. That goes first, whatever else keeps its
// strokes out of an instrument, and what the library has for it stands beside
// what is heard in it. Where a kit can be made of its drums, the call that makes
// it is handed over. Only a recording of single notes is told what is wrong with
// each of them. What is taken for a noise between its notes is told with the call
// that takes it in all the same.

import { noteName } from '../../library/entry'
import { type DrumCount, hasNotes } from '../../library/instruments/drums-heard'
import { leftOutSaid } from '../../library/instruments/left-out'
import { inWords, tenth } from '../../library/instruments/sentences'
import { type Sign } from '../../library/instruments/strays'
import { type FoundStrokes } from '../../library/instruments/strokes'
import { type LibrarySound, SOUND_FAMILIES } from '../../library/types'
import { quoted } from '../say'
import { SOURCES } from './describe-entry'
import { isCalledLoop, isLoopOrBeat } from './instrument-recordings'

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
/** What drums leave as notes is on so many keys at most, and is no more than one stroke in so many. */
const [FEW_KEYS, ONE_IN] = [3, 20]
/** Where one of these is told in a loop and its kit has none, that is said. A tom is never sure enough for a kit. */
const MAIN_DRUMS = ['kick', 'snare', 'hat', 'tom'] as const
/** The drums that are in a loop nearly always where they are told in it. A hat that is told can be a ride or the ring of another drum. */
const TOLD_RIGHT: ReadonlySet<string> = new Set(['kick', 'snare'])
/** What has a skin and a rattle as a snare has cannot be told from one surely, and a hat that is struck with each snare is cut out with it. So both are said with a kit that has one. */
const TAKEN_FOR_SNARE =
  'where a hat struck with the snare stays in it, and a clap, a hand drum or a stick on the rim can be taken for one'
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
 * Whether what is kept of a recording with drums in it are the tones of its drums.
 * In a minute of them one or two ring on for long enough to pass as notes. What is
 * called a bass or a guitar has notes, though a thumb on its strings can be told as
 * a kick.
 */
function areTonesOfDrums({ family }: LibrarySound, found: FoundStrokes): boolean {
  if (family.from !== 'sound' && SOUND_FAMILIES[family.value] === 'tuned') return false
  const { strokes, struck } = found
  const kept = strokes.filter((one) => one.kept).length
  return hasDrums(struck) && keptOf(found).keys <= FEW_KEYS && ONE_IN * kept <= strokes.length
}

/**
 * Whether a recording is drums and nothing else, by what is heard in it and by
 * what the library has for it. A drum that rings on can be all of its notes. By
 * its sound alone a line of a bass can be taken for a beat, and that has no drums.
 */
function isOfDrums(sound: LibrarySound, found: FoundStrokes): boolean {
  const { family, heard } = sound
  const { plays, sure, struck } = found
  if (plays === 'strokes') return true
  if (keptOf(found).keys > 1 && !areTonesOfDrums(sound, found)) return false
  const isCalled = family.value === 'beat' && family.from !== 'sound'
  const isHeard = heard.family.value === 'beat'
  if (isCalled && isHeard) return true
  return (isCalled || (isHeard && hasDrums(struck))) && !hasNotes({ kind: plays, sure })
}

const hasDrums = (struck: readonly DrumCount[]): boolean =>
  struck.reduce((sum, { times }) => sum + times, 0) >= DRUMS

/** What a recording of drums can be: a kit of those that are struck by themselves in it. */
function drumsSaid(its: AskedRecording, found: FoundStrokes): string {
  const { asked, sound } = its
  const isLoop = isLoopOrBeat(sound)
  const whose = quoted(sound.name)
  const is = `${whose} ${isLoop ? 'is a drum loop' : 'plays drums'}, and "of" makes an instrument of notes.`
  const said = isLoop ? `${is} ${knownOf(found, sound)}` : is
  if (found.drums.length > 0) return `${said} ${kitOf(its, found)}`
  const none =
    found.struck.length > 0
      ? 'None of them is struck by itself'
      : 'No stroke of a drum can be told from the others in it'
  const some = { sound: asked, from: 0.5, to: 0.9 }
  return `${said} ${none}, so no kit comes of it as it is. A drum of it is told by its times: ${JSON.stringify({ drums: { kick: some } })}`
}

/**
 * `kicks, snares and hats`, the commonest first. How often each is struck is not
 * told, since about three strokes in ten are told as other drums than are struck
 * at them. A kick and a snare are named where they are told, and any other drum
 * only where a stroke of it is in the kit. Undefined where none can be named.
 */
function drumsNamed({ struck, drums }: FoundStrokes): string | undefined {
  const isThere = (its: string): boolean =>
    TOLD_RIGHT.has(its) || drums.some(({ drum }) => drum === its)
  const named = struck.flatMap(({ drum }) => (isThere(drum) ? [`${drum}s`] : []))
  return named.length > 0 ? inWords(named, Infinity) : undefined
}

/** Which drums are heard in a loop, and what else the library has it for, with who says so. */
function knownOf(found: FoundStrokes, { family, tempo }: LibrarySound): string {
  const beat = family.value === 'beat' ? [{ is: 'as a beat', from: family.from }] : []
  const bpm = tempo
    ? [{ is: `at ${Math.round(tempo.value)} beats a minute`, from: tempo.from }]
    : []
  const has = [...beat, ...bpm].map(({ is, from }, i, all) =>
    all.at(i + 1)?.from === from ? is : `${is} ${SOURCES[from]}${i + 1 < all.length ? ' and' : ''}`,
  )
  const heard = found.struck.length > 0 ? [`${drumsNamed(found) ?? 'drums'} are heard in it`] : []
  const known = has.length > 0 ? [`the library has it ${has.join(' ')}`] : []
  const said = [...heard, ...known].join(', and ')
  return `${said.charAt(0).toUpperCase()}${said.slice(1)}.`
}

/** The call for a kit of the drums that are struck by themselves in a recording, and which of the main ones it has none of. */
function kitOf({ asked, name }: AskedRecording, { struck, drums: found }: FoundStrokes): string {
  const drums = Object.fromEntries(
    found.map(({ drum, fromSec, toSec }) => [drum, { sound: asked, from: fromSec, to: toSec }]),
  )
  const none = MAIN_DRUMS.filter(
    (main) =>
      struck.some(({ drum }) => drum === main) && !found.some(({ drum }) => drum.endsWith(main)),
  ).map((main) => `no ${main}`)
  const lacks = `has ${inWords(none)}, since none could be told surely (one that you know of goes in with its "from" and "to"):`
  const taken = 'snare' in drums ? `, ${TAKEN_FOR_SNARE},` : ''
  return `A kit of what seems to be struck by itself in it${taken} ${none.length > 0 ? lacks : 'is'} ${JSON.stringify({ name, drums })}`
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
  const hasKeys = keptOf(found).keys > 0 && !isOneChord(found)
  if (hasKeys && !areTonesOfDrums(sound, found)) return undefined
  const named = drumsNamed(found)
  switch (atOnceIn(found)) {
    case 'drums': {
      const kit =
        found.drums.length > 0
          ? kitOf(its, found)
          : 'Each of its drums is struck with another one or over a note, so no kit comes of it as it is'
      const those = named === undefined ? '' : `: ${named} are heard over its notes`
      return `drums and notes sound at once in ${whose}${those}. ${SINGLE_NOTES}. ${kit}`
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

/** What sounds in a recording beside the notes that an instrument is made of, or may do so. Undefined for one of single notes. */
export function besideSaid(
  { name, family }: LibrarySound,
  found: FoundStrokes,
): string | undefined {
  const named = drumsNamed(found)
  switch (atOnceIn(found)) {
    case 'drums':
      return `Drums are heard over the notes of ${quoted(name)}${named === undefined ? '' : ` (${named})`}, and a key has those that are struck while its note sounds.`
    case 'notes':
      return `Several notes sound at once in ${quoted(name)} for the most part.`
    case undefined:
      // Drums that are softer than a line of notes are heard as no strokes of their own.
      if (family.value === 'beat') {
        return `The library has ${quoted(name)} as a beat ${SOURCES[family.from]}: where drums are struck over its notes, its keys have those as well.`
      }
      // A drum that rings on in one tone is heard as a note.
      return SOUND_FAMILIES[family.value] === 'drums'
        ? `The kind of ${quoted(name)} is ${family.value} ${SOURCES[family.from]}: if its strokes are drums, "drums" makes a kit of them, each with its "from" and "to".`
        : undefined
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
