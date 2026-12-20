// What is wrong between the tones of a piece, in the words of its report. One
// part that has to change for one reason is one problem, told by the place
// where it is heard the most, with the smallest change that puts it right and
// with every place for whoever goes on from it. What only sounds as if it were
// wrong is one remark and no more.

import { type JsonObject, type JsonValue } from '../../core/json'
import { counted, quoted } from '../say'
import { besideTune, tuneTold } from './harmony-beside-tune'
import { borrowedIn } from './harmony-borrowed'
import { laysChordsOut } from './harmony-follow'
import {
  badOf,
  type Place,
  type ToneCode,
  type Trouble,
  troublesIn,
  worstFirst,
} from './harmony-groups'
import { mendOf, tunableIn } from './harmony-mends'
import { passesOutside } from './harmony-reasons'
import { type Mending, partOf, playerOf, type Telling } from './harmony-recut'
import { type Fault, type Meant, OVER } from './harmony-rubs'
import {
  apartSaid,
  beatOf,
  centsSaid,
  chordSaid,
  keySaid,
  lastsSaid,
  notesAt,
  placeSaid,
  spotOf,
  type Stretch,
  toneSaid,
} from './harmony-said'
import { type PartHeard, type PlacedTone, type Scene } from './harmony-scene'
import { mapIn } from './heard'
import { type Found, placeOf, type Spot } from './moments'
import { listedShort, rounded } from './say'
import { type NoteOfPart, type ToldNote, type ToldOfTones, type ToldPedal } from './told'
import { TONE_FRAME } from './tones'
import { PARTIAL } from './tones-figures'
import { type Problem, type Remark } from './types'

/** What is told of the tones of a piece, with every place of it. */
export interface HarmonyTold {
  /** What is wrong, the worst first, and how heavy each is beside the others. */
  readonly problems: readonly (Found<Problem> & { readonly weight: number })[]
  /** What only sounds as if it were. */
  readonly remarks: readonly Found<Remark>[]
  /** What is told of in either, so that nothing else tells of it. */
  readonly told: ToldOfTones
}

/** What is wrong between notes. An instrument that is out of tune, or adds a note of its own, is so whatever is written. */
const OF_NOTES = new Set<ToneCode>([
  'clash',
  'clash_in_part',
  'chord_rings_on',
  'overtone_clash',
  'tone_outside',
])

/** Tells what is wrong with the tones of a piece, and what is meant. `faults` has both. */
export function harmonyTold(telling: Telling): HarmonyTold {
  const { scene, faults, played, parts, piece, document } = telling
  const wrong: Mending = {
    ...telling,
    faults: faults.filter(({ meant }) => !meant),
    isWritten: (name) =>
      played.some(
        ({ part, notes }) =>
          part.name === name &&
          (part.sound.plays.kind === 'instrument' ||
            (part.sound.plays.note !== null && notes.some(({ cut }) => !cut))),
      ),
    laysOut: (name) => piece.form.some(({ lines }) => lines.get(name)?.some(laysChordsOut)),
    tunes: (name) => {
      const { tune = 0, fine = 0 } = mapIn(mapIn(mapIn(document, 'parts'), name), 'params')
      return Number(tune) + Number(fine) / 100
    },
  }
  const tuned = new Map(
    parts.flatMap((part) => {
      const by = tunedBy(wrong, part)
      return by === undefined ? [] : [[part.name, by] as const]
    }),
  )
  const troubles = troublesIn(wrong)
  const withReason = closeIn(scene, faults)
  const besideIt = besideTune(wrong, withReason)
  // A note that is to be another one beside the tune is not asked about beside a third part as well.
  const going = new Set(besideIt.map(({ mine }) => mine))
  const close = plainIn(
    withReason.filter((each) => !going.has(each.mine) && !going.has(each.beside)),
  )
  const wrongNotes = troubles.flatMap(({ code, every }) => (OF_NOTES.has(code) ? every : []))
  const problems = troubles.map((trouble) => {
    const { code, part, beside, weight } = trouble
    const its: Problem = {
      ...{ code, said: saidOf(scene, trouble), parts: [part, ...beside] },
      ...figureOf(trouble),
      ...figuresIn(scene, trouble),
      ...mendOf(wrong, trouble, troubles),
    }
    return { its, where: spotsOf(scene, trouble), weight }
  })
  return {
    problems,
    remarks: [...tuneTold(wrong, besideIt), ...meantOf(scene, close)],
    told: {
      notes: [
        ...[...wrongNotes, ...besideIt, ...close].flatMap(({ mine, beside, ...during }) =>
          notesOf(wrong, [mine, beside], during),
        ),
        ...notesOffKey(wrong, new Set(wrongNotes.map(({ mine }) => mine))),
      ],
      pedals: problems.flatMap(({ its }) => pedalsIn(its.try)),
      meant: notesMeant(wrong, faults),
      borrowed: borrowedIn(scene, played, (part) => tuned.get(part) ?? 0),
      tuned,
    },
  }
}

