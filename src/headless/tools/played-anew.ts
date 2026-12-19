// What two works play otherwise though both name the same. A document names a
// sound, and not what is found under the name: another recording can lie at a
// place by now, and what a sound of the library is taken for can have been put
// right since.

import { canonicalJson, sameJson } from '../../core/json'
import { isId } from '../../library/entry'
import { bankSound } from '../piece/sounds'
import { type PlayedAnew } from '../report'
import { mapIn } from '../report/heard'
import { listedShort } from '../report/say'
import { quoted } from '../say'
import { isFileName, isPlace } from './named'
import { type KeptWork } from './works'

/** What is kept of what a work plays. */
type Played = Pick<KeptWork, 'kind' | 'document' | 'recordings' | 'liveMix'>

/** So many parts are named. */
const MOST = 6

/** Where nobody can tell what it comes to, or where the documents do. */
const UNSAID: PlayedAnew = { said: [], parts: [] }
const SOMEWHERE: PlayedAnew = {
  said: ['a sound in it is another one under the same name, or is taken for something else'],
  parts: [],
}

/**
 * What `after` plays otherwise than `before` under the same names. Undefined
 * where they play the same, and where it was not written down what one of them
 * plays. `plays` is what tells the recordings of each part or layer of `after`,
 * where that is at hand. Without it no part is named.
 */
export function playedAnew(
  before: Played,
  after: Played,
  plays: ReadonlyMap<string, string> = new Map(),
): PlayedAnew | undefined {
  const { kind, recordings: had } = before
  const { recordings: has } = after
  if (!had || !has || sameJson([...had], [...has])) return undefined
  // Another live-mix can hear something else in the same recordings.
  if (new Set([before, after].flatMap(({ liveMix }) => liveMix ?? [])).size > 1) return UNSAID
  if (kind !== 'piece' && kind !== 'sound') {
    return sameJson(before.document, after.document) ? SOMEWHERE : UNSAID
  }

  const [was, is] = [before, after].map(namedIn)
  const recorded: string[] = []
  const labelled: string[] = []
  for (const [name, its] of plays) {
    const [old, now] = [was.get(name), is.get(name)]
    if (!old || old.sound !== now?.sound || had.includes(its)) continue
    // What a part says otherwise of its sound is told with the rest of what it says.
    const isSaidAlike = old.says === now.says
    const [samples] = its.split(' ')
    const isNew = !had.some((each) => each.split(' ')[0] === samples)
    const isFile = isPlace(now.sound) || isFileName(now.sound)
    if (isFile && (isNew || isSaidAlike)) recorded.push(name)
    // An id is made of the samples, so only what is known of those can be another.
    if (isId(now.sound) && isSaidAlike) labelled.push(name)
  }
  const named = (names: readonly string[]): string => listedShort(names.map(quoted), MOST)
  const said = [
    ...(recorded.length > 0 ? [`another recording for ${named(recorded)}`] : []),
    ...(labelled.length > 0 ? [`the sound of ${named(labelled)} is taken for something else`] : []),
  ]
  if (said.length > 0) return { said, parts: [...recorded, ...labelled] }

  // Each plays one thing. Where more is new than what they say, one that says the same plays another.
  const [then, today] = [was, is].map((all) => [...all.values()].map(({ says }) => says))
  const isAnother = moreIn(has, had) > moreIn(today, then) || moreIn(had, has) > moreIn(then, today)
  return isAnother ? SOMEWHERE : UNSAID
}

/** How many of some the others have not. */
const moreIn = (some: readonly string[], others: readonly string[]): number =>
  new Set(some.filter((each) => !others.includes(each))).size

/** What a part or a layer names, and all that it says of what that is played as. */
interface Named {
  readonly sound: string
  readonly says: string
}

/** The parts of a piece or the layers of a sound that can play a recording. What the package plays is none. */
function namedIn({ kind, document }: Played): ReadonlyMap<string, Named> {
  const all = mapIn(document, kind === 'piece' ? 'parts' : 'layers')
  return new Map(
    Object.keys(all).flatMap((name) => {
      const { sound, preset = null, params = null, role = null } = mapIn(all, name)
      if (typeof sound !== 'string' || bankSound(sound)) return []
      const says = JSON.stringify(canonicalJson([name, sound, preset, params, role]))
      return [[name, { sound, says }] as const]
    }),
  )
}
