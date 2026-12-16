// The played set: lines, chords and beats whose every note is known, because
// they were written here and rendered from the package's own instruments, and
// sounds that play nothing at all. What is heard of a playing is measured on it.
//
// How it was chosen, before anything was there to hear it with. The lines go
// through the families of the bank (bowed, blown, sung, plucked, struck,
// synthetic), each where its instrument is at home, from C2 to C7. A preset
// that answers one key with one note at that key's pitch is in; one that walks,
// echoes or sings an octave beside its key is not. Which notes a line has is
// drawn from a seed: steps and small leaps in a key, one note in ten again,
// one in ten left out. Half of them are loops at a tempo, half are played once
// in free time. The chords are the changes a song is made of, held, struck and
// broken. The beats are grooves of two kits with swing and with ghost strokes.
//
// A render is a pure function of its recipe, so it is the same set every time.

import { expect } from 'vitest'
import { seededRandom } from '../../core/clips/chance'
import { type Patch, type PatchDevice } from '../../core/devices/patch'
import { compileFromDisk } from '../../dsp/__tests__/render-support'
import { KIT_INSTRUMENTS } from '../../dsp/factory/kits'
import { CLUB, KIT, row, type Row, strokesOf, WRITTEN_BPM } from '../../dsp/factory/sounds/rhythm'
import { type Stroke } from '../../dsp/factory/sounds/recipe'
import { renderPatch } from '../../dsp/patch-render'
import { readChords } from '../../headless/music/chords'
import { readNotes, readPhrase } from '../../headless/music/notes'
import { readSteps } from '../../headless/music/steps'
import { type BeatNote, type Reading, type StepHit } from '../../headless/music/types'
import { hearSound } from '../hear'
import { type Playing, type PlayingGrid, playingOf, playingText } from '../playing'
import { bankPatch, heldRound, inBeats, madePatch, type SetRecipe } from './fixtures/set-recipe'

export type PlayedKind = 'line' | 'chords' | 'strokes' | 'nothing'

/** A note as it was written. `slurred` where the one before it still sounds as it begins. */
export interface PlayedNote {
  readonly atSec: number
  readonly endSec: number
  readonly note: number
  readonly slurred: boolean
}

export interface PlayedChord {
  readonly atSec: number
  readonly endSec: number
  readonly symbol: string
}

export interface PlayedStroke {
  readonly atSec: number
  readonly drum: string
  readonly gain: number
}

/** A sound of the set with its truth. */
export interface PlayedSound {
  readonly name: string
  readonly kind: PlayedKind
  readonly audio: readonly Float32Array[]
  readonly sampleRate: number
  /** The beats of a loop. One that is played once in free time has none. */
  readonly grid?: PlayingGrid
  readonly notes: readonly PlayedNote[]
  readonly chords: readonly PlayedChord[]
  readonly strokes: readonly PlayedStroke[]
}

type Recipe = Omit<PlayedSound, 'audio' | 'sampleRate'> & {
  readonly patch: Patch
  readonly play: SetRecipe['play']
}

export const SAMPLE_RATE = 44100

// --- Lines -----------------------------------------------------------------------------

const MAJOR = [0, 2, 4, 5, 7, 9, 11]
const MINOR = [0, 2, 3, 5, 7, 8, 10]

/** How long the notes of a line are, in beats, drawn from these. */
const FEELS = {
  slow: [1, 1.5, 2, 1],
  walking: [1, 0.5, 0.5, 1],
  running: [0.5, 0.5, 0.5, 1],
  quick: [0.25, 0.25, 0.5, 0.5],
  threes: [1 / 3, 1 / 3, 1 / 3, 1],
} as const

/**
 * A line: its preset, the notes it keeps to and its key, its beats and their
 * tempo, how long its notes are and how much of that each is held for: over 1,
 * into the next one. Then whether it is played once in free time, and its room.
 */
type LineRecipe = readonly [
  preset: string,
  low: number,
  high: number,
  root: number,
  scale: readonly number[],
  beats: number,
  tempo: number,
  feel: keyof typeof FEELS,
  hold: number,
  more?: { readonly free?: boolean; readonly room?: number },
]

