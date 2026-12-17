// The racks and presets of Live: on which keys each sample of one lies, at what
// pitch and how loud, how its notes come and go, and which of them sound at all.

import { describe, expect, it } from 'vitest'

import { parseRack } from '../formats/rack'
import { liveFile, other, part, rack, type RackPart, sampler, simple } from './fixtures/rack-writer'

/** A drum rack of one pad as Live 9 writes it, with a sample that came with a pack. */
const ONE_PAD = `<?xml version="1.0" encoding="UTF-8"?>
<Ableton MajorVersion="4" MinorVersion="9.5_327" Creator="Ableton Live 9.5">
  <GroupDevicePreset>
    <OverwriteProtectionNumber Value="2305" />
    <Device>
      <DrumGroupDevice Id="0">
        <LomId Value="0" />
        <On>
          <LomId Value="0" />
          <Manual Value="true" />
        </On>
      </DrumGroupDevice>
    </Device>
    <BranchPresets>
      <DrumBranchPreset Id="0">
        <Name Value="" />
        <IsSoloed Value="false" />
        <DevicePresets>
          <AbletonDevicePreset Id="0">
            <Device>
              <OriginalSimpler Id="0">
                <On>
                  <Manual Value="true" />
                </On>
                <Player>
                  <MultiSampleMap>
                    <SampleParts>
                      <MultiSamplePart Id="0" HasImportedSlicePoints="false">
                        <Name Value="Tin Roof Snare" />
                        <IsActive Value="true" />
                        <Solo Value="false" />
                        <KeyRange>
                          <Min Value="0" />
                          <Max Value="127" />
                          <CrossfadeMin Value="0" />
                          <CrossfadeMax Value="127" />
                        </KeyRange>
                        <VelocityRange>
                          <Min Value="1" />
                          <Max Value="127" />
                          <CrossfadeMin Value="1" />
                          <CrossfadeMax Value="127" />
                        </VelocityRange>
                        <SelectorRange>
                          <Min Value="0" />
                          <Max Value="127" />
                        </SelectorRange>
                        <RootKey Value="60" />
                        <Detune Value="-7" />
                        <TuneScale Value="100" />
                        <Panorama Value="0" />
                        <Volume Value="1.99526584" />
                        <SampleStart Value="120" />
                        <SampleEnd Value="19999" />
                        <SustainLoop>
                          <Start Value="0" />
                          <End Value="20999" />
                          <Mode Value="0" />
                          <Crossfade Value="0" />
                        </SustainLoop>
                        <SampleRef>
                          <FileRef>
                            <HasRelativePath Value="true" />
                            <RelativePathType Value="5" />
                            <RelativePath>
                              <RelativePathElement Id="0" Dir="Samples" />
                              <RelativePathElement Id="1" Dir="Struck" />
                            </RelativePath>
                            <Name Value="Tin Roof Snare.aif" />
                            <Type Value="2" />
                            <SearchHint>
                              <PathHint>
                                <RelativePathElement Id="0" Dir="Users" />
                                <RelativePathElement Id="1" Dir="somebody" />
                                <RelativePathElement Id="2" Dir="Rain &amp; Tin" />
                                <RelativePathElement Id="3" Dir="Samples" />
                                <RelativePathElement Id="4" Dir="Struck" />
                              </PathHint>
                              <FileSize Value="63126" />
                              <Crc Value="4711" />
                            </SearchHint>
                            <LivePackName Value="Rain &amp; Tin" />
                            <LivePackId Value="" />
                          </FileRef>
                          <DefaultDuration Value="21000" />
                          <DefaultSampleRate Value="44100" />
                        </SampleRef>
                      </MultiSamplePart>
                    </SampleParts>
                  </MultiSampleMap>
                  <SampleSelector>
                    <Manual Value="0" />
                  </SampleSelector>
                </Player>
                <Pitch>
                  <TransposeKey>
                    <Manual Value="2" />
                  </TransposeKey>
                  <TransposeFine>
                    <Manual Value="-4" />
                  </TransposeFine>
                </Pitch>
                <VolumeAndPan>
                  <Volume>
                    <Manual Value="-18" />
                  </Volume>
                  <Envelope>
                    <AttackTime>
                      <Manual Value="0.1000000015" />
                    </AttackTime>
                    <ReleaseTime>
                      <Manual Value="250" />
                    </ReleaseTime>
                  </Envelope>
                </VolumeAndPan>
              </OriginalSimpler>
            </Device>
          </AbletonDevicePreset>
        </DevicePresets>
        <MixerPreset>
          <AbletonDevicePreset Id="0">
            <Device>
              <AudioBranchMixerDevice Id="0">
                <Speaker>
                  <Manual Value="true" />
                </Speaker>
                <Volume>
                  <Manual Value="0.5011872" />
                </Volume>
              </AudioBranchMixerDevice>
            </Device>
          </AbletonDevicePreset>
        </MixerPreset>
        <ZoneSettings>
          <ReceivingNote Value="90" />
          <SendingNote Value="60" />
        </ZoneSettings>
      </DrumBranchPreset>
    </BranchPresets>
  </GroupDevicePreset>
</Ableton>
`

