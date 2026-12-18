// The keys that recordings of notes belong on where nobody said them. What is
// heard in one comes first, in the octave that the library has it in: which one
// of two it is can be hard to hear, and a name or a file can tell it. Names count
// octaves in more than one way, and those that can be heard tell in which.

import { noteName } from '../entry'
import { short } from '../formats/sentences'
import { type Fact } from '../types'
import { quoted } from '../words'
import { ANOTHER_NOTE, centsOver, type Measured, type MeasuredKey, SURE } from './even'
import { octavesInWords, octavesOff } from './octaves'
import { recordingIn } from './own'
import { inWords, theseAre } from './sentences'

/** A recording of a note, with what else there is to tell which one. */
export type Noted = Measured & {
  /** The note that the library has for it, where it has one for as much of it as is played. */
  readonly known?: Fact<number>
  /** The one that its name says, in the octaves that the name counts. */
  readonly called?: number
}

/** So many that are heard as another note than they are called are told by their names, and so many whose note nobody can tell. */
const NAMED = 3
/** A note that is heard as surely as this is worth a try, though nobody can be sure of it. */
const PERHAPS = 0.3
/** Which of two octaves it is can be hard to hear, but not more than two of them: a note that was heard so far off is another, in half steps. */
const OCTAVES_OFF = 25
/** What stands for a key that nobody knows, in what is to be sent. It is none, so it is told what a key is where it is sent as it stands. */
const ITS_KEY = '<its key>'

/** Who else than an ear says a note. */
const SAYS: Readonly<Record<Fact<number>['from'], string>> = {
  person: 'as a person said',
  model: 'as a model said',
  file: 'as its file has it',
  name: 'as its name has it',
  sound: 'as it was heard before',
}

/** The recordings by the keys they are heard on, and what there is to say of those that are not clear. */
export function keysHeard(takes: readonly Noted[]): {
  readonly keys: readonly MeasuredKey[]
  readonly right: readonly string[]
  readonly weak: readonly string[]
} {
  const by = octavesOff(
    takes.flatMap(({ called, stroke }) =>
      called === undefined ? [] : [{ note: called, heard: stroke?.note }],
    ),
  )?.by
  const keys = new Map<number, Measured[]>()
  const others: string[] = []
  const unknown: Measured[] = []
  const moved: Measured[] = []
  for (const { known, called: named, ...one } of takes) {
    const { key, said } = keyOf(one, inItsOctave(known, named, by)) ?? {}
    const called = quoted(short(one.take.name))
    if (key === undefined) unknown.push(one)
    else keys.set(key, [...(keys.get(key) ?? []), one])
    if (said !== undefined) others.push(`${called} ${said}`)
    if (by !== undefined && named !== undefined && key === named + by) moved.push(one)
  }
  const more = others.length - NAMED
  return {
    keys: [...keys].map(([key, those]) => ({ key, takes: those })),
    right: by === undefined || by === 0 ? [] : movedBy(by, moved, [...keys.values()].flat()),
    weak: [
      ...others.slice(0, NAMED).map((each) => `${each}.`),
      ...(more === 1
        ? ['1 more is on the key it was heard as, and not on the one it is called.']
        : []),
      ...(more > 1
        ? [`${more} more are on the keys they were heard as, and not on those they are called.`]
        : []),
      ...(unknown.length === 0 ? [] : [leftOut(unknown)]),
    ],
  }
}

/** What there is to say of those whose note nobody can tell: what each may be, and how it is taken in all the same. */
function leftOut(those: readonly Measured[]): string {
  const may: string[] = []
  const notes = new Map<string, unknown[]>()
  for (const one of those.slice(0, NAMED)) {
    const { value = NaN, sure = 0 } = one.stroke?.note ?? {}
    const key = sure >= PERHAPS ? noteName(Math.round(value)) : undefined
    if (key !== undefined) may.push(`${quoted(short(one.take.name))} may be ${key}`)
    const on = key ?? ITS_KEY
    notes.set(on, [...(notes.get(on) ?? []), asSent(one)])
  }
  const names = inWords(those.map(({ take }) => quoted(short(take.name))))
  const [are, its] =
    those.length === 1 ? ['it is', 'its key takes it'] : ['they are', 'their keys takes them']
  const heard = may.length === 0 ? '' : ` ${inWords(may)}, in that octave or another.`
  const sent = Object.fromEntries(
    [...notes].map(([key, all]) => [key, all.length === 1 ? all[0] : all]),
  )
  return `No sure note was heard in ${names}, so ${are} left out.${heard} "notes" with ${its} in: ${JSON.stringify(sent)}.`
}

