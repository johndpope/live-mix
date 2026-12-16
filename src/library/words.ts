// The words people put in the names of sounds, and what each says. Packs name
// their files for what they are, in a few hundred words and their shortenings,
// so a table reads them better than measuring does: no figure tells a clap
// from a snare as surely as the word does. A person's search is read with the
// same table, which is why both ends of it meet.
//
// A few entries are neither a plain word nor an instrument. `808`, `909` and
// `303`, or `tb`, are what people write for a long sub bass, for a kind of drum
// and for a bass that squelches, and `amen` is what a certain drum break is
// called wherever breaks are kept. `rhodes`, `wurli` and `hammond` stand in names
// for an electric piano and an organ, as if they were the words for them. All are
// read here as what they have become, and each is kept as a plain word if at all.

import { type SoundFamily, type SoundGroup } from './types'

/** What a word or a short phrase says of a sound. */
export interface WordMeaning {
  readonly family?: SoundFamily
  /**
   * How particular the word is, 0 to 1. Of several families in one name the
   * most particular wins: "synth" beside "bass" says how the bass is made.
   */
  readonly weight?: number
  /** Only the group, for a word such as "drums" that does not say which. Of two, the one with more weight is meant. */
  readonly group?: SoundGroup
  /** The word as a tag, when it says more than the family does: "conga", "sub". */
  readonly tag?: string
  /** Whether it says that the sound goes round, and how sure that is. */
  readonly loop?: { readonly value: boolean; readonly sure: number }
  /** True for a word that says nothing of a sound: "the", "pack", "stereo". */
  readonly nothing?: true
}

interface FamilyWords {
  /** The family's own name and its other spellings. They leave no tag. */
  readonly names: string
  /** How particular the family's own name is. 1 unless said. */
  readonly weight?: number
  /** Words for a kind of it, with how particular each is. `word>tag` gives the tag to keep. */
  readonly kinds?: readonly (readonly [weight: number, words: string])[]
}

