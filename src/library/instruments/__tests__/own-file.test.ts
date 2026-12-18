// The file of an instrument that is made here: what a person reads in it, what
// the engine's own reader of the format makes of it, and that it comes back as
// it was written, also after somebody has changed it by hand.

import { describe, expect, it } from 'vitest'

import { parseSfz } from '../../../dsp/zones/sfz'
import { type OwnInstrument, spread } from '../own'
import { isOwnMark, ownFile, ownMarksIn, readOwnFile } from '../own-file'

const [KICK, SNARE, OTHER, CLOSED, OPEN] = ['a', 'b', 'c', 'd', 'e'].map(
  (sign) => `lib:${sign.repeat(12)}`,
)

const KIT: OwnInstrument = {
  keys: [
    {
      key: 36,
      low: 36,
      high: 36,
      drum: 'kick',
      takes: [{ sound: KICK, name: 'BD 04', tune: -0.5 }],
    },
    {
      ...{ key: 38, low: 38, high: 38, drum: 'snare' },
      takes: [
        { sound: SNARE, name: 'SD 1', from: 1014, pan: 0.25 },
        { sound: OTHER, name: 'SD 2', level: -1.5 },
      ],
    },
    {
      ...{ key: 42, low: 42, high: 42, drum: 'closed hat' },
      takes: [
        { sound: CLOSED, name: 'CH soft', strength: [1, 90] },
        { sound: CLOSED, name: 'CH hard', strength: [91, 127], from: 100, to: 9000, fade: 480 },
      ],
    },
    { key: 46, low: 46, high: 46, drum: 'open hat', takes: [{ sound: OPEN, name: 'OH 1' }] },
  ],
  stops: { 'closed hat': ['open hat'] },
  right: ['21 ms of silence before "SD 1" is left out.'],
  weak: ['kick has one recording, so every stroke of it is the same.'],
  levels: 'Beside the kick: snare -1.2 dB.',
  note: 'The kick is heard as G1.',
}

const GUITAR: OwnInstrument = {
  keys: spread([
    {
      key: 40,
      takes: [{ sound: KICK, name: 'low e', cents: 7.5, gainDb: -1.3, level: -2, turned: 300 }],
    },
    { key: 45, takes: [{ sound: SNARE, name: 'a', turned: 0, fade: 96, from: 5 }] },
    { key: 50, takes: [{ sound: OTHER, name: 'd // of two /* takes', cents: -3 }] },
  ]),
  stops: {},
  right: [],
  weak: [],
}

/** Whose strokes end whose, as the reader of the format has it, by the samples. */
function endings(text: string): string[] {
  const { zones } = parseSfz(text).map
  return zones.flatMap(({ sample: struck, choke: its }) =>
    zones.flatMap(({ sample, choke }) =>
      its?.group !== undefined && choke?.by?.includes(its.group)
        ? [`${struck} ends ${sample}`]
        : [],
    ),
  )
}

