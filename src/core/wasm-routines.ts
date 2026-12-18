// WebAssembly written out by hand, for the few loops in which a long piece
// spends its seconds. In WebAssembly a processor adds and multiplies two
// doubles in the time of one, and JavaScript has no word for that. A routine is
// put together where it is first asked for, so nothing has to be compiled
// beforehand, fetched or kept beside the sources.
//
// Each number of a pair goes through what a plain loop does to it, in the same
// order, so it comes out the same to the last bit. Whoever writes a routine
// says which plain loop it stands for, and a test holds the two against each
// other.

/** Instructions, as bytes. Those that work something out leave it for the instruction that takes them. */
export type Code = readonly number[]

/** Something that a routine keeps a value in. */
export interface Local {
  /** Gives what is in it. */
  readonly now: Code
  /** Puts a value in it. */
  is(value: Code): Code
}

/** A routine: how many whole numbers it is handed, how many more of them and how many pairs of doubles it works with, and what it does. */
export interface Routine {
  readonly takes: number
  readonly wholes: number
  readonly pairs: number
  readonly does: Code
}

/** What a routine that was put together is called as. */
export type Called = (...given: number[]) => void

/** A number in as many bytes as it takes, seven bits in each. */
function unsigned(value: number): number[] {
  const bytes: number[] = []
  let rest = value
  while (rest > 0x7f) {
    bytes.push((rest & 0x7f) | 0x80)
    rest >>>= 7
  }
  return [...bytes, rest]
}

/** The same for one that may be under nothing. */
function signed(value: number): number[] {
  const bytes: number[] = []
  let rest = value
  while (rest > 0x3f || rest < -0x40) {
    bytes.push((rest & 0x7f) | 0x80)
    rest >>= 7
  }
  return [...bytes, rest & 0x7f]
}

// --- Whole numbers, which are places in the memory ------------------------------------

export const whole = (value: number): Code => [0x41, ...signed(value)]
export const plus = (a: Code, b: Code): Code => [...a, ...b, 0x6a]
/** As many times more as two is taken `times` over. */
export const doubled = (a: Code, times: number): Code => [...a, ...whole(times), 0x74]
/** Half as many, `times` over. */
export const halved = (a: Code, times: number): Code => [...a, ...whole(times), 0x76]
/** Those of its bits that `bits` has as well. */
export const masked = (a: Code, bits: number): Code => [...a, ...whole(bits), 0x71]
export const wholeAt = (place: Code, on = 0): Code => [...place, 0x28, 2, ...unsigned(on)]
export const putWhole = (place: Code, on: number, value: Code): Code => [
  ...[...place, ...value, 0x36, 2],
  ...unsigned(on),
]

// --- Doubles --------------------------------------------------------------------------

export const doubleAt = (place: Code, on = 0): Code => [...place, 0x2b, 3, ...unsigned(on)]
/** A sample, as a double. */
export const sampleAt = (place: Code, on = 0): Code => [...place, 0x2a, 2, ...unsigned(on), 0xbb]
export const product = (a: Code, b: Code): Code => [...a, ...b, 0xa2]

// --- Pairs of them --------------------------------------------------------------------

const PAIRED = 0xfd

