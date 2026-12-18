// What somebody says is wrong with a sound: that it is so ("the bass is muddy"),
// that it is too much so ("it is too clean"), or that it has none of something
// ("the drums have no punch"). Whoever says that has the sound, and asks for what
// mends it, so each of these is read as that (`faults.ts`). It takes more than
// the words: "a piano that is not too bright" is a wish for a piano, and "it was
// too dark to see" says nothing of a sound.

import {
  ARTICLE,
  articleOf,
  isChange,
  isCharacter,
  isPlace,
  isPlayed,
  isRoomy,
  isThing,
  littleOf,
  NOT,
  spokenOf,
  type Token,
  WANT,
  type Way,
  wayOf,
  WHOSE,
  words,
} from './sentence'
import { plainWords } from './stems'
import { mendingOf } from './thesaurus'

type Breath = readonly Token[]

/** That a sound is so, that it is too much so, that it is to be less so, or that it has none of it. */
type Told = 'so' | 'too' | 'less' | 'none'

/** What something is said of. */
interface About {
  /** The sound, where it is named and not only pointed at. */
  readonly way?: Way
  /**
   * Whether somebody wants it ("I need a bass"), only names it ("a bass"), or it
   * is there ("the bass").
   */
  readonly is?: 'wanted' | 'named' | 'there'
}

/** What was said in one breath so far, as it stands before the next word. */
interface State {
  readonly about: About
  readonly told?: Told
  /** Whether what comes is not so. */
  readonly isNot: boolean
}

// Those of the words that say nothing of a sound (`NOTHING`) that say how the others are said of it.
const IS: ReadonlySet<string> = new Set([
  ...words('is are its thats theyre theres sound sounds sounding feel feels seem seems'),
  ...words('gets getting have has hear'),
  ...['come out', 'comes out', 'came out', 'come across', 'comes across', 'came across'],
  ...['turns out', 'turned out', 'end up', 'ends up', 'ended up'],
])
const LACKS = words('lack lacks lacking lacked missing need needs should must more add adds')
/** Those that are said of what is named, and "there should be a bell" names nothing that is there. */
const SHOULD = words('should must')
const CAN = words('can could')
/** "It could be brighter", "it could use some air", and "it could go back a bit". */
const COULD = words('be use go come sit')
const ASKER = words('i we you')
/** What says how a sound is that is not to be so: "the piano shouldn't sound harsh". */
const SHOULDNT = words('shouldnt mustnt')
const LESS: ReadonlySet<string> = new Set([
  ...words('less fewer remove removes removing reduce reduces reducing rid'),
  ...[...SHOULDNT, 'too much', 'too many'],
])
/** What is so of a sound that has too much of what comes after: "the voice is drowned in reverb". */
const FULL: ReadonlySet<string> = new Set(['full of', 'drowned in', 'drowning in', 'swimming in'])
/** Between two things that a sound has none of: "no punch and no weight". */
const JOINS = words('and or')
const IT = words('it its this that these those them thats theyre')
const ALL = words('everything thing track song mix master recording recordings audio sample')
/** A recording is there, and a song may still be written. */
const RECORDED = words('mix master recording recordings audio sample')
/** Before what a sound is to become: "make the drums sound weak". */
const MAKE = words('make makes making get give let turn turns turning need want wants')
/** Of where a sound seems to be: "it sounds like it was recorded in a cave". */
const SOUNDS = words('sound sounds sounding feel feels')
const LIKE = words('like as')
const IN = words('in on from of')
const ONE = words('a an')
const ANYTHING = words('something anything')
/** Between what is wanted and what it is to do. */
const THAT = words('that to which')
/** What says that a faulty sound is to be mended, wherever it is named: "something against a muddy bass". */
const MENDING = words('fix fixes fixing repair against effect effects plugin plugins fx')
/** What is there to mend something: "a plugin against hum". */
const MENDERS: ReadonlySet<string> = new Set([...ANYTHING, ...MENDING])
/** What somebody calls what is not wanted: "the snare has an ugly ring". */
const UGLY = words(
  'ugly nasty bad awful horrible terrible annoying irritating unpleasant unwanted weird strange',
)
/** The words between that leave what is said as it is: "is a bit too dark", "have a lot of hiss", "thin and weak". */
const AMONG: ReadonlySet<string> = new Set([
  ...UGLY,
  ...words('a an bit lot of much very so really just quite rather pretty somewhat slightly'),
  ...words('always often be being to all some any and or also can could like as'),
  ...['kind of', 'sort of', 'little bit', 'not only', 'not just'],
])

