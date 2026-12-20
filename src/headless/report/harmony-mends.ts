// The smallest change that puts a wrong tone right. Of a part whose notes are
// written it is the note that would fit in its place, of a recording another
// height or the pieces to leave out, of an instrument its tuning. What can be
// written as a change to the document is written as one.

import { type PatchDevice } from '../../core/devices/patch'
import { type JsonObject } from '../../core/json'
import { applyChange } from '../change'
import { type PiecePart } from '../piece/format'
import { type HeldNote, type PlayedNote } from '../piece/perform'
import { isSteps } from '../piece/plays'
import { counted, quoted } from '../say'
import { fitting, fittingAll } from './harmony-fits'
import { followed, laidOutAnew } from './harmony-follow'
import { footUp, heldByFoot } from './harmony-foot'
import { type Place, type Trouble } from './harmony-groups'
import { rungIn } from './harmony-hands'
import { movedInTune, movedToFit, stepsSaid } from './harmony-heights'
import { motifKept, type WrongNote } from './harmony-motif'
import { type OffKey } from './harmony-off-key'
import {
  isPlayed,
  type Mend,
  type Mending,
  partOf,
  playerOf,
  playing,
  retuned,
  saidOf,
  spotsSaid,
  without,
} from './harmony-recut'
import { beatOf, beatSaid, centsSaid, keySaid, sectionAt } from './harmony-said'
import { homeOf, offFrom } from './harmony-tuning'
import { mapIn } from './heard'
import { listedShort, rounded } from './say'
import { TONE_FRAME } from './tones'
import { hzOf, middle, PARTIAL } from './tones-figures'

/** What can be wrong only because a pedal holds a tone on. */
const OF_A_FOOT = new Set<Trouble['code']>([
  'clash',
  'clash_in_part',
  'chord_rings_on',
  'tone_outside',
])

/** What answers what is wrong with a part. `all` is what is wrong with the piece: one change may answer two of them. */
export function mendOf(mending: Mending, trouble: Trouble, all: readonly Trouble[]): Mend {
  const { code, part: name } = trouble
  const part = partOf(mending, name)?.part
  if (!part) return {}
  const foot = OF_A_FOOT.has(code) ? footUp(mending, trouble) : undefined
  if (foot) return foot
  switch (code) {
    case 'clash_in_part':
      return endedRing(mending, trouble) ?? rewritten(mending, trouble)
    case 'clash':
    case 'tone_outside':
      if (isCut(mending, trouble)) {
        return movedRight(mending, trouble, all)?.mend ?? without(mending, trouble)
      }
      return movedDrum(mending, trouble) ?? rewritten(mending, trouble)
    case 'chord_rings_on':
      return shorter(mending, trouble, part)
    case 'overtone_clash':
      return thinner(mending, trouble)
    case 'out_of_tune':
      return inTune(mending, trouble, part, all)
    case 'unwritten_notes':
      return onItsKeys(trouble, part)
    case 'gone_in_mono':
      return { how: 'Give it another sound, or take out of its effects what widens it' }
  }
}

/** Whether a part plays pieces of a recording, or lets it run, where it is wrong. */
function isCut(mending: Mending, { part, places }: Trouble): boolean {
  if (partOf(mending, part)?.part.sound.plays.kind !== 'recording') return false
  const by = playerOf(mending, places[0].mine)
  return by === undefined || !isPlayed(by) || by.cut !== undefined
}

// --- Notes that are written -----------------------------------------------------------

/**
 * A drum has one pitch, whatever key it is struck by, and a part that strikes a
 * single note is one as well: all of its strokes go where they fit best. A part
 * that strikes nothing else is tuned as a whole. Undefined for one that plays
 * several notes.
 */
function movedDrum(
  mending: Mending,
  { part: name, places: [{ mine }] }: Trouble,
): Mend | undefined {
  const { scene } = mending
  const { part, notes = [] } = partOf(mending, name) ?? {}
  const isOne = new Set(notes.map(({ note }) => Math.round(note))).size === 1
  if (!part || !mine.isStruck || !(part.sound.drums || isOne)) return undefined
  const key = Math.round(mine.note)
  const its = scene.tones.filter((tone) => tone.part === name && Math.round(tone.note) === key)
  const by = fittingAll(scene, its)
  if (by === undefined) return { how: 'Take another sound for it' }
  if (part.sound.drums) {
    const change = isOne ? tuned(part, rounded(key + by - mine.note, 2)) : undefined
    const how = `Tune it ${stepsSaid(by)}, or take another sound for it`
    return { ...(change && { try: change }), how }
  }
  const to = keySaid(scene, key + by, mine.from)
  const change = struckAt(mending, name, to)
  return {
    ...(change && { try: change }),
    how: `Strike it at ${to} all through, or take another sound for it`,
  }
}

