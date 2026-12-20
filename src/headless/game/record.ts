// What a bake leaves beside the bank for the one after it: which files there
// are its own, what each thing was made from, and what was found when it was
// made. So the next one makes only what was changed, goes on where this one
// was ended, says again what there is to say of what stands, and writes over
// nothing that is somebody's. A game has no use for any of it, and the bank is
// read by games alone, so it is in a file of its own.

import { canonicalJson, type JsonValue } from '../../core/json'
import { type GameBank } from '../../game/types'
import { idOfText } from '../../library/entry'
import { freeName } from './file-names'
import { type GameFolder } from './games'
import { type Baked, type MadeThing, type Thing, type ThingKind, type WrongFound } from './thing'

/** The bank that a game reads, and what the next bake reads. Until one is done the second of them lies there alone. */
export const BANK_FILE = 'bank.json'
export const RECORD_FILE = 'bake.json'
/** The code that plays the bank. Whoever builds the game gets the folder, and not what was answered to a bake. */
export const PLAY_FILE = 'how-to-play.md'

/** What was made is written down with what comes next, or after so long where nothing does, in milliseconds. */
const SOON_MS = 1000

const FORMAT = 1
const ABOUT =
  'What bake_game_audio knows its own files by when it bakes into this folder again. Keep it beside them. A game has no use for it.'

/** The folder that the files of each kind are in. */
const FOLDERS: Readonly<Record<ThingKind, string>> = {
  sound: 'sounds',
  bed: 'ambience',
  sting: 'stings',
  line: 'lines',
  music: 'music',
}

/** A thing as it was made. */
export interface KeptThing extends Pick<MadeThing, 'strength'> {
  /** What the names of its files begin with: `sounds/old-door`. */
  readonly at: string
  /** A hash of all that it was made from. */
  readonly made: string
  readonly baked: Baked
  /** What there is to say of it. */
  readonly said: readonly string[]
  /** How loud its loudest moment is, in LUFS. Null where that was not measured. */
  readonly loudest: number | null
  /** What each of its files takes in bytes, as it is and once it is decoded. */
  readonly sizes: Readonly<Record<string, readonly [file: number, decoded: number]>>
  /** What was found wrong with its notes, where it is a piece. */
  readonly wrong?: WrongFound
}

/** Files that were taken away: how many, and what they weighed in bytes. */
export interface Tidied {
  readonly files: number
  readonly bytes: number
}

/** A thing as it is written down: with what the rest of it is known by, so that a change by hand shows. */
type WrittenThing = KeptThing & { readonly known: string }

/** What is in the file. */
interface Written {
  readonly format: typeof FORMAT
  readonly about: string
  /** What the last bank is known by that was baked, and the one before it. */
  readonly banks: readonly string[]
  /** All files that bakes wrote here. */
  readonly files: readonly string[]
  /** The same of the last code that was written beside it. Absent where none was. */
  readonly pages?: readonly string[]
  readonly things: Readonly<Record<string, WrittenThing>>
}

/** The record of a folder that nothing was baked into. */
const NOTHING: Pick<Written, 'banks' | 'files' | 'pages' | 'things'> = {
  ...{ banks: [], files: [], things: {} },
}

/** A short text that is another one when anything in a value is. */
export const hashOf = (value: JsonValue): string =>
  idOfText(JSON.stringify(canonicalJson(value))).slice('lib:'.length)

/** The record of one folder, while something is baked into it. */
export class BakeRecord {
  private readonly ours: Set<string>
  private readonly foreign: readonly string[]
  private things: ReadonlyMap<string, WrittenThing>
  private banks: readonly string[]
  private pages: readonly string[]
  /** The files of earlier bakes that were written over. The bank there may name them. */
  private readonly over = new Set<string>()
  /** What is in the file now. */
  private text?: string
  private saving: Promise<void> = Promise.resolve()
  /** The save that has not begun, and the one that comes by itself. */
  private next?: Promise<void>
  private soon?: ReturnType<typeof setTimeout>
  /** The bank that was written while this bake went on. */
  private since?: string
  /** The writing of one that comes by itself, and the last that did. */
  private following?: ReturnType<typeof setTimeout>
  private followed: Promise<void> = Promise.resolve()

