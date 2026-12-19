// The starting recipes of things in a house. Each is held to what every recipe
// has to keep, and to what its own line says where that can be measured.

import { describe, expect, it, vi } from 'vitest'

import { recipeNamed, RECIPES } from '../sound'
import { beat, calls, course, felt, swing, waits } from './sound-course'
import {
  band,
  bankOf,
  brightness,
  type Heard,
  lasting,
  levels,
  loudest,
  made,
  octaves,
  onsets,
  part,
  rendered,
  strongest,
} from './sound-support'

// The longest of these is made in a second, and in many on a machine with much else to do.
vi.setConfig({ testTimeout: 30_000 })

/** When the blow near a moment begins, in seconds: where it first comes to a tenth of its loudest. */
function begins({ mid, rate }: Heard, near: number): number {
  const from = Math.max(0, Math.round((near - 0.01) * rate))
  const blow = mid.subarray(from, from + Math.round(0.03 * rate)).map((x) => Math.abs(x))
  const most = Math.max(...blow)
  return (from + blow.findIndex((x) => x > most / 10)) / rate
}

describe('the starting recipes of things in a house', () => {
  bankOf(
    RECIPES.filter(({ family }) => family === 'objects'),
    13,
  )

  it('have what a film and a game ask for first', () => {
    const asked = [
      ...['door-close', 'door-open', 'door-creak', 'door-knock', 'drawer', 'lock-turn'],
      ...['keys-jingle', 'glass-clink', 'glass-break', 'plate-set-down', 'page-turn'],
      ...['paper-rustle', 'paper-tear', 'box-drop', 'wood-knock', 'metal-clang', 'chain-rattle'],
      ...['switch-flick', 'zipper', 'cork-pop', 'can-open', 'coin-drop', 'dice-roll'],
      ...['bell-small', 'saw', 'hammer-nail', 'iron-hinge'],
    ]
    for (const id of asked) expect(recipeNamed(id)?.family, id).toBe('objects')
  })

  it('have a door whose latch snaps in after the door has met its frame', async () => {
    const door = await made('door-close')
    // The latch is all there is over 4 kHz that comes late.
    const [before, after] = [part(door, 0.025, 0.04), part(door, 0.045, 0.06)]
    expect(band(after, 4000, 11_000)).toBeGreaterThan(band(before, 4000, 11_000) + 6)
    expect(band(before, 60, 400)).toBeGreaterThan(band(before, 4000, 11_000) + 20)
  })

  it('have a coin that bounces sooner and sooner', async () => {
    const waited = waits(onsets(await made('coin-drop'), 4)).slice(0, 4)
    expect(waited).toHaveLength(4)
    // It comes back with 0.8 of its speed, and so after 0.8 of the time.
    for (const [n, wait] of waited.entries()) {
      expect(Math.abs(wait / (0.27 * 0.8 ** n) - 1)).toBeLessThan(0.1)
    }
  })

  it('have a door that is knocked on three times, and a board twice', async () => {
    expect(onsets(await made('door-knock'), 12)).toHaveLength(3)
    expect(onsets(await made('wood-knock'), 12)).toHaveLength(2)
  })

  it('have a hand that knocks a little harder one time than another', async () => {
    const door = await made('door-knock')
    const loud = onsets(door, 12).map((time) => loudest(part(door, time, time + 0.1)))
    const apart = Math.max(...loud) - Math.min(...loud)
    expect(apart).toBeGreaterThan(0.5)
    expect(apart).toBeLessThan(4)
  })

  it('have a door that is as loud as it gets the moment it is struck, and does not swell', async () => {
    for (const variation of [0, 3, 9]) {
      const door = await made('door-knock', variation)
      const at = onsets(door, 12)
      expect(at).toHaveLength(3)
      for (const near of at) {
        const from = begins(door, near)
        const peak = (seconds: number): number =>
          part(door, from, from + seconds).mid.reduce((most, x) => Math.max(most, Math.abs(x)), 0)
        // Its tones add up again a little later, but never to half as much again.
        expect(peak(0.1) / peak(0.004), `variation ${variation}`).toBeLessThan(1.5)
      }
    }
  })

  it('have a ball that comes back lower and sooner each time', async () => {
    const ball = await made('ball-bounce')
    const at = onsets(ball, 9, -30)
    const waited = waits(at)
    expect(waited.length).toBeGreaterThanOrEqual(5)
    for (let n = 1; n < waited.length; n += 1) expect(waited[n]).toBeLessThan(waited[n - 1])
    const high = at.map((time) => band(part(ball, time, time + 0.05), 40, 2000))
    expect(high[6]).toBeLessThan(high[0] - 4)
  })

  it('have blows whose parts sound at one moment, the last of them as the first', async () => {
    for (const id of ['ball-bounce', 'hammer-nail', 'door-knock', 'wood-knock']) {
      const at = onsets(await made(id), 9, -30)
      expect(at.length, id).toBeGreaterThan(1)
      const recipe = recipeNamed(id)?.recipe
      // Each part alone, with no room around it, and when each of its blows begins.
      const [one, two] = await Promise.all(
        Object.entries(recipe?.layers ?? {}).map(async ([name, layer]) => {
          const alone = { ...recipe, space: undefined, layers: { [name]: layer } }
          const sound = await rendered(alone, { sliceMs: 0 })
          return at.map((near) => begins(sound, near))
        }),
      )
      for (const [n, time] of one.entries()) {
        expect(Math.abs(two[n] - time), id).toBeLessThan(0.001)
      }
    }
  })

  it('have a nail that takes four blows and rings higher at each', async () => {
    const nail = await made('hammer-nail')
    const at = onsets(nail, 15)
    expect(at).toHaveLength(4)
    for (const wait of waits(at)) expect(wait).toBeCloseTo(0.35, 1)
    const hz = at.map((time) => strongest(part(nail, time + 0.01, time + 0.15), 900, 2400))
    for (let n = 1; n < hz.length; n += 1) expect(hz[n]).toBeGreaterThan(hz[n - 1])
    // Three times two semitones from the first to the last.
    expect(octaves(hz[3] / hz[0])).toBeCloseTo(0.5, 0)
  })

  it('have a saw that goes away and back twice, and sandpaper that goes to and fro', async () => {
    expect(calls(await made('saw'), 10)).toBe(4)
    // Six strokes in 2.4 seconds.
    expect(beat(part(await made('sandpaper'), 0, 2.4), 1, 6)).toBeCloseTo(2.5, 0)
  })

  it('have a lock whose bolt comes last and is the loudest of it', async () => {
    const all = course(await made('lock-turn'), 0.05)
    const top = all.indexOf(Math.max(...all))
    expect(top * 0.05).toBeCloseTo(0.55, 1)
    expect(Math.max(...all.slice(0, 10))).toBeLessThan(all[top] - 6)
  })

  it('have a drawer that slides to its stop, and a chest that answers it lower', async () => {
    const drawer = await made('drawer')
    const all = course(drawer, 0.05)
    const stop = Math.max(...all)
    expect(all.indexOf(stop) * 0.05).toBeCloseTo(0.5, 1)
    // It is heard all the way there, and is nowhere near as loud as where it stops.
    const slide = all.slice(1, 9)
    expect(Math.max(...slide)).toBeLessThan(stop - 8)
    expect(Math.min(...slide)).toBeGreaterThan(stop - 25)
    const [stops, answers] = [part(drawer, 0.47, 0.53), part(drawer, 0.55, 0.61)]
    expect(brightness(answers)).toBeLessThan(brightness(stops) / 1.1)
  })

  it('have a switch that clicks twice within a thirtieth of a second, and no more', async () => {
    const all = levels(await made('switch-flick'))
    expect(all.indexOf(Math.max(...all))).toBe(0)
    expect(all[4]).toBeGreaterThan(all[3] + 4)
    expect(lasting(await made('switch-flick'), 20)).toBeLessThan(0.06)
  })

  it('have paper whose tear grows until the sheet is through', async () => {
    const tear = course(await made('paper-tear'), 0.2)
    expect(tear[0]).toBeLessThan(tear[2] - 3)
    expect(tear[0]).toBeLessThan(tear[4] - 6)
  })

  it('have a zipper whose teeth come faster and faster', async () => {
    const zipper = await made('zipper')
    const hz = (from: number): number => brightness(part(zipper, from, from + 0.06))
    expect(hz(0.22)).toBeGreaterThan(hz(0) * 1.1)
  })

  it('have glass whose pieces go on tinkling after it has broken', async () => {
    const glass = await made('glass-break')
    const after = part(glass, 0.5, 1.2)
    expect(onsets(after, 4, -40).length).toBeGreaterThanOrEqual(3)
    expect(band(after, 2000, 12_000)).toBeGreaterThan(band(after, 20, 2000) + 10)
  })

  it('have a bell that is one clear tone for more than a second', async () => {
    const bell = await made('bell-small')
    expect(octaves(strongest(part(bell, 0.2, 1)) / 2100)).toBeCloseTo(0, 1)
    expect(lasting(bell, 30)).toBeGreaterThan(1)
  })

  it('have a can whose gas comes when the lid has cracked', async () => {
    const can = await made('can-open')
    const all = levels(can)
    const cracks = all.findIndex((level) => level > Math.max(...all) - 6)
    expect(cracks * 0.005).toBeCloseTo(0.14, 1)
    const [before, gas] = [part(can, 0.06, 0.12), part(can, 0.25, 0.31)]
    expect(band(gas, 4000, 12_000)).toBeGreaterThan(band(before, 4000, 12_000) + 10)
  })

  it('have a ship with the sea under her', async () => {
    expect(felt(await made('ship-timbers'))).toBeGreaterThan(-12)
  })

  it('have a ship whose timbers creak and are quiet again', async () => {
    expect(swing(await made('ship-timbers'), 0.2)).toBeGreaterThan(12)
  })
})
