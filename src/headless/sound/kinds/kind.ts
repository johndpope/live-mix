// What a kind of layer is: a thing that happens, the handles that say what it
// is like, and how it is made. A kind says everything about itself here, so
// that the reader can check a layer, a tool can describe it to whoever writes
// one, and the renderer can make it, and none of the three knows any kind by
// name.
//
// A kind makes its sound as strong as it likes and as wide as it gets. The
// renderer brings every layer to one loudness, narrows it to the width asked
// for and eases its ends. What a kind has to see to is that the sound is
// right: that no two are alike, that all of it goes up with `shift`, and that
// in a loop its end meets its start.

import { type PlanarAudio } from '../../../core/render/encode'
import { type FieldReader, type Fields } from '../../fields'
import { type Chance, type Channels, type Over, type Span } from '../shape'

/** What every handle says of itself. */
interface Said {
  /** What it says, with what stands at each end: `from a pin to a gate`. */
  readonly says: string
}

/** A number, mostly from 0 to 1. */
export interface AmountHandle<Moves extends boolean = boolean> extends Said {
  readonly takes: 'amount'
  readonly usual: number | readonly number[]
  readonly least: number
  readonly most: number
  /** A list of points is a move. */
  readonly moves: Moves
  /** How far, up or down, one time may differ from another where everything varies as much as it can. */
  readonly varies: number
  /** What it counts in, where it is no share: `Hz`, `steps a minute`. */
  readonly unit?: string
}

/** One of a few words, or where it moves, several of them in turn. */
export interface WordHandle<
  Word extends string = string,
  Moves extends boolean = boolean,
> extends Said {
  readonly takes: 'word'
  /** What such a word names, for a message: `a material`. */
  readonly what: string
  readonly words: readonly Word[]
  readonly usual: Word
  readonly moves: Moves
}

/** A note or hertz. One with nothing usual is left to the kind when nothing is written. */
export interface PitchHandle<
  Moves extends boolean = boolean,
  Usual extends string | number | undefined = string | number | undefined,
> extends Said {
  readonly takes: 'pitch'
  readonly usual: Usual
  /** In hertz. */
  readonly least: number
  readonly most: number
  readonly moves: Moves
}

/** Yes or no. */
export interface FlagHandle extends Said {
  readonly takes: 'flag'
  readonly usual: boolean
}

/** A text a kind reads for itself. A layer cannot do without one that is needed. */
export interface TextHandle<Needed extends boolean = boolean> extends Said {
  readonly takes: 'text'
  readonly what: string
  readonly needed: Needed
  /** Characters at most. */
  readonly most: number
}

/** A map a kind reads for itself. */
export interface MapHandle extends Said {
  readonly takes: 'map'
}

export type Handle = AmountHandle | WordHandle | PitchHandle | FlagHandle | TextHandle | MapHandle
export type Handles = Readonly<Record<string, Handle>>

/** A pitch that can move: where it is at a share of the way, and the points it was written as, in hertz. */
export type PitchOver = Over & { readonly points: readonly number[] }

/** What a handle is by the time a sound is made of it. */
export type TakenHandle<H extends Handle> =
  H extends AmountHandle<infer Moves>
    ? Moves extends true
      ? Over
      : number
    : H extends WordHandle<infer Word, infer Moves>
      ? Moves extends true
        ? readonly Word[]
        : Word
      : H extends PitchHandle<infer Moves, infer Usual>
        ? (Moves extends true ? PitchOver : number) | (Usual extends undefined ? undefined : never)
        : H extends FlagHandle
          ? boolean
          : H extends TextHandle<infer Needed>
            ? string | (Needed extends true ? never : undefined)
            : H extends MapHandle
              ? Fields | undefined
              : never

/**
 * The handles of one layer, ready to use. An amount is a number, or where it
 * moves, what it is at a share of the way. A pitch is in hertz, with `shift`
 * already in it.
 */
export type Taken<H extends Handles> = { readonly [Name in keyof H]: TakenHandle<H[Name]> }

/** Everything a kind is given to make one sound of. */
export interface Ask<H extends Handles = Handles> {
  readonly take: Taken<H>
  /**
   * What to fill. A kind that goes on fills all of it. One that rings out
   * gives back as many frames as it rang, and no more than these. `round` is
   * set only for what fills a whole loop.
   */
  readonly span: Span
  /** The `seconds` the layer was written with, where it was. */
  readonly seconds: number | undefined
  /**
   * What every pitch is to be multiplied by, so that one in a row can be
   * higher than the one before. Handles that take a pitch have it in them
   * already: a kind puts it into each pitch it works out for itself.
   */
  readonly shift: number
  /**
   * A stream of draws for one purpose: `chance('modes')`. It is this layer's,
   * this variation's and this time's own, and the same on every run. Asked for
   * twice it begins again.
   */
  readonly chance: (...purpose: (string | number)[]) => Chance
  /**
   * The same for what a thing is, and not for what is done to it: the door,
   * and not the knock. It is this layer's, the same at every time and in
   * every variation, so that three knocks are at one door.
   */
  readonly fixed: (...purpose: (string | number)[]) => Chance
  /** To be awaited between passes over the sound: it gives the thread back when it is time to, and ends a render that was called off. */
  readonly breathe: () => Promise<void>
  /** The sound behind a reference, for a kind that plays one. */
  readonly sounds: (reference: string) => PlanarAudio | undefined
  readonly sliceMs: number
  readonly signal: AbortSignal | undefined
}

