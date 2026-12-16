// The passages that sounds are heard through, so that a person can choose
// between them by ear. A passage is a small piece in the format of every piece,
// one for each way a sound can be heard. One of its parts plays the sound that
// is tried, and nothing else changes from one sound to the next. That sound is
// heard alone first, soft and low, then plainly, then quick and high, and after
// that with a few others under it that leave it room. It has the place in the
// mix that its role gives it and a little of one small room, so it is heard as
// it is in real music.
//
// All of them are the same five bars of one tune, so that what is under a tune
// is what is under a chord as well. Only an effect that is recorded has no tune:
// it is alone for as long as it lasts, and is then heard once more with the
// others.

import { type JsonObject, type JsonValue } from '../../core/json'
import { beatsTake, type LoopFacts } from '../../library/fit'
import { keyName, type MusicKey, pitchName, readKey, readPitch, usesFlats } from '../music'
import { listed } from '../names'
import { type PartSound, type Role } from '../piece'
import { planCut } from '../piece/cut-plan'
import { drumNamed } from '../piece/drums'
import { groupOf, placeOf } from '../piece/roles'
import { planLoop } from '../piece/takes'
import { amount, counted, quoted } from '../say'

/** What the part is called that plays the sound that is tried. */
export const TRIED = 'it'

/** The lowest and the highest note something has. */
export type Range = readonly [low: number, high: number]

/** A sound that is to be heard in a passage. */
export interface Candidate {
  readonly sound: PartSound
  /** Which preset it is heard with, for an instrument that has some. */
  readonly preset?: string
  /** The notes it is of use in, where that is known and the sound does not say it itself. */
  readonly range?: Range
  /** How many beats a bar of it has, for a loop whose file says so. */
  readonly beatsPerBar?: number
}

/** What loops are fitted to. With neither each of them is played as it is. */
export interface FitTo {
  readonly tempo?: number
  /** A key that `readKey` reads. */
  readonly key?: string
}

export interface Passage {
  /** The piece, as a document. */
  readonly document: JsonObject
  /** What was done so that this sound can play it, a sentence each. */
  readonly said: readonly string[]
}

/** Why a sound cannot be heard in a passage, and what to do instead. */
interface Wrong {
  readonly wrong: string
}

/** What is known of a loop that has a beat. Undefined for any other sound. */
const loopIn = ({ plays }: PartSound): LoopFacts | undefined =>
  plays.kind === 'recording' && plays.loop !== 'bed' ? plays.loop : undefined

/** Whether a tempo and a key that are given change the passage of a sound. */
export const isFitted = (sound: PartSound): boolean => loopIn(sound) !== undefined

/** The passage that a sound is heard through as something. */
export function passageFor(
  candidate: Candidate,
  as: Role,
  fit: FitTo = {},
): Passage | { readonly wrong: string } {
  const loop = loopIn(candidate.sound)
  if (loop) return ofLoop(candidate, loop, as, fit)
  const heard = heardAs(candidate, as)
  return 'wrong' in heard ? heard : { document: songOf(candidate, as, heard), said: heard.said }
}

// --- The tune -----------------------------------------------------------------------------------

/** Beats per minute: five bars are nine seconds, and a chord that is held for one of them has time to speak. */
const TEMPO = 132
const KEY = 'F major'
const BEATS = 4
const BAR_SEC = (BEATS * 60) / TEMPO
/** How long a sound is heard alone, and with the others, in bars. */
const ALONE = 3
const TOGETHER = 2
/** The most bars that a recording is alone for, so that it is over when the others come in. */
const MOST_ALONE = 5

/**
 * What is played in one go. It is written as a piece writes its notes, and is
 * moved as one where a sound has not its notes. No two notes of it that sound
 * together have the same name, so that they are never moved onto each other.
 */
type Phrase = string

/** Lines that sound together, each of them phrases that follow one another. */
type Lines = readonly (readonly Phrase[])[]

interface Tune {
  /** Soft and low, then plain, then quick and high for three beats, and a beat of rest. */
  readonly alone: Lines
  readonly together: Lines
}