/** What is done to a part of a sound to have more of it, and less: "boost the highs", "cut the low end". */
const RAISE = words(
  'more missing add adds adding boost boosts boosting push lift lifts lifting raise raises raising ' +
    'increase increasing enhance enhancing',
)
const LOWER = words(
  'less fewer rid reduce reducing remove cut cuts cutting kill lowers lowering trim trims trimming ' +
    'tame tames taming shave decrease',
)
/** Before an article the same, and else how something is: "quiet the hiss", and "a clean bass". */
const HUSH = words('lower quiet quieten silence hush mute clean filter')
/** What is done both ways, as the word behind it says: "turn the bass down". */
const MOVE = words('turn turns bring brings push pull take takes get roll rolls dial')
const UP = words('up')
const DOWN = words('down off back away out')
/** What says something of a sound that somebody tells of, and nothing anywhere else: "it needs to go back". */
const PARTS: ReadonlyMap<string, Way> = new Map(
  ['top', 'bottom', 'back', 'behind', 'forward', 'away'].map((said) => [
    said,
    { said, doubted: false, stems: [], senses: [] },
  ]),
)
const BEFORE = words('the my your his her their some of more a an bit up out down off back away')

/** Whether one of these words stands anywhere in what was said. */
const says = (some: readonly (Token | undefined)[], list: ReadonlySet<string>): boolean =>
  some.some((token) => list.has(littleOf(token)))

/**
 * "Boost the highs" as "more highs", and "roll off the low end" as "less low end".
 * "Something that cuts the lows" is wanted for that and for nothing else.
 */
function dosed(breath: Breath): Breath {
  const read = [...breath]
  let from = 0
  for (const [at, token] of breath.entries()) {
    const behind = breath.slice(at + 1)
    const far = behind.findIndex((each) => !BEFORE.has(spokenOf(each)))
    // "Take the breaths out" may have "breaths out" as one phrase.
    const [verb, ...near] = [token, ...behind.slice(0, far + 2)].map(spokenOf).join(' ').split(' ')
    const isMoved = (way: ReadonlySet<string>) =>
      MOVE.has(verb) && near.some((word) => way.has(word))
    // "Bring out the highs" is more of them, and whatever else is taken out is less.
    const isShown = verb === 'bring' && near.includes('out')
    const isHushed = HUSH.has(verb) && far > 0
    const isLess = LOWER.has(verb) || isHushed || (isMoved(DOWN) && !isShown)
    if (far < 0 || !(isLess || isShown || RAISE.has(verb) || isMoved(UP))) continue
    const said = spokenOf(behind[far])
    if (!mendingOf([...(isLess ? [] : ['no']), ...plainWords(said)])) continue
    read[at] = { little: isLess ? 'less' : 'more' }
    const [what, link] = [breath[at - 2], breath[at - 1]].map(littleOf)
    if (ANYTHING.has(what) && THAT.has(link)) from = at
  }
  return read.slice(from)
}

/** How what comes after a little word is said, where the word itself decides that. */
function toldBy(
  { about, told, isNot }: State,
  breath: Breath,
  at: number,
): Told | 'not' | undefined {
  const word = littleOf(breath[at])
  const sofar = breath.slice(0, at)
  if (LESS.has(word) || (told === 'so' && FULL.has(word))) return 'less'
  if (word === 'too' || word === 'far too') return isNot ? 'not' : 'too'
  const isThere = about.is === 'there'
  const isToBe = COULD.has(word) && says(sofar, CAN) && isThere
  if (LACKS.has(word) || isToBe || (word === 'enough' && isNot)) return 'none'
  if (!NOT.has(word)) return undefined
  // "Is not bright", and "a piano that is not bright" is looked for.
  const isShort = word.endsWith('nt') && isThere
  // "No punch and no weight" is without both, and "no punch, I want no reverb" asks for none.
  const isAgain =
    told === 'none' && (word === 'nor' || at === 0 || JOINS.has(littleOf(breath[at - 1])))
  const next = isAgain ? breath.slice(at).map(wayOf).find(Boolean) : undefined
  const isLacked = next !== undefined && mendingOf(['no', ...saidIn(next)]) !== undefined
  return told === 'so' || isShort || isLacked ? 'none' : 'not'
}