/** A sampler of one sample as Live 11 writes it, in which the paths of a file are texts. */
const ONE_SAMPLE = `<?xml version="1.0" encoding="UTF-8"?>
<Ableton MajorVersion="5" MinorVersion="11.0_11202" Creator="Ableton Live 11.2">
\t<MultiSampler>
\t\t<On>
\t\t\t<Manual Value="true" />
\t\t</On>
\t\t<Player>
\t\t\t<MultiSampleMap>
\t\t\t\t<SampleParts>
\t\t\t\t\t<MultiSamplePart Id="0">
\t\t\t\t\t\t<Name Value="Reed Pipe G2" />
\t\t\t\t\t\t<IsActive Value="true" />
\t\t\t\t\t\t<KeyRange>
\t\t\t\t\t\t\t<Min Value="40" />
\t\t\t\t\t\t\t<Max Value="50" />
\t\t\t\t\t\t</KeyRange>
\t\t\t\t\t\t<VelocityRange>
\t\t\t\t\t\t\t<Min Value="64" />
\t\t\t\t\t\t\t<Max Value="127" />
\t\t\t\t\t\t</VelocityRange>
\t\t\t\t\t\t<RootKey Value="43" />
\t\t\t\t\t\t<Detune Value="0" />
\t\t\t\t\t\t<TuneScale Value="100" />
\t\t\t\t\t\t<Volume Value="1" />
\t\t\t\t\t\t<SampleStart Value="0" />
\t\t\t\t\t\t<SampleEnd Value="899999" />
\t\t\t\t\t\t<SustainLoop>
\t\t\t\t\t\t\t<Start Value="200000" />
\t\t\t\t\t\t\t<End Value="399999" />
\t\t\t\t\t\t\t<Mode Value="1" />
\t\t\t\t\t\t\t<Crossfade Value="4800" />
\t\t\t\t\t\t</SustainLoop>
\t\t\t\t\t\t<SampleRef>
\t\t\t\t\t\t\t<FileRef>
\t\t\t\t\t\t\t\t<RelativePathType Value="6" />
\t\t\t\t\t\t\t\t<RelativePath Value="Samples/Imported/Reed Pipe G2.wav" />
\t\t\t\t\t\t\t\t<Path Value="/Users/somebody/Music/User Library/Samples/Imported/Reed Pipe G2.wav" />
\t\t\t\t\t\t\t\t<Type Value="1" />
\t\t\t\t\t\t\t\t<LivePackName Value="" />
\t\t\t\t\t\t\t\t<LivePackId Value="" />
\t\t\t\t\t\t\t</FileRef>
\t\t\t\t\t\t\t<DefaultDuration Value="900000" />
\t\t\t\t\t\t\t<DefaultSampleRate Value="48000" />
\t\t\t\t\t\t</SampleRef>
\t\t\t\t\t</MultiSamplePart>
\t\t\t\t</SampleParts>
\t\t\t</MultiSampleMap>
\t\t</Player>
\t\t<VolumeAndPan>
\t\t\t<Volume>
\t\t\t\t<Manual Value="0" />
\t\t\t</Volume>
\t\t</VolumeAndPan>
\t\t<Globals>
\t\t\t<IsSimpler Value="false" />
\t\t\t<PlaybackMode Value="0" />
\t\t</Globals>
\t</MultiSampler>
</Ableton>
`

