// The passages that sounds are heard through, so that a person can choose
// between them by ear. A passage is a small piece in the format of every piece,
// one for each way a sound can be heard. One of its parts plays the sound that
// is tried, and nothing else changes from one sound to the next. That sound is
// heard alone first: it begins softly and goes up to where its phrase is
// fullest. Then a few others come in under it that leave it room, and it comes
// home with them. It has the place in the mix that its role gives it and a
// little of one small room, so it is heard as it is in real music.
//
// All of them are the same four bars of one tune over the same chords, so that
// what is under a tune is what is under a chord as well. A hand plays them, the
// one that each sound is played by in a piece. Only an effect that is recorded
// has no tune: it is alone for as long as it lasts, and is then heard once more
// with the others.

import { type JsonObject, type JsonValue } from '../../core/json'
import { beatsTake, type LoopFacts } from '../../library/fit'
import { keyName, type MusicKey, pitchName, readKey, readPitch, usesFlats } from '../music'
import { listed } from '../names'
import { type PartSound, type Piece, type Role } from '../piece'
import { planCut } from '../piece/cut-plan'
import { drumNamed } from '../piece/drums'
import { loopIn } from '../piece/format'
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
  readonly instead: Instead
}

/**
 * What plays along in place of what was rejected, by what it plays, each by
 * the name that `try_sounds` takes: `{ chords: 'prepared-piano: Plain piano' }`.
 * Nobody plays what has null here.
 */
export type Instead = Readonly<Partial<Record<Under, string | null>>>

/** Whether a sound that comes with the package was rejected. */
export type IsOut = (its: { readonly id: string; readonly preset?: string }) => boolean

/** Why a sound cannot be heard in a passage, and what to do instead. */
interface Wrong {
  readonly wrong: string
}

/** Whether a tempo and a key that are given change the passage of a sound. */
export const isFitted = (sound: PartSound): boolean => loopIn(sound) !== undefined

/** The passage that a sound is heard through as something. What `isOut` says of a sound keeps that from playing along. */
export function passageFor(
  candidate: Candidate,
  as: Role,
  fit: FitTo = {},
  isOut: IsOut = () => false,
): Passage | { readonly wrong: string } {
  const loop = loopIn(candidate.sound)
  if (loop) return ofLoop(candidate, loop, as, fit, isOut)
  const heard = heardAs(candidate, as)
  if ('wrong' in heard) return heard
  const document = songOf(candidate, as, heard, isOut)
  return { document, said: heard.said, instead: insteadIn(UNDER_ROLE[as], isOut) }
}

// --- The tune -----------------------------------------------------------------------------------

/** Beats per minute: a tune can be sung at this pace, and a chord that is held for a bar has time to speak. */
const TEMPO = 88
const KEY = 'F major'
const BEATS = 4
const BAR_SEC = (BEATS * 60) / TEMPO
/** How long a sound is heard alone, and with the others, in bars. */
const ALONE = 2
const TOGETHER = 2
/** The most bars that a recording is alone for, so that it is over when the others come in. */
const MOST_ALONE = 3
/**
 * Each part is played by a hand, as in a piece that asks for one. The pace is
 * left alone, so that one sound comes in at the same moment as another, and
 * what is under both is the same.
 */
const PERFORMING = { bend: 0, close: 0 }

/**
 * What is played in one go. It is written as a piece writes its notes, each
 * with how hard it is struck, and is moved as one where a sound has not all of
 * the tune. No two notes that sound together have the same name, so that they
 * are never moved onto each other.
 */
type Phrase = string

/** Lines that sound together, each of them phrases that follow one another. */
type Lines = readonly (readonly Phrase[])[]

/**
 * Two bars alone and two with the others, over one chord to each half of a bar
 * at most: F and Bb with their sevenths, G minor and C with their ninths, and F
 * again. It is one line from the first note to the last. It begins softly and
 * goes up in small steps to the highest note. The others come in on the last
 * beat of that bar, in which a tune takes a breath and what is held goes on.
 * Then it goes down to where it comes home.
 */