  private constructor(
    private readonly folder: GameFolder,
    private readonly there: Set<string>,
    private readonly bank: string | undefined,
    { banks, files, pages = [], things }: typeof NOTHING,
  ) {
    this.banks = banks
    this.pages = pages
    // The bank and the record are no sound of a thing, whatever is written in a record: what is ours may be taken away.
    const isSound = (file: string): boolean => ![BANK_FILE, RECORD_FILE, PLAY_FILE].includes(file)
    this.ours = new Set(files.filter((file) => there.has(file) && isSound(file)))
    this.foreign = [...there].filter((file) => !this.ours.has(file))
    this.things = new Map(Object.entries(things))
  }

  /** Reads what stands in a folder, or says why nothing is baked into it. */
  static async open(folder: GameFolder): Promise<BakeRecord | { readonly wrong: string }> {
    const there = new Set(await folder.files())
    const bank = there.has(BANK_FILE) ? await folder.read(BANK_FILE) : undefined
    const text = there.has(RECORD_FILE) ? await folder.read(RECORD_FILE) : undefined
    const written = text === undefined ? NOTHING : writtenIn(text)
    const { path } = folder
    if (!written) {
      return {
        wrong: `"${path}/${RECORD_FILE}" is no file that this version of live-mix wrote, and nothing is written over that may be somebody's. Move what is in that folder away, or give the bank another title, and bake again.`,
      }
    }
    if (bank !== undefined && text === undefined) {
      return {
        wrong: `"${path}/${BANK_FILE}" has no ${RECORD_FILE} beside it, by which a bake knows what is its own there, and nothing is written over that may be somebody's. Put that back, or move all that is in the folder away, and bake again.`,
      }
    }
    if (bank !== undefined && !written.banks.includes(hashIn(bank) ?? '')) {
      return {
        wrong: `"${path}/${BANK_FILE}" is not as a bake wrote it, and nothing is written over that may be somebody's. Move it away, and bake again. What was changed in it by hand belongs in the bank that is sent here: this one is made from that.`,
      }
    }
    const record = new BakeRecord(folder, there, bank, written)
    record.text = text
    return record
  }

  /** The bank that is there, or undefined where there is none yet. */
  get shipped(): GameBank | undefined {
    return this.bank === undefined ? undefined : (JSON.parse(this.bank) as GameBank)
  }

  /** What is known of a thing, by its place in the bank. */
  get(path: string): KeptThing | undefined {
    return this.things.get(path)
  }

  /** The same, where it was made from this and all of it is there. */
  standing(path: string, made: string): KeptThing | undefined {
    const kept = this.things.get(path)
    const isWhole = kept && Object.keys(kept.sizes).every((file) => this.there.has(file))
    return isWhole && kept.made === made ? kept : undefined
  }

  /**
   * What the names of the files of each of these begin with. One that was made
   * before keeps what it has, unless a file that is somebody else's is in its
   * way by now.
   */
  placesFor(things: readonly Thing[]): ReadonlyMap<string, string> {
    const others = this.foreign.map((file) => file.toLowerCase())
    const isFree = (at: string): boolean => !others.some((file) => isFileAt(file, at))
    const used = new Set([...this.things.values()].map(({ at }) => at))
    return new Map(
      things.map(({ path, kind, names }) => {
        const before = this.things.get(path)?.at
        if (before !== undefined && isFree(before)) return [path, before]
        const folders = names.slice(0, -1).map((name) => freeName(name, () => true))
        const folder = [FOLDERS[kind], ...folders].join('/')
        const name = freeName(names[names.length - 1], (each) => {
          const at = `${folder}/${each}`
          return !used.has(at) && isFree(at)
        })
        used.add(`${folder}/${name}`)
        return [path, `${folder}/${name}`]
      }),
    )
  }

