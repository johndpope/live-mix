// Whether a sound goes round, at what tempo, and how many beats it holds. Files
// and names are often wrong about all three, and the length is not: a loop is as
// long as a whole number of bars, so each tempo that is claimed is held against it.

import {
  CLEARLY,
  type Claim,
  type Evidence,
  groupOf,
  GUESS,
  isTold,
  settle,
  surer,
  told,
} from './judge-claims'
import { OWN_KEY, rootsOf, wasHeard } from './judge-tone'
import { MOVES } from './name-said'
import { type Named, type NamedFacts } from './names'
import {
  type Fact,
  type FileFacts,
  type HeardSound,
  type LibrarySound,
  type SoundFamily,
} from './types'
import { wholeBeats } from './whole-beats'

// --- A length held against a tempo --------------------------------------------------------------

/** The beats of a bar, which are four where a file does not say. */
const bar = ({ meter }: FileFacts): number => meter?.[0] ?? 4
const isBars = (beats: number, facts: FileFacts): boolean => beats % bar(facts) === 0

/**
 * How many whole beats a length holds where it is not certain that the number is
 * a tempo, or the sound a loop: then they have to be bars, or one, two, three or
 * six beats, or as many as the file counts. A number that makes 17 may only count
 * the files of a folder.
 */
function barBeats(seconds: number, bpm: number, facts: FileFacts): number {
  const beats = wholeBeats(seconds, bpm) ?? 0
  return isBars(beats, facts) || 6 % beats === 0 || beats === facts.beats ? beats : 0
}

/** How exactly loops are cut, in beats. */
const EXACT = 0.03

/**
 * The same to a thirtieth of a beat, which is how exactly loops are cut. A number
 * that is no tempo seldom meets that, so the length alone can bear one out. A line
 * that is sung is cut where it ends, at any beat, and then has to be more exact.
 */
function exactBeats(
  { header: { facts }, heard: { seconds } }: Evidence,
  bpm: number,
  isSung: boolean,
): number {
  const off = (beats: number) => Math.abs((seconds * bpm) / 60 - beats)
  const beats = barBeats(seconds, bpm, facts)
  if (off(beats) <= EXACT) return beats
  const whole = wholeBeats(seconds, bpm) ?? 0
  return isSung && off(whole) <= 0.01 ? whole : 0
}

/** The tempo at which a sound has so many beats, when it is one that music has. */
function tempoOfBeats(beats: number | undefined, seconds: number): number | undefined {
  const bpm = Math.round(((beats ?? 0) * 6000) / seconds) / 100
  return bpm >= 20 && bpm <= 400 ? bpm : undefined
}

const near = (a: number, b: number): boolean => Math.abs(a / b - 1) < 0.01
/** One tempo, which somebody wrote in whole numbers and so up to half a beat in a minute off. */
const isSame = (a: number | undefined, b: number): boolean =>
  a !== undefined && Math.abs(a - b) <= 0.5
/** The same beat counted at half or at double the speed. */
export const doubled = (a: number, b: number): boolean => near(a, b * 2) || near(a * 2, b)

// --- The tempo that words and a file give -------------------------------------------------------

/** A name is this sure of a tempo with bpm by it, and less of a number alone. */
const STATED = 0.85
/** It is less sure than this of a number joined to letters, which gives way to all that makes bars. */
const JOINED = 0.4
/** Such a number counts the files of a folder as often as the beats where it is lower than this. */
const SLOW = 70

/**
 * The tempo that the words of a path give, out of every number in it: the nearest one that is
 * called a tempo where it has bpm by it and makes whole beats of the length, or else of those
 * that make bars of it the one that was heard too, or that the words say most of. Where none
 * does it is the one that they call a tempo. Beside one with bpm by it the length alone bears
 * out no other.
 */