/** From so many half steps on an ear hears nothing in the place of a key: an octave of it is all partials of that key. */
const FAR = 11.5

/** How many half steps over its keys a part is heard where its piece tunes it: as much as the ear says too, or as the piece says where no ear can. */
function tunedBy(mending: Mending, { name, adds }: PartHeard): number | undefined {
  const by = mending.tunes(name)
  const moved = adds.filter(({ what }) => what === 'moved')
  if (moved.length > 0) return moved.find((each) => Math.abs(each.by - by) < 0.5)?.by
  const part = partOf(mending, name)?.part
  return part && tunableIn(part) && Math.abs(by) >= FAR ? by : undefined
}

/** The pedals that a change has come up with the harmony. */
function pedalsIn(change: JsonObject = {}): ToldPedal[] {
  const [parts, sections] = [mapIn(change, 'parts'), mapIn(change, 'sections')]
  const isLetUp = (pedal: JsonValue | undefined): boolean => pedal === 'chords'
  return [
    ...Object.keys(parts).flatMap((part) => (isLetUp(mapIn(parts, part).pedal) ? [{ part }] : [])),
    ...Object.keys(sections).flatMap((section) =>
      Object.entries(mapIn(mapIn(sections, section), 'pedal')).flatMap(([part, pedal]) =>
        isLetUp(pedal) ? [{ part, section }] : [],
      ),
    ),
  ]
}

/** The notes that sound some tones while something lasts. */
const notesOf = (
  mending: Mending,
  tones: readonly (PlacedTone | undefined)[],
  { from, to }: Stretch,
): ToldNote[] =>
  tones.flatMap((tone) => {
    const by = tone && playerOf(mending, tone)
    if (!by) return []
    const { atSec, note } = by
    return [{ part: tone.part, atSec, note, startSec: from * TONE_FRAME, endSec: to * TONE_FRAME }]
  })

/**
 * The notes outside their chord that whoever reads the notes alone would take
 * for slips, and that are none: they have a reason for what they rub with, or a
 * line passes them by half steps. One that the scale lacks too and that only
 * leads on by a half step stays one: a slip that is put right with the next note
 * looks the same.
 */
function notesMeant(mending: Mending, faults: readonly Fault[]): NoteOfPart[] {
  const { scene } = mending
  const withReason = faults.flatMap(({ meant, one, other, from, to }) => {
    if (!meant || REASONS[meant] === undefined) return []
    const { has, scale } = scene.chordAt(Math.trunc((from + to) / 2))
    return [one, ...(other ? [other] : [])].filter(
      ({ pitchClass }) => !has.has(pitchClass) && (meant !== 'leads on' || scale.has(pitchClass)),
    )
  })
  const passed = scene.tones.filter((tone) => passesOutside(scene, tone))
  return [...withReason, ...passed].flatMap((tone) => {
    const by = playerOf(mending, tone)
    return by ? [{ part: tone.part, atSec: by.atSec, note: by.note }] : []
  })
}

/** Every note of a part in a section in which it lies beside the key as a whole, where one of its tones is told of. */
const notesOffKey = ({ scene, played }: Mending, told: ReadonlySet<PlacedTone>): ToldNote[] =>
  scene.offKey.flatMap(({ part: name, place, tones }) => {
    if (!tones.some((tone) => told.has(tone))) return []
    const { notes = [] } = played.find(({ part }) => part.name === name) ?? {}
    return notes
      .filter(({ atSec }) => atSec >= place.startSec && atSec < place.endSec)
      .map(({ atSec, durSec, note }) => ({
        ...{ part: name, atSec, note, startSec: atSec, endSec: atSec + durSec },
      }))
  })

/** Every place where it is heard, with its notes. Where more than two parts are named each says which of them are meant. */
const spotsOf = (scene: Scene, { code, places, outside = [], at, beside }: Trouble): Spot[] =>
  at.map((stretch) => {
    const place = [...places, ...outside].find((each) => each === stretch)
    const spot = {
      ...spotOf(scene, stretch, place?.weight),
      ...(place && OF_NOTES.has(code) && notesAt(scene, place)),
    }
    const other = place?.beside?.part
    return beside.length > 1 && place && other !== undefined
      ? { ...spot, parts: [...new Set([place.mine.part, other])] }
      : spot
  })

