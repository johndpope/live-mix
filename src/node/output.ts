// The folder on a disk where what was made is kept. Each name has a folder in
// it with all its versions: the sound, the notes, the picture, and a document
// that says what it was made from and what was measured of it.
//
// Several programs can keep something in one folder at the same moment, each of
// them can be killed at any, and a person moves things about in it. So nothing
// here rests on what was seen a moment before. Files are written where nobody
// looks, and then get names that are given only once. A version is there when
// its document is, and the document gets its name last. What is not ours is not
// written into, and no link is followed.

import { mkdir, rename, rmdir } from 'node:fs/promises'
import { join } from 'node:path'

import { encodeWav, type PlanarAudio } from '../core/render/encode'
import {
  findNamed,
  isNextDraft,
  isSameTitle,
  lacking,
  type Meant,
  nameInTurn,
  noSound,
  type Nowhere,
  saidWhole,
  type Titled,
  versionsLike,
} from '../headless/tools/memory-works'
import { digestOf } from '../headless/tools/records'
import {
  type Draft,
  type FoundWork,
  type KeptWork,
  type ListedWork,
  readWorkName,
  versionName,
  type Work,
  type Works,
} from '../headless/tools/works'
import { decodeSound, SoundFileError } from '../library/decode'
import { wholePath } from './library/places'
import { documentText, readDraft, readListed, readVersion, type Version } from './output/document'
import {
  claim,
  clear,
  contentOf,
  isOfSystem,
  look,
  make,
  namesIn,
  notRead,
  realPlace,
  Stage,
  unlessTaken,
  writingInto,
} from './output/files'
import { type DiskShelf, DiskShelves, isFileOf, markOf, soundEnd } from './output/shelves'

/** What the dither of every file is drawn from, so that the same work gives the same bytes. */
const DITHER = 1

/** The highest number of a version. Where a name is read it has six digits at most. */
const MOST_VERSIONS = 999_999

/** How many documents are read at a time. A system lets a program open some hundreds of files. */
const AT_ONCE = 16

/** Where the notes of what was not made here lie. No name of what was made has a space in it. */
const NOTES = 'Notes read'

/** Files that wait for a name, and what calls them by it, in the document as well. */
interface Waiting {
  readonly stage: Stage
  readonly callIt: (name: string) => Promise<void>
}

/** Keeps what is made as files for a person to open, and finds it again by its name. */
export class OutputFolder implements Works {
  /** Its whole path. */
  readonly folder: string
  private readonly shelves: DiskShelves

  /**
   * `version` is that of live-mix, and `now` says when a thing was made. The
   * folder itself is made when the first thing is kept in it.
   */
  constructor(
    folder: string,
    private readonly version: string,
    private readonly now: () => Date = () => new Date(),
  ) {
    this.folder = wholePath(folder)
    this.shelves = new DiskShelves(this.folder)
  }

  // --- Keeping ----------------------------------------------------------------------------

  keep(
    work: Work,
    audio: readonly PlanarAudio[],
    picture?: Uint8Array,
    midi?: Uint8Array,
  ): Promise<KeptWork> {
    const variations = audio.length
    return this.writing({ ...work, variations }, async (waiting) => {
      const { stage } = waiting
      for (const [index, sound] of audio.entries()) {
        const wav = encodeWav(sound, { bitDepth: 24, dither: { seed: DITHER } })
        await stage.write(soundEnd(index + 1, variations), new Uint8Array(wav))
      }
      if (midi) await stage.write('.mid', midi)
      if (picture) await stage.write('.png', picture)
      for (let turn = await this.shelves.turnOf(work); ; turn += 1) {
        const name = nameInTurn(work, turn)
        const version = await this.keepAs(name, work, waiting)
        if (version === undefined) continue
        const files = this.shelves.filesOf(name, version, variations, new Set(stage.files()))
        const { liveMix = this.version } = work
        return { ...work, name: versionName(name, version), variations, liveMix, files }
      }
    })
  }

  draft(draft: Omit<Draft, 'name'>): Promise<Draft> {
    const { drafts } = this.shelves
    return this.writing(draft, async ({ stage, callIt }) => {
      await unlessTaken(mkdir(drafts))
      if (!(await this.shelves.hasDrafts())) {
        throw new Error(
          `Drafts cannot be kept: "${drafts}" is not a folder. Move it away and ask again.`,
        )
      }
      return writingInto(drafts, async () => {
        for (let turn = await this.shelves.turnOf(draft); ; turn += 1) {
          const name = nameInTurn(draft, turn)
          const shelf = await this.shelves.at(name)
          if (shelf.isThere && !(await this.shelves.isOf(shelf, draft))) continue
          const full = versionName(name, 'draft')
          await callIt(full)
          const path = this.shelves.documentOf(name, 'draft')
          if (!(await claim(stage.path('.json'), path))) {
            const there = await readDraft(path)
            if (typeof there === 'string' || !isNextDraft(draft, there)) continue
            await rename(stage.path('.json'), path)
          }
          return { ...draft, name: full }
        }
      })
    })
  }