  /**
   * Writes the files of a thing, and keeps what it is. That they are ours is
   * written down before they are: where a bake ends in between, the next one
   * would take them for somebody's. That they are there is written down a little
   * later. To write the whole record takes longer than to make a line, and there
   * can be thousands of those.
   */
  async keep(path: string, kept: KeptThing, files: ReadonlyMap<string, Uint8Array>): Promise<void> {
    for (const file of files.keys()) this.ours.add(file)
    const before = this.things.get(path)
    // Until they are all there it is none that was made.
    this.things = new Map([...this.things].filter(([each]) => each !== path))
    try {
      await this.save()
      for (const [file, bytes] of files) {
        await this.folder.write(file, bytes)
        if (this.there.has(file)) this.over.add(file)
        this.there.add(file)
      }
    } catch (error) {
      // While none of its files is written over it is the one that it was.
      const isAsItWas = before && !Object.keys(before.sizes).some((file) => this.over.has(file))
      if (isAsItWas) this.things = new Map([...this.things, [path, before]])
      throw error
    }
    this.things = new Map([...this.things, [path, asWritten(kept)]])
    this.soon ??= setTimeout(() => void this.save().catch(() => undefined), SOON_MS)
  }

  /** Keeps what was found wrong with the notes of what is there. It is written down with what comes next. */
  note(found: ReadonlyMap<string, WrongFound>): void {
    const noted = [...this.things].map(([path, thing]): readonly [string, WrittenThing] => {
      const wrong = found.get(path)
      return [path, wrong ? asWritten({ ...thing, wrong }) : thing]
    })
    this.things = new Map(noted)
  }

  /**
   * Has the bank follow what lies there, a little later, where a file was written
   * over that the one before it names. A bake whose program is killed leaves
   * nothing in order, and it can have minutes before it until it is done.
   */
  follow(bank: () => GameBank, paths: readonly string[]): void {
    if (this.over.size === 0 || this.bank === undefined) return
    this.following ??= setTimeout(() => {
      this.following = undefined
      this.followed = this.leave(bank(), paths).catch(() => undefined)
    }, SOON_MS)
  }

  /**
   * Leaves a folder whose bake was ended. Where that wrote over a file which the
   * bank there names, a game would take the wrong stretch out of it. So `bank` is
   * written in its place, which has what lies there by now. A folder that has no
   * bank yet gets none: it would be half of one.
   */
  async leave(bank: GameBank, paths: readonly string[]): Promise<void> {
    if (this.over.size > 0 && this.bank !== undefined) await this.close(bank, paths)
    else await this.save()
  }

  /**
   * Writes the bank, where it is another one than is there, and what is known of
   * its things in their order. Answers whether it was another, and with those
   * files of earlier bakes that it does not name.
   */
  async close(
    bank: GameBank,
    paths: readonly string[],
  ): Promise<{ readonly isNewBank: boolean; readonly unused: readonly string[] }> {
    clearTimeout(this.following)
    this.following = undefined
    await this.followed
    const text = `${JSON.stringify(bank, null, 2)}\n`
    const now = hashOf(JSON.parse(text) as JsonValue)
    const known = (its: string | undefined) => (its === undefined ? undefined : hashIn(its))
    const before = known(this.since ?? this.bank)
    const named = new Set(paths)
    const others = [...this.things].filter(([path, { sizes }]) => {
      const files = Object.keys(sizes)
      return !named.has(path) && files.length > 0 && files.every((file) => this.there.has(file))
    })
    const its = paths.flatMap((path) => {
      const kept = this.things.get(path)
      return kept ? [[path, kept] as const] : []
    })
    this.things = new Map([...its, ...others])
    // Both, since a bake can end between the one file and the other.
    if (now !== before) this.banks = [now, ...(before === undefined ? [] : [before])]
    await this.save()
    if (now !== before) {
      await this.folder.write(BANK_FILE, text)
      this.since = text
    }
    const used = new Set(its.flatMap(([, { sizes }]) => Object.keys(sizes)))
    return {
      isNewBank: now !== known(this.bank),
      unused: [...this.ours].filter((file) => !used.has(file)).sort(),
    }
  }

  /**
   * Writes the code that plays the bank beside it, where it is another than is there. A file of
   * that name which no bake wrote, or which somebody changed since, is left as it is, and so is
   * one that has the name in other letters: on many disks that is the same file. Answers whether
   * what lies there is this.
   */
  async explain(text: string): Promise<boolean> {
    // Looked at anew: a bake takes a while, and somebody can have put one there since it began.
    const there = await this.folder.files()
    const alike = there.filter((file) => file.split('/')[0].toLowerCase() === PLAY_FILE)
    if (alike.some((file) => file !== PLAY_FILE)) return false
    // One that cannot be read is a link, and none of ours.
    const before =
      alike.length > 0 ? await this.folder.read(PLAY_FILE).catch(() => null) : undefined
    if (before === text) return true
    if (before === null || (before !== undefined && !this.pages.includes(hashOf(before))))
      return false
    // Both, as with the bank.
    this.pages = [hashOf(text), ...(before === undefined ? [] : [hashOf(before)])]
    await this.save()
    await this.folder.write(PLAY_FILE, text)
    return true
  }

