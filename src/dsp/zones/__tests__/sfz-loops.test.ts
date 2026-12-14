// Where a held sound repeats, when the instrument leaves that to the sound's own
// file. The reader of the text has no sounds, so whoever calls it says.

import { describe, expect, it } from 'vitest'

import { parseSfz } from '../sfz'

/** What the files of some sounds say of themselves: the first frame of their loop and one past its last. */
const LOOPS: Readonly<Record<string, { start: number; end: number }>> = {
  'Held/viola_c3.wav': { start: 12_000, end: 96_000 },
  'Held/viola_g3.wav': { start: 9000, end: 88_200 },
}
const loop = (sample: string) => LOOPS[sample]

describe("a sound's own loop", () => {
  const held = (global: string): string =>
    [
      '<control> default_path=Held\\',
      `<global> ampeg_attack=0.1 ampeg_release=0.6 ${global}`,
      '<group> lovel=0 hivel=127',
      '<region> sample=viola_c3.wav lokey=36 hikey=51 pitch_keycenter=48',
      '<region> sample=viola_g3.wav lokey=52 hikey=72 pitch_keycenter=55',
      '<region> sample=plucked.wav lokey=73 hikey=84 pitch_keycenter=76',
    ].join('\n')
  const loops = (global: string) =>
    parseSfz(held(global), { loop }).map.zones.map((zone) => zone.loop)

  it('is played where the instrument has no word of one', () => {
    expect(loops('')).toEqual([
      { start: 12_000, end: 96_000 },
      { start: 9000, end: 88_200 },
      undefined,
    ])
    expect(loops('loop_crossfade=0.05')[0]).toEqual({
      start: 12_000,
      end: 96_000,
      crossfadeSec: 0.05,
    })
  })

  it('is played where the instrument asks for one and gives no points', () => {
    expect(loops('loop_mode=loop_continuous')).toEqual([
      { start: 12_000, end: 96_000 },
      { start: 9000, end: 88_200 },
      // A sound that has none repeats whole, and nobody need be told: it was looked for.
      {},
    ])
    expect(parseSfz(held('loop_mode=loop_continuous'), { loop }).warnings).toEqual([])
    expect(loops('loop_mode=loop_sustain')[1]).toEqual({
      start: 9000,
      end: 88_200,
      mode: 'sustain',
    })
  })

  it('gives the points that the instrument leaves out, and no others', () => {
    expect(loops('loop_start=20000')[0]).toEqual({ start: 20_000, end: 96_000 })
    // The last frame is named in the file, and one past it in the map.
    expect(loops('loop_mode=loop_continuous loop_end=49999')[0]).toEqual({
      start: 12_000,
      end: 50_000,
    })
    expect(loops('loop_mode=loop_continuous loop_start=0 loop_end=49999')[0]).toEqual({
      end: 50_000,
    })
  })

  it('is not played where the instrument says so', () => {
    for (const mode of ['no_loop', 'one_shot']) {
      expect(loops(`loop_mode=${mode}`)).toEqual([undefined, undefined, undefined])
    }
  })

  it('is not known to a caller who does not say, and then nothing changes', () => {
    const silent = parseSfz(held(''))
    expect(silent.map.zones.map((zone) => zone.loop)).toEqual([undefined, undefined, undefined])
    expect(silent.warnings).toEqual([])
    const asked = parseSfz(held('loop_mode=loop_continuous'))
    expect(asked.map.zones.map((zone) => zone.loop)).toEqual([{}, {}, {}])
    expect(asked.warnings).toHaveLength(3)
  })
})
