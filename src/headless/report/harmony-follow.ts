// What a part that follows the chords is to do where its notes rub. None of
// them is written: it lays each chord out as near to the one before as its
// range allows. With a note less, or in another range, it goes another way
// through the same chords, and the smallest such change is looked for in which
// no two notes rub.

import { type JsonObject, type JsonValue } from '../../core/json'
import { timelineOf } from '../piece/clock'
import { areMud, areMudInHand } from '../music/rubs'
import { type Line, type Piece, type PiecePart } from '../piece/format'
import { perform } from '../piece/perform'
import { type Place } from './harmony-groups'
import { goingRound, soundingIn } from './harmony-parts'
import { MUD } from './harmony-reasons'
import { type Mend, type Mending, saidOf } from './harmony-recut'
import { keySaid, type Stretch } from './harmony-said'
import { type PlacedTone, type Scene } from './harmony-scene'
import { mapIn } from './heard'
import { TONE_FRAME } from './tones'
import { around, dbOf, powerOf } from './tones-figures'
import { dampedAt } from './tones-given'

const STYLES = ['chords', 'strum', 'arp', 'bass']

/** How a part follows the chords by what a section says it plays: nothing where it does not. */
export function followed(value: JsonValue): string | undefined {
  const { follow = value } = mapIn({ value }, 'value')
  return typeof follow === 'string' && STYLES.includes(follow) ? follow : undefined
}

/** Another way to follow the chords: in so many notes less, or with the range so many half steps higher. */
interface Way {
  readonly fewer: number
  readonly by: number
}
/** Those that are tried, the smallest change first. With a note less a part stays where it is in the mix. */
const WAYS: readonly Way[] = [
  ...[1, 2].map((fewer) => ({ fewer, by: 0 })),
  ...Array.from({ length: 12 }, (_, i) => [i + 1, -i - 1]).flatMap((both) =>
    both.map((by) => ({ fewer: 0, by })),
  ),
]
/** How many notes of a chord are played where nothing is said, and the fewest that are left of one. */
const VOICES = { usual: 4, fewest: 3 } as const

type Follow = Extract<Line, { kind: 'follow' }>
type Laid = Pick<Follow['options'], 'low' | 'high'> & { readonly voices: number }

/** What is to be said of a line for that. Nothing where its sound has no room for it, or the chord too few notes. */
function laidBy(
  { options }: Follow,
  { sound: { range = [0, 127] } }: PiecePart,
  way: Way,
): Laid | undefined {
  const voices = (options.voices ?? VOICES.usual) - way.fewer
  const [low, high] = [options.low + way.by, options.high + way.by]
  const isOut = low < range[0] || high > range[1] || (way.fewer > 0 && voices < VOICES.fewest)
  return isOut ? undefined : { low, high, voices }
}

const isFollow = (line: Line): line is Follow => line.kind === 'follow'
/** Whether a line lays the chords out by itself. A bass plays what they stand on. */
export const laysChordsOut = (line: Line): boolean =>
  isFollow(line) && line.options.style !== 'bass'

