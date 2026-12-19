// Whether two tones that rub have a reason in the music: the chord that has them
// both, a ring that is on its way out, the line that one of them belongs to.
// What has one is not told as a fault.

import { areClose, areMud, DEEP, LOW, VOICED } from '../music/rubs'
import { type ChordHeard } from './harmony-chords'
import { type Meant, type Meeting, weighed } from './harmony-rubs'
import { type PlacedTone, type Scene, stretchesIn, TOGETHER } from './harmony-scene'
import { isFlatNinth, isInHand, isSeventh, isVoiced } from './harmony-sevenths'
import { TONE_FRAME } from './tones'
import { around, dbOf, powerOf } from './tones-figures'

/**
 * Two tones of one chord a half step apart are mud under this note, where they
 * are no further apart in level than this for longer than so many seconds. With
 * an octave between them they still rub as long as the lower one lies under it.
 */
export const MUD = { under: LOW, apart: 10, sec: 0.25 } as const
/**
 * Over a note under this one a tone that rubs with it is a tone of the chord
 * where the chord names it, and no colour of it. A major seventh is one where
 * more of its chord sounds.
 */
const NAMED = 57.5

/**
 * How much of a tone lies low, in dB beside all of it: its partials up to D4,
 * or the first one alone where it lies over that. A tone whose lows are cut off
 * is heard further up. One of which no partial is known counts as a whole.
 */
function lowsOf({ note, heard: { partials } }: PlacedTone): number {
  const all = Array.from(partials, (level, i) => ({
    power: powerOf(level),
    at: note + 12 * Math.log2(i + 1),
  })).filter(({ power }) => power > 0)
  const sum = (some: typeof all): number => some.reduce((total, { power }) => total + power, 0)
  const low = all.filter(({ at }) => at < Math.max(LOW, note + 0.5))
  return all.length > 0 ? dbOf(sum(low) / sum(all)) : 0
}

/** How far two tones are from each other in what of them lies low, in dB. */
const lowsApart = (one: PlacedTone, other: PlacedTone, frame: number): number =>
  Math.abs(one.levelAt(frame) + lowsOf(one) - other.levelAt(frame) - lowsOf(other))

/** Whether two tones that rub are as near in level as mud is, for as long, and in what of them lies low as well. */
function areAlike(scene: Scene, { one, other, apart = 0, beats, from, to }: Meeting): boolean {
  if (apart > MUD.apart || beats * scene.beatFrom(from) * TONE_FRAME < MUD.sec) return false
  return lowsApart(one, other, Math.trunc((from + to) / 2)) <= MUD.apart
}

function isMud(scene: Scene, meeting: Meeting): boolean {
  const { one, other, from, to, half = 0 } = meeting
  if (!areMud(one.note, other.note) || !areAlike(scene, meeting)) return false
  return half < 12 || !isFlatNinth(scene, one, other, Math.trunc((from + to) / 2))
}

/**
 * Whether one part plays both of them itself, about as loud as each other and
 * as low, as a chord of one player may have them who does not play them low:
 * who doubles a note of it only makes that one louder. Where that part has the
 * two right beside each other it does so in any octave. A note of a line that
 * rings on into the next one makes no chord with it.
 */
function isDoubled(scene: Scene, { one, other, from, to }: Meeting): boolean {
  if (Math.min(one.note, other.note) < VOICED.from) return false
  const halfway = Math.trunc((from + to) / 2)
  const sounding = scene
    .during(halfway, halfway + 1)
    .filter((tone) => tone.isThere(halfway) && halfway < Math.max(tone.damped, tone.goesOn))
  const [its, others] = [one, other].map(({ pitchClass }) =>
    sounding.filter((tone) => tone.pitchClass === pitchClass && tone.note >= VOICED.from),
  )
  const isSame = (tone: PlacedTone, asked: PlacedTone): boolean =>
    Math.abs(tone.note - asked.note) < 0.5
  return its.some((a) =>
    others.some(
      (b) =>
        a.part === b.part &&
        ((isSame(a, one) && isSame(b, other)) || Math.abs(a.note - b.note) < 2) &&
        Math.abs(a.levelAt(halfway) - b.levelAt(halfway)) <= MUD.apart &&
        lowsApart(a, b, halfway) <= MUD.apart,
    ),
  )
}
const isDeep = (scene: Scene, meeting: Meeting): boolean =>
  Math.max(meeting.one.note, meeting.other.note) < DEEP && isMud(scene, meeting)

