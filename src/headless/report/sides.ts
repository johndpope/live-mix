// The two sides of a whole sound: one that lies on one side, and one of which
// little is left where both come out of one speaker. In something finished
// neither is so. On 163 finished pieces of music neither was over 3.4 dB, in
// their softest eight seconds either. So from 6 dB on it is a slip: a `pan`
// that everything has, a side that was never recorded, or one that is the
// other upside down. In a piece it is told which parts do it. What is said of a
// sound that was made here is in `sides-made-here.ts`.

import { type Measurement } from '../../analysis'
import { type JsonObject } from '../../core/json'
import { quoted } from '../say'
import { type HeardPiece, mapIn } from './heard'
import { type Wrong } from './moments'
import { stilled } from './problems'
import { listedShort, rounded } from './say'
import { evenedPart, inTheMiddle, MIDDLE, noRoom } from './sides-in-the-middle'
import { dbOver, makersOf, meanPan, type Standing, standingIn, through } from './sides-of-parts'
import { type Problem, type WholeReport } from './types'
import { NO_MIDDLE } from './whole'

/** From so much on one side lies under the other, or is lost where both come out of one speaker, in dB. */
const FAR = 6
/** The parts that are named leave the others no further off than finished pieces are, in dB. */
const EVEN = 3
/** A side that is so far under the other is as good as empty, in dB. Of 6,006 recordings two had one, 50 and 58 dB down, and none lay between 22 and 50. */
const EMPTY = 40
/** From here on a part stands on a side. Nearer to the middle its `pan` alone makes it lean by less than `EVEN`. */
const ON_A_SIDE = 0.21

const NOT_THE_PARTS =
  'Most of it comes from the effects of the mix, of a group or of a space, and not from its parts: change those'

/** The louder side of a sound that leans so far, and the other one. */
const sidesOf = (lean: number): readonly [loud: 'left' | 'right', soft: 'left' | 'right'] =>
  lean < 0 ? ['left', 'right'] : ['right', 'left']

/** How far a whole leans, from where on that is told. */
const leanOf = ({ lean = null }: WholeReport): number | undefined =>
  lean !== null && Math.abs(lean) >= FAR ? lean : undefined

/** How much of it is lost where both sides are added up, which is what the sides have beside the middle. */
function lostOf({ width }: WholeReport): number | undefined {
  const lost = width === null ? 0 : 10 * Math.log10(1 + 10 ** (width / 10))
  return lost >= FAR ? lost : undefined
}

type Rest = Pick<Problem, 'parts' | 'try' | 'how'>

function oneSided(lean: number, rest: Rest, why = ''): Wrong {
  const [loud, soft] = sidesOf(lean)
  const by = Math.abs(lean)
  const said =
    by >= NO_MIDDLE
      ? `nothing is on its ${soft} side`
      : by >= EMPTY
        ? `its ${soft} side is as good as empty, ${by} dB under its ${loud}`
        : `its ${soft} side lies ${by} dB under its ${loud}`
  const its = { code: 'one_sided', said: `${said}${why}`, measured: by, wanted: FAR } as const
  return { its: { ...its, ...rest }, where: [] }
}

function goneInMono(lost: number, rest: Rest, why = ''): Wrong {
  const left = lost < EMPTY ? `it is ${Math.round(lost)} dB softer` : 'nothing of it is left'
  const said = `${left} where left and right come out of one speaker${why}`
  const its = { code: 'gone_in_mono', said, measured: rounded(lost), wanted: FAR } as const
  return { its: { ...its, ...rest }, where: [] }
}

/** What is lost of two sides that are as strong and share so much, from -1 to 1, where both are added up. Over a long file the sums can round to a little under -1. */
const lostIfEven = (correlation: number): number =>
  10 * Math.log10(2 / Math.max(0, 1 + correlation))

/** What is wrong with the sides of a sound from anywhere, with what whoever has it can do. */
export function soundSides(
  whole: WholeReport,
  { correlation }: Pick<Measurement, 'correlation'>,
): Wrong[] {
  const [lean, lost] = [leanOf(whole), lostOf(whole)]
  const isTurned = correlation !== null && lostIfEven(correlation) >= FAR
  const turned =
    lean === undefined
      ? 'Turn one of its two sides upside down, so that both move the same way'
      : `Its ${sidesOf(lean)[1]} side upside down answers this too`
  return [
    ...(lean === undefined ? [] : [oneSided(lean, { how: evened(lean, isTurned) })]),
    ...(lost === undefined ? [] : [goneInMono(lost, { how: turned })]),
  ]
}

/** A softer side that is the other one upside down is turned over as well: as strong as that one, it would leave nothing on one speaker. */
function evened(lean: number, isTurned: boolean): string {
  const [loud, soft] = sidesOf(lean)
  const by = Math.abs(lean)
  const asHere = `as the effect ${JSON.stringify(MIDDLE)} does in a piece that plays it`
  if (by >= EMPTY) return `Put its ${loud} side on both, ${asHere}`
  const over = isTurned ? ', and upside down as well,' : ','
  return `Turn its ${soft} side up by ${by} dB${over} or put both sides in the middle, ${asHere}`
}