/** A phrase that is struck this hard, of 127. A plain one is struck as a piece strikes what says nothing. */
const struck =
  (velocity: number) =>
  (notes: string): Phrase =>
    notes.replace(/(?<!r):[\d.]+/g, (beats) => `${beats}@${velocity}`)
const soft = struck(42)
const hard = struck(104)

const SUNG: Tune = {
  alone: [
    [
      soft('D4:1.5 C4:0.5 A3:2'),
      'Bb3:0.5 D4:0.5 F4:1 A4:2',
      hard('G4:0.5 C5:0.5 E5:0.5 F5:0.25 E5:0.25 C5:0.5 D5:0.5 r:1'),
    ],
  ],
  together: [['C5:1.5 A4:0.5 D5:1 Bb4:1 | A4:4']],
}

/** What each role plays that has notes. The windows they lie in are ones that nearly all instruments of the package have. */
const TUNES: Readonly<Record<Tuneful, Tune>> = {
  lead: SUNG,
  voice: SUNG,
  pluck: {
    alone: [
      [
        soft('A3:0.5 D4:0.5 F4:0.5 C4:0.5 D4:0.5 F4:0.5 A4:1'),
        'Bb3:0.5 D4:0.5 F4:0.5 A4:0.5 F4:0.5 D4:0.5 A4:1',
        hard('G4:0.25 C5:0.25 E5:0.25 F5:0.25 E5:0.5 C5:0.5 D5:0.5 G4:0.5 r:1'),
      ],
    ],
    together: [['A4:0.5 C5:0.5 G4:0.5 F4:0.5 D4:0.5 F4:0.5 A4:1 | F4:4']],
  },
  // The same an octave higher.
  bell: {
    alone: [
      [
        soft('A4:0.5 D5:0.5 F5:0.5 C5:0.5 D5:0.5 F5:0.5 A5:1'),
        'Bb4:0.5 D5:0.5 F5:0.5 A5:0.5 F5:0.5 D5:0.5 A5:1',
        hard('G5:0.25 C6:0.25 E6:0.25 F6:0.25 E6:0.5 C6:0.5 D6:0.5 G5:0.5 r:1'),
      ],
    ],
    together: [['A5:0.5 C6:0.5 G5:0.5 F5:0.5 D5:0.5 F5:0.5 A5:1 | F5:4']],
  },
  bass: {
    alone: [
      [
        soft('D2:2.5 A1:1.5'),
        'Bb1:1.5 Bb1:0.5 D2:1 F2:1',
        hard('C3:0.5 C3:0.25 C3:0.25 G2:0.5 Bb2:0.5 C3:0.5 D3:0.5 r:1'),
      ],
    ],
    together: [['F2:1.5 F2:0.5 Bb1:1.5 C2:0.5 | F2:4']],
  },
  chords: {
    alone: [
      [
        soft('[A3 C4 D4 F4]:4'),
        '[Bb3 D4 F4 A4]:1.5 [Bb3 D4 F4]:0.5 [Bb3 D4 F4 A4]:2',
        hard(
          '[G4 C5 E5]:0.5 [G4 C5 E5]:0.25 [G4 C5 E5]:0.25 r:0.5 [G4 C5 E5]:0.5 [A4 C5 F5]:0.5 [G4 C5 E5]:0.5 r:1',
        ),
      ],
    ],
    together: [['[A3 C4 E4 G4]:1.5 [A3 C4 E4 G4]:0.5 [Bb3 D4 F4 A4]:2 | [A3 C4 F4 G4]:4']],
  },
  pad: {
    alone: [
      [soft('[D3 A3 C4 F4]:4'), '[F3 Bb3 D4 A4]:4', hard('[E4 G4 C5]:1.5 [D4 F4 Bb4]:1.5 r:1')],
    ],
    together: [['[A3 C4 F4 G4]:4 | [A3 C4 F4]:4']],
  },
  drone: {
    // One note lies on, and others come over it.
    alone: [[soft('D3:11 r:1')], ['r:4 A3:7 r:1'], [hard('r:8 [C4 F4]:3 r:1')]],
    together: [['[F3 C4]:8']],
  },
}

