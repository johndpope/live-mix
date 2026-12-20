// What there is to say of a bake: where the sound of a game is now and what it
// costs a player, what is not as it was written or stands out from the rest,
// and whose recordings are in it. Whoever asked for it opens no file and hears
// nothing, so all that a person would find out by playing has to be in here.

import { type JsonObject } from '../../core/json'
import { BUDGET } from '../../game/loader'
import { type GameBank, type When } from '../../game/types'
import { type Bake, type BakedThing, type Foreseen } from '../game/bake'
import { comesAgainAfter } from '../game/comes-again'
import { followsWithin } from '../game/follows'
import { SHORT_SEC } from '../game/pack'
import { BANK_FILE, PLAY_FILE } from '../game/record'
import { type Thing, type ThingKind } from '../game/thing'
import { type Issue } from '../issues'
import { listed } from '../names'
import { type ToMend } from '../report/game'
import { mendLines } from '../report/mend-words'
import { listedShort, rounded } from '../report/say'
import { amount, counted, quoted, sizeSaid, tailOf } from '../say'
import { mendedLines } from './issue-lines'
import { baseOf, CODE_PAGE, codeLines } from './say-game-code'
import { readWorkName } from './works'

/** How many things are named in a row, and how many get a line of their own. */
const NAMED = 12
const MOST_LINES = 40
/** Of the files that nothing plays any more so many are named: somebody is to take them away. */
const UNUSED = 60
/** How many of the largest are named. */
const LARGEST = 3
/** So many of a kind have a middle, and what is this far over it is far louder than the others, in dB. */
const SEVERAL = 3
const FAR_LOUDER_DB = 12
/** Those kinds that can be too loud beside each other. Music is as loud as its pieces say, and lines are brought to one level. */
const COMPARED: Partial<Readonly<Record<ThingKind, string>>> = {
  ...{ sound: 'sounds', bed: 'beds', sting: 'stings' },
}
/** What all the things of a kind are called. */
const KINDS: Readonly<Record<ThingKind, string>> = {
  ...{ sound: 'sounds', music: 'music', sting: 'stings', bed: 'beds', line: 'lines' },
}

/** What was found on the way to a bake. */
export interface Found {
  readonly issues: readonly Issue[]
  /** The lines that there is no recording of, with why. */
  readonly missing: ReadonlyMap<string, string>
  /** What the bank was in, where it was baked by a name, and the change to that which is not made yet. */
  readonly source?: { readonly name: string; readonly unmade?: string }
  /** What there is to put right in its music. */
  readonly toMend?: readonly ToMend[]
}

/** All of it as a text. `name` is that of the folder. */
export function bakeText(
  name: string,
  its: Bake,
  { issues, missing, source, toMend = [] }: Found,
): string {
  const { folder, things, unused, bank, tidied } = its
  return [
    `${name} is baked: ${doneSaid(its, missing)}`,
    `folder: ${folder}`,
    `bank: ${folder}/${BANK_FILE}`,
    ...(source ? [sourceLine(source)] : []),
    ...namedLine(its.there === 0 ? 'made' : 'written', madeOf(its)),
    '',
    ...mendedLines(issues),
    ...(filesOf(things).length === 0 ? [] : [...costLines(things), ...plainSaid(its), '']),
    ...toMendLines(toMend, source),
    ...lookLines(its, missing),
    ...recordingLines(things),
    ...unusedLines(unused, tidied !== undefined),
    ...tidiedLines(tidied, unused),
    ...dialLines(bank),
    playedSaid(its),
    ...codeLines(baseOf(folder, name), bank, toKnow(its, toMend)),
  ].join('\n')
}

/** The same for a program. */
export function bakeData(name: string, its: Bake, { missing, source }: Found): JsonObject {
  const { folder, things, unused, tidied } = its
  const made = madeOf(its)
  const [bytes, decoded] = sizeOf(things)
  return {
    ...{ name, folder, bank: `${folder}/${BANK_FILE}`, made },
    ...(source && { from: source.name }),
    stood: things.map(({ thing }) => thing.path).filter((path) => !made.includes(path)),
    ...{ bytes, decoded, unused: [...unused], missing: [...missing.keys()] },
    ...(tidied && { tidied: { ...tidied } }),
  }
}

