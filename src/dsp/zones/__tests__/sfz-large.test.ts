// Large instruments, and files made to take for ever. A library reads every
// file of a folder, and some of those were written by strangers: a short one may
// not hold up the rest. What is too much is left unread, and said.

import { describe, expect, it } from 'vitest'

import { parseSfz } from '../sfz'

describe('a large instrument', () => {
  it('is read whole: twenty thousand regions under a hundred opcodes', () => {
    const filters = Array.from({ length: 80 }, (_, i) => `eq${i}_gain=1`).join(' ')
    const lines = [
      '<control> set_cc7=127',
      `<global> sw_lokey=0 sw_hikey=9 sw_default=3 amplitude_oncc7=100 ${filters}`,
    ]
    for (let way = 0; way < 10; way += 1) {
      lines.push(`<master> sw_last=${way} sw_label=way ${way}`)
      for (let layer = 0; layer < 5; layer += 1) {
        const low = 25 * layer
        lines.push(
          `<group> xfin_lovel=${low} xfin_hivel=${low + 5} xfout_lovel=${low + 25} xfout_hivel=${low + 30} hicc64=63`,
        )
        for (let i = 0; i < 400; i += 1) {
          const take = i % 4
          lines.push(
            `<region> sample=${way}/${layer}/${i}.wav key=${20 + Math.floor(i / 4)} lorand=${take / 4} hirand=${(take + 1) / 4}`,
          )
        }
      }
    }
    const { map, unsupported, warnings } = parseSfz(lines.join('\n'))
    expect(map.zones).toHaveLength(2000)
    expect(new Set(map.zones.map(({ roundRobin: robin }) => robin?.group)).size).toBe(500)
    expect(unsupported).toHaveLength(80)
    expect(unsupported[0]).toEqual({ name: 'eq0_gain', count: 20_000 })
    expect(warnings).toHaveLength(1)
  })

  it('is read whole where names stand for much of each of its regions', () => {
    const played =
      'ampeg_attack=0.002 ampeg_decay=0.4 ampeg_sustain=80 ampeg_release=0.35 volume=-3 tune=2'
    const { map, warnings } = parseSfz(
      [
        `#define $PLAYED ${played}`,
        ...Array.from({ length: 40_000 }, (_, i) => `<region> sample=${i}.wav $PLAYED`),
      ].join('\n'),
    )
    expect(map.zones).toHaveLength(40_000)
    expect(map.zones.at(-1)).toMatchObject({ sample: '39999.wav', gainDb: -3, tuneCents: 2 })
    expect(warnings).toEqual([])
  })
})