/** How far a tone is over the root of the chord of a frame, in half steps, 0 to 12. */
const overRoot = (scene: Scene, frame: number, note: number): number =>
  around(note - scene.chordAt(frame).root)
/** A third or a fifth that a line bends over a dominant chord. */
export const isBent = (over: number, third = 3.6): boolean =>
  (over > 2.6 && over < third) || (over > 5.6 && over < 6.6)

/** Whether a line goes a half step up or down. */
const isHalf = (step: number): boolean => Math.abs(step) > 0.6 && Math.abs(step) < 1.4

/** A short tone of a line, a half step beside the next one, which belongs to the chord it is struck in. */
export function leadsOn(scene: Scene, tone: PlacedTone): boolean {
  const { after, length, from } = tone
  if (!after || length / scene.beatFrom(from) > 1.3) return false
  if (!isHalf(tone.stepTo(after))) return false
  const lands = Math.max(after.from, 0)
  return scene.isInChord(lands + Math.trunc(0.25 * scene.beatFrom(lands)), after.pitchClass)
}

/**
 * A tone may ring on from so many frames after its key was let go: for so many
 * beats, and further on while it is so many dB softer than when it was let go.
 */
const RINGS = { frames: 4, beats: 2, fades: 6 } as const

/** Tells of a frame whether a tone only rings on in it, and may. */
export function mayRing(scene: Scene, tone: PlacedTone): (frame: number) => boolean {
  const since = Math.max(tone.letGo + RINGS.frames, tone.rings)
  const until = since + Math.trunc(RINGS.beats * scene.beatFrom(tone.letGo))
  const faded = tone.levelAt(tone.letGo) - RINGS.fades
  return (frame) => frame >= since && (frame < until || tone.levelAt(frame) < faded)
}
/** One of the chord before is on its way out where it is damped in the first beat of the next, or loses so many dB in it. Else it is held over it, by a key or by a pedal. */
const FADES = 3
/** One of the chord after comes no more beats before that than this: a whole one, and what a hand adds. Beside a tone as deep as itself it has less time. */
const EARLY = { any: 1.05, deep: 0.75 } as const
/** What begins just so many beats before a change, or after it, can be heard a look sooner or later beside that. */
const SPARE = 1

/**
 * The frames of a meeting in which a tone of it only rings on, after its key
 * was let go or for a beat from the chord before, or comes a little early for
 * the chord after.
 */
function ringingIn(scene: Scene, meeting: Meeting): Uint8Array {
  const { one, other, from, to } = meeting
  const early = isDeep(scene, meeting) ? EARLY.deep : EARLY.any
  const rings = new Uint8Array(to - from)
  const fill = (since: number, until: number): void => {
    rings.fill(1, Math.max(0, since - from), Math.max(0, Math.min(to, until) - from))
  }
  for (const may of [one, other].map((tone) => mayRing(scene, tone))) {
    for (let frame = from; frame < to; frame += 1) if (may(frame)) rings[frame - from] = 1
  }
  scene.chords.forEach(({ from: change, has }, i) => {
    if (i === 0) return
    if (change > to + scene.beatFrom(change) || change < from - scene.beatFrom(from)) return
    const before = scene.chords[i - 1].has
    const beat = scene.beatFrom(change)
    const next = change + Math.trunc(beat)
    for (const tone of [one, other]) {
      const { begins, damped, pitchClass } = tone
      const [was, is] = [before.has(pitchClass), has.has(pitchClass)]
      const first = tone.levelAt(Math.max(change, tone.from))
      const isGoing = damped < next || tone.levelAt(next) < first - FADES
      if (was && !is && isGoing && begins < change - 0.2 * beat) fill(change, next)
      if (is && !was && begins + SPARE >= change - early * beat && begins < change) {
        fill(tone.from, change + 1)
      }
    }
  })
  return rings
}

/**
 * Where chords are only read of what sounds, two tones of the scale may rub for
 * so many seconds: nobody can say what they are on the way to. In the lows they
 * may do so where the rest is so many dB louder.
 */
const UNKNOWN = { sec: 0.65, under: 14 } as const

