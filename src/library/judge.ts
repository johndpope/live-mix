// What is believed of a sound, out of what several sources say of it. A person
// knows best, then a model that was asked, then the file's own words, then its
// name, then the measurements, and what another source said is kept beside
// what was believed. Nothing is thrown away to get there, so judging again with
// a correction or a better ear gives the new answer from the same evidence.
//
// The order is not blind. A source that only guesses gives way to a later one
// that is sure, and what the length or the pitch can check is checked: files
// and names are often wrong about exactly those two.

import { keyName, noteName, pitchClassName } from './entry'
import { readWords, type NamedFacts } from './names'
import {
  SOUND_FAMILIES,
  type Correction,
  type Fact,
  type FactSource,
  type FileFacts,
  type HeardSound,
  type LibraryInstrument,
  type LibrarySound,
  type SoundFamily,
  type SoundHeader,
  type SoundKey,
  type SoundPlace,
} from './types'

/** Everything that is known of a sound, from every source. */
export interface Evidence {
  readonly id: string
  readonly header: SoundHeader
  readonly heard: HeardSound
  /** What its path says, or its paths when it lies in several places. */
  readonly named: NamedFacts
  /** A name to show. */
  readonly name: string
  readonly places: readonly SoundPlace[]
  /** What people and models said of it, the latest last. */
  readonly corrections: readonly Correction[]
}

interface Claim<T> {
  readonly value: T
  readonly from: FactSource
  readonly sure: number
}

/** Under this a claim is a guess, and gives way to a later one that is not. */
const GUESS = 0.5
/** From here what was heard is sure enough to doubt a name or a file. */
const CLEARLY = 0.6
/** How sure a model's word is. A person's is 1. */
const MODEL = 0.9

const surer = (sure: number, by: number): number => 1 - (1 - sure) * (1 - by)
const rounded = (sure: number): number => Math.round(Math.min(sure, 0.99) * 100) / 100
const isTold = (from: FactSource): boolean => from === 'person' || from === 'model'

/** What was said of one thing by a person and by a model, the last word of each. */
function told<K extends keyof Correction>(
  corrections: readonly Correction[],
  field: K,
): Claim<Exclude<Correction[K], undefined>>[] {
  return (['person', 'model'] as const).flatMap((by) => {
    const words = corrections.flatMap((each) => {
      const value = each.by === by ? each[field] : undefined
      return value === undefined ? [] : [value as Exclude<Correction[K], undefined>]
    })
    const last = words.at(-1)
    return last === undefined ? [] : [{ value: last, from: by, sure: by === 'person' ? 1 : MODEL }]
  })
}

/**
 * One fact out of claims in order of belief: the first that is more than a
 * guess, or the first. `compare` says whether two values agree (1), are near
 * (0) or cannot both be true (-1). Those that agree make it surer and those
 * that do not less sure, but for what a person or a model said.
 */
function settle<T>(
  claims: readonly Claim<T | null>[],
  compare: (a: T, b: T) => number,
): Fact<T> | null {
  const winner = claims.find(({ sure }) => sure >= GUESS) ?? claims.at(0)
  if (winner?.value == null) return null
  const { value, from } = winner
  let { sure } = winner
  let also: Claim<T> | undefined
  for (const other of claims) {
    if (other === winner || other.value === null) continue
    const agreed = compare(other.value, value)
    if (agreed < 1 && other.sure > (also?.sure ?? 0)) also = { ...other, value: other.value }
    if (isTold(from)) continue
    if (agreed > 0) sure = surer(sure, other.sure * 0.6)
    if (agreed < 0) sure *= 1 - other.sure * 0.4
  }
  return {
    value,
    from,
    sure: isTold(from) ? sure : rounded(sure),
    ...(also && { also: { ...also, sure: isTold(also.from) ? also.sure : rounded(also.sure) } }),
  }
}

// --- Family, and whether it goes round ------------------------------------------------------

const groupOf = (family: SoundFamily) => SOUND_FAMILIES[family]
const sameFamily = (a: SoundFamily, b: SoundFamily): number =>
  a === b ? 1 : groupOf(a) === groupOf(b) ? 0 : -1

