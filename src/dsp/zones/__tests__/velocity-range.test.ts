// How much louder a hard note is than a soft one, by what the file of an
// instrument says of it: from a velocity of 33, which is pp, to one of 112,
// which is ff.

import { describe, expect, it } from 'vitest'

import { parseDspreset } from '../dspreset'
import { parseSfz } from '../sfz'

const dB = (soft: number, hard: number): number => 20 * Math.log10(hard / soft)

describe('how much harder is louder in an .sfz file', () => {
  const rangeOf = (text: string): number | undefined => parseSfz(text).rangeDb

  it('goes by the square of the velocity where the file says nothing of it', () => {
    expect(rangeOf('<region> sample=a.wav')).toBeCloseTo(dB(33 ** 2, 112 ** 2), 2)
  })

  it('is less where the level goes by the velocity only in part, and the other way round under nothing', () => {
    const tracked = (track: number) => rangeOf(`<region> amp_veltrack=${track} sample=a.wav`)
    expect(tracked(100)).toBeCloseTo(21.23, 2)
    // Half of it: from 0.5 + 0.5 * 0.0675 of full to 0.5 + 0.5 * 0.7777.
    expect(tracked(50)).toBeCloseTo(4.43, 2)
    expect(tracked(0)).toBe(0)
    expect(tracked(-100)).toBeCloseTo(dB(1 - (33 / 127) ** 2, 1 - (112 / 127) ** 2), 2)
  })

  it('goes by the curve that the file draws, straight from each of its points to the next', () => {
    // At 33 it is half of the way and a little from 0.4 to 1, and at 112 it is at 1.
    const drawn = 'amp_velcurve_1=0.4 amp_velcurve_64=1'
    expect(rangeOf(`<region> ${drawn} sample=a.wav`)).toBeCloseTo(dB(0.4 + (0.6 * 32) / 63, 1), 2)
    expect(rangeOf(`<region> ${drawn} amp_veltrack=0 sample=a.wav`)).toBe(0)
  })

  it('is a number too where a soft note is silent', () => {
    // It goes straight from nothing at 40 to all of it at 127.
    const silent = rangeOf('<region> amp_velcurve_40=0 sample=a.wav')
    expect(silent).toBeCloseTo(dB(1e-5, (112 - 40) / (127 - 40)), 2)
  })

  it('is what most of its regions have, as they inherit it, and nothing of those that do not play', () => {
    const file = [
      '<global> amp_veltrack=0',
      '<group> key=61 <region> sample=c.wav',
      '<group> key=60 amp_veltrack=50 <region> sample=a.wav <region> sample=b.wav',
      '<group> key=62 trigger=release <region> sample=d.wav <region> sample=e.wav <region> sample=f.wav',
    ]
    expect(rangeOf(file.join('\n'))).toBeCloseTo(4.43, 2)
  })

  it('is from the layer of the one stroke to that of the other', () => {
    // Each layer is at its full level at the top of its own velocities.
    const file = [
      '<region> sample=soft.wav hivel=63 amp_velcurve_0=0 amp_velcurve_63=0.5',
      '<region> sample=hard.wav lovel=64 amp_velcurve_64=0.5 amp_velcurve_112=0.9',
    ]
    expect(rangeOf(file.join('\n'))).toBeCloseTo(dB((0.5 * 33) / 63, 0.9), 2)
    // One that has nothing for the soft stroke says of it what its other notes have.
    expect(rangeOf('<region> sample=hard.wav lovel=64')).toBeCloseTo(21.23, 2)
  })

  it('is told beside the map, which has no place for it', () => {
    const { unsupported, warnings } = parseSfz(
      '<region> sample=a.wav amp_veltrack=50 amp_velcurve_1=0.4 <region> sample=b.wav amp_veltrack=',
    )
    expect(unsupported).toEqual([
      { name: 'amp_veltrack', count: 2 },
      { name: 'amp_velcurve_1', count: 1 },
    ])
    expect(warnings).toEqual([])
    // Without a number it says nothing.
    expect(rangeOf('<region> sample=b.wav amp_veltrack=')).toBeCloseTo(21.23, 2)
  })

  it('is not there where nothing plays', () => {
    expect(rangeOf('<region> amp_veltrack=50')).toBeUndefined()
  })
})

describe('how much harder is louder in a .dspreset file', () => {
  const rangeOf = (groups: string): number | undefined =>
    parseDspreset(`<DecentSampler>${groups}</DecentSampler>`).rangeDb

  it('is as much louder as the velocity is higher, or a share of that', () => {
    const tracked = (attribute: string) =>
      rangeOf(`<groups><group><sample path="a.wav" ${attribute}/></group></groups>`)
    expect(tracked('')).toBeCloseTo(dB(33, 112), 2)
    expect(tracked('ampVelTrack="1"')).toBeCloseTo(dB(33, 112), 2)
    expect(tracked('ampVelTrack="0.5"')).toBeCloseTo(dB(127 + 33, 127 + 112), 2)
    expect(tracked('ampVelTrack="0"')).toBe(0)
    // There is no more than all of it, and no less than nothing.
    expect(tracked('ampVelTrack="2"')).toBeCloseTo(dB(33, 112), 2)
    expect(tracked('ampVelTrack="-1"')).toBe(0)
    // What is no number says nothing.
    expect(tracked('ampVelTrack="much"')).toBeCloseTo(dB(33, 112), 2)
  })

  it('is said of a sample, of its group or of all of them, and most of them have it', () => {
    const sample = '<sample path="a.wav"/>'
    expect(rangeOf(`<groups ampVelTrack="0"><group>${sample}</group></groups>`)).toBe(0)
    const both = `<group ampVelTrack="0.5">${sample}${sample}</group><group>${sample}</group>`
    expect(rangeOf(`<groups ampVelTrack="0">${both}</groups>`)).toBeCloseTo(
      dB(127 + 33, 127 + 112),
      2,
    )
  })

  it('is told beside the map, which has no place for it', () => {
    const { unsupported } = parseDspreset(
      '<DecentSampler><groups><group ampVelTrack="0.5"><sample path="a.wav"/></group></groups></DecentSampler>',
    )
    expect(unsupported).toEqual([{ name: 'group@ampVelTrack', count: 1 }])
  })

  it('is not there where nothing plays', () => {
    expect(rangeOf('<groups></groups>')).toBeUndefined()
  })
})
