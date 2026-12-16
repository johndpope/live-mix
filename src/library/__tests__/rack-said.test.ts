// What is said of a rack or a preset of Live: what it is when nothing is
// recorded in it, and what it asks for that is not played.

import { describe, expect, it } from 'vitest'

import { parseRack } from '../formats/rack'
import { liveFile, other, part, rack, sampler, simple } from './fixtures/rack-writer'

/**
 * A plug-in of another maker, as it stands in a chain among the presets of
 * devices: it has no device in it, and goes by a name of its own.
 */
const plugIn = (kind = 'AuPreset', isOn = true): string =>
  `<${kind}>${[
    `<OverwriteProtectionNumber Value="2561" /><IsOn Value="${isOn}" /><Buffer>00FF</Buffer>`,
    '<ParameterSettings><PluginParameterSettings Id="0"><Index Value="0" /></PluginParameterSettings></ParameterSettings>',
    '<Name Value="Great Organ" /><Manufacturer Value="1180644975" /><Type Value="1635085685" />',
  ].join('\n')}</${kind}>`

/** A file with something more at the end of its first chain. */
const withLast = (inside: string, preset: string): string =>
  liveFile(inside.replace('</DevicePresets>', `${preset}</DevicePresets>`))

describe('a rack or a preset with nothing recorded in it', () => {
  it.each([
    ['a preset of a synthesizer', other('Operator')],
    ['a preset of a synthesizer', other('InstrumentVector')],
    ['a preset of a filter', other('AutoFilter')],
    ['a sampler with no sample in it', sampler({ parts: [] })],
    ['a sampler with no sample in it', sampler({ isSimple: true, parts: [{}] })],
    ['an empty rack', rack({})],
    ['an empty rack', rack({ kind: 'DrumGroupDevice', chains: [{ pad: [92, 60] }] })],
    ['a rack with a synthesizer in it', rack({ chains: [{ devices: [other('Operator')] }] })],
    ['a rack with no recordings in it', rack({ chains: [{ devices: [other('Reverb')] }] })],
    [
      'a rack of effects',
      rack({ kind: 'AudioEffectGroupDevice', chains: [{ devices: [other('Reverb')] }] }),
    ],
  ])('is %s', (what, inside) => {
    const { without, warnings, map } = parseRack(liveFile(inside))
    expect({ without, warnings, zones: map.zones }).toEqual({
      without: what,
      warnings: [],
      zones: [],
    })
  })

  it.each([
    ['a rack with a plug-in in it', ['AuPreset']],
    ['a rack with a plug-in in it', ['AuPreset', 'AuPreset', 'AuPreset']],
    ['a rack with a plug-in in it', ['VstPreset']],
    ['a rack with a plug-in in it', ['Vst3Preset']],
    ['a rack with a plug-in in it', ['SomePluginPreset']],
    // What nobody here knows is something, and no plug-in by its name.
    ['a rack with no recordings in it', ['AudioPreset']],
    ['a rack with no recordings in it', ['SomePreset']],
  ])('is %s where what stands in a chain is called %j', (what, kinds) => {
    for (const isOn of [true, false]) {
      const presets = kinds.map((kind) => plugIn(kind, isOn)).join('\n')
      const { without, warnings } = parseRack(withLast(rack({ chains: [{}] }), presets))
      expect({ without, warnings }).toEqual({ without: what, warnings: [] })
    }
  })

  it.each([
    '<AbletonDevicePreset><Device /></AbletonDevicePreset>',
    '<GroupDevicePreset><BranchPresets /></GroupDevicePreset>',
  ])('is still empty where a preset has lost its device: %s', (broken) => {
    expect(parseRack(withLast(rack({ chains: [{}] }), broken)).without).toBe('an empty rack')
  })

  it('has a synthesizer named before a plug-in, and a plug-in before an effect', () => {
    const besides = (device: string) =>
      parseRack(withLast(rack({ chains: [{ devices: [device] }] }), plugIn())).without
    expect(besides(other('Operator'))).toBe('a rack with a synthesizer in it')
    expect(besides(other('Reverb'))).toBe('a rack with a plug-in in it')
    expect(parseRack(liveFile(plugIn())).without).toBe('a preset of a plug-in')
  })

  it.each([
    ['a compressor', ['Compressor2', 'GlueCompressor', 'MultibandDynamics']],
    ['an equaliser', ['Eq8', 'ChannelEq', 'FilterEQ3']],
    ['a delay', ['CrossDelay', 'Delay', 'Echo', 'FilterDelay', 'GrainDelay']],
    ['a reverb', ['Hybrid', 'Reverb']],
    ['a gain', ['StereoGain']],
    ['a distortion', ['Overdrive', 'Redux', 'Saturator', 'Tube', 'Vinyl']],
    ['a panner', ['AutoPan']],
    ['a device made in Max', ['MxDeviceMidiEffect', 'MxDeviceAudioEffect', 'MxDeviceInstrument']],
    // Of any other all that is known is the name that a file has for it.
    ['Beat Repeat', ['BeatRepeat']],
    ['Some EQ12 Device', ['SomeEQ12Device']],
  ])('is a preset of %s by what a file calls that', (what, names) => {
    for (const name of names) {
      expect(parseRack(liveFile(other(name))).without, name).toBe(`a preset of ${what}`)
    }
  })

  it('is told from one in which all that plays is turned off', () => {
    const { without, warnings } = parseRack(
      liveFile(rack({ chains: [{ speaker: false, devices: [simple('A')] }] })),
    )
    expect(without).toBeUndefined()
    expect(warnings).toEqual([
      'Nothing that is recorded in it plays: all of it is turned off, or neither a key nor its selector leads to it.',
    ])
  })

  it('is told from one whose samples are in a device that nobody here knows', () => {
    const text = liveFile(
      rack({ kind: 'DrumGroupDevice', chains: [{ pad: [92, 60], devices: [other('DrumCell')] }] }),
    )
    const { without, warnings } = parseRack(text)
    expect(without).toBeUndefined()
    expect(warnings).toEqual([
      'It plays its samples with Drum Sampler, and how the files of that are built is not known here.',
    ])
  })

  it.each(['<Garden><Tree/></Garden>', '<Ableton/>', 'Dear friend', ''])(
    'is told from what another program wrote: %j',
    (text) => {
      const { without, warnings } = parseRack(text)
      expect(without).toBeUndefined()
      expect(warnings).toEqual(['This is not a rack or a preset of Live, whatever its name says.'])
    },
  )
})