/** A kit is an instrument, and no single recording is one. */
const isOfOne = ({ family }: { readonly family: SoundFamily }): boolean => family !== 'kit'

/** Whoever filed a loop chose its kind from a list. Only a word of its own name that can be nothing else is surer. */
const FILED = 0.88

/** The family that a music program files a loop under. Several drums together are a beat. */
function filedFamily({ kinds = [] }: FileFacts): Claim<SoundFamily>[] {
  for (const kind of kinds) {
    const { families, group } = readWords(kind)
    const family = families.find(isOfOne)?.family ?? (group === 'drums' ? 'beat' : undefined)
    if (family) return [{ value: family, from: 'file', sure: FILED }]
  }
  return []
}

function familyOf({ header, heard, named, corrections }: Evidence): Fact<SoundFamily> {
  const filed = filedFamily(header.facts)
  // A title or a comment is written once and copied along, so it is a guess. Beside a kind
  // there are other words: an ensemble can be of drums, and a style be called after them.
  const texts = header.facts.kinds ? [] : (header.facts.texts ?? [])
  const guesses = texts.flatMap((text): Claim<SoundFamily>[] => {
    const found = readWords(text).families.find(isOfOne)
    return found ? [{ value: found.family, from: 'file', sure: 0.45 * found.weight }] : []
  })
  let { sure } = heard.family
  if (named.group) {
    const same = groupOf(heard.family.value) === named.group
    sure = same ? surer(sure, 0.5) : sure * 0.5
  }
  const called = named.family ? [{ ...named.family, from: 'name' as const }] : []
  const claims: Claim<SoundFamily>[] = [
    ...told(corrections, 'family'),
    ...guesses,
    ...[...filed, ...called].sort((a, b) => b.sure - a.sure),
  ]
  // "Unknown" is no word against anything.
  if (heard.family.value !== 'unknown' || claims.length === 0) {
    claims.push({ value: heard.family.value, from: 'sound', sure })
  }
  return settle(claims, sameFamily) ?? { value: 'unknown', from: 'sound', sure: 0 }
}

/**
 * How many whole beats a length holds at a tempo, or null when it holds no
 * whole number. A tempo written in whole numbers is up to half a beat in a
 * minute off, which shows more the longer the sound is.
 */
function wholeBeats(seconds: number, bpm: number): number | null {
  const beats = (seconds * bpm) / 60
  const whole = Math.round(beats)
  const off = Math.abs(beats - whole)
  return whole >= 1 && off <= Math.min(0.25, 0.02 + seconds / 120) ? whole : null
}

/**
 * The same where it is not certain that the number is a tempo, or the sound a
 * loop: then they have to be bars, or one, two, three or six beats, or as many
 * as the file counts. A number that makes 17 may only count the files of a folder.
 */
function barBeats(seconds: number, bpm: number, { meter, beats: counted }: FileFacts): number {
  const beats = wholeBeats(seconds, bpm) ?? 0
  return beats % (meter?.[0] ?? 4) === 0 || 6 % beats === 0 || beats === counted ? beats : 0
}

/** The tempo at which a sound has so many beats, when it is one that music has. */
function tempoOfBeats(beats: number | undefined, seconds: number): number | undefined {
  const bpm = Math.round(((beats ?? 0) * 6000) / seconds) / 100
  return bpm >= 20 && bpm <= 400 ? bpm : undefined
}

/** No bar of music is over sooner than this, in seconds. */
const SHORTEST_BAR = 1

/**
 * Whether its name says that a sound goes round. Hits that were cut out of a
 * break are named for it, so what was hit once and is over before a bar could
 * be is a loop by its name only as a guess, unless it has whole beats.
 */
function loopNamed({ heard, named }: Evidence, hasBeats: boolean): Claim<boolean>[] {
  if (!named.loop) return []
  const { value, sure } = named.loop
  const isHit = heard.seconds < SHORTEST_BAR && heard.onsetsSec.length < 2 && !hasBeats
  return [{ value, from: 'name', sure: value && isHit ? Math.min(sure, 0.4) : sure }]
}

