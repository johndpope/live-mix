// What the selector of a rack or of a sampler chooses between. It stands still
// unless a person moves it, so only what it lets through where it stands is
// heard. But people also keep the takes of one sound apart with it, which were
// recorded to be played in turn. Nothing in a file says so. Those are told by
// their names, in which nothing differs but a number.

import { plain } from '../words'
import { type Range } from './ranges'
import { type Played } from './rack-played'

/** A sample or a chain, which sounds where the selector stands in its range. */
export interface Voice {
  readonly name: string
  readonly range: Range
  readonly played: readonly Played[]
}

/** The voices that sound: those that the selector lets through, and takes with their turns. */
export function selected<V extends Voice>(
  voices: readonly V[],
  selector: number,
  nextGroup: () => number,
): { readonly sounding: V[]; readonly notChosen: V[] } {
  const inTurn = new Map<Voice, V>()
  for (const takes of takesAmong(voices)) {
    const group = nextGroup()
    takes.sort((one, other) => one.range[0] - other.range[0])
    takes.forEach((take, i) => {
      const roundRobin = { group, position: i + 1, length: takes.length }
      const played = take.played.map((one) => ({ ...one, zone: { ...one.zone, roundRobin } }))
      inTurn.set(take, { ...take, played })
    })
  }
  const isChosen = (voice: V): boolean =>
    inTurn.has(voice) || (voice.range[0] <= selector && selector <= voice.range[1])
  return {
    sounding: voices.filter(isChosen).map((voice) => inTurn.get(voice) ?? voice),
    notChosen: voices.filter((voice) => !isChosen(voice)),
  }
}

/** The voices that are takes of one another, those of one sound together. */
function takesAmong<V extends Voice>(voices: readonly V[]): V[][] {
  // One that has takes in itself has had its turn.
  const others = voices.filter(({ played }) => !played.some(({ zone }) => zone.roundRobin))
  // By their number first: a chain with thousands of samples can lie in a hundred racks, alone in each.
  return alike(others, ({ played }) => `${played.length}`)
    .flatMap((some) => alike(some, ({ played }) => JSON.stringify(played.map(heardOf))))
    .filter((some) => areApart(some) && areTold(some))
}

/** The voices of which the same is said, those together of which there are more than one. */
function alike<V extends Voice>(voices: readonly V[], said: (voice: V) => string): V[][] {
  const all = new Map<string, V[]>()
  for (const voice of voices) {
    const key = said(voice)
    const others = all.get(key)
    if (others) others.push(voice)
    else all.set(key, [voice])
  }
  return [...all.values()].filter((some) => some.length > 1)
}

/** What is heard of a sample but for its take, which takes of one sound share. */
const heardOf = ({ file, zone }: Played) => [
  ...[takeOf(file).of, zone.loKey, zone.hiKey, zone.loVel, zone.hiVel],
  ...[zone.rootKey, zone.tuneCents, zone.pitchTrack, zone.gainDb],
]

/** Whether the selector lets one of them through at a time. */
function areApart(voices: readonly Voice[]): boolean {
  const ranges = voices.map(({ range }) => range).sort((one, other) => one[0] - other[0])
  return ranges.every(([first], i) => i === 0 || first > ranges[i - 1][1])
}

/** Whether one of their samples has another number in each. They can have others in common. */
const areTold = (voices: readonly Voice[]): boolean =>
  voices[0].played.some((_, i) => {
    const numbers = voices.map(({ played }) => takeOf(played[i].file).number)
    return new Set(numbers).size === voices.length
  })

// Each of these but the last keeps the sign before it, as a lookbehind is an error to older browsers.
const CALLED_A_TAKE = /(^|[^a-z])(?:rr|take|tk|round[ _-]?robin)[ _.-]*(\d{1,2})(?!\d)/
/** Nobody records a hundred takes, and three digits are the name of a machine or a tempo. */
const NUMBER_AT_END = /(^|\D)(\d{1,2})\)? *$/
const NOTE_AT_END = /(?:^|[^a-z])[a-g][#b]?-?\d\)? *$/

/** What the takes of a sound share of their names, and the number of this one: 0 where it has none. */
function takeOf(file: string): { readonly of: string; readonly number: number } {
  const name = plain(file).replace(/\.[a-z\d]{1,5}$/, '')
  const found =
    CALLED_A_TAKE.exec(name) ?? (NOTE_AT_END.test(name) ? null : NUMBER_AT_END.exec(name))
  const rest = found
    ? `${name.slice(0, found.index)}${found[1]} ${name.slice(found.index + found[0].length)}`
    : name
  return { of: rest.replace(/[ _.()-]+/g, ' ').trim(), number: Number(found?.[2] ?? 0) }
}