/** The notes of a line in beats: a walk through a scale, drawn from a seed. */
function tune(recipe: LineRecipe, seed: number): { at: number; beats: number; note: number }[] {
  const [preset, low, high, root, scale, total, , feel] = recipe
  const chance = seededRandom(seed, preset)
  const ladder: number[] = []
  for (let note = low; note <= high; note += 1) {
    if (scale.includes((((note - root) % 12) + 12) % 12)) ladder.push(note)
  }
  const lengths = FEELS[feel]
  const notes: { at: number; beats: number; note: number }[] = []
  let at = 0
  let step = Math.floor(ladder.length * (0.3 + 0.4 * chance()))
  while (at < total - 1e-6) {
    // Short notes come in as many as fill a beat or a half of one, so that the next is on it again.
    const drawn = lengths[Math.floor(chance() * lengths.length)]
    const times = drawn === 0.25 ? 2 : drawn < 0.5 ? 3 : 1
    for (let i = 0; i < times && at < total - 1e-6; i += 1) {
      const beats = Math.min(drawn, total - at)
      if (chance() > 0.1 || notes.length === 0) notes.push({ at, beats, note: ladder[step] })
      at += beats
      if (chance() > 0.1) {
        const size = chance() < 0.7 ? 1 : 2 + Math.floor(3 * chance())
        const up = chance() < (step < ladder.length / 2 ? 0.65 : 0.35)
        const next = step + (up ? size : -size)
        step = next < 0 || next >= ladder.length ? step + (next < 0 ? size : -size) : next
        step = Math.min(ladder.length - 1, Math.max(0, step))
      }
    }
  }
  return notes
}

const room = (mix: number): readonly PatchDevice[] =>
  mix > 0 ? [{ deviceId: 'hall-reverb', preset: 'Room', params: { mix } }] : []

/** Strokes as notes, with where they are in seconds. */
const notesOf = (strokes: readonly Stroke[], tempo: number): PlayedNote[] =>
  strokes.map(([at, hold, note], i) => {
    const [before, its] = strokes[i - 1] ?? [0, 0]
    const beatSec = 60 / tempo
    const slurred = i > 0 && before + its > at + 1e-6
    return { atSec: at * beatSec, endSec: (at + hold) * beatSec, note, slurred }
  })

function line(recipe: LineRecipe, seed: number): Recipe {
  const [preset, , , , , beats, tempo, feel, hold, { free = false, room: mix = 0 } = {}] = recipe
  const chance = seededRandom(seed, 'touch')
  // Free time: every length is drawn out or held back by up to an eighth of itself.
  let late = 0
  const strokes = tune(recipe, seed).map(({ at, beats: its, note }): Stroke => {
    const gain = 0.6 + 0.35 * chance()
    const start = at + late
    if (free) late += its * 0.25 * (chance() - 0.35)
    return [start, its * hold, note, gain]
  })
  const beatSec = 60 / tempo
  const patch = bankPatch(preset)
  const once = {
    durationSec: (beats + late) * beatSec + 0.6,
    phrase: {
      notes: strokes.map(([at, its, note, gain]) => {
        return { atSec: at * beatSec, durSec: its * beatSec, note, gain }
      }),
    },
  }
  return {
    name: `${preset}, ${feel}${free ? ', free' : ` at ${tempo}`}`,
    kind: 'line',
    patch: { ...patch, effects: [...patch.effects, ...room(mix)] },
    play: free ? once : inBeats(beats, tempo, strokes),
    ...(free ? {} : { grid: { bpm: tempo, beats, beatsPerBar: 4 } }),
    notes: notesOf(strokes, tempo),
    chords: [],
    strokes: [],
  }
}

