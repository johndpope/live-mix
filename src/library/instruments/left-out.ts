// What there is to say of the strokes of a recording that no instrument was made
// of: how many of them there are, why each was left out, where they are, and
// which notes are missing with them.

import { noteName } from '../entry'
import { short } from '../formats/sentences'
import { quoted } from '../words'
import { inWords, tenth } from './sentences'
import { type FoundStroke, type LeftOut } from './strokes'
import { FAR } from './told-keys'

/** So many places in a recording are told for each reason. */
const PLACES = 3
/** Somebody played a note where it was read so many times. A word that is spoken or a knock is read as some note as well, and hardly ever twice as the same one. */
const PLAYED = 2

/** What is wrong with strokes that are left out, of one and of several. */
const WHY: Readonly<Record<LeftOut, readonly [one: string, several: string]>> = {
  rung: ['in one the ones before still sound', 'in # the ones before still sound'],
  several: ['one has several notes at once', '# have several notes at once'],
  beside: [
    'in one something else sounds with its note',
    'in # something else sounds with their note',
  ],
  short: ['1 is over too soon', '# are over too soon'],
  unsure: ['1 is of no sure note', '# are of no sure note'],
  bent: ['1 goes from its note to another', '# go from their note to another'],
  slides: ['1 slides into its note', '# slide into their notes'],
  more: [
    '1 is one more than the four that a key takes',
    '# are more than the four that a key takes',
  ],
  noise: ['1 is taken for a noise', '# are taken for noises'],
}

/** Which strokes of a recording were left out, and why. Undefined where none was. */
export function leftOutSaid(name: string, strokes: readonly FoundStroke[]): string | undefined {
  const left = strokes.filter((one) => one.left !== undefined)
  if (left.length === 0) return undefined
  const whys = (Object.keys(WHY) as LeftOut[]).flatMap((why) => {
    const those = left.filter((one) => one.left === why).map(({ atSec }) => tenth(atSec))
    if (those.length === 0) return []
    const [one, several] = WHY[why]
    const more = those.length > PLACES ? ` and ${those.length - PLACES} more` : ''
    const said = those.length === 1 ? one : several.replace('#', String(those.length))
    return [
      { count: those.length, said: `${said} (at ${those.slice(0, PLACES).join(', ')} s${more})` },
    ]
  })
  const said = whys.sort((a, b) => b.count - a.count).map((each) => each.said)
  const whose = quoted(short(name))
  if (strokes.length === 1) {
    const why = said[0].replace(/^(1|one) /, 'it ').replace(/^in one/, 'in it')
    return `The only stroke of ${whose} is left out: ${why}.`
  }
  const are = left.length === 1 ? 'is' : 'are'
  return `${left.length} of the ${strokes.length} strokes of ${whose} ${are} left out: ${said.join(', ')}.`
}

/** Which notes somebody played in a recording that lie far from each of the keys that were made of it. Undefined where none does. */
export function farOffSaid(
  name: string,
  strokes: readonly FoundStroke[],
  keys: readonly number[],
): string | undefined {
  const read = strokes.flatMap((one) => one.read ?? [])
  const far = [...new Set(read)].filter(
    (note) =>
      read.filter((its) => its === note).length >= PLAYED &&
      keys.every((key) => Math.abs(key - note) >= FAR),
  )
  if (far.length === 0) return undefined
  const names = inWords(far.sort((a, b) => a - b).map(noteName), far.length)
  const [are, their, each] = far.length === 1 ? ['is', 'its', 'it'] : ['are', 'their', 'each']
  return `${names} ${are} played in ${quoted(short(name))} too, ${FAR} half steps or more away from every key, and none of ${their} strokes could be taken. Struck by itself in another recording, ${each} would be a key.`
}
