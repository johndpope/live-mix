// Which part is told of for what is wrong between the tones of a piece, and
// how bad it is. Two tones that rub are only wrong beside each other, and one
// of the two has to give way: the one that lies further outside the music
// around it, and where both lie alike that of the part that is in the way most
// often. All that one part has to change for one reason is one problem, with
// every place it is heard at.

import { type Fault } from './harmony-rubs'
import { beatOf, sectionAt, type Stretch } from './harmony-said'
import { type PartHeard, type PlacedTone, type Scene } from './harmony-scene'
import { type Lean, offFrom } from './harmony-tuning'
import { belongs } from './notes'
import { type AddedTone, TONE_FRAME } from './tones'
import { middle } from './tones-figures'
import { type ProblemCode } from './types'

/** What can be wrong between tones. */
export const TONE_CODES = [
  ...['clash', 'clash_in_part', 'chord_rings_on', 'overtone_clash', 'out_of_tune'],
  ...['tone_outside', 'unwritten_notes', 'gone_in_mono'],
] as const satisfies readonly ProblemCode[]
export type ToneCode = (typeof TONE_CODES)[number]

/** A place where something is wrong. */
export interface Place extends Stretch {
  readonly fault: Fault
  /** The tone that has to give way, and the one that it is wrong beside. */
  readonly mine: PlacedTone
  readonly beside?: PlacedTone
  /** How bad it is: the beats it lasts, each counting by how plainly it is heard. */
  readonly weight: number
}

/** What is wrong with a part for one reason. */
export interface Trouble {
  readonly code: ToneCode
  readonly part: string
  /** Where two tones or one of them are wrong, the worst first. Of what begins together only the worst is here. */
  readonly places: readonly Place[]
  /** All of them, with those that begin together with a worse one. */
  readonly every: readonly Place[]
  /** Where all of it is heard: those places, and what is wrong with the part as a whole. */
  readonly at: readonly Stretch[]
  readonly weight: number
  /** The other parts it is wrong beside, the worst first. None where both tones are its own. */
  readonly beside: readonly string[]
  /** Of a part whose tones rub: where one of them is outside chord and scale by itself. */
  readonly outside?: readonly Place[]
  /** How far the part is off as a whole. */
  readonly lean?: Lean
  /** What its instrument sounds that nobody wrote. */
  readonly adds?: readonly AddedTone[]
  /** How much softer it is on one speaker, in dB. */
  readonly lost?: number
}

/** What is looked at for that. */
export interface Evidence {
  readonly scene: Scene
  readonly parts: readonly PartHeard[]
  /** All that is wrong, with none of what is meant. */
  readonly faults: readonly Fault[]
  readonly leans: readonly Lean[]
  /** Where what plays lies beside the keys, in half steps. */
  readonly home: number
  /** Whether a part plays notes, which can be written in another way. */
  readonly isWritten: (part: string) => boolean
  /** Whether it follows the chords and lays them out by itself, which it can do in another way. */
  readonly laysOut: (part: string) => boolean
  /** How many half steps over its keys the piece itself tunes the instrument of a part. */
  readonly tunes: (part: string) => number
}

/**
 * What is wrong with a part is told from so much on: half a beat of a half
 * step between two tones that lie 20 dB under the rest is as good as none,
 * until it comes back. Where no key is known of one of the two it has to be
 * twice as much: now and then the ear takes an overtone for a tone.
 */
const LEAST = { played: 0.25, heard: 0.5 } as const
/** A part of which one of these is told has its tones that are outside chord and scale in it: the first one that it has. */
const RUBS = ['clash', 'clash_in_part'] as const

