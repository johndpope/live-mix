// Throats, from a mouse to a giant: cords that let air through in puffs and
// a mouth that shapes what comes out. No two puffs are alike, and how unlike
// they are is how rough the voice is: first they come a little early or
// late, then every second one fails, and at last the throat itself flaps.

import {
  atStrength,
  bandPass,
  between,
  gains,
  highPass,
  lay,
  leveled,
  lowPass,
  noise,
  type Over,
  type Sides,
  soften,
  wander,
  wholeCycles,
  widened,
} from '../shape'
import { type Chatter, chatter } from '../shapes/chatter'
import { cycles } from '../shapes/cycles'
import { type Band, bandOf, BANDS, puff, smallness, type Vowel, VOWELS } from '../shapes/throat'
import { amount, defineKind, glide, moving, words } from './kind'

/** Over this a person's throat has no time to open and shut, and what is left is a whistle. */
const WHISTLE = 900
/** How much sooner the cords of a small throat are there and back, as a power of how small it is. */
const QUICKER = 0.7
/** How loud a mouth speaks, and the hiss between its teeth. */
const SPOKEN = 0.25
const TEETH = 0.035
/** How fast the tones of the cords grow weaker the higher they are, as a power of the pitch: 1 is 6 dB an octave. */
const FALLS = 0.9

/**
 * How strong the air is that goes by the cords. It is the stronger of the two
 * by far, so from a third on it grows no faster than this, or the voice would
 * be drowned half way.
 */
const airOf = (breath: number): number => Math.min(1.2 * breath ** 1.7, 0.1 + 0.19 * breath)