/** A part that is struck in steps, at a note that it is given. Nothing where one of its sections says notes. */
function struckAt(mending: Mending, name: string, note: string): JsonObject | undefined {
  const all = saidOf(mending, name)
  const plays = all.flatMap(({ section, value }) => {
    const map = typeof value === 'string' ? { steps: value } : value
    if (map === null || typeof map !== 'object' || Array.isArray(map)) return []
    const { steps } = map
    if (typeof steps !== 'string' || !isSteps(steps)) return []
    return [[section, { ...map, steps: { [note]: steps } }] as const]
  })
  return plays.length === all.length ? playing(name, plays) : undefined
}

/** How many notes are told of with what would fit in their place. */
const TOLD = 3

/** A note as it stands in the document, with what is wrong with it. */
interface Wrong {
  readonly place: Place
  readonly note: PlayedNote | HeldNote
  /** Where the document has it: `A, bar 3, beat 1`. */
  readonly at: string
}

/** What is said of a wrong note, with the first of those that would fit in its place. */
interface Rewritten {
  readonly said: string
  readonly to?: string
}

/** Every note that is wrong once, however often its section is played. */
function wrongNotes(mending: Mending, places: readonly Place[]): Wrong[] {
  const { timeline } = mending.scene
  const found = new Map<string, Wrong>()
  for (const place of places) {
    const note = playerOf(mending, place.mine)
    if (!note) continue
    const at = beatSaid(timeline, isPlayed(note) ? note.beat : timeline.beatAt(note.atSec))
    const name = `${at} ${Math.round(note.note)}`
    if (!found.has(name)) found.set(name, { place, note, at })
  }
  return [...found.values()]
}

/**
 * A note that is in the way for no more than this share of it, from this share
 * of it on, is only too long: it ends before that.
 */
const LATE = { most: 0.5, from: 0.25 } as const

/** The beat that a note has to end before to be in nobody's way, as `beat 4`. Nothing where another note is wanted. `every` is all that is wrong with its part. */
function endOf(
  { scene }: Mending,
  { mine, to }: Place,
  every: readonly Place[],
): string | undefined {
  const from = Math.min(...every.flatMap((place) => (place.mine === mine ? [place.from] : [])))
  const long = mine.letGo - mine.from
  if (to - from > LATE.most * long || from - mine.from < LATE.from * long) return undefined
  const [starts, ends] = [mine.from, from].map((frame) =>
    beatSaid(scene.timeline, beatOf(scene, frame)),
  )
  const bar = starts.slice(0, starts.lastIndexOf(','))
  return ends.startsWith(`${bar},`) ? ends.slice(bar.length + 2) : ends
}

