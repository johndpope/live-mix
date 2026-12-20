// What there is to put right in the music of a bank: what a player finds out after a minute,
// and whoever made it with tools does not. A bake and a rehearsal tell it alike, as a numbered
// list with the change to each, since what is only worth a look is seldom answered.

import { type JsonObject } from '../../core/json'
import { MUSIC } from '../../game/director'
import { type BankMusic, type GameBank } from '../../game/types'
import { type GapReport, type ToMend } from '../report/game'
import { gapMended, gapsSaid } from '../report/game-gaps'
import { rounded } from '../report/say'
import { listed } from '../names'
import { mapIn } from '../piece/change-mix'
import { amount, counted } from '../say'
import { ofTheGuide } from '../tools/guide-example'
import { comesAgainAfter, lastsOnce } from './comes-again'
import { gapsLeft, type MusicStrength, rangesMet } from './gaps'
import {
  BLANK,
  ENOUGH,
  LATE,
  longerRound,
  roomForMore,
  SHORT_ROUND,
  type Unwritten,
  type Wanted,
} from './longer-round'
import { type Thing, type WrittenPiece } from './thing'

/** How far a danger is brought over what is calm, and what is far enough where somebody chose it, in dB. */
const OVER_THE_CALM = 6
const FAR_ENOUGH = 3
/** Music that is over within this, in seconds, may be a tune that is heard once, where a bank has longer music beside it. */
const A_TUNE = 15
/** Music that the mix has this far under the rest makes room for a voice, in dB. What is less is a matter of taste. */
const FOR_A_VOICE = 6

/** Words of a name by which music is that of a danger. */
const DANGER = words(
  'storm danger dangerous battle fight fighting boss bossfight chase attack alarm alert combat ambush enemy enemies war raid siege pursuit hunt hunter hunters hunted threat panic',
)
/** Words with which it is the time before one or after it. */
const NOT_NOW = words('no not after before past over won lost aftermath')
/** Words of music that nobody stays with, and that no danger takes over from. */
const SOON_LEFT = words(
  'menu title pause credits alarm intro ending finale victory win won triumph fanfare defeat gameover',
)
/** Words of music that is lively or tense by what it is for, and no calm that a danger would stand out from. */
const NO_CALM = words(
  'race party dance festival tension tense suspense stealth sneaking escape hurry',
)

function words(all: string): ReadonlySet<string> {
  return new Set(all.split(' '))
}

function has(name: string, some: ReadonlySet<string>): boolean {
  const all = name
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .toLowerCase()
    .split(/[^a-z]+/)
  // Two of them can be written as one, as in `game_over`.
  return all.some((word, i) => some.has(word) || some.has(`${word}${all[i + 1] ?? ''}`))
}

/** Whether it is the music of a danger, by its name. */
const isDanger = ({ name }: { readonly name: string }): boolean =>
  has(name, DANGER) && !has(name, NOT_NOW)

/** Music of the bank that was found, with what the bank says of it. */
interface Its {
  readonly name: string
  readonly music: BankMusic
  readonly thing: Thing
}

/**
 * Music that may be a tune which is heard once: nobody wrote more of it, and more of other music.
 * A danger goes on until it is over, however little there is of its music.
 */
function tunesIn(all: readonly Its[]): ReadonlySet<Its> {
  const isSoonOver = ({ thing }: Its): boolean =>
    (thing.phrases?.() ?? []).reduce((sum, { seconds }) => sum + seconds, 0) < A_TUNE
  const short = all.filter(isSoonOver)
  return new Set(short.length < all.length ? short.filter((its) => !isDanger(its)) : [])
}

/** How long after it was asked for other music begins at the latest, where the longest section of what plays lasts so long. */
export const changesWithin = (longest: number): number =>
  MUSIC.dwell + Math.min(longest, MUSIC.wait) + MUSIC.gap

/** What came of the music once it was made, or was heard for this. Without it nothing is known of what a dial leaves of it. */
export interface MusicMade {
  /** How strong the music that was made is, by its name. */
  readonly strengths?: ReadonlyMap<string, MusicStrength>
  /** The holes that were heard in a rehearsal, which are told as a problem of that. */
  readonly heard?: readonly GapReport[]
  /** What is wrong with the notes: `clashesToMend` strikes the instruments for it. */
  readonly clashes?: readonly ToMend[]
}

