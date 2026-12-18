// What answers a tone that is only there because a pedal is down. Its note is
// as it should be, and so is the one that it is in the way of: a foot has to
// come up between the two. The change that would do it is tried as the part
// would play it then, and is written as one to the document where it does.

import { type JsonObject } from '../../core/json'
import { timelineOf } from '../piece/clock'
import { type Piece, type Section } from '../piece/format'
import { pedalIn, type Pedalling } from '../piece/pedal'
import { perform, type PlayedPart } from '../piece/perform'
import { type Place, type Trouble } from './harmony-groups'
import { soundingIn } from './harmony-parts'
import { type Mend, type Mending, partOf, playerOf } from './harmony-recut'
import { beatOf, beatSaid, sectionAt } from './harmony-said'
import { type PlacedTone } from './harmony-scene'
import { playsIn } from './notes'
import { listedShort } from './say'
import { TONE_FRAME } from './tones'
import { dampedAt } from './tones-given'

/** What is damped no later than this after the next tone came in is not heard to rub with it, in seconds. */
const LATE_SEC = 0.25
/** A pedal that comes up so near to where something begins came up for that, in seconds. */
const FOR_IT_SEC = 0.35
/** How many places are named. */
const NAMED = 3
const CHORDS: Pedalling = { change: 'chords', depth: 1 }

/** The tone of a part that nothing but its pedal holds, for the greater part of the time that something is wrong there. */
export const heldByFoot = ({ mine, beside, from, to }: Place): PlacedTone | undefined =>
  [mine, beside].find(
    (tone) => tone?.part === mine.part && tone.damped > tone.letGo && tone.letGo <= (from + to) / 2,
  )

/** What a foot has to do for a part, where its pedal alone holds what is in the way, in each of the places. */
export function footUp(mending: Mending, { part: name, places }: Trouble): Mend | undefined {
  const { piece, scene } = mending
  const played = partOf(mending, name)
  const rung = places.flatMap((place): Rung[] => {
    const tone = heldByFoot(place)
    const by = tone && playerOf(mending, tone)
    return by ? [{ atSec: by.atSec, note: by.note, sinceSec: place.from * TONE_FRAME }] : []
  })
  if (!played?.pedal || rung.length === 0 || rung.length < places.length) return undefined
  const wrong = new Set(
    places.map(({ from }) => sectionAt(scene.timeline, beatOf(scene, from)).section.name),
  )
  if (isDamped(piece, played, wrong, rung)) {
    return {
      try: changeIn(piece, played, wrong),
      how: 'Only its pedal holds that on: "chords" lets it up where the harmony changes',
    }
  }
  const [{ atSec, sinceSec }] = rung
  const cameUp = played.pedal.some(
    ({ atSec: up, depth }) => depth === 0 && up > atSec && Math.abs(up - sinceSec) < FOR_IT_SEC,
  )
  if (cameUp) {
    return {
      how: 'Its key is still down as its pedal goes down again, so it rings on: let it go with the change, by a "hold" of 1 or less or a shorter note',
    }
  }
  const beats = places.map(({ from }) => beatSaid(scene.timeline, beatOf(scene, from)))
  return {
    how: `Only its pedal holds that on: let it up in ${listedShort([...new Set(beats)], NAMED)}, by a mark on that beat in "pedal"`,
  }
}

/** A note that rings on under a pedal, and since when that is in the way. */
interface Rung {
  readonly atSec: number
  readonly note: number
  readonly sinceSec: number
}

/** Whether a pedal that goes with the harmony in some sections damps each of those notes in time. */
function isDamped(
  piece: Piece,
  { part }: PlayedPart,
  sections: ReadonlySet<string>,
  rung: readonly Rung[],
): boolean {
  const form = piece.form.map((section): Section =>
    sections.has(section.name)
      ? { ...section, pedals: new Map([...(section.pedals ?? []), [part.name, CHORDS]]) }
      : section,
  )
  const timeline = timelineOf({ ...piece, form })
  const [played] = perform({ ...piece, parts: [part], form }, timeline)
  const keys = soundingIn(played, [...played.notes, ...played.held], timeline)
  const lap = timeline.loop ? timeline.seconds : 0
  return rung.every(({ atSec, note, sinceSec }) => {
    const key = keys.find((each) => each.note === note && Math.abs(each.atSec - atSec) < 1e-3)
    // What rings over the end of a piece that goes round is in the way at its start.
    const until = sinceSec + (sinceSec < atSec ? lap : 0) + LATE_SEC
    return key !== undefined && dampedAt(key) <= until
  })
}

/** That change as one to the document: on the part where all that it plays with a pedal is wrong, and else in those sections. */
function changeIn(piece: Piece, { part }: PlayedPart, sections: ReadonlySet<string>): JsonObject {
  const used = piece.form.filter((section) => pedalIn(part, section) && playsIn(part, section))
  const isAll = used.every(({ name, pedals }) => sections.has(name) && !pedals?.has(part.name))
  if (isAll) return { parts: { [part.name]: { pedal: 'chords' } } }
  return {
    sections: Object.fromEntries(
      [...sections].map((name) => [name, { pedal: { [part.name]: 'chords' } }]),
    ),
  }
}