const LINES: readonly LineRecipe[] = [
  // Bowed.
  ['close-solo-strings', 55, 79, 2, MINOR, 8, 84, 'walking', 1.03],
  ['close-bow', 36, 57, 0, MAJOR, 8, 72, 'slow', 0.95, { free: true }],
  ['viola-rank-room', 50, 72, 7, MAJOR, 8, 96, 'walking', 0.9],
  ['brisk-tape-strings', 48, 74, 9, MINOR, 12, 112, 'running', 0.8, { free: true }],
  // Blown.
  ['flute-small-room', 67, 93, 2, MAJOR, 8, 92, 'running', 0.95],
  ['tongued-clarinet', 53, 77, 5, MAJOR, 12, 120, 'running', 0.85, { free: true }],
  ['rose-window-reed-by-the-wall', 50, 70, 4, MINOR, 8, 76, 'walking', 0.95],
  ['open-trumpet-solo', 58, 79, 10, MAJOR, 8, 104, 'walking', 0.9],
  ['hand-horn-light-in-the-middle', 43, 65, 5, MAJOR, 8, 80, 'slow', 0.95, { free: true }],
  // Sung.
  ['quartet-on-ee', 50, 69, 7, MINOR, 8, 66, 'slow', 1],
  // Plucked.
  ['flatpick-chamber', 45, 72, 9, MAJOR, 8, 108, 'running', 0.9],
  ['thumb-picked-steel', 40, 64, 4, MINOR, 8, 88, 'quick', 0.95, { free: true }],
  ['small-harp-room', 55, 86, 0, MAJOR, 8, 100, 'threes', 1],
  ['close-pizzicato', 48, 74, 2, MINOR, 12, 126, 'running', 0.4],
  ['round-ladder-bass', 36, 52, 9, MINOR, 8, 98, 'running', 0.8],
  ['thumbed-neck-bass', 36, 52, 4, MINOR, 8, 110, 'walking', 0.9, { room: 0.25 }],
  // Struck.
  ['close-felt-piano', 55, 84, 5, MAJOR, 8, 76, 'walking', 0.95, { free: true }],
  ['dark-wood-upright', 48, 76, 0, MINOR, 8, 116, 'quick', 0.95],
  ['dry-booth-tines', 48, 76, 3, MAJOR, 8, 94, 'threes', 0.8],
  ['short-wood-marimba', 60, 84, 7, MAJOR, 8, 112, 'quick', 0.5, { room: 0.25 }],
  ['concert-xylophone', 76, 96, 0, MAJOR, 12, 120, 'quick', 0.4, { free: true }],
  ['near-ice-pings', 72, 91, 4, MAJOR, 8, 90, 'running', 0.5],
  // Synthetic.
  ['bent-blade-soprano-long-plate', 62, 81, 9, MINOR, 8, 86, 'walking', 1.04, { free: true }],
  ['acid-soft-dark-line', 36, 55, 9, MINOR, 12, 128, 'running', 0.6],
  ['pure-sine-sub-floor', 36, 50, 7, MINOR, 8, 90, 'walking', 0.9],
  ['small-chamber-organ', 55, 79, 2, MAJOR, 8, 100, 'running', 0.9],
]

// --- Chords ----------------------------------------------------------------------------

/**
 * The changes: a preset, whether its chords are held through, struck every two
 * beats or broken into eighths, the tempo, the beats each chord stands for, and
 * the chords with their notes.
 */
const CHORDS = `
  small-chamber-organ held 90 4: Cm 48 60 63 67, Fm/C 48 60 65 68, G 43 59 62 67, Cm 48 60 63 67
  dry-booth-tines struck 88 4: Bb 46 58 62 65, Gm7 43 58 62 65, Eb 39 58 63 67, F 41 57 60 65
  dark-wood-upright struck 120 4: D 50 57 62 66, A/C# 49 57 61 64, Bm 47 59 62 66, G 43 59 62 67
  close-felt-piano held 72 4: Am 45 57 60 64, F 41 57 60 65, C/E 40 55 60 64, G 43 55 59 62
  viola-rank-room held 76 4: Eb 51 58 63 67, Cm 48 60 63 67, Ab 44 60 63 68, Bb 46 58 62 65
  bridge-pickup-plate struck 104 4: G 43 50 55 59 62, C 48 52 55 60 64, Dsus4 50 57 62 67, D 50 57 62 66
  small-harp-room broken 96 4: C 48 55 60 64, Am 45 57 60 64, F 41 57 60 65, G 43 55 59 62
  flatpick-chamber broken 108 4: Em 40 55 59 64, C 48 55 60 64, G 43 55 59 62, D 50 57 62 66
  gathered-unison held 70 4: F#m 42 57 61 66, D 50 57 62 66, A 45 57 61 64, E 40 56 59 64
  aurora-quick-brass-section struck 112 2: Am 45 57 60 64, Dm 50 57 62 65, E 52 56 59 64, Am 45 57 60 64
  quartet-on-ee held 66 4: G 43 55 59 62, Em 40 55 59 64, C 48 55 60 64, D 50 57 62 66
  dusk-soft-brass held 80 4: C5 36 48 55 60, Bb5 34 46 53 58, Fm 41 56 60 65, G 43 55 59 62
`