type Tuneful = 'lead' | 'voice' | 'bass' | 'chords' | 'pluck' | 'bell' | 'pad' | 'drone'
const isTuneful = (role: Role): role is Tuneful => Object.hasOwn(TUNES, role)

/** Three bars of a drum by itself, and two with the others. A sign is a sixteenth: `o` soft, `x` plain, `X` hard. */
const FIGURES = {
  kick: {
    alone: 'o.......o.......|x.......x.x.....|X..X..X.X.X.....',
    together: 'x.......x.x.....|x...............',
  },
  snare: {
    alone: '....o.......o...|....x.......x...|....X..o.oX.....',
    together: '....x.......x..o|....x...........',
  },
  hats: {
    alone: 'o...o...o...o...|x.x.x.x.x.x.x.x.|XoxoXoxoXoxo....',
    together: 'x.x.x.x.x.x.x.x.|x...............',
  },
  percussion: {
    alone: 'o..o..o.....o...|x..x..x.....x...|X.xX.xX.xX.x....',
    together: 'x..x..x...x.x...|x...............',
  },
} as const

type Drum = keyof typeof FIGURES
const isDrum = (role: Role): role is Drum => Object.hasOwn(FIGURES, role)

/** What each of them can be in a kit, and what is nearest to it in one that has none. The first that is there is played. */
const DRUMS: Readonly<
  Record<Drum, { readonly its: readonly string[]; readonly near: readonly string[] }>
> = {
  kick: { its: ['kick'], near: ['sub', 'tom'] },
  snare: { its: ['snare'], near: ['clap', 'rim'] },
  hats: { its: ['hat', 'open hat'], near: ['ride', 'crash', 'shaker'] },
  percussion: {
    its: ['tom', 'conga', 'percussion', 'bongo', 'shaker', 'tambourine', 'cowbell'],
    near: [],
  },
}
/** The three that a beat is made of. */
const OF_A_BEAT = ['kick', 'snare', 'hats'] as const

/** The note that an instrument strikes where it is heard as one drum: low for a low one. */
const STRUCK_AT: Readonly<Record<Drum, number>> = { kick: 36, snare: 60, hats: 60, percussion: 60 }

// --- What is under it ---------------------------------------------------------------------------

type Under = 'bass' | 'chords' | 'pad' | 'drums'

/** A part that can be under the sound that is tried. */
interface Other {
  readonly sound: JsonObject
  /** What it is called where a person is told of it. */
  readonly called: string
  /** What it plays. The bass and the drums come in a beat before the bar. */
  readonly play: JsonValue
}

const UNDER: Readonly<Record<Under, Other>> = {
  bass: {
    sound: { sound: 'string-bass' },
    called: 'the bass',
    play: 'C3:1 | F2:1.5 F2:0.5 Bb2:1.5 C3:0.5 | F2:4',
  },
  chords: {
    sound: { sound: 'felt-piano' },
    called: 'the piano',
    play: '[A3 C4 E4 G4]:2 [Bb3 D4 F4 A4]:2 | [A3 C4 F4 G4]:4',
  },
  pad: {
    sound: { sound: 'organ' },
    called: 'the organ',
    play: '[A3 C4 F4 G4]:4 | [A3 C4 F4]:4',
  },
  drums: {
    sound: { sound: 'drum-kit', preset: 'Brushed' },
    called: 'the drums',
    play: {
      steps: {
        kick: '....|x.......x.x.....|x...............',
        snare: '..oo|....x.......x...|................',
        hat: 'o.o.|x.x.x.x.x.x.x.x.|x...............',
      },
    },
  },
}

/** What is under each role: nothing that shares its place in the mix. */
const UNDER_ROLE: Readonly<Record<Role, readonly Under[]>> = {
  lead: ['chords', 'bass'],
  voice: ['chords', 'bass'],
  bass: ['chords', 'drums'],
  drums: ['chords', 'bass'],
  kick: ['chords', 'bass'],
  snare: ['chords', 'bass'],
  hats: ['chords', 'bass'],
  percussion: ['chords', 'bass'],
  chords: ['bass', 'drums'],
  pluck: ['pad', 'bass'],
  bell: ['pad', 'bass'],
  pad: ['bass', 'drums'],
  drone: ['bass', 'drums'],
  effect: ['chords', 'bass'],
  texture: ['chords', 'bass'],
}