/** What a bake would do, as a text. `name` is that of the folder. */
export function foreseenText(
  name: string,
  its: Foreseen,
  { issues, missing, source, toMend = [] }: Found,
): string {
  const { folder, stands } = its
  return [
    `${name} was looked at, and nothing was made or written.`,
    `folder: ${folder}`,
    ...(source ? [sourceLine(source)] : []),
    `a bake would make ${toMakeSaid(its)}`,
    ...namedLine('stands there already', stands),
    '',
    ...mendedLines(issues),
    ...toMendLines(toMend, source, true),
    ...missingLines(missing),
  ].join('\n')
}

/** The same for a program. */
export const foreseenData = (
  name: string,
  { folder, make, stands }: Foreseen,
  { missing }: Found,
): JsonObject => ({
  ...{ name, folder, check: true, make: [...make], stands: [...stands] },
  missing: [...missing.keys()],
})

function toMakeSaid({ make, there, stands }: Foreseen): string {
  const all = make.length + stands.length
  if (make.length === 0) {
    return all === 0
      ? 'nothing: there is nothing in it to make.'
      : `nothing: all of its ${counted(all, 'thing')} stand there already.`
  }
  const which = `${make.length} of its ${counted(all, 'thing')}: ${listedShort(make, NAMED)}`
  if (there === 0) return which
  const every = make.length === 1 ? 'It' : make.length === 2 ? 'Both' : 'All of these'
  const who = there === make.length ? every : `${there} of these`
  return `${which}. ${who} had been made before, and would only be packed and written.`
}

/** Which one it was baked from: whoever sent a name alone may have meant one that came after it. */
const sourceLine = ({ name, unmade }: Required<Found>['source']): string =>
  `from: ${name}${unmade === undefined ? '' : `. A change to it that is not made yet is kept as ${unmade}, and is not in there.`}`

// --- What was made, and what it costs --------------------------------------------------------

const madeOf = ({ things }: Bake): string[] =>
  things.flatMap(({ thing, isNew }) => (isNew ? [thing.path] : []))

/** What was done, and once whether anything of it was made anew: a rehearsal before it may have made all there is. */
function doneSaid({ things, there, isNewBank }: Bake, missing: Found['missing']): string {
  const written = things.filter(({ isNew }) => isNew).length
  const stood = things.length - written
  if (things.length === 0 && isNewBank) {
    const why = missing.size === 0 ? 'nothing in it to make' : 'no recording of its lines'
    return `there is ${why}, so the bank alone was written.`
  }
  if (written === 0) {
    return isNewBank
      ? 'all that is in it stood there already, and the bank alone was written again.'
      : 'nothing was changed since the last time, so nothing was made.'
  }
  const was = (count: number): string => (count === 1 ? 'was' : 'were')
  const before = `had been made before and ${was(there)} only packed and written`
  const others = stood === 0 ? '' : `, and ${stood} stood there already`
  const made = written - there
  if (made === 0)
    return `nothing was made anew, since ${counted(there, 'thing')} ${before}${others}.`
  const packed = there === 0 ? '' : `, ${there} ${before}`
  return `${counted(made, 'thing')} ${was(made)} made${packed}${others}.`
}

const namedLine = (what: string, names: readonly string[]): string[] =>
  names.length === 0 ? [] : [`${what}: ${listedShort(names, NAMED)}`]

function unusedLines(unused: readonly string[], isTidied: boolean): string[] {
  if (unused.length === 0) return []
  const names = listedShort(unused, UNUSED)
  const why = isTidied ? ', since a bake takes no link away' : ''
  const how = isTidied ? '' : ', or bake with "tidy": true'
  return [
    `not used any more, and left where they are${why}: ${names}. Take them away before the folder goes out${how}.`,
    '',
  ]
}

function tidiedLines(tidied: Bake['tidied'], left: Bake['unused']): string[] {
  if (!tidied || (tidied.files === 0 && left.length > 0)) return []
  const { files, bytes } = tidied
  return [
    files === 0
      ? 'taken away: nothing, since every file that a bake wrote here is named by this bank.'
      : `taken away: ${counted(files, 'file')} of earlier bakes that this bank does not name, ${sizeSaid(bytes)} in all.`,
    '',
  ]
}

