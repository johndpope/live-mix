// The instruments of the sampler that is in Logic and in GarageBand: which
// zones one comes to, zone for zone, and which of its groups play at all.

import { describe, expect, it } from 'vitest'

import { parseExs } from '../formats/exs'
import { readInstrumentFile } from '../instrument-file'
import { type ExsParts, exsFile } from './fixtures/exs-writer'
import { writtenBytes } from './fixtures/written-bytes'

/** Two layers of one note in one file, as the bytes lie. */
const HARP = writtenBytes(`
  010100 00  28000000              | of kind 0, the file itself: 40 bytes behind its head
    07000000 40000000 "TBOS"       | its id, and a number that nobody knows
    "Small Harp" 00*54
    00*40
  010100 02  78000000              | of kind 2, a group of 120 bytes
    08000000 00000000 "TBOS"
    "All" 00*61
    FE 00 00*2 00                  | 84: two dB down
    00 7F                          | 89: for every velocity
    00*66 00 00*6 FFFFFFFF 00      | 157: not on release
    00 007F 007F 00 00             | 169: no controller, 172: for every key, 175: no articulation
    00*28
  010100 01  6C000000              | of kind 1, a zone of 108 bytes
    09000000 00000000 "TBOS"
    "Soft" 00*60
    00 3C F6 00 FD 00              | 84: nothing special, at key 60, ten cents down, three dB down
    30 48 00 00 3F 00              | 90: on the keys 48 to 72, 93: for velocities up to 63
    E8030000 88130000              | 96: the frames from 1,000 to 5,000
    D0070000 A00F0000 00000000     | 104: round from 2,000 to 4,000
    00 01 00*46                    | 117: it goes round
    01 00*7                        | 164: a semitone up
    00000000 00000000 00*12        | 172: of the first group, 176: from the first sound
  010100 01  6C000000
    0A000000 00000000 "TBOS"
    "Hard" 00*60
    00 3C 00 00 00 00
    30 48 00 40 7F 00              | 93: for velocities from 64
    88130000 10270000              | 96: the frames from 5,000 to 10,000
    00000000 00000000 00000000
    00 00 00*46
    00 00*7
    00000000 00000000 00*12
  010100 03  50020000              | of kind 3, a sound of 592 bytes
    0B000000 00000200 "TBOS"
    "harp.wav" 00*56
    00*4 10270000 44AC0000         | 88: 10,000 frames, 92: 44,100 of them a second
    10000000 00*64                 | 96: of 16 bits
    "/Users/somebody/Music/Small Harp/Samples" 00*216
    "harp.wav" 00*248
`)

describe('an .exs file written out by hand', () => {
  it('is two zones that play one file', () => {
    const { map, sounds, hints, unsupported, warnings } = parseExs(HARP, 'Small Harp')
    expect(map.zones).toEqual([
      {
        ...{ name: 'Soft', sample: '0', rootKey: 60, loKey: 48, hiKey: 72, loVel: 0, hiVel: 63 },
        // A semitone up and ten cents down, and the two dB of its group besides its own three.
        ...{ tuneCents: 90, gainDb: -5, start: 1000, end: 5000, loop: { start: 2000, end: 4000 } },
      },
      {
        ...{ name: 'Hard', sample: '0', rootKey: 60, loKey: 48, hiKey: 72, loVel: 64, hiVel: 127 },
        ...{ gainDb: -2, start: 5000, end: 10000 },
      },
    ])
    expect([...(sounds ?? [])]).toEqual([
      [
        '0',
        {
          name: 'harp.wav',
          whole: '/Users/somebody/Music/Small Harp/Samples/harp.wav',
          // The instrument is called as a folder on that path is, so it lay in that.
          beside: 'Samples/harp.wav',
          ...{ frames: 10000, sampleRate: 44100 },
        },
      ],
    ])
    expect({ hints, unsupported, warnings }).toEqual({ hints: {}, unsupported: [], warnings: [] })
  })
})

