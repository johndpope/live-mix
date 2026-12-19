// What a scan tells a person when it is done: what was found, and what was
// passed over and why. Nothing is passed over in silence, or somebody looks for
// a sound that nobody ever told them was left out.

import { type SoundLibrary } from '../../library/library'
import {
  type LibraryInstrument,
  type LibrarySound,
  type SoundFamily,
  type SoundPlace,
} from '../../library/types'
import { cleaned } from '../../library/words'
import { type Unread } from './read-file'

/** Why a file is passed over, in a word, and what is said of it. */
const REASONS = {
  unreadable: 'These could not be read. Each has its own reason beside it.',
  long: 'These are longer than ten minutes, which is the most for one sound.',
  large: 'These are too large: the most is 500 MB for a sound and 5 MB for an instrument.',
  ffmpeg:
    'Only ffmpeg reads files of this kind, and none was found on this computer. Install it, then look through the folder again.',
  cloud:
    'These are only in a cloud, and to open them would fetch them. Have them kept on this computer, then look through the folder again.',
  pack: 'These are packs of Live that are not installed. Open each of them in Live, which installs it, then look through the folder that it was installed in.',
  outside:
    'These lead out of the folder, or are SFZ or DSPRESET files that name a file outside it or by its whole path, and none of that is opened. Name a folder that holds both, and have such a file name its sounds from where it lies itself.',
  partly:
    'These name a file outside the folder, or one by its whole path, and none of that is opened. Name a folder that holds both, and have such a file name its sounds from where it lies itself.',
  gone: 'These went away or were changed while the folder was looked through. Look through it again.',
  live: 'Only Live opens these samples, since it packed them in a way of its own. Export from Live what you want to use here, as WAV files.',
  kontakt:
    'These are files of Kontakt, and only Kontakt opens them. Recordings that lie beside them as WAV, AIFF, FLAC or CAF files are read all the same.',
  rex: 'These are REX loops, which are not read here. Export them as WAV files from a program that plays them.',
  soundfont: 'These are SoundFonts, which are not read here yet.',
  preset:
    'These are presets with no recordings in them, such as those of a synthesizer or of plug-ins of other makers. There is nothing in them that can be played here.',
  hidden:
    'These are hidden: their names begin with a dot, or a Mac has packed them beside the others.',
  other: 'These are neither sounds nor instruments of a kind that is read here.',
} satisfies Record<
  Unread | 'partly' | 'pack' | 'kontakt' | 'rex' | 'soundfont' | 'preset' | 'hidden' | 'other',
  string
>

export type PassedWhy = keyof typeof REASONS

/** A file that was passed over. What it is called is the word of whoever made it. */
export interface PassedExample {
  /** Its path under the folder, without the front of a long one. */
  readonly path: string
  /** What is wrong with it, for one with a reason of its own. */
  readonly said?: string
  /** What an instrument's file names that lies outside the folder. */
  readonly names?: string
}

/** The files that were passed over for one reason. */
export interface PassedFiles {
  readonly why: PassedWhy
  /** They are in the library all the same, and only what they name outside of the folder is not. Left out of all others. */
  readonly isIn?: true
  readonly count: number
  readonly said: string
  /** The first few of them. */
  readonly examples: readonly PassedExample[]
}

/** What a scan of a folder found. */
export interface ScanReport {
  /** The whole path of the folder. */
  readonly folder: string
  /** The sounds that are in it, how many of them go round, and how many there are of each family. */
  readonly sounds: number
  readonly loops: number
  readonly families: Readonly<Partial<Record<SoundFamily, number>>>
  readonly instruments: number
  /** The sounds that were in it once and whose files are not there now. They are kept, for when they come back. */
  readonly away: number
  /** How many files were known already and have not changed, and how many were read. */
  readonly known: number
  readonly read: number
  /** How many of those that were read have not changed either: an older version had read them. Left out where none was. */
  readonly again?: number
  /** How many of them were read before and are other files since. Left out where none was. */
  readonly changed?: number
  /**
   * How many are instruments whose own files are as they were: a recording or a text that they are made of is another
   * one since, is gone, or is there now. Left out where none was.
   */
  readonly anew?: number
  readonly passed: readonly PassedFiles[]
  readonly seconds: number
}

const MOST_EXAMPLES = 3
const LONGEST_PATH = 120