describe('what a rack asks for that is not played', () => {
  it('is said with what is heard the most first', () => {
    const everything = sampler({
      parts: [
        part('A', {
          isWarped: true,
          pan: 0.4,
          fades: { KeyRange: [10, 110] },
          loop: [2, 1000, 20000],
        }),
        part('B', { loop: [1, 30000, 50000] }),
        part('C', { loop: [3, 0, 40000], scale: 200 }),
      ],
      ...{ reverse: true, sustain: 0.2, cut: { start: 0.1 }, spread: 30, glide: 1 },
      switchedOn: ['Filter', 'Shaper', 'PitchEnvelope', 'SubOsc', 'Lfo', 'AuxLfos.1'],
      led: { 'VelDst.0': [40, 3] },
    })
    const devices = [everything, other('AutoFilter'), other('Reverb'), other('Echo', false)]
    const { unsupported } = parseRack(liveFile(rack({ chains: [{ devices }] })))
    expect(unsupported.map(({ name }) => name)).toEqual([
      'sounds played backwards',
      'sounds stretched to the tempo',
      'a start, a length or a loop that is set on the device',
      'a pitch that moves by more than a semitone for each key',
      'effects (a filter, a reverb)',
      'filters',
      'sounds that fall while a key is held',
      'a pitch that bends',
      'an oscillator beside the samples',
      'distortion',
      'notes doubled to both sides (Spread)',
      'notes that glide into each other',
      'loops that go there and back',
      'loops of another kind',
      'loops that lie outside of what is played',
      'fades from one sample to the next',
      'a place to the left or the right',
      'movement by an LFO or an envelope',
      'movement by the key or the velocity',
    ])
  })

  it.each<[string, Parameters<typeof sampler>[0]]>([
    ['a start, a length or a loop that is set on the device', { cut: { start: 0.25 } }],
    ['a start, a length or a loop that is set on the device', { cut: { length: 0.5 } }],
    ['a start, a length or a loop that is set on the device', { cut: { loops: true } }],
    ['fades from one sample to the next', { parts: [part('A', { fades: { KeyRange: [0, 99] } })] }],
    [
      'fades from one sample to the next',
      { parts: [part('A', { fades: { VelocityRange: [9, 127] } })] },
    ],
    [
      'fades from one sample to the next',
      { parts: [part('A', { fades: { SelectorRange: [0, 99] } })] },
    ],
    ['a place to the left or the right', { parts: [part('A', { pan: -0.2 })] }],
    ['a place to the left or the right', { pan: 0.2 }],
    ['a place to the left or the right', { scatter: 0.5 }],
    ['notes doubled to both sides (Spread)', { spread: 12 }],
    ['notes that glide into each other', { glide: 2 }],
    ['movement by an LFO or an envelope', { switchedOn: ['Lfo'] }],
    ['movement by an LFO or an envelope', { switchedOn: ['AuxLfos.0'] }],
    ['movement by an LFO or an envelope', { switchedOn: ['AuxLfos.1'] }],
    ['movement by an LFO or an envelope', { switchedOn: ['AuxEnv'] }],
    ['movement by the key or the velocity', { led: { 'KeyDst.0': [-20, 3] } }],
    ['movement by the key or the velocity', { led: { 'VelDst.1': [40, 12] } }],
  ])('is %s, wherever that stands', (what, its) => {
    const text = liveFile(sampler({ parts: [part('A')], ...its }))
    expect(parseRack(text).unsupported).toEqual([{ name: what, count: 1 }])
  })

  it('is a place to the left or the right where a chain around it has one', () => {
    const inner = rack({ chains: [{ devices: [simple('A')] }] })
    const text = liveFile(
      rack({ chains: [{ pan: -0.3, devices: [inner] }, { devices: [simple('B')] }] }),
    )
    expect(parseRack(text).unsupported).toEqual([
      { name: 'a place to the left or the right', count: 1 },
    ])
  })

  it('is nothing where a key or a velocity is led nowhere, or only as the key is let go', () => {
    const led = { 'KeyDst.0': [0, 3], 'VelDst.0': [40, 0], 'RelVelDst.0': [40, 3] } as const
    expect(parseRack(liveFile(sampler({ parts: [part('A')], led }))).unsupported).toEqual([])
  })

  it('is nothing where a device has a start and a loop of its own that do not count', () => {
    const cut = { start: 0.25, length: 0.5, loops: true, counts: false }
    expect(parseRack(liveFile(sampler({ parts: [part('A')], cut }))).unsupported).toEqual([])
  })

  it('has the effects of the racks around it, and not those of chains that do not play', () => {
    const effects = (...names: string[]) =>
      rack({
        kind: 'AudioEffectGroupDevice',
        chains: [{ devices: [...names.map((name) => other(name)), other('Phaser', false)] }],
      })
    const off = rack({
      ...{ kind: 'AudioEffectGroupDevice', on: false },
      chains: [{ devices: [other('Flanger')] }],
    })
    const text = liveFile(
      rack({
        chains: [
          {
            devices: [
              rack({ chains: [{ devices: [simple('A'), other('Chorus')] }] }),
              effects('Delay', 'Vinyl'),
              off,
            ],
          },
          { speaker: false, devices: [simple('B'), other('Gate')] },
        ],
      }),
    )
    expect(parseRack(text).unsupported).toEqual([
      { name: 'effects (a chorus, a delay, a distortion)', count: 1 },
    ])
  })

  it('names two effects of one kind once', () => {
    const devices = ['Compressor2', 'GlueCompressor', 'Eq8'].map((name) => other(name))
    const text = liveFile(rack({ chains: [{ devices: [simple('A'), ...devices] }] }))
    expect(parseRack(text).unsupported).toEqual([
      { name: 'effects (a compressor, an equaliser)', count: 1 },
    ])
  })

  it('has a plug-in that the samples go through, where that is on', () => {
    const through = (isOn: boolean) =>
      parseRack(withLast(rack({ chains: [{ devices: [simple('A')] }] }), plugIn('AuPreset', isOn)))
        .unsupported
    expect(through(true)).toEqual([{ name: 'effects (a plug-in)', count: 1 }])
    expect(through(false)).toEqual([])
  })

  it('is a chain that only a plug-in plays, beside those that are played', () => {
    const chains = [{ name: 'Organ' }, { devices: [simple('A')] }]
    const { map, warnings } = parseRack(withLast(rack({ chains }), plugIn()))
    expect(map.zones.map(({ name }) => name)).toEqual(['A'])
    expect(warnings).toEqual([
      '1 of its chains plays with devices that are not read here, and was left out: a plug-in.',
    ])
  })

  it('plays a loop that goes there and back forwards, with a fade at its end', () => {
    const loop = (...its: readonly [number, number, number, number?]) =>
      parseRack(liveFile(sampler({ parts: [part('A', { loop: its })] }))).map.zones[0].loop
    expect(loop(2, 10000, 30000, 600)).toEqual({ start: 10000, end: 30001, crossfade: 600 })
    expect(loop(2, 10000, 30000)).toEqual({ start: 10000, end: 30001, crossfadeSec: 0.02 })
    expect(loop(1, 10000, 30000)).toEqual({ start: 10000, end: 30001 })
    // All of it, whichever way its end is counted.
    expect(loop(1, 0, 44099)).toEqual({ start: 0, end: 44100 })
    expect(loop(1, 0, 44100)).toEqual({ start: 0, end: 44100 })
    expect(loop(0, 10000, 30000)).toBeUndefined()
    const late = part('A', { loop: [1, 10000, 30000], frames: [10001, 44099] })
    expect(parseRack(liveFile(sampler({ parts: [late] }))).map.zones[0].loop).toBeUndefined()
  })

  it('says of a sample that is not held as the others are that nobody knows how it is', () => {
    const ways = (...all: readonly number[]) =>
      parseRack(
        liveFile(
          rack({
            chains: all.map((way, i) => ({
              devices: [
                sampler({ way, release: way === 0 ? 300 : 4000, parts: [part(`Drum ${i}`)] }),
              ],
            })),
          }),
        ),
      )
    const { hints, warnings } = ways(1, 0)
    expect(hints.releaseSec).toBe(0.3)
    expect(warnings).toEqual([
      '1 of its samples is played in a way of its own, such as once or in slices. Which that is was not known here, so it plays as the others do.',
    ])
    expect(ways(1, 2, 0).warnings).toEqual([
      '2 of its samples are played in a way of their own, such as once or in slices. Which that is was not known here, so they play as the others do.',
    ])
  })
})