describe('the file of a kit', () => {
  const text = ownFile('attic machine, version 1', KIT)

  it('can be read by a person', () => {
    expect(text.split('\n').slice(0, 2)).toEqual(['// attic machine, version 1', '//'])
    expect(text.slice(text.indexOf('// Put right'))).toBe(
      `// Put right: 21 ms of silence before "SD 1" is left out.
// Weak: kick has one recording, so every stroke of it is the same.
// Levels: Beside the kick: snare -1.2 dB.
// Note: The kick is heard as G1.

<control>
hint_as_written=1
label_key36=kick
label_key38=snare
label_key42=closed hat
label_key46=open hat

<global> loop_mode=no_loop pitch_keytrack=0

// kick
<region> key=36 sample=${KICK} tune=-50 // BD 04

// snare
<region> key=38 seq_length=2 seq_position=1 sample=${SNARE} offset=1014 pan=25 // SD 1
<region> key=38 seq_length=2 seq_position=2 sample=${OTHER} volume=-1.5 // SD 2

// closed hat
<region> key=42 lovel=1 hivel=90 group=1 sample=${CLOSED} // CH soft
<region> key=42 lovel=91 hivel=127 group=1 sample=${CLOSED} faded 480 offset=100 end=8999 // CH hard

// open hat
<region> key=46 off_by=1 off_mode=time off_time=0.012 sample=${OPEN} // OH 1
`,
    )
  })

  it('is what the reader of the format makes of it', () => {
    const { map, unsupported, warnings } = parseSfz(text)
    expect(map.zones).toMatchObject([
      { sample: KICK, loKey: 36, hiKey: 36, tuneCents: -50, pitchTrack: 0 },
      { sample: SNARE, loKey: 38, start: 1014, pan: 0.25, roundRobin: { position: 1 } },
      { sample: OTHER, loKey: 38, gainDb: -1.5, roundRobin: { position: 2 } },
      { sample: CLOSED, loKey: 42, loVel: 1, hiVel: 90 },
      { sample: `${CLOSED} faded 480`, loVel: 91, start: 100, end: 9000 },
      { sample: OPEN, loKey: 46, choke: { fadeSec: 0.012 } },
    ])
    expect(endings(text)).toEqual([`${CLOSED} ends ${OPEN}`, `${CLOSED} faded 480 ends ${OPEN}`])
    expect(warnings).toEqual([])
    // What it has no place for is what is read here.
    expect(unsupported.map(({ name }) => name).filter((name) => !isOwnMark(name))).toEqual([])
  })

  it('says which of its keys is which drum', () => {
    expect(ownMarksIn(text)).toEqual({
      drums: { kick: 36, snare: 38, 'closed hat': 42, 'open hat': 46 },
    })
    // The same words in a file of somebody else say nothing here.
    expect(ownMarksIn(text.replace('hint_as_written=1\n', ''))).toBeUndefined()
    expect(readOwnFile(text.replace('hint_as_written=1\n', ''))).toBeUndefined()
  })

  it('comes back as it was written', () => {
    expect(readOwnFile(text)).toEqual(KIT)
    expect(ownFile('attic machine, version 1', readOwnFile(text) ?? KIT)).toBe(text)
  })

  it('has the tuning of a drum in whole half steps and in cents, as other programs read it', () => {
    const tuned = (tune: number): OwnInstrument => ({
      ...KIT,
      keys: [{ ...KIT.keys[0], takes: [{ sound: KICK, name: 'BD 04', tune }] }],
      stops: {},
    })
    const saidOf = (tune: number) =>
      / (?:tune|transpose)=.*(?= \/\/)/.exec(ownFile('attic machine', tuned(tune)))?.[0]
    expect(saidOf(-2)).toBe(' transpose=-2')
    expect(saidOf(0.3)).toBe(' tune=30')
    expect(saidOf(-2.35)).toBe(' tune=-35 transpose=-2')
    for (const tune of [-2, 0.3, -2.35]) {
      const text = ownFile('attic machine', tuned(tune))
      expect(readOwnFile(text)?.keys).toEqual(tuned(tune).keys)
      expect(parseSfz(text).map.zones[0].tuneCents).toBeCloseTo(100 * tune, 6)
    }
    // Files that have it in one word were written before that, and are read as they are.
    const before = ownFile('attic machine', tuned(0.3)).replace('tune=30', 'transpose=0.3')
    expect(readOwnFile(before)?.keys).toEqual(tuned(0.3).keys)
  })

  it('says of drums that end several others, and of several that end one', () => {
    const drums = ['closed hat', 'pedal hat', 'open hat', 'ride', 'choke']
    const kit = (stops: OwnInstrument['stops']): OwnInstrument => ({
      ...KIT,
      keys: drums.map((drum, i) => ({
        ...{ key: 60 + i, low: 60 + i, high: 60 + i, drum },
        takes: [{ sound: `lib:${'abcde'[i].repeat(12)}`, name: drum }],
      })),
      stops,
    })
    const called = (text: string) =>
      endings(text)
        .map((said) =>
          said.replace(/lib:(\w)\w+/g, (_, sign: string) => drums['abcde'.indexOf(sign)]),
        )
        .sort()
    const several: readonly OwnInstrument['stops'][] = [
      { 'closed hat': ['open hat'], 'pedal hat': ['open hat'] },
      { 'closed hat': ['open hat'], 'pedal hat': ['open hat'], choke: ['open hat', 'ride'] },
      { ride: ['ride'], choke: ['ride'] },
      { 'closed hat': ['open hat', 'ride'], ride: ['open hat'], 'open hat': ['closed hat'] },
    ]
    for (const stops of several) {
      const written = ownFile('hats', kit(stops))
      const asked = Object.entries(stops)
        .flatMap(([struck, ended]) => ended.map((each) => `${struck} ends ${each}`))
        .sort()
      expect(called(written)).toEqual(asked)
      const back = readOwnFile(written)
      expect(new Set(Object.keys(back?.stops ?? {}))).toEqual(new Set(Object.keys(stops)))
      for (const [struck, ended] of Object.entries(stops)) {
        expect(new Set(back?.stops[struck])).toEqual(new Set(ended))
      }
    }
  })
})

