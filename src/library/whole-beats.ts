// A length held against a tempo. A loop is as long as a whole number of beats, so
// a tempo that makes none of the length of a sound is not the tempo of that sound.

/**
 * How many whole beats a length holds at a tempo, or null when it holds no
 * whole number. A tempo written in whole numbers is up to half a beat in a
 * minute off, which shows more the longer the sound is.
 */
export function wholeBeats(seconds: number, bpm: number): number | null {
  const beats = (seconds * bpm) / 60
  const whole = Math.round(beats)
  const off = Math.abs(beats - whole)
  return whole >= 1 && off <= Math.min(0.25, 0.02 + seconds / 120) ? whole : null
}