/** The lines that there is no recording of. */
const missingLines = (missing: Found['missing']): string[] =>
  [...missing].map(([path, why]) => `- ${path}: It is not in there. ${why}`)

/** The files of some things. Music that is played live has none. */
const filesOf = (things: readonly BakedThing[]): string[] =>
  things.flatMap(({ kept }) => Object.keys(kept.sizes))

/** What some things take in bytes: as files, and once they are decoded. */
function sizeOf(things: readonly BakedThing[]): readonly [file: number, decoded: number] {
  const sizes = things.flatMap(({ kept }) => Object.values(kept.sizes))
  return [
    sizes.reduce((sum, [file]) => sum + file, 0),
    sizes.reduce((sum, [, decoded]) => sum + decoded, 0),
  ]
}

/** What a player fetches, and what of it a game holds once it is decoded: the one is not large where the other is. */
function costLines(things: readonly BakedThing[]): string[] {
  const [bytes, decoded] = sizeOf(things)
  const largest = (by: 0 | 1): string => {
    const sizes = things
      .map((each) => ({ path: each.thing.path, size: sizeOf([each])[by] }))
      .filter(({ size }) => size > 0)
      .sort((a, b) => b.size - a.size)
    const named = sizes.slice(0, LARGEST).map(({ path, size }) => `${path} (${sizeSaid(size)})`)
    return `The largest: ${listed(named)}.`
  }
  const kinds = Object.entries(KINDS)
    .map(([kind, name]) => ({
      name,
      size: sizeOf(things.filter(({ thing }) => thing.kind === kind))[0],
    }))
    .filter(({ size }) => size > 0)
    .sort((a, b) => b.size - a.size)
    .map(({ name, size }) => `${sizeSaid(size)} of ${name}`)
  const files = counted(filesOf(things).length, 'file')
  return [
    `A player fetches ${sizeSaid(bytes)} in ${files}${kinds.length > 1 ? `: ${listed(kinds)}` : ''}. ${largest(0)}`,
    [
      `Once it is decoded that is ${sizeSaid(decoded)}. ${largest(1)}`,
      ...(decoded > BUDGET
        ? [
            `A game holds ${sizeSaid(BUDGET)} of that at a time unless it is made with another "budgetBytes". It lets go of what it used longest ago, never of what plays, and fetches that again when it is asked for.`,
          ]
        : []),
    ].join(' '),
  ]
}

/** Whether something would be packed, where anything here packs sound. */
const isPacked = ({ thing: { kind }, kept: { baked, sizes } }: BakedThing): boolean =>
  kind === 'sound'
    ? (baked.files ?? []).some(({ frames, sampleRate }) => frames > SHORT_SEC * sampleRate)
    : Object.keys(sizes).length > 0

/** Why all of it is WAV, where something else was asked for and some of it would have been that. */
const plainSaid = ({ packing: { why }, things }: Bake): string[] =>
  why === undefined || !things.some(isPacked)
    ? []
    : [
        `All of it is WAV. Music, beds, stings, lines and long effects take at least eight times as many bytes so as they would packed. ${why}`,
      ]

// --- What is to be put right, and what is worth a look -------------------------------------------

/** They end with what comes after them: that it is baked again, or for one that was only looked at that it is baked. */
function toMendLines(
  toMend: readonly ToMend[],
  source: Found['source'],
  isUnmade = false,
): string[] {
  if (toMend.length === 0) return []
  const baked = source ? { rehearsal: readWorkName(source.name).name } : 'whole'
  return ['to put right in the bank:', ...mendLines(toMend, { baked, isUnmade }), '']
}

/**
 * What the person is to know of the music. All that stands above is told to an assistant alone,
 * and what it leaves as it is and says nothing of would be found out by whoever plays the game.
 */
