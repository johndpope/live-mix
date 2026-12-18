// What there is to say of a kit alone: how loud its drums are beside each other,
// which note its kick has, and which of them are the same at every stroke. They
// stay as they were recorded, so whoever mixes them has to know it.

import { noteName } from '../entry'
import { type Measured, type MeasuredKey, SURE } from './even'
import { countedIn, type Stops } from './own'
import { hundredth, inWords, median, nameOf, notNone, range, tenth } from './sentences'
import { SOON_SEC } from './stroke'

/** Each of the keys that most kits have their kick on. */
const KICKS = [36, 35]
/** The levels of so many drums are told. */
const LEVELS = 16
/** One that is ended is told as it is heard until then where that is softer by so many dB. */
const SOFTER_DB = 1
/** A kick is on its note that is no further from it than this, in cents, and it is one kick where its takes are no further apart. */
const [ON_IT, APART] = [5, 50]

/** Of a kit only what is played in turn is brought to one level. */
export function broughtTogether(keys: readonly MeasuredKey[]): string[] {
  const moved = keys.filter(({ takes }) => takes.some(({ take }) => take.gainDb))
  if (moved.length === 0) return []
  const gains = moved.flatMap(({ takes }) => takes.flatMap(({ take }) => notNone(take.gainDb)))
  const drums = inWords(moved.map(nameOf))
  return [`What comes in turn on ${drums} is brought to one level, by ${range(gains, 'dB')}.`]
}

// --- How loud -----------------------------------------------------------------------------

/** A drum with how loud it is: whole, and where another one ends it soon after it was struck. */
interface Loud {
  readonly own: MeasuredKey
  readonly level: number
  readonly soon: number
}

/**
 * How loud the drums of a kit are beside its kick, or beside the loudest where
 * it has none. An open hat is hardly ever heard whole, since the closed one ends
 * it, so what is ended is told as it is heard until then as well. Undefined
 * where there is nothing beside another.
 */
export function levelsSaid(keys: readonly MeasuredKey[], stops: Stops): string | undefined {
  const drums = keys.flatMap((own): Loud[] => {
    const heard = own.takes.flatMap(({ take, stroke }) => {
      if (!stroke || stroke.silent) return []
      const more = (take.gainDb ?? 0) + (take.level ?? 0)
      return [{ level: stroke.db + more, soon: stroke.soonDb + more }]
    })
    if (heard.length === 0) return []
    const [level, soon] = (['level', 'soon'] as const).map((of) =>
      Math.max(...heard.map((each) => each[of])),
    )
    return [{ own, level, soon }]
  })
  const [loudest] = [...drums].sort((a, b) => b.level - a.level)
  const kick = KICKS.flatMap((key) => drums.find(({ own }) => own.key === key) ?? []).at(0)
  const beside = kick ?? loudest
  const others = drums.filter((each) => each !== beside)
  if (others.length === 0) return undefined
  const ended = new Set(Object.values(stops).flat())
  const said = others.map(({ own, level, soon }) => {
    const whole = `${nameOf(own)} ${tenth(level - beside.level)} dB`
    return ended.has(nameOf(own)) && level - soon >= SOFTER_DB
      ? `${whole} (${tenth(soon - beside.level)} dB where it is ended after ${SOON_SEC} s)`
      : whole
  })
  const more = said.length > LEVELS ? [`${said.length - LEVELS} more`] : []
  const isAsked = keys.some(({ takes }) => takes.some(({ take }) => take.level))
  return [
    `Beside the ${nameOf(beside.own)}, as loud as the ear has them: ${[...said.slice(0, LEVELS), ...more].join(', ')}.`,
    ...(isAsked
      ? [
          'A "level" counts from the recording, so what is missing is added to the one that a drum has.',
        ]
      : []),
  ].join(' ')
}

// --- Which note ---------------------------------------------------------------------------

/**
 * Which note the kick is heard as, and what puts it there: a bass plays beside
 * it. A drum stays as it was recorded, so nobody else would tell. Undefined
 * where it has no sure note.
 */
export function noteSaid(keys: readonly MeasuredKey[]): string | undefined {
  const kick = KICKS.flatMap((key) => keys.find((own) => own.key === key) ?? []).at(0)
  if (!kick) return undefined
  const notes = kick.takes.flatMap(({ take, stroke }) =>
    stroke?.note && stroke.note.sure >= SURE ? [stroke.note.value + (take.tune ?? 0)] : [],
  )
  if (notes.length === 0 || 100 * (Math.max(...notes) - Math.min(...notes)) > APART) {
    return undefined
  }
  const note = median(notes)
  const key = Math.round(note)
  const cents = Math.round(100 * (note - key))
  const heard = `The ${nameOf(kick)} is heard as ${noteName(key)}`
  if (Math.abs(cents) <= ON_IT) return `${heard}.`
  const tunes = new Set(kick.takes.map(({ take }) => take.tune ?? 0))
  const off = `${heard}, ${Math.abs(cents)} cents ${cents > 0 ? 'over' : 'under'} it`
  const [tune = 0] = tunes
  return tunes.size === 1
    ? `${off}: "tune": ${hundredth(tune - cents / 100)} puts it there.`
    : `${off}.`
}

// --- The same one again -------------------------------------------------------------------

/** Whether some takes are one and the same part of a recording. */
export const isOne = (takes: readonly Measured[]): boolean =>
  countedIn(takes.map(({ take }) => take)).strokes === 1

/** Drums that are one recording, which is struck again and again. One that comes in turn at another tuning is not the same. */
export function alone(keys: readonly MeasuredKey[]): string[] {
  const isSame = (takes: readonly Measured[]): boolean =>
    isOne(takes) && new Set(takes.map(({ take }) => take.tune ?? 0)).size === 1
  const those = keys.filter(({ takes }) => isSame(takes)).map(nameOf)
  if (those.length === 0) return []
  const [have, them] =
    those.length === 1 ? ['has one recording', 'it'] : ['have one recording each', 'them']
  return [
    `${inWords(those)} ${have}, so every stroke of ${them} is the same. A list of recordings is taken in turn.`,
  ]
}