/** All there is to put right, the heaviest first. */
export async function toMend(
  bank: GameBank,
  things: readonly Thing[],
  made: MusicMade = {},
): Promise<ToMend[]> {
  const all = things.flatMap((thing): Its[] => {
    const [name] = thing.names
    const music = thing.kind === 'music' ? bank.music?.[name] : undefined
    return music ? [{ name, music, thing }] : []
  })
  const isLeft = Object.keys(bank.music ?? {}).length > 1
  const tunes = tunesIn(all)
  const rounds = all
    .flatMap((its) => roundOf(its, isLeft, tunes.has(its)))
    .sort((a, b) => b.weight - a.weight)
  const lacksNotes = (its: Its): boolean =>
    [...gapsIn(its, bank, made), ...(made.heard ?? [])].some(
      ({ music, sections }) => music === its.name && sections.length > 0,
    )
  const told = await Promise.all(
    rounds.map((its, index) => roundToMend(its, rounds.slice(0, index), lacksNotes(its))),
  )
  return [
    ...gapsToMend(all, bank, made),
    ...(made.clashes ?? []),
    ...copiedToMend(all),
    ...dangerToMend(all, tunes),
    ...told,
    ...mixToMend(bank),
  ]
}

// --- Music that a dial leaves a hole in ----------------------------------------------------------

/** The holes of a piece of music that nobody was told of yet. */
function gapsIn(
  { name, music: { layers } }: Its,
  { dials }: GameBank,
  { strengths, heard }: MusicMade,
): GapReport[] {
  const strength = strengths?.get(name)
  return strength ? gapsLeft({ name, layers, dials, strength }, heard) : []
}

/**
 * All holes of a piece of music in one line, since the notes for one can be what another lacks.
 * It is one sentence, since a person is told no more than the first of each line.
 */
const gapsToMend = (all: readonly Its[], bank: GameBank, made: MusicMade): ToMend[] =>
  all.flatMap((its) => {
    const { name, music, thing } = its
    const gaps = gapsIn(its, bank, made)
    if (gaps.length === 0) return []
    const layers = rangesMet({ layers: music.layers, dials: bank.dials }, gaps)
    const sections = Object.fromEntries(
      gaps.flatMap((gap) => gap.sections.map((each) => [each.name, { play: BLANK }])),
    )
    return [
      {
        said: `${thing.path}: ${gapsSaid(gaps)}`,
        ...(Object.keys(layers).length > 0 && { change: { music: { [name]: { layers } } } }),
        how: `${gapMended(gaps, `They go into the bank as ${placeSaid(its, { sections })}`)}.`,
      },
    ]
  })

// --- Music that is an example of the guide -------------------------------------------------------

/** A piece that is written into a bank is never sent to the tool that says whose notes a piece has. */
const copiedToMend = (all: readonly Its[]): ToMend[] =>
  all.flatMap((its) => {
    const { written, path } = its.thing
    if (!written) return []
    const names = Object.keys(mapIn(written.document, 'sections'))
    const sections = Object.fromEntries(names.map((name) => [name, BLANK]))
    return ofTheGuide(written.document, path).map(({ said, how }) => ({
      said,
      how: `${how} They go into the bank as ${placeSaid(its, { sections })}.`,
    }))
  })

// --- A danger that is no louder than the calm ----------------------------------------------------

function dangerToMend(all: readonly Its[], tunes: ReadonlySet<Its>): ToMend[] {
  // How loud music is that a dial brings layers into is for the dial to say.
  const some = all.flatMap((its) => {
    const { name, music, thing } = its
    const { layers = {}, level = 0 } = music
    return thing.written && Object.values(layers).every(({ when }) => when === undefined)
      ? [{ name, level, loud: thing.written.piece.mix.loudness + level, isTune: tunes.has(its) }]
      : []
  })
  const dangers = some.filter(isDanger)
  const quiet = some.filter(
    (its) => !isDanger(its) && !has(its.name, SOON_LEFT) && !has(its.name, NO_CALM),
  )
  // A tune that is heard once comes after the danger. It is the calm only where there is no other.
  const calm = quiet.some(({ isTune }) => !isTune) ? quiet.filter(({ isTune }) => !isTune) : quiet
  // One that is softer than the calm was made so by somebody.
  const near = calm.flatMap((its) => {
    const beside = dangers.filter(({ loud }) => loud >= its.loud && loud < its.loud + FAR_ENOUGH)
    return beside.length === 0 ? [] : [{ its, beside: withSofter(beside, dangers) }]
  })
  if (near.length === 0) return []
  const told = dangers.filter((each) => near.some(({ beside }) => beside.includes(each)))
  const over = Math.max(
    ...near.map(({ its, beside }) => Math.max(...beside.map(({ loud }) => loud - its.loud))),
  )
  const [is, by] = [
    told.length === 1 ? 'It is' : 'Each is',
    rounded(over) === 0 ? 'no louder' : `no more than ${amount(rounded(over))} dB louder`,
  ]
  const names = near.map(({ its }) => `music.${its.name}`)
  return [
    {
      said: `${listed(told.map(({ name }) => `music.${name}`))}: ${is} a danger by its name, and ${by} than ${listed(names, 'and')}. All pieces come out equally loud, so ${listed(names, 'and')} ${names.length === 1 ? 'is' : 'are'} to be ${OVER_THE_CALM} dB under ${told.length === 1 ? 'it' : 'them'} in the bank.`,
      change: {
        music: Object.fromEntries(
          near.map(({ its, beside }) => {
            const least = Math.min(...beside.map(({ loud }) => loud))
            return [its.name, { level: rounded(least - OVER_THE_CALM - (its.loud - its.level)) }]
          }),
        ),
      },
    },
  ]
}

