// How a request is written out before it is read, and what stands joined in a name. A
// person types "saxaphone" and "eight bars", and asks for a woman who sings: the table of
// words knows a saxophone, "8 bars" and a female voice. And the makers of packs write two
// words as one, "basslick" and "congafill", which are found by each of the two.
//
// None of this changes what a sound is labelled as.

import { isListed, playersIn } from './same-words'
import { characterOf, LONGEST_JOINED, meaningOf, singular, stem } from './words'

// --- Misspelt, or said in another form ----------------------------------------------------------

/** Pairs of a word as it is written and the word that is meant, each as "one>other". */
const pairsOf = (rows: readonly string[]): [string, string][] =>
  rows.flatMap((row) =>
    row.split(', ').map((pair): [string, string] => {
      const [typed, meant] = pair.split('>')
      return [typed, meant]
    }),
  )

/** Slips that people make again and again, in requests and in names, and short forms that mean one thing wherever they stand. */
const SLIPS: ReadonlyMap<string, string> = new Map(
  pairsOf([
    'symbal>cymbal, cymbol>cymbal, cimbal>cymbal, cymbel>cymbal, snair>snare, snear>snare',
    'percusion>percussion, percution>percussion, percussions>percussion, percussive>percussion',
    'tambourin>tambourine, tamborin>tambourine, tambarine>tambourine, tamburine>tambourine',
    'marraca>maraca, maracca>maraca, marracas>maracas, maraccas>maracas, bongoes>bongos',
    'congos>congas, shacker>shaker, shakker>shaker, darbouka>darbuka, daraboka>darbuka',
    'djambe>djembe, jambe>djembe, claphands>clap, handclaps>clap',
    'guitare>guitar, gitar>guitar, guitarr>guitar, gutar>guitar, giutar>guitar, guitat>guitar',
    'eletric>electric, elctric>electric, electic>electric, electrical>electric',
    'accoustic>acoustic, acustic>acoustic, accustic>acoustic, acoustical>acoustic',
    'violen>violin, voilin>violin, violine>violin, chello>cello, celo>cello, celli>cello',
    'trumpit>trumpet, trumpett>trumpet, trompet>trumpet, trombon>trombone, trombome>trombone',
    'saxaphone>saxophone, saxophon>saxophone, saxofone>saxophone, saxaphon>saxophone',
    'clarinette>clarinet, clarinett>clarinet, flutte>flute, pianno>piano, paino>piano',
    'orgen>organ, harpsicord>harpsichord, xylaphone>xylophone, zylophone>xylophone',
    'vibraphon>vibraphone, glockenspeil>glockenspiel, glokenspiel>glockenspiel',
    'sinth>synth, synt>synth, synthesizers>synth, arpegio>arpeggio, arppegio>arpeggio',
    'arpeggiator>arpeggio, basline>bassline, vocl>vocal, vocall>vocal, vokal>vocal',
    'accapella>acapella, acapela>acapella, accappella>acapella, wisper>whisper, whsiper>whisper',
    'rythm>rhythm, rhythem>rhythm, rythem>rhythm, distored>distorted, distorsion>distortion',
    'staccatto>staccato, stacato>staccato, stacatto>staccato, pizzacato>pizzicato',
    'pizzicatto>pizzicato, pizicato>pizzicato, legatto>legato, tremelo>tremolo, vibratto>vibrato',
    'glisando>glissando, glissandro>glissando, crecendo>crescendo, cresendo>crescendo',
    'melancoly>melancholy, melancholly>melancholy, erie>eerie, agressive>aggressive',
    'jungel>jungle, regae>reggae, raggae>reggae, syren>siren, explotion>explosion',
    'telefone>phone, ambiant>ambient, atmospher>atmosphere, thunderstrom>thunderstorm',
    'trm>trumpet, trp>trumpet, trpt>trumpet, tromb>trombone, clar>clarinet, vlc>cello',
    'vcl>cello, wurlie>wurli, wurly>wurli, jzz>jazz, tite>tight, acous>acoustic',
  ]),
)

/**
 * Other forms of a word that the table of words knows by one of them. They are written so in a
 * request alone: a name is found by its own word, which stands beside the other in ./same-words.ts.
 */