describe('a file of Live written out by hand', () => {
  it('is a drum rack with a sample on one key', () => {
    const { map, sounds, hints, unsupported, warnings } = parseRack(ONE_PAD)
    expect(map.zones).toEqual([
      {
        ...{ name: 'Tin Roof Snare', sample: '0', loVel: 0, hiVel: 127 },
        // It answers to the key 128 less 90, and plays there what is two semitones over the sample.
        ...{ loKey: 38, hiKey: 38, rootKey: 36, tuneCents: -11 },
        // 6 dB up in the sample, 6 down in the device, whose usual level is -12, and 6 down in its chain.
        ...{ gainDb: -6, start: 120, end: 20000 },
      },
    ])
    expect([...(sounds ?? [])]).toEqual([
      [
        '0',
        {
          ...{ name: 'Tin Roof Snare.aif', within: 'Samples/Struck/Tin Roof Snare.aif' },
          whole: '/Users/somebody/Rain & Tin/Samples/Struck/Tin Roof Snare.aif',
          ...{ pack: 'Rain & Tin', bytes: 63126, frames: 21000, sampleRate: 44100 },
        },
      ],
    ])
    expect(hints).toEqual({ attackSec: expect.closeTo(0.0001, 6) as number, releaseSec: 0.25 })
    expect({ unsupported, warnings }).toEqual({ unsupported: [], warnings: [] })
  })

  it('is a sampler that holds one sample', () => {
    const { map, sounds, unsupported, warnings } = parseRack(ONE_SAMPLE)
    expect(map.zones).toEqual([
      {
        ...{ name: 'Reed Pipe G2', sample: '0', rootKey: 43 },
        ...{ loKey: 40, hiKey: 50, loVel: 64, hiVel: 127, gainDb: 12 },
        // The last frame is written, and one past the last is kept.
        ...{ end: 900000, loop: { start: 200000, end: 400000, crossfade: 4800 } },
      },
    ])
    const path = 'Samples/Imported/Reed Pipe G2.wav'
    expect([...(sounds ?? [])]).toEqual([
      [
        '0',
        {
          ...{ name: 'Reed Pipe G2.wav', beside: path, within: path },
          whole: `/Users/somebody/Music/User Library/${path}`,
          ...{ frames: 900000, sampleRate: 48000 },
        },
      ],
    ])
    expect({ unsupported, warnings }).toEqual({ unsupported: [], warnings: [] })
  })
})

/** Where each sample lies, and the key that plays it as it was recorded. */
const lies = (text: string) =>
  parseRack(text).map.zones.map(({ name, loKey, hiKey, rootKey, loVel, hiVel }) => [
    name,
    `${loKey}-${hiKey}`,
    rootKey,
    ...(loVel === 0 && hiVel === 127 ? [] : [loVel, hiVel]),
  ])