  /** The same notes of one name have one file. Others get a number after it. */
  keepNotes(of: string, midi: Uint8Array): Promise<string> {
    const folder = join(this.folder, NOTES)
    const { name, version, variation } = readWorkName(of)
    const full =
      (version === undefined ? name : versionName(name, version)) +
      (variation === undefined ? '' : `-${variation}`)
    return writingInto(folder, async () => {
      const stage = await Stage.in(this.folder)
      try {
        await stage.write('.mid', midi)
        await unlessTaken(mkdir(folder))
        if (!(await look(folder))?.isDirectory()) {
          throw new Error(
            `Notes cannot be kept: "${folder}" is not a folder. Move it away and ask again.`,
          )
        }
        for (let turn = 1; ; turn += 1) {
          const path = join(folder, `${turn === 1 ? full : `${full} ${turn}`}.mid`)
          if (await claim(stage.path('.mid'), path)) return path
          const there = await contentOf(path)
          if (typeof there !== 'string' && Buffer.compare(there, midi) === 0) return path
        }
      } finally {
        await stage.leave()
      }
    })
  }

  /** Does what keeps a thing, with a stage for its files that goes away again. */
  private writing<T>(
    its: Version | Omit<Draft, 'name'>,
    act: (waiting: Waiting) => Promise<T>,
  ): Promise<T> {
    const made = this.now()
    return writingInto(this.folder, async () => {
      const stage = await Stage.in(this.folder)
      const callIt = async (name: string) => {
        await stage.rename(name)
        await stage.write('.json', documentText(its, { liveMix: this.version, name, made }))
      }
      try {
        return await act({ stage, callIt })
      } finally {
        await stage.leave()
      }
    })
  }

  /**
   * Makes a thing the next version of a name, and answers its number. Undefined
   * where the name is somebody else's.
   */
  private async keepAs(name: string, work: Titled, waiting: Waiting): Promise<number | undefined> {
    const folder = this.shelves.folderOf(name)
    for (;;) {
      const shelf = await this.shelves.at(name)
      if (shelf.isThere) {
        const isOurs = await this.shelves.isOf(shelf, work)
        return isOurs ? this.claimNext(shelf, waiting) : undefined
      }
      if (shelf.hasDraft) {
        const draft = await readDraft(this.shelves.documentOf(name, 'draft'))
        if (typeof draft !== 'string' && !isSameTitle(draft, work)) return undefined
      }
      await waiting.callIt(versionName(name, 1))
      // A folder with no version in it is not ours. So it comes with its first one, or not at all.
      if (await waiting.stage.become(folder)) return 1
      // Somebody was quicker, or this disk does not move a folder that files were just written in.
      if (!(await unlessTaken(mkdir(folder)))) continue
      try {
        return await this.claimNext(shelf, waiting)
      } catch (error) {
        await rmdir(folder).catch(() => undefined)
        throw error
      }
    }
  }

  /** Gives a version the next number that nobody has. Undefined when there is none left. */
  private claimNext(
    { name, versions }: DiskShelf,
    { stage, callIt }: Waiting,
  ): Promise<number | undefined> {
    const folder = this.shelves.folderOf(name)
    return writingInto(folder, async () => {
      for (let version = (versions.at(-1) ?? 0) + 1; version <= MOST_VERSIONS; version += 1) {
        const full = versionName(name, version)
        const mark = join(folder, markOf(full))
        if (!(await make(mark, ''))) continue
        try {
          // Somebody can have had the number since. Or a person deleted its document and nothing else.
          if ((await namesIn(folder)).some((file) => isFileOf(full, file))) continue
          await callIt(full)
          if (await stage.claimIn(folder)) return version
        } finally {
          await clear(mark)
        }
      }
      return undefined
    })
  }

  // --- Finding ------------------------------------------------------------------------------

  async open(text: string): Promise<FoundWork> {
    const found = await this.find(text)
    if ('wrong' in found) return found
    const { name, version } = found
    if (version !== 'draft') {
      const its = await this.versionOf(found, version)
      return 'wrong' in its ? its : { work: its }
    }
    const draft = await readDraft(this.shelves.documentOf(name, version))
    return typeof draft === 'string'
      ? notOpened(found, draft)
      : { draft: { ...draft, name: versionName(name, version) } }
  }

  newest(its: Titled): Promise<KeptWork | undefined> {
    return this.reading(async () => {
      const found = await this.open(nameInTurn(its, await this.shelves.turnOf(its)))
      return 'work' in found && isSameTitle(found.work, its) ? found.work : undefined
    })
  }