// Written in small letters and in the singular. A phrase is found joined up
// as well ("hi hat", "hihat"), and a plural is found by its singular.
const FAMILIES: Readonly<Record<Exclude<SoundFamily, 'unknown'>, FamilyWords>> = {
  kick: { names: 'kick, kik, kck, kic, kick drum, bass drum, bd, kd, bdrum' },
  snare: {
    names: 'snare, snr, snre, sn, sd, snare drum',
    kinds: [[1, 'snare roll>roll, drum roll>roll']],
  },
  clap: { names: 'clap, clp, hand clap', kinds: [[0.9, 'snap, finger snap>snap, snp>snap']] },
  rim: { names: 'rim, rim shot, rim click', kinds: [[1, 'side stick, cross stick']] },
  hat: {
    names: 'hat, hh, hht, hi hat, high hat',
    kinds: [
      [1, 'closed hat>closed, closed hi hat>closed, closed hh>closed, chh>closed, c hat>closed'],
      [1, 'open hat>open, open hi hat>open, open hh>open, ohh>open, o hat>open'],
      [1, 'pedal hat>pedal, pedal hi hat>pedal, foot hat>pedal, phh>pedal'],
      [1, 'hhc>closed, hho>open, hhp>pedal'],
    ],
  },
  cymbal: {
    names: 'cymbal, cym, cymb',
    kinds: [
      [0.95, 'crash, crsh>crash, ride, ride bell>ride, china, splash'],
      [0.5, 'sizzle'],
    ],
  },
  tom: {
    names: 'tom, tom tom, tom drum',
    kinds: [
      [1, 'floor tom>floor, ftom>floor, f tom>floor, rack tom>rack, ltom>low, l tom>low'],
      [1, 'mtom>mid, m tom>mid, htom>high, h tom>high, rototom, roto tom>rototom'],
    ],
  },
  shaker: {
    names: 'shaker, shkr, shk, hand shaker',
    kinds: [
      [1, 'maraca, cabasa, caxixi, ganza, shekere, sleigh bell'],
      [0.7, 'rattle'],
    ],
  },
  percussion: {
    names: 'percussion, perc, prc',
    weight: 0.8,
    kinds: [
      [1, 'conga, bongo, tambourine, tamb>tambourine, tambo>tambourine, tamborine>tambourine'],
      [1, 'tabla, djembe, talking drum, anvil, brake drum'],
      [1, 'cowbell, cow bell>cowbell, wood block>woodblock, clave, guiro, timbale, cajon'],
      [1, 'timpani, timp>timpani, kettledrum>timpani, kettle drum>timpani, taiko, surdo'],
      [1, 'darbuka, doumbek, udu, agogo, cuica, castanet'],
      [1, 'pandeiro, bodhran, dhol, gong, vibraslap, frame drum, hand drum, log drum, bell tree'],
      [0.8, 'triangle, stick click>stick, drum stick>stick, stomp'],
      [0.7, 'stick'],
    ],
  },
  beat: {
    names: 'beat',
    weight: 0.9,
    kinds: [
      [0.95, 'drum beat>beat, drum loop>beat, drlp>beat, dr loop>beat, drum groove>beat'],
      [0.95, 'drum pattern>beat'],
      [
        1,
        'break, brk>break, drum break>break, break beat>break, amen, top loop>top, drum fill>fill',
      ],
      [0.8, 'fill, tops>top'],
      [0.6, 'groove'],
    ],
  },
  // Not "kit" alone, which is as often a pack of anything.
  kit: { names: 'drum kit, drum set, drum rack' },
  bass: {
    names: 'bass, bss',
    kinds: [
      [1, 'acid 303>acid, 303 acid>acid, acid tb>acid, tb acid>acid, tb 303>acid'],
      [1, 'tb saw>saw, tb square>square'],
      [1, 'sub bass>sub, reese, bass guitar, upright bass>upright, double bass>upright'],
      [1, 'bass gtr>bass guitar, bs gtr>bass guitar, bgtr>bass guitar'],
      [1, 'synth bass>synth, pluck bass>pluck, bass line>bassline, 808 bass>808'],
      [0.8, 'wobble, wub'],
      [0.6, 'sub, growl, bs>bass'],
      // A style of drum as often as a bass, so any other family in the name wins.
      [0.5, '808'],
    ],
  },
  piano: { names: 'piano, pno, pia, pianoforte', kinds: [[0.5, 'grand']] },
  keys: {
    names: 'keys, keyz, keyboard, kbd',
    weight: 0.8,
    kinds: [
      [1, 'electric piano, e piano>electric piano, elec piano>electric piano, harpsichord'],
      [1, 'el piano>electric piano, tine piano>electric piano, reed piano>electric piano'],
      [1, 'rhodes>electric piano, wurli>electric piano, wurlitzer>electric piano'],
      [1, 'clavinet, clav>clavinet, accordion, accordian>accordion, melodica, toy piano'],
      [1, 'celesta, celeste>celesta, concertina, bandoneon'],
    ],
  },
  organ: { names: 'organ, hammond', kinds: [[1, 'harmonium, drawbar']] },
  guitar: {
    names: 'guitar, gtr, guit, gtar',
    kinds: [
      [1, 'banjo, ukulele, uke>ukulele, mandolin, sitar, oud, lute, bouzouki, charango'],
      [1, 'balalaika, lap steel, pedal steel, steel string, nylon string>nylon'],
      [1, 'twelve string, 12 string>twelve string'],
      [0.6, 'strum, nylon'],
    ],
  },
  strings: {
    names: 'strings, strgs, string section, string ensemble',
    kinds: [
      [1, 'violin, vln>violin, viola, vla>viola, cello, violoncello>cello, contrabass, fiddle'],
      [1, 'harp, erhu, hurdy gurdy, string quartet>quartet'],
      [0.85, 'string, pizzicato, pizz>pizzicato'],
      // Not "ensemble", which is as often of drums, or of anything.
      [0.5, 'orchestra, orchestral>orchestra'],
    ],
  },
  brass: {
    names: 'brass, brass section',
    kinds: [
      [1, 'trumpet, tpt>trumpet, trombone, tbn>trombone, tuba, french horn, flugelhorn, cornet'],
      [1, 'euphonium, bugle'],
      [0.9, 'horn'],
      [0.6, 'brs>brass'],
    ],
  },
  winds: {
    names: 'woodwind, wood wind',
    kinds: [
      // What plays in an orchestra, and what blows through a title.
      [0.5, 'winds'],
      [1, 'flute, clarinet, oboe, bassoon, saxophone, sax>saxophone, piccolo, pan flute, pan pipe'],
      [1, 'ocarina, shakuhachi, duduk, bagpipe, harmonica, didgeridoo, english horn, tin whistle'],
      [1, 'mouth organ>harmonica, blues harp>harmonica, bansuri'],
      [0.8, 'recorder'],
      [0.6, 'whistle'],
    ],
  },
  mallet: {
    names: 'mallet',
    // A drum is named for the mallets it is struck with, too.
    weight: 0.7,
    kinds: [
      [1, 'marimba, vibraphone, xylophone, xylo>xylophone, glockenspiel, glock>glockenspiel'],
      [1, 'kalimba, thumb piano>kalimba, mbira, balafon, gamelan, hand pan>handpan'],
      [1, 'hang drum>handpan, steel drum, steel pan>steel drum, tongue drum, music box'],
      [0.6, 'vibes>vibraphone, hang'],
    ],
  },
  bell: {
    names: 'bell',
    kinds: [
      [1, 'chime, wind chime>chime, singing bowl, crotale, carillon'],
      [0.7, 'bowl'],
      [0.4, 'ding'],
    ],
  },
  pad: {
    names: 'pad',
    kinds: [
      [0.8, 'drone'],
      [0.4, 'wash, swell'],
    ],
  },
  // What a sound does in a piece, which a guitar or a voice can do as well.
  lead: { names: 'lead, ld', weight: 0.85 },
  pluck: { names: 'pluck, plk', kinds: [[1, 'koto, kora, zither, dulcimer, santur, shamisen']] },
  stab: {
    names: 'stab',
    kinds: [
      [1, 'chord stab>chord, chord hit>chord, chord shot>chord'],
      [1, 'orchestra hit, orchestral hit>orchestra hit, orch hit>orchestra hit'],
      [0.4, 'chord'],
    ],
  },
  // Says how a sound is made, so it gives way to what the sound is.
  synth: {
    names: 'synth, syn, synthesizer, synthesiser',
    weight: 0.6,
    kinds: [
      [1, 'theremin'],
      [0.6, 'arp, arpeggio>arp, arpeggiated>arp, supersaw'],
      [0.5, 'sequence, seq>sequence, saw wave>saw, square wave>square, sine wave>sine, sine'],
      [0.5, 'triangle wave>triangle'],
      [0.5, 'chiptune, 8 bit>chiptune, wavetable, modular'],
    ],
  },
  voice: {
    names: 'voice, vocal, vox, voc',
    kinds: [
      [1, 'acapella, acappella>acapella, a capella>acapella, a cappella>acapella'],
      [1, 'vocal chop>chop, vox chop>chop, vocal lead>lead, vox lead>lead, spoken word>spoken'],
      [1, 'spoken, singer>singing, singing, vocoder'],
      [1, 'ad lib, beat box>beatbox, voice over, bgv>backing'],
      [0.8, 'speech, chant, shout, laugh'],
      [0.9, 'dialogue, dialog>dialogue, narration, narrator>narration, vo>voice over'],
      [0.7, 'female, male, ahh, aah, ooh, hey, yell, scream, breath, gasp'],
      [0.7, 'sing>singing, sung>singing'],
      // A flute can do both.
      [0.7, 'whisper, grunt'],
      // A style of beat as often as a voice.
      [0.4, 'rap, chop'],
    ],
  },
  choir: { names: 'choir, choral' },
  riser: {
    names: 'riser, uplifter, up lifter, upsweep',
    kinds: [
      [1, 'sweep up>sweep, up sweep>sweep, build up>build'],
      [0.8, 'rise'],
      [0.5, 'build, lift'],
      [0.3, 'uplift'],
    ],
  },
  fall: {
    names: 'faller, downlifter, down lifter, downer, downsweep',
    kinds: [
      [1, 'sweep down>sweep, down sweep>sweep, sub drop>drop, bass drop>drop, pitch drop>drop'],
      [0.8, 'fall'],
      [0.5, 'drop'],
    ],
  },
  whoosh: {
    names: 'whoosh, woosh, swoosh',
    kinds: [
      [1, 'swish, pass by, fly by'],
      [0.8, 'sweep, sweeper>sweep'],
      [0.5, 'transition, swipe'],
    ],
  },
  impact: {
    names: 'impact',
    kinds: [
      [0.8, 'boom, explosion, braam, stinger, cinematic hit, trailer hit, big hit'],
      [0.6, 'slam, thud, smash, blast, thump, bang'],
      [0.3, 'hit'],
    ],
  },
  noise: {
    names: 'noise',
    // Behind a place it says what is heard there: "street noise".
    weight: 0.45,
    kinds: [[0.75, 'white noise>white, pink noise>pink, brown noise>brown, hiss, static']],
  },
  texture: {
    names: 'texture, txtr',
    kinds: [
      [1, 'crackle, vinyl noise>vinyl, record noise>vinyl, soundscape'],
      [0.8, 'atmosphere, atmos>atmosphere, atmo>atmosphere, hum, rumble, grain, buzz'],
      [0.5, 'vinyl, granular'],
    ],
  },
  ambience: {
    names: 'ambience, ambiance, amb, field recording, field rec, room tone',
    kinds: [
      [1, 'thunder clap>thunder, thunder storm>thunder'],
      [0.85, 'crowd, traffic, applause'],
      [0.7, 'rain, thunder, forest, bird, birdsong, cricket, insect, cafe'],
      [0.7, 'restaurant, market, airport, station, playground, water fall>waterfall, stream'],
      [0.7, 'creek, beach, campfire, underwater, subway, nature, harbour, harbor>harbour'],
      // Words that name a place in a recording, and a mood or a style in music.
      [0.5, 'wind, storm, ocean, sea, river, city, street, night, fire, water, park, office'],
      [0.5, 'jungle'],
      [0.4, 'ambient, background'],
    ],
  },
  foley: {
    names: 'foley',
    kinds: [
      [1, 'footstep, foot step>footstep, door, door slam, creak, squeak, coin, paper, cloth'],
      [1, 'fabric, zipper, typing, keyboard typing>typing, typewriter, glass break, glass smash'],
      [1, 'rustle, cutlery, drawer, latch, key jingle, keys jingle>key jingle, water drop'],
      [1, 'water splash'],
      [0.55, 'scrape'],
      [0.5, 'step, switch, lock, handling'],
    ],
  },
  effect: {
    names: 'fx, sfx, efx, effect, sound effect, sound fx',
    weight: 0.5,
    // Beside an instrument they say what it is like: "glitch perc", "laser lead".
    kinds: [
      [0.75, 'laser, lazer>laser, zap, glitch, siren, alarm, beep, bleep, blip, air horn'],
      [0.75, 'fog horn, gun shot'],
      [0.75, 'robot, alien, tape stop, scratch, record scratch>scratch, vinyl scratch>scratch'],
      [0.75, 'stutter, rewind, engine, car crash, car horn, dog, cat, bark, door bell, zombie'],
      [0.75, 'phone, telephone>phone, gun, firework, heart beat>heartbeat, monster, creature'],
      [0.6, 'ui, button, menu, notification, car'],
      [0.4, 'click, pop, game, radio'],
    ],
  },
}