function loopOf(evidence: Evidence, family: SoundFamily): Fact<boolean> {
  const { header, heard, named, corrections } = evidence
  const { facts } = header
  const claims: Claim<boolean>[] = told(corrections, 'loop')
  const beats = (tempo: number | undefined) =>
    tempo === undefined ? 0 : barBeats(heard.seconds, tempo, facts)
  // A bar or more to the beat at a tempo somebody wrote is a loop, whether or
  // not they wrote that too. A riser has a tempo and an end.
  const barred = (tempo: number | undefined) => groupOf(family) !== 'effects' && beats(tempo) >= 4
  const tempo = facts.tempo ?? tempoOfBeats(facts.beats, heard.seconds)
  if (facts.oneShot === true) {
    claims.push({ value: false, from: 'file', sure: 0.85 })
  } else if (facts.oneShot === false) {
    // Programs write this, and a tempo, into what they did not know to be hit once.
    claims.push({ value: true, from: 'file', sure: beats(tempo) > 0 ? 0.8 : 0.4 })
  } else if (barred(tempo)) {
    claims.push({ value: true, from: 'file', sure: 0.6 })
  }
  const called = loopNamed(evidence, beats(named.tempo?.value) > 0)
  claims.push(...called)
  // A tempo that makes bars also bears out a name that only guessed at a loop.
  if (called.every(({ value, sure }) => value && sure < GUESS) && barred(named.tempo?.value)) {
    claims.push({ value: true, from: 'name', sure: 0.65 })
  }
  claims.push({ ...heard.loop, from: 'sound' })
  return settle(claims, (a, b) => (a === b ? 1 : -1)) ?? { value: false, from: 'sound', sure: 0 }
}

// --- Tempo and beats --------------------------------------------------------------------------

const near = (a: number, b: number): boolean => Math.abs(a / b - 1) < 0.01
/** The same beat counted at half or at double the speed. */
const doubled = (a: number, b: number): boolean => near(a, b * 2) || near(a * 2, b)

/** A name is this sure of a tempo with bpm by it, and less of a number alone. */
const STATED = 0.85

/**
 * The beats of a loop at a tempo, by who gives it, or null when they are no
 * whole number. A number alone in a name, and what was heard, have to make bars.
 */
function beatsAt(
  { header: { facts }, heard, named }: Evidence,
  { value, from }: Claim<number>,
): number | null {
  const stated = from === 'name' ? (named.tempo?.sure ?? 0) >= STATED : from !== 'sound'
  return stated ? wholeBeats(heard.seconds, value) : barBeats(heard.seconds, value, facts) || null
}

function tempoOf(evidence: Evidence, loop: boolean): Fact<number> | null {
  const { header, heard, named, corrections } = evidence
  const { facts } = header
  const { seconds } = heard
  // Surer when it makes the beats of a loop, and a guess when it does not. One that a file or a
  // name with bpm states is still believed before the sound: a tail is likelier than a wrong word.
  const checked = (claim: Claim<number>): Claim<number> => {
    if (beatsAt(evidence, claim) !== null) return { ...claim, sure: surer(claim.sure, 0.6) }
    return { ...claim, sure: Math.max(claim.sure * 0.5, claim.sure >= STATED ? GUESS : 0) }
  }
  const said: Claim<number | null>[] = (['person', 'model'] as const).flatMap((by) => {
    const words = corrections.filter((each) => each.by === by)
    const counted = told(words, 'beats').flatMap((claim) => {
      const value = tempoOfBeats(claim.value ?? undefined, seconds)
      return value === undefined ? [] : [{ ...claim, value }]
    })
    const tempo = told(words, 'tempo')
    return tempo.length > 0 ? tempo : counted
  })
  // One that was made of a count of beats and the length is not borne out by the length.
  const read: Claim<number>[] = []
  const counted = tempoOfBeats(facts.beats, seconds)
  if (facts.tempo !== undefined) {
    read.push(checked({ value: facts.tempo, from: 'file', sure: 0.9 }))
  } else if (counted !== undefined) {
    read.push({ value: counted, from: 'file', sure: 0.85 })
  }
  if (named.tempo) read.push(checked({ ...named.tempo, from: 'name' }))
  if (heard.tempo) {
    const { value, sure } = heard.tempo
    const claim: Claim<number> = { value: value.bpm, from: 'sound', sure }
    read.push(value.beats === null ? checked(claim) : claim)
  }
  // What is hit once has no tempo, whatever is written on it.
  const tempo = settle([...said, ...(loop ? read : [])], (a, b) =>
    near(a, b) ? 1 : doubled(a, b) ? 0 : -1,
  )
  if (!tempo || isTold(tempo.from) || wholeBeats(seconds, tempo.value) !== null) return tempo
  // Two and a half beats are five at the double. Half of what is no whole number is none either.
  const double = tempo.value * 2
  if (wholeBeats(seconds, double) === null) return tempo
  return { ...tempo, also: { value: double, from: 'sound', sure: GUESS } }
}