/** Lets a part that follows the chords do so in another way, where it rubs in one of these places. */
export function laidOutAnew(mending: Mending, part: PiecePart, places: readonly Place[]): Mend {
  const said = saidOf(mending, part.name).filter(({ places: played }) =>
    played.some(({ startSec, endSec }) =>
      places.some(({ from }) => {
        const sec = from * TONE_FRAME
        return sec >= startSec - 0.02 && sec < endSec
      }),
    ),
  )
  const sections = new Set(said.flatMap(({ places: played }) => played.map((x) => x.section.name)))
  const others = mending.scene.tones
    .filter((tone) => tone.part !== part.name && !tone.isStruck)
    .map((tone): Sounding => ({
      ...{ note: tone.note, from: tone.from * TONE_FRAME, to: tone.to * TONE_FRAME },
      loud: loudnessOf(tone),
    }))
  const heardOf = hearing(mending.scene, part)
  // Where a note of a bass that walks rubs in any other way than by how low it lies, its line is to go elsewhere.
  const isLow = places.every(({ mine, beside }) => beside && areMud(mine.note, beside.note))
  const way = WAYS.find(
    (each) => isLow && isClear(playedBy(mending.piece, part, sections, each), heardOf, others),
  )
  const all = said.flatMap(({ section, value, places: [{ section: played }] }) => {
    const line = played.lines.get(part.name)?.find(isFollow)
    const laid = line && way && laidBy(line, part, way)
    return laid ? [{ section, value, laid }] : []
  })
  if (!way || all.length === 0) return { how: 'It follows the chords: write out its notes there' }
  const rangeOf = ({ low, high }: Laid): string[] =>
    [low, high].map((end) => keySaid(mending.scene, end, places[0].from))
  const plays = all.flatMap(({ section, value, laid }) => {
    const change: JsonObject = way.fewer > 0 ? { voices: laid.voices } : { range: rangeOf(laid) }
    if (followed(value) === undefined) return []
    const play = typeof value === 'string' ? { follow: value, ...change } : change
    return [[section, { play: { [part.name]: play } }] as const]
  })
  const [{ laid }] = all
  const how = way.fewer > 0 ? `${laid.voices} notes of each` : `from ${rangeOf(laid).join(' to ')}`
  return {
    ...(plays.length === said.length && { try: { sections: Object.fromEntries(plays) } }),
    how: `It follows the chords: let it play ${how}, and it lays them out without that, or write out its notes`,
  }
}

/** A note from one second to another, and when it was struck: before the start of a piece that goes round, for one that rings over its end. */
interface Lasting {
  readonly note: number
  readonly from: number
  readonly to: number
  readonly struck: number
}

/** What sounds of a part where it follows the chords of these sections in another way. Nothing where it cannot. */
function playedBy(
  piece: Piece,
  part: PiecePart,
  sections: ReadonlySet<string>,
  way: Way,
): readonly Lasting[] {
  let isOut = false
  const form = piece.form.map((section) => {
    const lines = section.lines.get(part.name)
    if (!lines || !sections.has(section.name)) return section
    const laid = lines.map((line): Line => {
      if (!isFollow(line)) return line
      const next = laidBy(line, part, way)
      if (!next) isOut = true
      return { ...line, options: { ...line.options, ...next } }
    })
    return { ...section, lines: new Map([...section.lines, [part.name, laid]]) }
  })
  if (isOut) return []
  // The others are in it as well: what a hand makes of the clock comes of all that is played.
  const timeline = timelineOf({ ...piece, form })
  const [played] = perform({ ...piece, parts: [part], form }, timeline)
  const end = timeline.loop ? timeline.seconds : Infinity
  return soundingIn(played, played.notes, timeline).flatMap((key) =>
    goingRound(key, end).map((each) => ({
      ...{ note: key.note, from: each.atSec, to: dampedAt(each) },
      struck: each.atSec - (each.soundedSec ?? 0),
    })),
  )
}

/** How loud something is over some frames, in dB. */
type Loudness = (during: Stretch) => number

function loudIn(levelAt: (frame: number) => number, { from, to }: Stretch): number {
  let power = 0
  for (let frame = from; frame < to; frame += 1) power += powerOf(levelAt(frame))
  return dbOf(power / Math.max(1, to - from))
}
const loudnessOf =
  (tone: PlacedTone): Loudness =>
  (during) =>
    loudIn((frame) => tone.levelAt(frame), during)

/** A note from one second to another, and how loud it is by the frames of the piece. */
interface Sounding extends Omit<Lasting, 'struck'> {
  readonly loud: Loudness
}

/** What an instrument adds to a key comes in within so many frames of it. */
const NEAR = 4
/** More frames than any piece has. */
const FURTHEST = 1e7

/** The frame a tone was struck in, before the first one for one that rings over the end of a piece that goes round. */
const sinceOf = ({ heard, from }: PlacedTone): number => heard.since ?? from

/**
 * Tells what is heard of a note that a part would strike: the key itself, and
 * then the octaves that its instrument adds to it, one of which may be what
 * rubs. Each is as loud as that of the nearest key that the part does strike,
 * and dies away as that does.
 */