// Two capitals, as drum machines label their drums. Read only when written in
// capitals and alone: in small letters they are parts of other words. Those that
// stand for no drum are the codes of packs as often.
const CODES: Readonly<Record<string, WordMeaning>> = {
  CH: { family: 'hat', weight: 0.8, tag: 'closed' },
  OH: { family: 'hat', weight: 0.8, tag: 'open' },
  CP: { family: 'clap', weight: 0.8 },
  RS: { family: 'rim', weight: 0.8 },
  CB: { family: 'percussion', weight: 0.8, tag: 'cowbell' },
  CY: { family: 'cymbal', weight: 0.8 },
  LT: { family: 'tom', weight: 0.8, tag: 'low' },
  MT: { family: 'tom', weight: 0.8, tag: 'mid' },
  HT: { family: 'tom', weight: 0.8, tag: 'high' },
  BS: { family: 'bass', weight: 0.6 },
  EP: { family: 'keys', weight: 0.7, tag: 'electric piano' },
  FM: { family: 'synth', weight: 0.5, tag: 'fm' },
}

const GROUPS: readonly (readonly [group: SoundGroup, weight: number, words: string])[] = [
  ['drums', 1, 'drum>, drums>, drm>, drum kit>, 909, drum machine, drum hit>, drum shot>'],
  ['drums', 1, 'drum one shot>'],
  ['tuned', 1, 'melody, melo>melody, riff, motif, instrument>'],
  // Congas play licks as well.
  ['tuned', 0.8, 'lick'],
  ['tuned', 1, 'instrumental>, music loop>music, mus>music'],
  // A folder can be of textures that are, or of kicks.
  ['tuned', 0.9, 'melodic>melody'],
  // What everything plays in together, and drums alone where they are named beside it.
  ['tuned', 0.5, 'full loop>full, song starter, arrangement'],
  // Says what something is like, as a texture or a drum.
  ['tuned', 0.4, 'tonal'],
]