/** What is wrong with every part, the worst first. */
export function troublesIn(evidence: Evidence): Trouble[] {
  const { scene, parts, leans, tunes } = evidence
  const groups = new Map<string, { code: ToneCode; part: string; places: Place[] }>()
  for (const { code, ...place } of placesOf(evidence)) {
    const { part } = place.mine
    const name = `${code} ${part}`
    const group = groups.get(name) ?? { code, part, places: [] }
    group.places.push(place)
    groups.set(name, group)
  }
  const placesIn = (code: ToneCode, part: string): readonly Place[] =>
    groups.get(`${code} ${part}`)?.places ?? []
  const all = [...groups.values()].flatMap(({ code, part, places }): Trouble[] => {
    if (code === 'unwritten_notes' || (code === 'out_of_tune' && leansIn(leans, part))) return []
    const rubs = RUBS.find((each) => groups.has(`${each} ${part}`))
    if (code === 'tone_outside' && rubs) return []
    const alone = code === rubs ? placesIn('tone_outside', part) : []
    const outside = worstFirst(scene, alone)
    // A note that rubs with one of its own hand and with another part is one that is wrong.
    const beside = new Set(placesIn('clash', part).map(({ mine }) => mine))
    const isBoth = ({ mine }: Place): boolean => beside.has(mine)
    const own = code === 'clash' ? placesIn('clash_in_part', part).filter(isBoth) : []
    const its = code === 'clash_in_part' ? places.filter((place) => !isBoth(place)) : places
    if (its.length === 0) return []
    return [
      {
        ...{ code, part, places: worstFirst(scene, its), beside: besideOf(its) },
        every: [...its, ...alone, ...own],
        at: worstFirst(scene, [...its, ...outside]),
        weight: weightOf(its) + weightOf(outside),
        ...(outside.length > 0 && { outside }),
      },
    ]
  })
  const whole = parts.flatMap((part): Trouble[] => {
    const { name } = part
    const lean = leansIn(leans, name)
    return [
      ...(lean ? [ofLean(scene, lean, placesIn('out_of_tune', name))] : []),
      ...unwrittenIn(scene, part, strangeIn(part, tunes(name)), placesIn('unwritten_notes', name)),
      ...goneIn(scene, part),
    ]
  })
  return [...all, ...whole]
    .filter((trouble) => trouble.weight >= leastOf(trouble))
    .sort((a, b) => b.weight - a.weight)
}

/** From how much on something is told: what rubs or lies outside is only as sure as it is that its tones are there. */
function leastOf({ code, places }: Trouble): number {
  const isPlayed = (tone: PlacedTone): boolean => tone.heard.key !== undefined
  const isSure = places.some(({ mine, beside = mine }) => isPlayed(mine) && isPlayed(beside))
  return (code === 'clash' || code === 'tone_outside') && !isSure ? LEAST.heard : LEAST.played
}

const leansIn = (leans: readonly Lean[], part: string): Lean | undefined =>
  leans.find((lean) => lean.part === part && !lean.meant)

const weightOf = (places: readonly Place[]): number =>
  places.reduce((sum, { weight }) => sum + weight, 0)

/** The places with the worst first. Of those that begin on one beat, and of the same two notes at one time, the worst alone. */
export function worstFirst<T extends Place>(scene: Scene, places: readonly T[]): T[] {
  const kept: T[] = []
  for (const one of [...places].sort((a, b) => b.weight - a.weight || a.from - b.from)) {
    const half = (one.from + one.to) / 2
    const isTold = kept.some(
      (worse) =>
        beatOf(scene, worse.from) === beatOf(scene, one.from) ||
        (areSame(worse, one) && worse.from <= half && half < worse.to),
    )
    if (!isTold) kept.push(one)
  }
  return kept
}

/** Whether the tones of two places are the same notes of the same parts, in whichever octave: an instrument sounds more than one with its keys. */
const areSame = (one: Place, other: Place): boolean =>
  one.mine.pitchClass === other.mine.pitchClass &&
  one.beside?.part === other.beside?.part &&
  one.beside?.pitchClass === other.beside?.pitchClass

/** The parts that places name beside their own, by how bad all of it is with each. */
function besideOf(places: readonly Place[]): string[] {
  const bad = new Map<string, number>()
  for (const { mine, beside, weight } of places) {
    if (!beside || beside.part === mine.part) continue
    bad.set(beside.part, (bad.get(beside.part) ?? 0) + weight)
  }
  return [...bad].sort(([, a], [, b]) => b - a).map(([part]) => part)
}

// --- How bad it is ------------------------------------------------------------------

/** How much worse it is in the lows, by the higher of the two tones. */
const LOWS = [
  { under: 50, by: 2 },
  { under: 60, by: 1.5 },
] as const
/** How much worse a half step is than a major seventh or one with an octave, and those than anything wider. */
const NEAR = [
  { to: 1.5, by: 1.5 },
  { to: 14, by: 1.2 },
] as const
const FAR = 0.7
/** What begins on the first beat of a bar or in the middle of it is heard more. */
const STRONG = 1.25
/** What is only read of the lines of a low tone, and a tone that is wrong by itself, count for less. */
const MILDER = { overtone: 0.4, outside: 0.6 } as const
/** A tone that is out of tune by so many cents is as bad as a clash, and beside the same note it is so much worse than beside a fifth. */
const SOUR = { cents: 50, same: 1.5 } as const
/** How far under the rest a tone is taken to be where that was not measured, in dB. */
const USUAL = 10
/** What a moment counts for less the softer it is than the loudest ones: half where it lies 24 dB under them. */
const SOFT = 80

