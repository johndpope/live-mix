// The search: a request in ordinary words against a list of things. Every wish
// of the request is met by a thing to some part, by its words or by how it
// measures, and the sum is what it is ranked by. Words are wishes and never
// conditions, so that there is always an answer; what has to hold is asked for
// beside them.

import { type Figure } from '../../library/words'
import { nearestNames } from '../names'
import { type Listing, listingOf, type Measured, placeOf } from './listing'
import { namedOutright } from './outright'
import { readRequest, type Request, type Wish } from './request'
import { isChangingFamily, isPlayedFamily, type Way } from './sentence'
import { namesMeant } from './spelling'
import { plainWords, stemsOf } from './stems'
import { type Called, type Sense } from './thesaurus'
import {
  type CatalogueEntry,
  type CatalogueFound,
  type CatalogueHit,
  type CatalogueQuery,
} from './types'

// --- What a wish is met by --------------------------------------------------------------

/** What a thing is worth that is not called what was asked for, against one that is. */
const WORTH = {
  /** It is called something that means the same. */
  same: 0.88,
  /** It goes through what is called so. */
  through: 0.85,
  /** It means the same as what is not wanted. A door that is not slammed is closed all the same. */
  against: 0.4,
  /** It is anything of a family that was asked for as a whole. */
  any: 0.8,
  /** It is the nearest there is. */
  near: 0.6,
  /** It measures so more than all others, and nothing says it. */
  measured: 0.6,
  /** It is only of the family that such a thing is in, or of one beside that. */
  ...{ family: 0.3, beside: 0.2 },
  /** It is of a family where the word can stand for it, and stands for something else first. */
  second: 0.95,
  /** It has the word, and is of a family where that means something else. */
  elsewhere: 0.4,
  /** It is of another family, and the whole of what was asked for is in its name as it was said. */
  named: 0.95,
  /** It is a recipe of another family with the word in its name, which says what it is. */
  titled: 0.7,
  /** It is the other thing of that name. */
  other: 0.35,
  /** Its name has the word only to say where it is, or what is with it. */
  with: 0.9,
  /** The words can stand for it, and mostly do not. */
  seldom: 0.75,
  /** For every place further down in a row of the tables. */
  later: 0.985,
  /** The word was taken for another, and may as well have been one that nothing has. */
  doubted: 0.3,
  /** For every further way in which it is like that, up to nearly what is called so. */
  ...{ further: 0.05, alike: 0.97 },
}

/** A wish that nothing meets better than this is named as one that could not be used. */
const NOT_MET = 0.3

/** What each figure that a word speaks of is in the facts, and what more and less of it is. None for what is not measured. */
const FIGURES: Readonly<Record<Figure, readonly [Measured, more: string, less: string] | null>> = {
  brightness: ['brightness', 'brighter', 'darker'],
  air: ['brightness', 'brighter', 'darker'],
  // What has much of its power low down has the centre of it low.
  low: ['brightness', 'darker', 'brighter'],
  tail: ['tail', 'rings on longer', 'stops sooner'],
  attack: ['attack', 'comes in slower', 'speaks faster'],
  length: ['seconds', 'lasts longer', 'is over sooner'],
  loudness: ['loudness', 'louder', 'quieter'],
  clear: null,
}

/** By what a thing meets a wish. */
interface By {
  readonly way: Way
  /** The words it is called by. */
  readonly called?: Called
  /** Whether it goes through something that is called so. */
  readonly through?: true
  /** Whether they name only what is nearest. */
  readonly near?: true
  /** How it measures against its kind. */
  readonly measured?: string
}

/** How well each entry of a list meets a wish, and by what. */
interface Meeting {
  readonly grades: Float64Array
  readonly by: (By | undefined)[]
}

type Offer = (index: number, grade: number, by: By) => void

/** Offers what was measured for a word that speaks of figures, the middle of them all where it speaks of several. */
function offerMeasured(way: Way, sense: Sense, listing: Listing, offer: Offer): void {
  const { figures, isLoose = false } = sense
  const all = figures.flatMap(([figure, sign]) => {
    const [name, more, less] = FIGURES[figure] ?? []
    if (name === undefined) return []
    const up = figure === 'low' ? -sign : sign
    return { shares: listing.shares(name), up, by: { way, measured: sign > 0 ? more : less } }
  })
  for (let index = 0; index < listing.entries.length; index += 1) {
    let sum = 0
    let most = 0
    let by: By | undefined
    for (const each of all) {
      const share = each.shares[index]
      if (Number.isNaN(share)) continue
      const part = each.up > 0 ? share : 1 - share
      sum += part
      if (part > most) [most, by] = [part, each.by]
    }
    const twice = (2 * sum) / all.length
    if (by) offer(index, (isLoose ? Math.min(1, twice) : twice - 1) * WORTH.measured, by)
  }
}

