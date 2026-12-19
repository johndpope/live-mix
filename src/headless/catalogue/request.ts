// A request in ordinary words, read into wishes. What is asked for comes
// first: in "old piano in an empty room" that is a piano, and the room is where
// it stands. A word before it says what it is like, and words that only hold
// the sentence together say nothing.

import { refusalsIn } from '../../library/without'
import { changeIn } from './changes'
import { mended } from './complaints'
import { type Listing } from './listing'
import { negated } from './refused'
import {
  headOf,
  isChange,
  isCharacter,
  isKnown,
  isPlace,
  isPlayed,
  isThing,
  type Run,
  runsOf,
  type Spelt,
  tokensOf,
  type Way,
} from './sentence'
import { setRight } from './spelling'
import { plainWords, stemOf } from './stems'
import { isWord, type Sense } from './thesaurus'
import { type CatalogueKind } from './types'

export interface Wish {
  /** Any one of these will do. */
  readonly ways: readonly Way[]
  readonly of: 'thing' | 'character' | 'word'
  /** How much it counts beside the others. */
  readonly weight: number
  /** Whether it is what is not wanted. */
  readonly against: boolean
  /** What it is called, as stems, where that is more than one word. */
  readonly names?: readonly (readonly string[])[]
}

export interface Request {
  readonly wishes: readonly Wish[]
  /** What is asked for, where a thing is: any of these is it. The others say more of it. */
  readonly asked: readonly Wish[]
  /** The kind of thing that the sentence asks for, where it says. */
  readonly kind?: CatalogueKind
  /** Whether all that it says is how something is to be: "sad and slow". */
  readonly isMood: boolean
}

/** What is asked for by what it is not to be: "not too bright" is a wish for what is darker. */
function turnedRound(way: Way): Way | undefined {
  const figures = way.senses.flatMap((sense) => sense.figures)
  if (!isCharacter(way) || figures.length === 0) return undefined
  const sense: Sense = {
    ...{ of: 'character', same: [], near: [], not: new Set(), families: [] },
    ...{ any: false, seldom: false, isLoose: true },
    figures: figures.map(([figure, up]) => [figure, up === 1 ? -1 : 1]),
  }
  return { said: `not ${way.said}`, doubted: way.doubted, stems: [], senses: [sense] }
}

/** What a thing is called by more than one word: "saw lead" by itself, and "bowed vibraphone" with the word before it. */
function namesOf({ ways }: Run, head: Way): string[][] {
  const end = ways.indexOf(head) + 1
  return [1, 2]
    .map((count) => ways.slice(Math.max(0, end - count), end).flatMap(({ stems }) => stems))
    .filter(({ length }) => length > 1)
}

const WEIGHT = {
  /** What is asked for. */
  first: 1,
  /** Something else that is named beside it. */
  aside: 0.5,
  /** What is to be changed by what is asked for. */
  changed: 0.08,
  /** What is not wanted. What has none of it only has to come before what has some. */
  against: 0.35,
  character: 0.4,
  /** The only words there are, words beside what is asked for, and any other. */
  ...{ word: 0.6, beside: 0.4, around: 0.25 },
  /** The most that those and the characters count together beside what is asked for. */
  like: 0.7,
}

/** What a film calls a sound that is no music. */
const SOUND_EFFECT = /\b(?:sound (?:effects?|fx)|sfx|foley)\b/i

/** Where one part of a text ends and the next begins. A comma parts one breath from the next in it. */
const PART = /[.;:!?()[\]\n]+|\s[-–—]+\s/