// --- A piece ----------------------------------------------------------------------------------

/** What is wrong with the sides of a piece, and which parts do it. What is `told` of one of those already is not told of the whole. */
export function pieceSides(
  heard: HeardPiece,
  whole: WholeReport,
  told: readonly Pick<Problem, 'code'>[],
): Wrong[] {
  const lean = leanOf(whole)
  const lost = told.some(({ code }) => code === 'gone_in_mono') ? undefined : lostOf(whole)
  if (lean === undefined && lost === undefined) return []
  const parts = standingIn(heard)
  return [
    ...(lean === undefined ? [] : [leaning(heard.document, lean, parts)]),
    ...(lost === undefined ? [] : [cancelling(lost, parts)]),
  ]
}

function leaning(document: JsonObject, lean: number, parts: readonly Standing[]): Wrong {
  const [loud, soft] = sidesOf(lean)
  const shared = parts.map((its) => {
    const sides = through(its, its.panAt)
    return { its, more: sides[loud], less: sides[soft], even: (sides[loud] + sides[soft]) / 2 }
  })
  const makers = makersOf(shared, Math.min(Math.abs(lean), EMPTY) / 2, EVEN, FAR)
  if (makers.length === 0) return oneSided(lean, { how: NOT_THE_PARTS })
  const causes = makers.map((its) => {
    const { name, pan } = its.part
    const alone = through(its, () => 0)
    const by = dbOver(alone[loud], alone[soft])
    const isPanned = Math.sign(lean) * meanPan(its) > ON_A_SIDE
    // One that leans by itself does so wherever it is put.
    const isSound = by >= FAR || !isPanned
    return { name, by, isSound, isPanned, isMoved: isPanned && its.isMoved, pan }
  })
  const still = stilled(
    document,
    causes.flatMap(({ name, isMoved }) => (isMoved ? [name] : [])),
    ['pan'],
  )
  const full: string[] = []
  const changes = causes.map(({ name, by, isSound, isPanned, pan }): [string, JsonObject] => {
    // Without its pan one that leans to the other side by itself would lie there.
    const isEvened = isSound || -by >= FAR
    const effects = isEvened ? evenedPart(document, name) : undefined
    if (isEvened && !effects) full.push(name)
    return [
      name,
      {
        ...mapIn(mapIn(still, 'parts'), name),
        ...(isPanned && pan !== 0 && { pan: 0 }),
        ...(effects && { effects }),
      },
    ]
  })
  const changed = changes.filter(([, change]) => Object.keys(change).length > 0)
  const change = { ...still, ...(changed.length > 0 && { parts: Object.fromEntries(changed) }) }
  // Those that a pan puts at one place are told of together.
  const at = new Map<number, string[]>()
  for (const { name, isSound, isMoved, pan } of causes) {
    if (!isSound && !isMoved) at.set(pan, [...(at.get(pan) ?? []), quoted(name)])
  }
  const said = [
    ...[...at].map(
      ([pan, names]) =>
        `${listedShort(names)} ${names.length === 1 ? 'has' : 'have'} a pan of ${rounded(pan, 2)}`,
    ),
    ...causes.flatMap(({ name, by, isSound, isPanned, isMoved }) => {
      if (!isSound) {
        return isMoved ? [`the pan of ${quoted(name)} moves and keeps it on the ${loud}`] : []
      }
      const has = by < EMPTY ? `is ${rounded(by)} dB softer` : 'has nothing'
      const more = isPanned ? ', and its pan adds to that' : ''
      return [`the sound of ${quoted(name)} ${has} on the ${soft} by itself${more}`]
    }),
  ]
  const named = { parts: causes.map(({ name }) => name) }
  const why = `: ${listedShort(said)}`
  if (full.length > 0) {
    // What is only half of the answer is told in words with the other half.
    const rest = Object.keys(change).length > 0 && `, and send ${JSON.stringify(change)} with it`
    const theirs = `The effects of ${listedShort(full.map(quoted))}`
    return oneSided(
      lean,
      { ...named, how: `${noRoom(theirs, MIDDLE, full.length)}${rest || ''}` },
      why,
    )
  }
  const [first] = causes
  const move = first.isMoved ? 'let it go as far' : 'put something as loud as far'
  const how = first.isSound ? inTheMiddle(MIDDLE) : `Or ${move} to the ${soft}`
  return oneSided(lean, { ...named, try: change, how }, why)
}

function cancelling(lost: number, parts: readonly Standing[]): Wrong {
  const shared = parts.map((its) => {
    const { left, right, common } = through(its, its.panAt)
    const all = left + right
    return { its, more: all, less: Math.max(0, all / 2 + common), even: all }
  })
  const makers = makersOf(shared, Math.min(lost, EMPTY) / 2, EVEN, FAR)
  if (makers.length === 0) return goneInMono(lost, { how: NOT_THE_PARTS })
  const names = makers.map(({ part }) => part.name)
  return goneInMono(
    lost,
    { parts: names, how: 'Give it another sound, or take out of its effects what widens it' },
    `, and that is the doing of ${listedShort(names.map(quoted))}`,
  )
}
