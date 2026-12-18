// Where a drum lies in the General MIDI map, which is how other programs know
// which drum a key means. A kit of the package has its drums on keys of its
// own, a kit of a person's has them wherever its maker put them, and a
// recording has no keys at all. So a drum is found there by what it is called.

import { GENERAL_MIDI } from '../../library/formats/drums'
import { readWords } from '../../library/names'
import { plainName } from '../names'
import { type PartSound, type PiecePart, type RecordedSound } from '../piece'
import { groupOf, type Role } from '../piece/roles'

/** A drum by its name, and its key in the General MIDI map. */
export interface MappedDrum {
  readonly drum: string
  readonly key: number
}

/** The map has two of some drums. Here the usual one of the two comes first. */
const SECOND = new Set([35, 41])

/** The keys of each drum of the map, by its name. */
const KEYS: ReadonlyMap<string, readonly number[]> = (() => {
  const keys = new Map<string, number[]>()
  for (const [key, name] of GENERAL_MIDI) {
    const before = keys.get(plainName(name)) ?? []
    keys.set(plainName(name), [...before, key])
  }
  for (const those of keys.values())
    those.sort((a, b) => Number(SECOND.has(a)) - Number(SECOND.has(b)))
  return keys
})()

/** Drums that the map calls otherwise, or has several of and no plain one. */
const ALSO: Readonly<Record<string, string>> = {
  ...{ hat: 'closed hat', tom: 'mid tom', cymbal: 'crash', sub: 'kick 2', brush: 'snare 2' },
  ...{ tick: 'claves', conga: 'high conga', bongo: 'high bongo', timbale: 'high timbale' },
  ...{ agogo: 'high agogo', guiro: 'short guiro', cuica: 'open cuica', block: 'high woodblock' },
  ...{ woodblock: 'high woodblock', triangle: 'open triangle', percussion: 'low woodblock' },
}

/** Hand drums and the like, for drums that the map has no word for: there they are heard apart. */
const SPARE = [76, 75, 60, 61, 63, 64, 65, 66, 67, 68, 62, 69, 56, 58]

/** The key of a drum by its name (`kick`, `open hat`, `snare 2`). Undefined where the map has no word for it. */
export function generalKey(name: string): number | undefined {
  const [, kind, count = '1'] = /^(.*?)(?:\s+(\d+))?$/.exec(name.trim().toLowerCase()) ?? []
  const keys = KEYS.get(plainName(kind))
  if (keys) return keys[(Number(count) - 1) % keys.length]
  if (Object.hasOwn(ALSO, kind)) return generalKey(ALSO[kind])
  // "Low shaker" is a shaker.
  const last = kind.split(/\s+/).at(-1) ?? ''
  return last !== kind && last !== '' ? generalKey(last) : undefined
}

/** What a recording of one drum is taken to be where its name does not say. */
const ONE_DRUM: Partial<Readonly<Record<Role, string>>> = {
  ...{ kick: 'kick', snare: 'snare', hats: 'closed hat', percussion: 'percussion' },
}

/** Which drum a recording is, by its name and else by its role. Undefined for no drum, and for a whole beat of them. */
export function drumRecorded({
  name,
  role,
}: Pick<PartSound, 'name' | 'role'>): MappedDrum | undefined {
  const usual = ONE_DRUM[role]
  if (usual === undefined) return undefined
  const isOpen = /open/i.test(name)
  const said = readWords(name).families.flatMap(({ word, family }) => {
    if (family === 'hat') return [isOpen ? 'open hat' : 'closed hat']
    return [word, family].filter((each) => each !== 'percussion' && generalKey(each) !== undefined)
  })
  const [drum = usual] = said
  return { drum, key: generalKey(drum) ?? 0 }
}

/** A texture that lasts as long as this is no stroke of anything, in seconds. */
const LASTS_SEC = 4

/**
 * Whether a part strikes its recording as a drum is struck. A deep kick with a
 * note that is the bass of its piece plays notes, and a ride on a bus that is a
 * texture there is a cymbal by its name alone.
 */
export const isStruckIn = ({
  role,
  plays,
}: Pick<PiecePart, 'role'> & { readonly plays: RecordedSound }): boolean =>
  role === 'texture'
    ? plays.seconds < LASTS_SEC
    : plays.note === null || role === 'effect' || groupOf(role) === 'drums'

/** Which drum a part plays that has a recording of one. */
export function drumPlayed({
  role,
  sound,
}: Pick<PiecePart, 'role' | 'sound'>): MappedDrum | undefined {
  const { plays } = sound
  if (plays.kind !== 'recording') return undefined
  return isStruckIn({ role, plays }) ? drumRecorded(sound) : undefined
}

/** The drums of a kit by the keys that play them. What the map has no word for gets a key that nothing else in the kit has. */
export function drumsByKey(
  drums: Readonly<Record<string, number>>,
): ReadonlyMap<number, MappedDrum> {
  const known = Object.entries(drums).map(([drum, own]) => ({ drum, own, key: generalKey(drum) }))
  const taken = new Set(known.map(({ key }) => key))
  const spare = SPARE.filter((key) => !taken.has(key))
  let next = 0
  return new Map(
    known.map(({ drum, own, key }) => {
      if (key !== undefined) return [own, { drum, key }]
      const free = spare[next % spare.length]
      next += 1
      return [own, { drum, key: free }]
    }),
  )
}