function beatsOf(
  evidence: Evidence,
  loop: boolean,
  tempo: Fact<number> | null,
): Fact<number> | null {
  const { header, heard, corrections } = evidence
  const { facts } = header
  const claims: Claim<number | null>[] = told(corrections, 'beats')
  if (loop && tempo) {
    const { value, from, sure } = tempo
    const whole = beatsAt(evidence, tempo)
    if (whole !== null) claims.push({ value: whole, from, sure })
    // The file can count its beats where a tail rings on after the last of them.
    else if (facts.beats && (facts.beats * 60) / value < heard.seconds) {
      claims.push({ value: facts.beats, from: 'file', sure: 0.7 })
    }
  }
  return settle(claims, (a, b) => (a === b ? 1 : -1))
}

// --- Note and key ------------------------------------------------------------------------------

/** How far a pitch is from the nearest note of a pitch class, in semitones, -6 to 6. */
function offClass(pitch: number, pitchClass: number): number {
  const above = (((pitch - pitchClass) % 12) + 12) % 12
  return above > 6 ? above - 12 : above
}

/** A recording is seldom farther than this from the note it is named for. */
const SAME_NOTE = 0.6

interface Root {
  readonly pitchClass: number
  readonly midi: number | null
  readonly from: FactSource
  readonly sure: number
}

/** The notes that a file and a name give, but for a 60 that nobody chose. */
function rootsOf({ header: { facts }, heard, named }: Evidence): Root[] {
  const roots: Root[] = []
  const midi = facts.rootNote
  const said = named.note?.value
  // Programs that write this field put 60 in it when there was nothing to write. It stands
  // when the name says so too, which is C3 to those who count from there, or the sound does.
  const agrees =
    (said?.pitchClass === 0 && [null, 48, 60].includes(said.midi)) ||
    (heard.pitch !== null && Math.abs(heard.pitch.value - 60) <= SAME_NOTE)
  if (midi !== undefined && (midi !== 60 || agrees)) {
    roots.push({ pitchClass: midi % 12, midi, from: 'file', sure: 0.9 })
  }
  if (named.note) roots.push({ ...named.note.value, from: 'name', sure: named.note.sure })
  return roots
}

function noteOf(evidence: Evidence, roots: readonly Root[], loop: boolean): Fact<number> | null {
  const { pitch } = evidence.heard
  const claims: Claim<number | null>[] = told(evidence.corrections, 'note')
  for (const { pitchClass, midi, from, sure } of roots) {
    if (pitch && (midi === null || pitch.sure >= GUESS)) {
      // The letter is theirs and the octave is the one heard: makers count octaves in two ways.
      const off = offClass(pitch.value, pitchClass)
      const agrees = Math.abs(off) <= SAME_NOTE
      const value = agrees || midi === null ? Math.round(pitch.value - off) : midi
      claims.push({ value, from, sure })
    } else if (midi !== null && !loop) {
      // The letter on a loop is its key. What is hit once is played from the note it is named for,
      // also when it has several, as a bell has and a chord.
      claims.push({ value: midi, from, sure })
    }
  }
  if (pitch) {
    const nearest = claims.find(
      ({ value }) => value !== null && Math.abs(value - pitch.value) <= SAME_NOTE,
    )
    claims.push({
      value: nearest?.value ?? Math.round(pitch.value),
      from: 'sound',
      sure: pitch.sure,
    })
  }
  return settle(claims, (a, b) => (a === b ? 1 : (a - b) % 12 === 0 ? 0 : -1))
}