/** With the softer ones that the calm would be beside once it is under these. Then it is told once, and not again after that. */
function withSofter(
  some: readonly { readonly name: string; readonly loud: number }[],
  dangers: typeof some,
): typeof some {
  const to = Math.min(...some.map(({ loud }) => loud)) - OVER_THE_CALM
  const more = dangers.filter(({ loud }) => loud >= to && loud < to + FAR_ENOUGH)
  return more.length === 0 ? some : withSofter([...some, ...more], dangers)
}

// --- Music that is over soon, and that is left late ---------------------------------------------

/** A round that is over soon or has little in it, sections that are left late, or both. */
interface Round extends Its, Wanted {
  readonly written: WrittenPiece
  /**
   * How long until nothing new comes, how much there is of it, and whether it may be a tune that
   * is heard once. How long each section lasts and the longest of them, and whether all last as long.
   */
  readonly round: number
  readonly once: number
  readonly isTune: boolean
  readonly lasts: readonly number[]
  readonly longest: number
  readonly isEven: boolean
  readonly weight: number
}

function roundOf(its: Its, isLeft: boolean, isTune: boolean): Round[] {
  const { name, thing } = its
  const phrases = thing.phrases?.() ?? []
  const { written } = thing
  if (phrases.length === 0 || !written) return []
  const lasts = phrases.map(({ seconds }) => seconds)
  const [round, once] = [comesAgainAfter(phrases), lastsOnce(phrases)]
  const longest = Math.max(...lasts)
  const isShort =
    (round < SHORT_ROUND || once < ENOUGH) && !has(name, SOON_LEFT) && !isToEnd(written)
  // One of a single bar is as short as a section can be.
  const isLate = isLeft && lasts.some((each, i) => each > LATE && written.piece.form[i].bars > 1)
  if (!isShort && !isLate) return []
  const isEven = longest - Math.min(...lasts) < 0.05
  const weight = (isShort ? 2 : 0) + (isLate ? 1 : 0)
  return [{ ...its, written, round, once, isTune, lasts, longest, isEven, isShort, isLate, weight }]
}

/**
 * Whether a piece is written to end, so that nobody wants it longer: it says that it does not
 * go round, or it has a last section with nothing in it, in which the game asks for no music.
 */
const isToEnd = ({ document, piece: { form } }: WrittenPiece): boolean =>
  document.loop === false || form.at(-1)?.lines.size === 0

/**
 * What is said of one, with all that there is to know of it where none `before` it has said that.
 * Sections that are cut are written out as they are, and what a hole in them lacks has to come after.
 */
