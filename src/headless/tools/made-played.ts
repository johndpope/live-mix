// Something that was made here before, as a part of a piece or a layer of a
// sound plays it. It is found by its name, and judged by what is heard in it as
// a sound of a library is. Its recipe tells what cannot be heard: that it goes
// round, or rings on as a cymbal does.

import { type PlanarAudio } from '../../core/render/encode'
import { plainKey, readKey } from '../music'
import { nearestNames } from '../names'
import { type FoundSound, type Made, type PartSound } from '../piece'
import { messageOf, quoted } from '../say'
import { readRecipe } from '../sound'
import { type FinderHost } from './finder'
import {
  GOES_ON,
  heardSound,
  type HeardTakes,
  heardTakes,
  type KnownFacts,
  type KnownSound,
  ringsAs,
} from './heard-sound'
import { madeAgain } from './made-again'
import { noSound } from './memory-works'
import { whyUnmeasured } from './unmeasured'
import { type KeptWork, readWorkName, soundMade, type Works } from './works'

/** What was made here under a name, or one variation of it. Undefined where nothing was made that has the name. */
export async function byWork(asked: string, host: FinderHost): Promise<FoundSound | undefined> {
  const { version, variation } = readWorkName(asked, 'sound')
  // A piece is often called after what is in it: "Rain" has rain, and that is not the piece.
  const made = version === undefined ? await soundMade(asked, host.works) : undefined
  if (version === undefined && !made) return undefined
  const found = made ? { work: made } : await host.works.open(asked)
  if ('wrong' in found) return undefined
  if ('draft' in found) return { wrong: noSound(readWorkName(asked, found.draft.kind).name) }
  const { work } = found
  const wrong = whyUnmeasured(work)
  if (wrong !== undefined) return { wrong }
  const id = variation === undefined ? work.name : `${work.name}-${variation}`
  const played = await playedWork(work, id, host, () => madeAgain(work, variation, host))
  if ('wrong' in played) return played
  const { sound, isAgain } = played
  const its = version === undefined ? `${quoted(asked)} is ${id}` : undefined
  if (!isAgain) return { sound, ...(its !== undefined && { said: its }) }
  const what = its === undefined ? `the sound of ${id}` : `${its}. The sound of that`
  return {
    sound,
    said: `${what} is not there any more, so it was made again from its recipe`,
  }
}

/**
 * Of some names of what was made here, those that a part can play, each as it is written for that:
 * a sound effect by its name, and anything else by its version. A draft alone has no sound.
 */
async function playedOf(names: readonly string[], works: Works): Promise<string[]> {
  const found = await Promise.all(names.map((name) => works.open(name)))
  return found.flatMap((its, index) => {
    if (!('work' in its) || whyUnmeasured(its.work) !== undefined) return []
    const isPlayed = its.work.kind === 'sound' || readWorkName(names[index]).version !== undefined
    return [isPlayed ? names[index] : its.work.name]
  })
}

/** The nearest of those to a name that leads nowhere, of which what was made here has these `near`. */
export async function playedNear(
  name: string,
  near: readonly string[],
  works: Works,
): Promise<string[]> {
  const played = await playedOf(near, works)
  if (played.length === near.length) return played
  // What cannot be played may have stood in the place of something that can.
  const made = (await works.all()).filter((its) => its.versions.length > 0)
  const names = made.map((its) => its.name)
  return nearestNames(name, [...played, ...(await playedOf(nearestNames(name, names), works))])
}

/** What a part plays of something that was made, and whether that had to be made again. */
interface PlayedWork {
  readonly sound: PartSound
  readonly isAgain: boolean
}

/**
 * Something that was made here, or the one of its variations with this name, as
 * a part plays it. `again` gives its samples where the file of it is gone.
 */
async function playedWork(
  work: KeptWork,
  id: string,
  { works, workers }: Pick<FinderHost, 'works' | 'workers'>,
  again?: () => Promise<readonly PlanarAudio[] | undefined>,
): Promise<PlayedWork | { readonly wrong: string }> {
  let isAgain = false
  let read = (): Promise<readonly PlanarAudio[]> => works.audio(id)
  let heard: HeardTakes
  try {
    const takes = await read().catch(async (error: unknown) => {
      const made = await again?.()
      if (!made) throw error
      isAgain = true
      read = () => Promise.resolve(made)
      return made
    })
    heard = await heardTakes(takes, workers)
  } catch (error) {
    return { wrong: messageOf(error) }
  }
  const { title, report } = work
  const known = { id, path: title, facts: factsOf(work, heard.seconds), made: madeFrom(work) }
  const credit = report.credits?.join('; ')
  const sound = await heardSound(heard, { ...known, credit, struck: ringsIn(work) }, read)
  return { sound, isAgain }
}

/**
 * Which notes a part can ask for of a sound that was made here: those the piece
 * itself holds it to. Nothing for one with no note, for what goes round, and
 * where its file is gone. No tune is played on a piece.
 */
export async function notesOfMade(
  work: KeptWork,
  host: Pick<FinderHost, 'works' | 'workers'>,
): Promise<PartSound['range']> {
  if (work.kind !== 'sound' || work.document.loop === true) return undefined
  const played = await playedWork(work, work.name, host)
  return 'wrong' in played ? undefined : played.sound.range
}

/**
 * A cymbal that was made here rings on as those that ship do, and has no note as
 * they have none. It is struck in the one way that it was made.
 */
function ringsIn({ kind, document }: KeptWork): KnownSound['struck'] {
  const { value: recipe } = kind === 'sound' ? readRecipe(document) : {}
  return recipe ? ringsAs(recipe) : undefined
}

/** What is known for sure of something that was made here. */
function factsOf({ document, report: { piece } }: KeptWork, seconds: number): KnownFacts {
  if (!piece) return document.loop === true ? GOES_ON : { loop: false }
  const key = piece.key === null ? undefined : readKey(piece.key)
  const [from, to] = piece.tempo
  return {
    loop: piece.loop,
    ...(key && { key: plainKey(key) }),
    ...(piece.loop && from === to && { tempo: from, beats: Math.round((seconds * from) / 60) }),
  }
}

/** What it is, and whether something that was recorded plays in it, as far as its version tells. */
function madeFrom({ kind, recordings = [], report: { unseen = [] } }: KeptWork): Made {
  if (kind === 'sound') return { as: 'sound effect', ofRecordings: recordings.length > 0 }
  if (kind === 'rehearsal') return { as: 'rehearsal', ofRecordings: recordings.length > 0 }
  // What a piece plays is kept with it whether it was recorded or computed, and its report tells them apart.
  return { as: 'piece', ofRecordings: unseen.some(({ code }) => code === 'material') }
}
