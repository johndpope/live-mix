// A move of a level counts from the level that is written: at 0 it leaves it
// where it is. Whoever writes a space at -60 dB to have it shut at first, and
// then moves it from -60 to 0, never hears it, since it stands at -60 dB where
// the move is over. So that is told while the piece is checked, with the level
// that the space is to have.

import { type FieldReader, inside } from '../fields'
import { amount, quoted } from '../say'
import { type Move, type Piece } from './format'

/** At this level and under it nobody hears a space beside the parts, in dB. */
const SHUT = -40

/** Says of a space that no move of it opens it, for its own level is too low. */
export function tellShutSpaces({ spaces, form, moves }: Piece, reader: FieldReader): void {
  const all = [...moves, ...form.flatMap((section) => section.moves)]
  for (const { name, level } of spaces) {
    const its = all.filter(({ target }) => target.kind === 'level' && target.of === name)
    const highest = Math.max(...its.flatMap(valuesOf))
    if (its.length === 0 || level > SHUT || level + highest > SHUT) continue
    reader.mended(
      inside(inside('spaces', name), 'level'),
      `is ${amount(level)} dB, and a move of its level counts from there: at ${amount(highest)}, the highest it goes, ` +
        `${quoted(name)} is still at ${amount(level + highest)} dB, and next to nothing of it is heard. ` +
        'Write "level": 0 here, and its moves say how loud it is',
    )
  }
}

/** Every value that a move goes through, those that it swings to among them. */
const valuesOf = ({ values, lfo }: Move): readonly number[] => [
  ...values,
  ...(lfo?.to.values ?? []),
]