/** How a wish stands in its request. */
interface Standing {
  readonly isThing: boolean
  /** Whether it is what is asked for, and not only named beside that. */
  readonly isAsked: boolean
  /** Whether what is asked for is to change a sound. */
  readonly isChange: boolean
  /** Whether it is what is not wanted. */
  readonly isAgainst: boolean
  /** What it is called, where that is more than one word. */
  readonly names: readonly (readonly string[])[]
}

/**
 * Offers everything by which one sense of a word or a phrase is met. Where it is
 * what is asked for, only what is of its families is that. Where it is named
 * beside that, as in "a choir in a cathedral", a sound that has it is meant, and
 * where a sound is to be like that, an effect that is called so.
 */
function offerSense(
  way: Way,
  sense: Sense,
  { isThing, isAsked, isChange, isAgainst, names }: Standing,
  listing: Listing,
  offer: Offer,
) {
  const { same, near, not, families } = sense
  const changes = isChangingFamily(families[0])
  const isFor = isThing && !isAsked && changes
  const own: By = { way, called: { text: way.meant ?? way.said, stems: way.stems } }
  /** What its own words are worth in the name of a thing that is of none of its families. */
  const titled = (index: number, { kind, family }: CatalogueEntry): number => {
    // The bank has a pad called "Bowed vibraphone", and it is one.
    if (isPlayedFamily(families[0]) && isPlayedFamily(family))
      return names.some((name) => listing.isNamed(index, name)) ? WORTH.named : WORTH.elsewhere
    // And what is called "Bottle glugs" has to do with a bottle, though that is no water.
    const isSuch = kind === 'recipe' && !isPlayedFamily(families[0]) && !changes
    return isSuch && listing.isNamed(index, way.stems) ? WORTH.titled : WORTH.elsewhere
  }
  const part = (index: number, by?: By): number => {
    let worth = sense.seldom ? WORTH.seldom : 1
    const entry = listing.entries[index]
    const isMeant = entry.kind === 'sound' ? isFor : entry.kind === 'effect' && isChange && !changes
    const at = families.indexOf(entry.family)
    // The tables say in what order the other words for it come.
    if (isThing && at > 0 && by === own) worth *= WORTH.second
    else if (isThing && at < 0 && !isMeant)
      worth *= by === own ? titled(index, entry) : WORTH.elsewhere
    for (const stem of not) if (listing.isCalled(index, stem)) return worth * WORTH.other
    // A ninth in a hall is no hall. Where a hall is only named beside what is asked for, it is as good.
    const called = by?.called
    const isWith = isAsked && called && listing.isBeside(index, called.stems)
    return isWith ? worth * WORTH.with : worth
  }
  const matches = (by: By, worth: number) => {
    const stems = by.called?.stems ?? []
    for (const [index, grade] of listing.matches(stems)) {
      offer(index, grade * worth * part(index, by), by)
    }
    if (!isFor) return
    for (const index of listing.goThrough(stems)) {
      offer(index, WORTH.through * worth, { ...by, through: true })
    }
  }
  matches(own, 1)
  const alike = isAgainst ? WORTH.against : WORTH.same
  same.forEach((called, nth) => matches({ way, called }, alike * WORTH.later ** nth))
  near.forEach((called, nth) =>
    matches({ way, called, near: true }, WORTH.near * WORTH.later ** nth),
  )
  if (isThing) {
    families.forEach((family, nth) => {
      const worth = sense.any ? WORTH.any : nth === 0 ? WORTH.family : WORTH.beside
      for (const index of listing.inFamily(family)) offer(index, worth * part(index), { way })
    })
  }
  if (sense.figures.length > 0) offerMeasured(way, sense, listing, offer)
}