/** The major key that shares a key's notes, as its root. */
const signature = ({ root, mode }: SoundKey): number => (mode === 'major' ? root : (root + 3) % 12)

/** A key out of its letter alone: minor when that has the notes that were heard, or else major. */
function keyOfLetter(root: number, heard: SoundKey | undefined): SoundKey {
  const minor: SoundKey = { root, mode: 'minor' }
  return heard && signature(heard) === signature(minor) ? minor : { root, mode: 'major' }
}

function keyOf(
  { header: { facts }, heard, named, corrections }: Evidence,
  roots: readonly Root[],
  family: SoundFamily,
  loop: boolean,
): Fact<SoundKey> | null {
  const claims: Claim<SoundKey | null>[] = told(corrections, 'key')
  if (facts.key) claims.push({ value: facts.key, from: 'file', sure: 0.9 })
  if (named.key) claims.push({ ...named.key, from: 'name' })
  // A letter on a sound of several notes is their key. Of drums it is nothing.
  if (!heard.pitch && (loop || heard.key) && groupOf(family) !== 'drums') {
    for (const { pitchClass, midi, from, sure } of roots) {
      // With the number of an octave it is the note of what is hit once, and no key.
      if (midi !== null && !loop) continue
      claims.push({ value: keyOfLetter(pitchClass, heard.key?.value), from, sure: sure * 0.6 })
    }
  }
  if (heard.key) claims.push({ ...heard.key, from: 'sound' })
  return settle(claims, (a, b) => {
    if (a.root === b.root && a.mode === b.mode) return 1
    return signature(a) === signature(b) ? 0 : -1
  })
}

// --- What cannot be true -----------------------------------------------------------------------

/** How long one hit of a drum lasts at the most, in seconds, its room with it. */
const LONGEST: Readonly<Partial<Record<SoundFamily, number>>> = {
  kick: 5,
  snare: 5,
  clap: 5,
  rim: 4,
  hat: 5,
  shaker: 4,
  tom: 8,
  percussion: 12,
  stab: 12,
  cymbal: 25,
}

const SAYS: Readonly<Record<FactSource, string>> = {
  person: 'A person says',
  model: 'A model says',
  file: 'The file says',
  name: 'Its name says',
  sound: 'The measuring says',
}

const written = (number: number): string => String(Math.round(number * 10) / 10)