interface Tune {
  readonly alone: Lines
  readonly together: Lines
}

const SUNG: Tune = {
  alone: [
    ['E4:1.5@70 D4:0.5@67 C4:1@64 A3:1@60', 'E4:1@68 G4:0.25@77 A4:0.25@85 C5:0.5@93 F5:1@102 r:1'],
  ],
  together: [['D5:1.5@96 C5:0.5@91 A4:1.5@86 G4:0.5@81 | A4:4@80']],
}

/** What each role plays that has notes. The windows they lie in are ones that nearly all instruments of the package have. */
const TUNES: Readonly<Record<Tuneful, Tune>> = {
  lead: SUNG,
  voice: SUNG,
  // The tune with what carries it under it, as two hands play it.
  chords: {
    alone: [
      ['E5:1.5@70 D5:0.5@67 C5:2@64', 'E5:1.5@76 D5:0.5@89 F5:1.5@102 r:0.5'],
      ['[A3 C4 F4]:2@53 [A3 F4]:2@48', '[A3 C4 F4]:2@60 [Bb3 D4 A4]:1.5@84 r:0.5'],
    ],
    together: [
      ['D5:1.5@96 C5:0.5@91 A4:1.5@86 G4:0.5@81 | A4:4@80'],
      ['[Bb3 F4]:2@78 [Bb3 D4 E4]:2@68 | [C4 E4 G4]:4@62'],
    ],
  },
  pluck: {
    alone: [
      [
        'A3:0.5@56 F4:0.5@62 C5:0.5@67 E5:1@70 D5:0.5@67 C5:1@64',
        'A3:0.5@60 F4:0.5@70 C5:0.5@80 E5:0.5@91 F5:1@102 r:1',
      ],
    ],
    together: [
      [
        'Bb3:0.5@82 F4:0.5@88 D5:0.5@96 C5:0.5@91 Bb3:0.5@80 E4:0.5@80 A4:0.5@86 G4:0.5@81 | C4:0.5@74 G4:0.5@77 A4:3@80',
      ],
    ],
  },
  // Nearly the same an octave higher: on what rings for seconds no note is a semitone from the one before it.
  bell: {
    alone: [
      [
        'A4:0.5@56 F5:0.5@62 C6:0.5@67 E6:1@70 D6:0.5@67 C6:1@64',
        'A4:0.5@60 F5:0.5@70 A5:0.5@80 C6:0.5@91 F6:1@102 r:1',
      ],
    ],
    together: [
      [
        'Bb4:0.5@82 D5:0.5@88 D6:0.5@96 C6:0.5@91 C5:0.5@80 E5:0.5@80 A5:0.5@86 G5:0.5@81 | C5:1@74 A5:3@80',
      ],
    ],
  },
  bass: {
    alone: [
      [
        'F2:1.5@66 C2:0.5@62 A1:1.5@60 C2:0.5@64',
        'F2:1@70 F2:0.25@77 A2:0.25@85 C3:0.5@93 D3:1@102 r:1',
      ],
    ],
    together: [['G2:1.5@94 D2:0.5@88 C2:1.5@86 E2:0.5@84 | F2:4@84']],
  },
  // One chord to a bar: a sound that opens slowly has only then opened before the next.
  pad: {
    alone: [['[F3 A3 C4 E4]:4@64', '[F3 Bb3 D4 A4]:4@100']],
    together: [['[Bb3 D4 F4 A4]:4@92 | [A3 C4 E4 G4]:4@82']],
  },
  drone: {
    // One note lies on, and others come over it. It never stops: two of them go on where the others come in.
    alone: [['F3:8@62'], ['r:2 A3:5@80 r:1'], ['r:4 C4:4@100'], ['r:4 E4:3@100 r:1']],
    together: [['[F3 C4]:8@86']],
  },
}