/** The strokes of one chord that begins at a beat. */
function handOf(hand: string, at: number, beats: number, notes: readonly number[]): Stroke[] {
  if (hand === 'held') return notes.map((note) => [at, beats * 0.97, note, 0.75])
  if (hand === 'struck') {
    return Array.from({ length: beats / 2 }, (_, strike) =>
      notes.map((note): Stroke => [at + 2 * strike, 1.7, note, 0.75]),
    ).flat()
  }
  const round = [...notes, ...notes.slice(2, -1).reverse()]
  return Array.from({ length: beats * 2 }, (_, i): Stroke => {
    return [at + i * 0.5, 0.7, round[i % round.length], i % 4 === 0 ? 0.85 : 0.7]
  })
}

function changes(recipe: string): Recipe {
  const [head, written] = recipe.trim().split(': ')
  const [preset, hand, ...counts] = head.split(' ')
  const [tempo, each] = counts.map(Number)
  const chords = written.split(', ').map((chord) => chord.split(' '))
  const strokes = chords.flatMap(([, ...notes], i) =>
    handOf(hand, i * each, each, notes.map(Number)),
  )
  const beats = each * chords.length
  const chordSec = (each * 60) / tempo
  return {
    name: `${preset}, ${hand} at ${tempo}`,
    kind: 'chords',
    patch: bankPatch(preset),
    play: inBeats(beats, tempo, strokes),
    grid: { bpm: tempo, beats, beatsPerBar: 4 },
    notes: notesOf(strokes, tempo).map((note) => ({ ...note, slurred: false })),
    chords: chords.map(([symbol], i) => {
      return { atSec: i * chordSec, endSec: (i + 1) * chordSec, symbol }
    }),
    strokes: [],
  }
}

// --- Beats -----------------------------------------------------------------------------

const [SOFT_KIT, , CLUB_KIT] = KIT_INSTRUMENTS

/** What each key of a kit is called by whoever listens to it. */
const DRUMS: Readonly<Record<string, Readonly<Record<number, string>>>> = {
  [SOFT_KIT]: {
    [KIT.kick]: 'kick',
    [KIT.snare]: 'snare',
    [KIT.hat]: 'hat',
    [KIT.open]: 'open hat',
    [KIT.lowTom]: 'tom',
    [KIT.highTom]: 'tom',
  },
  [CLUB_KIT]: {
    [CLUB.kick]: 'kick',
    [CLUB.snare]: 'snare',
    [CLUB.hat]: 'hat',
    [CLUB.open]: 'open hat',
    [CLUB.crash]: 'cymbal',
  },
}

/** A loop of drums by its kit and which of its characters, its tempo, its bars, how much room, and its rows. */
function beat(
  name: string,
  kit: string,
  character: number,
  tempo: number,
  bars: number,
  mix: number,
  rows: readonly Row[],
): Recipe {
  const toBeats = WRITTEN_BPM / 60
  const strokes = strokesOf(bars, rows).map(([at, hold, note, gain]): Stroke => [
    at * toBeats,
    hold * toBeats,
    note,
    gain,
  ])
  const beats = bars * 4
  return {
    name: `${name} at ${tempo}`,
    kind: 'strokes',
    patch: madePatch(name, { deviceId: kit, params: { kit: character } }, room(mix)),
    play: inBeats(beats, tempo, strokes),
    grid: { bpm: tempo, beats, beatsPerBar: 4 },
    notes: [],
    chords: [],
    strokes: strokes
      .map(([at, , note, gain = 1]) => ({ atSec: (at * 60) / tempo, drum: DRUMS[kit][note], gain }))
      .sort((one, other) => one.atSec - other.atSec),
  }
}