function meetingOf(wish: Wish, { asked, kind }: Request, listing: Listing): Meeting {
  const { ways, of, against: isAgainst, names = [] } = wish
  const stands = { isAsked: asked.includes(wish), isChange: kind === 'effect', isAgainst, names }
  const grades = new Float64Array(listing.entries.length)
  /** What else was offered for each, beside the best. */
  const others = new Float64Array(listing.entries.length)
  const by: (By | undefined)[] = []
  const offer: Offer = (index, worth, how) => {
    const grade = how.way.doubted ? worth * WORTH.doubted : worth
    others[index] += Math.min(grade, grades[index])
    if (grade <= grades[index]) return
    grades[index] = grade
    by[index] = how
  }
  for (const way of ways) {
    // "Glasses" that are asked for are no glassy thing, though the word is the same.
    const things = stands.isAsked ? way.senses.filter((sense) => sense.of === 'thing') : []
    // "Put it in a forest" asks for what makes a sound so, and for no forest.
    const changes = stands.isChange
      ? things.filter(({ families }) => isChangingFamily(families[0]))
      : []
    const senses = [changes, things, way.senses].find((each) => each.length > 0) ?? []
    for (const sense of senses) {
      const isThing = of === 'thing' && sense.families.length > 0
      offerSense(way, sense, { isThing, ...stands }, listing, offer)
    }
    if (way.senses.length === 0) {
      const called = { text: way.meant ?? way.said, stems: way.stems }
      for (const [index, grade] of listing.matches(way.stems)) offer(index, grade, { way, called })
    }
  }
  // One word of a row says little of what is sad, and what is slow, dark and alone is.
  if (of === 'character') {
    others.forEach((more, index) => {
      const all = Math.min(WORTH.alike, grades[index] + WORTH.further * more)
      grades[index] = Math.max(grades[index], all)
    })
  }
  return { grades, by }
}

// --- Why ----------------------------------------------------------------------------------

/** In a few words, how a thing meets a wish. */
function reasonOf(entry: CatalogueEntry, { way, called, through, near, measured }: By): string {
  const { said, meant } = way
  if (measured !== undefined) return `${said}: ${measured} than most of its kind`
  if (called === undefined) return `${said}: in the family ${entry.family}`
  const { text, stems } = called
  const by = through
    ? `through ${text}`
    : {
        name: `named ${text}`,
        id: `named ${text}`,
        words: `${{ recipe: 'tagged', sound: 'with', effect: 'through' }[entry.kind]} ${text}`,
        instrument: `played by ${text}`,
        about: `described with ${text}`,
      }[placeOf(entry, stems)]
  if (near) return `${said}: the nearest is ${by}`
  if (text === said) return by
  return text === meant ? `${by}, the nearest to ${said}` : `${said}: ${by}`
}

// --- The choice ---------------------------------------------------------------------------

interface Ranked {
  readonly index: number
  readonly score: number
}

/** What a person said no to, for a search that is to go by it. */
export interface Unwanted {
  /** Whether it is not to be found. */
  readonly isOut: (entry: CatalogueEntry) => boolean
  /** How many of what the same instrument plays are not wanted. The others come later for each. */
  readonly beside: (entry: CatalogueEntry) => number
}

/** What a further hit is worth that is played by the same instrument as one before it, or has nearly its name. */
const ALIKE = 0.85
/** What it is worth at the least however many of those are not wanted: more than what is only of its family. */
const LAST = 0.35
/** How many of the best are chosen from, and what one of them is worth that meets nothing. */
const CHOSEN_FROM = 400
const LEAST = 1e-6

/** Whether most of the words of two names are the same. */
function nearlySame(a: ReadonlySet<string>, b: ReadonlySet<string>): boolean {
  let shared = 0
  for (const word of a) if (b.has(word)) shared += 1
  return shared / (a.size + b.size - shared) >= 0.6
}

/**
 * The best, mixed so that they show a choice: each is taken for its score, less
 * for every one before it that is like it. Eight presets of one instrument tell
 * whoever asked no more than one of them does. Where nothing is asked for, what
 * there is of every family is the choice.
 */