function toKnow({ things, bank: { music = {} } }: Bake, toMend: readonly ToMend[]): string[] {
  const rounds = things.flatMap(({ thing }) => {
    const phrases = thing.phrases?.() ?? []
    if (phrases.length === 0) return []
    return [`${quoted(thing.names[0])} ${amount(rounded(comesAgainAfter(phrases)))} s`]
  })
  const follows = things.flatMap(({ thing: { names, phrases } }) => {
    const [name] = names
    const seconds = phrases ? followsWithin(music[name].layers ?? {}, phrases()) : 0
    return seconds === 0 ? [] : [`${quoted(name)} up to ${amount(seconds)} s`]
  })
  // A name can have a full stop in it, as "cave no. 2" has, and no sentence is over there.
  const first = (said: string): string => {
    const unnamed = things.reduce(
      (its, { thing: { path } }) => its.replaceAll(path, '_'.repeat(path.length)),
      said.replace(/"[^"]*"/g, (name) => '_'.repeat(name.length)),
    )
    return said.slice(0, `${unnamed} `.indexOf('. ') + 1) || said
  }
  return [
    ...(rounds.length === 0
      ? []
      : [`How long the music plays before nothing new comes: ${listedShort(rounds, NAMED)}.`]),
    ...(follows.length === 0
      ? []
      : [
          `How long until the music follows a dial that is turned from one end to the other: ${listedShort(follows, NAMED)}, since a layer comes and goes where a section ends.`,
        ]),
    ...(toMend.length === 0
      ? []
      : ['Not put right yet:', ...toMend.map(({ said }) => `- ${first(said)}`)]),
  ]
}

function lookLines({ things, bank }: Bake, missing: Found['missing']): string[] {
  const loud = tooLoud(things, bank)
  const lines = [
    ...things.flatMap(({ thing: { path }, said }) => {
      const all = [...said, loud.get(path) ?? []].flat()
      return all.length === 0 ? [] : [`- ${path}: ${all.join(' ')}`]
    }),
    ...missingLines(missing),
  ]
  return lines.length === 0
    ? []
    : ['worth a look:', ...lines.slice(0, MOST_LINES), ...tailOf(lines.length - MOST_LINES), '']
}

/** What is far louder in the game than most of its kind, by its place in the bank. */
function tooLoud(things: readonly BakedThing[], bank: GameBank): Map<string, string> {
  const loud = new Map<string, string>()
  for (const [kind, what] of Object.entries(COMPARED)) {
    const its = things.flatMap(({ thing, kept: { loudest } }) => {
      const level = levelIn(bank, thing)
      return thing.kind === kind && loudest !== null
        ? [{ path: thing.path, level, heard: loudest + level }]
        : []
    })
    if (its.length < SEVERAL) continue
    const middle = its.map(({ heard }) => heard).sort((a, b) => a - b)[its.length >> 1]
    for (const { path, level, heard } of its) {
      const over = Math.round(heard - middle)
      if (over < FAR_LOUDER_DB) continue
      const message = `It is ${over} dB louder than most of the ${what}, and "level": ${Math.round(level - over)} makes it as loud as they are.`
      loud.set(path, message)
    }
  }
  return loud
}

/** How far the bank turns a thing up, in dB. */
function levelIn({ sounds, stings, ambience }: GameBank, { kind, names }: Thing): number {
  const [name, bed] = names
  switch (kind) {
    case 'sound':
      return sounds?.[name].level ?? 0
    case 'sting':
      return stings?.[name].level ?? 0
    case 'bed':
      return ambience?.[name].beds?.[bed].level ?? 0
    case 'line':
    case 'music':
      return 0
  }
}

// --- Whose it is, and how it is played --------------------------------------------------------------