async function roundToMend(
  its: Round,
  before: readonly Round[],
  lacksNotes: boolean,
): Promise<ToMend> {
  const { music, thing, written, round, once, isTune, lasts } = its
  const { longest, isEven, isShort, isLate } = its
  const { path } = thing
  const isNews = isShort && !before.some((each) => each.isShort)
  // With a part out that a layer is made of, a dial could leave nothing of a section.
  const isPlain = Object.keys(music.layers ?? {}).length === 0
  const isEnough = isPlain && once >= ENOUGH
  const change = isShort && !isEnough ? undefined : await longerRound(written, { isShort, isLate })
  const more = isShort && !change ? await roomForMore(written, isLate) : undefined
  const [each, forLong] = [isEven ? 'each' : 'the longest', amount(rounded(longest))]
  const said = [
    ...(isShort
      ? [
          once < round
            ? `It has ${amount(rounded(once))} s of notes of its own, and the rest of its form is the same again.`
            : `Nothing new comes in it after ${amount(rounded(round))} s.`,
        ]
      : []),
    ...(isNews
      ? [
          'That is enough for an alarm or a menu that is soon left, and what plays for ten minutes wants a minute or more.',
        ]
      : []),
    ...(isLate
      ? [
          `It can only be left where a section ends, and ${each} lasts ${forLong} s: what the game asks for next begins up to ${amount(rounded(changesWithin(longest)))} s later.`,
        ]
      : []),
  ]
  const after = lacksNotes
    ? [
        'It has each section as it is now: write the notes that are missing after that, into the shorter ones.',
      ]
    : []
  const how = change
    ? [
        ...(isLate ? ['Its bars are the same there, in shorter sections.', ...after] : []),
        ...(isNews
          ? [
              'What is new has one part out, so nothing is made up. Where you have more to say, give it notes of its own.',
            ]
          : []),
      ]
    : [
        ...(isLate && !more?.change
          ? [
              written.piece.form.some(({ bars }, i) => lasts[i] / bars > LATE)
                ? 'Write its bars as sections of one bar each.'
                : `Write its bars as more sections, of ${LATE} s at most.`,
            ]
          : []),
        ...(more ? [moreToWrite(more, isPlain)] : []),
        `They go into the bank as ${placeSaid(its, more?.change)}.`,
        ...(isLate && more?.change
          ? ['What is there already is the same in it, in shorter sections.', ...after]
          : []),
        ...(more && isTune && isPlain ? [toStings(its)] : []),
      ]
  return {
    said: `${path}: ${said.join(' ')}`,
    ...(change && { change: inPiece(its, change) }),
    ...(how.length > 0 && { how: how.join(' ') }),
  }
}

/** What there is to write. What is there already was put into another order for it, and nobody gets more music so. */
const moreToWrite = ({ count, seconds }: Unwritten, isPlain: boolean): string =>
  `Write ${counted(count, 'more section')} of about ${seconds} s with notes of their own${isPlain ? '' : ' in each layer'}: what is there already is nothing new in any order.`

/**
 * Where a tune belongs that is heard once. What is played there can be as short as it is. No sting
 * is played live or has layers, so its piece goes there alone, and it is asked for in its own way.
 */
const toStings = ({ name, thing: { kept } }: Its): string =>
  `Where it is a tune that is heard once, take it out of "music", which a game plays round and round, and write it under "stings" ${
    typeof kept === 'string'
      ? `as ${JSON.stringify({ stings: { [name]: { piece: kept } } })}`
      : 'with its "piece" as it stands'
  }. What asks for it says "sting" then, and no more "music".`

/** The piece of some music or of a sting, by its name in the bank. */
type OfPiece = Pick<Its, 'name' | 'thing'>

/** A change to a piece as it stands in the bank: beside its name, where it has it by that alone. */
export const inPiece = (
  { name, thing: { kind, kept } }: OfPiece,
  change: JsonObject,
): JsonObject => ({
  [kind === 'sting' ? 'stings' : 'music']: {
    [name]: { piece: typeof kept === 'string' ? { from: kept, change } : change },
  },
})

/** The same for what is still to be written. It is no JSON, so nobody sends it as it stands. */
export const placeSaid = (
  its: OfPiece,
  change: JsonObject = { sections: BLANK, form: '…' },
): string => JSON.stringify(inPiece(its, change)).replaceAll(JSON.stringify(BLANK), BLANK)

// --- A mix that makes room for a voice nobody has -----------------------------------------------

function mixToMend({
  mix = {},
  lines = {},
  ambience = {},
  music = {},
  stings = {},
}: GameBank): ToMend[] {
  const { music: level = 0, effects = 0 } = mix
  const isQuiet = Object.keys(ambience).length === 0
  const rest = isQuiet ? effects : Math.max(effects, mix.ambience ?? 0)
  const isHeard = [music, stings].some((its) => Object.keys(its).length > 0)
  if (rest - level < FOR_A_VOICE || !isHeard || Object.keys(lines).length > 0) return []
  // What was turned up goes back to where a bank begins. Music turned up as far would come to the ceiling.
  const others = isQuiet ? { effects } : { effects, ambience: mix.ambience ?? 0 }
  const up = Object.entries(others).flatMap(([group, its]) => (its > 0 ? [[group, 0]] : []))
  const change: JsonObject = {
    mix: {
      ...(Object.fromEntries(up) as JsonObject),
      ...(up.length === 0 ? { music: rest } : level < 0 && { music: 0 }),
    },
  }
  const does =
    up.length === 0 ? 'turn it up' : level < 0 ? 'bring the two together' : 'turn the rest down'
  // The order stands in the first sentence, which is all that is handed on. Told only why it is so soft, a model left it so for that very reason.
  return [
    {
      said: `mix: Nobody speaks in this game, and the music is ${amount(rounded(rest - level))} dB under the rest as if somebody did: ${does}.`,
      change,
      how: 'Where somebody is to speak, put the lines into the bank instead.',
    },
  ]
}