/** What would fit in the place of each note, in words. */
function rewritten(mending: Mending, trouble: Trouble): Mend {
  const { code, part, places, outside = [] } = trouble
  if (mending.parts.some(({ name, isFree }) => name === part && isFree)) {
    return {
      how: 'It plays notes of its own under the key it is given: give it another key or another preset',
    }
  }
  const wrong = wrongNotes(mending, [...places, ...outside])
  if (wrong.length === 0) return { how: 'Write another note there, or let it rest' }
  const player = partOf(mending, part)?.part
  if (player && wrong.every(({ note }) => isPlayed(note) && !note.written)) {
    return laidOutAnew(mending, player, places)
  }
  // Two notes of its own rub as well a half step further.
  const isOff = ({ place }: Wrong): boolean => code !== 'clash_in_part' && place.mine.isOffKey
  const others = wrong.filter((each) => !isOff(each))
  const told = others.slice(0, TOLD).map(({ place, note, at }): Rewritten => {
    const { mine, from } = place
    const name = (key: number): string => keySaid(mending.scene, key, mine.from)
    const rung = heldByFoot(place)
    if (rung) {
      const { timeline } = mending.scene
      return {
        said: `let the pedal up in ${beatSaid(timeline, beatOf(mending.scene, from))}, where ${name(Math.round(rung.note))} rings on`,
      }
    }
    const end = isPlayed(note) ? endOf(mending, place, trouble.every) : undefined
    if (end !== undefined) return { said: `end ${name(note.note)} in ${at} before ${end}` }
    // What is heard of a key may be another note, as it is of a recording that is no C.
    const up = Math.round(note.note) - Math.round(mine.note)
    const fits = fitting(mending.scene, place).map((heard) => name(heard + up))
    if (fits.length === 0) return { said: `leave out ${name(note.note)} in ${at}` }
    const write = isPlayed(note) ? 'write' : 'hold'
    return { said: `${write} ${fits.join(' or ')} for ${name(note.note)} in ${at}`, to: fits[0] }
  })
  const left = others.length - told.length
  const kept = motifKept(
    mending,
    part,
    wrong.flatMap((each) => {
      const at = others.indexOf(each)
      return asWritten(mending, each, at < 0 ? undefined : told.at(at)?.to)
    }),
  )
  const said = [
    ...sectionsMoved(mending, part, wrong.filter(isOff)),
    ...told.map((each) => each.said),
    ...(left > 0 ? [`and so with ${counted(left, 'more note')}`] : []),
  ].join('; ')
  return { ...kept, how: [said, ...(kept?.how ? [kept.how] : [])].map(begun).join('. ') }
}

const begun = (text: string): string => `${text.charAt(0).toUpperCase()}${text.slice(1)}`

/** A wrong note by where its section has it, with the one that is to stand there. Nothing for one that is held through. */
function asWritten({ scene }: Mending, { note }: Wrong, to: string | undefined): WrongNote[] {
  if (!isPlayed(note)) return []
  const place = sectionAt(scene.timeline, note.beat)
  return [{ place, beat: note.beat - place.beat, note: note.note, ...(to !== undefined && { to }) }]
}

/** Sections in which a part lies beside the key as a whole: one mistake, however many notes it has. */
function sectionsMoved(mending: Mending, part: string, wrong: readonly Wrong[]): string[] {
  const its = mending.scene.offKey.filter((each) => each.part === part)
  const isWrong = ({ tones }: OffKey): boolean =>
    wrong.some(({ place: { mine } }) => tones.includes(mine))
  return saidOf(mending, part).flatMap(({ section, places }) => {
    const off = its.find((each) => places.includes(each.place) && isWrong(each))
    if (!off) return []
    const [by, or] = off.by
    const lies = or ? 'beside' : by < 0 ? 'over' : 'under'
    const ways = off.by.map(stepsSaid).join(' or ')
    return [
      `write all of its notes in ${section} ${ways}: there it lies a half step ${lies} the key`,
    ]
  })
}

/** Of two notes of one hand that rub because the first dies away slowly after its key, none is wrong: the ring has to end. */
function endedRing({ scene }: Mending, { places: [{ fault }] }: Trouble): Mend | undefined {
  const { other, from } = fault
  const rings = rungIn(fault)
  if (!rings || !other) return undefined
  const [old, fresh] = [rings, other].map(({ note }) => keySaid(scene, Math.round(note), from))
  const at = beatSaid(scene.timeline, beatOf(scene, other.from))
  return {
    how: `End ${old} before ${fresh} comes in ${at}: let its key go sooner, or give it a shorter release`,
  }
}

// --- What rings on ------------------------------------------------------------------

/** How far under the new tone what rings on is to be brought, in dB. */
const UNDER = 3
/** What rings on dies away by so many dB a second where that cannot be told, and a note is held for this share of its time at the least and at the most. */
const DIES = 20
const SHARE = { least: 0.5, most: 0.95 } as const