/** How bad something is: the beats it lasts, each counting by how low, how near and how loud it is. */
export function badOf(scene: Scene, fault: Fault): number {
  const { kind, one, other, from, to, beats, half = 0, cents, because } = fault
  const highest = Math.max(one.note, other?.note ?? 0)
  const low = LOWS.find(({ under }) => highest < under)?.by ?? 1
  const beside = 10 ** (-((fault.apart ?? 0) + (fault.under ?? USUAL)) / 40)
  const softer = Math.max(0, scene.loudest - middle(scene.whole, from, to))
  const begins = beatOf(scene, from)
  const { beat } = scene.timeline.barAt(begins)
  const bar = sectionAt(scene.timeline, begins).section.beatsPerBar
  const strong = (beat - 1) % (bar / 2) === 0 ? STRONG : 1
  const heard = beats * low * beside * 10 ** (-softer / SOFT) * strong
  if (kind === 'outside') return heard * MILDER.outside
  if (kind === 'out of tune') {
    const same = other && Math.abs(one.note - other.note) < 0.5 ? SOUR.same : 1
    return heard * same * ((cents ?? 0) / SOUR.cents) ** 2
  }
  const near = NEAR.find(({ to }) => half <= to)?.by ?? FAR
  return heard * near * (because === 'overtone of a low tone' ? MILDER.overtone : 1)
}

// --- Which part it is put down to ---------------------------------------------------

/** A place with what is wrong there. */
type Put = Place & { readonly code: ToneCode }

/** Every place where something is wrong, with the part that has to change and why. */
function placesOf(evidence: Evidence): Put[] {
  const { scene, parts, faults, leans, home, tunes } = evidence
  const guilt = guiltIn(evidence)
  const isUnwritten = (tone: PlacedTone): boolean => {
    const part = parts.find(({ name }) => name === tone.part)
    if (!part) return false
    if (strangeIn(part, tunes(part.name)).some(({ what }) => what === 'moved')) return true
    return part.added.some(({ atSec, durSec, note, what }) => {
      if (what === 'moved') return false
      const from = Math.max(atSec, tone.from * TONE_FRAME)
      const to = Math.min(atSec + durSec, tone.to * TONE_FRAME)
      return Math.abs(note - tone.note) < 0.5 && to > from
    })
  }
  /** Tones that are out of tune by themselves: a part that all lies beside the others, or a note of it that does so each time. */
  const isTold = (tone: PlacedTone): boolean =>
    leansIn(leans, tone.part) !== undefined ||
    faults.some(({ because, one }) => because === 'this note' && one === tone)
  const places = faults.flatMap((fault) => {
    const { kind, one, other, because, from, to } = fault
    const weight = badOf(scene, fault)
    const put = (code: ToneCode, mine: PlacedTone): Put[] => {
      const beside = mine === one ? other : one
      return [{ code, fault, mine, ...(beside && { beside }), weight, from, to }]
    }
    if (kind === 'out of tune') {
      if (!other) return put('out_of_tune', one)
      if (isTold(one) || isTold(other)) return []
      const [a, b] = [one, other].map(({ note }) => Math.abs(offFrom(note, home)))
      return put('out_of_tune', a < b ? other : one)
    }
    if (because === 'chord before') return put('chord_rings_on', one)
    // A tone that nobody wrote goes with all of its overtones.
    const unwritten = [one, ...(other ? [other] : [])].find(isUnwritten)
    if (unwritten) return put('unwritten_notes', unwritten)
    if (because === 'overtone of a low tone') return put('overtone_clash', one)
    if (!other) return put('tone_outside', one)
    const code = one.part === other.part ? 'clash_in_part' : 'clash'
    return put(code, givesWay(evidence, guilt, fault, one, other) ? one : other)
  })
  const settled = putToOne(evidence, places)
  // An overtone rubs no more once either of its two tones gives way, as one that is wrong by itself has to.
  const going = settled.filter(({ code }) => code !== 'overtone_clash' && code !== 'out_of_tune')
  return settled.filter(
    ({ code, mine, beside, from, to }) =>
      code !== 'overtone_clash' ||
      !going.some(
        (place) =>
          (place.mine === mine || place.mine === beside) && place.from < to && place.to > from,
      ),
  )
}

