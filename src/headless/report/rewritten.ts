// What the parts of two versions of a piece play, section by section. It is read
// from both documents as a piece is, so the same notes in another spelling are
// the same. What plays them is not at hand: of a sound that does not come with
// the package nothing is known here but its name, so what is written for one is
// read for a recording that stands in its place.

import { type JsonObject, sameJson } from '../../core/json'
import { type LoopFacts } from '../../library/fit'
import { FieldReader } from '../fields'
import { type BeatNote, follow, type Phrase, readPhrase, readPitch } from '../music'
import { plainName } from '../names'
import { drumCalled, STOCK_DRUMS } from '../piece/drums'
import { type Line, MIX, type PartSound, type Section } from '../piece/format'
import { readPlay } from '../piece/plays'
import { readKeyAt, readMeter, readSections, rowsIn } from '../piece/sections'
import { bankSound, STOCK_DEVICES } from '../piece/sounds'
import { partIn, sectionIn } from './document'
import { mapIn } from './heard'
import { rounded } from './say'

/** Both are read at one beat a second: that a piece is slower or faster is told by itself. */
const TEMPO = [60, 60] as const
/** What stands for a loop. It holds a whole number of beats at each speed that one is run at. */
const LOOP: LoopFacts = { seconds: 64, hits: false }
/** And for any other recording, in seconds: there is none that a piece of it goes past the end of. */
const LONG = 1e6
/** The drums of a kit that is not known have numbers that are no note's. */
const FIRST_DRUM = 128
/** Digits behind the point. */
const DIGITS = 3
/** A third of a beat is written with many digits or with two. What lies this near to a twelfth of a beat, in beats, is meant for it. */
const NEAR = 0.007

/**
 * How a part plays in a section beside how it did: something else, the same but
 * harder or softer, the same but for what makes nothing of it another note, or
 * the same in every way. It `rests` where it plays nothing in either.
 */
export type Played = 'others' | 'strengths' | 'spans' | 'same' | 'rests'

/** Something that is played, from what tells most to what tells least: what and when, how hard, and what a hand makes of it. */
type Stroke = readonly [what: string, hard: string, span: string]

/** What one version has in it to be played. */
interface Score {
  readonly seed: number
  readonly motifs: ReadonlyMap<string, Phrase>
  /** The bars, the key and the chords of each section. */
  readonly sections: ReadonlyMap<string, Section>
  /** What each part plays there, as it is written. */
  readonly plays: ReadonlyMap<string, JsonObject>
}

/** How each of these parts plays in each of these sections, and the motifs that either of the two has in them. */
export function playedApart(
  documents: readonly [before: JsonObject, after: JsonObject],
  parts: readonly string[],
  sections: readonly string[],
): {
  readonly played: ReadonlyMap<string, ReadonlyMap<string, Played>>
  readonly motifs: ReadonlySet<string>
} {
  const scores = documents.map((document) => scoreOf(document, sections))
  const motifs = new Set<string>()
  const played = parts.map((part) => {
    const sounds = soundsFor(part, documents, scores)
    const its = sections.map(
      (section) => [section, howPlayed(part, section, scores, sounds, motifs)] as const,
    )
    return [part, new Map(its)] as const
  })
  return { played: new Map(played), motifs }
}

/** How a part plays in a section, by the first of the sounds that both versions can be read for. */
function howPlayed(
  part: string,
  section: string,
  scores: readonly Score[],
  sounds: readonly PartSound[],
  motifs: Set<string>,
): Played {
  for (const sound of sounds) {
    const [was, is] = scores.map((score) => playedOn(sound, part, section, score, motifs))
    if (!was || !is) continue
    if (was.length + is.length === 0) return 'rests'
    /** Whether they are the same by so many of the things that tell one stroke from another. */
    const areAlike = (by: number): boolean => {
      const [had, has] = [was, is].map((all) => all.map((each) => each.slice(0, by).join(' ')))
      return had.sort().join('\n') === has.sort().join('\n')
    }
    if (!areAlike(1)) return 'others'
    if (!areAlike(2)) return 'strengths'
    return areAlike(3) ? 'same' : 'spans'
  }
  const [was, is] = scores.map(({ plays }) => plays.get(section)?.[part])
  return sameJson(was, is) ? 'same' : 'others'
}

/** All that a part plays in a section, as it is read for a sound. Undefined where it is nothing for such a one. */
function playedOn(
  sound: PartSound,
  part: string,
  name: string,
  { seed, motifs, sections, plays }: Score,
  playedMotifs: Set<string>,
): Stroke[] | undefined {
  const written = plays.get(name)?.[part]
  if (written === undefined) return []
  const section = sections.get(name)
  if (!section) return undefined
  const { key, chords } = section
  const its = { sound, shape: section, tempo: TEMPO, key, chords, motifs, playedMotifs }
  const reader = new FieldReader()
  const lines = readPlay(written, '', its, reader)
  if (reader.stopped) return undefined
  return lines.flatMap((line) => {
    if (line.kind !== 'follow') return strokesOf(line)
    const place = [part, name, 1]
    const { notes } = follow(chords, { ...line.options, seed, place, shape: section })
    return notes.map((note) => strokeOf(note))
  })
}