/** How far the loudest of them lies under the place of the sound that is tried, in LU: enough to follow that one alone. */
const ROOM_FOR_IT = 6

/** One small room for all, which rings for under half a second, and how much of each goes there, in dB. */
const SPACES = { room: { device: 'fdn-reverb', preset: 'Room' } }
const SEND = { room: -14 }

/** The parts of a passage: the sound that is tried in the place of its role, and the others under it. */
function partsOf({ sound, preset }: Candidate, as: Role, under: readonly Under[]): JsonObject {
  const level = placeOf(as) - ROOM_FOR_IT - Math.max(...under.map(placeOf))
  return {
    [TRIED]: { sound: sound.id, ...(preset !== undefined && { preset }), role: as, send: SEND },
    ...Object.fromEntries(
      under.map((name) => [name, { ...UNDER[name].sound, role: name, level, send: SEND }]),
    ),
  }
}

const titleOf = (as: Role): string => `A passage for ${as}`

/** The names in a passage, as whoever only hears it knows them. */
const PLAIN: readonly (readonly [name: RegExp, plain: string])[] = [
  [new RegExp(`"${TRIED}"`, 'g'), 'it'],
  ...Object.entries(UNDER).map(
    ([name, { called }]) => [new RegExp(`"${name}"`, 'g'), called] as const,
  ),
  [/\bin alone\b/g, 'where it is alone'],
  [/\bin together\b/g, 'where the others play'],
  [/\band together\b/g, 'and where the others play'],
]

/** What a report says of a passage, as a sentence that can be read with nothing known of how that is written. */
export function inPlainWords(said: string): string {
  const plain = PLAIN.reduce((text, [name, word]) => text.replace(name, word), said)
  return `${plain[0].toUpperCase()}${plain.slice(1)}${plain.endsWith('.') ? '' : '.'}`
}

/** What the sound that is tried plays. */
interface Heard {
  readonly alone: JsonValue
  /** The bars it has for that. */
  readonly bars: number
  /** Absent for one that goes on from before. */
  readonly together?: JsonValue
  readonly said: readonly string[]
}

function songOf(candidate: Candidate, as: Role, { alone, bars, together }: Heard): JsonObject {
  const under = UNDER_ROLE[as]
  const others = under.map((name) => [name, UNDER[name].play] as const)
  return {
    ...{ title: titleOf(as), tempo: TEMPO, key: KEY },
    parts: partsOf(candidate, as, under),
    spaces: SPACES,
    sections: {
      alone: { bars, play: { [TRIED]: alone } },
      together: {
        ...{ bars: TOGETHER, pickup: 1 },
        play: {
          ...(together !== undefined && { [TRIED]: together }),
          ...Object.fromEntries(others),
        },
      },
    },
    form: 'alone together',
    // It goes out over its last chord, so that every passage is as long as its bars.
    mix: { fadeOut: 2 },
  }
}

// --- What a sound plays ---------------------------------------------------------------------------

const HELD = { hold: true }

function heardAs({ sound, range: known }: Candidate, as: Role): Heard | Wrong {
  const { plays, drums, name } = sound
  if (drums) return onKit(name, drums, as)
  const recorded = plays.kind === 'recording' ? plays : undefined
  if (recorded?.loop === 'bed') {
    return { alone: HELD, together: HELD, bars: ALONE, said: onlyFirst(recorded.seconds) }
  }
  const range = sound.range ?? known
  if (groupOf(as) === groupOf('drums')) {
    const drum = isDrum(as) ? as : isDrum(sound.role) ? sound.role : 'percussion'
    const { alone, together } = FIGURES[drum]
    const row = recorded ? undefined : pitchName(within(STRUCK_AT[drum], range))
    const steps = (signs: string): JsonObject => ({
      steps: row === undefined ? signs : { [row]: signs },
    })
    return { alone: steps(alone), together: steps(together), bars: ALONE, said: [] }
  }
  if (isTuneful(as)) {
    return recorded?.note === null ? ofNoNote(TUNES[as]) : inReach(TUNES[as], name, range)
  }
  if (recorded) return playedOnce(recorded.seconds)
  const [first, second] = [57, 60].map((note) => pitchName(within(note, range)))
  return { alone: `${first}:11 r:1`, together: `${second}:8`, bars: ALONE, said: [] }
}