function spokenTempo(evidence: Evidence, isSung: boolean): Claim<number> | null {
  const { header, heard, named } = evidence
  const { facts } = header
  const { seconds, pitch, onsetsSec } = heard
  const { tempo, numbers } = named
  const isStated = (tempo?.sure ?? 0) >= STATED
  if (tempo && isStated && wholeBeats(seconds, tempo.value) !== null) {
    return { ...tempo, from: 'name' }
  }
  // One note is in time with nothing, and a number by it says which it is or how hard it was
  // played. Its length bears out nothing: the notes of a library are often cut to one.
  const isNote = pitch !== null && pitch.sure >= GUESS && onsetsSec.length < 2
  const isCalled = (said: Named<number>): boolean => said === tempo || said.sure >= STATED
  const isHeard = ({ value }: Named<number>): boolean =>
    heard.tempo !== null && near(heard.tempo.value.bpm, value)
  const fits = (said: Named<number>): boolean => {
    if (isCalled(said)) return barBeats(seconds, said.value, facts) > 0
    const beats = isNote ? 0 : exactBeats(evidence, said.value, isSung)
    if (said.sure >= JOINED) return beats > 0
    // Of the running numbers of a folder some make three beats or six of any length, and what is
    // struck once is cut to a bar as often as to anything.
    const isLoop = heard.loop.value || isAmongLoops(named)
    return beats >= (isLoop ? 1 : 2) * bar(facts) && isBars(beats, facts)
  }
  const surest = (some: readonly Named<number>[]): Named<number> | undefined =>
    [...some].sort((a, b) => Number(isHeard(b)) - Number(isHeard(a)) || b.sure - a.sure).at(0)
  const all = tempo ? [tempo, ...numbers] : numbers
  const believed = all.filter((said) => !isStated || isCalled(said) || isHeard(said))
  const found = surest(believed.filter(fits)) ?? surest(all.filter(isCalled))
  return found ? { ...found, from: 'name' } : null
}

/** What a program writes for a tempo when nobody told it one. */
const UNSET = 120

/**
 * The tempo that a file gives. Its count of beats comes first where the two do
 * not agree about the length, if that makes a tempo that somebody chose: a whole
 * number where the file says 120, or the one that the name or the sound has too.
 * Where it makes no such thing a tail may ring on after the last of the beats, but
 * not in what goes round. A tempo that the name has as well stands as it is, and
 * the 120 is a guess beside another that the name or the sound has.
 */
function filedTempo(
  { header: { facts }, heard }: Evidence,
  spoken: Claim<number> | null,
): Claim<number> | null {
  const { tempo, beats } = facts
  const counted = tempoOfBeats(beats, heard.seconds)
  if (tempo === undefined) {
    return counted === undefined ? null : { value: counted, from: 'file', sure: 0.85 }
  }
  if (counted !== undefined && !isSame(counted, tempo) && !isSame(spoken?.value, tempo)) {
    const whole = Math.round(counted)
    const isWhole = Math.abs(counted - whole) <= 0.05
    const value = isWhole ? whole : counted
    const isUnset = tempo === UNSET && value >= 60 && value <= 200
    const ear = heard.tempo?.value.bpm
    const isSaid = isSame(spoken?.value, counted) || isSame(ear, counted)
    const isStated = spoken !== null && spoken.sure >= STATED
    if ((isUnset && isWhole && !isStated) || isSaid) return { value, from: 'file', sure: 0.85 }
    const isOpen = spoken === null && !isSame(ear, tempo)
    if (isUnset && isOpen && heard.loop.value) return { value, from: 'file', sure: 0.6 }
  }
  // Neither its beats nor the length bears the 120 out, and the sound has another tempo, or the name
  // has one at which its beats, with what rings on after them, have room in the length.
  const isBorneOut = counted ? isSame(counted, tempo) : barBeats(heard.seconds, tempo, facts) > 0
  const isOther = spoken !== null && !isSame(spoken.value, tempo) && spoken.value > (counted ?? 0)
  const isRivalled = spoken ? isOther : heard.tempo !== null
  const isGuess = tempo === UNSET && isRivalled && !isBorneOut
  return { value: tempo, from: 'file', sure: isGuess ? 0.4 : 0.9 }
}

/**
 * A file without its count of beats where nobody counted: a program that was told no tempo writes
 * how many the length holds at its 120, and those are no bars of the music.
 */
function withoutLength(evidence: Evidence): Evidence {
  const { header, heard } = evidence
  const { facts } = header
  const { tempo, beats } = facts
  const isLength = tempo === UNSET && isSame(tempoOfBeats(beats, heard.seconds), UNSET)
  if (!isLength || beats === undefined || isBars(beats, facts) || 6 % beats === 0) return evidence
  return { ...evidence, header: { ...header, facts: { ...facts, beats: undefined } } }
}

// --- Whether it goes round ------------------------------------------------------------------------