const SAMPLES = [{ folder: '/Library/Sounds', file: 'one.wav' }]
/** The zones a file comes to, and what is said of the rest. */
const read = (parts: ExsParts, name = 'Made up') =>
  parseExs(exsFile({ samples: SAMPLES, ...parts }), name)
/** Where a zone lies, and which it is. */
const lies = (parts: ExsParts) =>
  read(parts).map.zones.map(({ name, loKey, hiKey, loVel = 0, hiVel = 127 }) => [
    ...[name, loKey, hiKey, loVel, hiVel],
  ])

describe('a zone of an .exs file', () => {
  it('comes out as it is written, each as it plays by itself', () => {
    const { map, sounds, warnings, unsupported } = read({
      samples: [
        { folder: '/Library/Sounds/', file: 'low.wav', frames: 90000, rate: 48000 },
        { folder: '/Library/Sounds', file: 'high.wav', frames: 50000 },
      ],
      groups: [
        { name: 'Soft', velocities: [0, 80], volume: -6 },
        { name: 'Hard', velocities: [81, 127], volume: 3 },
        { name: 'Let go', onRelease: true },
        { name: 'With the wheel', controller: 1, range: [64, 127] },
      ],
      zones: [
        {
          ...{ name: 'held', group: 0, sample: 0, root: 40, keys: [36, 43], frames: [0, 90000] },
          ...{ loops: true, loop: [40000, 80000], crossfade: 500, semitones: -1, cents: 25 },
        },
        { name: 'hard', group: 1, sample: 1, root: 40, keys: [36, 43], frames: [100, 50000] },
        // It keeps its pitch, and has no group.
        { name: 'knock', options: 2, sample: 1, root: 60, keys: [50, 52], frames: [0, 20000] },
        { name: 'off', group: 2, sample: 1, keys: [36, 43], frames: [0, 1000] },
        { name: 'bright', group: 3, sample: 1, keys: [36, 43], frames: [0, 50000] },
      ],
    })
    expect(map.zones).toEqual([
      {
        ...{ name: 'held', sample: '0', rootKey: 40, loKey: 36, hiKey: 43, loVel: 0, hiVel: 80 },
        ...{ tuneCents: -75, gainDb: -6, end: 90000 },
        loop: { start: 40000, end: 80000, crossfade: 500 },
      },
      {
        ...{ name: 'hard', sample: '1', rootKey: 40, loKey: 36, hiKey: 43, loVel: 81, hiVel: 127 },
        ...{ gainDb: 3, start: 100, end: 50000 },
      },
      {
        ...{ name: 'knock', sample: '1', rootKey: 60, loKey: 50, hiKey: 52, loVel: 0, hiVel: 127 },
        ...{ pitchTrack: 0, end: 20000 },
      },
    ])
    // A folder is the same one with a slash behind it and without.
    expect([...(sounds?.values() ?? [])]).toEqual([
      { name: 'low.wav', whole: '/Library/Sounds/low.wav', frames: 90000, sampleRate: 48000 },
      { name: 'high.wav', whole: '/Library/Sounds/high.wav', frames: 50000, sampleRate: 44100 },
    ])
    expect(unsupported).toEqual([])
    expect(warnings).toEqual([
      'One way of playing is read for each key. Left out: "With the wheel".',
      'Left out, since they play only when a key is let go: "Let go".',
    ])
  })

  it('is for the keys and the velocities that it and its group are both for', () => {
    expect(
      lies({
        groups: [
          { keys: [40, 60], velocities: [1, 90] },
          { keys: [40, 60], velocities: [91, 127] },
          { keys: [80, 90] },
          { velocities: [0, 255] },
        ],
        zones: [
          { name: 'a', group: 0, keys: [30, 50], velocities: [0, 64] },
          { name: 'b', group: 0, keys: [30, 50], velocities: [65, 127] },
          { name: 'c', group: 1, keys: [30, 50] },
          // Nothing is left of this one, and no key is struck as hard as the next is for.
          { name: 'd', group: 2, keys: [30, 50] },
          { name: 'e', group: 3, keys: [30, 50], velocities: [200, 255] },
        ],
      }),
    ).toEqual([
      ['a', 40, 50, 0, 64],
      ['b', 40, 50, 65, 90],
      ['c', 40, 50, 91, 127],
    ])
  })

  it('takes the velocities that nothing else on its keys does, and no keys', () => {
    expect(
      lies({
        zones: [
          { name: 'soft', keys: [40, 43], velocities: [10, 70] },
          { name: 'loud', keys: [38, 41], velocities: [71, 115] },
          { name: 'other', keys: [50, 50], velocities: [5, 100] },
        ],
      }),
    ).toEqual([
      ['soft', 40, 41, 0, 70],
      // Where the loud one is not there, this is the nearest for what is hard, too.
      ['soft', 42, 43, 0, 127],
      ['loud', 38, 39, 0, 127],
      ['loud', 40, 41, 71, 127],
      ['other', 50, 50, 0, 127],
    ])
  })

  it('is none where no frame lies between its start and its end', () => {
    const zones = [
      { name: 'nothing', frames: [500, 500] },
      { name: 'less than that', frames: [900, 100] },
      { name: 'something', frames: [100, 900] },
    ] as const
    expect(lies({ zones })).toEqual([['something', 0, 127, 0, 127]])
  })

  it('rings to its end where it is played once, and says so where others do not', () => {
    const [once, held] = [{ options: 1 }, { keys: [70, 70] as const }]
    // Twelve seconds to die away is the longest that the sampler has.
    expect(read({ zones: [once, once] }).hints).toEqual({ releaseSec: 12 })
    const both = read({ zones: [once, held] })
    expect(both.hints).toEqual({})
    expect(both.unsupported).toEqual([{ name: 'sounds that ring to their end', count: 1 }])
  })

  it('ends with its key where something else would end it: the next note of its string, or a loop', () => {
    const string = read({
      groups: [{ voices: 1 }, { voices: 2 }],
      zones: [
        { options: 1, group: 0, keys: [40, 44] },
        { options: 1, group: 1, keys: [45, 49] },
      ],
    })
    expect(string.hints).toEqual({})
    expect(string.unsupported).toEqual([
      { name: 'sounds that ring to their end', count: 2 },
      { name: 'sounds that cut each other off', count: 1 },
    ])
    const round = read({ zones: [{ options: 1 }, { options: 1, loops: true, loop: [100, 900] }] })
    expect(round.hints).toEqual({})
    expect(round.unsupported).toEqual([{ name: 'sounds that ring to their end', count: 2 }])
  })

  it('says what it asks for that is not played', () => {
    const loops = { loops: true, frames: [1000, 20000] } as const
    const { map, unsupported } = read({
      groups: [{ voices: 1 }],
      zones: [
        { options: 4 },
        { pan: -20, group: 0 },
        // Behind the end of its sound, across its own, and from before its start.
        { ...loops, loop: [30000, 90000] },
        { ...loops, loop: [15000, 20001] },
        { ...loops, loop: [999, 20000] },
        // It goes round nothing, so nothing is missed.
        { ...loops, loop: [5000, 5000] },
        { ...loops, loop: [1000, 20000] },
        // Its points are there, and it does not go round.
        { loop: [100, 200] },
      ],
    })
    expect(map.zones.map(({ loop }) => loop)).toEqual([
      ...[undefined, undefined, undefined, undefined, undefined, undefined],
      { start: 1000, end: 20000 },
      undefined,
    ])
    expect(unsupported).toEqual([
      { name: 'sounds played backwards', count: 1 },
      { name: 'sounds that cut each other off', count: 1 },
      { name: 'a place to the left or the right', count: 1 },
      { name: 'loops that lie outside of what is played', count: 3 },
    ])
  })
})

