// A wrong note of a motif. That is written once and played in several places,
// and where it is right in one of them it has to stay as it is: with another
// note in it, it would be wrong there. So its notes are written out where they
// are wrong, with the other note in them.

import { type JsonValue } from '../../core/json'
import { isMap } from '../fields'
import { type BarShape, type BeatNote, readNotes, readPhrase, readPitch } from '../music'
import { type PlacedSection } from '../piece/timeline'
import { quoted } from '../say'
import { type Mend, type Mending, playing, saidOf } from './harmony-recut'
import { mapIn } from './heard'
import { listedShort } from './say'

/** A note that is wrong where a section plays it. */
export interface WrongNote {
  readonly place: PlacedSection
  /** Its beat in that section, from 0. */
  readonly beat: number
  readonly note: number
  /** The name of the note that is to stand there: none where it is to be shorter, or gone. */
  readonly to?: string
}

/** One line of a part that plays a motif in a section, and which one of its lines there it is. */
interface Player {
  readonly part: string
  readonly place: PlacedSection
  readonly value: JsonValue
  readonly index: number
  readonly motif: string
  /** The motif as it is written, from the start of the section on: not moved, turned or put anywhere. */
  readonly isPlain: boolean
}

/** The motifs of a piece, each as the text that it is written in. */
type Motifs = ReadonlyMap<string, string>

const NEAR = 1e-3
/** The name of a note in a text. */
const NOTE = /[a-g][#♯b♭x]{0,2}-?\d+/gi

const linesIn = (value: JsonValue): readonly JsonValue[] => (Array.isArray(value) ? value : [value])
const isIn = (player: Player, { place }: WrongNote): boolean =>
  player.place.section.name === place.section.name

/** Everything that plays a motif, once for each section. */
function playersIn(mending: Mending, motifs: Motifs): Player[] {
  return mending.piece.parts.flatMap(({ name: part }) =>
    saidOf(mending, part).flatMap(({ value, places }) => {
      const each = new Map(places.map((place) => [place.section.name, place]))
      return [...each.values()].flatMap((place) =>
        linesIn(value).flatMap((line, index): Player[] => {
          const motif = isMap(line) ? line.motif : line
          if (typeof motif !== 'string' || !motifs.has(motif)) return []
          const isPlain = !isMap(line) || Object.keys(line).length === 1
          return [{ part, place, value, index, motif, isPlain }]
        }),
      )
    }),
  )
}

const isAt = ({ beat, note }: WrongNote, each: BeatNote): boolean =>
  each.note === note && Math.abs(each.beat - beat) < NEAR

/** The notes of a motif as they are written in a line of a section. A line that is shorter than its section would begin again. */
function asLine(text: string, { bars, beatsPerBar }: BarShape): string | undefined {
  const left = bars * beatsPerBar - readPhrase(text, beatsPerBar).value.beats
  if (left < 0) return undefined
  if (left === 0) return text
  return text.includes('|')
    ? `${text}${` | r:${beatsPerBar}`.repeat(left / beatsPerBar)}`
    : `${text} r:${left}`
}

/** A line with another note in the place of a wrong one, and all else of it as it was. Nothing where it cannot be written so. */
function withAnother(text: string, shape: BarShape, wrong: WrongNote): string | undefined {
  const { to = '' } = wrong
  const [was, right] = [readNotes(text, shape).value, readPitch(to)]
  if (right === undefined || !was.some((each) => isAt(wrong, each))) return undefined
  return [...text.matchAll(NOTE)]
    .filter(([name]) => readPitch(name) === wrong.note)
    .map(({ 0: name, index }) => `${text.slice(0, index)}${to}${text.slice(index + name.length)}`)
    .find((next) => {
      const is = readNotes(next, shape).value
      return (
        is.length === was.length &&
        is.every(
          ({ beat, beats, note }, i) =>
            beat === was[i].beat &&
            beats === was[i].beats &&
            note === (isAt(wrong, was[i]) ? right : was[i].note),
        )
      )
    })
}

/** What a part is to play in each section in which it is wrong, written out. Nothing where one of the notes cannot be told in it. */
function writtenOut(
  motifs: Motifs,
  wrong: readonly (readonly [WrongNote, Player])[],
): (readonly [string, JsonValue])[] | undefined {
  const plays = new Map<string, JsonValue>()
  for (const [each, { place, value, index, motif, isPlain }] of wrong) {
    const { name, bars, beatsPerBar } = place.section
    const shape = { bars, beatsPerBar }
    const is = plays.get(name) ?? value
    const line = linesIn(is)[index]
    const text = line === linesIn(value)[index] ? motifs.get(motif) : line
    const own = isPlain && typeof text === 'string' ? asLine(text, shape) : undefined
    const next = own === undefined ? undefined : withAnother(own, shape, each)
    if (next === undefined) return undefined
    plays.set(name, Array.isArray(is) ? is.map((one, i) => (i === index ? next : one)) : next)
  }
  return [...plays]
}

/** That a motif stays as it is and its notes are written out where they are wrong. Nothing where no other place plays it, or where it is wrong in all of them. */
export function motifKept(
  mending: Mending,
  part: string,
  wrong: readonly WrongNote[],
): Mend | undefined {
  const motifs: Motifs = new Map(
    Object.entries(mapIn(mending.document, 'motifs')).flatMap(([name, text]) =>
      typeof text === 'string' ? [[name, text] as const] : [],
    ),
  )
  const players = playersIn(mending, motifs)
  const held = wrong.flatMap((each) => {
    const its = players.filter((player) => player.part === part && isIn(player, each))
    const holds = ({ motif, isPlain, place }: Player): boolean =>
      isPlain &&
      readPhrase(motifs.get(motif) ?? '', place.section.beatsPerBar).value.notes.some((note) =>
        isAt(each, note),
      )
    const by = its.find(holds) ?? its.find(({ isPlain }) => !isPlain)
    return by ? [[each, by] as const] : []
  })
  const said = [...new Set(held.map(([, { motif }]) => motif))].flatMap((motif) => {
    const isWrong = (player: Player): boolean =>
      player.part === part && held.some(([each, by]) => by.motif === motif && isIn(player, each))
    const right = players.filter((player) => player.motif === motif && !isWrong(player))
    if (right.length === 0) return []
    const there = new Set(
      held.flatMap(([, by]) => (by.motif === motif ? [by.place.section.name] : [])),
    )
    const others = right.map((each) =>
      there.has(each.place.section.name) ? quoted(each.part) : each.place.section.name,
    )
    const who = [...new Set(others)]
    return [
      `leave the motif ${quoted(motif)} as it is, since ${listedShort(who)} ${who.length === 1 ? 'plays' : 'play'} it as well, and write its notes out in ${listedShort([...there])}`,
    ]
  })
  if (said.length === 0) return undefined
  const plays = held.length === wrong.length ? writtenOut(motifs, held) : undefined
  return { ...(plays && { try: playing(part, plays) }), how: said.join('; ') }
}