/** What a little word makes of what was said before it. */
function after(state: State, breath: Breath, at: number): State {
  const word = littleOf(breath[at])
  const sofar = breath.slice(0, at)
  const { about, isNot } = state
  // "It needs something dark" asks for that.
  if (ANYTHING.has(word)) return { ...state, about: { is: 'wanted' }, told: undefined }
  // "Something against hiss, hum or crackle" says what is wrong.
  const isAgainst = word === 'against' && says([breath[at - 1]], MENDERS)
  if (isAgainst) return { ...state, about: { is: 'there' }, told: 'so' }
  // "I need warm strings" says nothing of what was told before it.
  if (word === 'need' && (at === 0 || says(sofar, ASKER)))
    return { ...state, about: {}, told: undefined }
  if (SHOULD.has(word) && about.is === undefined) return state
  const by = toldBy(state, breath, at)
  const isNotSo = isNot || (NOT.has(word) && !SHOULDNT.has(word))
  if (by) return { ...state, told: by === 'not' ? undefined : by, isNot: isNotSo }

  const isNamed = ALL.has(word) || (word === 'sound' && WHOSE.has(littleOf(breath[at - 1])))
  const isSaid = IS.has(word) && !isNamed && !isNot
  const told = isSaid ? (state.told ?? 'so') : state.told
  if ((isNamed || IT.has(word)) && about.is !== 'wanted') {
    // "It is too hot and it hisses" does not say that it hisses too much.
    const isAgain = word === 'it' && told === 'too'
    // "The guitar sounds like it is in a cave" is about the guitar to its end.
    const what = about.is === 'there' ? about : ({ is: 'there' } as const)
    return { ...state, about: what, told: isAgain ? undefined : told }
  }
  const isOf = told === 'less' && (WHOSE.has(word) || DOWN.has(word))
  const goesOn = isSaid || AMONG.has(word) || told === 'none' || isOf
  return { ...state, told: goesOn ? told : undefined }
}

/** Whether a thing that is named is there, or wanted. */
function hadAs(breath: Breath, at: number): About['is'] {
  const article = articleOf(breath, at)
  // "Vocals are boxy" is said of those there are.
  const isSaid = IS.has(littleOf(breath[at + 1])) && !ONE.has(article)
  if (WHOSE.has(article) || isSaid) return 'there'
  return says(breath.slice(0, at), WANT) ? 'wanted' : 'named'
}

const saidIn = ({ said, meant = said }: Way): string[] => plainWords(meant)

/** Whether a thing is named, beside what is spoken of, that is not there yet: whoever names one asks for that. */
const isElse = (breaths: readonly Breath[], but: readonly (Way | undefined)[]): boolean =>
  breaths.some((breath) =>
    breath.some((token, at) => {
      const way = wayOf(token)
      if (!way || but.includes(way) || !isThing(way) || isCharacter(way)) return false
      // "Thin and clicky" are two things that are wrong.
      if (mendingOf(saidIn(way))) return false
      return isPlace(way) || !WHOSE.has(articleOf(breath, at))
    }),
  )

/** Whether what stands there is said to be in a sound that is there: "in the voice", "at the start of my recording". */
function isInSound(breath: Breath, at: number): boolean {
  const [first, second, third] = [1, 2, 3].map((n) => breath[at + n])
  const isNamed = WHOSE.has(littleOf(second)) && isPlayed(wayOf(third))
  return (IN.has(littleOf(first)) && isNamed) || says(breath, RECORDED)
}

