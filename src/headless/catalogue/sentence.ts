// The words of a request as they stand together: which phrases they are, which
// of them belong to one thing, and what that is about. "Old piano in an empty
// room" is about a piano, whatever else is in it, and "a swarm of bees" about
// bees.

import { NOTHING } from './characters'
import { plainWords, stemOf, stemsOf } from './stems'
import { inFull, LONGEST, mendingOf, saysNothing, type Sense, sensesOf } from './thesaurus'
import { type CatalogueFamily } from './types'

/** One way to read a word or a phrase of a request. */
export interface Way {
  /** As it was said. */
  readonly said: string
  /** What it was taken for, where nothing has it as it was written. */
  readonly meant?: string
  /** Whether it may as well have been a word that nothing has. */
  readonly doubted: boolean
  readonly stems: readonly string[]
  /** What it can stand for. None for a word that is only looked for as it is. */
  readonly senses: readonly Sense[]
}

export interface Spelt {
  readonly said: string
  /** The word it was taken for, or itself. */
  readonly word: string
  readonly doubted?: boolean
}

/** A word or a phrase that says something, or a little word. */
export type Token = { readonly little: string } | { readonly way: Way; readonly against: boolean }

/** A set of the words in a text. */
export const words = (list: string): ReadonlySet<string> => new Set(list.split(' '))

// Those of the words that say nothing of a sound (`NOTHING`) that say how the others stand together.
/** What leads to what is asked for, in a text that tells a story first: "I need", "I'd like". */
export const WANT = words('something anything need want give looking find id')
export const ARTICLE = words('a an some the my your our his her their this that these those')
/** Before what is there already: "the bass" is, and "a bass" is looked for. */
export const WHOSE = words('the my your our his her their this that these those all every')
const ONE = words('a an')
const AND = words('and or')
/** What helps a word to say what happened, and says nothing by itself. */
const HELPS = words('is are was were has have been')
export const NOT: ReadonlySet<string> = new Set([
  ...words('no not without nothing never nobody isnt arent doesnt dont less except'),
  ...['anything but', 'other than'],
])
/** What begins something else after what there is to be none of: "no drums in a large hall", "not dark but warm". */
const NO_MORE = words(
  'but just only that which so because in at on from by with under through behind into for while when',
)
/** What is said of the next word alone: "a less bright piano" is a piano, and "no bright piano" is none. */
const DEGREE = words('less too')
/** What is done to an instrument to play it. Whatever else is done to one changes how it sounds. */
const PLAY: ReadonlySet<string> = new Set(
  [
    ...words(
      'hit strike strum pluck pick bow blow beat ring tap knock shake scrape rub brush roll',
    ),
    ...words('stab slap sing swell hold fade struck beaten sparkle twinkle glitter tinkle'),
  ].map(stemOf),
)
/** The words that begin what stands apart from those before it: "in the distance", and where something is. */
const APART = words(
  'in at on from by with under through behind next out off over inside outside outdoors down up across around below between upstairs downstairs underwater',
)
/** The words before what says only where something is heard, when, or what it is for. */
const WHERE: ReadonlySet<string> = new Set([
  ...APART,
  ...words('for of to into like about as when while during before after against among within'),
])
/** The words before what is there already, where something else is to go with it: "something warm under the voice". */
const BESIDE: ReadonlySet<string> = new Set([
  ...words('under underneath beneath below behind above over beside alongside between'),
  ...['on top of', 'go with', 'goes with'],
])
/** What a thing does: a roar is a roar, and an engine's roar is an engine. */
const NOISES: ReadonlySet<string> = new Set(
  [
    ...words('hum buzz rumble roar growl howl hiss screech squeal squeak creak crackle rattle'),
    ...words('rustle whistle thud thump crack crash bang clink clank pop slam blast drop fall'),
    ...words('cry scream shriek moan groan whine chirp chatter chug shot start'),
    ...words('gasp laugh giggle sigh cheer cough sneeze sniff snore'),
  ].map(stemOf),
)
/**
 * What something does, as it is said of one. Some of these are things of their
 * own: a train leaves, and leaves rustle.
 */