/**
 * The places where the chord is only read, with the same two notes of the same
 * two parts put down to one of the two everywhere. Such a chord has the one of
 * them now and half a bar later the other, and it is one rub all the same. Of a
 * recording and what is written beside it the latter gives way, and of two
 * recordings the one that has to for longer. A chord that is written knows
 * better, and between two parts that are written every note is one by itself.
 */
function putToOne({ scene, isWritten }: Evidence, places: readonly Put[]): Put[] {
  const isGuess = ({ code, from }: Put): boolean =>
    code === 'clash' && !scene.chordAt(from).isWritten
  const nameOf = (one: PlacedTone, other: PlacedTone): string =>
    [one, other].map(({ part, pitchClass }) => `${pitchClass} ${part}`).join(' beside ')
  const bad = new Map<string, number>()
  for (const { mine, beside = mine, weight } of places.filter(isGuess)) {
    const name = nameOf(mine, beside)
    bad.set(name, (bad.get(name) ?? 0) + weight)
  }
  return places.map((place) => {
    const { mine, beside = mine } = place
    const [its, others] = [nameOf(mine, beside), nameOf(beside, mine)].map(
      (name) => bad.get(name) ?? 0,
    )
    const [written, itsWritten] = [mine, beside].map(({ part }) => isWritten(part))
    const isOther = written === itsWritten ? !written && others > its : itsWritten
    return isGuess(place) && others > 0 && isOther
      ? { ...place, mine: beside, beside: mine }
      : place
  })
}

/**
 * How far a tone lies outside the music while something lasts: 0 for one of the
 * chord, 1 for one of the scale, 2 for any other. The chords around it can
 * leave open which scale they are of: one that the written key lacks counts
 * for more than one that it has.
 */
function outsideness(scene: Scene, { pitchClass }: PlacedTone, { from, to }: Stretch): number {
  const { key } = sectionAt(scene.timeline, scene.beatAt(from)).section
  const isOfKey = !key || belongs(key, pitchClass)
  return middle(
    Array.from({ length: to - from }, (_, i) => {
      const { has, scale } = scene.chordAt(from + i)
      if (has.has(pitchClass)) return 0
      return !scale.has(pitchClass) ? 2 : isOfKey ? 1 : 1.5
    }),
  )
}

/** How often and how badly each part is in the way of others. */
function guiltIn({ scene, faults }: Evidence): ReadonlyMap<string, number> {
  const guilt = new Map<string, number>()
  for (const fault of faults) {
    const { kind, one, other } = fault
    if (kind !== 'clash' || !other || other.part === one.part) continue
    const [a, b] = [one, other].map((tone) => outsideness(scene, tone, fault))
    const share = a === b ? 0.5 : a > b ? 1 : 0
    const bad = badOf(scene, fault)
    guilt.set(one.part, (guilt.get(one.part) ?? 0) + share * bad)
    guilt.set(other.part, (guilt.get(other.part) ?? 0) + (1 - share) * bad)
  }
  return guilt
}

/** Two parts are as much in the way as each other where they are no further apart than this share. */
const ALIKE = 0.1
/** A tone is of the scale where it lies no further outside the music than this. */
const OF_SCALE = 1

/** Whether the first of two tones that clash has to give way, and not the second. */
function givesWay(
  { scene, isWritten, laysOut }: Evidence,
  guilt: ReadonlyMap<string, number>,
  fault: Fault,
  one: PlacedTone,
  other: PlacedTone,
): boolean {
  if (one.isOffKey !== other.isOffKey) return one.isOffKey
  const [a, b] = [one, other].map((tone) => outsideness(scene, tone, fault))
  const [written, itsWritten] = [one, other].map(({ part }) => isWritten(part))
  if (written !== itsWritten && !scene.chordAt(fault.from).isWritten) {
    // The chord may be read of the wrong one of the two. What was recorded can only be cut, so it stays where it is of
    // the scale. A drum is taken for no more than it is: a sound that can have another pitch.
    const [recorded, itsOut] = written ? [other, b] : [one, a]
    if (!recorded.isStruck && itsOut <= OF_SCALE) return written
  }
  if (a !== b) return a > b
  if (fault.because === 'low') {
    // Both are of the chord. The one that nobody wrote gives way, and else its root stays where it is.
    const [laid, itsLaid] = [one, other].map(({ part }) => laysOut(part))
    if (laid !== itsLaid) return laid
    const { root } = scene.chordAt(fault.from)
    const [isRoot, itsRoot] = [one, other].map(({ pitchClass }) => pitchClass === root)
    if (isRoot !== itsRoot) return itsRoot
  }
  const [mine, its] = [one, other].map(({ part }) => guilt.get(part) ?? 0)
  if (Math.abs(mine - its) > ALIKE * Math.max(mine, its)) return mine > its
  // What is written is changed more easily than what was recorded, and an upper note than a bass.
  return written === itsWritten ? one.note > other.note : written
}