/** The recordings that did not come with the package, by what their licences ask for: all of it has to be said. */
function recordingLines(things: readonly BakedThing[]): string[] {
  const asked = new Map<string | undefined, Map<string, { name: string; places: string[] }>>()
  for (const { thing } of things) {
    for (const { id, name, credit } of thing.uses) {
      const its = asked.get(credit) ?? new Map<string, { name: string; places: string[] }>()
      const { places = [] } = its.get(id) ?? {}
      asked.set(credit, its.set(id, { name, places: [...places, thing.path] }))
    }
  }
  const lines = [...asked].map(([credit, its]) => {
    const named = [...its.values()].map(
      ({ name, places }) => `${quoted(name)} (${listedShort(places)})`,
    )
    const [it, is] = its.size === 1 ? ['it', 'is'] : ['they', 'are']
    return credit === undefined
      ? `- ${listed(named)}: nothing is known here of what may be done with ${its.size === 1 ? 'it, nor whether it was' : 'them, nor whether they were'} made here.`
      : `- ${listed(named)}, and this is to be said wherever ${it} ${is} heard: ${credit}`
  })
  return lines.length === 0
    ? []
    : [
        'recordings that did not come with Live Mix. Whoever ships the game has to be allowed to hand them out:',
        ...lines,
        '',
      ]
}

/** Those of a kind that something is true of, each by its place. */
const placesOf = <T>(
  kind: string,
  its: Readonly<Record<string, T>> | undefined,
  isSo: (each: T) => boolean,
): string[] =>
  Object.entries(its ?? {}).flatMap(([name, each]) => (isSo(each) ? [`${kind}.${name}`] : []))

/** Everything in a bank that goes by a dial. */
function turnedBy(dial: string, { music = {}, ambience = {} }: GameBank): string[] {
  const isIn = ({ when = {} }: { readonly when?: When }): boolean => Object.hasOwn(when, dial)
  return [
    ...Object.entries(music).flatMap(([name, { layers, parts }]) => [
      ...placesOf(`music.${name}.layers`, layers, isIn),
      ...placesOf(`music.${name}.parts`, parts, ({ turns = [] }) =>
        turns.some((turn) => turn.dial === dial),
      ),
    ]),
    ...Object.entries(ambience).flatMap(([name, { beds, now_and_then: moments }]) => [
      ...placesOf(`ambience.${name}.beds`, beds, (bed) => bed.dial === dial),
      ...placesOf(`ambience.${name}.now_and_then`, moments, isIn),
    ]),
  ]
}

/** What each dial turns. Who only knows that there is a dial for danger thinks that it changes the music. */
function dialLines(bank: GameBank): string[] {
  const dials = Object.keys(bank.dials ?? {})
  if (dials.length === 0) return []
  const said = dials.map((dial) => {
    const turned = turnedBy(dial, bank)
    return `${quoted(dial)} turns ${turned.length === 0 ? 'nothing' : listedShort(turned, NAMED)}`
  })
  const [first, ...others] = Object.keys(bank.music ?? {})
  const asked =
    others.length === 0
      ? ''
      : ` No dial changes which piece of music plays: the game asks for each by its name, as in audio.music(${quoted(first)}).`
  return [`dials: ${said.join('. ')}.${asked}`, '']
}

function playedSaid({ bank: { music = {} }, isExplained }: Bake): string {
  const theyAre = (its: typeof live): string =>
    `${listed(its.map(([name]) => `music.${name}`))} ${its.length === 1 ? 'is' : 'are'}`
  const own = Object.entries(music).filter(([, { player }]) => player !== undefined)
  const players = new Set(own.map(([, { player = '' }]) => quoted(player)))
  const live = Object.entries(music).filter(([, { parts }]) => parts !== undefined)
  const devices = live.flatMap(([, { parts = {} }]) =>
    Object.values(parts).flatMap(({ patch }) =>
      [...(patch?.instrument ? [patch.instrument] : []), ...(patch?.effects ?? [])].map(
        ({ deviceId }) => deviceId,
      ),
    ),
  )
  return [
    `The game plays it with createGameAudio({ bank, base }) of @kieranklaassen/live-mix/game, as in the code below${isExplained ? `, which lies there as ${PLAY_FILE} too` : ''}. What else it can say, what is loaded when, and a page to try the folder are in music_guide under ${quoted(CODE_PAGE)}.`,
    ...(own.length === 0
      ? []
      : [
          `${theyAre(own)} played by the code of the game, so it also hands in "players", with ${listed([...players])} in it.`,
        ]),
    ...(live.length === 0
      ? []
      : [
          `${theyAre(live)} played live, so it also hands in "device", which finds ${listed([...new Set(devices)])} by their ids.`,
        ]),
  ].join(' ')
}