const BEATS = (): Recipe[] => [
  beat('kick under hats', SOFT_KIT, 0, 118, 1, 0, [
    row(KIT.kick, 'X... X... X... X...'),
    row(KIT.hat, 'x.x. x.x. x.x. x.x.'),
  ]),
  beat('backbeat', SOFT_KIT, 1, 92, 2, 0, [
    row(KIT.kick, 'X... .... x.x. ....'),
    row(KIT.snare, '.... X... .... X...'),
    row(KIT.hat, 'x.o. x.o. x.o. x.o.'),
  ]),
  beat('break with ghosts', SOFT_KIT, 2, 104, 2, 0, [
    row(KIT.kick, 'X.X. .... ..X. .... X.X. .... .X.. ....'),
    row(KIT.snare, '.... X..- .-.. X... .... X..- .-.. X.-.'),
    row(KIT.hat, 'x.x. x.x. x.x. x.x.'),
  ]),
  beat('swung sixteenths', CLUB_KIT, 0, 88, 2, 0, [
    row(KIT.kick, 'X... ..x. ..X. .... X... ..x. .x.. ....', { swing: 0.3 }),
    row(KIT.snare, '.... X... .... X...', { swing: 0.3 }),
    row(KIT.hat, 'xoxo xoxo xoxo xoxo', { swing: 0.3 }),
  ]),
  beat('hats alone', SOFT_KIT, 2, 96, 1, 0, [row(KIT.hat, 'x.o. x.o. x.o. x.oo')]),
  beat('one kick', CLUB_KIT, 1, 126, 1, 0, [row(KIT.kick, 'X... X... X... X...')]),
  beat('four on the floor', CLUB_KIT, 2, 124, 2, 0, [
    row(KIT.kick, 'X... X... X... X...'),
    row(KIT.snare, '.... x... .... x...'),
    row(KIT.open, '..x. ..x. ..x. ..x.'),
  ]),
  beat('half time', SOFT_KIT, 3, 140, 2, 0.2, [
    row(KIT.kick, 'X... .... .... ..x. X... .... .... ....'),
    row(KIT.snare, '.... .... X... ....'),
    row(KIT.hat, 'x.x. x.x. x.x. x.x.'),
  ]),
  beat('kick on one and four', CLUB_KIT, 0, 110, 2, 0, [
    row(KIT.kick, 'X... .... .... x...'),
    row(KIT.snare, '.... .... x... ....'),
    row(KIT.hat, 'x.x. x.x. x.x. x.x.'),
  ]),
  beat('quick break', CLUB_KIT, 3, 168, 2, 0, [
    row(KIT.kick, 'X.x. .... ..X. ....'),
    row(KIT.snare, '.... X..- .-.. X...'),
    row(KIT.hat, 'x.x. x.x. x.x. x.x.'),
  ]),
  beat('shuffle', SOFT_KIT, 1, 100, 2, 0.2, [
    row(KIT.kick, 'X... .... X.x. ....', { swing: 0.25 }),
    row(KIT.snare, '.... X... .... X..o', { swing: 0.25 }),
    row(KIT.hat, 'x.xo x.xo x.xo x.xo', { swing: 0.25 }),
  ]),
  beat('toms answering', SOFT_KIT, 0, 108, 2, 0, [
    row(KIT.kick, 'X... .... X... ....'),
    row(KIT.snare, '.... X... .... X...'),
    row(KIT.lowTom, '.... .... .... .... .... .... .... ..x.'),
    row(KIT.highTom, '.... .... .... .... .... .... ..x. ....'),
  ]),
]

// --- What plays nothing ----------------------------------------------------------------

/** White noise alone: a pad with its noise full up and its own tone filtered away. */
const noise = (params: Readonly<Record<string, number>> = {}): PatchDevice => ({
  deviceId: 'ember',
  params: {
    osc1Shape: 3,
    osc1Coarse: -24,
    noiseLevel: 1,
    filterType: 1,
    cutoff: 200,
    velToAmp: 0,
    ampAttack: 0.005,
    ampRelease: 0.03,
    ...params,
  },
})

/** A filter that goes up once from 200 Hz to 12.8 kHz. */
const riser = (seconds: number): PatchDevice => ({
  deviceId: 'auto-filter',
  params: {
    type: 0,
    slope: 1,
    cutoffHz: 1600,
    resonance: 0.8,
    lfoAmount: 100,
    lfoRateHz: 0.99 / seconds,
    lfoShape: 2,
    mix: 1,
  },
})

const LOW_A = 21
const once = (seconds: number): SetRecipe['play'] => ({
  durationSec: seconds,
  phrase: { notes: [{ atSec: 0, durSec: seconds, note: LOW_A, gain: 0.8 }] },
})