/** The note a range has that is nearest to one. */
const within = (note: number, [low, high]: Range = [0, 127]): number =>
  Math.min(high, Math.max(low, note))

/** An effect or a texture that is recorded: once by itself, and once more with the others. A long one goes on under them instead. */
function playedOnce(seconds: number): Heard {
  // The others come in on the last beat of its bars, and by then it is over.
  const bars = Math.ceil((Math.ceil((seconds * TEMPO) / 60) + 1) / BEATS)
  const once = (count: number): JsonObject => ({
    steps: ['x', ...Array.from({ length: count * 4 * BEATS - 1 }, () => '.')].join(''),
  })
  return bars <= MOST_ALONE
    ? { alone: once(bars), together: once(TOGETHER), bars, said: [] }
    : { alone: once(ALONE), bars: ALONE, said: onlyFirst(seconds) }
}

/** How much is heard of a recording that is longer than all of its passage. */
function onlyFirst(seconds: number): string[] {
  const [heard, all] = [Math.floor((ALONE + TOGETHER) * BAR_SEC), Math.round(seconds)]
  return all > heard ? [`Only the first ${heard} of its ${amount(all)} s are heard.`] : []
}

// --- Notes ------------------------------------------------------------------------------------------

const written = (lines: Lines): JsonValue => {
  const all = lines.map((phrases) => phrases.join(' | '))
  return all.length === 1 ? all[0] : all
}

const NOTE = /[A-G]b?\d/g
/** A note or a chord, how long it lasts and how hard it is struck. */
const STROKE = /(\[[^\]]+\]|[A-G]b?\d)(:[\d.]+)(@\d+)?/g

const notesIn = (text: string): number[] =>
  (text.match(NOTE) ?? []).flatMap((name) => readPitch(name) ?? [])

/** A phrase with each of its notes where `to` puts it. One that it puts nowhere is not played. */
const moved = (phrase: Phrase, to: (note: number) => number | undefined): Phrase =>
  phrase.replace(STROKE, (_, notes: string, beats: string, velocity = '') => {
    const left = notesIn(notes).flatMap((note) => to(note) ?? [])
    const names = left.map((note) => pitchName(note, true)).join(' ')
    if (left.length === 0) return `r${beats}`
    return `${left.length === 1 ? names : `[${names}]`}${beats}${velocity}`
  })

const everyPhrase = (lines: Lines, change: (phrase: Phrase) => Phrase): Lines =>
  lines.map((phrases) => phrases.map(change))

/** How many octaves up or down bring everything between two notes into a range, the fewest there are. Undefined where none do. */
function octavesInto(lowest: number, highest: number, [low, high]: Range): number | undefined {
  const least = Math.ceil((low - lowest) / 12)
  const most = Math.floor((high - highest) / 12)
  return least > most ? undefined : Math.min(most, Math.max(least, 0))
}

/** A tune in the notes that a sound has. Each phrase keeps its line where a range holds all of it, and else each note finds its own octave. */
function inReach({ alone, together }: Tune, name: string, range: Range = [0, 127]): Heard | Wrong {
  let isMoved = false
  const without = new Set<number>()
  const reach = (phrase: Phrase): Phrase => {
    const notes = notesIn(phrase)
    const all = octavesInto(Math.min(...notes), Math.max(...notes), range)
    return moved(phrase, (note) => {
      const octaves = all ?? octavesInto(note, note, range)
      if (octaves === undefined) without.add(note % 12)
      else if (octaves !== 0) isMoved = true
      return octaves === undefined ? undefined : note + 12 * octaves
    })
  }
  const heard = { alone: everyPhrase(alone, reach), together: everyPhrase(together, reach) }
  const ends =
    range[0] === range[1] ? pitchName(range[0]) : range.map((n) => pitchName(n)).join(' to ')
  // In neither half of it may there be nothing to hear.
  if ([heard.alone, heard.together].some((lines) => notesIn(lines.flat().join(' ')).length === 0)) {
    return {
      wrong: `${quoted(name)} has ${ends}, which is too little for this passage. Hear it as "effect", which asks for one note that it has.`,
    }
  }
  const names = [...without].sort((a, b) => a - b).map((note) => pitchName(note, true).slice(0, -2))
  const said = [
    ...(isMoved ? [`It has ${ends}, so notes of the passage are moved by whole octaves.`] : []),
    ...(names.length > 0
      ? [`It has ${ends}, so ${listed(names)} ${names.length === 1 ? 'is' : 'are'} left out.`]
      : []),
  ]
  return { alone: written(heard.alone), together: written(heard.together), bars: ALONE, said }
}