/** The two doubles that lie `on` bytes behind a place. */
export const pairAt = (place: Code, on = 0): Code => [...place, PAIRED, 0x00, 3, ...unsigned(on)]
export const putPair = (place: Code, on: number, value: Code): Code => [
  ...[...place, ...value, PAIRED, 0x0b, 3],
  ...unsigned(on),
]
/** Two samples that lie next to each other, as doubles. */
export const samplesAt = (place: Code, on = 0): Code => [
  ...[...place, PAIRED, 0x5d, 3],
  ...[...unsigned(on), PAIRED, 0x5f],
]
/** The same double twice. */
export const twice = (value: Code): Code => [...value, PAIRED, 0x14]
export const pairOf = (first: number, second: number): Code => [
  ...[PAIRED, 0x0c],
  ...new Uint8Array(new Float64Array([first, second]).buffer),
]
/** A pair the other way round. */
export const turnedRound = ({ now }: Local): Code => [
  ...[...now, ...now, PAIRED, 0x0d],
  ...[8, 9, 10, 11, 12, 13, 14, 15, 0, 1, 2, 3, 4, 5, 6, 7],
]
/** The first ones of two pairs, and the second ones. */
export const firstOfBoth = (a: Code, b: Code): Code => [
  ...[...a, ...b, PAIRED, 0x0d],
  ...[0, 1, 2, 3, 4, 5, 6, 7, 16, 17, 18, 19, 20, 21, 22, 23],
]
export const secondOfBoth = (a: Code, b: Code): Code => [
  ...[...a, ...b, PAIRED, 0x0d],
  ...[8, 9, 10, 11, 12, 13, 14, 15, 24, 25, 26, 27, 28, 29, 30, 31],
]
export const sum = (a: Code, b: Code): Code => [...a, ...b, PAIRED, 0xf0, 1]
export const less = (a: Code, b: Code): Code => [...a, ...b, PAIRED, 0xf1, 1]
export const times = (a: Code, b: Code): Code => [...a, ...b, PAIRED, 0xf2, 1]
/** The second one of each two where it is over the first, and else the first. */
export const higher = (a: Code, b: Code): Code => [...a, ...b, PAIRED, 0xf7, 1]
/** Where the one is over the other, and where it is no less. */
export const isOver = (a: Code, b: Code): Code => [...a, ...b, PAIRED, 0x4a]
export const isNoLess = (a: Code, b: Code): Code => [...a, ...b, PAIRED, 0x4c]
export const isBoth = (a: Code, b: Code): Code => [...a, ...b, PAIRED, 0x4e]
/** For which of two something is so, as a whole number: 1 for the first, 2 for the second, 3 for both. */
export const whichOf = (a: Code): Code => [...a, PAIRED, 0xc4, 1]

// --- Doing it again and again ---------------------------------------------------------

/** Does something, once at the least, and takes `place` on by `step` each time, for as long as it is under `end`. */
export const upTo = (place: Local, end: Code, step: number, does: Code): Code => [
  ...[0x03, 0x40, ...does],
  ...place.is(plus(place.now, whole(step))),
  ...[...place.now, ...end, 0x49, 0x0d, 0, 0x0b],
]

/** Writes a routine. Each name it is handed, or works with, is a local of it. */
export function routine<Name extends string>(
  { takes = [], wholes = [], pairs = [] }: Partial<Record<keyof Omit<Routine, 'does'>, Name[]>>,
  does: (its: Readonly<Record<Name, Local>>) => Code,
): Routine {
  const names = [...takes, ...wholes, ...pairs]
  const locals = names.map((name, at): [string, Local] => [
    name,
    { now: [0x20, ...unsigned(at)], is: (value) => [...value, 0x21, ...unsigned(at)] },
  ])
  return {
    ...{ takes: takes.length, wholes: wholes.length, pairs: pairs.length },
    does: does(Object.fromEntries(locals) as Record<Name, Local>),
  }
}

/** Puts routines together, for as many memories as they are to work in. */
export function moduleOf(routines: Readonly<Record<string, Routine>>): WebAssembly.Module {
  const [WHOLE, PAIR] = [0x7f, 0x7b]
  const all = Object.entries(routines)
  const sized = (bytes: Code): number[] => [...unsigned(bytes.length), ...bytes]
  const list = (items: readonly Code[]): number[] => [...unsigned(items.length), ...items.flat()]
  const named = (name: string): number[] => sized([...new TextEncoder().encode(name)])
  const section = (id: number, items: readonly Code[]): number[] => [id, ...sized(list(items))]
  const code = all.map(([, { wholes, pairs, does }]) =>
    sized([
      ...list([
        [...unsigned(wholes), WHOLE],
        [...unsigned(pairs), PAIR],
      ]),
      ...[...does, 0x0b],
    ]),
  )
  return new WebAssembly.Module(
    new Uint8Array([
      ...[0x00, 0x61, 0x73, 0x6d, 1, 0, 0, 0],
      ...section(
        1,
        all.map(([, { takes }]) => [
          0x60,
          ...list(Array.from({ length: takes }, () => [WHOLE])),
          0,
        ]),
      ),
      ...section(2, [[...named('in'), ...named('memory'), 2, 0, 1]]),
      ...section(
        3,
        all.map((_, at) => unsigned(at)),
      ),
      ...section(
        7,
        all.map(([name], at) => [...named(name), 0, ...unsigned(at)]),
      ),
      ...section(10, code),
    ]),
  )
}

/** The routines of a module at work in a memory. */
export const calledIn = (
  module: WebAssembly.Module,
  memory: WebAssembly.Memory,
): Readonly<Record<string, Called>> =>
  new WebAssembly.Instance(module, { in: { memory } }).exports as Record<string, Called>
