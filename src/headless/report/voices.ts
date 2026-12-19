// Which parts are one voice to an ear. A flute that plays the tune of the
// violins an octave higher melts into it, and three microphones before one
// kit hear one kit. Nobody listens for one of them alone, so whether such a
// part is heard is asked of all of them together.

import { type PlayedPart } from '../piece/perform'
import { groupOf, type Role } from '../piece/roles'
import { type PlacedSection } from '../piece/timeline'
import { isPiece } from './notes'

/** Strokes this near to each other are one, in beats: they are compared as they are written. */
const TOGETHER = 0.1
/** A part goes along with another when it does so in this much of what it strikes. */
const MOSTLY = 0.8
/** Pitches further apart than this do not melt into each other, in half steps. */
const NEAR = 24

/** Of these two every recording is a layer of one drum. Hats, and what is struck beside the beat, are of many kinds. */
const LAYERED: ReadonlySet<Role> = new Set(['kick', 'snare'])

/** What a part strikes at one moment: drums by their names, or the pitch on top, which is what is followed. */
interface Stroke {
  readonly beat: number
  readonly what: readonly string[] | number
}

/** The parts that sound in a section beside each other, each by its number. */
export interface Voices {
  /** A part with all that go along with it, itself among them. */
  of(part: number): readonly number[]
  /** How many there are, counting parts that go along with another as one with it. */
  readonly count: number
}

export function voicesIn(parts: readonly PlayedPart[], place: PlacedSection): Voices {
  const strokes = parts.map((part) => strokesIn(part, place))
  const goes = strokes.map((mine) => strokes.map((its) => goesAlong(mine, its)))
  const isOne = (one: number, other: number): boolean => goes[one][other] || goes[other][one]
  const sounding = parts.flatMap(({ notes, held }, index) => {
    const others = [...held, ...notes.filter(isPiece)]
    const sounds = others.some(({ atSec, durSec }) => isIn(atSec, durSec, place))
    return strokes[index].length > 0 || sounds ? [index] : []
  })
  // The ones that strike most come first: what goes along with one of them is no voice of its own.
  const busiest = [...sounding].sort((one, other) => strokes[other].length - strokes[one].length)
  const own: number[] = []
  for (const index of busiest) {
    if (!own.some((other) => isOne(index, other))) own.push(index)
  }
  return {
    // One that strikes nothing here can still sound: a note from before goes on.
    of: (part) =>
      parts.flatMap((_, other) => (other === part || isOne(part, other) ? [other] : [])),
    count: own.length,
  }
}

const isIn = (atSec: number, durSec: number, { startSec, endSec }: PlacedSection): boolean =>
  atSec < endSec && atSec + durSec > startSec

/**
 * What a recording is that is struck and played at no pitch: a drum, or a sound
 * of which nobody knows a note. The note that it is started by says nothing.
 */
function struckAs({ role, sound: { id, plays } }: PlayedPart['part']): string | undefined {
  if (plays.kind !== 'recording') return undefined
  if (plays.note !== null && groupOf(role) !== 'drums') return undefined
  return LAYERED.has(role) ? role : id
}

function strokesIn({ part, notes }: PlayedPart, place: PlacedSection): Stroke[] {
  const { sound } = part
  const at = new Map<number, number[]>()
  for (const each of notes) {
    const { beat, note } = each
    if (isPiece(each) || beat < place.beat || beat >= place.beat + place.beats) continue
    at.set(beat, [...(at.get(beat) ?? []), note])
  }
  const own = struckAs(part)
  const named = new Map(Object.entries(sound.drums ?? {}).map(([name, note]) => [note, name]))
  return [...at]
    .sort(([one], [other]) => one - other)
    .map(([beat, struck]) => ({
      beat,
      what: own
        ? [own]
        : sound.drums
          ? struck.map((note) => kindOf(named.get(note) ?? String(note)))
          : Math.max(...struck),
    }))
}

/** A drum by what it is: `snare 2` is a snare, as another kit has it. */
const kindOf = (drum: string): string => drum.replace(/ \d+$/, '')

/** Whether two strokes are the same drum, or the same note in octaves. */
function isAlike(mine: Stroke['what'], its: Stroke['what']): boolean {
  if (typeof mine === 'number') {
    return typeof its === 'number' && (mine - its) % 12 === 0 && Math.abs(mine - its) <= NEAR
  }
  return typeof its !== 'number' && mine.some((drum) => its.includes(drum))
}

/** Whether most of what a part strikes is struck by another at the same time. */
function goesAlong(mine: readonly Stroke[], its: readonly Stroke[]): boolean {
  if (mine.length === 0 || its.length === 0 || mine === its) return false
  let at = 0
  let shared = 0
  for (const { beat, what } of mine) {
    while (at < its.length && its[at].beat < beat - TOGETHER) at += 1
    for (let n = at; n < its.length && its[n].beat <= beat + TOGETHER; n += 1) {
      if (!isAlike(what, its[n].what)) continue
      shared += 1
      break
    }
  }
  return shared >= mine.length * MOSTLY
}