/** What was measured of it, and what it would be with nothing wrong. */
function figureOf({ code, places, lean, adds = [], lost = 0 }: Trouble): {
  measured: number
  wanted: number
} {
  const [worst] = places
  switch (code) {
    case 'chord_rings_on':
      return { measured: rounded(worst.fault.over ?? 0), wanted: 0 }
    case 'out_of_tune':
      return { measured: Math.round(100 * (lean?.by ?? (worst.fault.cents ?? 0) / 100)), wanted: 0 }
    case 'unwritten_notes':
      return { measured: rounded(adds[0].by), wanted: 0 }
    case 'gone_in_mono':
      return { measured: rounded(lost), wanted: 6 }
    default:
      return { measured: places.length, wanted: 0 }
  }
}

/** What is measured of a part as a whole, whichever sections it is heard in. */
const OF_ALL = new Set<ToneCode>(['unwritten_notes', 'gone_in_mono'])

/** The same in each section that it is heard in, where those are several. */
function figuresIn(scene: Scene, trouble: Trouble): Pick<Problem, 'bySection'> {
  const { timeline } = scene
  const nameAt = ({ from }: Stretch): string | undefined =>
    placeOf(beatOf(scene, from), timeline)?.section.name
  const sections = [
    ...new Set([...trouble.at].sort((a, b) => a.from - b.from).flatMap((its) => nameAt(its) ?? [])),
  ]
  if (sections.length < 2 || OF_ALL.has(trouble.code)) return {}
  return {
    bySection: sections.map((section) => {
      const places = trouble.places.filter((its) => nameAt(its) === section)
      return { section, measured: figureOf({ ...trouble, places }).measured }
    }),
  }
}

/** What is wrong with a part, as a report says it. */
function saidOf(scene: Scene, trouble: Trouble): string {
  const named = quoted(trouble.part)
  switch (trouble.code) {
    case 'clash':
      return clashSaid(scene, trouble)
    case 'clash_in_part': {
      const [worst] = trouble.places
      return `two notes of ${named} rub: ${besideSaid(scene, worst, 0)}${thoughSaid(scene, worst)}${andIn(scene, trouble)}${outsideSaid(trouble)}`
    }
    case 'chord_rings_on':
      return ringSaid(scene, trouble)
    case 'overtone_clash':
      return overtoneSaid(scene, trouble)
    case 'out_of_tune':
      return tuningSaid(scene, trouble)
    case 'tone_outside': {
      const [{ mine, fault, from }] = trouble.places
      const chord = chordSaid(scene, from)
      const held = `${toneSaid(scene, mine.note, from)}${chord === undefined ? '' : ` over ${chord}`}`
      const where = `${lastsSaid(fault.beats)} in ${placeSaid(scene, from)}`
      const has = 'which neither the chord nor the scale around it has'
      const does = mine.isStruck ? 'rings on' : 'holds'
      return `${named} ${does} ${held} ${where}, ${has}${more(trouble.places.length, 'such tone')}`
    }
    case 'unwritten_notes':
      return unwrittenSaid(scene, trouble)
    case 'gone_in_mono': {
      const lost = Math.round(trouble.lost ?? 0)
      return `${named} is ${lost} dB softer where left and right come out of one speaker${lost < GONE_FROM ? '' : ': on one it is gone'}`
    }
  }
}

/** A part that is so many dB softer than it was meant to be is lost among the others. One that is 10 dB softer is still heard. */
const GONE_FROM = 15

/** `, and in 3 more places`, where the first of them was told. */
const inMore = (count: number): string =>
  count > 1 ? `, and in ${counted(count - 1, 'more place')}` : ''
/** The same with the next of them by name. Who is told of one alone mends that one, and hears of the next a round later. */
const andIn = (scene: Scene, { places }: Pick<Trouble, 'places'>): string => {
  const others = places.slice(1).map(({ from }) => placeSaid(scene, from))
  return others.length === 0 ? '' : `${inMore(places.length)}: ${listedShort(others, NAMED)}`
}
/** So many places are named behind the first. */
const NAMED = 2
const more = (count: number, what: string): string =>
  count > 1 ? `, and ${counted(count - 1, `more ${what}`)}` : ''