type Tuneful = 'lead' | 'voice' | 'bass' | 'chords' | 'pluck' | 'bell' | 'pad' | 'drone'
const isTuneful = (role: Role): role is Tuneful => Object.hasOwn(TUNES, role)

/** Two bars of a drum by itself, soft and then full, and two with the others. A sign is a sixteenth: `o` soft, `x` plain, `X` hard. */
const FIGURES = {
  kick: {
    alone: 'o......o..o.....|X......x.xX.....',
    together: 'x......x..x.....|x...............',
  },
  snare: {
    alone: '....o.......o...|....X..o.oX.....',
    together: '....x..o.o..x..o|x...............',
  },
  hats: {
    alone: 'o.o.o.o.o.o.o.o.|XoxoXoxoXoxo....',
    together: 'x.o.x.o.x.o.x.o.|x...............',
  },
  percussion: {
    alone: 'o..o..o...o.o...|X..x..X.xX......',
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

/** A sound that comes with the package, as a part of a piece names it. */
interface Played {
  readonly sound: string
  readonly preset?: string
  /** How much softer it is than the first, in dB, where it would cover more of what is tried than that does. */
  readonly softer?: number
}

/** A part that can be under the sound that is tried. */
interface Other {
  readonly sound: Played
  /** What plays the same where that was rejected: another of its kind, so that the passage stays what it is. */
  readonly instead: Played
  /** What it is called where a person is told of it. */
  readonly called: string
  /** What it plays. The bass and the drums come in a beat before the bar. */
  readonly play: JsonValue
}

const UNDER: Readonly<Record<Under, Other>> = {
  bass: {
    sound: { sound: 'string-bass' },
    instead: { sound: 'fm-bass', softer: 2 },
    called: 'the bass',
    play: 'Bb2:0.5 A2:0.5 | G2:1.5 D2:0.5 C2:1.5 E2:0.5 | F2:4',
  },
  chords: {
    sound: { sound: 'felt-piano' },
    instead: { sound: 'prepared-piano', preset: 'Plain piano', softer: 1 },
    called: 'the piano',
    // It goes down with the tune, which would sink into it otherwise.
    play: '[Bb3 D4 F4]:2@70 [Bb3 D4 E4]:2@65 | [A3 C4 E4]:4@55',
  },
  pad: {
    sound: { sound: 'organ' },
    instead: { sound: 'rose-window', preset: 'Night organ' },
    called: 'the organ',
    // Notes that what is struck over it seldom has: those would only be heard for as long as they begin.
    play: '[G3 D4]:4 | [A3 E4]:4',
  },
  drums: {
    sound: { sound: 'drum-kit', preset: 'Brushed' },
    instead: { sound: 'club-kit', preset: 'Warm and soft', softer: 3 },
    called: 'the drums',
    play: {
      steps: {
        kick: '....|x......x..x.....|x...............',
        snare: '..oo|....x..o.o..x..o|................',
        hat: 'o.o.|x.o.x.o.x.o.x.o.|x...............',
      },
    },
  },
}

/**
 * What the bass plays under notes that are held from bar to bar. It leads on to
 * nothing there: a note a semitone from one of those would rub for as long as it
 * lasts, where a tune is past it at once.
 */
const BASS_UNDER_HELD = 'Bb2:0.5 F2:0.5 | G2:1.5 D2:0.5 C2:1.5 C2:0.5 | F2:4'
const HELD_ON: readonly Role[] = ['pad', 'drone']

/** How many beats before their first bar the bass and the drums come in. */
const UPBEAT = 1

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

/** Each of these with what plays it. One is not there where both of those that can were rejected. */
const playedIn = (under: readonly Under[], isOut: IsOut): (readonly [name: Under, its: Played])[] =>
  under.flatMap((name) => {
    const { sound, instead } = UNDER[name]
    const its = [sound, instead].find(({ sound: id, preset }) => !isOut({ id, preset }))
    return its ? [[name, its] as const] : []
  })

/** Who can have played along with something that was heard as this. With a loop it is some of them, or nobody. */
export const alongWith = (
  as: Role,
  instead?: Instead,
): readonly Pick<Played, 'sound' | 'preset'>[] =>
  // A trial that was kept can have been heard as something that is not known here.
  (Object.hasOwn(UNDER_ROLE, as) ? UNDER_ROLE[as] : []).flatMap((name) => {
    const { sound, instead: other } = UNDER[name]
    const its = instead?.[name]
    return its === null ? [] : [its === undefined ? sound : other]
  })

const calledIn = ({ sound, preset }: Played): string =>
  preset === undefined ? sound : `${sound}: ${preset}`

function insteadIn(under: readonly Under[], isOut: IsOut): Instead {
  const there = new Map(playedIn(under, isOut))
  return Object.fromEntries(
    under.flatMap((name) => {
      const its = there.get(name)
      return its === UNDER[name].sound ? [] : [[name, its ? calledIn(its) : null]]
    }),
  )
}

/** What the others play under a role, each in one line that ends with the passage. */
const playsUnder = (as: Role): (readonly [name: Under, play: JsonValue])[] =>
  UNDER_ROLE[as].map((name) => {
    const isUnderHeld = name === 'bass' && HELD_ON.includes(as)
    return [name, isUnderHeld ? BASS_UNDER_HELD : UNDER[name].play]
  })

/** How far the loudest of them lies under the place of the sound that is tried, in LU: enough to follow that one alone. */
const ROOM_FOR_IT = 6

/** One small room for all, which rings for under half a second, and how much of each goes there, in dB. */
const SPACES = { room: { device: 'fdn-reverb', preset: 'Room' } }
const SEND = { room: -14 }

/** The parts of a passage: the sound that is tried in the place of its role, and the others under it. */
function partsOf(
  { sound, preset }: Candidate,
  as: Role,
  under: readonly Under[],
  isOut: IsOut,
): JsonObject {
  // One that is left alone under it is no louder for that.
  const level = placeOf(as) - ROOM_FOR_IT - Math.max(...under.map(placeOf))
  return {
    [TRIED]: { sound: sound.id, ...(preset !== undefined && { preset }), role: as, send: SEND },
    ...Object.fromEntries(
      playedIn(under, isOut).map(([name, { softer = 0, ...its }]) => [
        name,
        { ...its, role: name, level: level - softer, send: SEND },
      ]),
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
  // The further places of something, by the time alone.
  [/(: |, |and )alone, at\b/g, '$1where it is alone, at'],
  [/(: |, )together, at\b/g, '$1where the others play, at'],
]

/** What a report says of a passage, as a sentence that can be read with nothing known of how that is written. */
export function inPlainWords(said: string): string {
  const plain = PLAIN.reduce((text, [name, word]) => text.replace(name, word), said)
  return `${plain[0].toUpperCase()}${plain.slice(1)}${plain.endsWith('.') ? '' : '.'}`
}

/** Who comes in under a sound that is tried, and what they play there. */
interface Along {
  readonly who: string
  readonly playing: string
  /** Whether it is with them for as long as it was alone. */
  readonly isHalf: boolean
}

function alongIn({ parts, form: [alone, together] }: Piece): Along | undefined {
  const others = Object.entries(UNDER).filter(([name]) => parts.some((its) => its.name === name))
  if (others.length === 0) return undefined
  const who = listed(others.map(([, { called }]) => called))
  const lines = others.map(([name]) => together.lines.get(name))
  return {
    who: `${who} ${others.length > 1 || who === UNDER.drums.called ? 'play' : 'plays'} along`,
    // A line can follow the chords, and is then another one with other chords.
    playing: JSON.stringify([together.tempo, together.chords, lines]),
    isHalf: alone.bars === together.bars,
  }
}

/**
 * Who plays along with the sounds that are tried, for whoever hears them: what
 * they say of a bass can be of that one, and is then no word on the sound. It is
 * said once of all that have the same ones, and of a loop that is heard as it is
 * nothing is said. Who plays in place of one that was rejected is named after
 * that, since they can reject that one as well.
 */
export function alongSaid(passages: readonly Piece[], instead: Instead = {}): string[] {
  const all = passages.map(alongIn)
  const there = [...new Set(all.flatMap((its) => its?.who ?? []))].map((who) => {
    const those = all.flatMap((its) => (its?.who === who ? its : []))
    const numbers = all.flatMap((its, index) => (its?.who === who ? `${index + 1}` : []))
    const places =
      numbers.length < all.length
        ? `number${numbers.length === 1 ? '' : 's'} ${listed(numbers)}`
        : `${all.length === 1 ? 'its' : 'each'} place`
    const from = those.every(({ isHalf }) => isHalf) ? 'From the middle of' : 'Later in'
    const isSame = those.length > 1 && those.every(({ playing }) => playing === those[0].playing)
    return `${from} ${places} ${who}${isSame ? ', the same each time' : ''}.`
  })
  return [...there, ...insteadSaid(instead)]
}

/** `The piano is "prepared-piano: Plain piano" here, since "felt-piano" was rejected.` */
const insteadSaid = (instead: Instead): string[] =>
  Object.entries(UNDER).flatMap(([name, { called, sound }]) => {
    const its = instead[name as Under]
    if (typeof its !== 'string') return []
    const is = called === UNDER.drums.called ? 'are' : 'is'
    const who = `${called[0].toUpperCase()}${called.slice(1)}`
    return [`${who} ${is} ${quoted(its)} here, since ${quoted(calledIn(sound))} was rejected.`]
  })

/** What the sound that is tried plays. */
interface Heard {
  readonly alone: JsonValue
  /** The bars it has for that. */
  readonly bars: number
  /** Absent for one that goes on from before. */
  readonly together?: JsonValue
  readonly said: readonly string[]
}

function songOf(
  candidate: Candidate,
  as: Role,
  { alone, bars, together }: Heard,
  isOut: IsOut,
): JsonObject {
  const there = new Map(playedIn(UNDER_ROLE[as], isOut))
  return {
    ...{ title: titleOf(as), tempo: TEMPO, key: KEY, performing: PERFORMING },
    parts: partsOf(candidate, as, UNDER_ROLE[as], isOut),
    spaces: SPACES,
    sections: {
      alone: { bars, play: { [TRIED]: alone } },
      together: {
        ...{ bars: TOGETHER, pickup: UPBEAT },
        play: {
          ...(together !== undefined && { [TRIED]: together }),
          ...Object.fromEntries(playsUnder(as).filter(([name]) => there.has(name))),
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
/** What an instrument holds that is heard as an effect or a texture: A3 alone, and C4 with the others. */
const TWO_NOTES = [57, 60]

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
    // A recording is struck at the note it has.
    const its = recorded ? undefined : within([STRUCK_AT[drum]], range)
    const steps = (signs: string): JsonObject => ({
      steps: its ? { [pitchName(its.notes[0])]: signs } : signs,
    })
    return { alone: steps(alone), together: steps(together), bars: ALONE, said: its?.said ?? [] }
  }
  if (isTuneful(as)) {
    return recorded?.note === null ? ofNoNote(TUNES[as]) : inReach(as, name, range)
  }
  if (recorded) return playedOnce(recorded.seconds)
  const { notes, said } = within(TWO_NOTES, range)
  const [first, second] = notes.map((note) => pitchName(note))
  return { alone: `${first}:7 r:1`, together: `${second}:8`, bars: ALONE, said }
}

/** The notes that are played in place of some, and what there is to say of that. */
interface Within {
  readonly notes: readonly number[]
  readonly said: readonly string[]
}

/** Notes as a range has them: some octaves away, as many for all of them where they are heard so. For one that it has in no octave it has only what is nearest. */
function within(notes: readonly number[], range: Range = [0, 127]): Within {
  const [low, high] = range
  const all = togetherInto(notes, range)
  const its = notes.map((note) => ({ note, octaves: all ?? octavesInto([note], range) }))
  const nearest = (note: number): number => Math.min(high, Math.max(low, note))
  const lacking = its.filter(({ octaves }) => octaves === undefined).map(({ note }) => note)
  const instead = [...new Set(lacking.map(nearest))].map((note) => pitchName(note))
  return {
    notes: its.map(({ note, octaves }) =>
      octaves === undefined ? nearest(note) : note + 12 * octaves,
    ),
    said: [
      ...(its.some(({ octaves = 0 }) => octaves !== 0) ? [itHas(range, MOVED)] : []),
      ...(lacking.length === 0
        ? []
        : [
            itHas(
              range,
              `${listed(instead)} ${instead.length === 1 ? 'is' : 'are'} played in place of ${listed(lacking.map(nameOf))}`,
            ),
          ]),
    ],
  }
}

/** The notes of a range, from its lowest to its highest. */
const endsOf = ([low, high]: Range): string =>
  low === high ? pitchName(low) : `${pitchName(low)} to ${pitchName(high)}`

/** What is said of a sound that has not every note of its passage. */
const itHas = (range: Range, so: string): string => `It has ${endsOf(range)}, so ${so}.`
const MOVED = 'notes of the passage are moved by whole octaves'

/** What a note is called in every octave: `Bb`. */
const nameOf = (note: number): string => pitchName(note % 12, true).slice(0, -2)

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
  const [heard, all] = [(ALONE + TOGETHER) * BAR_SEC, seconds].map(Math.round)
  return all > heard ? [`Only the first ${heard} of its ${amount(all)} s are heard.`] : []
}

// --- Notes ------------------------------------------------------------------------------------------

/** Lines as a piece takes them. One in which nothing is left to play is not written. */
const written = (lines: Lines): JsonValue => {
  const all = lines.map((phrases) => phrases.join(' | ')).filter((line) => notesIn(line).length > 0)
  return all.length === 1 ? all[0] : all
}

/** The name of a note. In the lowest octave there is it has a minus: `Bb-1`. */
const NOTE = /[A-G]b?-?\d/g
/** A note, a chord or a rest, how long it lasts and how hard it is struck. */
const STROKE = /(\[[^\]]+\]|[A-G]b?-?\d|r):([\d.]+)(@\d+)?/g

const notesIn = (text: string): number[] =>
  (text.match(NOTE) ?? []).flatMap((name) => readPitch(name) ?? [])

/** A line with each of its strokes as `to` has it, which is told the beat of the line it comes on. One that is left with no note is a rest. */
function restruck(
  phrases: readonly Phrase[],
  to: (notes: readonly number[], beat: number) => readonly number[],
): Phrase[] {
  let next = 0
  return phrases.map((phrase) =>
    phrase.replace(STROKE, (_, what: string, beats: string, velocity = '') => {
      const notes = notesIn(what)
      const left = notes.length === 0 ? [] : to(notes, next)
      next += Number(beats)
      if (left.length === 0) return `r:${beats}`
      const names = left.map((note) => pitchName(note, true)).join(' ')
      return `${left.length === 1 ? names : `[${names}]`}:${beats}${velocity}`
    }),
  )
}

/** How many octaves up or down bring all of these notes into a range, the fewest there are. Undefined where none do. */
function octavesInto(notes: readonly number[], [low, high]: Range): number | undefined {
  const least = Math.ceil((low - Math.min(...notes)) / 12)
  const most = Math.floor((high - Math.max(...notes)) / 12)
  return least > most ? undefined : Math.min(most, Math.max(least, 0))
}

/** The lowest note that is still heard as a note: E0, at 20.6 Hz. */
const LOWEST_HEARD = 16

/** The same for notes that are to stay together, which are not taken so far down that nobody hears them. */
const togetherInto = (notes: readonly number[], [low, high]: Range): number | undefined =>
  octavesInto(notes, [Math.max(LOWEST_HEARD, low), high])

/** A note of a passage, and the beats of it from which and to which it sounds. */
interface Sounding {
  readonly note: number
  readonly from: number
  readonly to: number
}

/** What lines sound that begin on a beat of the passage, one line after another. */
const soundingIn = (lines: Lines, start: number): Sounding[] =>
  lines.flatMap((phrases) => {
    let next = start
    return [...phrases.join(' | ').matchAll(STROKE)].flatMap(([, what, beats]) => {
      const from = next
      const to = from + Number(beats)
      next = to
      return notesIn(what).map((note) => ({ note, from, to }))
    })
  })

/** The notes that the others play under a role. A line of them with a bar more than they have begins before it. */
const soundingUnder = (as: Role): Sounding[] =>
  playsUnder(as).flatMap(([, play]) => {
    if (typeof play !== 'string') return []
    const early = play.split('|').length > TOGETHER ? UPBEAT : 0
    return soundingIn([[play]], ALONE * BEATS - early)
  })

/** Whether two notes sound together a semitone from each other, or as much and some octaves. */
const rub = (one: Sounding, other: Sounding): boolean =>
  one.from < other.to && other.from < one.to && Math.abs(one.note - other.note) % 12 === 1

/** Lines that no chord rubs in, the notes that were left out for that, and how many of the others still rub. */
interface Cleared {
  readonly lines: Lines
  readonly left: readonly Sounding[]
  readonly rubs: number
}

/**
 * Lines without the notes of their chords that would rub, with each other or
 * with what is under them. A chord is what sounds at once, whichever lines it is
 * in, and one note of it stays. Of two that rub the one goes that is written
 * higher, which is a seventh and not what it stands on. The first line is what
 * is followed, so it comes last: by then what lies under it has made room.
 */
function withoutRubs(lines: Lines, start: number, under: readonly Sounding[]): Cleared {
  const all = soundingIn(lines, start)
  let kept: readonly Sounding[] = all
  const rubs = (one: Sounding): boolean => [...kept, ...under].some((other) => rub(one, other))
  for (const one of [...all].reverse()) {
    const others = kept.filter((other) => other !== one)
    const isInChord = others.some(({ from, to }) => from <= one.from && one.from < to)
    if (isInChord && rubs(one)) kept = others
  }
  let next = 0
  return {
    lines: lines.map((phrases) =>
      restruck(phrases, (chord) => chord.filter(() => kept.includes(all[next++]))),
    ),
    left: all.filter((one) => !kept.includes(one)),
    rubs: kept.filter(rubs).length,
  }
}

/** A tune in the notes that a sound has, and what that took. */
interface Reached {
  readonly halves: readonly Cleared[]
  /** The notes that the sound has in no octave, from C. */
  readonly without: ReadonlySet<number>
}

/** The tune of a role in the notes of a range: all of it some octaves away, or each phrase, or each chord, or a note by itself. */
function reached(as: Tuneful, range: Range, whole?: number): Reached {
  const without = new Set<number>()
  const reach = (phrase: Phrase): Phrase[] => {
    const all = whole ?? octavesInto(notesIn(phrase), range)
    return restruck([phrase], (chord) => {
      const same = all ?? octavesInto(chord, range)
      return chord.flatMap((note) => {
        const octaves = same ?? octavesInto([note], range)
        if (octaves === undefined) without.add(note % 12)
        return octaves === undefined ? [] : note + 12 * octaves
      })
    })
  }
  const under = soundingUnder(as)
  const { alone, together } = TUNES[as]
  const halves = [alone, together].map((lines, half) =>
    withoutRubs(
      lines.map((phrases) => phrases.flatMap(reach)),
      half * ALONE * BEATS,
      under,
    ),
  )
  return { halves, without }
}

/** Whether lines play a note that is not where it is written. One that was moved and then left out is none of them. */
function isMoved(lines: Lines, tune: Lines): boolean {
  const asWritten = soundingIn(tune, 0)
  return soundingIn(lines, 0).some(
    (one) => !asWritten.some(({ note, from }) => note === one.note && from === one.from),
  )
}

/**
 * What a sound with some notes plays of a tune. It is moved as one where the
 * sound has all of it so and none of it is too low to be heard, and is one line
 * still, unless it would rub more there with what is under it than its phrases
 * by themselves.
 */
function inReach(as: Tuneful, name: string, range: Range = [0, 127]): Heard | Wrong {
  const { alone, together } = TUNES[as]
  const whole = togetherInto(notesIn([alone, together].flat(2).join(' ')), range)
  const rubs = ({ halves }: Reached): number => halves.reduce((sum, half) => sum + half.rubs, 0)
  const asOne = whole === undefined ? undefined : reached(as, range, whole)
  const byPhrase = reached(as, range)
  const its = asOne && rubs(asOne) <= rubs(byPhrase) ? asOne : byPhrase
  const [first, second] = its.halves.map(({ lines }) => lines)
  // In neither half of it may there be nothing to hear.
  if ([first, second].some((lines) => notesIn(lines.flat().join(' ')).length === 0)) {
    return {
      wrong: `${quoted(name)} has ${endsOf(range)}, which is too little for this passage. Hear it as "effect", which asks for one note that it has.`,
    }
  }
  const leftOut = (notes: Iterable<number>, where: (they: string) => string): string[] => {
    const names = [...new Set(notes)].sort((a, b) => a - b).map(nameOf)
    if (names.length === 0) return []
    const [are, they] = names.length === 1 ? ['is', 'it'] : ['are', 'they']
    return [itHas(range, `${listed(names)} ${are} left out${where(they)}`)]
  }
  const rubbing = its.halves.flatMap(({ left }) => left.map(({ note }) => note % 12))
  const said = [
    ...(isMoved(first, alone) || isMoved(second, together) ? [itHas(range, MOVED)] : []),
    ...leftOut(its.without, () => ''),
    ...leftOut(rubbing, (they) => ` of chords where ${they} would clash with another note`),
  ]
  return { alone: written(first), together: written(second), bars: ALONE, said }
}

/** A tune for what sounds the same at any note: all of it that is struck at once is one stroke. */
function ofNoNote({ alone, together }: Tune): Heard {
  const alike = (lines: Lines): JsonValue => {
    const struck = new Set<number>()
    return written(
      lines.map((phrases) =>
        restruck(phrases, (chord, beat) => {
          if (struck.has(beat)) return []
          struck.add(beat)
          return chord.slice(0, 1)
        }),
      ),
    )
  }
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

function ofLoop(
  candidate: Candidate,
  loop: LoopFacts,
  as: Role,
  fit: FitTo,
  isOut: IsOut,
): Passage | Wrong {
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
    // In sixteenths, of which each bar here has a whole number.
    ...(beatsPerBar !== 4 && { meter: `${4 * beatsPerBar}/16` }),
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
      instead: {},
    }
  }
  const bars = barsIn(LOOP_SEC / 2, barSec)
  const under = underLoop(loop, as, key, { bars, beatsPerBar })
  return {
    document: {
      ...top,
      ...(under.key && { key: under.key }),
      parts: partsOf(candidate, as, under.names, isOut),
      spaces: SPACES,
      sections: {
        alone: { bars, play: { [TRIED]: run(0, bars) } },
        together: {
          ...{ bars, ...(under.chords && { chords: under.chords }) },
          play: {
            [TRIED]: run(bars, bars),
            ...Object.fromEntries(
              playedIn(under.names, isOut).map(([name]) => [name, under.play[name]]),
            ),
          },
        },
      },
      form: 'alone together',
      mix: { fadeOut: 2 },
    },
    said: said(2 * bars),
    instead: insteadIn(under.names, isOut),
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