export const voiced = defineKind({
  about: 'A throat: a call, a growl, a roar, a song, a crowd.',
  handles: {
    pitch: glide('of the voice', 130, { least: 10, most: 8000 }),
    size: amount('from a mouse to a giant', 0.5, { varies: 0.1 }),
    vowel: words('how the mouth stands, or what it moves through', 'a vowel', VOWELS, 'a'),
    roughness: moving('from clear to a growl', 0.2),
    breath: moving('from all voice to all breath', 0.2),
    wobble: moving('from steady to shaking', 0.2),
    many: amount('from one to a crowd', 0),
  },
  lasts: 'goes on',
  seconds: () => 1,
  width: ({ many }) => Math.min(1, 0.1 + 1.4 * many),
  attack: 0.006,
  air: 0.2,
  detune: 2,
  async make({ take, span, shift, chance, breathe }) {
    const { pitch, size, vowel, roughness, breath, wobble, many } = take
    const { rate, frames } = span
    const others = 40 * many ** 2
    const throats = 1 + Math.max(1, Math.round(others))
    const tract = shift ** 0.3 * smallness(size)
    const quick = smallness(size) ** QUICKER
    const alone = others < 1 ? await mouth(await throat(0), 0, tract, pitch) : undefined
    if (alone && others === 0) return [alone]
    // A crowd has a mouth for every few of its throats: more are not told apart.
    const out: Sides = [new Float32Array(frames), new Float32Array(frames)]
    const mouths = Math.min(throats, 10)
    for (let m = 0; m < mouths; m += 1) {
      const behind = new Float32Array(frames)
      const plans: Chatter[] = []
      for (let n = m; n < throats; n += mouths) {
        const plan = chatter(chance('talk', n), span, vowel.length === 1)
        plans.push(plan)
        lay(behind, await throat(n, plan), 0)
      }
      const own = chance('mouth', m)
      const voices = await mouth(behind, m, tract * between(own, 0.85, 1.2), pitch, plans[0])
      // An "s" is made between the teeth, and no mouth goes round it.
      const teeth = highPass(noise(span, chance('teeth', m)), span, 3800)
      atStrength(lowPass(teeth, span, 9000), TEETH)
      leveled(teeth, (share) => hissing(plans, share))
      lay(voices, teeth, 0)
      // All around: left and right by turns, and more of them far out than in front.
      const side = (m % 2 === 0 ? -1 : 1) * own() ** 0.6
      const [left, right] = gains(side)
      lay(out[0], voices, 0, left)
      lay(out[1], voices, 0, right)
      await breathe()
    }
    if (alone) {
      // The second comes in by degrees, beside the first as it is where it is alone: as wide, too.
      const first = widened(alone, span, chance('width'))
      for (const [side, x] of out.entries()) {
        leveled(x, () => others)
        lay(x, first[side], 0, 1 - others)
      }
    }
    return out

    /** One pair of cords, and the air that goes by them. */
    async function throat(n: number, talk?: Chatter): Promise<Float32Array> {
      const own = chance('throat', n)
      const voice = n === 0 ? 1 : 2 ** between(own, -0.5, 0.9)
      const drifts = wander(chance('drifts', n), span, 1.1)
      const swings = wander(chance('swings', n), span, 0.8)
      const turns = wholeCycles(between(own, 4.8, 6.4), span) * (frames / rate)
      const shake: Over = (share) =>
        Math.sin(2 * Math.PI * (turns * share + 0.4 * (swings(share) - swings(0))))
      const hz: Over = (share) =>
        voice *
        pitch(share) *
        (talk?.tune(share) ?? 1) *
        2 ** ((wobble(share) * (1.1 * shake(share) + 1.2 * drifts(share))) / 12)
      const { buzz, flow } = cords(n, hz)
      const air = noise(span, chance('breath', n), 'pink')
      for (let i = 0; i < frames; i += 1) air[i] *= flow[i]
      leveled(air, (share) => airOf(breath(share)))
      leveled(buzz, (share) => (1 - breath(share)) * (1 + 0.35 * wobble(share) * shake(share)))
      lay(buzz, air, 0)
      if (talk) leveled(buzz, talk.voice)
      await breathe()
      return buzz
    }

    /** What the cords let through: the buzz of it, and how much air goes by. */
    function cords(n: number, hz: Over): { buzz: Float32Array; flow: Float32Array } {
      const each = chance('puffs', n)
      const at = cycles(span, hz, 2)
      const buzz = new Float32Array(frames)
      const flow = new Float32Array(frames)
      const flapping = wander(
        chance('flaps', n),
        span,
        between(each, 24, 42) * smallness(size) ** 0.4,
      )
      const last = at.length - 1
      let from = at[0]
      for (let i = 0; i < last && from < frames; i += 1) {
        const share = Math.min(1, at[i] / frames)
        const rough = roughness(share)
        const late = (0.003 + 0.18 * rough ** 1.8) * (2 * each() - 1)
        const to = i === last - 1 ? at[last] : at[i + 1] + late * (at[i + 1] - at[i])
        const fails = i % 2 === 1 ? 0.75 * rough ** 1.5 : 0
        const flaps = 1 + 2 * rough ** 1.2 * Math.min(0, flapping(share))
        const uneven = 1 + (0.02 + 0.6 * rough ** 1.5) * (2 * each() - 1)
        const level = Math.max(0.02, (1 - fails) * flaps * uneven)
        const long = to - from
        const open = Math.min(0.64, (0.008 * rate) / long)
        // The last of a person's puff dies in a fifth of a thousandth of a second. None dies faster than can be drawn.
        const shut = long / Math.max(2, (0.0002 * rate) / quick)
        const pure = Math.min(1, Math.max(0, (4 * hz(share)) / (WHISTLE * quick) - 3))
        for (let k = Math.ceil(from), end = Math.min(frames, Math.ceil(to)); k < end; k += 1) {
          const along = (k - from) / long
          let y = pure < 1 ? (1 - pure) * puff(along, open, shut) : 0
          if (pure > 0) y += pure * Math.sin(2 * Math.PI * along)
          buzz[k] = level * y
          flow[k] = level * (along < open ? 1 : 0.35)
        }
        from = to
      }
      return { buzz, flow }
    }

    /** The mouth around it, on its way through the vowels. */
    async function mouth(
      x: Float32Array,
      n: number,
      scale: number,
      hz: Over,
      talk?: Chatter,
    ): Promise<Float32Array> {
      // Round a loop the last vowel goes on into the first, whether or not that was written again at the end.
      const round = span.round && talk === undefined
      const closed = round && vowel.length > 2 && vowel[0] === vowel[vowel.length - 1]
      const said: readonly Vowel[] = closed ? vowel.slice(0, -1) : vowel
      const spoken = new Float32Array(frames)
      const lowest: Over = (share) => standing(share, 0).hz
      for (let band = 0; band < BANDS; band += 1) {
        const stirs = wander(chance('stirs', n, band), span, 2.5)
        const stands = (share: number): Band => standing(share, band)
        // A mouth is opened wider when the voice goes over it, or nothing would come out.
        const where: Over = (share) =>
          Math.max(band === 0 ? hz(share) : 0, stands(share).hz * scale * (1 + 0.04 * stirs(share)))
        const part = bandPass(x.slice(), span, where, 5 + 3 * band)
        const sign = band % 2 === 0 ? 1 : -1
        leveled(part, (share) => {
          const { hz: own, level } = stands(share)
          // What the cords send up falls with every octave, and the levels of a vowel are those that come out.
          return sign * level * (own / lowest(share)) ** FALLS
        })
        lay(spoken, part, 0)
        await breathe()
      }
      const rough = roughness(0.5)
      atStrength(spoken, SPOKEN)
      return rough > 0 ? soften(spoken, 1 + 1.5 * rough) : spoken

      function standing(share: number, band: number): Band {
        const along = talk ? talk.mouth(share) : Math.min(1, Math.max(0, share))
        const last = said.length - 1
        const place = along * (round ? said.length : last)
        const before = Math.min(last, Math.floor(place))
        const after = round ? (before + 1) % said.length : Math.min(last, before + 1)
        return bandOf(said[before], said[after], place - before, band)
      }
    }
  },
})

/** How much hiss there is of all that a few of a crowd say. */
function hissing(plans: readonly Chatter[], share: number): number {
  let most = 0
  for (const { hiss } of plans) most = Math.max(most, hiss(share))
  return most
}