const NOTHING: readonly (readonly [name: string, patch: Patch, play: SetRecipe['play']])[] = [
  ['noise that stands still', madePatch('noise', noise()), heldRound(3, [LOW_A], 0.5)],
  ['a riser', madePatch('riser', noise(), [riser(4)]), once(4)],
  ['rain', bankPatch('rain-on-glass'), heldRound(4, [60], 1)],
  ['a burst of noise', madePatch('burst', noise({ ampDecay: 0.4, ampSustain: 0 })), once(1.5)],
  ['noise that swells', madePatch('swell', noise({ ampAttack: 1.5 })), once(3)],
  ['noise in a room', madePatch('dim', noise({ cutoff: 900 }), room(0.5)), once(2.5)],
]

const nothing = ([name, patch, play]: (typeof NOTHING)[number]): Recipe => ({
  name,
  kind: 'nothing',
  patch,
  play,
  notes: [],
  chords: [],
  strokes: [],
})

// --- The set ---------------------------------------------------------------------------

const PARTS = {
  lines: (): Recipe[] => LINES.map((recipe, index) => line(recipe, 100 + index)),
  chords: (): Recipe[] => CHORDS.trim().split('\n').map(changes),
  beats: BEATS,
  nothing: (): Recipe[] => NOTHING.map(nothing),
} as const

export type PlayedPart = keyof typeof PARTS

async function render({ patch, play, ...is }: Recipe): Promise<PlayedSound> {
  const { channels, sampleRate } = await renderPatch(patch, {
    ...play,
    sampleRate: SAMPLE_RATE,
    compile: compileFromDisk,
    sliceMs: 0,
  })
  return { ...is, audio: channels, sampleRate }
}

/** The set, or one part of it. */
export async function playedSet(part: PlayedPart): Promise<PlayedSound[]> {
  const sounds: PlayedSound[] = []
  for (const recipe of PARTS[part]()) sounds.push(await render(recipe))
  return sounds
}

// --- Tones made here -------------------------------------------------------------------

/** A tone made of sines, for a behavior that is easier to write down than to find in an instrument. */
export interface Tone {
  readonly atSec: number
  /** Where it is let go: it is gone `fadeSec` after that. */
  readonly endSec: number
  /** A MIDI note, or where the pitch is so many seconds after the start. */
  readonly note: number | ((sec: number) => number)
  /** How strong each multiple of the pitch is, the pitch itself first. */
  readonly partials?: readonly number[]
  readonly level?: (sec: number) => number
  readonly attackSec?: number
  readonly fadeSec?: number
}

/** Tones added up, so many seconds of them. */
export function tones(seconds: number, all: readonly Tone[]): Float32Array {
  const out = new Float32Array(Math.round(seconds * SAMPLE_RATE))
  const turnOf = (pitch: number): number =>
    (2 * Math.PI * 440 * 2 ** ((pitch - 69) / 12)) / SAMPLE_RATE
  for (const { atSec, endSec, note, partials = [1], level, ...edges } of all) {
    const { attackSec = 0.01, fadeSec = 0.03 } = edges
    const from = Math.round(atSec * SAMPLE_RATE)
    const until = Math.min(out.length, Math.round((endSec + fadeSec) * SAMPLE_RATE))
    const turn = typeof note === 'number' ? turnOf(note) : 0
    let phase = 0
    for (let i = from; i < until; i += 1) {
      const sec = (i - from) / SAMPLE_RATE
      phase += typeof note === 'number' ? turn : turnOf(note(sec))
      const left = (endSec - atSec + fadeSec - sec) / fadeSec
      const edge = Math.max(0, Math.min(1, sec / attackSec, left)) * (level?.(sec) ?? 1)
      // Every sine out of the two before it, which is quicker than asking for each.
      const twice = 2 * Math.cos(phase)
      let sine = Math.sin(phase)
      let before = 0
      let sum = 0
      for (const partial of partials) {
        sum += partial * sine
        const next = twice * sine - before
        before = sine
        sine = next
      }
      out[i] += 0.2 * edge * sum
    }
  }
  return out
}

/** A drum with a skin: its pitch falls at once, and it dies away by 8.7 dB in `dies` seconds. */
export const drum = (atSec: number, dies: number): Tone => ({
  atSec,
  endSec: atSec + 10 * dies,
  note: (sec) => 33 + 30 * Math.exp(-sec / 0.02),
  level: (sec) => 4 * Math.exp(-sec / dies),
  attackSec: 0.001,
})