function strokesOf(line: Exclude<Line, { kind: 'follow' }>): Stroke[] {
  switch (line.kind) {
    case 'notes':
      return line.notes.map((note) => strokeOf(note, line.ring))
    case 'hold':
      return line.notes.map((note) => [said('hold', note), '', ''])
    case 'cut':
      return line.pieces.map(({ beat, beats, velocity, from, to }) => [
        said('cut', meant(beat), meant(beats), from, to, line.speed, line.semitones),
        said(velocity),
        '',
      ])
  }
}

/** One that rings out takes no notice of how long it is written. */
const strokeOf = (
  { beat, beats, note, velocity, given, stroke }: BeatNote,
  rings = false,
): Stroke => [
  said('note', note, meant(beat), rings ? 'rings' : meant(beats)),
  said(velocity),
  said(meant(given), stroke),
]

/** So many beats, or the twelfths of one that they stand for. */
function meant(beats?: number): number | undefined {
  if (beats === undefined) return undefined
  const twelfths = Math.round(beats * 12) / 12
  return Math.abs(beats - twelfths) < NEAR ? twelfths : beats
}

const said = (...all: readonly (string | number | undefined)[]): string =>
  all.map((each) => (typeof each === 'number' ? rounded(each, DIGITS) : each)).join(' ')

/** What is read for a part: what plays it, where that comes with the package, and what stands for all else. */
function soundsFor(
  part: string,
  documents: readonly JsonObject[],
  scores: readonly Score[],
): PartSound[] {
  const own = new Set(documents.map((document) => partIn(document, part).sound))
  const rows = scores
    .flatMap(({ plays }) => [...plays.values()].flatMap((play) => rowsIn(play[part])))
    .flatMap(([row]) => (readPitch(row) === undefined ? [row] : []))
  return [
    ...[...own].flatMap((id) => (typeof id === 'string' ? (bankSound(id) ?? []) : [])),
    ...[standIn(rows), standIn(rows, LOOP)],
  ]
}

/** A recording that is played by notes, by steps and in pieces: a kit, where `rows` names drums. */
function standIn(rows: readonly string[], loop?: LoopFacts): PartSound {
  const meant = rows.map((row) => drumCalled(row, STOCK_DRUMS) ?? plainName(row))
  const drums = rows.map((row, n) => [row, FIRST_DRUM + meant.indexOf(meant[n])] as const)
  return {
    ...{ id: '', name: '', role: 'effect' },
    ...(rows.length > 0 && { drums: Object.fromEntries(drums) }),
    plays: {
      ...{ kind: 'recording', note: null, takes: () => Promise.resolve([]) },
      ...{ seconds: LONG, loop },
    },
  }
}

/** What a section says of its parts, and of what it is like once it has all that it takes over. */
const OF_ITS_PARTS = ['like', 'play', 'moves', 'pedal']

function scoreOf(document: JsonObject, sections: readonly string[]): Score {
  // Both could be made, so nothing is told here of what is wrong in one.
  const reader = new FieldReader()
  const meter = readMeter(document.meter, '', reader) ?? { beatsPerBar: 4, countedIn: 4 }
  const own = sections.map((name) => [name, sectionIn(document, name)] as const)
  const bare = own.map(([name, section]) => {
    const fields = Object.entries(section).filter(([field]) => !OF_ITS_PARTS.includes(field))
    return [name, Object.fromEntries(fields)] as const
  })
  const motifs = Object.entries(mapIn(document, 'motifs')).flatMap(([name, notes]) =>
    typeof notes === 'string' ? [[name, readPhrase(notes, meter.beatsPerBar).value] as const] : [],
  )
  return {
    seed: Number(document.seed),
    motifs: new Map(motifs),
    plays: new Map(own.map(([name, section]) => [name, mapIn(section, 'play')])),
    sections: readSections(
      Object.fromEntries(bare),
      {
        ...{ sounds: new Map(), feels: new Map(), unread: new Set(), unreadPlaces: new Set() },
        ...{ motifs: new Map(), unreadMotifs: new Set(), playedMotifs: new Set() },
        movables: [{ name: MIX, pans: false, devices: [] }],
        ...{ known: STOCK_DEVICES, tempo: TEMPO[0], meter },
        key: readKeyAt(document.key, '', reader),
      },
      reader,
    ),
  }
}