const FORMS_OF: ReadonlyMap<string, string> = new Map(
  pairsOf([
    // Who it is that sings, and what a voice does.
    'woman>female, women>female, lady>female, girl>female, girls>female',
    'man>male, men>male, guy>male, boy>male, boys>male',
    'laughing>laugh, laughter>laugh, giggle>laugh, giggling>laugh, chuckle>laugh',
    'whispered>whisper, whispering>whisper, shouted>shout, shouting>shout, yelling>yell',
    'screaming>scream, chanting>chant, breathing>breath, inhale>breath, exhale>breath',
    'gasping>gasp, speaking>speech, rapping>rap, rapper>rap, grunting>grunt',
    // A flute that is no flute to the table of words, which knows it by its other name.
    'blockflute>recorder, blockflutes>recorders',
    // And what happens out in the world.
    'raining>rain, rainfall>rain, raindrops>rain, drizzle>rain, people>crowd, audience>crowd',
    'waves>ocean, seaside>beach, gunfire>gunshot, exploding>explosion, walks>walking',
    'footfall>footstep, footfalls>footsteps, telephones>phone, lorry>truck',
  ]),
)

/** A number that is written out, before what is counted with it. */
const NUMBERS: ReadonlyMap<string, string> = new Map(
  'one two three four five six seven eight nine ten eleven twelve'
    .split(' ')
    .map((word, i): [string, string] => [word, String(i + 1)])
    .concat([
      ['sixteen', '16'],
      ['thirty two', '32'],
    ]),
)
const COUNTED = new RegExp(
  String.raw`\b(${[...NUMBERS.keys()].join('|')})(?=[ -](?:bars?|beats?|seconds?|secs?)\b)`,
  'gi',
)

/**
 * Two words that are one, or that say together what neither of them says alone: what a kick has at
 * its low end is how low it lies, and not where a piece ends.
 */
const TWO_FOR_ONE: ReadonlyMap<string, string> = new Map(
  pairsOf([
    'low end>low, bottom end>low, high end>high, top end>high',
    'thunder storm>thunderstorm, rain storm>rainstorm, rain fall>rainfall, rain drops>raindrops',
    'water fall>waterfall, sea side>seaside, sea shore>seashore, camp fire>campfire',
    'foot step>footstep, foot steps>footsteps, type writer>typewriter, block flute>recorder',
  ]),
)
const TWO = new RegExp(
  String.raw`\b(?:${[...TWO_FOR_ONE.keys()].join('|').replaceAll(' ', '[ -]')})\b`,
  'gi',
)

/** A wave of a synthesizer is no wave of the sea. */
const WAVEFORM = /\b(?:saw|sine|square|triangle|pulse|short|sound|wave ?table)[ -]?waves?\b/i

/** The words of a request as the table of words knows them. What is no slip and no other form stays as it was typed. */
export function writtenOut(text: string): string {
  const isWaveform = WAVEFORM.test(text)
  return text
    .replace(COUNTED, (number: string) => NUMBERS.get(number.toLowerCase()) ?? number)
    .replace(TWO, (two: string) => TWO_FOR_ONE.get(two.toLowerCase().replace('-', ' ')) ?? two)
    .replace(/[a-z]{3,}/gi, (word: string) => {
      const low = word.toLowerCase()
      if (low === 'waves' && isWaveform) return word
      const meant = SLIPS.get(low) ?? FORMS_OF.get(low) ?? partsOf(low)?.join(' ')
      return meant ?? typedOnce(low) ?? word
    })
}

/** The word for a thing that is meant where its last letter was typed twice: "pianoo". */
function typedOnce(word: string): string | undefined {
  const meant = /(.)\1$/.test(word) && !isKnown(word) ? word.slice(0, -1) : ''
  return meaningOf(meant)?.family && meant
}

// --- Two words in one -----------------------------------------------------------------------------

/** Words for a form that a thing has in a pack. Beside one of these the other half may be short. */
const FORMS = new Set(
  (
    'loop hit shot fill lick chop stab roll note chord riff phrase groove top drum kick snare hat ' +
    'clap verb beat bass synth pad lead voice vocal vox noise wave slide section'
  ).split(' '),
)
/** What ends many a word of its own: a padlock, a snowfall, a doorstep, a skyline, a lighthouse. */
const ENDS_OTHERS = new Set(
  'lock fall drop lift rise step down walk run bow line house bell room ping'.split(' '),
)
/** The houses that are kinds of music. */
const HOUSES = new Set(
  'deep tech funky acid afro latin disco electro tribal minimal soulful'.split(' '),
)
/** No half is shorter than the first. One so short stands beside a form or a word as long as the last. */
const [LEAST, USUAL, LONG] = [3, 4, 5]