describe('a drum rack', () => {
  const pads = liveFile(
    rack({
      kind: 'DrumGroupDevice',
      chains: [
        { pad: [92, 60], devices: [simple('Kick')] },
        {
          pad: [91, 60],
          devices: [
            rack({
              chains: [
                { devices: [simple('Snare top')] },
                { volume: 0.5011872, devices: [simple('Snare below')] },
              ],
            }),
          ],
        },
        // It is sent another note than it receives.
        { pad: [90, 62], devices: [simple('Block')] },
        { pad: [89, 60], speaker: false, devices: [simple('Silent')] },
      ],
    }),
  )

  it('has each sample on the key of its pad, and those of a rack in it together', () => {
    const { map, unsupported, warnings } = parseRack(pads)
    expect(lies(pads)).toEqual([
      ['Kick', '36-36', 36],
      ['Snare top', '37-37', 37],
      ['Snare below', '37-37', 37],
      // Two semitones over what was recorded, as the note it is sent is.
      ['Block', '38-38', 36],
    ])
    expect(map.zones.map(({ gainDb }) => gainDb)).toEqual([undefined, undefined, -6, undefined])
    expect({ unsupported, warnings }).toEqual({ unsupported: [], warnings: [] })
  })

  it('plays a sample at the pitch that its pad, its root and its device come to', () => {
    const drum = (transpose: readonly [number, number], more: RackPart) =>
      liveFile(
        rack({
          kind: 'DrumGroupDevice',
          chains: [
            { pad: [100, 60], devices: [sampler({ parts: [part('Tom', more)], transpose })] },
          ],
        }),
      )
    const [tom] = parseRack(drum([-3, 12], { root: 64, detune: 5 })).map.zones
    // Key 28 is sent on as 60, which is 4 under its root, and the device goes 3 further down.
    expect(tom).toMatchObject({ loKey: 28, rootKey: 35, tuneCents: 17 })
    // No key can be under 0 or over 127, so what is left of the way is cents.
    const [low] = parseRack(drum([40, 0], { root: 60 })).map.zones
    expect(low).toMatchObject({ loKey: 28, rootKey: 0, tuneCents: 1200 })
    // A pitch that stays the same on every key has the steps of its device all the same.
    const [still] = parseRack(drum([-3, 0], { root: 64, scale: 0 })).map.zones
    expect(still).toMatchObject({ loKey: 28, pitchTrack: 0, tuneCents: -300 })
  })

  it('plays what its pads hear when it lies in the pad of another', () => {
    const text = liveFile(
      rack({
        kind: 'DrumGroupDevice',
        chains: [
          {
            pad: [92, 48],
            devices: [
              rack({
                kind: 'DrumGroupDevice',
                chains: [
                  // 128 less 80 is the 48 that it is sent.
                  { pad: [80, 61], devices: [simple('Heard')] },
                  { pad: [79, 60], devices: [simple('Never')] },
                ],
              }),
            ],
          },
        ],
      }),
    )
    expect(lies(text)).toEqual([['Heard', '36-36', 35]])
  })

  it('plays of a sampler with more samples what is for the note that its pad sends', () => {
    const halves = sampler({
      parts: [
        part('Under 60', { keys: [0, 59], root: 48 }),
        part('From 60 on', { keys: [60, 127], root: 60 }),
      ],
    })
    const text = liveFile(
      rack({ kind: 'DrumGroupDevice', chains: [{ pad: [92, 62], devices: [halves] }] }),
    )
    // Key 36 is under 60, and the 62 that the device hears is not.
    expect(lies(text)).toEqual([['From 60 on', '36-36', 34]])
  })
})