/** Whether a chord is more than two tones that rub: where it is only read of what sounds, a third one of it sounds with them. */
const isMore = (scene: Scene, chord: ChordHeard, { one, other, from, to }: Meeting): boolean =>
  chord.isWritten ||
  scene
    .during(Math.max(from, chord.from), Math.min(to, chord.to))
    .some(
      ({ isStruck, pitchClass }) =>
        !isStruck &&
        chord.has.has(pitchClass) &&
        ![one.pitchClass, other.pitchClass].includes(pitchClass),
    )

/**
 * What is left of a clash once all that has a reason is taken out of it, frame
 * by frame, or the whole with its reason. One of the two is a stray where it
 * was moved with others of its part, or where nobody wrote it: what looks like
 * its reason is chance.
 */
export function judged(scene: Scene, meeting: Meeting, tense: number, isMoved = false): Meeting {
  const { one, other, on, since, from, to } = meeting
  const isStray = isMoved || [one, other].some((tone) => tone.isStray || tone.isOffKey)
  const [a, b] = [one.pitchClass, other.pitchClass]
  const isMuddy = isMud(scene, meeting)
  const halfway = Math.trunc((from + to) / 2)
  const half = Math.abs(one.note - other.note)
  const isOfMore = half > 2 && half < 12 && isVoiced(scene, one, other, halfway)
  const isNinth = half > 12 && isFlatNinth(scene, one, other, halfway)
  const [lower, upper] = one.note < other.note ? [one, other] : [other, one]
  const isOwn = isNinth && isInHand(scene, upper, lower, halfway)
  const isLow =
    Math.min(one.note, other.note) < NAMED &&
    areClose(half) &&
    !isOfMore &&
    !isNinth &&
    areAlike(scene, meeting)
  const frames = Array.from({ length: to - from }, (_, x) => from + x)
  const sounds = frames.map((frame) => on[frame - since] === 1)
  const count = (row: readonly boolean[]): number => row.filter((is, x) => is && sounds[x]).length
  const chords = new Set(frames.map((frame) => scene.chordAt(frame)))
  const more = new Set([...chords].filter((chord) => isMore(scene, chord, meeting)))
  const ofChord = frames.map((frame) => {
    const chord = scene.chordAt(frame)
    return more.has(chord) && chord.has.has(a) && chord.has.has(b)
  })
  const both = frames.map((frame, x) => {
    const chord = scene.chordAt(frame)
    const { has, colours } = chord
    if (!more.has(chord)) return false
    // Under a tone of the chord a bass has no colour: with it the chord is another one.
    const isColour =
      (has.has(a) && colours.has(b) && !other.isBass) ||
      (has.has(b) && colours.has(a) && !one.isBass) ||
      isOwn
    return ofChord[x] || (isColour && !isMuddy && !isLow && !isStray)
  })
  const goesTogether = count(ofChord) >= 0.5 * count(both) ? 'chord' : 'colour'
  const { isWritten, scale } = scene.chordAt(halfway)
  const inScale = scale.has(a) && scale.has(b)
  const isCovered = !isMuddy || ((meeting.under ?? 0) > UNKNOWN.under && !isDeep(scene, meeting))
  const isShort = meeting.beats * scene.beatFrom(from) * TONE_FRAME <= UNKNOWN.sec
  const isUnknown = !isWritten && inScale && !isStray && isShort && isCovered
  if (count(both) >= 0.7 * count(sounds)) {
    if (!isMuddy || isDoubled(scene, meeting)) return { ...meeting, meant: goesTogether }
    const isOnPedal =
      !isDeep(scene, meeting) && (isPedal(scene, one, from) || isPedal(scene, other, from))
    if (isOnPedal) return { ...meeting, meant: 'pedal' }
    const isOnWay =
      isWalking(scene, meeting) || isReadInto(scene, meeting) || isCreeping(scene, meeting)
    const isMeant = isUnknown || (!isStray && isOnWay)
    return isMeant ? { ...meeting, meant: 'passing' } : { ...meeting, because: 'low' }
  }
  if (!isStray && one.part !== other.part && isDoubled(scene, meeting)) {
    return { ...meeting, meant: 'doubled' }
  }
  if (inScale && (one.isFree || other.isFree)) return { ...meeting, meant: 'by itself' }
  if (!isWritten && inScale && !isStray && isSeventh(scene, meeting)) {
    return { ...meeting, meant: 'major seventh' }
  }
  if (isUnknown) return { ...meeting, meant: 'passing' }
  let left = meeting
  const rings = ringingIn(scene, meeting)
  if (isWritten || both.includes(true) || rings.includes(1)) {
    const beat = scene.beatFrom(from)
    const bare = Uint8Array.from(frames, (_, x) => (sounds[x] && !both[x] && !rings[x] ? 1 : 0))
    let most: readonly [number, number, number] | undefined
    for (const each of stretchesIn(bare, 0.5 * beat)) {
      if (each[2] / beat >= tense && (!most || each[2] > most[2])) most = each
    }
    if (!most) {
      const ringing = count(Array.from(rings, (each) => each === 1))
      return { ...meeting, meant: ringing > count(both) ? 'rings on' : goesTogether }
    }
    const [x, y, long] = most
    const rest = { ...meeting, from: from + x, to: from + y, beats: long / beat }
    left = weighed(scene, rest, (frame) => bare[frame - from] === 1)
  }
  const isEcho = one.heard.echo || other.heard.echo
  const meant = (isStray ? undefined : reasonOf(scene, left)) ?? (isEcho ? 'overtone' : undefined)
  return meant ? { ...meeting, meant } : left
}