// Kinds of music whose names hold the name of a sound, or a letter that could be a
// note. Read whole, so that a folder of drum and bass is not taken for a folder of
// basses, nor the R&B after a tempo for its key.
const MUSIC = [
  'drum and bass, drum n bass>drum and bass, drum bass>drum and bass, dnb>drum and bass',
  'dn b>drum and bass, d n b>drum and bass, future bass, bass house, bass music, deep bass house',
  'd b>drum and bass, r b>rnb, r n b>rnb, rn b>rnb, g funk, g house',
  'piano house, boom bap, big beat, big room, break core, afro beat, break dance, synth wave',
  'vocal house, vocal trance',
  'synth pop, hip hop, trip hop, 2 step, two step, chill beat, street soul, insp>inspiration',
  // And a section of a piece, whose name begins as that of a drum break does.
  'break down>breakdown',
  // And what a phone recorded, whoever or whatever that was.
  'voice memo, voice note>voice memo, voice recorder>voice memo',
]

// Beats that are counted, which say how long a sound is and not that it is drums.
// "8 beat", without the s, is a way of drumming.
const COUNTS = '4 beats, 8 beats, 16 beats, 32 beats, 64 beats'

const LOOPS: readonly (readonly [value: boolean, sure: number, words: string])[] = [
  [true, 0.95, 'loop, lp, looped, looping, loopable, drum loop, drlp, dr loop, top loop'],
  [true, 0.95, 'music loop, full loop'],
  [true, 0.8, 'break, brk, drum break, break beat, amen'],
  [false, 0.95, 'one shot, 1 shot, shots, one hit, drum shot, drum one shot'],
  // Titles have these words as well: a long shot, a big hit.
  [false, 0.7, 'shot, hit, drum hit, chord hit, chord shot'],
  [false, 0.7, 'orchestra hit, orchestral hit, orch hit'],
]