/** Whether a word is one that the program knows, and says something of a sound. */
function isKnown(word: string): boolean {
  if (isListed(word) || playersIn(word) !== undefined) return true
  const meaning = meaningOf(word)
  return meaning ? meaning.nothing !== true : characterOf(word).length > 0
}

/** Whether a word is the name of a family or of all drums, of which a thing can have none. */
function isName(word: string): boolean {
  const { family, group, tag } = meaningOf(word) ?? {}
  return (family ?? group) !== undefined && tag === undefined
}

/** Whether two words may stand joined, going by how short they are and by what the second is. */
function canJoin(front: string, back: string): boolean {
  if (ENDS_OTHERS.has(singular(back))) return back === 'house' && HOUSES.has(front)
  if (front.length >= USUAL && back.length >= USUAL) return true
  if (FORMS.has(front) || FORMS.has(singular(back))) return true
  return front.length >= LONG || back.length >= LONG
}

const joined = new Map<string, readonly string[] | null>()

/**
 * The two words that are written as one, or null where it is no two of them that the program
 * knows: "basslick" is a lick on a bass, and a padlock has no pad in it. What is called
 * "kickfree" is said to have no kick.
 */
export function partsOf(word: string): readonly string[] | null {
  if (word.length > LONGEST_JOINED) return null
  const known = joined.get(word)
  if (known !== undefined) return known
  const found = readParts(word)
  joined.set(word, found)
  return found
}

function readParts(word: string): readonly string[] | null {
  if (word.length < 2 * LEAST) return null
  const without = /^(.{3,})(?:free|less)$/.exec(word)?.[1]
  if (without !== undefined && isName(without)) return [`no ${without}`]
  // "Thudding" is what a thud does, and has no "ding" in it.
  if (isKnown(word) || isKnown(stem(word))) return null
  // The longer half first: "sectionhit" is no "sect" with something behind it.
  for (let at = word.length - LEAST; at >= LEAST; at -= 1) {
    const [front, back] = [word.slice(0, at), word.slice(at)]
    if (canJoin(front, back) && isKnown(front) && isKnown(back)) return [front, back]
  }
  return null
}

/** What was typed for each word of a request that was written as one with another. */
export function typedAs(text: string): ReadonlyMap<string, string> {
  const words = text.toLowerCase().match(/[a-z]{3,}/g) ?? []
  return new Map(
    words.flatMap((word) =>
      SLIPS.has(word) || FORMS_OF.has(word)
        ? []
        : (partsOf(word) ?? []).map((part): [string, string] => [part, word]),
    ),
  )
}

/**
 * A word of a request as it was typed there: the "arpeggio" of what is read as an "arp", the "girl"
 * of what is read as "female", and the "eight bars" of what is read as "8 bars".
 */
export function asTyped(text: string): (word: string) => string {
  const low = text.toLowerCase()
  const typed: readonly string[] = low.match(/\p{L}{3,}/gu) ?? []
  const pairs = [...low.matchAll(/(?<!\p{L})(?=(\p{L}+[ -]\p{L}+))/gu)].map(([, pair]) => pair)
  const counted = new Map(
    [...low.matchAll(COUNTED)].map(([number]) => [NUMBERS.get(number) ?? number, number]),
  )
  return (word) => {
    if (typed.includes(word)) return word
    const [number, ...rest] = word.split(' ')
    const written = rest.length > 0 ? counted.get(number) : undefined
    if (written !== undefined) return [written, ...rest].join(' ')
    const isRead = (each: string): boolean => writtenOut(each) === word
    const isIt = (each: string): boolean =>
      meaningOf(each)?.tag === word || stem(each) === stem(word)
    // What a thing of no word of its own is told by is the family that it is of.
    const isOfIt = (each: string): boolean => meaningOf(each)?.family === word
    const all = [...typed, ...pairs]
    return all.find(isRead) ?? typed.find(isIt) ?? all.find(isOfIt) ?? word
  }
}

/** What else a name is found by: the words that stand joined in it, and those that are meant by a slip. */
export function alsoIn(phrase: string): readonly string[] {
  return phrase.split(' ').flatMap((word) => {
    const meant = SLIPS.get(word)
    return meant === undefined ? (partsOf(word) ?? []) : [meant]
  })
}