describe('a file that says it was made here, and was made to keep its reader busy', () => {
  const words = '<control> hint_as_written=1 label_key36=kick\n'

  it('is read in a moment where every take of a drum ends every other', () => {
    const all = `<global> key=36 group=1 off_by=1 sample=${KICK}\n`
    const read = readOwnFile(`${words}${all}${'<region>\n'.repeat(40_000)}`)
    expect(read?.keys.map(({ takes }) => takes.length)).toEqual([40_000])
    expect(read?.stops).toEqual({ kick: ['kick'] })
  })

  it('is read in a moment where much is handed down to thousands of regions', () => {
    const much = Array.from({ length: 5000 }, (_, i) => `hint_${i}=1`).join(' ')
    const all = `<global> key=36 pan=20 ${much}\n`
    const region = `<region> sample=${KICK}\n`
    const read = readOwnFile(`${words}${all}${region.repeat(20_000)}`)
    expect(read?.keys[0].takes.at(-1)).toEqual({ sound: KICK, name: KICK, pan: 0.2 })
  })

  it('is read in a moment where a word stands far behind the one before it', () => {
    const far = ' '.repeat(80_000)
    const text = `${words}<region> key=36 hint_far=a${far}b sample=${KICK}${far} // kick`
    expect(readOwnFile(text)?.keys[0].takes).toEqual([{ sound: KICK, name: 'kick' }])
  })
})

describe('the file of an instrument with notes', () => {
  const text = ownFile('evening guitar, version 3', GUITAR)

  it('has each recording on the keys around its own, as far as halfway to the next', () => {
    expect(text).toContain(
      `<region> lokey=28 hikey=42 pitch_keycenter=40 sample=${KICK} turned 300 tune=7.5 amplitude=86.099 volume=-2 // low e`,
    )
    const { zones } = parseSfz(text).map
    expect(zones.map(({ rootKey, loKey, hiKey }) => [rootKey, loKey, hiKey])).toEqual([
      [40, 28, 42],
      [45, 43, 47],
      [50, 48, 62],
    ])
    // What it was put right by and what was asked for are one figure to whoever plays it.
    expect(zones[0].tuneCents).toBeCloseTo(7.5, 6)
    expect(zones[0].gainDb).toBeCloseTo(-3.3, 3)
  })

  it('comes back as it was written, whatever a recording is called', () => {
    const back = readOwnFile(text)
    expect(back?.keys.slice(0, 2)).toEqual(GUITAR.keys.slice(0, 2))
    expect(back?.keys[2].takes).toEqual([
      { sound: OTHER, name: 'd // of two / * takes', cents: -3 },
    ])
  })

  it('says of a recording that others still sound in it, and what that word is there for', () => {
    const [low, ...others] = GUITAR.keys
    const over = [low, { ...others[0], takes: [{ ...others[0].takes[0], rung: true as const }] }]
    const written = ownFile('evening guitar', { ...GUITAR, keys: over })
    expect(written).toContain(` hint_rung=1 // a\n`)
    expect(written).toContain(
      '// In one with "hint_rung" the notes that were struck before it still',
    )
    expect(text).not.toContain('hint_rung')
    expect(readOwnFile(written)?.keys.map(({ takes }) => takes[0].rung)).toEqual([undefined, true])
    const { unsupported } = parseSfz(written)
    expect(unsupported.map(({ name }) => name).filter((name) => !isOwnMark(name))).toEqual([])
  })

  it('comes back as somebody has changed it', () => {
    const changed = text
      .replace('volume=-2', 'volume=-4.5')
      .replace('<global> pitch_keytrack=100', '<global> pitch_keytrack=100 pan=-20')
      .replace(
        /<region> lokey=43 hikey=47 pitch_keycenter=45/,
        '<region>\n  lokey=a2 hikey=47\n  pitch_keycenter=45',
      )
      .concat('/* nothing */\n')
    const { keys = [] } = readOwnFile(changed) ?? {}
    expect(keys[0].takes[0]).toMatchObject({ gainDb: -1.3, level: -4.5, pan: -0.2 })
    expect(keys[1]).toMatchObject({ key: 45, low: 45, high: 47 })
    expect(keys.map(({ takes }) => takes.length)).toEqual([1, 1, 1])
  })
})