describe('a zone whose loop lies behind its end', () => {
  const packed = [
    { folder: '/music', file: 'packed.caf', frames: 40000 },
    { folder: '/music', file: 'other.caf', frames: 40000 },
  ]
  const cut = { loops: true, frames: [0, 4000], loop: [16000, 17000] } as const
  const played = (zones: ExsParts['zones']) => {
    const { map, unsupported } = read({ samples: packed, zones })
    return { ends: map.zones.map(({ end, loop }) => [end, loop?.start, loop?.end]), unsupported }
  }

  it('plays on to where that ends, since all of the recording up to there is its own', () => {
    const next = { ...cut, frames: [20000, 24000], loop: [36000, 37000] } as const
    // Two begin at one place, as a soft and a hard one of a recording do, and two are of another file.
    const other = { sample: 1, frames: [9000, 10000] } as const
    const { ends, unsupported } = played([
      ...[cut, next, { ...cut, velocities: [1, 64] } as const],
      ...[other, { ...other, frames: [12000, 13000] } as const],
    ])
    expect(ends).toEqual([
      [17000, 16000, 17000],
      [37000, 36000, 37000],
      [17000, 16000, 17000],
      ...[10000, 13000].map((end) => [end, undefined, undefined]),
    ])
    expect(unsupported).toEqual([])
  })

  it('ends where it says it does, where another begins before that or the sound is over', () => {
    const { ends, unsupported } = played([
      cut,
      { frames: [16500, 18000] },
      { ...cut, frames: [30000, 34000], loop: [39000, 40001] },
      { ...cut, frames: [18000, 22000], loop: [21999, 29000] },
    ])
    expect(ends).toEqual([
      [4000, undefined, undefined],
      [18000, undefined, undefined],
      [34000, undefined, undefined],
      [22000, undefined, undefined],
    ])
    expect(unsupported).toEqual([{ name: 'loops that lie outside of what is played', count: 3 }])
  })
})