/**
 * Whether it goes on until it is stopped (wind), ends by itself (a knock), or
 * does either: happens once, or where its layer has `seconds`, again and
 * again for so long (steps).
 */
export type Lasts = 'goes on' | 'rings out' | 'as asked'

/** One kind of layer. */
export interface Kind<H extends Handles = Handles> {
  /** What happens, in one line. */
  readonly about: string
  readonly handles: H
  readonly lasts: Lasts
  /** How long one that goes on is where nothing says (1). Not asked of one that rings out. */
  seconds?(take: Taken<H>): number
  /**
   * How wide it usually is, from a point, 0, to all around, 1: one voice is a
   * point, and a crowd is not. Nothing for what stays as wide as it came.
   */
  width(take: Taken<H>): number | undefined
  /** Seconds it takes at least to come in: 0.001 where a click is wanted, 0.004 or more where none is. */
  readonly attack: number
  /**
   * How much of the few metres around it is heard with it, 0 to 1. Every real
   * thing is recorded somewhere, and one with nothing at all around it gives
   * itself away. 0 for what is electronic.
   */
  readonly air: number
  /** How many semitones one time may differ from another, up or down, where everything varies as much as it can. */
  readonly detune: number | ((layer: Fields) => number)
  /**
   * It is one thing that goes on ringing when it is struck again, and its
   * `strength` says how hard it is struck. A piece has it struck as hard as each
   * of its strokes is.
   */
  readonly ringsOn?: boolean
  /**
   * Checks what `handles` cannot say, and tells `reader` what is wrong. What it
   * gives back is kept in place of what was written. Nothing of the layer is
   * heard after `longest` seconds of it.
   */
  check?(layer: Fields, path: string, reader: FieldReader, longest: number): Fields
  /**
   * The sound, at any level, as one channel or as a left and a right at their
   * widest.
   */
  make(ask: Ask<H>): Channels | Promise<Channels>
}

/** A kind, with what its handles are known to `make`. */
export function defineKind<const H extends Handles>(kind: Kind<H>): Kind<H> {
  return kind
}

/** An amount from 0 to 1 that stands still. `varies` is how far one time may differ from another. */
export function amount(
  says: string,
  usual: number,
  more: { varies?: number; least?: number; most?: number; unit?: string } = {},
): AmountHandle<false> {
  return { takes: 'amount', says, usual, least: 0, most: 1, varies: 0, ...more, moves: false }
}

/** An amount from 0 to 1 that can move while the layer lasts. */
export function moving(
  says: string,
  usual: number | readonly number[],
  more: { varies?: number; least?: number; most?: number; unit?: string } = {},
): AmountHandle<true> {
  return { takes: 'amount', says, usual, least: 0, most: 1, varies: 0, ...more, moves: true }
}

/**
 * How much there is yet of what a handle adds, as a factor: all of it from a
 * tenth on. What is added at a level of its own would be there at once
 * otherwise, with the handle a hair above nothing.
 */
export const begun = (added: number): number => Math.min(1, 10 * added)

/** One of a few words. `what` is what such a word names: `a material`. */
export function word<const Word extends string>(
  says: string,
  what: string,
  words: readonly Word[],
  usual: NoInfer<Word>,
): WordHandle<Word, false> {
  return { takes: 'word', says, what, words, usual, moves: false }
}

/** One of a few words, or several it goes through while the layer lasts. */
export function words<const Word extends string>(
  says: string,
  what: string,
  all: readonly Word[],
  usual: NoInfer<Word>,
): WordHandle<Word, true> {
  return { takes: 'word', says, what, words: all, usual, moves: true }
}

/** A pitch that stands still, which the kind works out for itself where none is written. */
export function ownPitch(
  says: string,
  range: { least: number; most: number },
): PitchHandle<false, undefined> {
  return { takes: 'pitch', says, usual: undefined, ...range, moves: false }
}

/** A pitch that can glide. */
export function glide(
  says: string,
  usual: string | number,
  range: { least: number; most: number },
): PitchHandle<true, string | number> {
  return { takes: 'pitch', says, usual, ...range, moves: true }
}

/** Yes or no. */
export function flag(says: string, usual: boolean): FlagHandle {
  return { takes: 'flag', says, usual }
}

/** A text. */
export function text<const Needed extends boolean>(
  says: string,
  what: string,
  needed: Needed,
  most = 200,
): TextHandle<Needed> {
  return { takes: 'text', says, what, needed, most }
}

/** A map the kind reads for itself. */
export function map(says: string): MapHandle {
  return { takes: 'map', says }
}