/** A recording as a call has it: by its name, or as the part of it that was asked for. */
function asSent({ take: { name, from, to }, sampleRate = 48_000 }: Measured): unknown {
  if (from === undefined && to === undefined) return name
  const seconds = (at: number): number => Math.round((100 * at) / sampleRate) / 100
  return {
    sound: recordingIn(name),
    ...(from !== undefined && { from: seconds(from) }),
    ...(to !== undefined && { to: seconds(to) }),
  }
}

/** What there is to say where names count octaves another way: some can lie elsewhere all the same. */
function movedBy(by: number, those: readonly Measured[], all: readonly Measured[]): string[] {
  if (those.length === 0) return []
  const which = those.length === all.length ? 'each recording is' : theseAre(those, all)
  const names = those.length === all.length || those.length === 1 ? 'its name' : 'their names'
  return [
    `By what is heard, the names count octaves another way, so ${which} on the key ${octavesInWords(by)} the one in ${names}.`,
  ]
}

/**
 * What the library has for a note, where it is to be believed. What it is not
 * sure of itself tells nothing: one that was heard before, and one that a file
 * has where its name says another, as some programs leave one and the same in
 * every file of a set.
 */
const believedOf = (known: Fact<number> | undefined): Fact<number> | undefined =>
  known && (known.from === 'name' || known.sure >= SURE) ? known : undefined

/** The note that a recording is said to be before anything is heard in it, in one octave or another. */
export const saidOf = ({ known, called }: Pick<Noted, 'known' | 'called'>): number | undefined =>
  believedOf(known)?.value ?? called

/**
 * What is known of a note beside what is heard in it now, with the one in a name
 * in the octave that is meant by it. Where a file has the letter of its name, its
 * octave is no better told than that of the name.
 */
function inItsOctave(
  known: Fact<number> | undefined,
  called: number | undefined,
  by: number | undefined,
): Fact<number> | undefined {
  const believed = believedOf(known)
  if (called === undefined || by === undefined) return believed
  const isByName =
    believed === undefined ||
    believed.from === 'name' ||
    (believed.from === 'file' && (believed.value - called) % 12 === 0)
  return isByName ? { value: called + by, from: 'name', sure: SURE } : believed
}

/** The key of a recording, with what is to be said of it where another one was told as well. */
function keyOf(
  { stroke }: Measured,
  known: Fact<number> | undefined,
): { readonly key: number; readonly said?: string } | undefined {
  const heard = stroke?.note && stroke.note.sure >= SURE ? stroke.note.value : undefined
  const named = known && Math.round(known.value)
  // What somebody said of a recording is so, whatever is heard in it.
  const isSaid = known?.from === 'person' || known?.from === 'model'
  const isFarOff =
    known?.from === 'sound' && heard !== undefined && Math.abs(heard - known.value) > OCTAVES_OFF
  const isKnown = named !== undefined && !isFarOff && isNear(heard ?? NaN, named)
  if (heard === undefined || isSaid || isKnown) {
    return named === undefined ? undefined : { key: named }
  }
  const key = Math.round(heard)
  return known && named !== undefined
    ? {
        key,
        said: `is on ${noteName(key)}, as it was heard, and not on ${noteName(named)}, ${SAYS[known.from]}`,
      }
    : { key }
}

const isNear = (note: number, key: number): boolean =>
  Math.abs(centsOver(note, key)) <= ANOTHER_NOTE