const NOTHING = [
  'a, an, the, of, and, or, by, with, for, from, in, on, to, at, n, my, me, is, it, its, i, am',
  'wav, aif, aiff, flac, sfz, dspreset, audio, sample, sound, file, folder, pack, library',
  'collection, kit, set',
  'construction kit, sample pack, volume, vol, part, pt, version, ver, edit, new, final, copy',
  'master, main, misc, various, other, untitled, unnamed, no, nr, number, stereo, mono, bit, khz',
  'hz, db, k, s, sec, second, ms, st, nd, rd, th, ths, bar, bpm, key, tempo, mode, scale, x, v',
  // What a person writes around what they are looking for.
  'some, any, something, like, that, find, want, need, give, please, kind, sort, type, around',
  'about, near, called, named, which, have, has, get, us, we, you, can, good, nice, very, really',
  'look, looking, maybe, should, would, could, be, are, this, these, those, there, just, only, but',
  'also, so, too, more, most, much, many, lot, little, quite, as, than, if, into, use, make, one',
  // What is sung, and no drums.
  'break it',
]

// --- Characters, and what they mean in figures ------------------------------------------

/** A figure of a sound that a word can speak of. */
export type Figure =
  'brightness' | 'low' | 'air' | 'tail' | 'attack' | 'length' | 'clear' | 'loudness'