/** No bar of music is over sooner than this, in seconds. */
const SHORTEST_BAR = 1
/** And nothing at all goes round that is shorter than this, unless its own name calls it a loop. */
const SHORTEST_LOOP = 0.5
/** By a folder of loops a name is this sure that a single drum is one, and less where that is far above. */
const NEAR = 0.3
/** So many strokes are played in a row, and are no flam and no drum with its echo. */
const ROW = 4
/** A name is this sure of a loop with the word in it, and less by a folder or for a break. */
const OWN_WORD = 0.9
/** And no surer than this of what it only calls a hit, as titles do too: "one shot" is surer. */
const HIT = 0.7
/** Less sure than this it is of a loop by a folder that does not hold the file itself. */
const HOLDS = 0.8
/** What was heard to end this surely is seldom a loop for its length: a crash and its tail are cut to bars too. */
const ENDS = 0.8
/** 32 bars at 120: nobody makes a loop that is longer, in seconds, and says it nowhere. */
const LONGEST_LOOP = 64
/** Four bars are over within this, but for the slowest of them. */
const FEW_BARS = 10
/** How long a beat is where the tempo is not known. */
const A_BEAT = 0.5
/** Less silence than this at both of its ends is what packing left there. */
const PACKED = 0.1

/**
 * Whether its name says that a sound goes round. Hits that were cut out of a
 * break are named for it, so one stroke is a loop by its name only as a guess:
 * where it is over before a bar could be, unless it has whole beats, and where
 * it ends and the name has a drum too, which it is if it does not go round. What
 * leads somewhere and ends is none for a folder far above it, which holds all
 * kinds of things. And whole beats that go round are a hit only as a guess.
 */
function loopNamed(
  { heard, named }: Evidence,
  family: SoundFamily,
  hasBeats: boolean,
): Claim<boolean>[] {
  if (!named.loop) return []
  const { value, sure } = named.loop
  const isCalled = sure >= OWN_WORD
  const [once, round] = [named.once.family?.value, named.round.family?.value]
  const ends = !heard.loop.value
  const isBrief = heard.seconds < SHORTEST_BAR && !hasBeats
  const isCut = round === 'beat' && once !== undefined && once !== round && ends
  const isHit = heard.onsetsSec.length < 2 && (isBrief || (isCut && !isCalled))
  const isShort = heard.seconds < SHORTEST_LOOP && !isCalled
  const isMove = MOVES.includes(family) && ends && !hasBeats && sure < HOLDS
  const isGuess = value ? isHit || isShort || isMove : sure <= HIT && !ends && hasBeats
  return [{ value, from: 'name', sure: isGuess ? Math.min(sure, 0.4) : sure }]
}

/**
 * The note of an instrument, which is played once however it was recorded: the
 * file repeats a part of it for as long as a key is held, and that is heard. Its
 * note is written with the octave, and was heard or is in the file and the name.
 */
function heldNote(evidence: Evidence): Claim<boolean>[] {
  const written = rootsOf(evidence).filter(({ midi }) => midi !== null)
  const isTwice = written.length > 1 && written[0].pitchClass === written[1].pitchClass
  const note = written.find((root) => isTwice || wasHeard(root, evidence.heard))
  return note ? [{ value: false, from: note.from, sure: 0.85 }] : []
}

/** Whether its name or its folder says that a sound is one of several loops, however unsure that is of a single drum. */
const isAmongLoops = ({ loop }: NamedFacts): boolean => loop?.value === true && loop.sure >= NEAR

/** Whether a number is 1, 2, 4, 8 and so on, as the beats of nearly every loop are. */
const isTwofold = (beats: number): boolean => beats > 0 && Number.isInteger(Math.log2(beats))

/**
 * Whether a sound among loops has the length of one at the tempo that is told, which it is then
 * though it is one stroke that ends: a groove is cut into its layers, each as long as it is. A
 * stroke that rings for more than two bars is a crash with its tail, and one that is named for a
 * break was cut out of that. Whatever is no drum needs a folder of loops that is near.
 */
function isLayer({ header, heard, named }: Evidence, isDrum: boolean, tempo?: number): boolean {
  const beats = tempo === undefined ? 0 : (wholeBeats(heard.seconds, tempo) ?? 0)
  const strokes = Math.max(heard.onsetsSec.length, 1)
  const [once, round] = [named.once.family?.value, named.round.family?.value]
  const isCut = round === 'beat' && once !== undefined && once !== round
  if (isCut || !isAmongLoops(named) || beats > strokes * 2 * bar(header.facts)) return false
  return isTwofold(beats) && (isDrum || (named.loop?.sure ?? 0) >= GUESS)
}