/** A tune for what sounds the same at any note: each chord of it is one stroke. */
function ofNoNote({ alone, together }: Tune): Heard {
  const alike = (lines: Lines): JsonValue =>
    written(everyPhrase(lines, (phrase) => phrase.replace(/\[(\S+)[^\]]*\]/g, '$1')))
  return {
    ...{ alone: alike(alone), together: alike(together), bars: ALONE },
    said: ['It has no note that is known, so all of the passage is struck alike.'],
  }
}

// --- Kits ------------------------------------------------------------------------------------------

/** What a kit plays: a beat, or the one of its drums that is asked for. */
function onKit(name: string, drums: Readonly<Record<string, number>>, as: Role): Heard | Wrong {
  const has = Object.keys(drums)
  if (groupOf(as) !== groupOf('drums')) {
    return { wrong: `${quoted(name)} is a kit, which has drums and no notes. Hear it as "drums".` }
  }
  const first = (words: readonly string[]): string | undefined => {
    const key = words.map((word) => drumNamed(word, drums)).find((note) => note !== undefined)
    return has.find((drum) => drums[drum] === key)
  }
  const wanted: readonly Drum[] = isDrum(as) ? [as] : OF_A_BEAT
  const missing = wanted.filter((drum) => first(DRUMS[drum].its) === undefined)
  const played = new Map<Drum, string>()
  for (const drum of wanted) {
    const own = first([...DRUMS[drum].its, ...DRUMS[drum].near])
    if (own !== undefined) played.set(drum, own)
  }
  if (isDrum(as) && played.size === 0) {
    return { wrong: `${quoted(name)} has no ${as}. It has ${listed(has)}. Hear it as "drums".` }
  }
  // In a beat a drum of any other kind is better than none.
  const spare = has.filter((drum) => ![...played.values()].includes(drum))
  for (const drum of missing) {
    const other = played.has(drum) ? undefined : spare.shift()
    if (other !== undefined) played.set(drum, other)
  }
  const rows = (when: 'alone' | 'together'): JsonObject => ({
    steps: Object.fromEntries([...played].map(([drum, own]) => [own, FIGURES[drum][when]])),
  })
  const instead = missing.flatMap((drum) => played.get(drum) ?? []).map(quoted)
  const plays = `: ${listed(instead)} ${instead.length === 1 ? 'plays' : 'play'} instead`
  return {
    ...{ alone: rows('alone'), together: rows('together'), bars: ALONE },
    said:
      missing.length === 0
        ? []
        : [`It has no ${listed(missing, 'or')}${instead.length === 0 ? '' : plays}.`],
  }
}

// --- Loops ----------------------------------------------------------------------------------------

/** How long a loop is heard, in seconds. The first half of that is alone where it is fitted. */
const LOOP_SEC = 8
/** A tempo that most would count, for a loop of which nothing says it. */
const LIKELY = 110
const MOST_BEATS = 64
/** The slowest and the fastest that a piece can be. */
const [SLOWEST, FASTEST] = [20, 300]
/** The beats of a bar that a loop is made of where its file does not say it, the likeliest first. */
const BARS = [4, 3, 5, 7]
/** How many bars nearly every loop has. */
const USUAL = [1, 2, 4, 8]