/** Less of a room, or notes that end before the chord does. */
function shorter(mending: Mending, { part: name, places }: Trouble, part: PiecePart): Mend {
  const over = Math.max(...places.map(({ fault }) => fault.over ?? 0)) + UNDER
  if (places[0].fault.isInRoom) {
    const [space, level] = [...part.sends].sort(([, a], [, b]) => b - a)[0] ?? []
    if (space === undefined || level === undefined) return { how: 'Give its room a shorter time' }
    const send = { ...Object.fromEntries(part.sends), [space]: rounded(level - over) }
    return {
      try: { parts: { [name]: { send } } },
      how: 'Send less of it to its room, give the room a shorter time, or end its notes before the chord changes',
    }
  }
  const [{ mine }] = places
  const end = Math.max(mine.letGo + 1, mine.to - 1)
  const fell = (mine.levelAt(mine.letGo) - mine.levelAt(end)) / ((end - mine.letGo) * TONE_FRAME)
  const early = over / (fell > 1 ? fell : DIES)
  const long = Math.max(1, mine.letGo - mine.from) * TONE_FRAME
  const share = rounded(Math.min(SHARE.most, Math.max(SHARE.least, 1 - early / long)), 2)
  const plays = saidOf(mending, name).flatMap(({ section, value }) => {
    const follow = followed(value)
    if (follow === undefined) return []
    return [[section, { play: { [name]: { follow, hold: share } } }] as const]
  })
  return {
    ...(plays.length > 0 && { try: { sections: Object.fromEntries(plays) } }),
    how: 'End its notes before the chord changes, or give it a shorter release',
  }
}

// --- Overtones ----------------------------------------------------------------------

/** A cut that takes one overtone out and leaves the ones beside it: how deep, in dB, and how narrow. */
const NARROW = { band1Gain: -12, band1Q: 8 } as const

/** The upper note ends earlier, or the overtone goes: one narrow cut does it where it is the same one everywhere. */
function thinner({ document, scene }: Mending, { part, places }: Trouble): Mend {
  const partials = places.map(({ fault, mine }) => mine.note + PARTIAL[(fault.partial ?? 1) - 1])
  const isOne = partials.every((note) => Math.abs(note - partials[0]) < 0.5)
  const [{ beside, from }] = places
  const held = beside ? keySaid(scene, beside.note, from) : 'the other note'
  const hz = Math.round(hzOf(partials[0]))
  const how = `End ${held} earlier there, or take that overtone out of ${quoted(part)} with a narrow cut at ${hz} Hz`
  if (!isOne) return { how }
  const written = mapIn(mapIn(document, 'parts'), part).effects ?? []
  const effects = [
    ...(Array.isArray(written) ? written : [written]),
    { device: 'parametric-eq', params: { band1Freq: hz, ...NARROW } },
  ]
  return { try: { parts: { [part]: { effects } } }, how }
}

// --- Tuning -------------------------------------------------------------------------

/** The instruments that can be tuned as a whole, in half steps and in cents. */
const TUNED: readonly string[] = ['sampler', 'zone-sampler']

/** The instrument of a part, where it is one of them. */
export function tunableIn({ sound: { plays } }: PiecePart): PatchDevice | undefined {
  const instrument = plays.kind === 'instrument' ? plays.patch.instrument : undefined
  return instrument && TUNED.includes(instrument.deviceId) ? instrument : undefined
}

/** An instrument that plays recordings, so many half steps higher. */
function tuned(part: PiecePart, by: number): JsonObject | undefined {
  const instrument = tunableIn(part)
  if (!instrument) return undefined
  const { tune = 0, fine = 0 } = instrument.params ?? {}
  const all = Number(tune) + Number(fine) / 100 + by
  const whole = Math.round(all)
  const params = { tune: whole, fine: Math.round(100 * (all - whole)) }
  return { parts: { [part.name]: { params } } }
}

/** The keys of a part that are out of tune, each with how far it has to be moved. */
function offKeys(
  { home }: Mending,
  { places }: Trouble,
): { key: number; places: readonly Place[]; by: number }[] {
  const byOf = ({ mine, fault }: Place): number => fault.by ?? -offFrom(mine.note, home)
  const keys = new Map<number, Place[]>()
  for (const place of places) {
    const key = Math.round(place.mine.note + byOf(place))
    keys.set(key, [...(keys.get(key) ?? []), place])
  }
  return [...keys].map(([key, its]) => ({ key, places: its, by: rounded(byOf(its[0]), 2) }))
}

/**
 * The height at which a recording that clashes fits what the others play. Where
 * it is out of tune as well one change answers both: of two that each say all
 * of what it plays, the second would take the first back.
 */
