// What the catalogue knows of a thing that ships with the package: what it is
// called, what is written to use it, what it is for and how it measures. All of
// it is plain data, so that a list of these can come from anywhere.

/** What things are grouped by, as a person would look for them. */
export const CATALOGUE_FAMILIES = [
  // What a part plays.
  ...(['pad', 'drone', 'strings', 'organ', 'voice', 'keys', 'plucked', 'wind'] as const),
  ...(['bell', 'texture', 'bass', 'drums'] as const),
  // What a part goes through.
  ...(['space', 'echo', 'colour'] as const),
  // Sound effects.
  ...(['interface', 'objects', 'people', 'creatures', 'weather', 'water', 'fire'] as const),
  ...(['machines', 'impacts', 'transitions', 'places'] as const),
] as const
export type CatalogueFamily = (typeof CATALOGUE_FAMILIES)[number]

/** `sound`: a part plays it. `effect`: a part, a space or the mix goes through it. `recipe`: a sound effect starts from it. */
export type CatalogueKind = 'sound' | 'effect' | 'recipe'

export interface CatalogueEntry {
  readonly kind: CatalogueKind
  /** What is written to use it. For a preset of a device, the device, with `preset` beside it. */
  readonly id: string
  readonly preset?: string
  readonly name: string
  /** One line: what it is. */
  readonly about: string
  readonly family: CatalogueFamily
  /** The instrument that plays it, for a preset of the bank or of a pack. */
  readonly instrument?: string
  /**
   * The preset of that instrument, where none of its settings are changed: it is
   * the same sound with effects behind it. With no name it is the instrument as
   * it comes.
   */
  readonly plays?: { readonly preset?: string }
  /** The instruments that play beside that one, for a preset whose note maker has some for its other voices. */
  readonly beside?: readonly Pick<CatalogueEntry, 'id' | 'preset'>[]
  /** The effects it goes through, for a preset of the bank or of a pack. */
  readonly through?: readonly string[]
  /** Other words it is found by: the tags of a recipe, the drums of a kit, the devices of a chain. */
  readonly words?: readonly string[]
  /** The pack it is in, for one that is in none of the lists that load at once. */
  readonly pack?: string
  readonly facts?: CatalogueFacts
}

/**
 * How it measures. Two of a kind were measured with the same thing, so that
 * their figures can be set against each other: a sound with the phrase it is
 * auditioned with and with one note, an effect with one phrase that goes
 * through all of them, a recipe as it is written.
 */
export interface CatalogueFacts {
  /**
   * In LUFS: a sound playing its phrase, or what comes out of an effect when
   * -20 goes in. A recipe is taken where it is loudest, since most are over
   * before a loudness of the whole could be measured.
   */
  readonly loudness: number
  /**
   * The centre of its power, in Hz. For a chord in the middle of the keys,
   * under 300 is dark and over 1000 is bright. A bass lies under 150.
   */
  readonly brightness: number
  /**
   * Seconds from its start until it is within 6 dB of its loudest. A sound is
   * one held note here, and a note shorter than this is hardly heard: over 0.2
   * a fast tune does not speak on it. An effect has none, and neither has a
   * recipe that goes round.
   */
  readonly attack?: number
  /**
   * Seconds it goes on until it is 40 dB down: a sound when its key is let go,
   * an effect when what goes into it stops, a recipe after its loudest moment.
   * Longer than a beat, chords that change run into each other. 8 is the most
   * that is listened for in a sound and an effect. A recipe that goes round
   * has none.
   */
  readonly tail?: number
  /**
   * Seconds from its start until it has died away. The key of a sound is held
   * for 4, so one with less rings out by itself, and one with more sounds for as
   * long as it is held. A recipe that goes round has the seconds of one time round,
   * and an effect those of its tail.
   */
  readonly seconds: number
  /**
   * Of a sound, the lowest and the highest note it is good for, as MIDI notes:
   * from one to the other each comes out in its own octave, and at least half
   * as loud as in the middle. A kit has none, since its keys are drums, and
   * neither has a sound of which no two notes in a row come out alike. Of a
   * recipe that is played once and has a note, those that a part can ask it for.
   */
  readonly lowest?: number
  readonly highest?: number
  /** Of an effect, how much louder than what went in, in dB. Under 0 it is quieter. */
  readonly louder?: number
  /**
   * Of an effect, how much more of the sound lies over 2 kHz than before, in dB.
   * Under 0 it is darker: -3 takes the edge off, and -20 is behind a wall.
   */
  readonly brighter?: number
}

/** What to look for. `text` is wished for, and every other field has to hold. */
export interface CatalogueQuery {
  /** Ordinary words. */
  readonly text?: string
  readonly kind?: CatalogueKind
  readonly family?: CatalogueFamily
  /** In Hz. */
  readonly brightness?: readonly [low: number, high: number]
  /** From its start until it has died away. */
  readonly seconds?: readonly [least: number, most: number]
  /** 8 unless given. */
  readonly limit?: number
}

export interface CatalogueHit {
  readonly entry: CatalogueEntry
  /** The share of what was wished for that it meets, 0 to 1. */
  readonly score: number
  /**
   * How well it is the thing that was asked for, whatever else was said of it,
   * 0 to 1. Under 0.5 it is another thing. Where no thing was named it is the score.
   */
  readonly meets: number
  /** What of it was met, in a few words each. */
  readonly why: readonly string[]
}

export interface CatalogueFound {
  /** The best first. Empty only where nothing holds what the query asks of every hit. */
  readonly hits: readonly CatalogueHit[]
  /** Words that nothing meets. */
  readonly unused: readonly string[]
}
