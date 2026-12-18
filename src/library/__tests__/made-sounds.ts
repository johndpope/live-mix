// Sounds made up for the tests of believing, keeping and finding: what a file
// says of itself and what was heard in it, with no file and no listening.

import { seededRandom } from '../../core/clips/chance'
import { noteName } from '../entry'
import { judge } from '../judge'
import { type FoundSound } from '../library'
import { readName } from '../names'
import { directoryOf, type FolderFile, instrumentsIn } from '../sets'
import {
  type Correction,
  type FileFacts,
  type HeardSound,
  type LibraryInstrument,
  type LibrarySound,
  type SoundHeader,
  type SoundPlace,
} from '../types'

/** What the start of a file says: a second of 44.1 kHz stereo unless told otherwise. */
export function madeHeader(seconds = 1, facts: FileFacts = {}): SoundHeader {
  const sampleRate = 44100
  return {
    format: 'wav',
    sampleRate,
    channels: 2,
    frames: Math.round(seconds * sampleRate),
    bits: 24,
    facts,
  }
}

/** What was heard: a second of nothing in particular, hit once, unless told otherwise. */
export function madeHeard(over: Partial<HeardSound> = {}): HeardSound {
  return {
    version: 1,
    seconds: 1,
    channels: 2,
    sampleRate: 44100,
    silent: false,
    lufs: -18,
    loudestDb: -14,
    peakDb: -3,
    brightnessHz: 1500,
    shares: [0.25, 0.5, 0.2, 0.05],
    tonal: 0.5,
    attackSec: 0.005,
    tailSec: 0.5,
    onsetsSec: [0],
    pitch: null,
    key: null,
    tempo: null,
    loop: { value: false, sure: 0.6 },
    family: { value: 'unknown', sure: 0.2 },
    ...over,
  }
}

export function madePlace(path: string, over: Partial<SoundPlace> = {}): SoundPlace {
  return { folder: 'packs', path, size: 1000, changedMs: 1_700_000_000_000, ...over }
}

/** An id such as a hash gives, the same one for the same number. */
export function madeId(number: number): string {
  let text = ''
  for (let rest = number + 1; text.length < 12; rest = Math.floor(rest / 26)) {
    text += String.fromCharCode(97 + (rest % 26))
  }
  return `lib:${text}`
}

export interface Making {
  seconds?: number
  facts?: FileFacts
  heard?: Partial<HeardSound>
  corrections?: readonly Correction[]
  number?: number
}

/** A file as a scan hands it over once it was read and listened to. */
export function madeFile(
  path: string,
  { seconds = 1, facts, heard, number = 0 }: Making = {},
): FoundSound {
  return {
    id: madeId(number),
    header: madeHeader(seconds, facts),
    heard: madeHeard({ seconds, ...heard }),
    place: madePlace(path),
  }
}

/** A sound as it is judged by its path, its file and what was heard. */
export function madeSound(path: string, making: Making = {}): LibrarySound {
  const { place, ...file } = madeFile(path, making)
  const named = readName(path)
  const { corrections = [] } = making
  return judge({ ...file, named, name: named.name, places: [place], corrections })
}

/** The instruments that sounds make which are named by note, as a library finds them: folder by folder. */
export function findInstruments(sounds: readonly LibrarySound[]): LibraryInstrument[] {
  const folders = new Map<string, FolderFile[]>()
  for (const sound of sounds) {
    for (const place of sound.places) {
      const key = `${place.folder}\n${directoryOf(place.path)}`
      const files = folders.get(key)
      if (files) files.push({ place, sound })
      else folders.set(key, [{ place, sound }])
    }
  }
  return [...folders.values()].flatMap(instrumentsIn)
}

// --- A small library -------------------------------------------------------------------