/**
 * Whether a sound ends as a finished piece of music does, however much it was heard to go round:
 * it is longer than a loop is, or longer than a few bars and dies away. The last hit of a loop is
 * over within a beat of its end, and what begins in silence as well was not cut to go round. What
 * was cut to 4, 8, 16 or 32 bars of a tempo that is surely its own was, and can be silent for one
 * of them. A piece that a program wrote is as long as whole bars too, and hardly ever as so many.
 */
function isPiece({ header: { facts }, heard }: Evidence): boolean {
  const { seconds, beginSec, attackSec, tailSec, tempo } = heard
  if (seconds > LONGEST_LOOP) return true
  // An older hearing did not keep where a sound begins, and says nothing of its ends.
  if (seconds <= FEW_BARS || beginSec === undefined) return false
  const silence = seconds - beginSec - attackSec - tailSec
  const beat = tempo ? 60 / tempo.value.bpm : A_BEAT
  const beats = seconds / beat
  const isCut =
    Math.abs(beats - Math.round(beats)) <= EXACT && isTwofold(Math.round(beats) / bar(facts))
  if (tempo && tempo.sure >= CLEARLY && isCut) return silence > bar(facts) * beat
  return silence > beat || Math.min(beginSec, silence) > PACKED
}

/** Whether one note was hardly heard to go round: it dies away, and nobody makes a loop of one and says it nowhere. */
const isStroke = ({ onsetsSec, pitch, loop }: HeardSound): boolean =>
  onsetsSec.length < 2 && pitch !== null && loop.sure < CLEARLY

function loopOf(
  evidence: Evidence,
  family: SoundFamily,
  filed: Claim<number> | null,
  spoken: Claim<number> | null,
): Fact<boolean> {
  const { header, heard, named, corrections } = evidence
  const { facts } = header
  const claims: Claim<boolean>[] = told(corrections, 'loop')
  const beats = (tempo: number | undefined) =>
    tempo === undefined ? 0 : barBeats(heard.seconds, tempo, facts)
  const group = groupOf(family)
  const isSung = group === 'voice'
  // Also where it is a guess, as "hit" is in a folder of loops: then the sound has to go round.
  const isCalledHit = named.loop?.value === false
  const ends = !heard.loop.value
  const isOver = ends && heard.loop.sure >= ENDS
  // A bar or more to the beat at a tempo somebody wrote is a loop, whether or not they wrote that
  // too. A riser has a tempo and an end, and so has a line that is sung once. What was clearly
  // heard to end is one where it is a row of strokes on a drum, or two bars or more of anything
  // else with a key in its name, or the letter of it, or in a kit that has a tempo and a key.
  const isOwn = (named.key?.sure ?? 0) >= OWN_KEY || named.note?.value.midi === null
  const isKeyed = isOwn || named.kit !== null
  const isRow = heard.onsetsSec.length >= ROW && heard.seconds >= SHORTEST_BAR
  const isDrum = group === 'drums'
  const [isLine, least] = isDrum ? [isRow, 4] : [isKeyed, 8]
  const barred = (tempo: number | undefined) =>
    group !== 'effects' &&
    !(ends && isSung) &&
    (!isOver || isLine) &&
    beats(tempo) >= (isOver ? least : 4)
  if (facts.oneShot === true) {
    // This is written into loops as well, and less often by hand than the word is.
    const tempos = [filed?.value, spoken?.value, heard.tempo?.value.bpm]
    const isLoop = named.loop?.value && heard.loop.value && tempos.some((bpm) => beats(bpm) > 0)
    claims.push({ value: false, from: 'file', sure: isLoop ? 0.4 : 0.85 })
  } else if (facts.oneShot === false) {
    // Programs write this, and a tempo, into what they did not know to be hit or sung once. Whoever
    // fills that in for a loop gives it its root note too, which is none or 60 where nobody did.
    const isBare = isOver && (facts.rootNote ?? 60) === 60
    const isHabit = facts.tempo === UNSET && (isSung || isBare)
    const isHit = ends && (named.loop?.value === false || isHabit)
    claims.push({ value: true, from: 'file', sure: !isHit && beats(filed?.value) > 0 ? 0.8 : 0.4 })
  } else if (barred(filed?.value) && !isCalledHit) {
    claims.push({ value: true, from: 'file', sure: 0.6 })
  }
  claims.push(...loopNamed(evidence, family, beats(spoken?.value) > 0))
  // A tempo that makes bars bears out a name that says loop, or that says nothing of it. A row of
  // strokes bears out a folder of drum loops: the single drums that lie in one have a stroke, or two.
  const isOfLoops =
    (isDrum && isAmongLoops(named) && isRow) ||
    isLayer(evidence, isDrum, spoken?.value ?? filed?.value)
  if (!isCalledHit && (isOfLoops || barred(spoken?.value))) {
    claims.push({ value: true, from: 'name', sure: 0.65 })
  }
  if (!spoken) claims.push(...heldNote(evidence))
  const isCalled = named.loop?.value && named.loop.sure >= OWN_WORD
  const isShort = heard.seconds < SHORTEST_LOOP && !isCalled
  // What rises, falls or strikes has an end, and so has a piece of music. Each goes round only where
  // its name says so, or its file, which is a habit of programs where its own tempo does not fit.
  const isSaid = claims.some(({ value, from, sure }) => value && (from !== 'file' || sure >= GUESS))
  const isPlayedOnce = MOVES.includes(family) || isPiece(evidence) || isStroke(heard)
  const isEnd = isShort || (!isSaid && isPlayedOnce)
  const hasEnd = heard.loop.value && isEnd
  claims.push({ ...(hasEnd ? { value: false, sure: 0.7 } : heard.loop), from: 'sound' })
  return settle(claims, (a, b) => (a === b ? 1 : -1)) ?? { value: false, from: 'sound', sure: 0 }
}