describe('an instrument rack', () => {
  it('has the keys and the velocities that its chains and its samples are both for', () => {
    const halves = (name: string) =>
      sampler({
        parts: [
          part(`${name} low`, { keys: [0, 59], root: 48 }),
          part(`${name} high`, { keys: [60, 127], root: 72, velocities: [40, 127] }),
        ],
      })
    const text = liveFile(
      rack({
        chains: [
          { keys: [36, 64], velocities: [1, 89], devices: [halves('Wool')] },
          { keys: [65, 96], velocities: [30, 127], devices: [halves('Brass')] },
        ],
      }),
    )
    expect(lies(text)).toEqual([
      ['Wool low', '36-59', 48, 0, 89],
      ['Wool high', '60-64', 72, 40, 89],
      ['Brass high', '65-96', 72, 40, 127],
    ])
  })

  it('plays a sample to the end of its file where its last frame is not behind its first', () => {
    const cut = (...frames: readonly [number, number]) =>
      parseRack(liveFile(sampler({ parts: [part('Hum', { frames })] }))).map.zones[0]
    expect(cut(500, 900)).toMatchObject({ start: 500, end: 901 })
    expect(cut(500, 0)).not.toHaveProperty('end')
    expect(cut(0, 0)).not.toHaveProperty('end')
  })

  it('multiplies the levels of the chains around a sample with its own', () => {
    const inner = rack({
      chains: [
        { volume: 2, devices: [sampler({ volume: -15, parts: [part('A', { volume: 4 })] })] },
      ],
    })
    const text = liveFile(rack({ chains: [{ volume: 0.5, devices: [inner] }] }))
    // Four times is 12.041 dB, and the device has 3 less than it has usually.
    expect(parseRack(text).map.zones[0].gainDb).toBeCloseTo(9.041, 3)
    // What is turned all the way down is not there.
    const silent = liveFile(rack({ chains: [{ volume: 0, devices: [simple('A')] }] }))
    expect(parseRack(silent).map.zones).toEqual([])
  })

  it('has only its soloed chains and samples, and nothing that is off', () => {
    const text = liveFile(
      rack({
        chains: [
          { devices: [simple('Not soloed')] },
          { soloed: true, devices: [simple('Soloed'), simple('Off too', { isActive: false })] },
          { soloed: true, speaker: false, devices: [simple('Its speaker is off')] },
          { soloed: true, devices: [sampler({ on: false, parts: [part('Its device is off')] })] },
          { soloed: true, devices: [rack({ on: false, chains: [{ devices: [simple('X')] }] })] },
          {
            soloed: true,
            devices: [sampler({ parts: [part('One'), part('Solo in it', { solo: true })] })],
          },
        ],
      }),
    )
    expect(lies(text).map(([name]) => name)).toEqual(['Soloed', 'Solo in it'])
  })

  it('has a chain with a synthesizer left out, and says which that is', () => {
    const text = liveFile(
      rack({
        chains: [
          { devices: [simple('Bell')] },
          { name: 'Under it', devices: [other('UltraAnalog'), other('AutoFilter')] },
          { devices: [other('SomeVstPluginDevice')] },
          { devices: [other('Operator', false)] },
          { devices: [] },
          // What was to be heard here is the sampler, and not what stands behind it.
          { devices: [sampler({ parts: [] }), other('Reverb')] },
        ],
      }),
    )
    const { map, warnings, unsupported } = parseRack(text)
    expect(map.zones.map(({ name }) => name)).toEqual(['Bell'])
    expect(warnings).toEqual([
      '2 of its chains play with devices that are not read here, and were left out: Analog, a plug-in.',
    ])
    // The filter is of the chain that is not there.
    expect(unsupported).toEqual([])
  })
})

describe('how much louder a hard note of a rack is than a soft one', () => {
  const followed = (...shares: readonly (number | undefined)[]) =>
    parseRack(
      liveFile(
        rack({
          chains: shares.map((follows, i) => ({
            devices: [sampler({ follows, parts: [part(`Voice ${i}`)] })],
          })),
        }),
      ),
    ).rangeDb
  /** From a velocity of 33 to one of 112, for a level that goes by so much of the velocity. */
  const goes = (share: number): number =>
    20 * Math.log10((1 - share + (share * 112) / 127) / (1 - share + (share * 33) / 127))

  it('is as far as its level goes by the velocity', () => {
    expect(followed(0.35)).toBeCloseTo(goes(0.35), 1)
    expect(followed(1)).toBeCloseTo(20 * Math.log10(112 / 33), 1)
    expect(followed(0)).toBeCloseTo(0, 5)
  })

  it('is what most of its samples have, and nothing where none says it', () => {
    expect(followed(0.35, 1, 0.35)).toBeCloseTo(goes(0.35), 1)
    expect(followed(undefined)).toBeUndefined()
    // One that says nothing takes no part in it.
    expect(followed(undefined, undefined, 1)).toBeCloseTo(goes(1), 1)
  })
})

describe('how the notes of a rack come and go', () => {
  const released = (...times: readonly number[]) =>
    parseRack(
      liveFile(
        rack({
          chains: times.map((release, i) => ({
            devices: [sampler({ attack: release / 10, release, parts: [part(`Voice ${i}`)] })],
          })),
        }),
      ),
    )

  it('is what the middle one of its samples has', () => {
    const { hints, warnings } = released(600, 400, 700)
    expect(hints).toEqual({ attackSec: 0.06, releaseSec: 0.6 })
    expect(warnings).toEqual([])
    // Nobody hears whether a note takes 20 milliseconds to die away or 45.
    expect(released(20, 45).warnings).toEqual([])
  })

  it('is said where others are more than twice as long', () => {
    const { hints, warnings } = released(100, 5000, 400)
    expect(hints).toEqual({ attackSec: 0.04, releaseSec: 0.4 })
    expect(warnings).toEqual([
      'Its samples do not all come in and die away as fast. The times of the middle one are taken for all.',
    ])
  })
})
