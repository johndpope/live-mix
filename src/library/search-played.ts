// An instrument that is asked for with a way to play it: an organ stab, a choir pad. The two
// are one thing. What is both comes first, then the instrument itself, which can be played so,
// and then a recording of it that is not. What is played so on another of its family is counted
// as both here, and as another instrument by the word for that.

import { type AskedFamily } from './names'
import { type Card, calling } from './search-card'
import { NOT_MET, ofFamily, WEIGHT, type Wish } from './search-wish'
import { type SoundFamily } from './types'

/** What an instrument is worth of which nobody says that it is played so: it can be. */
const PLAYED_OTHERWISE = 0.85
/** And what a recording of one is, which is played as it is: a lick on a trumpet is no stab. */
const RECORDED_OTHERWISE = 0.75
/** What another is worth that is played so: over a half, which goes for the thing, and under what is the very thing. */
const PLAYED_SO = 0.55
/** What each way to play is called as well. A note that is short is as good as a stab. */
const ALSO_PLAYED: Readonly<Partial<Record<SoundFamily, readonly string[]>>> = {
  stab: ['staccato', 'stac', 'stacc', 'short', 'hit'],
  pluck: ['plucked', 'pizzicato', 'pizz'],
  pad: ['sustained', 'sustain', 'sus', 'sust', 'long', 'held', 'legato', 'swell'],
  lead: ['solo', 'melody', 'topline'],
}
/** What the instrument is worth where it is called so, and where it measures so and nobody says it. */
const [ALSO, MEASURED_SO] = [0.95, 0.88]

/**
 * An instrument and the way it is played, which are one thing: an organ stab. First comes
 * what is both, then the instrument, and then whatever else is played so.
 */
export function playedWish(instrument: AskedFamily, role: AskedFamily): Wish {
  const [it, so] = [ofFamily(instrument), ofFamily(role)]
  const isPlayedSo = playedAs(role)
  return {
    ...{
      weight: WEIGHT.played,
      word: instrument.word,
      over: PLAYED_SO,
      of: 'thing',
      ...{ called: it.called, isApart: it.isApart },
    },
    grade: (card) => {
      const isIt = it.grade(card)
      const isSo = so.grade(card)
      if (isIt <= NOT_MET) return isSo > NOT_MET ? PLAYED_SO : isIt
      return isSo > NOT_MET ? Math.max(isIt, isSo) : isPlayedSo(card) * isIt
    },
    why: (card) => it.why(card) || so.why(card),
  }
}

/** A note that is over so soon goes for a stab, and one that is held so long for a pad, in seconds. */
const [SOON_OVER, HELD] = [1.5, 5]
/** Whether what was measured of a recording of the instrument says that it is played in a way. */
function measuresSo({ entry, goes, heard }: Card, { family }: AskedFamily): boolean {
  if (entry.type !== 'sound' || !heard || goes !== null) return false
  return (
    (family === 'stab' && heard.seconds <= SOON_OVER) || (family === 'pad' && heard.seconds >= HELD)
  )
}

/** What an instrument is worth by how it is played, where it is not of the family that is named for that. */
function playedAs(role: AskedFamily): (card: Card) => number {
  const also = calling(...(ALSO_PLAYED[role.family] ?? []))
  return (card) => {
    if (also(card) !== null) return ALSO
    if (measuresSo(card, role)) return MEASURED_SO
    return card.entry.type === 'sound' ? RECORDED_OTHERWISE : PLAYED_OTHERWISE
  }
}

/** What is both of them comes before what is only the one and is more like what else is said of it. */
export function bothWish(instrument: AskedFamily, role: AskedFamily): Wish {
  const [it, so] = [ofFamily(instrument), ofFamily(role)]
  const isPlayedSo = playedAs(role)
  return {
    ...{ weight: WEIGHT.mood, of: 'order' },
    grade: (card) => {
      if (it.grade(card) <= NOT_MET) return 0
      return so.grade(card) > NOT_MET || isPlayedSo(card) >= MEASURED_SO ? 1 : 0
    },
    why: () => '',
  }
}