const ACTS = words(
  'flies leaves sinks dies breaks blows sings hits kicks throws strikes knocks bangs opens closes shuts ' +
    'rips tears cuts pours shakes lands jumps rolls swings fires shoots burns tolls draws',
)
/** What something did, as a story tells it, or what was done to it. The others of these end in "-ed". */
const PAST = words('flew sank died broke blew sang threw thrown struck tore shook drew swung shut')
/** Who does something, and is not what is heard where it is done to a thing: "a monk strikes a bell" is a bell. */
const PEOPLE = words(
  'kid kids child children baby monk monks soldier soldiers knight witch wizard singer cook ghost robot',
)
/** What notes are played as: "tape chords" are chords, and tape is what they go through. */
const AS_NOTES: ReadonlySet<string> = new Set(
  [...words('lead arp arpeggio arpeggiated chord stab strum')].map(stemOf),
)
/** What a place is made of, and not what sounds in it. */
const MADE_OF = words('wood wooden stone glass brick concrete metal steel iron tin marble')
/** What makes a sound ring as it would in a place, and is none. */
const REVERBS = words('reverb reverberation verb plate spring springy shimmer gated convolution')
const NOISE = stemOf('noise')
/** Words that end like what something does or did, and are none. */
const NO_DEEDS = words(
  'ceiling clothing evening landing lightning meeting moped morning ping ring spring string swing wedding wing',
)

// --- What a word can be -----------------------------------------------------------------

const PLAYED: ReadonlySet<CatalogueFamily> = new Set<CatalogueFamily>([
  ...(['pad', 'drone', 'strings', 'organ', 'voice', 'keys', 'plucked', 'wind'] as const),
  ...(['bell', 'texture', 'bass', 'drums'] as const),
])
/** How something sounds, and no instrument: whatever is named beside it may be what sounds so. */
const SOUNDING: ReadonlySet<CatalogueFamily> = new Set(['pad', 'drone', 'texture'])
const CHANGING: ReadonlySet<CatalogueFamily> = new Set(['space', 'echo', 'colour'])

/** Whether a family is of what a part plays. */
export const isPlayedFamily = (family: CatalogueFamily): boolean => PLAYED.has(family)
/** Whether a family is of what changes how a sound sounds. */
export const isChangingFamily = (family: CatalogueFamily): boolean => CHANGING.has(family)

const some = (way: Way | undefined, is: (sense: Sense) => boolean): boolean =>
  way?.senses.some(is) ?? false

/** Whether the tables have it. */
export const isKnown = (way?: Way): boolean => some(way, () => true)
export const isThing = (way?: Way): boolean => some(way, ({ of }) => of === 'thing')
/** Whether it can be said of a thing: "falling" is a sound, and how a melody goes. */
export const isCharacter = (way?: Way): boolean => some(way, ({ of }) => of === 'character')
/** Whether it is something that is played, and not only seldom: a tape is a machine, and can be an instrument. */
export const isPlayed = (way?: Way): boolean =>
  some(way, ({ of, families, seldom }) => of === 'thing' && !seldom && PLAYED.has(families[0]))
/** Whether somebody may be heard in it: talking is, and is nothing that is played. */
const isVoiced = (way: Way): boolean =>
  some(way, ({ of, families }) => of === 'thing' && families.includes('voice'))
/** Whether it is likeliest a thing of this family. */
const isOf = (way: Way | undefined, family: CatalogueFamily): boolean =>
  way?.senses[0]?.families[0] === family
/** Whether it is where something may sound, and nothing that does: a cave, and no reverb. */
export const isPlace = (way?: Way): boolean =>
  isOf(way, 'places') ||
  (isOf(way, 'space') && !way?.said.split(' ').some((word) => REVERBS.has(word)))
const isInstrument = (way?: Way): boolean =>
  // A stab and a swell are how one is played.
  !isCharacter(way) &&
  some(
    way,
    ({ of, families: [family] }) => of === 'thing' && PLAYED.has(family) && !SOUNDING.has(family),
  )
/** Whether it can be something that is heard by itself: no instrument, and nothing that changes one. */
const isByItself = (way?: Way): boolean =>
  some(
    way,
    ({ of, families: [family] }) =>
      of === 'thing' && (family === 'texture' || !(PLAYED.has(family) || CHANGING.has(family))),
  )
/** Whether it is what is done to an instrument to play it. */
export const isPlaying = (way?: Way): boolean => way !== undefined && PLAY.has(way.stems[0])
/** Whether it can be something that changes how a sound sounds. */
export const isChange = (way?: Way): boolean =>
  some(way, ({ families }) => CHANGING.has(families[0]))
/** Whether it can be what gives a sound a room, or repeats it. */
export const isRoom = (way?: Way): boolean =>
  some(way, ({ of, families }) => of === 'thing' && ['space', 'echo'].includes(families[0]))
/** Whether it can be heard of a sound that it was made there: a cave can, and is no reverb. */
export const isRoomy = (way: Way): boolean =>
  some(way, ({ families }) => families.includes('space'))