/** Reads a request against a list, which says which words there are. */
export function readRequest(asIs: string, listing: Listing, kind?: CatalogueKind): Request {
  const text = refusalsIn(asIs)
  const spelt = (said: string): Spelt => {
    if (isWord(said) || listing.has(stemOf(said))) return { said, word: said }
    return { said, word: said, ...setRight(said, listing) }
  }
  const heard = SOUND_EFFECT.test(text)
  const isOpen = kind === undefined && !heard
  const read = (breath: string) => tokensOf(plainWords(breath).map(spelt))
  const said = text.split(PART).flatMap((part) => negated(part.split(',').map(read)))
  const told = mended(said, kind === 'effect')
  // A sound or a recipe mends none, so where one is asked for the words are only words.
  const isMended = isOpen || kind === 'effect'
  const changes = told.breaths.map((breath, n) => changeIn(breath, told.breaths.slice(0, n).flat()))
  const breaths = isMended ? changes.map(({ breath }) => breath) : said
  const asked = kind === 'effect' || (isOpen && (told.asked || changes.some((each) => each.asked)))
  /** The sounds that there are and that are to be changed. */
  const given = new Set(asked ? [told, ...changes].flatMap((each) => each.changed) : [])
  const runs = runsOf(breaths).map((run) => {
    // "The distorted voice is too loud" says which voice that is, and asks for no distortion.
    const from = run.ways.map((way) => given.has(way)).lastIndexOf(true)
    return { ...run, ways: run.ways.slice(Math.max(0, from)) }
  })
  const all = runs.flatMap(({ ways }) => ways)
  // Where something is named that changes a sound, every sound beside it is what it is for.
  const isFor = asked && all.some(isChange)
  const changed = new Set([
    ...(isFor ? all.filter((way) => isPlayed(way) && !isChange(way)) : []),
    ...given,
  ])

  // "A phaser on an electric piano" is a piano, where a part is to play it.
  const isBeside = (way: Way) => kind === 'sound' && isChange(way) && !isPlayed(way)
  const unsure = new Set([...changed, ...all.filter((way) => way.doubted || isBeside(way))])
  const sure = new Map(runs.map((run) => [run, headOf(run, unsure)]))
  const heads = new Map(runs.map((run) => [run, sure.get(run) ?? headOf(run, changed)]))
  /** How unlikely it is that a run is what is asked for, beside the others. "Courtroom, a gavel" is a gavel. */
  const doubtOf = ({ leads, isWhere, isWanted }: Run, head?: Way): number =>
    (leads ? 8 : 0) + (isWhere ? 4 : 0) + (isWanted ? 0 : 2) + (isPlace(head) ? 1 : 0)
  const firstOf = (of: ReadonlyMap<Run, Way | undefined>): Run | undefined =>
    runs
      .filter((run) => of.get(run))
      .sort((a, b) => doubtOf(a, of.get(a)) - doubtOf(b, of.get(b)))
      .at(0)
  const first = firstOf(sure) ?? firstOf(heads)

  /** Whether it begins with something that changes a sound: "a slap that thickens the guitar". */
  const isNamed = runs.some((run) => {
    const head = heads.get(run)
    return run.begins && isChange(head) && isThing(head) && head?.stems.length !== 0
  })

  const wishes: Wish[] = []
  const wish = (way: Way, of: Wish['of'], weight: number, also: Partial<Wish> = {}) =>
    wishes.push({ ways: [way], of, weight, against: false, ...also })
  const rare = ({ stems }: Way) => Math.min(...stems.map((stem) => listing.rarity(stem)))
  for (const run of runs) {
    const head = heads.get(run)
    for (const way of run.ways) {
      if (way === head) {
        const names = namesOf(run, way)
        const at = wishes.map(({ of }) => of).lastIndexOf('thing')
        // Each thing that is wrong is to be mended. What a slap is to do counts for less than that it is one.
        const isFault = way.stems.length === 0 && !isNamed
        const weight = run === first || isFault ? WEIGHT.first : WEIGHT.aside
        if (!run.or || at < 0) wish(way, 'thing', weight, { names })
        else {
          const last = wishes[at]
          const all = { ways: [...last.ways, way], names: [...(last.names ?? []), ...names] }
          wishes[at] = { ...last, ...all }
        }
      } else if (changed.has(way)) wish(way, 'thing', WEIGHT.changed)
      // By itself "old" asks for what makes a thing old, and "old zither maker" does not.
      else if (isChange(way) && (asked || (!first && kind !== 'sound' && isKnown(run.ways.at(-1)))))
        wish(way, 'thing', WEIGHT.first)
      else if (isCharacter(way)) wish(way, 'character', WEIGHT.character)
      else if (isThing(way)) wish(way, 'character', WEIGHT.aside)
      else {
        const weight = !first ? WEIGHT.word : run === first ? WEIGHT.beside : WEIGHT.around
        wish(way, 'word', weight * rare(way))
      }
    }
  }
  for (const token of breaths.flat()) {
    if (!('way' in token) || !token.against) continue
    const { way } = token
    const round = turnedRound(way)
    if (round) wish(round, 'character', WEIGHT.character)
    const none = way.stems.map((stem) => `no ${stem}`)
    if (listing.matches(none).size > 0)
      wish({ ...way, said: `no ${way.said}`, stems: none, senses: [] }, 'word', WEIGHT.word)
    wish(way, 'thing', WEIGHT.against, { against: true })
  }
  // Or how a thing is would count for more than what it is.
  const like = wishes.reduce((sum, { of, weight }) => sum + (of === 'thing' ? 0 : weight), 0)
  const part = first ? Math.min(1, WEIGHT.like / like) : 1
  const weighed = wishes.map((each) =>
    each.of === 'thing' ? each : { ...each, weight: each.weight * part },
  )
  const things = weighed.filter(({ of, weight }) => of === 'thing' && weight === WEIGHT.first)
  return {
    wishes: weighed,
    asked: things,
    isMood: things.length === 0 && !heard && weighed.some(({ of }) => of === 'character'),
    ...(heard && { kind: 'recipe' }),
    ...(asked && { kind: 'effect' }),
  }
}