describe('the groups of an .exs file', () => {
  it('play where a controller at rest chooses them, and elsewhere those that come first', () => {
    const { map, warnings } = read({
      groups: [
        { name: 'Long', controller: 4, range: [0, 63] },
        { name: 'Short', controller: 4, range: [64, 95] },
        { name: 'Swell', controller: 4, range: [96, 127] },
      ],
      zones: [
        { name: 'long', group: 0, keys: [40, 60] },
        { name: 'short', group: 1, keys: [38, 62] },
        { name: 'swell', group: 2, keys: [40, 70] },
      ],
    })
    expect(map.zones.map(({ name, loKey, hiKey }) => [name, loKey, hiKey])).toEqual([
      ['long', 40, 60],
      ['short', 38, 39],
      ['short', 61, 62],
      ['swell', 63, 70],
    ])
    expect(warnings).toEqual([
      'One way of playing is read for each key. Left out: "Short", "Swell".',
    ])
  })

  it('play by the lowest number of those that are ways of playing, on each key', () => {
    const { map, warnings } = read({
      groups: [
        { name: 'Crescendo', articulation: 3 },
        { name: 'Legato', articulation: 1 },
        { name: 'Staccato', articulation: 2 },
        { name: 'Breath' },
      ],
      zones: [
        { name: 'crescendo', group: 0, keys: [40, 60] },
        { name: 'legato', group: 1, keys: [40, 50] },
        { name: 'staccato', group: 2, keys: [40, 60] },
        // It is no way of playing, and is heard with whichever it is.
        { name: 'breath', group: 3, keys: [40, 60] },
      ],
    })
    expect(map.zones.map(({ name, loKey, hiKey }) => [name, loKey, hiKey])).toEqual([
      ['legato', 40, 50],
      ['staccato', 51, 60],
      ['breath', 40, 60],
    ])
    expect(warnings).toEqual([
      'One way of playing is read for each key. Left out: "Crescendo", "Staccato".',
    ])
  })

  it('play one string of those that have a note, and say nothing of the others', () => {
    const { map, warnings } = read({
      groups: [
        { name: 'Tap', variant: 7, controller: 1, range: [0, 60] },
        { name: 'Low', variant: 2, controller: 1, range: [0, 79] },
        { name: 'High', variant: 1, controller: 1, range: [0, 79] },
        { name: 'High Mute', variant: 1, controller: 1, range: [80, 127] },
      ],
      zones: [
        // It is a noise on some of the notes, and all there is behind the last of them.
        { name: 'tap', group: 0, keys: [70, 84] },
        { name: 'low', group: 1, keys: [59, 71] },
        { name: 'high', group: 2, keys: [64, 76] },
        { name: 'mute', group: 3, keys: [64, 76] },
      ],
    })
    expect(map.zones.map(({ name, loKey, hiKey }) => [name, loKey, hiKey])).toEqual([
      ['tap', 77, 84],
      ['low', 59, 63],
      ['high', 64, 76],
    ])
    expect(warnings).toEqual(['One way of playing is read for each key. Left out: "High Mute".'])
  })

  it('play one of several tempos that a sound was recorded for', () => {
    const { map, warnings } = read({
      groups: [
        { name: 'Back', articulation: 2 },
        { name: 'Fast', articulation: 1, variant: 2 },
        { name: 'Slow', articulation: 1, variant: 0 },
        { name: 'Middle', articulation: 1, variant: 1 },
      ],
      zones: [0, 1, 2, 3].map((group) => ({ name: `of ${group}`, group, keys: [70, 70] })),
    })
    expect(map.zones.map(({ name }) => name)).toEqual(['of 2'])
    expect(warnings).toEqual([
      'One way of playing is read for each key. Left out: "Back", "Fast", "Middle".',
    ])
  })

  it('make no instrument when nothing in them plays as a key is struck', async () => {
    const host = {
      include: () => Promise.resolve(undefined),
      sound: () => Promise.reject(new Error('nothing is to be looked for')),
    }
    const refused = async (parts: ExsParts) =>
      readInstrumentFile(exsFile({ samples: SAMPLES, ...parts }), 'exs', host, 'Noises')
    // One of them names a sound that is not there, which is not why nothing is heard.
    const zones = [{ group: 0 }, { sample: 5 }]
    expect(await refused({ groups: [{ name: 'NOISE', onRelease: true }], zones })).toEqual({
      refused: 'Nothing in it plays when a key is struck, only when one is let go: "NOISE".',
    })
    expect(await refused({ zones: [{ sample: 5 }, { frames: [700, 700] }] })).toEqual({
      refused: 'None of its zones plays any part of a sound on any key.',
    })
  })
})