/** What each family measures like, roughly: how bright, how its energy lies, how long it is. */
const LIKE: Readonly<Record<string, Partial<HeardSound>>> = {
  kick: { brightnessHz: 300, shares: [0.8, 0.15, 0.04, 0.01], tailSec: 0.3, seconds: 0.5 },
  snare: { brightnessHz: 2800, shares: [0.1, 0.45, 0.3, 0.15], tailSec: 0.2, seconds: 0.4 },
  hat: { brightnessHz: 9000, shares: [0, 0.05, 0.35, 0.6], tailSec: 0.1, seconds: 0.2 },
  beat: { brightnessHz: 2500, shares: [0.4, 0.3, 0.2, 0.1], tailSec: 1, seconds: 8 },
  bass: { brightnessHz: 250, shares: [0.75, 0.22, 0.02, 0.01], tonal: 0.9, seconds: 1.5 },
  pad: { brightnessHz: 1200, shares: [0.2, 0.6, 0.15, 0.05], tonal: 0.8, seconds: 8, attackSec: 1 },
  keys: { brightnessHz: 1400, shares: [0.1, 0.7, 0.17, 0.03], tonal: 0.9, seconds: 3 },
  bell: { brightnessHz: 3500, shares: [0, 0.4, 0.45, 0.15], tonal: 0.9, seconds: 4 },
  voice: { brightnessHz: 1800, shares: [0.05, 0.65, 0.25, 0.05], tonal: 0.7, seconds: 2 },
  riser: { brightnessHz: 4000, shares: [0.05, 0.3, 0.4, 0.25], tonal: 0.2, seconds: 8 },
}

const EIGHT_BEATS = (bpm: number): number => (8 * 60) / bpm