/** Two tones that are heard together: `Eb4 beside D4, a half step apart, for 2 beats in A, bar 3, beat 1 (0:04)`. */
function besideSaid(scene: Scene, { mine, beside, fault, from }: Place, others: number): string {
  const [one, other] = [mine, beside].map((tone) => (tone ? toneSaid(scene, tone.note, from) : ''))
  const its = others > 1 && beside ? `the ${other} of ${quoted(beside.part)}` : other
  const apart = fault.kind === 'clash' ? `, ${apartSaid(fault.half ?? 1)} apart,` : ''
  return `${one} beside ${its}${apart} ${lastsSaid(fault.beats)} in ${placeSaid(scene, from)}`
}

/** Why two tones rub although they are of one chord. Where none is written nobody asked for that chord. */
function thoughSaid(scene: Scene, { fault: { because, half = 1 }, from }: Place): string {
  if (because !== 'low') return ''
  const though = scene.chordAt(from).isWritten ? ', though the chord has both' : ''
  return `${half > 12 ? '' : ': so low, two tones that near are mud'}${though}`
}

/** How many tones of a part are outside chord and scale beside those that rub. */
function outsideSaid({ places, outside = [] }: Trouble): string {
  const told = new Set(places.map(({ mine }) => mine))
  const alone = new Set(outside.map(({ mine }) => mine).filter((mine) => !told.has(mine))).size
  if (alone === 0) return ''
  return `, and ${alone} more of its tones ${alone === 1 ? 'is' : 'are'} outside chord and scale`
}

function clashSaid(scene: Scene, trouble: Trouble): string {
  const { part, places, beside } = trouble
  const [worst] = places
  const both = `${besideSaid(scene, worst, beside.length)}${thoughSaid(scene, worst)}${andIn(scene, trouble)}`
  return `${quoted(part)} rubs with ${listedShort(beside.map(quoted), 2)}: ${both}${outsideSaid(trouble)}`
}

function ringSaid(scene: Scene, { part, places }: Trouble): string {
  const [{ mine, beside, fault, from }] = places
  const chord = chordSaid(scene, from)
  const change = `over the change${chord === undefined ? '' : ` to ${chord}`} in ${placeSaid(scene, from)}`
  const [old, fresh] = [mine, beside].map((tone) => (tone ? toneSaid(scene, tone.note, from) : ''))
  const over = `${old} stands ${(fault.over ?? 0).toFixed(1)} dB over the ${fresh} of ${quoted(beside?.part ?? '')} ${AFTER} s after it`
  const again = places.length > 1 ? `, and so at ${counted(places.length - 1, 'more change')}` : ''
  return fault.isInRoom
    ? `what the room gives back of ${quoted(part)} rings on ${change}: ${over}${again}`
    : `${quoted(part)} rings on ${change}: its ${over}${again}`
}
/** So many seconds after the change the two are held against each other. */
const AFTER = OVER.looks * TONE_FRAME

function overtoneSaid(scene: Scene, { part, places, beside }: Trouble): string {
  const [{ mine, beside: other, fault, from }] = places
  const { partial = 1 } = fault
  const sounds = keySaid(scene, mine.note + PARTIAL[partial - 1], from)
  const tone = `the ${partial === 3 ? '3rd' : `${partial}th`} partial of its ${keySaid(scene, mine.note, from)}, ${sounds},`
  const held = other ? toneSaid(scene, other.note, from) : ''
  const where = `${lastsSaid(fault.beats)} in ${placeSaid(scene, from)}${inMore(places.length)}`
  return `a strong overtone of ${quoted(part)} rubs with ${listedShort(beside.map(quoted), 2)}: ${tone} beside ${held} ${where}`
}

function tuningSaid(scene: Scene, { part, places, beside, lean }: Trouble): string {
  const named = quoted(part)
  if (lean) {
    return `${named} is ${centsSaid(100 * lean.by)} of the others as a whole, by ${lean.tones} of its tones`
  }
  const [worst] = places
  const { from, fault } = worst
  if (fault.because !== 'this note') {
    return `${named} is out of tune with ${listedShort(beside.map(quoted), 2)}: ${besideSaid(scene, worst, beside.length)}${andIn(scene, { places })}`
  }
  const keyOf = (place: Place): number => Math.round(place.mine.note + (place.fault.by ?? 0))
  const same = places.filter((place) => keyOf(place) === keyOf(worst))
  const first = Math.min(...same.map((place) => place.from))
  const others = new Set(places.map(keyOf)).size
  const rest = `where the rest of it is in tune${more(others, 'such tone')}`
  return `${keySaid(scene, keyOf(worst), from)} in ${named} is ${centsSaid(-100 * (fault.by ?? 0))} each of the ${counted(same.length, 'time')} it comes, first in ${placeSaid(scene, first)}, ${rest}`
}