// --- Tempo and beats --------------------------------------------------------------------------------

/** What people and models said of the tempo, or of the beats where they said nothing of it. */
function toldTempo({ corrections, heard }: Evidence): Claim<number | null>[] {
  return (['person', 'model'] as const).flatMap((by) => {
    const words = corrections.filter((each) => each.by === by)
    const counted = told(words, 'beats').flatMap((claim) => {
      const value = tempoOfBeats(claim.value ?? undefined, heard.seconds)
      return value === undefined ? [] : [{ ...claim, value }]
    })
    const tempo = told(words, 'tempo')
    return tempo.length > 0 ? tempo : counted
  })
}

/**
 * The beats of a loop at a tempo, by who gives it, or null when they are no
 * whole number. A number alone in a name, and what was heard, have to make bars.
 */
function beatsAt(
  { header: { facts }, heard }: Evidence,
  { value, from }: Pick<Claim<number>, 'value' | 'from'>,
  spoken: Claim<number> | null,
): number | null {
  const isStated = from === 'name' ? (spoken?.sure ?? 0) >= STATED : from !== 'sound'
  return isStated ? wholeBeats(heard.seconds, value) : barBeats(heard.seconds, value, facts) || null
}

/** What is said of the tempo of a loop, and what was heard, in order of belief. */
function tempoClaims(
  evidence: Evidence,
  filed: Claim<number> | null,
  spoken: Claim<number> | null,
): Claim<number>[] {
  const { header, heard } = evidence
  const { facts } = header
  // Surer when it makes the beats of a loop, and a guess when it does not. One that a file or a
  // name with bpm states is still believed before the sound: a tail is likelier than a wrong word.
  const checked = (claim: Claim<number>): Claim<number> => {
    if (beatsAt(evidence, claim, spoken) !== null) return { ...claim, sure: surer(claim.sure, 0.6) }
    return { ...claim, sure: Math.max(claim.sure * 0.5, claim.sure >= STATED ? GUESS : 0) }
  }
  const bars = (claim: Claim<number>) => barBeats(heard.seconds, claim.value, facts) > 0
  const claims: Claim<number>[] = []
  // One that was made of a count of beats and the length is not borne out by the length.
  const isRead = filed !== null && filed.value === facts.tempo && filed.sure >= GUESS
  if (filed) claims.push(isRead ? checked(filed) : filed)
  if (spoken) {
    const isFirst = filed && (filed.sure < GUESS || (bars(spoken) && !bars(filed)))
    if (isFirst) claims.unshift(checked(spoken))
    else claims.push(checked(spoken))
  }
  if (heard.tempo) {
    const { value, sure } = heard.tempo
    const claim: Claim<number> = { value: value.bpm, from: 'sound', sure }
    const found = value.beats === null ? checked(claim) : claim
    // The ear counts one beat at half or at double the speed, or three of them for four, and the
    // number says which it is: a loop is two bars long, or four or eight, and seldom three or six.
    const isInThrees = barBeats(heard.seconds, value.bpm, facts) % 3 === 0
    const isOneBeat =
      spoken !== null && spoken.value >= SLOW && (doubled(value.bpm, spoken.value) || isInThrees)
    const isWeak = spoken !== null && spoken.sure < JOINED && !isOneBeat
    if (isWeak) claims.splice(filed ? 1 : 0, 0, found)
    // What is written is likelier to have a tail than to be wrong, so only what was heard clearly wins.
    else claims.push(spoken && sure < CLEARLY ? { ...found, sure: Math.min(sure, 0.45) } : found)
  }
  return claims
}