/** A hat or a cymbal: it dies away by 8.7 dB in `dies` seconds, and somebody may shut it before. */
export interface Metal {
  readonly atSec: number
  readonly level: number
  readonly dies?: number
  readonly shutSec?: number
}

/** Kicks, and hats made of the highs of a noise, each as loud as is said. */
export function kicksAndHats(
  seconds: number,
  kicks: readonly number[],
  hats: readonly Metal[],
): Float32Array {
  const sound = tones(
    seconds,
    kicks.map((at) => drum(at, 0.08)),
  )
  const chance = seededRandom(1, 'hats')
  for (const { atSec, level, dies = 0.025, shutSec = seconds } of hats) {
    const from = Math.round(atSec * SAMPLE_RATE)
    const count = Math.round(Math.min(4 * dies, shutSec - atSec) * SAMPLE_RATE)
    let [last, before] = [0, 0]
    for (let k = 0; k < count; k += 1) {
      // The highs of a noise are what changes in it from one sample to the next.
      const value = 2 * chance() - 1
      const highs = value - 2 * last + before
      sound[(from + k) % sound.length] += level * highs * Math.exp(-k / (dies * SAMPLE_RATE))
      before = last
      last = value
    }
  }
  return sound
}

/** A burst of noise that is gone by 8.7 dB in `dies` seconds: the rattle of a snare, or the stick on a skin. */
export function burst(
  into: Float32Array,
  atSec: number,
  level: number,
  dies: number,
  seed: number,
): void {
  const chance = seededRandom(seed, 'burst')
  const from = Math.round(atSec * SAMPLE_RATE)
  const count = Math.min(into.length - from, Math.round(8 * dies * SAMPLE_RATE))
  for (let k = 0; k < count; k += 1) {
    into[from + k] += level * (2 * chance() - 1) * Math.exp(-k / (dies * SAMPLE_RATE))
  }
}

/** A skin whose tone is so many hertz and rings on for a while, as a tom's does. */
export const skin = (atSec: number, hz: number, level: number, dies: number): Tone => ({
  atSec,
  endSec: atSec + 6 * dies,
  note: (sec) => 69 + 12 * Math.log2(hz / 440) + 3 * Math.exp(-sec / 0.015),
  partials: [1, 0.25],
  level: (sec) => level * Math.exp(-sec / dies),
  attackSec: 0.001,
})

/** A sound at another rate, each sample drawn between the two it lies between. A lower rate has to hold all there is in it. */
export function atRate(sound: Float32Array, rate: number): Float32Array {
  const count = Math.round((sound.length * rate) / SAMPLE_RATE)
  return Float32Array.from({ length: count }, (_, i) => {
    const at = (i * SAMPLE_RATE) / rate
    const before = sound[Math.floor(at)]
    return before + (at % 1) * ((sound[Math.ceil(at)] ?? 0) - before)
  })
}

/**
 * A sound as a worn record gives it back: six clicks a second at no even
 * distances, each a millisecond of noise about as loud as the sound itself. A
 * third of them are two, five milliseconds apart.
 */
export function clicking(sound: Float32Array): Float32Array {
  const chance = seededRandom(1, 'clicks')
  let power = 0
  for (const value of sound) power += value * value
  const usual = Math.sqrt(power / sound.length)
  const long = Math.round(0.001 * SAMPLE_RATE)
  const each = Math.round(SAMPLE_RATE / 6)
  const out = sound.slice()
  for (let i = 0; (i + 1) * each <= sound.length; i += 1) {
    const from = i * each + Math.floor(0.8 * chance() * each)
    const level = usual * (1 + 2 * chance())
    for (const first of i % 3 === 0 ? [from, from + 5 * long] : [from]) {
      for (let k = 0; k < long; k += 1) out[first + k] += level * (2 * chance() - 1)
    }
  }
  return out
}

/** What a scan has heard of a sound. Of one that is made here only its silence is asked, so it is one for all. */
const SCANNED = hearSound([tones(0.5, [{ atSec: 0, endSec: 0.4, note: 60 }])], SAMPLE_RATE)

/** What is heard of samples made here. Whatever it is, its text keeps to its limit and is read back. */
export function heardIn(audio: readonly Float32Array[], grid?: PlayingGrid): Playing {
  const silent = audio.every((channel) => channel.every((value) => value === 0))
  const playing = playingOf(audio, SAMPLE_RATE, { ...SCANNED, key: null, silent }, grid)
  const text = playingText(playing, grid)
  expect(text.length).toBeLessThanOrEqual(1600)
  expect(readBack(text, grid).issues, text).toEqual([])
  return playing
}

