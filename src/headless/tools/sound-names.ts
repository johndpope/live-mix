// What a text names: in all that comes with the package, in what was made here
// and among a person's own sounds. A list of sounds has
// `felt-piano with the preset "Felt"`, a person says "Felt Piano: Felt", and
// both are the same one. So whatever an answer calls a sound by can be sent
// back as it stands.

import { defaultPreset, listPresets, presetParams } from '../../core/devices/presets'
import { isId } from '../../library/entry'
import { readWords } from '../../library/names'
import { type LibraryEntry } from '../../library/types'
import { catalogueEntries, type CatalogueEntry, type CatalogueKind } from '../catalogue'
import { entryOfPreset } from '../catalogue/entries'
import { packedPreset } from '../catalogue/packs'
import { namedPreset } from '../devices'
import { FieldReader } from '../fields'
import { type TrialSound } from '../listening/kept'
import { plainName } from '../names'
import { STOCK_DEVICES } from '../piece/sounds'
import { type BankNames, bankNames, BETWEEN, writtenOf } from './bank-names'
import { type ToolHost } from './host'
import { type Nowhere } from './memory-works'
import { entryNamed, isFileName, isPlace } from './named'
import { type KeptWork, readWorkName } from './works'

/** What tells a sound from all others. An entry of the catalogue has it as it stands. */
export interface Offered {
  readonly id: string
  /** What it is, of what comes with the package: a sound effect can have the id of an effect. */
  readonly kind?: CatalogueKind
  readonly preset?: string
  /** The instrument that plays it, for a preset with an id of its own. */
  readonly instrument?: string
  /** The preset of that instrument, where it is played with nothing changed. */
  readonly plays?: CatalogueEntry['plays']
}

/** What a name means. */
export interface Meant extends Offered {
  readonly name: string
  /** What the library has of it, for one of a person's own. */
  readonly entry?: LibraryEntry
  /** What there is to say of the choice, where others are called so too. */
  readonly said?: string
}

/** What a list begins a line with: what something is asked for by, and what it is called in quotes. */
const LISTED = /^(\S+)\s+"((?:[^"\\]|\\.)*)"$/

/** What can be heard comes before what others go through, where both have a name. */
const HEARD_FIRST: Readonly<Record<CatalogueKind, number>> = { sound: 0, recipe: 1, effect: 2 }

let all: BankNames | undefined

/** The names of everything that comes with the package, which never change. */
const names = (): BankNames => (all ??= bankNames())

/**
 * All that has a name in what comes with the package but for its packs, what is
 * meant by it first: its id, what it is called, or a device with its preset. A
 * preset by itself is not told, since many devices have one of that name.
 */
export function bankNamed(asked: string): readonly CatalogueEntry[] {
  const name = plainName(asked.replace(BETWEEN, ' '))
  const { written, called } = names()
  const titled = (called.get(name) ?? []).filter(({ preset }) => preset === undefined)
  // One that is played by an instrument can be called what a preset of that is called after its name.
  const saysPreset = withPreset(asked) !== undefined
  const rank = ({ kind, preset }: CatalogueEntry): number =>
    2 * HEARD_FIRST[kind] + (saysPreset === (preset !== undefined) ? 0 : 1)
  const its = [...(written.get(name) ?? []), ...titled].sort((a, b) => rank(a) - rank(b))
  return its.length > 0 ? its : playedBy(asked)
}

/** What was made here, as it was asked for: a version, or one of the sounds that it is. */
export function ofWork({ name, title, variations }: KeptWork, asked: string): Meant {
  const { variation } = readWorkName(asked)
  const isAll = variation === undefined || variations === 1
  return { id: isAll ? name : `${name}-${variation}`, name: title }
}

/** Whether a text is the word for a kind of sound and no more, as "piano" is. Whoever writes that means any of them, and no sound that is called so. */
export const isKind = (asked: string): boolean =>
  readWords(asked).families.some(({ word }) => plainName(word) === plainName(asked))

/** Whether something is not to be offered. */
export type IsOut = (its: Offered | LibraryEntry) => boolean

/**
 * What is called just this, in the order in which a part of a piece takes a
 * name: an instrument that comes with the package, what was made here, and what
 * a person has. After those comes what a part does not know by this name: the
 * title of a sound effect, and all that others go through. Undefined for a text
 * that is nobody's name, which a part takes for words. Of a person's own sounds
 * one that is out is taken only where all that are called so are.
 */
export async function soundCalled(
  name: string,
  { works, library }: Pick<ToolHost, 'works' | 'library'>,
  isOut: IsOut = () => false,
): Promise<Meant | Nowhere | undefined> {
  const [named] = bankNamed(name)
  if (named?.kind === 'sound') return named
  const made = await works.open(name)
  if ('work' in made && made.work.kind === 'sound') return ofWork(made.work, name)
  // A sound effect that is asked for by its id comes before what a person has under that name.
  const isEffect = named?.kind === 'recipe' && named.id === name
  const own = library && !isEffect ? await entryNamed(library, name, isOut) : undefined
  if (!own) return named ?? lacksPreset(name, isOut)
  if ('wrong' in own) return own
  const { entry, said } = own
  return { id: entry.id, name: entry.name, entry, said }
}

/** A sound as a trial keeps it, and a part of a piece: by its id, with the preset that was asked for. */
export interface Played extends Pick<TrialSound, 'id' | 'preset' | 'content' | 'name'> {
  /** Whether it is an effect, which others go through. A sound can have the same id. */
  readonly isEffect?: true
}

/**
 * What a trial or a piece plays. An instrument as it comes is the same sound as
 * with the preset it comes with. A file is the same sound wherever it lies, and
 * goes by the id that a library gives it.
 */