describe('an .exs file', () => {
  const parts: ExsParts = {
    samples: SAMPLES,
    groups: [{ volume: -4 }],
    zones: [
      {
        ...{ name: 'one', group: 0, root: 50, keys: [45, 55], frames: [1000, 30000] },
        ...{ loops: true, loop: [2000, 29000], cents: -7 },
      },
    ],
  }

  it('is read with each of the marks that its parts can have, and past parts of other kinds', () => {
    const plain = parseExs(exsFile(parts))
    expect(plain.map.zones).toHaveLength(1)
    expect(parseExs(exsFile({ ...parts, flag: 0x40 }))).toEqual(plain)
    expect(parseExs(exsFile({ ...parts, flag: 0x80 }))).toEqual(plain)
    const others = [
      ...([7, 8, 9] as const).map((kind) => [kind, 48] as const),
      ...([[11, 0]] as const),
    ]
    expect(parseExs(exsFile({ ...parts, others }))).toEqual(plain)
  })

  it('is read with the high byte of its numbers first, where all of it makes sense that way', () => {
    expect(parseExs(exsFile({ ...parts, little: false }))).toEqual(parseExs(exsFile(parts)))
    expect(parseExs(exsFile({ ...parts, little: false, flag: 0x80 }))).toEqual(
      parseExs(exsFile(parts)),
    )
    // Frames that lie behind the end of the sound, as they would if one of the two were misread.
    const zones = [{ frames: [0, 44101] as const }]
    const odd = parseExs(exsFile({ ...parts, zones, little: false }))
    expect(odd.map.zones).toEqual([])
    expect(odd.warnings).toEqual([
      'Its numbers are written the other way round, as older computers wrote them, and read that way it makes no sense. Open it in Logic and save it again.',
    ])
  })

  it.each([
    ['a text', 'Dear friend, this is a letter and not an instrument. '.repeat(9)],
    ['nothing at all', ''],
    ['a head and no more', String.fromCharCode(1, 1, 0, 0)],
  ])('is none when it is %s', (_what, text) => {
    const { map, warnings } = parseExs(new TextEncoder().encode(text))
    expect(map.zones).toEqual([])
    expect(warnings).toEqual([
      "This is not a file of Logic's or GarageBand's sampler, whatever its name says.",
    ])
  })

  it('is refused when it was cut off, at a part or inside of one', () => {
    const whole = exsFile(parts)
    for (const cut of [1, 100, 380, 388, 700]) {
      const { map, warnings } = parseExs(whole.subarray(0, whole.length - cut))
      expect(map.zones).toEqual(cut === 388 ? parseExs(whole).map.zones : [])
      if (cut !== 388) {
        expect(warnings).toEqual([
          'It ends in the middle of one of its parts. It was cut off: copy it again.',
        ])
      }
    }
  })

  it('is refused where what follows a part is none', () => {
    const bytes = exsFile(parts)
    // The first one is 40 bytes behind a head of 84.
    bytes.fill(0, 124, 128)
    expect(parseExs(bytes)).toMatchObject({
      map: { zones: [] },
      warnings: [
        'One of its parts does not begin where the one before it ends. It was damaged: copy it again.',
      ],
    })
  })

  it('has a zone left out that names a sound which is not in it', () => {
    const { map, warnings } = read({
      zones: [{ name: 'there' }, { sample: 7 }, { sample: 2 ** 31 }],
    })
    expect(map.zones.map(({ name }) => name)).toEqual(['there'])
    expect(warnings).toEqual(['2 of its zones name no sound that it has, and were left out.'])
  })

  it('has what is there of parts that are too short for all that they should say', () => {
    // A zone, a group and a sound, each before those that are whole.
    const others = [[1, 20] as const, [2, 20] as const, [3, 20] as const]
    const { map, sounds, warnings } = parseExs(exsFile({ ...parts, others }))
    const [whole] = parseExs(exsFile(parts)).map.zones
    // Its group and its sound are the short ones now, and nothing is known of those but a name.
    expect(map.zones).toEqual([{ ...whole, gainDb: undefined }])
    expect(sounds?.get('0')).toEqual({ name: 'Of kind 3' })
    expect(warnings).toEqual(['1 of its zones names no sound that it has, and was left out.'])
  })

  it('has each path as it is written, every space of it, also in older letters', () => {
    const folder = '/Library/Two  spaces'
    const bytes = exsFile({ samples: [{ folder, file: 'a?  b .wav ' }], zones: [{}] })
    const nameIn = (file: Uint8Array) => parseExs(file).sounds?.get('0')
    expect(nameIn(bytes)).toMatchObject({
      name: 'a?  b .wav ',
      whole: '/Library/Two  spaces/a?  b .wav ',
    })
    // An e with an accent as it was before there was one way to write all letters.
    bytes[bytes.lastIndexOf(0x3f)] = 0xe9
    expect(nameIn(bytes)?.name).toBe('a\u00e9  b .wav ')
  })

  it('lay in the folder next to its sounds that is called as it is', () => {
    const besideIn = (folder: string, name: string) =>
      parseExs(exsFile({ samples: [{ folder, file: 'a.wav' }], zones: [{}] }), name).sounds?.get(
        '0',
      )?.beside
    expect(besideIn('/Music/Harp/Old/Harp/Samples', 'Harp')).toBe('Samples/a.wav')
    expect(besideIn('/Music/small harp', 'Small Harp')).toBe('a.wav')
    expect(besideIn('/Music/Harp 2', 'Harp')).toBeUndefined()
    // What a file itself is called says nothing.
    expect(besideIn('/Music', 'a.wav')).toBeUndefined()
  })

  it('plays no recordings when it has no zones', () => {
    expect(read({}).without).toBe('an empty instrument of a sampler')
  })
})
