// What a model is told of an instrument that is louder on one key than on the
// next: where it looks that instrument up, and where a piece is checked in which
// one leads and plays just as it is struck.

import { listed } from '../names'
import { type Piece } from '../piece'
import { timelineOf } from '../piece/clock'
import { depthOf } from '../piece/depth'
import { type PiecePart } from '../piece/format'
import { perform } from '../piece/perform'
import { UNEVEN } from '../piece/uneven'

/** Which of its keys lie how far apart. Nothing of an instrument whose keys are about equally loud. */
function apart(id: string): string | undefined {
  const keys = UNEVEN[id]?.map(({ key, than, by }) => `${key} is ${by} dB softer than ${than}`)
  return keys && `struck alike and with nothing set of it, ${listed(keys)}`
}

/** That the keys of an instrument are not equally loud, where that is so of it. */
export function unevenSaid(id: string): string[] {
  const keys = apart(id)
  if (keys === undefined) return []
  return [
    `its keys are not equally loud: ${keys}. With "performing": true a hand strikes each for how loud it is meant to be. It does not where the part has a "range"`,
  ]
}

/** What a part leads on, where it leads and what plays it is one of the engine's own. */
const ledOn = ({ role, sound: { plays } }: PiecePart): string =>
  role === 'lead' && plays.kind === 'instrument' ? plays.patch.instrument.deviceId : ''

/** The same of a piece, for each part that leads on such an instrument with no hand that makes up for it. */
export function unevenIn(piece: Piece): string[] {
  if (!piece.parts.some((part) => apart(ledOn(part)) !== undefined)) return []
  return perform(piece, timelineOf(piece)).flatMap((played) => {
    const id = ledOn(played.part)
    const keys = apart(id)
    if (keys === undefined || played.notes.length === 0 || depthOf(played) > 0) return []
    return [
      `${played.part.name} leads on ${id}, whose keys are not equally loud: ${keys}. With "performing": true and no "range" a hand strikes each for how loud it is meant to be.`,
    ]
  })
}