const CHARACTER_WORDS: readonly (readonly [figure: Figure, way: 1 | -1, words: string])[] = [
  ['brightness', -1, 'low, warm, dark, dull, muffled, mellow, soft, murky, felt'],
  [
    'brightness',
    1,
    'high, bright, brilliant, shiny, sharp, sparkling, shimmering, hard, harsh, glassy',
  ],
  ['air', 1, 'crisp, airy, hissy, breathy'],
  ['air', -1, 'dusty, lofi, vintage, old'],
  ['low', 1, 'deep, subby, boomy, heavy, fat, phat, thick, huge, massive, big'],
  ['low', -1, 'thin, light, small, tiny'],
  ['tail', 1, 'wet, roomy, spacious, huge, massive, big, sustained, ringing, epic'],
  ['tail', -1, 'dry, tight, snappy, muted, choked'],
  ['attack', 1, 'soft, slow, gentle, swelling, evolving'],
  ['attack', -1, 'hard, punchy, snappy, sharp, tight, aggressive'],
  ['length', -1, 'short, quick'],
  ['length', 1, 'long'],
  ['clear', 1, 'clean, pure, smooth'],
  ['clear', -1, 'noisy, gritty, dirty, crunchy, distorted, saturated'],
  ['loudness', 1, 'loud'],
  ['loudness', -1, 'quiet'],
]

// Words that say the same of how something sounds or feels. Whoever looks for
// one of them is glad of what somebody else called by another.
const ALIKE = [
  'ambient, atmospheric, atmosphere, ethereal, dreamy, floating',
  'sad, melancholy, melancholic, somber, sombre, lonely',
  'calm, gentle, peaceful, soothing',
  'eerie, haunting, haunted, creepy, spooky, scary',
  'breathy, airy',
]

// --- Building the table -----------------------------------------------------------------

/** The items of a list written as text: `word` or `word>tag`. */
function* items(words: string): Generator<{ phrase: string; tag: string | undefined }> {
  for (const item of words.split(',')) {
    const [phrase, tag] = item.trim().split('>')
    yield { phrase, tag }
  }
}

interface Table {
  readonly meanings: ReadonlyMap<string, WordMeaning>
  /** The first words of phrases, with how many words the longest of each has. */
  readonly starts: ReadonlyMap<string, number>
}

function build(): Table {
  const meanings = new Map<string, WordMeaning>()
  const starts = new Map<string, number>()
  const add = (phrase: string, meaning: WordMeaning) => {
    const all = { ...meanings.get(phrase), ...meaning }
    meanings.set(phrase, all)
    const words = phrase.split(' ')
    if (words.length === 1) return
    starts.set(words[0], Math.max(words.length, starts.get(words[0]) ?? 0))
    const joined = words.join('')
    // Not the shortest: "c hat" joined is another word.
    if (joined.length > 4) meanings.set(joined, { ...meanings.get(joined), ...all })
  }
  for (const [family, { names, weight = 1, kinds = [] }] of Object.entries(FAMILIES)) {
    for (const { phrase } of items(names)) {
      add(phrase, { family: family as SoundFamily, weight })
    }
    for (const [kindWeight, words] of kinds) {
      for (const { phrase, tag } of items(words)) {
        add(phrase, { family: family as SoundFamily, weight: kindWeight, tag: tag ?? phrase })
      }
    }
  }
  for (const [group, weight, words] of GROUPS) {
    for (const { phrase, tag } of items(words)) {
      add(phrase, { weight, group, ...(tag !== '' && { tag: tag ?? phrase }) })
    }
  }
  for (const words of [...MUSIC, COUNTS]) {
    for (const { phrase, tag } of items(words)) add(phrase, { tag: tag ?? phrase })
  }
  for (const [value, sure, words] of LOOPS) {
    for (const { phrase } of items(words)) add(phrase, { loop: { value, sure } })
  }
  for (const words of NOTHING) {
    for (const { phrase } of items(words)) add(phrase, { nothing: true })
  }
  add('lo fi', { tag: 'lofi' })
  return { meanings, starts }
}

const TABLE = build()

/** How many words the longest phrase that begins with `word` has, or 0. */
export function longestFrom(word: string): number {
  return TABLE.starts.get(word) ?? 0
}

/** What a word or a phrase says, in small letters with one space between words. Plurals are found too. */
export function meaningOf(phrase: string): WordMeaning | undefined {
  const exact = TABLE.meanings.get(phrase)
  if (exact) return exact
  const single = singular(phrase)
  return single === phrase ? undefined : TABLE.meanings.get(single)
}

/**
 * Words that are joined to the end of others, and end no common word: a bluebell
 * is no bell. A drone and a vox begin some as well, and so does a snare.
 */
