// A part that lies a half step beside the key in all of a section: its line was
// written there by mistake, or its recording was moved by one too many. None of
// its tones has a reason of its own then, and what is read of the others is read
// without it.

import { inKey, type TimedChord } from '../music'
import { type PlacedSection, type Timeline } from '../piece/timeline'
import { type PlacedTone, type Scene } from './harmony-scene'
import { belongs } from './notes'
import { TONE_FRAME } from './tones'
import { around } from './tones-figures'

/** A part that is so in a section. */
export interface OffKey {
  readonly part: string
  readonly place: PlacedSection
  /** By how many half steps it would be in the key: the way that goes with what the others play, and both where they do not tell. */
  readonly by: readonly number[]
  readonly tones: readonly PlacedTone[]
}

/**
 * So many different notes of a part are wrong: three are what a major key
 * borrows from the minor one on its root. No more than this share of its tones
 * is right as they are, and no less than this a half step further.
 */
const OFF = { wrong: 4, right: 0.5, moved: 0.9 } as const
/** The others play so many tones there, of which this share is right. A section that leaves its key does so with more than one part. */
const OTHERS = { tones: 8, right: 0.9 } as const
/** One way back goes with the others where so many of the tones would be played by them as well, and fewer than this the other way. */
const GOES = { most: 0.5, least: 0.3 } as const

/** Every part that is so, in every section it is so in. Only what is written says where a key lies: the key itself, or where there is none the chords. */
export function offKeyIn(scene: Pick<Scene, 'timeline' | 'tones' | 'during'>): OffKey[] {
  return scene.timeline.places.flatMap((place) => {
    const isRight = rightIn(scene.timeline, place)
    if (!isRight) return []
    const here = scene.tones.filter(({ isStruck, from }) => {
      // What a section begins with is seen a little before that.
      const sec = (from + 1) * TONE_FRAME
      return !isStruck && sec >= place.startSec && sec < place.endSec
    })
    // What an instrument adds to its keys says nothing of where its line lies.
    const written = here.filter(({ heard }) => !heard.isAdded)
    return [...new Set(here.map(({ part }) => part))].flatMap((part): OffKey[] => {
      const own = written.filter((tone) => tone.part === part)
      const wrong = own.filter((tone) => !isRight(tone))
      const notes = new Set(wrong.map(({ pitchClass }) => pitchClass))
      if (notes.size < OFF.wrong || wrong.length < (1 - OFF.right) * own.length) return []
      const ways = [-1, 1].filter(
        (by) => own.filter((tone) => isRight(tone, by)).length >= OFF.moved * own.length,
      )
      const others = written.filter((tone) => tone.part !== part)
      const rightOnes = others.filter((tone) => isRight(tone))
      if (ways.length === 0 || others.length < OTHERS.tones) return []
      if (rightOnes.length < OTHERS.right * others.length) return []
      const shared = ways.map(
        (by) => own.filter((tone) => isShared(scene, tone, by)).length / own.length,
      )
      const isClear = shared.some((most) => most >= GOES.most) && Math.min(...shared) <= GOES.least
      const by = isClear ? ways.filter((_, i) => shared[i] >= GOES.most) : ways
      return [{ part, place, by, tones: here.filter((tone) => tone.part === part) }]
    })
  })
}

/**
 * Whether a tone is right in a section, as it is or so many half steps higher:
 * it is of the key or of the chord that is written there, and where no key is
 * of any of the chords. What a minor key borrows every day is of it only for a
 * tone that would be moved there. Nothing where neither is written.
 */
function rightIn(
  timeline: Timeline,
  { section: { key, chords }, beat: starts }: PlacedSection,
): ((tone: PlacedTone, by?: number) => boolean) | undefined {
  const all = tonesOf(chords)
  if (!key && all.size === 0) return undefined
  return ({ from, pitchClass }, by = 0) => {
    const note = around(pitchClass + by)
    if (!key) return all.has(note)
    if (by === 0 ? inKey(key, note) : belongs(key, note)) return true
    const beat = timeline.beatAt(from * TONE_FRAME) - starts
    return tonesOf(chords.filter((each) => each.beat <= beat && beat < each.beat + each.beats)).has(
      note,
    )
  }
}

/** The pitch classes that some chords have. */
const tonesOf = (chords: readonly TimedChord[]): ReadonlySet<number> =>
  new Set(
    chords.flatMap(({ chord }) =>
      chord ? [chord.bass, ...chord.tones.map((tone) => around(chord.root + tone))] : [],
    ),
  )

/** Whether another part plays the note that is so many half steps over a tone, in any octave, for half of the time that sounds. */
const isShared = (
  scene: Pick<Scene, 'during'>,
  { part, pitchClass, from, to }: PlacedTone,
  by: number,
): boolean =>
  scene
    .during(from, to)
    .some(
      (other) =>
        other.part !== part &&
        !other.isStruck &&
        other.pitchClass === around(pitchClass + by) &&
        Math.min(to, other.to) - Math.max(from, other.from) >= (to - from) / 2,
    )