/** A hit is over within about this many beats, and is in time with nothing. */
const ABOUT_A_BEAT = 1.25

/**
 * The tempo of what is played once, which only words can give it: a line that is
 * sung and a riser are made for a piece of some tempo, and are put in time by it.
 * With bpm by it, or in the name and a folder, it stands whatever the tail is, and
 * so does one beside the key of a line that is sung, as a guess. A number that only
 * the length speaks for has to make a bar or more.
 */
function tempoOfOnce(
  { heard: { seconds }, named }: Evidence,
  spoken: Claim<number> | null,
  isSung: boolean,
): Claim<number>[] {
  if (!spoken || (seconds * spoken.value) / 60 <= ABOUT_A_BEAT) return []
  const isCalled = spoken.value === named.tempo?.value
  const beats = wholeBeats(seconds, spoken.value) ?? 0
  if (beats >= (isCalled ? 1 : 4)) return [{ ...spoken, sure: surer(spoken.sure, 0.6) }]
  if (spoken.sure >= STATED) return [spoken]
  return isSung && named.key ? [{ ...spoken, sure: GUESS }] : []
}

function tempoOf(
  evidence: Evidence,
  loop: boolean,
  filed: Claim<number> | null,
  spoken: Claim<number> | null,
  isSung: boolean,
): Fact<number> | null {
  const { seconds } = evidence.heard
  const read = loop ? tempoClaims(evidence, filed, spoken) : tempoOfOnce(evidence, spoken, isSung)
  const tempo = settle([...toldTempo(evidence), ...read], (a, b) =>
    near(a, b) ? 1 : doubled(a, b) ? 0 : -1,
  )
  if (!loop || !tempo || isTold(tempo.from) || wholeBeats(seconds, tempo.value) !== null) {
    return tempo
  }
  // Two and a half beats are five at the double. Half of what is no whole number is none either.
  const double = tempo.value * 2
  if (wholeBeats(seconds, double) === null) return tempo
  return { ...tempo, also: { value: double, from: 'sound', sure: GUESS } }
}

/**
 * What people and models said of the beats. A model counts them at a tempo. Where a person says
 * that there is none, or one that makes another number of beats, its count is of nothing any more.
 */
function toldBeats(evidence: Evidence): Claim<number | null>[] {
  const said = told(evidence.corrections, 'beats')
  const persons = told(evidence.corrections, 'tempo').find(({ from }) => from === 'person')
  if (!persons || said.at(0)?.from !== 'model' || said[0].value === null) return said
  if (persons.value === null) return []
  if (Math.round((evidence.heard.seconds * persons.value) / 60) === said[0].value) return said
  // At one tempo both are right, and the sound rings on after the last beat.
  const models = toldTempo(evidence).find(({ from }) => from === 'model')?.value ?? null
  return models !== null && near(models, persons.value) ? said : []
}

function beatsOf(
  evidence: Evidence,
  loop: boolean,
  tempo: Fact<number> | null,
  spoken: Claim<number> | null,
): Fact<number> | null {
  const { header, heard } = evidence
  const { facts } = header
  const claims = toldBeats(evidence)
  if (loop && tempo) {
    const { value, from, sure } = tempo
    const whole = beatsAt(evidence, tempo, spoken)
    if (whole !== null) claims.push({ value: whole, from, sure })
    // The file can count its beats where a tail rings on after the last of them.
    else if (facts.beats && (facts.beats * 60) / value < heard.seconds) {
      claims.push({ value: facts.beats, from: 'file', sure: 0.7 })
    }
  }
  return settle(claims, (a, b) => (a === b ? 1 : -1))
}

/** Whether a sound of a family goes round, its tempo, and how many beats it holds when it does. */
export function timeOf(
  given: Evidence,
  family: SoundFamily,
): Pick<LibrarySound, 'loop' | 'tempo' | 'beats'> {
  const evidence = withoutLength(given)
  const isSung = groupOf(family) === 'voice'
  const spoken = spokenTempo(evidence, isSung)
  const filed = filedTempo(evidence, spoken)
  const loop = loopOf(evidence, family, filed, spoken)
  const tempo = tempoOf(evidence, loop.value, filed, spoken, isSung)
  return { loop, tempo, beats: beatsOf(evidence, loop.value, tempo, spoken) }
}