// --- A part as a whole --------------------------------------------------------------

/** A part that lies beside the others, with the places where a tone of it is out of tune by itself. */
function ofLean(scene: Scene, lean: Lean, places: readonly Place[]): Trouble {
  const { part, by } = lean
  const worst = worstFirst(scene, places)
  const beats = scene.tones
    .filter((tone) => tone.part === part)
    .reduce((sum, tone) => sum + (tone.to - tone.from) / scene.beatFrom(tone.from), 0)
  const bad = beats * 10 ** (-USUAL / 40) * ((100 * by) / SOUR.cents) ** 2
  return {
    ...{ code: 'out_of_tune', part, places: worst, every: places, beside: [] },
    ...{ at: [...worst, lean], lean },
    weight: bad + weightOf(places),
  }
}

/** What an instrument adds to its keys that nobody asked for. The piece may tune it to other keys itself. */
const strangeIn = ({ adds }: PartHeard, tuned: number): AddedTone[] =>
  adds.filter(({ what, by }) => what !== 'moved' || Math.abs(by - tuned) >= 0.5)

/** A fifth over its key is the colour of an instrument, as an octave is, for as long as it is in nobody's way, in half steps. */
const COLOURS = [7, 19]
/** How bad a note that nobody wrote is for each beat it sounds, where it is in nobody's way. */
const STRANGE = 0.3

function unwrittenIn(
  scene: Scene,
  part: PartHeard,
  strange: readonly AddedTone[],
  places: readonly Place[],
): Trouble[] {
  const adds = strange.filter(({ what }) => what !== 'octave')
  const isColour = adds.every(({ by }) => COLOURS.some((colour) => Math.abs(by - colour) < 0.3))
  // Where neither a key nor chords are written nobody can say that all of a tune is on the wrong keys, until it rubs.
  const isInKey = scene.timeline.places.some(
    ({ section: { key, chords } }) => key !== undefined || chords.length > 0,
  )
  const isMoved = adds.every(({ what }) => what === 'moved')
  if (adds.length === 0) return []
  if (places.length === 0 && (isColour || (isMoved && !isInKey))) return []
  const added = part.added.filter((note) => adds.some(({ what }) => what === note.what))
  const beats = added.reduce(
    (sum, { atSec, durSec }) => sum + durSec / TONE_FRAME / scene.beatFrom(atSec / TONE_FRAME),
    0,
  )
  const worst = worstFirst(scene, places)
  const all = added.map(({ atSec, durSec }) => ({
    from: Math.round(atSec / TONE_FRAME),
    to: Math.round((atSec + durSec) / TONE_FRAME),
  }))
  return [
    {
      ...{ code: 'unwritten_notes', part: part.name, places: worst, every: places },
      ...{ at: worst.length > 0 ? worst : all, beside: besideOf(places), adds },
      weight: STRANGE * beats + weightOf(places),
    },
  ]
}

/** A tone is gone on one speaker where it loses so many dB there. A part is where half of what is heard of it is, for so many seconds. */
const GONE = { db: 6, share: 0.5, sec: 2 } as const

/** A part that is all but gone where left and right come out of one speaker. */
function goneIn(scene: Scene, { name }: PartHeard): Trouble[] {
  const tones = scene.tones.filter(({ part, isStruck }) => part === name && !isStruck)
  const long = ({ from, to }: PlacedTone): number => to - from
  const all = tones.reduce((sum, tone) => sum + long(tone), 0)
  const gone = tones.filter(({ heard }) => heard.lost > GONE.db)
  const lost = gone.reduce((sum, tone) => sum + long(tone), 0)
  if (lost * TONE_FRAME < GONE.sec || lost < GONE.share * all) return []
  return [
    {
      ...{ code: 'gone_in_mono', part: name, places: [], every: [], at: gone, beside: [] },
      lost: middle(gone.map(({ heard }) => heard.lost)),
      weight: 0.1 * (lost / scene.beatFrom(0)),
    },
  ]
}