/** How a loop goes at a tempo: how many beats it holds, and whether it is cut because it rings on after them. */
interface Going {
  readonly beats: number
  readonly isCut: boolean
}

function goingAt(
  loop: LoopFacts,
  bpm: number,
  key?: MusicKey,
): Going | { readonly refused: string } {
  const plan = planLoop(loop, bpm, key)
  if (!('refused' in plan)) return { beats: plan.beats, isCut: false }
  // Without what rings on after its last beat it can go round, so a tail is never the reason that is given.
  const cut = planCut(loop, { bpm, key }, { speed: 1, semitones: 0 })
  return 'refused' in cut ? cut : { beats: cut.plan.beats, isCut: true }
}

/** The tempo at which a loop is played as it is, or nothing where it holds no whole number of beats. */
function ownTempo(loop: LoopFacts): number | undefined {
  const seconds = beatsTake(loop)
  const count = 2 ** Math.round(Math.log2((LIKELY * seconds) / 60))
  const beats = loop.beats ?? Math.min(MOST_BEATS, Math.max(1, count))
  const going = goingAt(loop, loop.tempo ?? (beats * 60) / seconds)
  // Its file is a little longer or shorter than its beats, and its own tempo is the one of its file.
  return 'refused' in going ? undefined : (going.beats * 60) / seconds
}

/** The bars that come nearest to so many seconds, of 1, 2, 4 and so on: nearly every loop has as many. */
const barsIn = (seconds: number, barSec: number): number =>
  2 ** Math.max(0, Math.round(Math.log2(seconds / barSec)))

/**
 * How many beats a bar of a loop has: what its file says, or else what makes it
 * as many bars as loops have. Twelve beats are four bars of three, and not three of four.
 */
function barOf(beats: number, said = 0): number {
  if (isBar(said) && beats % said === 0) return said
  const whole = BARS.filter((bar) => beats % bar === 0)
  const [bar = BARS[0]] = whole
  return whole.find((each) => USUAL.includes(beats / each)) ?? bar
}

/** Whether a piece can have bars of so many beats: whole sixteenths, and none that is very short or long. */
const isBar = (beats: number): boolean => beats >= 0.5 && beats <= 16 && Number.isInteger(4 * beats)

/** A bar of so many quarters as a piece writes it: six of them are 6/4, and four and a half are 9/8. */
function meterOf(beatsPerBar: number): string {
  const note = [4, 8].find((each) => Number.isInteger((beatsPerBar * each) / 4)) ?? 16
  return `${(beatsPerBar * note) / 4}/${note}`
}

function ofLoop(candidate: Candidate, loop: LoopFacts, as: Role, fit: FitTo): Passage | Wrong {
  const { name } = candidate.sound
  const isAsked = fit.tempo !== undefined || fit.key !== undefined
  const key = fit.key === undefined ? undefined : readKey(fit.key)
  const tempo = fit.tempo ?? ownTempo(loop)
  const going = goingAt(loop, tempo ?? loop.tempo ?? LIKELY, key)
  const isPlayed = tempo !== undefined && tempo >= SLOWEST && tempo <= FASTEST
  if (!isPlayed || 'refused' in going) {
    const why =
      'refused' in going
        ? going.refused
        : `it lasts ${amount(Number(loop.seconds.toFixed(2)))} s, and as whole beats that is no tempo from ${SLOWEST} to ${FASTEST}`
    const instead = isAsked
      ? 'Leave out "tempo" and "key", and each loop is heard as it is.'
      : 'No piece can play it like that, so leave it out.'
    return { wrong: `${quoted(name)} does not go round: ${why}. ${instead}` }
  }

  const beatsPerBar = barOf(going.beats, candidate.beatsPerBar)
  const barSec = (beatsPerBar * 60) / tempo
  const run = (from: number, bars: number): JsonValue =>
    going.isCut ? { cut: `${from * beatsPerBar}-${(from + bars) * beatsPerBar}` } : { hold: true }
  const top = {
    ...{ title: titleOf(as), tempo },
    ...(beatsPerBar !== 4 && { meter: meterOf(beatsPerBar) }),
  }
  const said = (bars: number): string[] => {
    const all = going.beats / beatsPerBar
    if (all > bars) return [`Only the first ${bars} of its ${counted(all, 'bar')} are heard.`]
    return going.isCut ? ['What rings on after its last beat is left out.'] : []
  }
  if (!isAsked) {
    const bars = barsIn(LOOP_SEC, barSec)
    return {
      document: {
        ...top,
        parts: { [TRIED]: { sound: candidate.sound.id, role: as } },
        sections: { alone: { bars, play: { [TRIED]: run(0, bars) } } },
        form: 'alone',
      },
      said: said(bars),
    }
  }
  const bars = barsIn(LOOP_SEC / 2, barSec)
  const under = underLoop(loop, as, key, { bars, beatsPerBar })
  return {
    document: {
      ...top,
      ...(under.key && { key: under.key }),
      parts: partsOf(candidate, as, under.names),
      spaces: SPACES,
      sections: {
        alone: { bars, play: { [TRIED]: run(0, bars) } },
        together: {
          ...{ bars, ...(under.chords && { chords: under.chords }) },
          play: { [TRIED]: run(bars, bars), ...under.play },
        },
      },
      form: 'alone together',
      mix: { fadeOut: 2 },
    },
    said: said(2 * bars),
  }
}