function doubtsOf(evidence: Evidence, roots: readonly Root[], found: Believed): string[] {
  const { heard, named, header, corrections } = evidence
  const { family, loop, tempo, beats } = found
  const { seconds, pitch, key } = heard
  const doubts: string[] = []
  if (heard.silent) doubts.push('It is silent: nothing in it is loud enough to hear.')

  const longest = LONGEST[family.value]
  if (longest !== undefined && seconds > longest && !loop.value && !isTold(family.from)) {
    doubts.push(
      `${SAYS[family.from]} ${family.value}, and it lasts ${written(seconds)} seconds. ` +
        `One ${family.value} is over within ${longest}: it may be a loop, or several in one file.`,
    )
  }

  const bpm = named.tempo?.value ?? header.facts.tempo
  if (!loop.value && !tempo && bpm !== undefined && groupOf(family.value) !== 'effects') {
    const whole = wholeBeats(seconds, bpm)
    const bar = header.facts.meter?.[0] ?? 4
    if (whole !== null && whole % bar === 0 && !isTold(loop.from)) {
      const bars = whole / bar
      doubts.push(
        `${SAYS[loop.from]} one-shot, and at the ${written(bpm)} BPM ${named.tempo ? 'in its name' : 'in the file'} ` +
          `it is ${bars} ${bars === 1 ? 'bar' : 'bars'} long to the beat, as a loop would be.`,
      )
    }
  }
  const other = tempo?.also && doubled(tempo.also.value, tempo.value)
  if (tempo && loop.value && !beats && !isTold(tempo.from) && !other) {
    doubts.push(
      `${SAYS[tempo.from]} ${written(tempo.value)} BPM, and at that it holds ` +
        `${written((seconds * tempo.value) / 60)} beats, which is no whole number of bars.`,
    )
  }

  if (pitch && pitch.sure >= CLEARLY && told(corrections, 'note').length === 0) {
    for (const { pitchClass, from } of roots) {
      if (Math.abs(offClass(pitch.value, pitchClass)) <= SAME_NOTE) continue
      doubts.push(
        `${SAYS[from]} ${pitchClassName(pitchClass)}, and the note heard is ${noteName(pitch.value)}.`,
      )
    }
  }
  if (key && key.sure >= CLEARLY && told(corrections, 'key').length === 0) {
    for (const [from, spoken] of [
      ['file', header.facts.key],
      ['name', named.key?.value],
    ] as const) {
      if (!spoken || signature(spoken) === signature(key.value)) continue
      doubts.push(
        `${SAYS[from]} ${keyName(spoken)}, and what was heard is in ${keyName(key.value)}.`,
      )
    }
  }
  return doubts
}

type Believed = Pick<LibrarySound, 'family' | 'loop' | 'tempo' | 'beats' | 'note' | 'key'>

/** What is believed of a sound, by the order and the checks at the top of this file. */
export function judge(evidence: Evidence): LibrarySound {
  const { id, header, heard, named, name, places, corrections } = evidence
  const family = familyOf(evidence)
  const loop = loopOf(evidence, family.value)
  const tempo = tempoOf(evidence, loop.value)
  const beats = beatsOf(evidence, loop.value, tempo)
  const roots = rootsOf(evidence)
  const note = noteOf(evidence, roots, loop.value)
  const key = keyOf(evidence, roots, family.value, loop.value)
  const believed: Believed = { family, loop, note, key, tempo, beats }

  const { loop: sustain, kinds, texts = [] } = header.facts
  // The texts of a loop that was filed are words from lists. Any other is a title or a sentence.
  const filed = kinds ? texts.map((text) => text.toLowerCase()) : []
  const held = sustain && sustain.startFrame < sustain.endFrame && sustain.endFrame <= header.frames
  return {
    type: 'sound',
    id,
    name: told(corrections, 'name').at(0)?.value ?? name,
    ...believed,
    heard,
    format: header.format,
    bits: header.bits,
    ...(held && { sustain }),
    tags: tagsOf([...named.tags, ...filed], corrections),
    doubts: doubtsOf(evidence, roots, believed),
    places,
  }
}

/** The words of its names with the tags a model put on and took off, and after it a person. */
function tagsOf(tags: readonly string[], corrections: readonly Correction[]): string[] {
  const all = new Set(tags)
  for (const by of ['model', 'person'] as const) {
    for (const each of corrections) {
      if (each.by !== by) continue
      for (const tag of each.tag ?? []) all.add(tag.toLowerCase())
      for (const tag of each.untag ?? []) all.delete(tag.toLowerCase())
    }
  }
  return [...all]
}

/** An instrument with what was said of it: a name, a family and tags. Its notes are its recordings'. */
export function judgeInstrument(
  instrument: LibraryInstrument,
  corrections: readonly Correction[],
): LibraryInstrument {
  if (corrections.length === 0) return instrument
  const { value, from, sure } = instrument.family
  const families = [...told(corrections, 'family'), { value, from, sure }]
  return {
    ...instrument,
    name: told(corrections, 'name').at(0)?.value ?? instrument.name,
    family: settle(families, sameFamily) ?? instrument.family,
    tags: tagsOf(instrument.tags, corrections),
  }
}