/** Whether it can be nothing else: an echo, but no click, which may be a fault and may be wanted. */
export const isOnlyChange = (way?: Way): boolean =>
  isChange(way) && !some(way, ({ families: [family] }) => family && !CHANGING.has(family))

// --- Phrases ----------------------------------------------------------------------------

export const wayOf = (token?: Token): Way | undefined =>
  token && 'way' in token ? token.way : undefined
export const littleOf = (token?: Token): string => (token && 'little' in token ? token.little : '')
/** The words of a token, whatever they are. */
export const spokenOf = (token?: Token): string => wayOf(token)?.said ?? littleOf(token)
/** Whether it begins with what says where something is. */
export const isApart = (spoken: string): boolean => APART.has(spoken.split(' ')[0])

/**
 * What is said in one breath as the longest phrases that the tables have, from
 * the last word to the first, since what a thing is stands at the end of its
 * name: a female vocal pad is a pad of voices, and no voice.
 */
export function tokensOf(breath: readonly Spelt[]): Token[] {
  const tokens: Token[] = []
  let end = breath.length
  while (end > 0) {
    let length = Math.min(LONGEST, end)
    let senses: readonly Sense[] | undefined
    let isIdle = false
    for (; length > 0; length -= 1) {
      const phrase = breath.slice(end - length, end).map(({ word }) => word)
      const isOfOne = length > 1 && DEGREE.has(breath[end - length - 1]?.word)
      if (isOfOne && sensesOf([phrase[0]])?.some(({ of }) => of === 'character')) continue
      // "The recording has stopped" is "recording stopped".
      const isPlain = (word: string, n: number) => n % (length - 1) === 0 || !HELPS.has(word)
      senses = sensesOf(phrase) ?? (length > 2 ? sensesOf(phrase.filter(isPlain)) : undefined)
      // "A kind of" says nothing, and a kind word does.
      isIdle = !senses && (length > 1 ? NOTHING.has(phrase.join(' ')) : saysNothing(phrase[0]))
      // "Hurts my ears" is said only of what is wrong. "No punch" is said of two words, and so is "the bass heavier".
      const last = phrase[length - 1]
      const isTwo = NOT.has(phrase[0]) || (last.endsWith('er') && !saysNothing(last))
      const isFault = length > 1 && !isTwo && mendingOf(phrase) !== undefined
      if (senses || isIdle || isFault) break
    }
    const said = breath.slice(end - Math.max(length, 1), end)
    const meant = said.map(({ word }) => word)
    if (isIdle) tokens.unshift({ little: meant.join(' ') })
    else {
      const full = inFull(meant[0])
      const way: Way = {
        said: said.map((each) => each.said).join(' '),
        ...(said.some((each) => each.said !== each.word) && { meant: meant.join(' ') }),
        // "Hevy drums" are heavy ones, since those are what people ask for.
        doubted: said.length === 1 && said[0].doubted === true,
        stems: stemsOf(meant.join(' ')),
        senses: senses ?? (full === undefined ? [] : (sensesOf(plainWords(full)) ?? [])),
      }
      tokens.unshift({ way, against: false })
    }
    end -= said.length
  }
  return negated(tokens.map(asSound).map(doneTo))
}

/** Takes a noise for a sound, where what makes it is named: "a clicking noise" clicks, and "noise under a pad" is noise. */
function asSound(token: Token, at: number, all: readonly Token[]): Token {
  if (wayOf(token)?.stems.join() !== NOISE || wayOf(all[at + 1])) return token
  const isNamed = all.some((other) => other !== token && isByItself(wayOf(other)))
  return isNamed ? { little: 'sound' } : token
}

/**
 * Takes what something is done to for a thing, where it can be one: who "opens
 * the gate" opens no noise gate, and "a plate thrown" is no reverb.
 */
function doneTo(token: Token, at: number, all: readonly Token[]): Token {
  if ('little' in token) return token
  const [before, next] = [wayOf(all[at - 2]), wayOf(all[at + 1])]
  const isDone =
    (ARTICLE.has(littleOf(all[at - 1])) && before !== undefined && isDoing(before)) ||
    (next !== undefined && isPast(next.said))
  const things = token.way.senses.filter(({ families }) => !CHANGING.has(families[0]))
  const isOther = isDone && things.some(({ of }) => of === 'thing')
  return isOther ? { ...token, way: { ...token.way, senses: things } } : token
}