/**
 * Whether a breath says what a sound does: "the snare hurts my ears" and "the
 * organ covers the choir", but not "it hisses", which may be said of a snake.
 */
const isDone = ({ way: sound, is }: About, breath: Breath, at: number): boolean =>
  is === 'there' && isPlayed(sound) && wayOf(breath[at - 1]) === sound

/** A word that may be a complaint, with what is around it. */
interface Suspect {
  readonly way: Way
  readonly about: About
  /** Whether it is said of the thing behind it, which is to be mended: "something against a muddy bass". */
  readonly isFor: boolean
  /** Whether it is said to be in a sound, and that is not named before it: "a hiss in the voice". */
  readonly isIn: boolean
  /** Whether it is wanted by nobody: it is known for nothing else, or is called ugly. */
  readonly isOnly: boolean
  /** Whether nothing is asked for beside it. */
  readonly isAlone: boolean
  /** Whether it is said to be what is not so: "I don't want it to sound weak". */
  readonly isNot: boolean
}

/** What the word at a place tells of a sound, or undefined where that is nothing to be mended. */
function toldAt(
  suspect: Suspect,
  before: Told | undefined,
  breath: Breath,
  at: number,
): Told | undefined {
  const { way, about, isFor, isIn, isOnly, isAlone, isNot } = suspect
  if (isIn && littleOf(breath[at - 1]) === 'no') return 'none'
  const isFault = isOnly && isAlone && mendingOf(saidIn(way))?.some(({ seldom }) => !seldom)
  const isOrder = says(breath.slice(0, at), MAKE)
  const isUnwanted = isOrder && isNot
  const told =
    before ?? (isFor || isFault || isUnwanted || isDone(about, breath, at) ? 'so' : undefined)
  // "The song needs a bass" asks for one, and what needs more bass is thin.
  if (told === 'none' && isPlayed(way) && ONE.has(articleOf(breath, at))) return undefined
  if (told !== 'so') return told
  // "The voice and the synth are fighting" says what is wrong, and "the knights are fighting" what they do.
  const isDeed = about.way && !isPlayed(about.way) && !isChange(about.way)
  // "Make the drums sound weak" asks for that.
  return isDeed || (isOrder && !isFor && !isNot) ? undefined : told
}

/** Whether what is told is told of a sound there is. "I need a bass that is thin" asks for one. */
function isOfOneThere({ about, isIn, isAlone }: Suspect, told: Told, isSure: boolean): boolean {
  const { way: sound, is } = about
  if (sound) return (told === 'too' && is !== 'wanted') || (is === 'there' && (isSure || isAlone))
  return isIn || (isAlone && (is === undefined ? isSure : is !== 'wanted'))
}

/** Whether a sound that is there seems to be in a room: "my guest sounds like he is in a cave". */
function isInRoom({ way, about }: Suspect, before: Told | undefined, sofar: Breath): boolean {
  // "It should sound like it is in a cave" asks for one, and so does whoever has it made so.
  const isWanted = before === 'none' || says(sofar, MAKE) || littleOf(sofar[0]) === 'have'
  const isLike = says(sofar, SOUNDS) && says(sofar, LIKE)
  return isRoomy(way) && about.is === 'there' && isLike && !isWanted
}

const SAID: Readonly<Record<Told, string>> = { so: '', too: 'too ', less: 'too ', none: 'no ' }