/** The note that a tone begins on. */
export const written = ({ note }: Tone): number => (typeof note === 'number' ? note : note(0))

/** What is wrong with the notes that were heard of a line, beside the ones that were made. */
export function wrongIn(
  { kind, notes }: Playing,
  made: readonly Tone[],
  mostLateMs = 30,
): string[] {
  const wrong: string[] = []
  if (kind !== 'line') wrong.push(`it is heard as ${kind}`)
  if (notes.length !== made.length) {
    wrong.push(
      `${notes.length} notes for ${made.length}: ${notes.map((n) => n.note.toFixed(1)).join(' ')}`,
    )
  }
  notes.forEach(({ endSec }, i) => {
    if (endSec > notes[i + 1]?.atSec) wrong.push(`note ${i + 1} goes on under the next`)
  })
  made.forEach((tone, i) => {
    const heard = notes[i]
    if (!heard) return
    const cents = 100 * (heard.note - written(tone))
    const late = 1000 * (heard.atSec - tone.atSec)
    if (Math.abs(cents) > 10) wrong.push(`note ${i + 1} is ${cents.toFixed(0)} cents off`)
    if (Math.abs(late) > mostLateMs) wrong.push(`note ${i + 1} is ${late.toFixed(0)} ms late`)
  })
  return wrong
}

/** The drums of every stroke that is heard of a loop of 120 beats a minute. */
export function drumsOf(sound: Float32Array): string[] {
  const beats = (2 * sound.length) / SAMPLE_RATE
  const { strokes } = heardIn([sound], { bpm: 120, beats, beatsPerBar: 4 })
  return strokes.map(({ drums }) => [...drums].sort().join(' '))
}

// --- A text read back ------------------------------------------------------------------

/** What the readers of the notation make of the rows of a text. */
export interface Back {
  /** What they complain of. */
  readonly issues: readonly string[]
  /** How many bars its rows have. */
  readonly bars: number
  readonly notes: readonly BeatNote[]
  readonly low: readonly BeatNote[]
  readonly high: readonly BeatNote[]
  readonly chords: readonly (readonly [symbol: string, beat: number, beats: number])[]
  readonly hits: readonly StepHit[]
}

/** Reads every row of a text as a piece would. With no grid its bars are what they say they are. */
export function readBack(text: string, grid?: PlayingGrid): Back {
  const issues: string[] = []
  const read = <T>({ value, issues: found }: Reading<T>): T => {
    issues.push(...found.map(({ message }) => message))
    return value
  }
  const rows = new Map<string, string>()
  for (const line of text.split('\n')) {
    const [, name, row] = /^([a-z ]+): (.*)$/.exec(line) ?? []
    if (name !== undefined) rows.set(name, row)
  }
  const [first = ''] = rows.values()
  const written = first === '' ? 0 : first.replace(/^\||\|$/g, '').split('|').length
  const bars = grid ? Math.ceil(grid.beats / grid.beatsPerBar) : written
  const shape = { beatsPerBar: grid?.beatsPerBar ?? 4, bars }
  const notesOf = (name: string): BeatNote[] => {
    const row = rows.get(name)
    return row === undefined ? [] : read(readNotes(row, shape))
  }
  const [notes, low, high] = ['notes', 'low', 'high'].map(notesOf)
  const chords = rows.has('chords') ? read(readChords(rows.get('chords') ?? '', shape)) : []
  for (const name of ['notes', 'low', 'high', 'chords']) rows.delete(name)
  const step = Number(/\(step ([\d.]+)\)/.exec(text)?.[1])
  const hits = rows.size > 0 ? read(readSteps(Object.fromEntries(rows), shape, { step })) : []
  for (const [, row] of text.matchAll(/^[\d.]+s-[\d.]+s: (\D.*)$/gm)) {
    if (text.startsWith('One note')) read(readPhrase(row, 4))
    else read(readChords(row, { beatsPerBar: 4, bars: row.split(' ').length }))
  }
  return {
    ...{ issues, bars, notes, low, high, hits },
    chords: chords.flatMap(({ chord, beat, beats }) =>
      chord ? [[chord.symbol, beat, beats]] : [],
    ),
  }
}
