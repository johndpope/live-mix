// How many notes each instrument of the engine's can sound at once. One more
// takes the place of another, which is cut off for it within a few
// milliseconds. Whoever has notes ring on past their keys has to know it.

/** Most instruments have as many as this. */
const USUAL = 12

/** Those that have others, by what their sources say: a test reads it there. */
const OTHERS: Readonly<Record<number, readonly string[]>> = {
  128: ['wheel-and-dog'],
  48: ['zone-sampler'],
  32: ['felt-piano', 'harp'],
  20: ['tine-piano'],
  16: [
    ...['afterglow', 'closed-eyes', 'common-air', 'droplets', 'ember', 'fm-glass', 'mallets'],
    ...['organ', 'sampler', 'staircase', 'string-machine', 'tape-orchestra', 'twin-bars'],
    ...['wavetable', 'zither'],
  ],
  10: ['bronze-vowels', 'coloured-noise', 'dusk', 'graft', 'pedal-steel', 'shortwave'],
  8: [
    ...['atmosphere', 'aurora', 'binaural', 'breath-pacer', 'clarinet', 'drone', 'flute'],
    ...['grain-synth', 'horns', 'isochronic', 'outdoors', 'still-point', 'tanpura', 'thesis'],
    'west-coast',
  ],
  6: ['hand-horn', 'overtone'],
  4: ['string-bass'],
  // These slide from one key to the next where both are held.
  1: ['acid-bass', 'fm-bass', 'ladder-bass', 'sub-bass'],
}

const VOICES = new Map(
  Object.entries(OTHERS).flatMap(([count, ids]) => ids.map((id) => [id, Number(count)] as const)),
)

/** How many notes an instrument can sound at once. */
export const voicesOf = (deviceId: string): number => VOICES.get(deviceId) ?? USUAL