const ENDS = /^snare|drone|vox|(?:cymbal|conga|bongo|bass|piano|guitar|synth|choir|vocal|texture)$/
/** How much such a word counts for, beside one that stands alone. */
const JOINED = 0.9

/** What a word that is not in the table says by the one that is joined to it: "moondrone", "tallchoirs", "voxline". */
export function meaningOfEnd(word: string): WordMeaning | undefined {
  const [end = ''] = ENDS.exec(singular(word)) ?? []
  const meaning = TABLE.meanings.get(end)
  return meaning && { ...meaning, weight: (meaning.weight ?? 1) * JOINED }
}

/** What a code of two capitals says, where drum machines have one. */
export function meaningOfCode(text: string): WordMeaning | undefined {
  return Object.hasOwn(CODES, text) ? CODES[text] : undefined
}

// --- Spellings ------------------------------------------------------------------------------

/**
 * A text of somebody else's made fit to keep and to show: no signs that cannot
 * be seen, no more than one space in a row, and cut to `longest`.
 */
export function cleaned(text: string, longest: number): string {
  return (
    text
      .slice(0, longest * 4)
      .normalize('NFC')
      .replace(/[\p{C}\s]+/gu, ' ')
      .slice(0, longest)
      // The cut can fall inside a sign that takes two places.
      .replace(/[\uD800-\uDBFF]$/, '')
      .trim()
  )
}

/**
 * The name of a file or an entry, in quotation marks. Whoever made the file wrote
 * it, and no mark in it may end it: what comes after that would be read as a word
 * of ours.
 */
export const quoted = (name: string): string => `"${name.replace(/["„＂\p{Pi}\p{Pf}]/gu, "'")}"`

/** Small letters without accents: how two spellings are compared. */
export function plain(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{M}+/gu, '')
    .toLowerCase()
}

function singular(word: string): string {
  if (word.length > 4 && word.endsWith('ies')) return `${word.slice(0, -3)}y`
  if (word.length > 4 && /(?:ss|us|x|zz|tz|ch|sh)es$/.test(word)) return word.slice(0, -2)
  if (word.length > 2 && word.endsWith('s') && !word.endsWith('ss')) return word.slice(0, -1)
  return word
}

/** Endings that make another form of a word, with how many letters must be left of it. */
const ENDINGS: readonly (readonly [ending: string, left: number])[] = [
  ['ness', 4],
  ['ing', 4],
  ['ion', 5],
  ['ed', 4],
  ['er', 4],
  ['y', 4],
  ['e', 4],
]

/**
 * A word cut back to what its forms share, so that "glass" finds "glassy" and
 * "distorted" finds "distortion". Not a word itself: compare it with another.
 */
export function stem(word: string): string {
  // Twice, since "buses" is cut to "bus" and "bus" to "bu".
  let cut = singular(singular(word))
  for (;;) {
    const found = ENDINGS.find(
      ([ending, left]) => cut.length >= ending.length + left && cut.endsWith(ending),
    )
    if (!found) break
    cut = cut.slice(0, -found[0].length)
  }
  // "snappy" is cut to "snapp", and "glassy" to the "glass" it came from.
  return /([a-z])\1$/.test(cut) ? cut.slice(0, -1) : cut
}

const CHARACTERS: ReadonlyMap<string, readonly (readonly [Figure, 1 | -1])[]> = (() => {
  const all = new Map<string, (readonly [Figure, 1 | -1])[]>()
  for (const [figure, way, words] of CHARACTER_WORDS) {
    for (const { phrase } of items(words)) {
      all.set(stem(phrase), [...(all.get(stem(phrase)) ?? []), [figure, way]])
    }
  }
  return all
})()

const SAME: ReadonlyMap<string, readonly string[]> = new Map(
  ALIKE.flatMap((group) => {
    const words = [...items(group)].map(({ phrase }) => phrase)
    return words.map((word): [string, string[]] => [stem(word), words])
  }),
)

/** The words that say the same of how something sounds, itself among them: "atmospheric" for "ambient". */
export function alikeTo(word: string): readonly string[] {
  return SAME.get(stem(word)) ?? []
}

/** What a word for a character means in figures: "warm" is less bright. Empty when it means nothing that is measured. */
export function characterOf(word: string): readonly (readonly [figure: Figure, way: 1 | -1])[] {
  return CHARACTERS.get(stem(word)) ?? []
}