/** A path to show: without signs that cannot be seen, and with its end, which says the most. */
export function shown(path: string, longest = LONGEST_PATH): string {
  const whole = cleaned(path.slice(-4 * longest), 4 * longest)
  if (whole.length <= longest) return whole
  // The cut can fall inside a sign that takes two places.
  return `…${whole.slice(1 - longest).replace(/^[\uDC00-\uDFFF]/, '')}`
}

/** Counts what is passed over, and keeps the first few of each kind. */
export class Tally {
  private readonly all = new Map<PassedWhy, { count: number; examples: PassedExample[] }>()
  private readonly paths = new Map<string, PassedWhy>()

  /** Why a file was passed over, when it was. */
  why(path: string): PassedWhy | undefined {
    return this.paths.get(path)
  }

  add(why: PassedWhy, path: string, more: Omit<PassedExample, 'path'> = {}): void {
    if (this.paths.has(path)) return
    this.paths.set(path, why)
    const so = this.all.get(why) ?? { count: 0, examples: [] }
    this.all.set(why, so)
    so.count += 1
    if (so.examples.length < MOST_EXAMPLES) so.examples.push({ path: shown(path), ...more })
  }

  /** What was passed over, what a person can do something about first. */
  report(): PassedFiles[] {
    return (Object.keys(REASONS) as PassedWhy[]).flatMap((why) => {
      const so = this.all.get(why)
      return so ? [{ why, ...(why === 'partly' && { isIn: true }), said: REASONS[why], ...so }] : []
    })
  }
}

/** How much there is in a folder. */
type Counts = Pick<ScanReport, 'sounds' | 'loops' | 'families' | 'instruments' | 'away'>

/** The sounds that lie in one folder: those that are there, by their ids as well, and how many have gone. */
interface Lying {
  readonly sounds: LibrarySound[]
  readonly ids: Set<string>
  away: number
}

/** What lies in each folder of a library, and how much that comes to for each that was asked for. */
interface Counted {
  readonly instruments: readonly LibraryInstrument[]
  readonly lying: ReadonlyMap<string, Lying>
  readonly counts: Map<string, Counts>
}

/**
 * What was counted last, by the list of sounds that it was counted in. A library gives the same
 * list until something changes, and each answer asks how much there is in every folder.
 */
const counted = new WeakMap<readonly LibrarySound[], Counted>()

/** Goes through the sounds of a library once, and puts each where it lies. */
function lyingIn(library: SoundLibrary): ReadonlyMap<string, Lying> {
  const all = new Map<string, Lying>()
  for (const sound of library.sounds()) {
    // A note of an instrument can be a file of its own in another folder, and counts for that one.
    const places = sound.places.filter(({ stretch }) => !stretch)
    for (const folder of new Set(places.map((place) => place.folder))) {
      const its = all.get(folder) ?? { sounds: [], ids: new Set(), away: 0 }
      all.set(folder, its)
      const own = places.filter((place) => place.folder === folder)
      if (own.some(({ away }) => !away)) {
        its.sounds.push(sound)
        its.ids.add(sound.id)
        // What a file held before it was changed is kept as well, and the file is there.
      } else if (own.some((place) => !library.isChanged(place))) its.away += 1
    }
  }
  return all
}

/** How much there is in one folder now. */
export function countsIn(library: SoundLibrary, folder: string): Counts {
  const [all, instruments] = [library.sounds(), library.instruments()]
  let known = counted.get(all)
  if (known?.instruments !== instruments) {
    known = { instruments, lying: lyingIn(library), counts: new Map() }
    counted.set(all, known)
  }
  const counts = known.counts.get(folder) ?? countOf(folder, known)
  known.counts.set(folder, counts)
  return counts
}

function countOf(folder: string, { instruments, lying }: Counted): Counts {
  const { sounds = [], ids, away = 0 } = lying.get(folder) ?? {}
  const isHere = (place: SoundPlace) => place.folder === folder && !place.stretch && !place.away
  const families = new Map<SoundFamily, number>()
  for (const { family } of sounds) {
    families.set(family.value, (families.get(family.value) ?? 0) + 1)
  }
  return {
    sounds: sounds.length,
    loops: sounds.filter(({ loop }) => loop.value).length,
    families: Object.fromEntries([...families].sort(([, a], [, b]) => b - a)),
    instruments: instruments.filter(({ made, places, zones }) =>
      made === 'names' ? zones.every(({ sound }) => ids?.has(sound)) : places.some(isHere),
    ).length,
    away,
  }
}
