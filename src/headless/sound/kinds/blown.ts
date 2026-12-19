// Air that moves. What is heard of it is what it blows past: everything in
// its way makes it turn over itself at a pitch that goes up with its speed,
// a gap or a wire sings in it, and each of them hears the gust a little later
// than the last. How strong it is goes with the cube of its speed and more,
// which is why a wind that doubles is another wind.

import {
  bandPass,
  between,
  dull,
  gains,
  highPass,
  lay,
  leveled,
  lowPass,
  noise,
  type Over,
  type Sides,
  wander,
} from '../shape'
import { gusts } from '../shapes/gusts'
import { meanOf, mostOf } from '../shapes/most'
import { defineKind, glide, moving } from './kind'

/** The gaps it can sing in: their pitch against the first, which leads, and how strong they are. */
const GAPS = [
  [1, 1],
  [1.41, 0.55],
  [2.17, 0.35],
]
/** The least of a speed there is: at nothing there would be no air to hear, and a breath of it is the least that is meant. */
const BREATH = 0.03

export const blown = defineKind({
  about: 'Air that moves: wind, a breath, a hiss, steam, a whoosh.',
  handles: {
    speed: moving('from a breath of air to a storm', 0.5),
    pitch: glide('of what it whistles in or blows past', 300, { least: 30, most: 12_000 }),
    whistle: moving('from none to a howl', 0.2),
    brightness: moving('from dull to bright', 0.5),
    gust: moving('from steady to coming and going', 0.4),
    rush: moving('from a soft stream to a torn one', 0.3),
  },
  lasts: 'goes on',
  seconds: () => 2,
  width: () => 0.7,
  attack: 0.004,
  air: 0.1,
  detune: 2,
  async make({ take, span, chance, fixed, breathe }) {
    const { pitch, whistle, brightness, gust, rush } = take
    const { rate, frames } = span
    const speed: Over = (share) => Math.max(BREATH, take.speed(share))
    const weather = gusts(chance('gusts'), span)
    // How many times as fast as it is said to be, at a share of the way.
    const blows: Over = (share) => 2 ** (0.9 * gust(share) * weather(share))
    const reach = (share: number, now: number): number => 0.3 + 1.4 * speed(share) * now
    // `pitch` is what it sings in the wind that is asked for: higher in a gust, and lower as that falls off.
    const usual = 0.3 + 1.4 * meanOf(speed)
    const strength: Over = (share) => speed(share) ** 3 * blows(share) ** 2
    const centre: Over = (share) => pitch(share) * reach(share, blows(share))
    const out: Sides = [new Float32Array(frames), new Float32Array(frames)]

    for (const side of [0, 1]) {
      const air = noise(span, chance('air', side), 'pink')
      const hiss = highPass(air.slice(), span, centre, 0.6)
      bandPass(air, span, centre, 0.6)
      lay(
        air,
        leveled(hiss, (share) => 1.2 * brightness(share) ** 2),
        0,
      )
      lowPass(air, span, (share) => centre(share) * 1.3 * 2 ** (5 * brightness(share) ** 1.3), 0.6)
      const [slow, quick] = [8, 21].map((hz) => wander(chance('tear', side, hz), span, hz))
      const tear: Over = (share) => 1.7 * rush(share) ** 0.75 * (slow(share) + quick(share))
      leveled(air, (share) => strength(share) * Math.exp(tear(share)))
      lay(out[side], air, 0)
      await breathe()
      // What a storm does to a wall, felt more than heard: not there in a jet of steam.
      const low = noise(span, chance('low', side), 'brown')
      highPass(dull(low, span, 60), span, 30)
      const beat = wander(chance('beat', side), span, 5)
      leveled(low, (share) => {
        const deep = Math.min(1, 300 / centre(share)) ** 2
        return 0.9 * deep * rush(share) ** 0.75 * strength(share) * Math.exp(1.5 * beat(share))
      })
      lay(out[side], low, 0)
      await breathe()
    }

    for (const [n, [ratio, strong]] of mostOf(whistle) > 0 ? GAPS.entries() : []) {
      const later = ((between(fixed('gap', n), 0.1, 0.9) * rate) / frames) * (n + 1) * 0.5
      const own = wander(chance('sings', n), span, 0.35)
      const off = wander(chance('turns', n), span, 0.6)
      const felt = (share: number): number => {
        const at = share - later
        return blows(span.round ? at - Math.floor(at) : Math.max(0, at))
      }
      const hz: Over = (share) =>
        pitch(share) * ratio * (reach(share, felt(share)) / usual) ** 0.8 * 2 ** (0.16 * off(share))
      const q: Over = (share) => 2.5 * 40 ** whistle(share)
      // Pink, as all air is: a gap that sang in white noise would hiss over what it sings.
      const howl = bandPass(noise(span, chance('howl', n), 'pink'), span, hz, q)
      leveled(howl, (share) => {
        const even = 2.2 * Math.sqrt(q(share))
        // As strong however narrow it is. The first sings all along, and each of the others only for a while.
        const sung = Math.min(1, Math.max(n === 0 ? 0.85 : 0, 0.45 + 1.1 * own(share))) ** 1.5
        const wind = speed(share) ** 3 * felt(share) ** 2.5
        return 1.5 * whistle(share) ** 1.2 * strong * even * wind * (0.08 + sung)
      })
      const [left, right] = gains(between(fixed('gap side', n), -0.8, 0.8))
      lay(out[0], howl, 0, left)
      lay(out[1], howl, 0, right)
      await breathe()
    }
    return out
  },
})