/** A tone of the scale that a line has for half a beat may come by a leap, or leave by one. A look hears it a little longer than it is. */
const BRIEFLY = { long: 0.6, beats: 0.7 } as const

/** A tone leans on the next one, a step away in the chord, for no more beats than this. */
const LEANS = 2.3

/** The reason that one of two tones has in its own line for being where it is. */
function reasonOf(scene: Scene, meeting: Meeting): Meant | undefined {
  const { one, other, from, to, beats } = meeting
  if (isWalking(scene, meeting) || isReadInto(scene, meeting)) return 'passing'
  if (isDeep(scene, meeting)) return undefined
  if (isCreeping(scene, meeting)) return 'passing'
  const isInChord = ({ pitchClass }: PlacedTone): boolean => {
    let count = 0
    for (let x = from; x < to; x += 1) if (scene.isInChord(x, pitchClass)) count += 1
    return count > 0.5 * (to - from)
  }
  for (const [tone, beside] of [
    [one, other],
    [other, one],
  ]) {
    if (isInChord(tone)) continue
    if (isInChord(beside) && isPedal(scene, tone, from)) return 'pedal'
    if (!tone.isAlone) continue
    const long = tone.length / scene.beatFrom(tone.from)
    const { before, after } = tone
    if (isPassed(scene, tone, meeting)) return 'passing'
    if (long <= BRIEFLY.long && beats <= BRIEFLY.beats && fits(scene, tone)) {
      if (isStep(tone, before) || isStep(tone, after)) return 'passing'
    }
    if (leadsOn(scene, tone)) return 'leads on'
    const at = Math.trunc((from + to) / 2)
    const chord = scene.chordAt(at)
    const isBlue =
      (chord.isSeventh && isBent(overRoot(scene, at, tone.note))) || chord.blue.has(tone.pitchClass)
    if (beats <= 2.5 && isBlue && !tone.isBass) return 'blue'
    const leaning = chord.scale.has(tone.pitchClass) ? leans(scene, tone, chord) : undefined
    if (leaning) return leaning
  }
  return undefined
}

/** Whether a tone was struck in the chord before this change, which has it and is on another root. */
function isHeldOver(scene: Scene, { begins, pitchClass }: PlacedTone, change: number): boolean {
  if (begins >= change - 0.2 * scene.beatFrom(change)) return false
  const { has, root } = scene.chordAt(Math.max(0, begins))
  return has.has(pitchClass) && root !== scene.chordAt(change).root
}

/**
 * Whether a tone leans on the next one, or leads to it: that is a step away and
 * of the chord. One that is held over from the chord before does so only from
 * the change on, and may rise as well.
 */
function leans(
  scene: Scene,
  tone: PlacedTone,
  { from: change }: ChordHeard,
): 'suspended' | 'leads on' | undefined {
  const { after, begins, length, from } = tone
  if (!isStep(tone, after) || !scene.isInChord(after.from, after.pitchClass)) return undefined
  const isOver = isHeldOver(scene, tone, change)
  const long = length - (isOver ? change - begins : 0)
  if (long > LEANS * scene.beatFrom(from)) return undefined
  if (tone.stepTo(after) < 0) return 'suspended'
  return isOver ? 'leads on' : undefined
}