export async function soundOf(
  { id: asked, preset, content, name, isEffect }: Played,
  { library, hearFile }: Pick<ToolHost, 'library' | 'hearFile'>,
): Promise<Meant> {
  if (isEffect) {
    const its = bankNamed(writtenOf({ id: asked, preset })).find(({ kind }) => kind === 'effect')
    return its ?? { id: asked, name }
  }
  const isFile = isPlace(asked) || isFileName(asked)
  // A trial says what was in it when it was heard. Something else can lie in that place by now.
  const there = isFile && content === undefined ? hearFile?.(asked) : undefined
  const id = content ?? (await there?.catch(() => undefined))?.id ?? asked
  const entry = isId(id) ? library?.get(id) : undefined
  if (entry) return { id, name: entry.name, entry }
  // What was made here, what the library has not and a file that cannot be read are known by their id alone.
  const isOwn = isId(id) || isFile || readWorkName(id).version !== undefined
  return (isOwn ? undefined : await ofPackage(id, preset ?? asItComes(id))) ?? { id, name }
}

/** What comes with the package under an id and can be heard. An effect can have the same id. */
async function ofPackage(id: string, preset: string | undefined): Promise<Meant | undefined> {
  // What is a preset itself has none.
  const written = STOCK_DEVICES.describe(id) ? writtenOf({ id, preset }) : id
  const [known] = bankNamed(written).filter(({ kind }) => kind !== 'effect')
  const packed = known ? undefined : await packedPreset(id)
  return known ?? (packed && entryOfPreset(packed))
}

/** The devices that have a preset of this name. */
export const presetsCalled = (asked: string): readonly CatalogueEntry[] =>
  (names().called.get(plainName(asked)) ?? []).filter(({ preset }) => preset !== undefined)

/** A device, and what is written after it as one of its presets. */
interface WithPreset {
  readonly device: string
  readonly preset: string
}

function withPreset(asked: string): WithPreset | undefined {
  const [device, preset, ...others] = asked.split(BETWEEN.test(asked) ? BETWEEN : ':')
  if (preset === undefined || others.length > 0) return undefined
  return { device: device.trim(), preset: preset.trim().replace(/^"(.*)"$/, '$1') }
}

/** An instrument with one of its presets, where a text is the two as an answer or a person writes them. */
export const presetNamed = (asked: string): CatalogueEntry | undefined =>
  withPreset(asked) && bankNamed(asked).find(({ kind }) => kind === 'sound')

/** The presets of the bank that are written as one of the instrument that plays them. A piece takes them like that too. */
function playedBy(asked: string): readonly CatalogueEntry[] {
  const { device, preset } = withPreset(asked) ?? {}
  if (device === undefined || preset === undefined) return []
  const id = STOCK_DEVICES.ids.find((each) => plainName(each) === plainName(device))
  const its = names().written.get(plainName(preset)) ?? []
  return its.filter(({ instrument }) => id !== undefined && instrument === id)
}

/** Why a text leads nowhere that names a device with a preset it has not. Undefined for any other text. */
function lacksPreset(asked: string, isOut: IsOut): Nowhere | undefined {
  const { device, preset } = withPreset(asked) ?? {}
  if (device === undefined || preset === undefined) return undefined
  const [its] = bankNamed(device).filter((each) => (each.preset ?? each.instrument) === undefined)
  const known = its && STOCK_DEVICES.describe(its.id)
  if (!known) return undefined
  const reader = new FieldReader()
  namedPreset(known, preset, '', reader)
  const [issue] = reader.issues
  const near = issue?.near?.filter((each) => !isOut({ id: its.id, kind: its.kind, preset: each }))
  return issue && { wrong: `${issue.message}.`, near: near ?? [] }
}

/** Whether a device has presets, by a name or with an id of their own. */
export const hasPresets = (device: string): boolean =>
  catalogueEntries().some(
    ({ id, preset, instrument }) =>
      instrument === device || (id === device && preset !== undefined),
  )

/** The preset that each instrument comes with, once it was looked for. It is asked of all that a search goes through. */
const comesWith = new Map<string, string | undefined>()

/**
 * The preset that an instrument comes with. It plays the same samples with that
 * as with none, so the two are one sound. Undefined for one that begins from
 * settings no preset has, and for all that has no presets.
 */
export function asItComes(id: string): string | undefined {
  if (!comesWith.has(id)) comesWith.set(id, presetAsItComes(id))
  return comesWith.get(id)
}

function presetAsItComes(id: string): string | undefined {
  const device = STOCK_DEVICES.describe(id)
  if (!device) return undefined
  const plain = Object.entries(defaultPreset(device).params)
  const its = listPresets(device).find((preset) => {
    const params = presetParams(device, preset)
    return plain.every(([name, value]) => params[name] === value)
  })
  return its?.name
}

/**
 * A sound as it is asked for, where a line of a list was sent with what the
 * sound is called after it. After an instrument the quotes can hold one of its
 * presets, and that is what was meant then.
 */
export async function withoutItsName(asked: string): Promise<string> {
  const text = asked.trim()
  const [, first, title = ''] = LISTED.exec(text) ?? []
  if (first === undefined) return text
  // Nothing but its name can stand after one of these.
  if (isId(first) || readWorkName(first).version !== undefined) return first
  const known = bankNamed(first).filter(({ id }) => id === first)
  const packed = known.length > 0 ? undefined : await packedPreset(first)
  const isItsName = [...known, ...(packed?.id === first ? [packed] : [])].some(
    ({ name }) => plainName(name) === plainName(title),
  )
  if (isItsName) return first
  return hasPresets(first) ? `${first}: ${title}` : text
}
