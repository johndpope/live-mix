// Names that are not used to describe anything in the package or on its pages: other makers,
// what they sell, players, composers and records. The text says what a sound, a device or a
// control does instead. A name stands only where the code opens the thing or talks to it.
//
// The names on the list the site is held to (site/scripts/wording-names.txt) are taken from
// there, so one that is added to it counts here too. Its lines that start with `~` are phrases,
// and only the site is held to those. Below are the names it does not have, and the few of its
// names that are plain words otherwise and count only as they are written. In a pattern `.?` is
// any one sign or nothing, and a space is a space, a hyphen, nothing, or the end of a line with
// the marks of a comment after it.

import { readFileSync } from 'node:fs'

const SITE_LIST = new URL('../../site/scripts/wording-names.txt', import.meta.url)

/** Names as they are written here, and plain words with other capitals. */
const NAMES_AS_WRITTEN: readonly string[] = [
  ...['After Effects', 'Auto-Tune', 'Chopin', 'Fender', 'Lexicon', 'Native Instruments'],
  ...['Pure Data', 'Reaper', 'Slow Gear'],
]

/** Names with no other meaning in this repository, whatever their capitals. */
const NAMES: readonly string[] = [
  ...readFileSync(SITE_LIST, 'utf8')
    .split(/\r?\n/)
    .filter((line) => line !== '' && !/^[#~]/.test(line) && !NAMES_AS_WRITTEN.includes(line))
    // What the engine talks to is called by its name.
    .map((name) => (name === 'Ableton' ? 'Ableton(?! (?:Link|Push)\\b)' : name))
    .map((name) => name.replace(/[-/]/g, '.?')),
  // Programs
  'cytomic|extreme sound stretch|keyscape|modalys|paul stretch|photoshop|pianoteq',
  // Instruments, amplifiers, pedals, typefaces, and what stood in a rack
  'ampex|bechstein|blackface|bl[uü]thner|b[oö]sendorfer|brownface|clavinet|cs.?80|e-?bow',
  'echoplex|farfisa|fazioli|futura|h9(?:10|49)|harmonizer|hohner|juno|jupiter|jx.?3p',
  'mesa boogie|mutable instruments|obx.?d|omnichord|panart|prophet|re.?201|revox|sh.?101',
  'solina|space echo|studer|suzuki|technics|tr.?(?:505|606|626|707|727)|uni vibe|vactrol',
  'akg|arp (?:2600|odyssey)|arturia|behringer|binson|cry baby|dbx|dx.?7|elektron|emt|klon',
  'la.?3a|linndrum|mxr|novation|sennheiser|shure|synthi|universal audio|vcs.?3|waldorf',
  // Players, composers and records
  'aphex|arnalds|bart[oó]k|byrd|couperin|debussy|discreet music|dowland|dufay|eno|feldman|fripp',
  'frippertronics|kod[aá]ly|ligeti|machaut|messiaen|monteverdi|music for airports|ockeghem',
  'oliveros|partch|purcell|radigue|rameau|reich|sakamoto|satie|schubert|scriabin|stravinsky',
  'takemitsu|tallis',
]

/** Plain words in the code, or authors that it cites. They count only in what a sound is called. */
const NAMES_OF_A_SOUND =
  'bach|boss|burial|cage|coleman|evans|harrison|lexicon|neumann|ravel|riley|ssl|vox|wagner'

const GAP = '(?:[ -]|\\s*\\n[\\s/*#>]*)?'

/** Matches each of these as a word of its own, also with what may stand right behind it. */
const whole = (names: readonly string[], behind: string, flags: string) =>
  new RegExp(
    `(?<![\\p{L}\\p{N}_])(?:${names.join('|').replaceAll(' ', GAP)})${behind}(?![\\p{L}\\p{N}_])`,
    flags,
  )

/** An s or a number, but no second s: "beatless" is a plain word. */
const MANY = '(?:(?<!s)s)?\\d*'

const ANY_CASE = whole(NAMES, MANY, 'giu')
const AS_WRITTEN = whole(NAMES_AS_WRITTEN, '\\d*', 'gu')
const OF_A_SOUND = whole([NAMES_OF_A_SOUND], MANY, 'iu')

/** Takes `kMoogLadder` and `moog_ladder` apart into the words they are made of. */
const takenApart = (text: string) =>
  text.replaceAll('_', ' ').replace(/(?<=[\p{Ll}\d])(?=\p{Lu})|(?<=\p{Lu})(?=\p{Lu}\p{Ll})/gu, ' ')

/** Finds the names of others in a page, a source or a line, and says where each stands. */
export const othersNames = (text: string): { name: string; line: number }[] => {
  const found = new Map<string, { name: string; line: number }>()
  const look = (pattern: RegExp, words: string) => {
    for (const { 0: name, index } of words.matchAll(pattern)) {
      const line = words.slice(0, index).split('\n').length
      found.set(`${line} ${name.toLowerCase()}`, { name, line })
    }
  }
  look(ANY_CASE, text)
  look(ANY_CASE, takenApart(text))
  look(AS_WRITTEN, text)
  return [...found.values()]
}

/** Says whether the name or the line of a sound holds the name of somebody or something. */
export const namedAfter = (text: string): boolean =>
  othersNames(text).length > 0 || OF_A_SOUND.test(text)