/** A voice that goes by half steps stays on each of them for so many beats at the most. Under a chord that is written it goes through so many of them, and else through these. */
const CREEPS = { beats: 4.3, written: 4, read: 3 } as const

/**
 * Whether a tone is of a voice that goes up or down by half steps: it comes to
 * it by one and leaves it by the next. That may be a line, or what moves in the
 * chords of a hand.
 */
export function creeps(scene: Scene, tone: PlacedTone): boolean {
  const { before, after, from, length } = tone
  if (length > CREEPS.beats * scene.beatFrom(from)) return false
  const step = (one?: PlacedTone, next?: PlacedTone): number => (one && next ? one.stepTo(next) : 0)
  const goes = step(tone, after)
  const isOnWay = (by: number): boolean => isHalf(by) && by * goes > 0
  if (!isOnWay(goes) || !isOnWay(step(before, tone))) return false
  const more = [step(before?.before, before), step(after, after?.after)].filter(isOnWay).length
  const { isWritten } = scene.chordAt(Math.trunc(from + length / 2))
  return 3 + more >= (isWritten ? CREEPS.written : CREEPS.read)
}
const isCreeping = (scene: Scene, { one, other }: Meeting): boolean =>
  creeps(scene, one) || creeps(scene, other)

/**
 * Whether a line only passes a tone: it has it for about a beat, and comes to
 * it and leaves it by a step. One that neither the chord nor the scale has it
 * passes by half steps: with a whole one it stands where a tone of the scale
 * should be.
 */
function passes(scene: Scene, tone: PlacedTone): boolean {
  const { isAlone, before, after, length, from } = tone
  if (!isAlone || length / scene.beatFrom(from) > 1.3) return false
  if (!isStep(tone, before) || !isStep(tone, after)) return false
  if (!fits(scene, before) || !fits(scene, after)) return false
  return fits(scene, tone) || (isHalf(tone.stepTo(before)) && isHalf(tone.stepTo(after)))
}

/** Whether a line passes by half steps a tone that neither the chord nor the scale has. */
export const passesOutside = (scene: Scene, tone: PlacedTone): boolean =>
  !fits(scene, tone) && passes(scene, tone)

/** Whether a tone of a line is only passed, by its own part or by another one that strikes it as well: what goes with a line has the reasons of that. */
function isPassed(scene: Scene, tone: PlacedTone, { from, to }: Meeting): boolean {
  const halfway = Math.trunc((from + to) / 2)
  const isSame = (other: PlacedTone): boolean =>
    Math.abs(other.note - tone.note) < 0.5 && Math.abs(other.from - tone.from) <= TOGETHER
  const both = scene.during(halfway, halfway + 1).filter(isSame)
  return tone.isAlone && both.some((each) => passes(scene, each))
}

/** What a chord is built on, in half steps over its root: all else it has is a colour of it. */
const BUILT_ON: readonly number[] = [0, 3, 4, 7]

/**
 * Whether a line only passes one of two tones, or falls from it to an octave of
 * the other one, and the chord may have that for no other reason than that it
 * was read of all that sounds, what passes with the rest. The tone has the
 * reason then that it has beside a chord that is written without it.
 */
function isReadInto(scene: Scene, meeting: Meeting): boolean {
  const { one, other, from, to, half = 0 } = meeting
  const chord = scene.chordAt(Math.trunc((from + to) / 2))
  if (chord.isWritten || isDeep(scene, meeting)) return false
  const isColour = ({ pitchClass }: PlacedTone): boolean =>
    !BUILT_ON.includes(around(pitchClass - chord.root))
  const isLeft = (tone: PlacedTone): boolean =>
    tone.isAlone && isHeldOver(scene, tone, chord.from) && leans(scene, tone, chord) !== undefined
  const isOnWay = (tone: PlacedTone): boolean =>
    isColour(tone) && (isPassed(scene, tone, meeting) || isLeft(tone))
  if (isOnWay(one) || isOnWay(other)) return true
  return half > 2 && (fallsTo(scene, one, other) || fallsTo(scene, other, one))
}