function unwrittenSaid(scene: Scene, { part, adds = [], at }: Trouble): string {
  const named = quoted(part)
  const [{ from }] = at
  // What is added to a key is a tone of the part as well, and none that was played.
  const example = scene.tones
    .filter((tone) => tone.part === part && !tone.heard.isAdded)
    .reduce<PlacedTone | undefined>(
      (best, tone) =>
        best && Math.abs(best.from - from) <= Math.abs(tone.from - from) ? best : tone,
      undefined,
    )
  const moved = adds.find(({ what }) => what === 'moved')
  const key = example?.heard.key ?? example?.note ?? 0
  if (moved) {
    const by = `${counted(Math.abs(Math.round(moved.by)), 'half step')} ${moved.by < 0 ? 'under' : 'over'}`
    const heard = keySaid(scene, key, from)
    return `${named} sounds ${by} its keys: ${heard} where ${keySaid(scene, key - moved.by, from)} is written`
  }
  const [{ by, beside }] = adds
  const step = `${counted(Math.abs(Math.round(by)), 'half step')} ${by < 0 ? 'under' : 'over'} each`
  const loud = `${Math.abs(beside).toFixed(1)} dB ${beside < 0 ? 'softer' : 'louder'}`
  const both = `${keySaid(scene, key + by, from)} ${by < 0 ? 'under' : 'over'} ${keySaid(scene, key, from)}`
  return `${named} sounds a second note with its keys, ${step} and ${loud}: ${both}`
}

// --- What is meant --------------------------------------------------------------------

/** Why two close tones are likely meant. What only rings on, and what is no key but an overtone or a bell, is not told of. */
const REASONS: Partial<Readonly<Record<Meant, string>>> = {
  chord: 'as the chord has both',
  colour: 'as one of them is a colour of the chord, such as its ninth',
  'major seventh': 'as a chord with a major seventh has them',
  pedal: 'as one of them is held through the chords',
  passing: 'where one of them passes on to the next note',
  'leads on': 'where one of them leads to the next note',
  blue: 'as a blue note',
  suspended: 'where one of them falls to a note of the chord',
  'by itself': 'as one of them plays notes of its own',
  doubled: 'as one part has both in a chord of its own',
}
/** Close tones are worth a look from so much on, in beats that count as those of a fault do. */
const PLAIN = 2

/** Two tones that are close, with why they are likely meant. */
interface Close extends Place {
  readonly beside: PlacedTone
  readonly reason: string
}

/** Which two notes of which parts are close, in whichever octave. */
const pairOf = ({ mine, beside }: Close): string =>
  [mine, beside]
    .map(({ part, pitchClass }) => `${pitchClass} ${part}`)
    .sort()
    .join(' ')

/** Every two close tones that have such a reason. */
const closeIn = (scene: Scene, faults: readonly Fault[]): Close[] =>
  faults.flatMap((fault): Close[] => {
    const { one: mine, other: beside, meant, from, to } = fault
    const reason = meant && REASONS[meant]
    if (!beside || reason === undefined) return []
    return [{ fault, mine, beside, reason, weight: badOf(scene, fault), from, to }]
  })

/** Those that are plain enough to be asked about, with the same two notes wherever else they come. */
function plainIn(all: readonly Close[]): Close[] {
  const plain = new Set(all.filter(({ weight }) => weight >= PLAIN).map(pairOf))
  return all.filter((each) => plain.has(pairOf(each)))
}

/** The one line on what only sounds as if it were wrong: the plainest place of it, and how many more there are. */
function meantOf(scene: Scene, close: readonly Close[]): Found<Remark>[] {
  if (close.length === 0) return []
  const all = worstFirst(scene, close)
  const [{ mine, beside, reason, from, fault }] = all
  const { half = 1, beats } = fault
  const [first, second] = [mine, beside].map(
    (tone) => `${toneSaid(scene, tone.note, from)} of ${quoted(tone.part)}`,
  )
  const where = `${lastsSaid(beats)} in ${placeSaid(scene, from)}${inMore(all.length)}`
  const said = `close tones that are likely meant: ${first} beside ${second}, ${apartSaid(half)} apart, ${reason}, ${where}`
  const partsOf = (some: readonly Close[]): string[] => [
    ...new Set(some.flatMap((each) => [each.mine.part, each.beside.part])),
  ]
  const parts = partsOf(all)
  return [
    {
      its: { code: 'close_tones', said, parts },
      where: all.map((each) => ({
        ...spotOf(scene, each, each.weight),
        ...notesAt(scene, each),
        ...(parts.length > 2 && { parts: partsOf([each]) }),
      })),
    },
  ]
}