/** Sets apart what there is to be none of. "Not bright but warm" is warm. */
function negated(tokens: readonly Token[]): Token[] {
  let scope: 'next' | 'all' | undefined
  /** Whether something was named since. */
  let isSaid = false
  return tokens.map((token) => {
    if ('way' in token) {
      const isMeant = scope === 'all' || (scope === 'next' && !isSaid)
      isSaid = true
      // "No reverb" says by itself what there is to be none of.
      return { ...token, against: isMeant && !NOT.has(token.way.said.split(' ')[0]) }
    }
    const { little } = token
    if (NOT.has(little) || little === 'too') {
      scope = DEGREE.has(little) ? 'next' : 'all'
      isSaid = false
    } else if (isSaid && scope === 'next') {
      if (AND.has(little)) isSaid = false
      else scope = undefined
    } else if (isSaid && NO_MORE.has(little)) scope = undefined
    return token
  })
}

/** The article of a thing, before the words for how it is: "my" of "my old piano". */
export function articleOf(tokens: readonly Token[], at: number): string {
  let n = at - 1
  while (isCharacter(wayOf(tokens[n]))) n -= 1
  return littleOf(tokens[n])
}

/** Phrases that stand together with none of the little words between them. */
export interface Run {
  readonly ways: Way[]
  /** Whether nothing stands before it but a comma. */
  readonly begins: boolean
  /** Whether it is another way to have what stands before it. */
  readonly or: boolean
  /** Whether it says where, when or what for: "in a forest", "for the battle". */
  readonly isWhere: boolean
  /** Whether it is there already, and something is to go with it. */
  readonly isThere: boolean
  /** Whether it is said to be what is wanted: "I need a harp". */
  readonly isWanted: boolean
  /** Whether it leads to what comes after it: "hitting a pipe", "a swarm of bees", "a tune on a harp". */
  leads: boolean
}

/** Whether what comes after a little word is what is asked for, and not what stands before it. */
function leadsTo({ ways, begins }: Run, little: string, next?: Way): boolean {
  const last = ways.at(-1)
  if (!last) return false
  // "Chords like an organ" are an organ's.
  if (little === 'like' && AS_NOTES.has(last.stems[0])) return isInstrument(next)
  const isSomething = isThing(next) && !isPlace(next)
  // What nobody knows, and stands between who does it and an article, is what he does.
  const isDeedOf = tellsDeed(last) || (ways.length > 1 && !isKnown(last))
  // "Hitting a pipe" is a pipe, and so is "a man hits a pipe". A car that hits one is a car.
  const isDone = isDeedOf && !ways.some(isHeard) && isSomething
  if (isDone && ARTICLE.has(little)) return true
  // "Bounce the echo" is an echo.
  if (begins && ways.length === 1 && little === 'the') return isSomething
  if (isInstrument(last)) return false
  // A swarm of bees is bees, and a choir of ghosts is a choir. A rhyme on a harp is a harp.
  return little === 'of' || (little === 'on' && !isChange(last) && (isDone || isInstrument(next)))
}

/** What is said in one breath, as it stands together. */
function runsIn(tokens: readonly Token[]): Run[] {
  const runs: Run[] = []
  let open: Run | undefined
  let or = false
  let isWanted = false
  /** The little words since the last that was none. */
  let between: string[] = []
  for (const [at, token] of tokens.entries()) {
    if ('little' in token) {
      // "Rain is hitting the tent" is "rain hits the tent".
      const does = wayOf(tokens[at + 1])
      if (open && does && isDoing(does) && HELPS.has(token.little)) continue
      between.push(token.little)
      const next = tokens
        .slice(at)
        .map(wayOf)
        .find((way) => way && !isCharacter(way))
      if (open) open.leads = leadsTo(open, token.little, next)
      open = undefined
      or ||= token.little === 'or'
      isWanted ||= WANT.has(token.little)
    } else if (!token.against) {
      const isAway = isApart(token.way.said)
      if (!open || isAway) {
        const before = runs.at(-1)
        // "A forest with birds and a stream" has the one as it has the other.
        const isAlso = before?.isWhere === true && between.some((word) => AND.has(word))
        // "The roar of a stadium" is a stadium, and "something small on a piano" a piano.
        const isLedTo = before?.leads === true
        // "When rain hits the tent" is when, to its last word.
        const isWithin = before?.isWhere === true && before.ways.slice(-1).some(tellsDeed)
        const isWhere =
          isAway || ((isAlso || isWithin || between.some((word) => WHERE.has(word))) && !isLedTo)
        const isBeside = between.some((word) => BESIDE.has(word)) || (isAlso && before.isThere)
        const isThere = isBeside && !between.some((word) => ONE.has(word))
        open = { ways: [], begins: runs.length === 0, or, isWhere, isThere, isWanted, leads: false }
        runs.push(open)
      }
      open.ways.push(token.way)
      or = false
      between = []
    }
  }
  return runs
}

