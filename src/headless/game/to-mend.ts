// What there is to put right in the music of a bank: what a player finds out after a minute,
// and whoever made it with tools does not. A bake and a rehearsal tell it alike, as a numbered
// list with the change to each, since what is only worth a look is seldom answered.

import { type JsonObject } from '../../core/json'
import { MUSIC } from '../../game/director'
import { type BankMusic, type GameBank } from '../../game/types'
import { type ToMend } from '../report/game'
import { rounded } from '../report/say'
import { listed } from '../names'
import { amount } from '../say'
import { comesAgainAfter } from './comes-again'
import { LATE, longerRound, type Wanted } from './longer-round'
import { type Thing, type WrittenPiece } from './thing'

/** Music that comes again sooner than this is told of, in seconds: half of what the guide asks for at the least. */
const SHORT_ROUND = 30
/** How far a danger is brought over what is calm, and what is far enough where somebody chose it, in dB. */
const OVER_THE_CALM = 6
const FAR_ENOUGH = 3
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

/** Music of the bank that was found, with what the bank says of it. */
interface Its {
  readonly name: string
  readonly music: BankMusic
  readonly thing: Thing
}

/** How long after it was asked for other music begins at the latest, where the longest section of what plays lasts so long. */
export const changesWithin = (longest: number): number =>
  MUSIC.dwell + Math.min(longest, MUSIC.wait) + MUSIC.gap

/** All there is to put right, the heaviest first. */
export async function toMend(bank: GameBank, things: readonly Thing[]): Promise<ToMend[]> {
  const all = things.flatMap((thing): Its[] => {
    const [name] = thing.names
    const music = thing.kind === 'music' ? bank.music?.[name] : undefined
    return music ? [{ name, music, thing }] : []
  })
  const isLeft = Object.keys(bank.music ?? {}).length > 1
  const rounds = all.flatMap((its) => roundOf(its, isLeft)).sort((a, b) => b.weight - a.weight)
  const told = await Promise.all(
    rounds.map((its, index) => roundToMend(its, rounds.slice(0, index))),
  )
  return [...dangerToMend(all), ...told, ...mixToMend(bank)]
}

// --- A danger that is no louder than the calm ----------------------------------------------------

function dangerToMend(all: readonly Its[]): ToMend[] {
  // How loud music is that a dial brings layers into is for the dial to say.
  const some = all.flatMap(({ name, music: { layers = {}, level = 0 }, thing: { written } }) =>
    written && Object.values(layers).every(({ when }) => when === undefined)
      ? [{ name, level, loud: written.piece.mix.loudness + level }]
      : [],
  )
  const isDanger = ({ name }: { readonly name: string }): boolean =>
    has(name, DANGER) && !has(name, NOT_NOW)
  const dangers = some.filter(isDanger)
  const calm = some.filter(
    (its) => !isDanger(its) && !has(its.name, SOON_LEFT) && !has(its.name, NO_CALM),
  )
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

/** A round that is over soon, sections that are left late, or both. */
interface Round extends Its, Wanted {
  readonly written: WrittenPiece
  /** How long until all of it comes again, how long each section lasts and the longest of them, and whether all last as long. */
  readonly round: number
  readonly lasts: readonly number[]
  readonly longest: number
  readonly isEven: boolean
  readonly weight: number
}

function roundOf(its: Its, isLeft: boolean): Round[] {
  const { name, thing } = its
  const phrases = thing.phrases?.() ?? []
  const { written } = thing
  if (phrases.length === 0 || !written) return []
  const lasts = phrases.map(({ seconds }) => seconds)
  const [round, longest] = [comesAgainAfter(phrases), Math.max(...lasts)]
  const isShort = round < SHORT_ROUND && !has(name, SOON_LEFT) && !isToEnd(written)
  // One of a single bar is as short as a section can be.
  const isLate = isLeft && lasts.some((each, i) => each > LATE && written.piece.form[i].bars > 1)
  if (!isShort && !isLate) return []
  const isEven = longest - Math.min(...lasts) < 0.05
  const weight = (isShort ? 2 : 0) + (isLate ? 1 : 0)
  return [{ ...its, written, round, lasts, longest, isEven, isShort, isLate, weight }]
}

/**
 * Whether a piece is written to end, so that nobody wants it longer: it says that it does not
 * go round, or it has a last section with nothing in it, in which the game asks for no music.
 */
const isToEnd = ({ document, piece: { form } }: WrittenPiece): boolean =>
  document.loop === false || form.at(-1)?.lines.size === 0

/** What is said of one, with all that there is to know of it where none `before` it has said that. */
async function roundToMend(its: Round, before: readonly Round[]): Promise<ToMend> {
  const { name, music, thing, written, round, lasts, longest, isEven, isShort, isLate } = its
  const { path, kept } = thing
  const isNews = isShort && !before.some((each) => each.isShort)
  // With a part out that a layer is made of, a dial could leave nothing of a section.
  const isPlain = Object.keys(music.layers ?? {}).length === 0
  const change = isShort && !isPlain ? undefined : await longerRound(written, { isShort, isLate })
  const [each, forLong] = [isEven ? 'each' : 'the longest', amount(rounded(longest))]
  const said = [
    ...(isShort ? [`All of it comes again after ${amount(rounded(round))} s.`] : []),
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
  const how = change
    ? [
        ...(isLate ? ['Its bars are the same there, in shorter sections.'] : []),
        ...(isNews
          ? [
              'What is new has one part out, so nothing is made up. Where you have more to say, give it notes of its own.',
            ]
          : []),
      ]
    : [
        ...(isLate
          ? [
              written.piece.form.some(({ bars }, i) => lasts[i] / bars > LATE)
                ? 'Write its bars as sections of one bar each.'
                : `Write its bars as more sections, of ${LATE} s at most.`,
            ]
          : []),
        ...(isShort
          ? ['Write further sections with something new in each, and a longer "form".']
          : []),
      ]
  return {
    said: `${path}: ${said.join(' ')}`,
    ...(typeof kept === 'string'
      ? { piece: { of: name, name: kept }, ...(change && { change }) }
      : change && { change: { music: { [name]: { piece: change } } } }),
    ...(how.length > 0 && { how: how.join(' ') }),
  }
}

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
  return [
    {
      said: `mix: It has the music ${amount(rounded(rest - level))} dB under the rest. That makes room for a voice, and no line is in the bank.`,
      change,
      how: 'Where somebody is to speak, put the lines into the bank instead.',
    },
  ]
}