/** Whether a line falls from a tone by a step to the very one that this rubs with, in another octave, while that is still held. */
function fallsTo(scene: Scene, tone: PlacedTone, { pitchClass, ends }: PlacedTone): boolean {
  const { isAlone, after, length, from } = tone
  if (!isAlone || !isStep(tone, after) || tone.stepTo(after) > 0) return false
  const isShort = length <= LEANS * scene.beatFrom(from)
  return isShort && after.pitchClass === pitchClass && after.from < ends
}

/** A bass that walks stays on none of its tones for more beats than this, and begins the ones it only passes so many beats after the chord. */
const WALKS = { beats: 1.3, after: 0.5 } as const

/** Whether one of two tones is passed by a bass that walks. It has no such reason beside another bass, and right beside a low tone that is held none but to lead on. */
const isWalking = (scene: Scene, { one, other, half = 0 }: Meeting): boolean => {
  const isApart = half > 2 || Math.max(one.note, other.note) >= DEEP
  const isOnWay = (tone: PlacedTone, beside: PlacedTone): boolean =>
    !beside.isBass && walks(scene, tone) && (isApart || leadsOn(scene, tone))
  return isOnWay(one, other) || isOnWay(other, one)
}

/**
 * Whether a tone is one that a walking bass only passes, and none that a chord
 * begins with: one that leads on, or one of the scale a step beside the tone
 * before or after it. What neither the chord nor the scale has it comes to by
 * a step and leaves by one, and to the last tone before the next chord it may
 * leap, as a part does that follows the chords. In a recording such a tone has
 * no reason: nobody chose it for these chords.
 */
export function walks(scene: Scene, tone: PlacedTone): boolean {
  const { isAlone, isBass, before, after, from, length } = tone
  if (!isAlone || !isBass || !before || !after) return false
  const beat = scene.beatFrom(from)
  const { from: change, to: next } = scene.chordAt(Math.trunc(from + length / 2))
  if (length > WALKS.beats * beat || from + SPARE < change + WALKS.after * beat) return false
  const [comes, goes] = [isStep(tone, before), isStep(tone, after)]
  if (leadsOn(scene, tone) || (fits(scene, tone) && (comes || goes))) return true
  return tone.heard.key !== undefined && goes && (comes || after.from >= next - TOGETHER)
}

/** A pedal goes through so many changes of the chord, for a beat to each side of them. */
const PEDAL = { changes: 2, beats: 1 } as const

/**
 * Whether a tone is one that its part stays on while the chords change over or
 * under it, through all of the chord of this frame. It is all that its part
 * plays: a chord that is held over the next one is a chord against a chord. It
 * is in the scale, it began in a chord that has it, and it is a key or an octave
 * of one.
 */
function isPedal(scene: Scene, tone: PlacedTone, frame: number): boolean {
  const { pitchClass } = tone
  const chord = scene.chordAt(frame)
  const beat = PEDAL.beats * scene.beatFrom(chord.from)
  const end = Math.min(chord.to, scene.timeline.seconds / TONE_FRAME)
  const [from, to] = tone.stays
  if (!tone.isAlone || tone.isStray) return false
  if (from > chord.from + beat / 2 || to < end - beat / 2) return false
  if (!chord.scale.has(pitchClass) || !scene.isInChord(from, pitchClass)) return false
  const changes = scene.chords.filter(({ from: change, has }, i) => {
    const isPassed = i > 0 && from <= change - beat && to >= change + beat
    return isPassed && [...has].some((each) => !scene.chords[i - 1].has.has(each))
  })
  return changes.length >= PEDAL.changes
}

/** Whether a neighbour of a tone is a step away from it. */
function isStep(tone: PlacedTone, beside: PlacedTone | undefined): beside is PlacedTone {
  if (!beside) return false
  const apart = Math.abs(tone.stepTo(beside))
  return apart > 0.6 && apart < 2.6
}

function fits(scene: Scene, { from, pitchClass }: PlacedTone): boolean {
  const at = Math.max(from, 0)
  return (
    scene.chordAt(at).scale.has(pitchClass) ||
    scene.isInChord(at, pitchClass) ||
    scene.isInChord(at + Math.trunc(0.25 * scene.beatFrom(at)), pitchClass)
  )
}