// Path, what it measures like, and what sets it apart from the others of its kind.
const SHELF: readonly (readonly [path: string, like: string, apart?: Partial<HeardSound>])[] = [
  ['Tape Drums/Snares/Dusty Snare 01.wav', 'snare', { shares: [0.12, 0.6, 0.26, 0.02] }],
  ['Tape Drums/Snares/Dusty Snare 02.wav', 'snare', { shares: [0.12, 0.55, 0.3, 0.03] }],
  ['Tape Drums/Snares/Snare Tape Room.wav', 'snare', { shares: [0.12, 0.58, 0.28, 0.02] }],
  ['Clean Drums/Snares/Snare Crisp.wav', 'snare', { shares: [0.05, 0.3, 0.35, 0.3] }],
  ['Clean Drums/Snares/Snare Tight 01.wav', 'snare', { tailSec: 0.05, seconds: 0.15 }],
  ['Clean Drums/Snares/Snare Tight 02.wav', 'snare', { tailSec: 0.06, seconds: 0.16 }],
  ['Clean Drums/Snares/Snare Wide.wav', 'snare', { tailSec: 0.9, seconds: 1.2 }],
  ['Clean Drums/Snares/Snare Plain.wav', 'snare'],
  ['Loops/Snares/Dusty Snare Loop 90bpm.wav', 'snare', { seconds: EIGHT_BEATS(90) }],
  ['Loops/Snares/Snare Loop 90bpm.wav', 'snare', { seconds: EIGHT_BEATS(90) }],
  ['Loops/Snares/Snare Loop 140bpm.wav', 'snare', { seconds: EIGHT_BEATS(140) }],
  ['Loops/Snares/Snare Loop 180bpm.wav', 'snare', { seconds: EIGHT_BEATS(180) }],
  ['Tape Drums/Kicks/Dusty Kick 01.wav', 'kick', { shares: [0.85, 0.13, 0.02, 0] }],
  ['Tape Drums/Kicks/Dusty Kick 02.wav', 'kick', { shares: [0.86, 0.12, 0.02, 0] }],
  ['Clean Drums/Kicks/Kick Deep.wav', 'kick', { brightnessHz: 120, tailSec: 0.6, seconds: 0.9 }],
  ['Clean Drums/Kicks/Kick Deeper.wav', 'kick', { brightnessHz: 110, tailSec: 0.65, seconds: 1 }],
  ['Clean Drums/Kicks/Kick Click.wav', 'kick', { brightnessHz: 1500, tailSec: 0.1, seconds: 0.2 }],
  ['Clean Drums/Kicks/Kick Plain 01.wav', 'kick'],
  ['Clean Drums/Kicks/Kick Plain 02.wav', 'kick', { brightnessHz: 320 }],
  ['Loops/Kicks/Kick Loop 120bpm.wav', 'kick', { seconds: EIGHT_BEATS(120) }],
  ['Clean Drums/Hats/Hat Closed 01.wav', 'hat'],
  ['Clean Drums/Hats/Hat Closed 02.wav', 'hat', { seconds: 0.05, tailSec: 0.03 }],
  ['Clean Drums/Hats/Hat Open 01.wav', 'hat', { seconds: 0.9, tailSec: 0.7 }],
  ['Clean Drums/Hats/Hat Open 02.wav', 'hat', { seconds: 1.4, tailSec: 1.1 }],
  ['Tape Drums/Hats/Dusty Hat.wav', 'hat', { shares: [0, 0.2, 0.6, 0.2] }],
  ['Loops/Hats/Hat Loop 90bpm.wav', 'hat', { seconds: EIGHT_BEATS(90) }],
  ['Loops/Hats/Hat Loop 174bpm.wav', 'hat', { seconds: EIGHT_BEATS(174) }],
  ['Loops/Drums/Drum Loop Dusty 88bpm.wav', 'beat', { seconds: EIGHT_BEATS(88) }],
  ['Loops/Drums/Drum Loop 120bpm.wav', 'beat', { seconds: EIGHT_BEATS(120) }],
  ['Loops/Drums/Drum Loop 174bpm.wav', 'beat', { seconds: EIGHT_BEATS(174) }],
  ['Loops/Drums/Break Live 95bpm.wav', 'beat', { seconds: EIGHT_BEATS(95) }],
  ['Tones/Pads/Warm Pad Dm.wav', 'pad', { brightnessHz: 600 }],
  ['Tones/Pads/Warm Pad F major.wav', 'pad', { brightnessHz: 650 }],
  ['Tones/Pads/Warm Pad F#m.wav', 'pad', { brightnessHz: 620 }],
  ['Tones/Pads/Glass Pad Dm.wav', 'pad', { brightnessHz: 4200 }],
  ['Tones/Pads/Pad Slow Am.wav', 'pad', { brightnessHz: 700 }],
  ['Tones/Pads/Pad Bright Bbm.wav', 'pad', { brightnessHz: 3900 }],
  ['Tones/Pads/Pad Strings Cm.wav', 'pad', { brightnessHz: 1500 }],
  ['Tones/Pads/Pad Plain Em.wav', 'pad'],
  ['Tones/Pads/Pad Plain G major.wav', 'pad', { brightnessHz: 1300 }],
  ['Tones/Pads/Choir Pad Dm.wav', 'pad', { brightnessHz: 1600 }],
  ['Tones/Bass/Sub Bass F1.wav', 'bass', { brightnessHz: 60 }],
  ['Tones/Bass/Sub Bass Long D1.wav', 'bass', { brightnessHz: 55, seconds: 4 }],
  ['Tones/Bass/Bass Distorted A1.wav', 'bass', { brightnessHz: 1800, tonal: 0.5 }],
  ['Tones/Bass/Bass Pluck C2.wav', 'bass', { seconds: 0.5 }],
  ['Tones/Bass/Reese Dm.wav', 'bass', { brightnessHz: 500 }],
  ['Loops/Bass/Bass Loop Dm 90bpm.wav', 'bass', { seconds: EIGHT_BEATS(90) }],
  ['Loops/Bass/Bass Loop Fm 126bpm.wav', 'bass', { seconds: EIGHT_BEATS(126) }],
  ['Tones/Keys/E-Piano Warm C4.wav', 'keys', { brightnessHz: 800 }],
  ['Tones/Keys/E-Piano Bright C4.wav', 'keys', { brightnessHz: 2600 }],
  ['Tones/Keys/E-Piano Chord Dm.wav', 'keys'],
  ['Loops/Keys/Dusty Keys Loop 90bpm Dm.wav', 'keys', { seconds: EIGHT_BEATS(90) }],
  ['Loops/Keys/Keys Loop 120bpm Gm.wav', 'keys', { seconds: EIGHT_BEATS(120) }],
  ['Tones/Bells/Glassy Bell E5.wav', 'bell', { brightnessHz: 5200 }],
  ['Tones/Bells/Church Bell.wav', 'bell', { seconds: 9, brightnessHz: 1900 }],
  ['Tones/Bells/Wind Chimes.wav', 'bell', { tonal: 0.5 }],
  ['Voices/Vox Chop Am.wav', 'voice', { seconds: 0.6 }],
  ['Voices/Vocal Phrase Dusty Dm.wav', 'voice'],
  ['Voices/Spoken Word 1.wav', 'voice', { seconds: 6, tonal: 0.5 }],
  ['Effects/Riser Long.wav', 'riser', { seconds: 16 }],
  ['Effects/Riser Short.wav', 'riser', { seconds: 2 }],
  ['Effects/White Noise Sweep.wav', 'riser', { tonal: 0 }],
  ['Effects/Impact Deep.wav', 'kick', { seconds: 5, tailSec: 4 }],
  ['Effects/Glass Break.wav', 'bell', { tonal: 0.1, seconds: 1 }],
]