  /**
   * Takes files of earlier bakes away, of those that `close` named, and answers
   * how many went and what they weighed in bytes, with those that are left: what
   * is a link is none of ours any more. What was made of the others is known no
   * more either: where it comes back it is made anew.
   */
  async tidy(
    files: readonly string[],
  ): Promise<{ readonly tidied: Tidied; readonly unused: readonly string[] }> {
    const gone = new Map<string, number>()
    for (const file of files) {
      const bytes = await this.folder.remove(file)
      if (bytes !== undefined) gone.set(file, bytes)
    }
    for (const file of gone.keys()) this.ours.delete(file)
    this.things = new Map(
      [...this.things].filter(
        ([, { sizes }]) => !Object.keys(sizes).some((each) => gone.has(each)),
      ),
    )
    await this.save()
    const bytes = [...gone.values()].reduce((sum, each) => sum + each, 0)
    return { tidied: { files: gone.size, bytes }, unused: files.filter((file) => !gone.has(file)) }
  }

  /**
   * Has the record written down as it is by now, one time after the other. All who
   * ask while one is written share the next, which comes even where that one failed.
   */
  private save(): Promise<void> {
    this.next ??= this.saving.then(() => {
      this.next = undefined
      return this.write()
    })
    const next = this.next
    this.saving = next.catch(() => undefined)
    return next
  }

  /** Writes the record, where it is another than it was. */
  private async write(): Promise<void> {
    clearTimeout(this.soon)
    this.soon = undefined
    const written: Written = {
      ...{ format: FORMAT, about: ABOUT, banks: this.banks, files: [...this.ours].sort() },
      ...(this.pages.length > 0 && { pages: this.pages }),
      things: Object.fromEntries(this.things),
    }
    const text = `${JSON.stringify(written, null, 2)}\n`
    if (text === this.text) return
    await this.folder.write(RECORD_FILE, text)
    this.text = text
  }
}

/** Whether a file is one of those whose names begin with `at`: `sounds/door.wav` and `sounds/door_2.wav`, and not `sounds/door-2.wav`. */
const isFileAt = (file: string, at: string): boolean =>
  file.startsWith(at) && ['', '.', '_', '/'].includes(file.charAt(at.length))

/** What a bank is known by however its text is laid out, or undefined where a text is none. */
function hashIn(text: string): string | undefined {
  const value = valueIn(text)
  return value === undefined ? undefined : hashOf(value)
}

const knownBy = (thing: object): string => hashOf(JSON.parse(JSON.stringify(thing)) as JsonValue)

/** A thing with what it is known by. What it was known by before is no part of that. */
function asWritten(thing: KeptThing & { readonly known?: string }): WrittenThing {
  const its = { ...thing, known: undefined }
  return { ...its, known: knownBy(its) }
}

/**
 * What a bake wrote down. A thing that was changed by hand since is none that
 * was made: what it says of its files can not be gone by, so it is made again.
 */
function writtenIn(text: string): typeof NOTHING | undefined {
  const value = valueIn(text) as Partial<Written> | null | undefined
  if (value?.format !== FORMAT) return undefined
  const { banks, files, pages, things } = value
  if (!Array.isArray(banks) || !Array.isArray(files)) return undefined
  if (typeof things !== 'object' || things === null) return undefined
  const asKept = Object.entries(things).filter(([, its]: [string, WrittenThing | null]) => {
    const { known, ...rest } = its ?? { known: '' }
    return known === knownBy(rest)
  })
  return {
    ...{ banks: banks as string[], files: files as string[], things: Object.fromEntries(asKept) },
    ...(Array.isArray(pages) && { pages: pages as string[] }),
  }
}

function valueIn(text: string): JsonValue | undefined {
  try {
    return JSON.parse(text) as JsonValue
  } catch {
    return undefined
  }
}
