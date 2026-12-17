// Faults of a piece that stops: a section that falls silent before it is over,
// and everything at rest for a moment.

import { type JsonObject } from '../../core/json'
import { MIX } from '../piece/format'
import { amount, counted } from '../say'
import { changeIn, movedAllThrough, sectionsOf, type WrittenSection } from './document'
import { type Fault, type FinishedPiece, firstFrom } from './types'

/** What moves the whole piece, as a section names it, and how far down it goes, in dB: nothing is heard there. */
const LEVEL = 'level'
const LEVEL_OF_ALL = `${MIX}.${LEVEL}`
const NOTHING = -80

/** The beats of a section. */
const beatsIn = ({ shape: { bars, beatsPerBar } }: WrittenSection): number => bars * beatsPerBar

/**
 * One section with nothing to be heard from one of its beats to another, also
 * nothing of what rings on. Not one that moves the whole already, and none
 * where that moves all through: what it does there would be lost.
 */
function silent(
  { document }: FinishedPiece,
  sections: readonly WrittenSection[],
  section: WrittenSection,
  from: number,
  to: number,
): JsonObject | undefined {
  if (Object.hasOwn(section.moves, LEVEL_OF_ALL)) return undefined
  if (movedAllThrough(document).includes(LEVEL)) return undefined
  const stops = from > 0 ? [[from, 0]] : []
  const goesOn = to < beatsIn(section) ? [[to, 0]] : []
  const level = [...stops, [from, NOTHING], [to, NOTHING], ...goesOn]
  return changeIn(sections, 'moves', LEVEL_OF_ALL, new Map([[section.name, level]]), 0)
}

export const emptied: Fault = {
  name: 'emptied',
  said: 'a section that falls silent before it is over',
  of: 'whole',
  unit: '% of its bars',
  strengths: [25, 50, 75, 100],
  raises: ['empty_section'],
  plant: (piece, strength, pick) => {
    const sections = sectionsOf(piece)
    // With nothing left to be heard it is no piece any more.
    if (strength >= 100 && sections.length < 2) return undefined
    return firstFrom(sections, pick, (section) => {
      const beats = beatsIn(section)
      const change = silent(piece, sections, section, beats * (1 - strength / 100), beats)
      const last = strength >= 100 ? 'all through' : `for the last ${amount(strength)}% of its bars`
      return change && { change, said: `${section.name} is silent ${last}` }
    })
  },
}

export const rest: Fault = {
  name: 'rest',
  said: 'everything silent for a moment in the middle of a section',
  of: 'place',
  unit: 'beats',
  strengths: [1, 2, 4, 8],
  raises: [],
  plant: (piece, strength, pick) => {
    const sections = sectionsOf(piece)
    return firstFrom(sections, pick, (section) => {
      const { beatsPerBar } = section.shape
      // From the bar line that leaves about as much before it as after it.
      const from = Math.round((beatsIn(section) - strength) / 2 / beatsPerBar) * beatsPerBar
      if (from <= 0 || from + strength >= beatsIn(section)) return undefined
      const change = silent(piece, sections, section, from, from + strength)
      return (
        change && {
          change,
          said: `everything is silent for ${counted(strength, 'beat')} in the middle of ${section.name}`,
        }
      )
    })
  },
}
