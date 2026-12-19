// Where the held notes of an instrument go round, as its file has it: written so
// that every reader of the format goes round there, and read back as it was
// written. A file that was made before notes went round says nothing of it, and
// is written and read as it always was.

import { describe, expect, it } from 'vitest'

import { parseSfz } from '../../../dsp/zones/sfz'
import { type Loop, type OwnInstrument, spread } from '../own'
import { isOwnMark, ownFile, readOwnFile } from '../own-file'

const [LOW, MIDDLE, HIGH] = ['a', 'b', 'c'].map((sign) => `lib:${sign.repeat(12)}`)
const ROUND: Loop = { start: 40_000, end: 180_000, fadeSec: 0.5 }

const flute = (
  over: Partial<OwnInstrument> = {},
  loops: readonly (Loop | false | undefined)[] = [],
) => ({
  keys: spread(
    [LOW, MIDDLE, HIGH].map((sound, i) => ({
      key: 60 + 5 * i,
      takes: [
        {
          ...{ sound, name: ['low', 'middle', 'high'][i], from: 441 },
          ...(loops[i] !== undefined && { loop: loops[i] }),
        },
      ],
    })),
  ),
  ...{ stops: {}, right: [], weak: [], ...over },
})

/** What the reader of the format makes of it: where each of its zones goes round. */
const loopsIn = (text: string) => parseSfz(text).map.zones.map(({ loop }) => loop)

describe('the file of an instrument whose notes go round', () => {
  const instrument = flute({}, [ROUND, false])
  const text = ownFile('evening flute', instrument)

  it('says of each recording where it goes round, by the last frame that sounds', () => {
    expect(text).toContain(
      ` sample=${LOW} offset=441 loop_mode=loop_continuous loop_start=40000 loop_end=179999 loop_crossfade=0.5 // low\n`,
    )
    const { warnings, unsupported } = parseSfz(text)
    expect(loopsIn(text)[0]).toMatchObject({ start: 40_000, end: 180_000, crossfadeSec: 0.5 })
    expect(warnings).toEqual([])
    expect(unsupported.map(({ name }) => name).filter((name) => !isOwnMark(name))).toEqual([])
  })

  it('says of one that is asked not to that it does not, and nothing of one that found no place to', () => {
    expect(text).toContain(` sample=${MIDDLE} offset=441 loop_mode=no_loop // middle\n`)
    expect(text).toContain(` sample=${HIGH} offset=441 // high\n`)
  })

  it('comes back as it was written', () => {
    expect(readOwnFile(text)).toEqual(instrument)
    expect(ownFile('evening flute', readOwnFile(text) ?? instrument)).toBe(text)
  })

  it('is read as it is played where a person wrote another mode in it', () => {
    const changed = (mode: string) => text.replace('loop_mode=loop_continuous ', mode)
    const readIn = (mode: string) => readOwnFile(changed(mode))?.keys[0].takes[0].loop
    expect(readIn('loop_mode=loop_sustain ')).toEqual(ROUND)
    expect(readIn('loop_mode=one_shot ')).toBe(false)
    expect(readIn('')).toBeUndefined()
    for (const mode of ['loop_mode=one_shot ', ''])
      expect(loopsIn(changed(mode))[0]).toBeUndefined()
  })

  it('has it said at its top where none of them is to', () => {
    const none = flute({ loop: false })
    const written = ownFile('evening flute', none)
    expect(written).toContain('\n<global> loop_mode=no_loop pitch_keytrack=100\n')
    expect(written.match(/loop/g)).toHaveLength(2)
    expect(readOwnFile(written)).toEqual(none)
  })

  it('is as somebody has changed it', () => {
    const changed = text
      .replace('loop_start=40000 loop_end=179999', 'loop_start=50000 loop_end=99999')
      .replace(' loop_crossfade=0.5', '')
      .replace(
        `sample=${HIGH}`,
        `sample=${HIGH} loop_mode=loop_continuous loop_start=700 loop_end=88199`,
      )
    const loops = readOwnFile(changed)?.keys.map(({ takes }) => takes[0].loop)
    expect(loops).toEqual([
      { start: 50_000, end: 100_000, fadeSec: 0 },
      false,
      { start: 700, end: 88_200, fadeSec: 0 },
    ])
  })
})

describe('the file of an instrument that was made before', () => {
  it('says nothing of it, as it did', () => {
    const before = flute()
    const text = ownFile('evening flute', before)
    expect(text).toContain('\n<global> pitch_keytrack=100\n')
    expect(text).not.toContain('loop')
    expect(readOwnFile(text)).toEqual(before)
  })

  it('has a kit whose drums are played to their end, and says it once', () => {
    const [{ takes }] = flute().keys
    const kit: OwnInstrument = {
      ...flute(),
      keys: [{ key: 36, low: 36, high: 36, drum: 'kick', takes }],
    }
    const text = ownFile('attic machine', kit)
    expect(text.match(/loop/g)).toHaveLength(2)
    expect(readOwnFile(text)).toEqual(kit)
  })
})