function mixed(
  ranked: readonly Ranked[],
  entries: readonly CatalogueEntry[],
  limit: number,
  isOpen: boolean,
  { beside }: Pick<Unwanted, 'beside'>,
) {
  const from = isOpen ? ranked : ranked.slice(0, Math.max(CHOSEN_FROM, limit))
  const left = from.map((rank) => {
    const entry = entries[rank.index]
    const { name, id, preset = name, instrument: device = id, family } = entry
    // Those that meet nothing are mixed as well: the kinds of bells there are say more than eight of one.
    const its = rank.score < 0 ? LEAST * LEAST : Math.max(rank.score, LEAST)
    const worth = its * Math.max(LAST, ALIKE ** beside(entry))
    return { rank, device, family, words: new Set(stemsOf(preset)), worth }
  })
  const chosen: Ranked[] = []
  while (chosen.length < limit && left.length > 0) {
    let best = 0
    for (let n = 1; n < left.length; n += 1) if (left[n].worth > left[best].worth) best = n
    const [taken] = left.splice(best, 1)
    chosen.push(taken.rank)
    for (const other of left) {
      if (isOpen && other.family === taken.family) other.worth *= ALIKE
      if (other.device === taken.device) other.worth *= ALIKE
      if (nearlySame(other.words, taken.words)) other.worth *= ALIKE
    }
  }
  return chosen
}

/** Brings what has the names nearest to a text to the front. */
function spell(ranked: Ranked[], entries: readonly CatalogueEntry[], text: string, limit: number) {
  const named = (index: number): string => entries[index].preset ?? entries[index].name
  const near = nearestNames(
    text,
    ranked.map(({ index }) => named(index)),
    limit,
    true,
  )
  const place = (index: number): number => {
    const at = near.indexOf(named(index))
    return at < 0 ? near.length : at
  }
  ranked.sort((a, b) => place(a.index) - place(b.index) || a.index - b.index)
}

// --- The search ---------------------------------------------------------------------------

/** What being of the kind that the sentence asks for counts beside the wishes. */
const KIND = 0.5
/** What anything but a sound is worth where all that is said is how it is to be. */
const NO_SOUND = 0.8
/** What a thing loses for every further word of its name, so that of two that are called so the plainer comes first. */
const FURTHER = 0.005

/** What the query asks of every hit, as a test of one. */
export function conditionOf({ kind, family, brightness, seconds }: CatalogueQuery) {
  const within = (value: number | undefined, range?: readonly [low: number, high: number]) =>
    range === undefined || (value !== undefined && value >= range[0] && value <= range[1])
  return (entry: CatalogueEntry): boolean =>
    (kind === undefined || entry.kind === kind) &&
    (family === undefined || entry.family === family) &&
    within(entry.facts?.brightness, brightness) &&
    within(entry.facts?.seconds, seconds)
}

const rounded = (share: number): number => Number(share.toFixed(3))

/** The share of the wishes that an entry meets. Under 0 it is more of what is not wanted than of what is. */
function scoreOf(index: number, entry: CatalogueEntry, request: Request, met: readonly Meeting[]) {
  const { wishes, kind, isMood } = request
  let all = kind === undefined ? 0 : KIND
  let sum = kind === entry.kind ? KIND : 0
  wishes.forEach(({ weight, against }, n) => {
    all += against ? 0 : weight
    sum += (against ? -weight : weight) * met[n].grades[index]
  })
  const plain = 1 - FURTHER * Math.min(8, entry.name.split(' ').length - 1)
  const worth = isMood && entry.kind !== 'sound' ? plain * NO_SOUND : plain
  return (all === 0 ? sum : sum / all) * worth
}

/**
 * What a text is the whole name of, and how well that is what it asks for.
 * Whoever says one means what is called so, whatever else its words could mean,
 * and who makes a slip in one still does. A short one may be another word.
 */
function calledSo(
  text: string,
  listing: Listing,
  calledBy: (name: string) => readonly number[],
): {
  readonly indexes: readonly number[]
  readonly meets: number
  readonly whyOf: (entry: CatalogueEntry) => string
} {
  const exact = calledBy(text)
  if (exact.length > 0) return { indexes: exact, meets: 1, whyOf: () => `named ${text}` }
  const meant = namesMeant(text, listing).filter(({ name }) => calledBy(name).length > 0)
  const isSure = meant.at(0)?.isDoubted === false
  const all = (isSure ? meant.slice(0, 1) : meant).flatMap(({ name }) => calledBy(name))
  return {
    indexes: [...new Set(all)],
    meets: isSure ? 1 : all.length > 0 ? WORTH.doubted : 0,
    whyOf: ({ name }) => `named ${name}, the nearest to ${text}`,
  }
}

const NOTHING_UNWANTED: Unwanted = { isOut: () => false, beside: () => 0 }