describe('a file that is made to take for ever', () => {
  it('is read in a moment where every region is handed a path that no system takes', () => {
    const { map, warnings } = parseSfz(
      [
        `<control> default_path=${'a'.repeat(100_000)}/`,
        ...Array.from({ length: 1000 }, (_, i) => `<region> sample=${i}.wav`),
        '<control> default_path=near/',
        '<region> sample=b.wav',
      ].join('\n'),
    )
    expect(map.zones.map(({ sample }) => sample)).toEqual(['near/b.wav'])
    expect(warnings).toEqual([
      '1000 region(s) were left out: the path of their sample is longer than 4096 signs, and no system takes one.',
    ])
  })

  it('is read in a moment where another end of a line stands in what a name stands for', () => {
    const { map, unsupported, warnings } = parseSfz(
      `#define $A${' '.repeat(100_000)}a\u2028b.wav\n<region> sample=$A`,
    )
    expect(map.zones.map(({ sample }) => sample)).toEqual(['a\u2028b.wav'])
    expect([...unsupported, ...warnings]).toEqual([])
  })

  it('has little of a long value repeated for each region that it is handed down to', () => {
    const under = (global: string) => parseSfz(`<global> ${global}\n${'<region>\n'.repeat(2000)}`)
    const long = 'x'.repeat(4000)
    const short = 'x'.repeat(80)
    const { warnings } = under(`sample=a.wav loop_mode=${long} off_by=1 off_mode=${long}`)
    expect(warnings).toHaveLength(4000)
    expect([...new Set(warnings)]).toEqual([
      `off_mode=${short} is not a way to end a sound`,
      `loop_mode=${short} is not a loop mode`,
    ])
    for (const group of ['', ' group=1']) {
      const name = `sample=*${short.slice(1)}`
      expect(under(`sample=*${long}${group}`).unsupported).toEqual([{ name, count: 2000 }])
    }
  })

  it('is read as far as there is room for what every region inherits', () => {
    const inherited = Array.from({ length: 30_000 }, (_, i) => `a${i}=1`).join('\n')
    const { map, warnings } = parseSfz(
      `<global> sample=a.wav\n${inherited}\n${'<region>\n'.repeat(60_000)}`,
    )
    expect(map.zones.length).toBeGreaterThan(0)
    expect(map.zones.length).toBeLessThan(60_000)
    expect(warnings).toEqual([expect.stringMatching(/^Only the first \d+ regions .*\.$/)])
  })

  it('is read in a moment where every region goes through a long curve many times', () => {
    const points = Array.from({ length: 1000 }, (_, i) => `v${String(i).padStart(3, '0')}=0.5`)
    const driven = Array.from(
      { length: 500 },
      (_, i) => `volume_oncc${i + 200}=1 volume_curvecc${i + 200}=9`,
    )
    const { map } = parseSfz(
      [
        `<curve> curve_index=9 ${points.join(' ')}`,
        `<global> sample=a.wav ${driven.join(' ')}`,
        ...Array.from({ length: 2000 }, () => '<region>'),
      ].join('\n'),
    )
    expect(map.zones).toHaveLength(2000)
    // Each of them is at 0, where the curve is halfway up.
    expect(map.zones[0].gainDb).toBeCloseTo(250, 6)
  })

  it('is read in a moment where it nests every take in the one before it', () => {
    const takes = Array.from(
      { length: 20_000 },
      (_, i) => `<region> sample=${i}.wav key=60 lorand=${i / 40_000} hirand=${1 - i / 40_000}`,
    )
    const fades = Array.from(
      { length: 20_000 },
      (_, i) =>
        `<region> sample=${i}.wav xfin_lovel=${i % 60} xfin_hivel=${64 + (i % 61)} xfout_lokey=${i % 59}`,
    )
    expect(parseSfz(takes.join('\n')).map.zones).toHaveLength(20_000)
    expect(parseSfz(fades.join('\n')).map.zones.length).toBeGreaterThan(0)
  })

  it('is read in a moment where it has a region for every velocity, under chance on all keys', () => {
    const regions = Array.from(
      { length: 60_000 },
      (_, i) => `<region> lovel=${i % 128} hivel=${i % 128}`,
    )
    const { map } = parseSfz(`<global> sample=a.wav lorand=0.5\n${regions.join('\n')}`)
    expect(map.zones).toHaveLength(60_000)
  })

  it('is read in a moment where it says much that is no opcode, and then names too much', () => {
    const { map, warnings } = parseSfz(
      [
        '<region> sample=a.wav',
        ...Array.from({ length: 200_000 }, () => 'a'),
        ...Array.from({ length: 80_000 }, (_, i) => `#define $X${i} 1`),
      ].join('\n'),
    )
    expect(map.zones).toHaveLength(1)
    expect(warnings.filter((said) => said.includes('#define'))).toEqual([
      'only the first 1000 #define names were read',
    ])
  })

  it('is read in a moment where a short name stands for much, and is on every line', () => {
    const { map, warnings } = parseSfz(
      [
        `#define $a ${'k=1 '.repeat(2400)}`,
        '<region> sample=a.wav',
        ...Array.from({ length: 2000 }, () => '$a'),
        '<region> sample=b.wav',
      ].join('\n'),
    )
    expect(map.zones).toHaveLength(2)
    expect(warnings.filter((said) => said.includes('#define'))).toEqual([
      'the lines with #define names in them were read up to here alone: what those stand for makes the file more than 5000000 signs longer',
    ])
  })
})