type UnderLoop = Exclude<Under, 'pad'>

/** What is under a loop that is fitted: notes under a beat, and a beat under notes, with the first note of its key where that is known. */
function underLoop(
  loop: LoopFacts,
  as: Role,
  asked: MusicKey | undefined,
  { bars, beatsPerBar }: { readonly bars: number; readonly beatsPerBar: number },
): {
  readonly key?: string
  readonly chords?: string[]
  readonly names: readonly UnderLoop[]
  readonly play: JsonObject
} {
  const isBeat = loop.key === null || groupOf(as) === groupOf('drums')
  const own = loop.key
    ? readKey(`${pitchName(loop.key.root).slice(0, -2)} ${loop.key.mode}`)
    : undefined
  const key = asked ?? (isBeat ? readKey(KEY) : own)
  const wanted: readonly UnderLoop[] = isBeat
    ? ['chords', 'bass']
    : ['drums', ...(key ? ([as === 'bass' ? 'chords' : 'bass'] as const) : [])]
  const names = wanted.filter((name) => groupOf(name) !== groupOf(as))
  const plays: Readonly<Record<UnderLoop, JsonValue>> = {
    bass: { follow: 'bass' },
    chords: { follow: 'chords' },
    drums: beatOf(beatsPerBar, bars),
  }
  return {
    ...(key && { key: keyName(key), chords: chordsOf(key, isBeat, bars) }),
    names,
    play: Object.fromEntries(names.map((name) => [name, plays[name]])),
  }
}

/** The chords of each bar: the first of a key, and the fourth in turn with it where they `move`. */
function chordsOf(key: MusicKey, move: boolean, bars: number): string[] {
  const [first, fourth] = [0, 5].map((above) => {
    const isMajor = key.steps.includes((above + 4) % 12)
    const root = pitchName(60 + ((key.root + above) % 12), usesFlats(key)).slice(0, -1)
    return `${root}${isMajor ? '' : 'm'}`
  })
  // Where there is but one bar, both of them are in it.
  if (move && bars === 1) return [`${first} ${fourth}`]
  return Array.from({ length: bars }, (_, bar) => (move && bar % 2 === 1 ? fourth : first))
}

/** A plain beat for so many bars, however many beats they have. */
function beatOf(beatsPerBar: number, bars: number): JsonObject {
  const row = (signs: (beat: number) => string): string => {
    const beats = Array.from({ length: Math.ceil(beatsPerBar) }, (_, beat) => signs(beat))
    const bar = beats.join('').slice(0, 4 * beatsPerBar)
    return Array.from({ length: bars }, () => bar).join('|')
  }
  return {
    steps: {
      kick: row((beat) => (beat === 0 || (beat === 2 && beatsPerBar > 3) ? 'x...' : '....')),
      snare: row((beat) => (beat % 2 === 1 ? 'x...' : '....')),
      hat: row(() => 'x.x.'),
    },
  }
}