/**
 * Finds in a list of things by ordinary words: the same for the bank, for a
 * pack and for what a host adds. Every hit holds what the query asks beside its
 * words, and there are hits as long as anything holds it. What is `unwanted` is
 * passed over, and what is played by the same instrument comes later.
 */
export function searchCatalogue(
  entries: readonly CatalogueEntry[],
  query: CatalogueQuery,
  unwanted: Unwanted = NOTHING_UNWANTED,
): CatalogueFound {
  const { text = '', limit = 8, kind } = query
  const listing = listingOf(entries)
  const request = readRequest(text, listing, kind)
  const { wishes, asked } = request
  const met = wishes.map((wish) => meetingOf(wish, request, listing))
  const askedMet = met.filter((_, n) => asked.includes(wishes[n]))
  const isAsked = conditionOf(query)
  const holds = (entry: CatalogueEntry): boolean => isAsked(entry) && !unwanted.isOut(entry)
  const inOrder = (all: readonly Ranked[]): Ranked[] =>
    [...all].sort((a, b) => b.score - a.score || a.index - b.index)
  const graded = inOrder(
    entries.flatMap((entry, index) =>
      holds(entry) ? { index, score: scoreOf(index, entry, request, met) } : [],
    ),
  )
  const isCalled = met.map(
    ({ by }) =>
      (index: number) =>
        by[index]?.called !== undefined,
  )
  const words = wishes.flatMap((wish, n) => {
    if (wish.against) return []
    // The choir that a bell is heard in is not what is asked for.
    const isAside = wish.of === 'thing' && !asked.includes(wish)
    const said = isAside ? [] : wish.ways.map(({ said, meant = said }) => meant)
    return { said, isCalled: isCalled[n] }
  })
  const outright = namedOutright(words, graded, listing, entries)
  const ranked = inOrder(
    graded.map((rank) => ({ ...rank, score: outright.get(rank.index)?.score ?? rank.score })),
  )
  const isMet = ({ grades }: Meeting) => ranked.some(({ index }) => grades[index] > NOT_MET)
  const unmet = wishes.flatMap(({ ways, against }, n) =>
    against || isMet(met[n]) ? [] : ways.map(({ said }) => said),
  )
  const {
    indexes,
    meets: worth,
    whyOf,
  } = calledSo(text, listing, (name) =>
    listing
      .calledBy(name)
      .filter((index) => holds(entries[index]))
      .sort((a, b) => unwanted.beside(entries[a]) - unwanted.beside(entries[b])),
  )
  // What may be another word is only the nearest where nothing else is nearer.
  const named = (ranked.at(0)?.score ?? 0) <= worth ? indexes : []
  // "Could you do that?" asks for nothing, and a sound effect is a kind of thing.
  const unused = worth === 1 ? [] : wishes.length > 0 || request.kind ? unmet : plainWords(text)
  // Nothing has any of it, so what is spelt most like it is the nearest there is.
  if (unused.length > 0 && ranked.at(0)?.score === 0) spell(ranked, entries, text, limit)
  const others = ranked.filter(({ index }) => !named.includes(index))
  const first = named.slice(0, limit).map((index): CatalogueHit => {
    const entry = entries[index]
    return { entry, score: worth, meets: worth, why: [whyOf(entry)] }
  })
  const isOpen = wishes.every(({ against }) => against)
  /** How well an entry is what is asked for. What a word names outright is so as what it stands before. */
  const meetsOf = (index: number, score: number): number => {
    const { index: beside = index } = outright.get(index) ?? {}
    const its = askedMet.map(({ grades }) => Math.max(grades[index], grades[beside]))
    return its.length === 0 ? score : Math.max(...its)
  }
  const chosen = mixed(others, entries, limit - first.length, isOpen, unwanted)
  const further = chosen.map(({ index, ...rank }) => {
    const entry = entries[index]
    const score = Math.max(0, rank.score)
    const why = met
      .flatMap(({ grades, by }, n) => {
        const how = by[index]
        const { weight, against } = wishes[n]
        return how && !against && grades[index] > NOT_MET
          ? { worth: weight * grades[index], said: reasonOf(entry, how) }
          : []
      })
      .sort((a, b) => b.worth - a.worth)
      .map(({ said }) => said)
    const meets = meetsOf(index, score)
    return { entry, score: rounded(score), meets: rounded(meets), why: [...new Set(why)] }
  })
  return { hits: [...first, ...further], unused: [...new Set(unused)] }
}