const making = (like: string, number: number, apart?: Partial<HeardSound>): Making => {
  const heard = { ...LIKE[like], ...apart }
  return { number, seconds: heard.seconds, heard }
}

/** Sounds enough to look for one among them: their names and what was heard in them. */
export function madeShelf(): LibrarySound[] {
  return SHELF.map(([path, like, apart], number) => madeSound(path, making(like, number, apart)))
}

/**
 * The files of a large library, every one another sound: folders of a hundred,
 * named in several styles, with a multi-sampled instrument in every tenth.
 */
export function* manyFiles(count: number, seed = 1): Generator<FoundSound> {
  const random = seededRandom(seed)
  const pick = <T>(all: readonly T[]): T => all[Math.floor(random() * all.length)]
  const families = ['kick', 'snare', 'hat', 'beat', 'bass', 'pad', 'keys', 'bell', 'voice', 'riser']
  const characters = ['Dusty', 'Warm', 'Bright', 'Dark', 'Tight', 'Wide', 'Soft', 'Clean', 'Old']
  const keys = ['Am', 'C', 'Dm', 'F#m', 'Gmaj', 'Ebm', 'Bb minor', 'E']
  const called: Readonly<Record<string, string>> = {
    beat: 'Drum Loop',
    voice: 'Vox',
    keys: 'EPiano',
  }
  for (let number = 0; number < count; number += 1) {
    const folder = Math.floor(number / 100)
    const family = pick(families)
    const what = called[family] ?? `${family[0].toUpperCase()}${family.slice(1)}`
    const bpm = 70 + Math.floor(random() * 110)
    const looped = family === 'beat' || random() < 0.2
    const path =
      folder % 10 === 9
        ? `Set ${folder}/Cello Sus ${noteName(36 + 2 * (number % 25))} v${1 + (Math.floor((number % 100) / 25) % 4)}.wav`
        : looped
          ? `Pack ${folder}/Loops/${what}_Loop_${bpm}bpm_${pick(keys)}_${number}.wav`
          : `Pack ${folder}/${what}s/${pick(characters)} ${what} ${number}.wav`
    const scale = 0.5 + random()
    const apart = { brightnessHz: (LIKE[family].brightnessHz ?? 1000) * scale }
    const seconds = looped ? { seconds: (16 * 60) / bpm } : {}
    yield madeFile(path, making(family, number, { ...apart, ...seconds }))
  }
}