/** What stands there as what mends it, or undefined where it is no complaint. */
function complaintAt(
  { about, told: before, isNot }: State,
  breaths: readonly Breath[],
  [breath, at, way]: readonly [breath: Breath, at: number, way: Way],
  isMending: boolean,
): Token | undefined {
  const suspect: Suspect = {
    ...{ way, about, isNot },
    isFor: isThing(wayOf(breath[at + 1])) && (isMending || says(breath, MENDING)),
    isIn: about.way === undefined && isInSound(breath, at),
    isOnly: way.senses.length === 0 || UGLY.has(spokenOf(breath[at - 1])),
    isAlone: !isElse(breaths, [way, about.way]),
  }
  const isRoom = isInRoom(suspect, before, breath.slice(0, at))
  const told = isRoom ? 'so' : toldAt(suspect, before, breath, at)
  if (told === undefined) return undefined
  const isSure = told !== 'so' || suspect.isIn || suspect.isOnly || isRoom
  const what = isRoom ? ['reverb'] : saidIn(way)
  const senses = mendingOf([...(told === 'none' ? ['no'] : []), ...what]) ?? []
  const meant = senses.filter(({ seldom }) => !seldom || isSure)
  if (meant.length === 0) {
    // What no row of the faults has can still be what there is too much of, or none.
    const isSuch = isCharacter(way) || isChange(way) || isRoomy(way)
    return told !== 'so' && !isPlayed(way) && isSuch && isOfOneThere(suspect, told, isSure)
      ? { way, against: told !== 'none' }
      : undefined
  }
  if (!suspect.isFor && !isOfOneThere(suspect, told, isSure)) return undefined
  const said = SAID[told] + way.said
  return { way: { said, doubted: way.doubted, stems: [], senses: meant }, against: false }
}

/**
 * "The reverb is too much" as "the too much reverb is", "the top is missing" as
 * "the missing top is", "not loud enough" as "not enough loud", and "too far
 * forward" as "too forward".
 */
function turned(said: Breath): Breath {
  const breath = said.filter(
    (token, at) => spokenOf(token) !== 'far' || !PARTS.has(littleOf(said[at + 1])),
  )
  const at = breath.findIndex((token) => littleOf(token) === 'enough')
  if (at > 0 && wayOf(breath[at - 1]))
    return [...breath.slice(0, at - 1), breath[at], breath[at - 1], ...breath.slice(at + 1)]
  const last = breath.at(-1)
  // "The reverb on the voice is too much" is said of the reverb.
  const isWithin = (n: number) => says([breath[n - 1], breath[n - 2]], IN)
  const isNamed = (token: Token, n: number) =>
    (wayOf(token) !== undefined || PARTS.has(littleOf(token))) && !isWithin(n)
  const named = breath.map(isNamed).lastIndexOf(true)
  const isLast = last && named >= 0 && ['too much', 'missing'].includes(littleOf(last))
  return isLast ? [...breath.slice(0, named), last, ...breath.slice(named, -1)] : breath
}

/** A request with each complaint in it read as what mends it, whether there is one, and of which sounds. */
export function mended(
  said: readonly Breath[],
  isMending: boolean,
): { readonly breaths: Breath[]; readonly asked: boolean; readonly changed: readonly Way[] } {
  const changed: Way[] = []
  const mends = new Set<Token | undefined>()
  let state: State = { about: {}, isNot: false }
  const breaths = said.map((breath) => dosed(turned(breath)))
  const read = breaths.map((breath) => {
    state = { ...state, isNot: false }
    return breath.map((token, at): Token => {
      const way = wayOf(token) ?? (state.told && PARTS.get(littleOf(token)))
      if (!way) {
        state = after(state, breath, at)
        return token
      }
      const { about, told } = state
      const mend = complaintAt(state, breaths, [breath, at, way], isMending)
      if (mend) {
        mends.add(mend)
        if (about.way) changed.push(about.way)
      } else if (isThing(way) && !isPlace(way)) {
        // "The kick is all click and no body" is still about the kick.
        const isSaidOf = told && (isCharacter(way) || !ARTICLE.has(articleOf(breath, at)))
        if (!isSaidOf) state = { ...state, about: { way, is: hadAs(breath, at) }, told: undefined }
      }
      state = { ...state, isNot: false }
      return mend ?? token
    })
  })
  // An ugly ring is to go, and nothing is to be ugly.
  const isUgly = (token: Token, next?: Token) => UGLY.has(spokenOf(token)) && mends.has(next)
  const wanted = read.map((breath) =>
    breath.map((token, at) =>
      isUgly(token, breath[at + 1]) ? { little: spokenOf(token) } : token,
    ),
  )
  return { breaths: wanted, asked: mends.size > 0, changed }
}