  newestThat(its: Titled, isIt: (work: KeptWork) => boolean): Promise<KeptWork | undefined> {
    return this.reading(async () => {
      const name = nameInTurn(its, await this.shelves.turnOf(its))
      const shelf = await this.shelves.at(name)
      const left = [...shelf.versions].reverse()
      while (left.length > 0) {
        const some = left
          .splice(0, AT_ONCE)
          .map((version) => this.versionOf({ name, shelf, version }, version))
        for (const work of await Promise.all(some)) {
          if (!('wrong' in work) && isSameTitle(work, its) && isIt(work)) return work
        }
      }
      return undefined
    })
  }

  async all(): Promise<readonly ListedWork[]> {
    const there = await this.reading(async () => {
      const listed: { readonly made: number; readonly work: ListedWork }[] = []
      for (const name of new Set(await this.shelves.names())) {
        const { versions, hasDraft } = await this.shelves.at(name)
        // Where a person broke the newest, what is said of the name is as the one before it has it.
        for (const version of versions.length > 0 ? [...versions].reverse() : ['draft' as const]) {
          if (version === 'draft' && !hasDraft) continue
          const its = await readListed(this.shelves.documentOf(name, version))
          if (!its) continue
          const { made, ...document } = its
          listed.push({ made, work: { name, versions, ...document } })
          break
        }
      }
      return listed
    })
    return there.sort((a, b) => b.made - a.made).map(({ work }) => work)
  }

  async audio(text: string): Promise<readonly PlanarAudio[]> {
    const found = await this.find(text)
    if ('wrong' in found) throw new Error(saidWhole(found))
    const { name, version, variation } = found
    if (version === 'draft') throw new Error(noSound(name))
    const its = await this.versionOf(found, version)
    if ('wrong' in its) throw new Error(saidWhole(its))
    const sounds: PlanarAudio[] = []
    const last = variation ?? its.variations
    for (let each = variation ?? 1; each <= last; each += 1) {
      sounds.push(await this.sound(name, version, each, its.variations))
    }
    return sounds
  }

  async picture(text: string): Promise<Uint8Array | undefined> {
    const found = await this.open(text)
    if ('wrong' in found) throw new Error(saidWhole(found))
    const path = 'work' in found ? found.work.files?.picture : undefined
    const content = path === undefined ? undefined : await contentOf(path)
    return typeof content === 'string' ? undefined : content
  }

  async mark(): Promise<string> {
    // Some disks hand a name back with its accents taken off their letters.
    return digestOf((await realPlace(this.folder)).normalize('NFC'))
  }

  /** Does what reads the folder. Where the system does not let it, the folder is named with what to do. */
  private async reading<T>(read: () => Promise<T>): Promise<T> {
    try {
      return await read()
    } catch (error) {
      throw isOfSystem(error)
        ? new Error(`${notRead(this.folder, error)}, or name another folder.`, { cause: error })
        : error
    }
  }

  /** Reads a name against what is on the disk. */
  private async find(text: string): Promise<Meant<DiskShelf> | Nowhere> {
    try {
      return await findNamed(text, this.shelves)
    } catch (error) {
      if (!isOfSystem(error)) throw error
      return { wrong: `${notRead(this.folder, error)}, or name another folder.`, near: [] }
    }
  }

  /** The version that a name was found to mean, or what is wrong with it. */
  private async versionOf(found: Meant<DiskShelf>, version: number): Promise<KeptWork | Nowhere> {
    const { name, shelf, variation } = found
    const its = await readVersion(this.shelves.documentOf(name, version))
    if (typeof its === 'string') return notOpened(found, its)
    const full = versionName(name, version)
    const files = this.shelves.filesOf(name, version, its.variations, shelf.files)
    return lacking(full, variation, its.variations) ?? { ...its, name: full, files }
  }

  private async sound(
    name: string,
    version: number,
    variation: number,
    variations: number,
  ): Promise<PlanarAudio> {
    const full = versionName(name, version)
    const file = full + soundEnd(variation, variations)
    const sound = await soundIn(join(this.shelves.folderOf(name), file))
    if (typeof sound !== 'string') return sound
    const which = variations === 1 ? full : `${full}-${variation}`
    throw new Error(
      `The sound of "${which}" cannot be read. ${sound} Put that right, or send a change to "${full}": that makes a new version with a sound of its own.`,
    )
  }
}

/** The sound in a file, or why there is none that can be read. */
async function soundIn(path: string): Promise<PlanarAudio | string> {
  const content = await contentOf(path)
  if (typeof content === 'string') return content
  try {
    const { audio, sampleRate } = decodeSound(content)
    return { channels: audio, sampleRate }
  } catch (error) {
    if (!(error instanceof SoundFileError)) throw error
    return `"${path}" is no sound that can be read: ${error.message}`
  }
}

/** What is said of a document that cannot be read. */
function notOpened({ name, shelf, version }: Meant<DiskShelf>, why: string): Nowhere {
  const near = versionsLike(name, shelf, version)
  const rather = near.length > 0 ? 'go on from another version' : 'send the whole document again'
  return {
    wrong: `"${versionName(name, version)}" cannot be opened. ${why} Put that right, or ${rather}.`,
    near,
  }
}
