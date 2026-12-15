// The words of a text as they are compared with others. A word is cut back to
// what its forms share, as the library does it, but for two things that matter
// more here, where a name is often all there is to go by: words that the cut
// would join to another one, and forms that are spelt in another way.

import { wordsOf } from '../../library/names'
import { stem } from '../../library/words'

/**
 * Roots that are kept whole: cut further a flutter is a flute, a mother is a
 * moth, longing is long, a monkey is a monk and the eighties are eight. The
 * highs of a sound are no more high than its lows.
 */
const WHOLE: ReadonlySet<string> = new Set(
  [
    'accordion apple archer barely barrier batter battery belly blender blower breaker builder',
    'business carrier carry closed coaster copper corner counter courtly cover cycling downer',
    'drawer dynamite earthy expander factory fair flutter forty friendly glider gutter hammer highs',
    'letter lively longing lows master meeting monkey mother number party patter pedalling penny pitchy plane platter',
    'police presenter pulley question ready recorder recording rubber scales shaker shelling',
    'shower shutter slipper soldier spanner speaker spine spotted stag stage stare stretcher',
    'stripe summer telly trailer transformer trolley wander',
    'fifties sixties seventies eighties nineties',
  ].flatMap((line) => line.split(' ')),
)
const ENDINGS = ['', 's', 'ed', 'ing', 'y']

/** `form>root`: a root whose forms are spelt otherwise, or one word in two spellings. */
const FORMS: ReadonlyMap<string, string> = new Map(
  [
    'bowed>bow, bowing>bow, muted>mute, muting>mute, tuned>tune, tuning>tune, taped>tape',
    'toned>tone, wired>wire, aged>age, airy>air, hazy>haze, icy>ice, foggy>fog, smoky>smoke',
    'shiny>shine, starry>star, wooden>wood, metallic>metal, golden>gold, sung>sing, sang>sing',
    'rang>ring, rung>ring, blown>blow, torn>tear, worn>wear, broken>break, frozen>freeze',
    'spoken>speak, shaken>shake, sunken>sink, children>child, childrens>child, childs>child',
    'broke>break, threw>throw, thrown>throw, struck>strike, flew>fly, sank>sink, blew>blow, tore>tear',
    'shook>shake, drew>draw, swung>swing, fell>fall, fallen>fall',
    'men>man, mens>man, women>woman, womens>woman, feet>foot, teeth>tooth, knives>knife',
    'wolves>wolf, hooves>hoof, leaves>leaf, leafy>leaf, compressor>compress, saturator>saturate, reverberation>reverb',
    'ambience>ambient, ambiance>ambient, atmospheric>atmosphere, orchestral>orchestra',
    'percussive>percussion, cinematic>cinema, magical>magic, lower>low, lowest>low',
    'older>old, oldest>old, gently>gentle, bubbly>bubble, crackly>crackle, crinkly>crinkle',
    'drizzly>drizzle, growly>growl, jingly>jingle, rattly>rattle, rumbly>rumble, sparkly>sparkle',
    'tingly>tingle, tinkly>tinkle, twinkly>twinkle, warbly>warble, wobbly>wobble',
    'color>colour, colored>colour, coloured>colour, gray>grey, center>centre, harbor>harbour',
    'theater>theatre, cozy>cosy, gramaphone>gramophone, sombre>somber, pyjamas>pajamas',
    // What is darkened is made dark.
    'brighten>bright, coarsen>coarse, dampen>damp, darken>dark, deepen>deep, fatten>fat, harden>hard',
    'lengthen>long, lighten>light, liven>lively, loosen>loose, quieten>quiet, roughen>rough',
    'sharpen>sharp, shorten>short, soften>soft, stiffen>stiff, strengthen>strong, sweeten>sweet',
    'thicken>thick, tighten>tight, weaken>weak, widen>wide',
  ].flatMap((line) =>
    line.split(', ').map((pair) => pair.split('>') as [form: string, root: string]),
  ),
)

/** "Muddier" is more than muddy, "darkness" is what is dark, and "softly" is how something is soft. */
const PLAINER: readonly (readonly [ending: RegExp, left: string])[] = [
  [/(..)iness$/, '$1y'],
  [/(...)ness$/, '$1'],
  [/(..)i(?:ers?|est)$/, '$1y'],
  [/(.{4})est$/, '$1'],
  [/(.{4})ly$/, '$1'],
]

/** A word cut back to what its forms share. */
export function stemOf(word: string): string {
  const form = FORMS.get(word)
  if (form !== undefined) return stemOf(form)
  for (const ending of ENDINGS) {
    const root = word.slice(0, word.length - ending.length)
    if (word.endsWith(ending) && WHOLE.has(root)) return root
  }
  const plainer = PLAINER.find(([ending]) => ending.test(word))
  if (plainer) return stemOf(word.replace(...plainer))
  const root = stem(word)
  // "Softened" is soft, and a thickener is a thing of its own.
  return FORMS.has(root) && !word.endsWith('er') ? stemOf(root) : root
}

/** The words of a text, in small letters. What an apostrophe joins is one word. */
export const plainWords = (text: string): string[] =>
  wordsOf(text.replace(/(\p{L})['’](?=\p{L})/gu, '$1'))

/** Most words of a list are in it many times over. */
const stems = new Map<string, string>()
const stemmed = (word: string): string => {
  const stem = stems.get(word) ?? stemOf(word)
  stems.set(word, stem)
  return stem
}

/** What says of the words after it that a thing has none of them, and what ends that. */
const NONE = new Set('no not without nothing never neither nor none hardly instead'.split(' '))
const ENDS = new Set(
  'and but just only that which whose so as in at on from by with under through behind into for while when'.split(
    ' ',
  ),
)

/**
 * The stems of a text, in its order. What a thing is said to have none of is no
 * word of it, and is kept as what it is: "with no vibrato" has "no vibrato".
 */
export const stemsOf = (text: string): string[] =>
  text.split(/[.,;:!?()]+/).flatMap((clause) => {
    let isNone = false
    return plainWords(clause).flatMap((word) => {
      if (NONE.has(word)) isNone = true
      else if (ENDS.has(word)) isNone = false
      if (NONE.has(word)) return []
      return isNone ? `no ${stemmed(word)}` : stemmed(word)
    })
  })