/** What is wanted of what was said, as it stands together in each breath. */
export function runsOf(breaths: readonly (readonly Token[])[]): Run[] {
  const runs = breaths.flatMap(runsIn)
  const others = runs.filter(
    ({ isThere, ways }) => !isThere || !ways.some((way) => isPlayed(way) || isVoiced(way)),
  )
  const ways = others.flatMap((run) => run.ways)
  // "Something warm under the voice" is no voice, and "a pad under the voice" is a pad.
  const isMood = ways.some(isCharacter) && ways.every((way) => isCharacter(way) || !isThing(way))
  return isMood ? others : runs
}

const isDeed = (word: string): boolean =>
  (/^\w+ing$/.test(word) && !NO_DEEDS.has(word)) || ACTS.has(word) || NOISES.has(stemOf(word))
const isPast = (word: string): boolean =>
  (/^\w{2,}[^e]ed$/.test(word) && !NO_DEEDS.has(word)) || PAST.has(word)

/** Whether it is what something does: "ticking" is, and so is "falling down", but no clock ticking and no singing bowl. */
function isDoing(way: Way): boolean {
  const word = way.said.replace(/ (?:down|up|in|out|over|by|back|away|apart)$/, '')
  // "Deleted" is what a program tells, and a sound of its own.
  return isDeed(word) || (isPast(word) && !isOf(way, 'interface'))
}

/** Whether it tells that too, with who does it: "clock ticking". */
const tellsDeed = (way: Way): boolean =>
  isDoing(way) || isDeed(way.said.slice(way.said.lastIndexOf(' ') + 1))

/** Whether it is a thing that can be heard by itself, whatever it does to another. */
const isHeard = (way: Way): boolean =>
  isThing(way) && !isCharacter(way) && !isDoing(way) && !PEOPLE.has(way.said.split(' ')[0])

/**
 * How much of a run says what it is about. What comes after what something does
 * is where it does it, as in "dog barking street", or what it plays: "a choir
 * holding one note" is a choir. But "tape wobbling piano" is a piano all the
 * same, and "kids throwing stones" are stones.
 */
function partOf(ways: readonly Way[]): readonly Way[] {
  const does = ways.findIndex((way, at) => {
    const isTold = way.stems.length > 1 || ways.slice(0, at).some((before) => !isCharacter(before))
    // "A steam powered train" is a train, whatever was done to it.
    return isTold && tellsDeed(way) && !isPast(way.said)
  })
  if (does < 0) return ways
  const [before, after] = [ways.slice(0, does), ways.slice(does + 1)]
  const isPlayedThere = after.some(isPlayed) && !before.some(isInstrument)
  const isSomebody = before.length > 0 && !before.some(isHeard)
  const isDoneTo = isSomebody && after.some((way) => isThing(way) && !isPlace(way))
  return isPlayedThere || isDoneTo ? ways : ways.slice(0, does + 1)
}

/** Whether it says how an instrument before it is played: "a flute blown hard" and "a double bass slap". */
const isHowPlayed = (way: Way, before: readonly Way[]): boolean =>
  isPlaying(way) && before.some(isInstrument)

/**
 * What a run is about, leaving out some of it: the last thing in it, and what
 * something does or how it is only where nothing else is named.
 */
export function headOf({ ways }: Run, without: ReadonlySet<Way>): Way | undefined {
  const things = partOf(ways).filter(
    (way, at, all) => isThing(way) && !without.has(way) && !isHowPlayed(way, all.slice(0, at)),
  )
  const named = things.filter((way) => !isCharacter(way))
  const notes = things.at(-1)
  if (notes && AS_NOTES.has(notes.stems[0]) && !named.some(isPlayed)) return notes
  // What nothing stands before that could do it is a thing: "leaves blowing about".
  const sounding = named.filter((way, at) => !isDoing(way) || (at === 0 && ACTS.has(way.said)))
  const last = sounding.at(-1) ?? named.at(-1)
  // "Birds forest" are birds, and "clock bedroom" is a clock. "Drum room" is a room for the drums.
  const heard = sounding
    .filter((way) => !isOf(way, 'places') && !isOf(way, 'space') && !MADE_OF.has(way.said))
    .at(-1)
  if (heard && isPlace(last) && (isOf(last, 'places') || !isPlayed(heard))) return heard
  // "An alarm bell" is an alarm, whatever rings it, and "a cave echo" how it sounds in a cave.
  const of = isOf(last, 'bell') ? 'interface' : last?.stems[0] === 'echo' ? 'space' : undefined
  return (of && named.find((way) => isOf(way, of))) ?? last ?? things.at(-1)
}