function movedRight(
  mending: Mending,
  clash: Trouble,
  all: readonly Trouble[],
): { mend: Mend; isInTune: boolean } | undefined {
  const mend = movedToFit(mending, clash)
  const off = all.find(({ code, part }) => code === 'out_of_tune' && part === clash.part)
  // What it lies beside the others as a whole is in its new height already.
  if (!mend || !off || off.lean) return mend && { mend, isInTune: true }
  const by = evenly(mending, off, offKeys(mending, off))
  const document = applyChange(mending.document, mend.try) as JsonObject
  const tuned = by === undefined ? undefined : movedInTune({ ...mending, document }, off.part, by)
  if (!tuned) return { mend, isInTune: false }
  return {
    mend: {
      try: applyChange(mend.try, tuned.try) as JsonObject,
      how: `${mend.how}. The change tunes it by ${by} semitones as well`,
    },
    isInTune: true,
  }
}

function inTune(
  mending: Mending,
  trouble: Trouble,
  part: PiecePart,
  all: readonly Trouble[],
): Mend {
  const { lean, places, part: name } = trouble
  const clash = all.find((each) => each.code === 'clash' && each.part === name)
  const both = clash && isCut(mending, clash) ? movedRight(mending, clash, all) : undefined
  if (both?.isInTune) {
    return { ...both.mend, how: 'The change that answers its clash puts it in tune as well' }
  }
  if (lean) return movedAsOne(mending, part, rounded(-lean.by, 2))
  const off = offKeys(mending, trouble)
  const even = evenly(mending, trouble, off)
  if (even !== undefined) return movedAsOne(mending, part, even)
  if (!isCut(mending, trouble)) {
    const said = off.map(
      ({ key, by }) => `${keySaid(mending.scene, key, places[0].from)} ${centsSaid(-100 * by)}`,
    )
    return {
      how: `Its sound has ${listedShort(said, 3)}: give it another sound, or other notes there`,
    }
  }
  const change = retuned(mending, trouble, off)
  const said = off.map(({ key, places: its, by }) => {
    const where = spotsSaid(mending, its)
    return `${keySaid(mending.scene, key, its[0].from)}${where && `, at ${where} of its recording,`} by ${by > 0 ? '+' : ''}${by} semitones`
  })
  return {
    ...(change && { try: change }),
    how: `Cut out by itself and moved: ${listedShort(said, 3)}`,
  }
}

/** All that is out of tune of a part so many half steps higher. */
function movedAsOne(mending: Mending, part: PiecePart, by: number): Mend {
  const change = tuned(part, by)
  if (change) return { try: change, how: `Moved by ${by} semitones it lies where the others do` }
  const moved = movedInTune(mending, part.name, by)
  if (moved) return { try: moved.try, how: moved.how }
  return { how: `It needs ${by} semitones, which nothing of it sets: give it another sound` }
}

/** Tones that are off are so by the same where they are no further from each other than this, in half steps. */
const EVEN = 0.05

/**
 * By how much a part has to be moved as one: where all of its keys that are off
 * are so by the same, and either most of it lies there or all of those are of
 * sections and cuts that do.
 */
function evenly(
  mending: Mending,
  { part: name, places }: Trouble,
  off: readonly { readonly by: number }[],
): number | undefined {
  const by = rounded(middle(off.map((each) => each.by)), 2)
  if (off.length < 2 || off.some((each) => Math.abs(each.by - by) > EVEN)) return undefined
  const own = mending.scene.tones.filter(({ part, isStruck }) => part === name && !isStruck)
  const lies = homeOf(own, ({ from, to }) => to - from)
  const moved = movedInTune(mending, name, by)
  const isAll = places.every(({ mine }) => moved?.tones.includes(mine))
  return isAll || Math.abs(offFrom(lies + by, mending.home)) <= EVEN ? by : undefined
}

/** Of an instrument that does not sound its keys. */
function onItsKeys({ adds = [], part: name }: Trouble, part: PiecePart): Mend {
  const moved = adds.find(({ what }) => what === 'moved')
  if (!moved) return { how: 'Give it another sound, or write it so that both notes fit' }
  const by = -Math.round(moved.by)
  const change = tuned(part, by)
  const higherOrLower = `Write the notes of ${quoted(name)} ${stepsSaid(by)}, or give it another sound`
  return { ...(change && { try: change }), how: higherOrLower }
}