function hearing({ tones }: Scene, { name }: PiecePart): (one: Lasting) => readonly Sounding[] {
  const own = tones.filter(({ part }) => part === name)
  const added = own.filter(({ heard }) => heard.isAdded)
  const keys = own.filter(({ heard }) => !heard.isAdded)
  const heardOf = new Map(
    keys.map((key) => [
      key,
      added.filter(
        (tone) => Math.abs(tone.from - key.from) <= NEAR && Math.abs(key.stepTo(tone)) < 0.5,
      ),
    ]),
  )
  // A long part strikes as many keys as it is asked for, and all of them are asked for each.
  const [notes, sinces] = [
    Float64Array.from(keys, (key) => key.note),
    Float64Array.from(keys, sinceOf),
  ]
  return ({ note, from, to, struck }) => {
    const since = Math.round(struck / TONE_FRAME)
    let best = -1
    let nearest = 0
    for (let i = 0; i < keys.length; i += 1) {
      // Of one that was struck in the round before it is not known how loud it was at first.
      if (since >= 0 && sinces[i] < 0) continue
      // Of those that are as near to it the one that is struck nearest in time.
      const far = Math.round(Math.abs(notes[i] - note)) + Math.abs(sinces[i] - since) / FURTHEST
      if (best >= 0 && nearest <= far) continue
      best = i
      nearest = far
    }
    if (best < 0) return []
    const like = keys[best]
    return [like, ...(heardOf.get(like) ?? [])].map((tone) => {
      // Where it goes on for longer than that one did it is as loud as that was at its end.
      const last = Math.max(tone.from, tone.damped - 1)
      /** The frame in which that one had sounded for as long as the note has in this one. */
      const asLong = (frame: number): number =>
        Math.max(tone.from, Math.min(sinceOf(tone) + frame - since, last))
      return {
        ...{ note: note + 12 * Math.round((tone.note - like.note) / 12), from, to },
        loud: (during) => loudIn((frame) => tone.levelAt(asLong(frame)), during),
      }
    })
  }
}

/**
 * Whether a part plays these notes and none of them is too low and too close to
 * another, nor anything that is heard for them to a tone of another part, where
 * the two are about as loud. Of each note the key itself comes first.
 */
function isClear(
  own: readonly Lasting[],
  hearing: (one: Lasting) => readonly Sounding[],
  others: readonly Sounding[],
): boolean {
  // What is heard for a note is only asked as far as it is needed: in most ways one of the first is not clear.
  const known = new Map<Lasting, readonly Sounding[]>()
  const heardFor = (one: Lasting): readonly Sounding[] => {
    const heard = known.get(one) ?? hearing(one)
    known.set(one, heard)
    return heard
  }
  let all: readonly Sounding[] | undefined
  const isBeside = (one: Sounding): boolean =>
    others.some((other) => {
      if (!areLow(one, other)) return false
      if (Math.abs(one.note - other.note) <= 12) return true
      all ??= [...own.flatMap(heardFor), ...others]
      return !chordOf(one, other, all).has(4)
    })
  if (own.some((one) => heardFor(one).some(isBeside))) return false
  const keys = own.flatMap((one) => heardFor(one).slice(0, 1))
  const isInHand = (one: Sounding): boolean =>
    keys.some(
      (other) =>
        areLow(one, other) && areMudInHand(one.note, other.note, chordOf(one, other, keys)),
    )
  return keys.length > 0 && !keys.some(isInHand)
}

/** A key is up to so many dB louder or softer than the one next to it, so two notes have this to spare where they are clear of each other. */
const SPARE = 3

/** Whether two notes rub by how low they lie, where they sound together for long enough and about as loud. */
function areLow(one: Sounding, other: Sounding): boolean {
  const [from, to] = [Math.max(one.from, other.from), Math.min(one.to, other.to)]
  if (to - from <= MUD.sec || !areMud(one.note, other.note)) return false
  const during = { from: Math.round(from / TONE_FRAME), to: Math.round(to / TONE_FRAME) }
  return Math.abs(one.loud(during) - other.loud(during)) <= MUD.apart + SPARE
}

/** What of `all` sounds halfway through the time that two notes have together, in half steps over the lower of them. */
function chordOf(one: Sounding, other: Sounding, all: readonly Sounding[]): Set<number> {
  const at = (Math.max(one.from, other.from) + Math.min(one.to, other.to)) / 2
  const low = Math.min(one.note, other.note)
  const sounding = all.filter(({ from, to }) => from <= at && to > at)
  return new Set(sounding.map(({ note }) => around(Math.round(note - low))))
}
