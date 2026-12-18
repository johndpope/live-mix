// The recordings of an instrument as they are made ready to be played. They
// are made here and heard as those of a library are, so how loud each is, what
// comes before its note and how far it is out of tune are known from their
// making, and so is what has to be done about it.

import { describe, expect, it } from 'vitest'

import { hearSound } from '../hear'
import { type Playable, playable, type PlayedZone, speedOf } from '../playable'
import { type Fact, type HeardSound, type InstrumentZone, type SoundFamily } from '../types'
import { dying, harmonics, hertz, laid, noise, RATE, shaped, tone } from './fixtures/made-audio'

// --- Instruments that are made here -------------------------------------------------

/** A recording of a note, with its zone where that is more than its own key, and what is to be taken as heard in it. */
interface Recorded {
  readonly note: number
  readonly sound: Float32Array
  readonly zone?: Partial<InstrumentZone>
  readonly heard?: Partial<HeardSound>
}

interface Instrument {
  readonly zones: readonly InstrumentZone[]
  readonly heard: ReadonlyMap<string, HeardSound>
  /**
   * As it is played where a recording may start so many seconds before it
   * speaks, for notes from the lowest on, and where it is asked how much louder
   * harder is.
   */
  ready(
    lead?: number,
    lowest?: number,
    touch?: number,
  ): Omit<Playable, 'zones'> & { readonly zones: readonly PlayedZone[] }
}

function instrumentOf(
  family: SoundFamily,
  recordings: readonly Recorded[],
  from: Fact<SoundFamily>['from'] = 'name',
): Instrument {
  const zones = recordings.map(({ note, zone }, i): InstrumentZone => ({
    ...{ sound: `take ${i}`, rootNote: note, lowNote: note, highNote: note },
    ...zone,
  }))
  const heard = new Map(
    recordings.map(({ sound, heard: told }, i) => [zones[i].sound, { ...heardIn(sound), ...told }]),
  )
  return {
    ...{ zones, heard },
    ready(lead = 0.25, lowest = 60, touch) {
      const made = playable(
        { zones, family: { value: family, from, sure: 1 } },
        (id) => heard.get(id),
        touch,
      )
      return { ...made, zones: made.zones(lead, lowest) }
    },
  }
}

const inDb = (gain: number): number => 20 * Math.log10(gain)
const gain = (db: number): number => 10 ** (db / 20)

/** What is made of some numbers, made once of the same ones: hearing a sound is most of what these tests do. */
function once(make: (...of: number[]) => Float32Array): (...of: number[]) => Float32Array {
  const made = new Map<string, Float32Array>()
  return (...of) => {
    const sound = made.get(String(of)) ?? make(...of)
    made.set(String(of), sound)
    return sound
  }
}
const heardOf = new Map<Float32Array, HeardSound>()
function heardIn(sound: Float32Array): HeardSound {
  const heard = heardOf.get(sound) ?? hearSound([sound], RATE)
  heardOf.set(sound, heard)
  return heard
}

/** A note that is held from its first moment to its last, so many dB from a tenth of full scale. */
const held = once((note, db = 0, seconds = 2) => tone(seconds, hertz(note), [[1, gain(db - 20)]]))
/** A bow: a breath of it alone for a fifth of a second, and then its note, which comes in over a tenth. */
const BOW_SEC = 0.2
const bowed = once((note, db = 0, seconds = 2.5) => {
  const sound = shaped(held(note, db, seconds), (sec) => Math.min(1, sec / 0.1))
  return laid(BOW_SEC + seconds, [
    [0, noise(BOW_SEC + seconds, gain(db - 45))],
    [BOW_SEC, sound],
  ])
})
/** A string that is struck or plucked, which has died away after so many seconds. */
const struck = once((note, db = 0, seconds = 3) =>
  shaped(tone(seconds, hertz(note), harmonics(1, 4)), (sec) => gain(db - 20) * dying(seconds)(sec)),
)
/** A short stroke of a bow. */
const short = once((note, db = 0) =>
  shaped(held(note, db, 0.5), (sec) => Math.min(1, sec / 0.04, (0.5 - sec) / 0.2)),
)

// --- How loud -----------------------------------------------------------------------

describe('how loud the recordings of an instrument are', () => {
  /** Off by as much to one side of the middle as to the other, so that nothing of it is a rise over the keys. */
  const KEYS = [48, 54, 60, 66, 72]
  const OFF = [0, 8, -6, 8, 0]
  /** How far each gain brings its recording from the level that it has by its making. */
  const levels = (zones: readonly InstrumentZone[], made: readonly number[]): number[] =>
    zones.map(({ gainDb = 0 }, i) => made[i] + gainDb)
  const spread = (values: readonly number[]): number => Math.max(...values) - Math.min(...values)

  it('is the same for each note and from layer to layer', () => {
    // The soft layer is 14 dB under the other, and as uneven as that.
    const made = [...OFF, ...OFF.map((db) => db - 14)]
    const { zones } = instrumentOf(
      'winds',
      made.map((db, i) => ({
        ...{ note: KEYS[i % 5], sound: held(KEYS[i % 5], db) },
        zone: i < 5 ? { lowVelocity: 64 } : { highVelocity: 63 },
      })),
    ).ready()
    // What the ear weighs otherwise between 130 and 520 Hz is under half a dB.
    expect(spread(levels(zones, made))).toBeLessThan(0.5)
  })

  it('is 20 dB under full scale, unless one of them would have to be turned up by more than 24', () => {
    const gains = (made: readonly number[]): number[] => {
      const { zones } = instrumentOf(
        'winds',
        made.map((db, i) => ({ note: 81 + i, sound: held(81 + i, db) })),
      ).ready()
      return zones.map(({ gainDb = 0 }) => gainDb)
    }
    // A tone near 1 kHz of a tenth of full scale in one channel is at -23 LUFS.
    for (const up of gains([0, 0, 0, 0, 0])) expect(Math.abs(up - 3)).toBeLessThan(0.3)
    const [, , weak, ...others] = gains([0, 0, -40, 0, 0])
    expect(weak).toBeCloseTo(24, 6)
    for (const up of others) expect(Math.abs(up - (24 - 40))).toBeLessThan(0.3)
  })

  it('still rises towards the low keys where the instrument does, without what is uneven in it', () => {
    const wide = KEYS.map((note, i) => ({ note, db: OFF[i] / 4 - 0.2 * (note - 60) }))
    const narrow = [60, 62, 64, 66, 68].map((note) => ({ note, db: -0.2 * (note - 64) }))
    // The same by what its file says of recordings that are all as loud.
    const said = KEYS.map((note) => ({ note, db: 0, zone: { gainDb: -0.2 * (note - 60) } }))
    for (const rising of [wide, narrow, said]) {
      const { zones } = instrumentOf(
        'winds',
        rising.map(({ db, ...one }) => ({ ...one, sound: held(one.note, db) })),
      ).ready()
      const at = levels(
        zones,
        rising.map(({ db }) => db),
      )
      for (const [i, { note }] of rising.entries()) {
        expect(Math.abs(at[i] - at[2] + 0.2 * (note - rising[2].note))).toBeLessThan(0.5)
      }
      // The one in the middle is as loud as all are where nothing rises: 3 dB more than it was made.
      expect(Math.abs(at[2] - 3)).toBeLessThan(1)
    }
  })

  it('is no rise where its low keys have a soft layer alone, and its high ones a hard one', () => {
    const made = [-14, -14, -14, 0, 0, 0]
    const { zones } = instrumentOf(
      'winds',
      [48, 54, 60, 60, 66, 72].map((note, i) => ({
        ...{ note, sound: held(note, made[i]) },
        zone: i < 3 ? { highVelocity: 63 } : { lowVelocity: 64 },
      })),
    ).ready()
    expect(spread(levels(zones, made))).toBeLessThan(0.5)
  })

  it('rises by no more than a quarter of a dB for each key', () => {
    for (const steep of [-0.6, 0.6]) {
      const rising = KEYS.map((note) => steep * (note - 60))
      const { zones } = instrumentOf(
        'winds',
        rising.map((db, i) => ({ note: KEYS[i], sound: held(KEYS[i], db) })),
      ).ready()
      const at = levels(zones, rising)
      // The ear weighs the highest of these notes by a dB more than the lowest.
      expect(Math.abs(at[4] - at[0] - 24 * 0.25 * Math.sign(steep))).toBeLessThan(1)
    }
  })

  it('is that of the whole of it where it goes on, whatever is louder for a moment', () => {
    /** Every other one has a knock in it. */
    const knocked = once((note, i) =>
      shaped(held(note, OFF[i]), (sec) => (i % 2 === 1 && sec > 1 && sec < 1.05 ? gain(10) : 1)),
    )
    for (const family of ['winds', 'organ'] as const) {
      const { zones } = instrumentOf(
        family,
        KEYS.map((note, i) => ({ note, sound: knocked(note, i) })),
      ).ready()
      expect(spread(levels(zones, OFF)), family).toBeLessThan(1.5)
    }
  })

  it('is that of its loudest moment where it dies away, however it rings after that', () => {
    /** A string that is down by so many dB in a moment, and rings on from there. */
    const ringing = once((note, db, down) =>
      shaped(
        tone(3, hertz(note), harmonics(1, 4)),
        (sec) => gain(db - 20) * Math.max(gain(-down), dying(0.6)(sec)) * dying(6)(sec),
      ),
    )
    for (const family of ['piano', 'strings'] as const) {
      const { zones } = instrumentOf(
        family,
        KEYS.map((note, i) => ({ note, sound: ringing(note, OFF[i], i % 2 === 1 ? 20 : 8) })),
      ).ready()
      expect(spread(levels(zones, OFF)), family).toBeLessThan(0.5)
    }
  })

  it('is told by the loudest moment where one is too short for its loudness', () => {
    const made = [0, 10, -5]
    const instrument = instrumentOf(
      'winds',
      made.map((db, i) => ({ note: 60 + i, sound: held(60 + i, db, i === 1 ? 0.3 : 2) })),
    )
    expect(instrument.heard.get('take 1')?.lufs).toBeNull()
    expect(spread(levels(instrument.ready().zones, made))).toBeLessThan(0.5)
  })

  it('leaves what a file says of it, once it was heard', () => {
    const made = [0, 0, 0]
    const { zones } = instrumentOf(
      'winds',
      made.map((db, i) => ({
        ...{ note: 60 + 6 * i, sound: held(60 + 6 * i, db) },
        zone: { gainDb: [0, 9, 0][i] },
      })),
    ).ready()
    expect(spread(levels(zones, made))).toBeLessThan(0.5)
  })

  it('has a note that is struck twice as hard 9 dB louder', () => {
    const { strike, settings } = instrumentOf('winds', [{ note: 60, sound: held(60) }]).ready()
    expect(inDb(strike(1) / strike(0.5))).toBeCloseTo(9, 1)
    expect(inDb(strike(0.5) / strike(0.25))).toBeCloseTo(9, 1)
    expect(strike(1)).toBe(1)
    // All of it is left to the sampler.
    expect(settings.velocity).toBe(1)
  })

  /** Which of the layers of one key a note plays that is written so hard. */
  const layersPlayed = (
    layers: readonly (readonly [low: number, high: number])[],
    touch?: number,
  ) => {
    const sound = held(60, 0, 0.5)
    const { zones, strike } = instrumentOf(
      'winds',
      layers.map(([lowVelocity, highVelocity]) => ({
        ...{ note: 60, sound },
        zone: { lowVelocity, highVelocity },
      })),
    ).ready(0.25, 60, touch)
    // The sampler turns one round that ends before it starts, and would play it over another.
    for (const { lowVelocity = 0, highVelocity = 127 } of zones) {
      expect(highVelocity).toBeGreaterThanOrEqual(lowVelocity)
    }
    return (velocity: number): number[] => {
      const asked = Math.round(127 * strike(velocity / 127))
      return zones.flatMap(({ sound: id, lowVelocity = 0, highVelocity = 127 }) =>
        lowVelocity <= asked && asked <= highVelocity ? [Number(id.slice(5))] : [],
      )
    }
  }

  it('has a stroke play the layer it did', () => {
    const layers = [
      [0, 40],
      [41, 90],
      [91, 127],
    ] as const
    const played = layersPlayed(layers)
    for (let velocity = 1; velocity <= 127; velocity += 1) {
      expect(played(velocity), `at ${velocity}`).toEqual([
        layers.findIndex(([low, high]) => low <= velocity && velocity <= high),
      ])
    }
  })

  it('has every stroke play one layer, however thin they are', () => {
    const played = layersPlayed(Array.from({ length: 64 }, (_, i) => [2 * i, 2 * i + 1] as const))
    for (let velocity = 1; velocity <= 127; velocity += 1) {
      const [layer, ...more] = played(velocity)
      expect(more, `at ${velocity}`).toEqual([])
      // Soft strokes lie so near each other that a layer between them has none.
      expect(Math.abs(layer - Math.floor(velocity / 2)), `at ${velocity}`).toBeLessThanOrEqual(2)
    }
  })

  describe('where it is asked how much louder harder is', () => {
    const SOFT = { highVelocity: 60 }
    const HARD = { lowVelocity: 61 }

    it('is that, and nothing else about it changes', () => {
      // Two layers that were recorded 13 dB apart.
      const winds = instrumentOf('winds', [
        { note: 60, sound: held(60, -13), zone: SOFT },
        { note: 60, sound: held(60), zone: HARD },
      ])
      const usual = winds.ready()
      for (const touch of [0.5, 1, 2.5]) {
        const { strike, settings, zones, swells } = winds.ready(0.25, 60, touch)
        expect(inDb(strike(1) / strike(0.5)), `${touch}`).toBeCloseTo(touch * inDb(2), 6)
        expect({ settings, swells }).toEqual({ settings: usual.settings, swells: usual.swells })
        const without = (those: readonly PlayedZone[]) =>
          those.map(({ lowVelocity: _, highVelocity: __, ...zone }) => zone)
        expect(without(zones)).toEqual(without(usual.zones))
      }
    })

    it('has a stroke play the layer it did, or that of one which is the same stroke to the sampler', () => {
      const layers = [
        [0, 40],
        [41, 90],
        [91, 127],
      ] as const
      const velocities = Array.from({ length: 127 }, (_, i) => i + 1)
      // From 3 dB between pp and ff to 40.
      for (const touch of [0.28, 0.5, 1, 2, 3.77]) {
        const played = layersPlayed(layers, touch)
        const asked = (velocity: number): number => Math.round(127 * (velocity / 127) ** touch)
        for (const velocity of velocities) {
          const same = velocities.filter((other) => asked(other) === asked(velocity))
          const [layer, ...more] = played(velocity)
          expect(more, `${velocity} at ${touch}`).toEqual([])
          const those = same.map((one) =>
            layers.findIndex(([low, high]) => low <= one && one <= high),
          )
          expect(those, `${velocity} at ${touch}`).toContain(layer)
          // Six of them at the most are one stroke, but for the softest.
          if (velocity > 40) expect(same.length, `${velocity} at ${touch}`).toBeLessThan(7)
        }
      }
    })

    /** How loud all that sounds of a key is, in dB, for a stroke that is written so hard. */
    const loudAt = (
      { zones, heard, ready }: Instrument,
      touch: number,
      note: number,
      velocity: number,
    ): number => {
      const { strike, settings, zones: played } = ready(0.25, 60, touch)
      expect(settings.velocity).toBe(1)
      const asked = strike(velocity / 127)
      const at = Math.round(127 * asked)
      const powers = played.flatMap(
        ({ sound, lowNote, highNote, lowVelocity = 0, highVelocity = 127, gainDb = 0 }) => {
          if (note < lowNote || note > highNote || at < lowVelocity || at > highVelocity) return []
          const { loudestDb } = heard.get(sound) ?? {}
          return [10 ** (((loudestDb ?? 0) + gainDb) / 10)]
        },
      )
      expect(powers.length, `${zones.length}`).toBeGreaterThan(0)
      return inDb(asked) + 10 * Math.log10(powers.reduce((sum, power) => sum + power, 0))
    }

    it('is that also for what sounds together, which is as loud as it was recorded otherwise', () => {
      // Near and far, each soft and hard, and the far one twelve and five dB under the other.
      const levels = [
        { db: -20, zone: SOFT },
        { db: -32, zone: SOFT },
        { db: 0, zone: HARD },
        { db: -5, zone: HARD },
      ]
      for (const family of ['piano', 'strings'] as const) {
        const both = instrumentOf(
          family,
          levels.map(({ db, zone }) => ({ note: 60, sound: struck(60, db), zone })),
        )
        for (const touch of [0.5, 2]) {
          const from = (velocity: number): number =>
            loudAt(both, touch, 60, 127) - loudAt(both, touch, 60, velocity)
          for (const velocity of [20, 60, 61, 100]) {
            const wide = touch * inDb(127 / velocity)
            expect(from(velocity), `${family} ${velocity} at ${touch}`).toBeCloseTo(wide, 1)
          }
        }
        const gains = both.ready(0.25, 60, 2).zones.map(({ gainDb = 0 }) => gainDb)
        expect(gains[0]).toBeCloseTo(gains[1], 6)
        expect(gains.slice(2)).toEqual([0, 0])
        // The soft ones are played up to 60 and the hard ones from 61 on, as they are otherwise.
        for (const touch of [0.5, 2]) {
          const { strike, zones } = both.ready(0.25, 60, touch)
          const asked = (velocity: number): number => Math.round(127 * strike(velocity / 127))
          const highest = zones.map(({ highVelocity }) => highVelocity)
          expect(highest).toEqual([asked(60), asked(60), 127, 127])
          const lowest = zones.map(({ lowVelocity }) => lowVelocity)
          expect(lowest).toEqual([0, 0, asked(60) + 1, asked(60) + 1])
        }
      }
    })

    it('is that for each of a set of effects, which stay as loud beside each other as they were made', () => {
      const set = instrumentOf('impact', [
        { note: 60, sound: struck(60, -10), zone: SOFT },
        { note: 60, sound: struck(60, 0), zone: HARD },
        { note: 62, sound: struck(62, -15) },
      ])
      const full = [60, 62].map((note) => loudAt(set, 1, note, 127))
      expect(full[0] - full[1]).toBeCloseTo(15, 0)
      for (const note of [60, 62]) {
        const wide = loudAt(set, 1, note, 127) - loudAt(set, 1, note, 40)
        expect(wide, `${note}`).toBeCloseTo(inDb(127 / 40), 1)
      }
    })

    it('is that for an instrument of which nothing was heard', () => {
      const zones = [{ sound: 'gone', rootNote: 60, lowNote: 0, highNote: 127 }]
      const family = { value: 'strings', from: 'name', sure: 1 } as const
      const { strike, settings } = playable({ zones, family }, () => undefined, 2)
      expect(inDb(strike(1) / strike(0.5)) * settings.velocity).toBeCloseTo(2 * inDb(2), 6)
    })
  })
})

// --- In tune ------------------------------------------------------------------------

describe('how an instrument is tuned', () => {
  /** What is done to a recording that was made so many cents off its note. */
  const tuned = (cents: number, over: Partial<Recorded> = {}): number => {
    const recording = { note: 60, sound: held(60 + cents / 100), ...over }
    return instrumentOf('winds', [recording]).ready().zones[0].tuneCents ?? 0
  }

  it('is set right by what was heard, to a cent or two', () => {
    for (const cents of [-50, -20, 20, 50]) {
      expect(Math.abs(tuned(cents) + cents), `${cents} cents off`).toBeLessThan(2)
    }
  })

  it('is set right in whatever octave it was heard: makers count those in two ways', () => {
    for (const octaves of [-1, 1, 2]) {
      expect(Math.abs(tuned(1200 * octaves + 20) + 20), `${octaves} octaves up`).toBeLessThan(2)
    }
  })

  it('is left where nobody hears that it is off, and where another note was heard', () => {
    for (const cents of [0, 2, -2, 80, -100, 1200]) expect(tuned(cents), `${cents} cents`).toBe(0)
  })

  it('is left where its pitch was not surely heard', () => {
    const heard = (sure: number) => tuned(20, { heard: { pitch: { value: 60.2, sure } } })
    expect(heard(0.5)).toBe(0)
    expect(heard(0.9)).toBeCloseTo(-20, 6)
    expect(tuned(20, { heard: { pitch: null } })).toBe(0)
  })

  it('is what was heard where its file says otherwise', () => {
    // The file is right about a recording that is off.
    expect(tuned(-20, { zone: { tuneCents: 20 } })).toBeCloseTo(20, 0)
    // And wrong about one that is not.
    expect(Math.abs(tuned(0, { zone: { tuneCents: 30 } }))).toBeLessThan(2)
    // Nothing was heard that could say so.
    expect(tuned(0, { zone: { tuneCents: 30 }, heard: { pitch: null } })).toBe(30)
  })

  it('is told by the rest of its note where its own pitch was not surely heard', () => {
    type Heard = readonly [cents: number, sure: number, own?: number]
    const layers = (note: number, all: readonly Heard[]): Recorded[] =>
      all.map(([cents, sure, tuneCents], i) => ({
        ...{ note, sound: held(note), heard: { pitch: { value: note + cents / 100, sure } } },
        zone: { lowVelocity: 20 * i, highVelocity: 20 * i + 19, tuneCents },
      }))
    const { zones } = instrumentOf('winds', [
      // What is surely heard is 30 cents off in the middle. Of the others one was heard a fifth
      // up, and one is tuned by its file beside that.
      ...layers(60, [
        [28, 0.9],
        [30, 0.9],
        [34, 0.9],
        [11, 0.4],
        [730, 0.9],
        [0, 0.1, 5],
      ]),
      // The rest of this one is in tune, that of the next is flat, and of the last there is no more.
      ...layers(67, [
        [1, 0.9],
        [20, 0.4],
      ]),
      ...layers(72, [
        [-20, 0.9],
        [5, 0.4],
      ]),
      ...layers(74, [[20, 0.4]]),
    ]).ready()
    const cents = zones.map(({ tuneCents = 0 }) => tuneCents)
    expect(cents).toEqual([-28, -30, -34, -30, -30, -25, 0, 0, 20, 20, 0])
  })

  /** Some waves of a note in a whole number of frames, which go round from the first or after some more of them. */
  const round = (note: number, waves: number, before = 0, over: Partial<InstrumentZone> = {}) => {
    const frames = Math.round((waves * RATE) / hertz(note))
    const loop = { startFrame: before * frames, endFrame: (before + 1) * frames }
    const sound = tone(loop.endFrame / RATE, (waves * RATE) / frames, harmonics(1, 6))
    // So many frames go round, with so many waves in them: that is what is heard for as long as it is held.
    const off = 1200 * Math.log2((waves * RATE) / frames / hertz(note))
    const [{ tuneCents = 0 }] = instrumentOf('synth', [{ note, sound, zone: { loop, ...over } }])
      .ready()
      .zones.slice(0, 1)
    return { off, tuneCents }
  }

  it('is told by how long a few waves are that go round: too short a sound to be heard well', () => {
    for (const [note, waves] of [1, 4].flatMap((waves) =>
      [23, 28, 45, 58, 70, 73, 79, 90].map((note) => [note, waves] as const),
    )) {
      const { off, tuneCents } = round(note, waves)
      const what = `${waves} waves at ${note}`
      if (Math.abs(off) < 4) expect(tuneCents, what).toBe(0)
      else expect(tuneCents, what).toBeCloseTo(-off, 1)
    }
    // One wave at 73 is 79.55 frames long, and 80 of them are nearly 10 cents lower.
    expect(round(73, 1).tuneCents).toBeCloseTo(9.76, 1)
    // A file can have seen to that itself.
    expect(round(73, 1, 0, { tuneCents: 9.6 }).tuneCents).toBe(9.6)
    expect(round(73, 1, 0, { tuneCents: -20 }).tuneCents).toBeCloseTo(9.76, 1)
    // It goes round where its sound ends, also where its loop is said to end a frame later.
    const late = { loop: { startFrame: 0, endFrame: 81 } }
    expect(round(73, 1, 0, late).tuneCents).toBeCloseTo(9.76, 1)
    // A softer take of the same note of which nothing is known is as far off.
    const wave = tone(80 / RATE, RATE / 80, harmonics(1, 6))
    const takes = instrumentOf('synth', [
      { note: 73, sound: wave, zone: { ...{ lowVelocity: 64 }, loop: late.loop } },
      { note: 73, sound: noise(0.5), zone: { highVelocity: 63 } },
    ]).ready().zones
    for (const { tuneCents } of takes) expect(tuneCents).toBeCloseTo(9.76, 1)
  })

  it('is told by what was heard where more comes before that, or there are more waves than can be told apart', () => {
    // A tenth of a second before it is what is heard of a note as well.
    const heard = { pitch: { value: 60.3, sure: 0.9 } }
    const frames = Math.round((2 * RATE) / hertz(60))
    const after = (startFrame: number) => {
      const zone = { loop: { startFrame, endFrame: startFrame + frames } }
      return tuned(0, { zone, heard })
    }
    // Two waves of it are 337.1 frames long: as good as in tune.
    expect(frames).toBe(337)
    expect(after(0.09 * RATE)).toBe(0)
    expect(after(0.11 * RATE)).toBe(-30)
    const waves = (count: number) => {
      const zone = { loop: { startFrame: 0, endFrame: Math.round((count * RATE) / hertz(60)) } }
      return tuned(0, { zone, heard })
    }
    expect(waves(13)).toBe(0)
    expect(waves(40)).toBe(-30)
    // Half a wave goes round an octave over the note: it is not that note which is out of tune.
    expect(waves(0.5)).toBe(-30)
    expect(waves(1.5)).toBe(-30)
  })
})

// --- More than one take -------------------------------------------------------------

describe('the takes of a short note', () => {
  const keys = [60, 62, 64, 66, 68, 70]
  const played = (recordings: readonly Recorded[], note: number): InstrumentZone[] =>
    instrumentOf('strings', recordings)
      .ready()
      .zones.filter(({ lowNote, highNote }) => lowNote <= note && note <= highNote)
      .sort((a, b) => (a.turn?.position ?? 0) - (b.turn?.position ?? 0))

  it('are four, of which the others are of the notes beside it', () => {
    const takes = played(
      keys.map((note) => ({ note, sound: short(note) })),
      64,
    )
    // Its own comes first, and then the nearest to it.
    expect(takes.map(({ rootNote }) => rootNote)).toEqual([64, 62, 66, 60])
    expect(takes.map(({ turn }) => turn?.position)).toEqual([1, 2, 3, 4])
    expect(new Set(takes.map(({ turn }) => turn?.group)).size).toBe(1)
    expect(takes.every(({ turn }) => turn?.of === 4)).toBe(true)
  })

  it('are in turn for each note by itself', () => {
    const { zones } = instrumentOf(
      'strings',
      keys.map((note) => ({ note, sound: short(note) })),
    ).ready()
    const groups = keys.map((key) => zones.find(({ lowNote }) => lowNote === key)?.turn?.group ?? 0)
    expect(new Set(groups).size).toBe(keys.length)
    // The sampler counts them from 1 on, and has one that is under it sound together.
    for (const group of groups) expect(group).toBeGreaterThanOrEqual(1)
  })

  it('are no more than there are within five semitones', () => {
    const takes = played(
      [60, 65, 66].map((note) => ({ note, sound: short(note) })),
      60,
    )
    expect(takes.map(({ rootNote }) => rootNote)).toEqual([60, 65])
    expect(takes[0].turn?.of).toBe(2)
  })

  it('are of the notes nearest to the middle of its keys, wherever in them its own is', () => {
    const over = (note: number, lowNote: number, highNote: number): Recorded => ({
      ...{ note, sound: short(note), zone: { lowNote, highNote } },
    })
    // One is three semitones from its own note and nine from its highest key.
    const takes = played([over(57, 54, 59), over(60, 60, 66), over(67, 67, 72)], 60)
    expect(takes.map(({ rootNote }) => rootNote)).toEqual([60, 67])
  })

  it('are by turns its own and one that is borrowed, and of its own layer', () => {
    const recordings = keys.flatMap((note) =>
      [1, 2].flatMap((position): Recorded[] =>
        [0, 64].map((lowVelocity) => ({
          ...{ note, sound: short(note) },
          zone: {
            ...{ lowVelocity, highVelocity: lowVelocity + 63 },
            turn: { group: 2 * note + lowVelocity, position, of: 2 },
          },
        })),
      ),
    )
    const all = played(recordings, 64)
    const layers = new Set(all.map(({ lowVelocity }) => lowVelocity))
    expect(layers.size).toBe(2)
    for (const layer of layers) {
      const takes = all.filter(({ lowVelocity }) => lowVelocity === layer)
      expect(takes.map(({ rootNote }) => rootNote === 64)).toEqual([true, false, true, false])
      expect(new Set(takes.map(({ sound }) => sound)).size).toBe(4)
      // What is borrowed is as hard as its own.
      const numbers = takes.map(({ sound }) => Number(sound.slice(5)))
      expect(new Set(numbers.map((number) => number % 2)).size).toBe(1)
    }
  })

  it('are its own where it has enough of them', () => {
    const recordings = [60, 61].flatMap((note) =>
      [1, 2, 3, 4, 5].map((position) => ({
        ...{ note, sound: short(note) },
        zone: { turn: { group: note, position, of: 5 } },
      })),
    )
    const takes = played(recordings, 60)
    expect(takes.map(({ sound }) => sound)).toEqual([0, 1, 2, 3, 4].map((i) => `take ${i}`))
  })

  it('are its own alone where its keys are no notes: what is beside a cry is another cry', () => {
    /** It falls by an octave, so it is at no note, and nothing says that one is the other a key higher. */
    const falling = (note: number): Float32Array => {
      const out = new Float32Array(0.5 * RATE)
      let phase = 0
      for (let i = 0; i < out.length; i += 1) {
        out[i] = 0.1 * Math.sin(phase)
        phase += (2 * Math.PI * hertz(note + 6 - (24 * i) / RATE)) / RATE
      }
      return out
    }
    const { zones } = instrumentOf(
      'voice',
      keys.map((note) => ({ note, sound: falling(note) })),
    ).ready()
    expect(zones.map(({ rootNote }) => rootNote)).toEqual(keys)
    expect(zones.every(({ turn }) => turn === undefined)).toBe(true)
  })

  it('are borrowed where most of its recordings are surely of their notes, in whatever octave', () => {
    /** How many takes a note has where so many of the six are heard to be so far from their notes, so surely. */
    const takes = (count: number, off: number, sure = 1): number =>
      played(
        keys.map((note, i) => ({
          ...{ note, sound: short(note) },
          heard: { pitch: i < count ? { value: note + off, sure } : null },
        })),
        64,
      ).length
    for (const off of [0, -0.2, 11.8, 12.2, 24, -12]) expect(takes(6, off), `${off}`).toBe(4)
    // A fifth over it is another note, and so it is with an octave between.
    for (const off of [7, 19, -5, 1]) expect(takes(6, off), `${off}`).toBe(1)
    expect(takes(6, 0, 0.5)).toBe(1)
    expect([takes(4, 0), takes(3, 0), takes(2, 0)]).toEqual([4, 1, 1])
  })

  it('are those it has for a note that is held', () => {
    const { zones } = instrumentOf(
      'strings',
      keys.map((note) => ({ note, sound: bowed(note) })),
    ).ready()
    expect(zones).toHaveLength(keys.length)
    expect(zones.every(({ turn }) => turn === undefined)).toBe(true)
  })
})

// --- When it speaks -----------------------------------------------------------------

/** A bow that is on its string for so long before its note is there, which it is at once. */
const after = once((sec) =>
  laid(2, [
    [0, noise(2, gain(-45))],
    [sec, held(60, 0, 2 - sec)],
  ]),
)

describe('where a recording starts', () => {
  const startOf = (sound: Float32Array, lead: number, zone: Partial<InstrumentZone> = {}) => {
    const { zones } = instrumentOf('strings', [{ note: 60, sound, zone }]).ready(lead)
    const [{ startFrame = 0, leadSec }] = zones
    return { sec: startFrame / RATE, lead: leadSec }
  }

  it('is just before it begins, where silence comes first', () => {
    const { sec, lead } = startOf(laid(3, [[0.5, held(60)]]), 0.25)
    expect(sec).toBeLessThan(0.5)
    expect(sec).toBeGreaterThan(0.49)
    expect(lead).toBeLessThan(0.015)
  })

  it('is far enough before it that nothing of it is lost in how it comes in', () => {
    // Wherever it lies in the steps that it is heard in. It comes in over a thousandth of a second.
    for (const at of [0.5, 0.501, 0.502, 0.503, 0.504]) {
      const { sec } = startOf(laid(3, [[at, struck(60, 0, 2)]]), 0.25)
      expect(at - sec, `at ${at}`).toBeGreaterThan(0.0015)
    }
  })

  it('is its start where its note is there at once', () => {
    expect(startOf(held(60), 0.25)).toEqual({ sec: 0, lead: 0 })
  })

  it('is its start where it was heard before anybody asked when it speaks', () => {
    const { zones } = instrumentOf('strings', [
      { note: 60, sound: bowed(60), heard: { beginSec: undefined, speaksSec: undefined } },
    ]).ready()
    expect(zones.map(({ startFrame, leadSec }) => [startFrame, leadSec])).toEqual([[0, 0]])
  })

  it('is where the bow begins, or as long before the note is heard as there is time for', () => {
    // It is 10 dB under its loudest a third of the way through the tenth of a second it comes in over.
    const speaks = BOW_SEC + 0.1 * gain(-10)
    const whole = startOf(bowed(60), 0.25)
    expect(whole.sec).toBe(0)
    expect(Math.abs(whole.lead - speaks)).toBeLessThan(0.012)
    for (const lead of [0.02, 0.05, 0.1]) {
      const cut = startOf(bowed(60), lead)
      expect(Math.abs(cut.lead - lead)).toBeLessThan(0.001)
      expect(Math.abs(cut.sec + cut.lead - speaks)).toBeLessThan(0.012)
    }
  })

  it('is no earlier than where its zone has it start', () => {
    const startFrame = Math.round(0.3 * RATE)
    expect(startOf(bowed(60), 0.25, { startFrame })).toEqual({ sec: 0.3, lead: 0 })
    // Then another take of its note has as little before it: it starts where it speaks.
    const [whole, cut] = instrumentOf(
      'strings',
      [{}, { startFrame }].map((zone, i): Recorded => ({
        ...{ note: 60, sound: bowed(60) },
        zone: { ...zone, turn: { group: 1, position: i + 1, of: 2 } },
      })),
    ).ready().zones
    expect([whole.leadSec, cut.leadSec].map((lead) => lead.toFixed(3))).toEqual(['0.000', '0.000'])
    expect(Math.abs((whole.startFrame ?? 0) / RATE - (BOW_SEC + 0.03))).toBeLessThan(0.012)
    expect(cut.startFrame).toBe(startFrame)
  })

  it('is never past where it begins to go round', () => {
    const slow = shaped(held(60, 0, 3), (sec) => Math.min(1, sec / 0.8))
    const loop = { startFrame: 0.1 * RATE, endFrame: 2 * RATE }
    const { sec } = startOf(slow, 0.02, { loop })
    expect(sec).toBe(0.1)
  })

  it('is counted from where its zone has it start, in the silence before its note', () => {
    const sound = laid(4, [[1, bowed(60)]])
    const from = (zone: Partial<InstrumentZone>) => {
      const { zones, slurs } = instrumentOf('strings', [{ note: 60, sound, zone }]).ready()
      return [zones[0], slurs?.zones[0]].map((one) => (one?.startFrame ?? 0) / RATE)
    }
    const startFrame = 0.4 * RATE
    const [struck, goneOnTo] = from({ startFrame })
    expect(Math.abs(struck - 1)).toBeLessThan(0.012)
    expect(goneOnTo).toBeGreaterThan(1 + BOW_SEC + 0.08)
    expect(goneOnTo).toBeLessThan(1 + BOW_SEC + 0.2)
    // So is where it goes round, and one that does so from before its start still has that start.
    const round = (sec: number) => ({ startFrame: sec * RATE, endFrame: 3 * RATE })
    expect(from({ startFrame, loop: round(1.1) })[1]).toBe(1.1)
    expect(from({ startFrame, loop: round(0.2) })).toEqual([0.4, 0.4])
  })

  it('is as late as the lowest of its notes needs, which goes by the slowest', () => {
    const leadAt = (note: number, lowest: number, zone: Partial<InstrumentZone>): number => {
      const [one] = instrumentOf('strings', [{ note: 60, sound: bowed(60), zone }]).ready(
        0.1,
        lowest,
      ).zones
      return one.leadSec / speedOf(one, note)
    }
    const all = { lowNote: 0, highNote: 127 }
    for (const note of [36, 48, 60, 72]) expect(leadAt(note, note, all)).toBeCloseTo(0.1, 3)
    expect(leadAt(60, 36, all)).toBeCloseTo(0.1 / 4, 3)
    // A note that is lower than its keys is for another recording.
    expect(leadAt(57, 36, { lowNote: 57, highNote: 63 })).toBeCloseTo(0.1, 3)
  })

  it('has all takes of a note as long in speaking, so that their turns come as they are written', () => {
    const takes = [0.05, 0.2, 0.12].map((sec, i): Recorded => ({
      ...{ note: 60, sound: after(sec) },
      zone: { lowNote: 55, highNote: 65, turn: { group: 1, position: i + 1, of: 3 } },
    }))
    const at = (lead: number) => instrumentOf('strings', takes).ready(lead).zones
    // As the one that has the least before it, or as there is time for.
    for (const [lead, least] of [
      [0.25, 0.05],
      [0.02, 0.02],
    ]) {
      for (const { leadSec, startFrame = 0, sound } of at(lead)) {
        expect(Math.abs(leadSec - least), `${sound} at ${lead}`).toBeLessThan(0.012)
        const speaks = [0.05, 0.2, 0.12][Number(sound.slice(5))]
        expect(Math.abs(startFrame / RATE + leadSec - speaks)).toBeLessThan(0.012)
      }
      expect(new Set(at(lead).map(({ leadSec }) => leadSec.toFixed(4))).size).toBe(1)
    }
  })

  it('has a take that goes by faster start as much further before its note', () => {
    const takes = [60, 64].map((rootNote, i): Recorded => ({
      ...{ note: rootNote, sound: bowed(rootNote) },
      zone: { rootNote, lowNote: 60, highNote: 60, turn: { group: 1, position: i + 1, of: 2 } },
    }))
    const [own, higher] = instrumentOf('strings', takes).ready(0.1).zones
    expect(own.leadSec).toBeCloseTo(0.1, 3)
    // Played four semitones down it goes by that much slower.
    expect(higher.leadSec / 2 ** (-4 / 12)).toBeCloseTo(0.1, 3)
  })

  /** Two takes of a note, the second of them recorded at another, which are over it by turns. */
  const takesOf60 = (roots: readonly number[], sounds: readonly Float32Array[]) =>
    instrumentOf(
      'strings',
      roots.map((rootNote, i): Recorded => ({
        ...{ note: rootNote, sound: sounds[i] },
        zone: { rootNote, lowNote: 60, highNote: 60, turn: { group: 1, position: i + 1, of: 2 } },
      })),
    ).ready()

  it('is as long before a note as the take has that has the least, which goes by faster higher up', () => {
    const { zones } = takesOf60([60, 55], [after(0.2), after(0.12)])
    for (const zone of zones) {
      expect(Math.abs(zone.leadSec / speedOf(zone, 60) - 0.12 / 2 ** (5 / 12))).toBeLessThan(0.012)
    }
  })

  it('is just before it begins at any speed, where silence comes first', () => {
    const [zone] = instrumentOf('strings', [
      { note: 60, sound: laid(3.2, [[0.5, bowed(60)]]), zone: { lowNote: 48, highNote: 72 } },
    ]).ready(0.25, 72).zones
    expect(Math.abs((zone.startFrame ?? 0) / RATE - 0.5)).toBeLessThan(0.012)
    expect(Math.abs(zone.leadSec - (BOW_SEC + 0.03))).toBeLessThan(0.018)
  })

  it('tells of all takes how long the slowest of them takes until it is at its full level', () => {
    const coming = (sec: number): Float32Array => shaped(held(60), (at) => Math.min(1, at / sec))
    // From 10 dB under its loudest to 1 dB under it, at half the speed for one an octave too high.
    const climb = (0.4 * (gain(-1) - gain(-10))) / 0.5
    for (const [roots, sounds] of [
      [[60, 72], [0.3, 0.4].map(coming)],
      [[72, 60], [0.4, 0.3].map(coming)],
    ] as const) {
      for (const zone of takesOf60(roots, sounds).zones) {
        expect(Math.abs(zone.climbSec / speedOf(zone, 60) - climb)).toBeLessThan(0.03)
      }
    }
  })

  it('tells how long it takes from there until it is at its full level', () => {
    const [{ leadSec, climbSec, startFrame = 0 }] = instrumentOf('strings', [
      { note: 60, sound: shaped(held(60, 0, 4), (sec) => Math.min(1, sec / 0.9)) },
    ]).ready(0.05).zones
    // It speaks where it is 10 dB under its loudest, and is at its full level 1 dB under it.
    const [speaks, full] = [0.9 * gain(-10), 0.9 * gain(-1)]
    expect(Math.abs(startFrame / RATE + leadSec - speaks)).toBeLessThan(0.02)
    expect(Math.abs(climbSec - (full - speaks))).toBeLessThan(0.05)
  })
})

// --- What it is ---------------------------------------------------------------------

describe('how an instrument is held', () => {
  const set = (
    family: SoundFamily,
    of: (note: number) => Float32Array,
    from?: Fact<SoundFamily>['from'],
  ): Instrument =>
    instrumentOf(
      family,
      [60, 64, 67].map((note) => ({ note, sound: of(note) })),
      from,
    )

  it('is at once and for as long as it dies away, where it is struck', () => {
    for (const family of ['piano', 'keys', 'guitar', 'pluck', 'mallet', 'bell', 'synth'] as const) {
      const { swells, slurs } = set(family, struck).ready()
      expect(swells, family).toBeUndefined()
      expect(slurs, family).toBeUndefined()
    }
    // Silence before it is no part of it.
    const later = once((note) => laid(3.5, [[0.5, struck(note)]]))
    for (const family of ['synth', 'strings'] as const) {
      expect(set(family, later).ready().swells, family).toBeUndefined()
    }
  })

  it('is told by how soon it is there, where its family does not say', () => {
    const coming = (sec: number) => (note: number) =>
      shaped(held(note), (at) => Math.min(1, at / sec))
    expect(set('synth', coming(0.03)).ready().swells).toBeUndefined()
    expect(set('synth', coming(0.1)).ready().swells).toBe('struck')
  })

  it('is struck as a bar is where it is a drum with a pitch: most of its recordings are for several keys', () => {
    /** A recording for so many keys each, as they are made ready. */
    const over = (family: SoundFamily, keys: readonly number[], of = struck) => {
      const { strike, ...ready } = instrumentOf(
        family,
        keys.map((count, i) => {
          const note = 48 + 5 * i
          const sound = of(note + 0.2, [0, -9, 4, 1, 0][i])
          return { note, sound, zone: { lowNote: note, highNote: note + count - 1 } }
        }),
      ).ready(0.25, 48)
      return { ...ready, half: strike(0.5) }
    }
    // Also where it is a while before its note is there, as in a roll.
    for (const of of [struck, bowed]) {
      expect(over('percussion', [5, 4, 3, 1, 1], of)).toEqual(over('mallet', [5, 4, 3, 1, 1], of))
    }
    // A kit has a sound of its own on each key, or on one for each hand, and some of them on more.
    for (const keys of [
      [2, 2, 2, 2],
      [5, 5, 1, 1],
    ]) {
      const { zones, half } = over('percussion', keys)
      expect(zones.every(({ gainDb, tuneCents }) => (gainDb ?? tuneCents) === undefined)).toBe(true)
      expect(half).toBe(0.5)
    }
  })

  it('is on a bow or a breath, where it comes in slowly', () => {
    for (const family of ['strings', 'winds', 'voice', 'unknown'] as const) {
      const { swells, slurs } = set(family, bowed).ready()
      expect(swells, family).toBe('struck')
      expect(slurs?.zones, family).toHaveLength(3)
    }
    /** Far louder for a moment than it is as a whole. */
    const leaning = (note: number): Float32Array =>
      shaped(bowed(note), (sec) => (sec > 0.3 && sec < 0.4 ? gain(9) : 1))
    /** Two seconds of which it takes more than one to be there. */
    const swelling = (note: number): Float32Array =>
      shaped(held(note), (sec) => Math.min(1, sec / 1.2))
    for (const of of [leaning, swelling]) expect(set('strings', of).ready().swells).toBe('struck')
  })

  it('is on a bow as well where its recordings were cut to begin at once', () => {
    /** A breath that begins a little louder than it goes on. */
    const blown = once((note) => shaped(held(note), (sec) => (sec < 0.1 ? gain(3) : 1)))
    for (const of of [held, blown]) {
      for (const family of ['strings', 'brass', 'winds', 'voice', 'choir', 'pad'] as const) {
        const { swells, slurs } = set(family, (note) => of(note)).ready()
        expect(swells, family).toBe('struck')
        expect(slurs, family).toBeDefined()
      }
    }
    expect(set('synth', held).ready().swells).toBeUndefined()
  })

  it('is on a bow as well where a short recording goes round', () => {
    const loop = { startFrame: 0.2 * RATE, endFrame: 0.7 * RATE }
    const { swells, settings } = instrumentOf(
      'strings',
      [60, 64, 67].map((note) => ({ note, sound: held(note, 0, 0.8), zone: { loop } })),
    ).ready()
    expect(swells).toBe('struck')
    expect(settings.release).toBeLessThan(2)
  })

  it('is on no bow where a string is plucked', () => {
    const { swells, slurs, settings } = set('strings', struck).ready()
    expect(swells).toBeUndefined()
    expect(slurs).toBeUndefined()
    // It rings as a string does that is let go of.
    expect(settings.release).toBe(set('pluck', struck).ready().settings.release)
  })

  it('is on no bow where a key is heard before its string is', () => {
    /** A hammer that is on its way for 30 ms. */
    const keyed = once((note) =>
      laid(3.03, [
        [0, noise(0.03, gain(-55))],
        [0.03, struck(note)],
      ]),
    )
    for (const family of ['piano', 'keys', 'guitar', 'pluck', 'mallet', 'bell', 'stab'] as const) {
      const { swells, slurs } = set(family, keyed).ready()
      expect(swells, family).toBeUndefined()
      expect(slurs, family).toBeUndefined()
    }
  })

  it('is as loud from its first moment to its last, where it is an organ', () => {
    const { swells, slurs } = set('organ', bowed).ready()
    expect(swells).toBeUndefined()
    expect(slurs).toBeUndefined()
  })

  it('is in strokes that are over by themselves, where they are short', () => {
    const { swells, slurs, settings } = set('strings', short).ready()
    expect(swells).toBeUndefined()
    expect(slurs).toBeUndefined()
    // Nothing of them is cut.
    expect(settings.release).toBeGreaterThanOrEqual(2)
  })

  it('rings on for as long as one of its family does', () => {
    const release = (family: SoundFamily): number => set(family, struck).ready().settings.release
    expect(release('piano')).toBeLessThan(0.6)
    expect(release('bell')).toBeGreaterThan(release('mallet'))
    expect(release('mallet')).toBeGreaterThan(release('pluck'))
    expect(release('pluck')).toBeGreaterThan(release('piano'))
  })

  it('rings on for a moment where its family is only guessed from its sound', () => {
    const release = (from: Fact<SoundFamily>['from']): number =>
      set('bell', struck, from).ready().settings.release
    // A piano can be taken for a bell, and would blur for eight seconds.
    expect(release('sound')).toBeLessThan(1)
    expect(release('person')).toBe(release('name'))
  })
})

describe('how the notes of an instrument end', () => {
  const NOTES = [60, 64, 67]
  const ends = (
    family: SoundFamily,
    of: (note: number) => Float32Array,
    over: Partial<InstrumentZone> = {},
  ): Playable['ends'] =>
    instrumentOf(
      family,
      NOTES.map((note) => ({ note, sound: of(note), zone: over })),
    ).ready().ends

  it('is by themselves, one recording each, where they are struck', () => {
    for (const family of ['piano', 'keys', 'guitar', 'mallet', 'bell', 'synth', 'strings'] as const)
      expect(ends(family, struck), family).toBe('alone')
  })

  it('is when they are let go, where a bow, a breath or a key keeps them going', () => {
    for (const family of ['strings', 'winds', 'voice', 'pad', 'organ'] as const)
      expect(ends(family, bowed), family).toBe('held')
    // Also where several notes follow each other in one recording, of which nothing more is known.
    const parts = (family: SoundFamily) =>
      instrumentOf(
        family,
        NOTES.map((note, i) => ({
          ...{ note, sound: laid(9, [[3 * i, struck(note)]]) },
          zone: { sound: 'all', startFrame: 3 * i * RATE, endFrame: 3 * (i + 1) * RATE },
        })),
      ).ready().ends
    expect([parts('winds'), parts('organ'), parts('piano')]).toEqual(['held', 'held', 'alone'])
  })

  it('is by themselves and several at once, where one key plays more than one recording', () => {
    const set = instrumentOf(
      'piano',
      NOTES.flatMap((note) => [0, -9].map((db) => ({ note, sound: struck(note, db) }))),
    )
    expect(set.ready().ends).toBe('together')
  })

  it('is as each was recorded, in a kit and in a set of effects', () => {
    for (const family of ['percussion', 'kick', 'impact', 'foley'] as const)
      expect(ends(family, struck), family).toBeUndefined()
    expect(ends('piano', struck, { pitchTrack: 0 })).toBeUndefined()
  })
})

describe('how a note of an instrument dies away', () => {
  const NOTES = [60, 64, 67]
  const diesOf = (
    family: SoundFamily,
    of: (note: number) => Float32Array = struck,
    from: Fact<SoundFamily>['from'] = 'name',
  ): Playable['dies'] =>
    instrumentOf(
      family,
      NOTES.map((note) => ({
        ...{ note, sound: of(note) },
        zone: { lowNote: note - 1, highNote: note + 1 },
      })),
      from,
    ).ready().dies

  it('is ever slower on a string and at one speed on a bar or a reed, where it is surely struck', () => {
    for (const family of ['piano', 'guitar', 'pluck', 'bell'] as const)
      expect(diesOf(family), family).toBe('slower')
    for (const family of ['mallet', 'tom', 'keys'] as const)
      expect(diesOf(family), family).toBe('evenly')
    // A harp is one of the strings.
    expect(diesOf('strings')).toBe('slower')
  })

  it('is not told where it could have been held', () => {
    for (const family of ['strings', 'winds', 'organ', 'synth', 'bass', 'pad'] as const)
      expect(diesOf(family, bowed), family).toBeUndefined()
    // An accordion has keys, and nothing of it is struck.
    expect(diesOf('keys', bowed)).toBeUndefined()
    // What was only guessed from its sound could be anything.
    expect(diesOf('piano', struck, 'sound')).toBeUndefined()
  })

  it('is told by its name alone where many notes are in one recording', () => {
    const parts = (family: SoundFamily) =>
      instrumentOf(
        family,
        NOTES.map((note, i) => ({
          ...{ note, sound: laid(9, [[3 * i, struck(note)]]) },
          zone: { sound: 'all', startFrame: 3 * i * RATE, endFrame: 3 * (i + 1) * RATE },
        })),
      ).ready().dies
    expect(
      ['piano', 'strings', 'keys', 'mallet'].map((family) => parts(family as SoundFamily)),
    ).toEqual(['slower', undefined, undefined, 'evenly'])
  })
})

describe('a note that is gone on to', () => {
  it('starts where its recording is at its full level', () => {
    const { slurs } = instrumentOf('strings', [{ note: 60, sound: bowed(60) }]).ready()
    const at = (slurs?.zones[0].startFrame ?? 0) / RATE
    // The bow alone and the whole of the climb are behind it, and most of the note is still to come.
    expect(at).toBeGreaterThan(BOW_SEC + 0.09)
    expect(at).toBeLessThan(BOW_SEC + 0.2)
    // Silence before it is left out as well.
    const later = instrumentOf('strings', [{ note: 60, sound: laid(3.5, [[0.5, bowed(60)]]) }])
    const from = (later.ready().slurs?.zones[0].startFrame ?? 0) / RATE
    expect(Math.abs(from - (0.5 + at))).toBeLessThan(0.006)
  })

  it('leaves out what its note begins with, where that is as loud as it gets', () => {
    const { slurs } = instrumentOf('brass', [
      { note: 60, sound: shaped(held(60), (sec) => (sec < 0.06 ? gain(3) : 1)) },
    ]).ready()
    const at = (slurs?.zones[0].startFrame ?? 0) / RATE
    expect(at).toBeGreaterThan(0.06)
    expect(at).toBeLessThan(0.2)
  })

  it('is as loud, as hard and as well in tune as one that is struck', () => {
    const recordings = [60, 66].flatMap((note) =>
      [0, 64].map((lowVelocity, i): Recorded => ({
        ...{ note, sound: bowed(note + 0.2, 5 * i - 5) },
        zone: { lowVelocity, highVelocity: lowVelocity + 63 },
      })),
    )
    const { zones, slurs } = instrumentOf('strings', recordings).ready()
    const said = (those: readonly InstrumentZone[] = []) =>
      those.map(({ sound, gainDb, tuneCents, lowVelocity, highVelocity }) => ({
        ...{ sound, gainDb, tuneCents, lowVelocity, highVelocity },
      }))
    expect(said(slurs?.zones)).toEqual(said(zones))
  })

  it('is at most a third of the way into its recording', () => {
    const swelling = shaped(held(60, 0, 3), (sec) => sec / 3)
    const at = (sound: Float32Array): number => {
      const { slurs } = instrumentOf('strings', [{ note: 60, sound }]).ready()
      return (slurs?.zones[0].startFrame ?? 0) / RATE
    }
    expect(at(swelling)).toBeLessThan(1.05)
    expect(at(swelling)).toBeGreaterThan(0.95)
    // That is counted from where it begins.
    expect(at(laid(3.6, [[0.6, swelling]]))).toBeGreaterThan(1.6)
  })

  it('starts where it goes round, where that comes sooner', () => {
    const loop = { startFrame: 0.05 * RATE, endFrame: 2 * RATE }
    const { slurs } = instrumentOf('strings', [
      { note: 60, sound: bowed(60), zone: { loop } },
    ]).ready()
    expect(slurs?.zones[0]).toMatchObject({ startFrame: 0.05 * RATE, loop })
    // It is still to speak then, which it does a third of the way through the tenth of a second it comes in over.
    expect(Math.abs((slurs?.zones[0].leadSec ?? 0) - (BOW_SEC + 0.03 - 0.05))).toBeLessThan(0.012)
  })

  it('speaks at once in any other', () => {
    const { slurs } = instrumentOf('strings', [{ note: 60, sound: bowed(60) }]).ready()
    expect(slurs?.zones[0].leadSec).toBe(0)
  })
})

// --- What is left as it is ----------------------------------------------------------

describe('what is left as it was recorded', () => {
  const gains = [0, -9, 4]
  const uneven = (family: SoundFamily, over: Partial<InstrumentZone> = {}): Instrument =>
    instrumentOf(
      family,
      gains.map((db, i) => ({
        ...{ note: 60 + 2 * i, sound: bowed(60.2 + 2 * i, db), zone: over },
      })),
    )

  /** What its zones are where nothing has been done to them: each starts as it is struck. */
  const untouched = ({ zones }: Pick<Instrument, 'zones'>): PlayedZone[] =>
    zones.map((zone) => ({ ...zone, leadSec: 0, climbSec: 0, loudDb: 0 }))

  it('is a kit, and a set of effects: each is as loud as it was made', () => {
    for (const family of ['percussion', 'kick', 'beat', 'impact', 'foley', 'riser'] as const) {
      const kit = uneven(family)
      const { zones, swells, slurs, strike } = kit.ready()
      expect(zones, family).toEqual(untouched(kit))
      expect(swells).toBeUndefined()
      expect(slurs).toBeUndefined()
      expect(strike(0.4)).toBe(0.4)
    }
    // An effect has no pitch, for however many keys it is.
    const crashes = instrumentOf(
      'impact',
      gains.map((db, i) => {
        const note = 60 + 4 * i
        return { note, sound: struck(note + 0.2, db), zone: { highNote: note + 3 } }
      }),
    )
    expect(crashes.ready().zones).toEqual(untouched(crashes))
  })

  it('is a drum that is on every key, however many recordings it has', () => {
    const drum = instrumentOf(
      'snare',
      [{ highVelocity: 63 }, { lowVelocity: 64 }].map((layer, i) => ({
        ...{ note: 60, sound: struck(60.2, -9 * i) },
        zone: { ...layer, lowNote: 0, highNote: 127 },
      })),
    )
    expect(drum.ready().zones).toEqual(untouched(drum))
  })

  /** How much softer one is for a stroke that is half as hard, as its sampler is set. */
  const softer = ({ settings: { velocity } }: Pick<Playable, 'settings'>): number =>
    -inDb(1 - velocity / 2)

  it('is a kit that is let ring, and is little softer for a softer stroke', () => {
    const kit = uneven('percussion').ready()
    expect(kit.settings.release).toBeGreaterThan(2)
    expect(softer(kit)).toBeLessThan(2.5)
    // So is what is the same on all of its keys, whatever it is.
    const words = uneven('voice', { highNote: 127, pitchTrack: 0 })
    expect(words.ready().zones).toEqual(untouched(words))
    expect(words.ready().settings).toEqual(kit.settings)
  })

  it('is what sounds together: one recording is as loud as it is beside the other', () => {
    const over = { lowNote: 60, highNote: 60 }
    const both = uneven('strings', over)
    const ready = both.ready()
    const said = (those: readonly InstrumentZone[]) =>
      those.map(({ sound, gainDb, tuneCents }) => ({ sound, gainDb, tuneCents }))
    expect(said(ready.zones)).toEqual(said(both.zones))
    expect(ready.strike(0.4)).toBe(0.4)
    // Still it is a bow that plays it, and how loud it gets is for whoever plays it to say.
    expect(ready.swells).toBe('whole')
    expect(ready.slurs?.zones).toHaveLength(gains.length)
    expect(softer(ready)).toBeGreaterThan(3)
    expect(ready.settings.release).toBeLessThan(1)
    const { swells, slurs } = uneven('piano', over).ready()
    expect([swells, slurs]).toEqual([undefined, undefined])
  })

  it('is what sounds together for some strokes alone: one that says nothing of them is for all', () => {
    for (const some of [{ lowVelocity: 120 }, { highVelocity: 5 }]) {
      const { swells } = instrumentOf('strings', [
        { note: 60, sound: bowed(60) },
        { note: 60, sound: bowed(60, -9), zone: some },
      ]).ready()
      expect(swells).toBe('whole')
    }
  })

  it('is what sounds together, all of which starts at once: it is heard when the first of it speaks', () => {
    const { ready } = instrumentOf(
      'strings',
      [0.2, 0.05, 0.12].map((sec) => ({ note: 60, sound: after(sec) })),
    )
    for (const [lead, start] of [
      [0.25, 0],
      [0.02, 0.03],
    ]) {
      const { zones } = ready(lead)
      expect(new Set(zones.map(({ startFrame }) => startFrame)).size).toBe(1)
      expect(Math.abs((zones[0].startFrame ?? 0) / RATE - start)).toBeLessThan(0.012)
      const first = Math.min(...zones.map(({ leadSec }) => leadSec))
      expect(Math.abs(first - (0.05 - start))).toBeLessThan(0.012)
    }
  })

  it('is what sounds together, with all that the first of it to begin has before the others', () => {
    const { zones } = instrumentOf(
      'strings',
      [after(0.2), laid(2.1, [[0.1, after(0.15)]])].map((sound) => ({ note: 60, sound })),
    ).ready()
    expect(zones.map(({ startFrame }) => startFrame)).toEqual([0, 0])
  })

  it('is what sounds together, each from where its file has it start', () => {
    // The same again a second later in a longer recording, of which its zone leaves that second out.
    const sound = laid(3, [[0.3, after(0.2)]])
    const { zones, slurs } = instrumentOf('strings', [
      { note: 60, sound },
      { note: 60, sound: laid(4, [[1, sound]]), zone: { startFrame: RATE } },
    ]).ready(0.05)
    for (const [one, later] of [zones, slurs?.zones ?? []]) {
      expect(one.startFrame).toBeGreaterThan(0.4 * RATE)
      expect((later.startFrame ?? 0) - (one.startFrame ?? 0)).toBe(RATE)
    }
  })

  it('is what sounds together, also where it has takes: each of them is as long in speaking', () => {
    const turns = [1, 1, 2, 2].map((position) => ({ turn: { group: 1, position, of: 2 } }))
    const { zones } = instrumentOf(
      'strings',
      [0.2, 0.15, 0.05, 0.1].map((sec, i) => ({ note: 60, sound: after(sec), zone: turns[i] })),
    ).ready()
    const startAndLead = zones.map(({ startFrame = 0, leadSec }) => [startFrame / RATE, leadSec])
    for (const [i, [start, lead]] of [
      [0.1, 0.1],
      [0.1, 0.05],
      [0, 0.05],
      [0, 0.1],
    ].entries()) {
      expect(Math.abs(startAndLead[i][0] - start), `start of ${i}`).toBeLessThan(0.012)
      expect(Math.abs(startAndLead[i][1] - lead), `lead of ${i}`).toBeLessThan(0.012)
    }
  })

  it('is what sounds together, all of which starts at once where it is gone on to as well', () => {
    /** The same note as two microphones have it: one that is near, and one that hears it later and slower. */
    const { slurs } = instrumentOf(
      'strings',
      [bowed(60), laid(2.7, [[0, shaped(bowed(60), (sec) => Math.min(1, sec / 0.5))]])].map(
        (sound) => ({ note: 60, sound }),
      ),
    ).ready()
    const [near, far] = slurs?.zones ?? []
    expect(near.startFrame).toBe(far.startFrame)
    expect((near.startFrame ?? 0) / RATE).toBeGreaterThan(0.4)
  })

  it('is the order of its recordings: where there are more than a sampler plays, it takes the first', () => {
    // One player after the other, each with two takes.
    const players = [1, 2, 1, 2, 1, 2].map((position, i) => ({
      ...{ lowNote: 60, highNote: 72 - (i >> 1), turn: { group: 1 + (i >> 1), position, of: 2 } },
    }))
    const stack = instrumentOf(
      'strings',
      players.map((zone) => ({ note: 60, sound: bowed(60), zone })),
    )
    const { zones, slurs } = stack.ready()
    const order = stack.zones.map(({ sound }) => sound)
    expect(zones.map(({ sound }) => sound)).toEqual(order)
    expect(slurs?.zones.map(({ sound }) => sound)).toEqual(order)
    const alike = instrumentOf(
      'strings',
      players.map((zone) => ({ note: 60, sound: bowed(60), zone: { ...zone, highNote: 72 } })),
    ).ready()
    expect(alike.zones.map(({ sound }) => sound)).toEqual(order)
    expect(alike.slurs?.zones.map(({ sound }) => sound)).toEqual(order)
  })

  it('is one whose notes follow each other in one recording: what was heard is of all of them', () => {
    const NOTES = [48, 52, 56, 60]
    const EACH = 3
    const inOne = (made: readonly number[], of = NOTES.length): Instrument => {
      const all = laid(
        EACH * NOTES.length,
        NOTES.map((note, i) => [EACH * i, bowed(note, made[i])]),
      )
      return instrumentOf(
        'strings',
        NOTES.slice(0, of).map((note, i) => ({
          ...{ note, sound: all },
          zone: { sound: 'all', startFrame: EACH * i * RATE, endFrame: EACH * (i + 1) * RATE },
        })),
      )
    }
    for (const set of [
      // It is at its loudest in the last of them, or in the first of two.
      ...[inOne([0, 2, 4, 6]), inOne([6, 4, 2, 0], 2)],
      // Of all of them the instrument plays the first alone, which can be hardly heard beside the others.
      ...[inOne([0, 2, 4, 6], 1), inOne([-40, 0, 0, 0], 1)],
    ]) {
      const { zones, swells, slurs } = set.ready()
      expect(zones).toEqual(untouched(set))
      expect([swells, slurs]).toEqual([undefined, undefined])
    }
    // Where each has a recording of its own, the file says no more than where its note is in that.
    const seconds = BOW_SEC + 2.5
    const { swells } = instrumentOf(
      'strings',
      [0, 4].map((at, i) => ({
        ...{ note: 60 + i, sound: laid(at + seconds, [[at, bowed(60 + i)]]) },
        zone: { startFrame: at * RATE, endFrame: Math.round((at + seconds) * RATE) },
      })),
    ).ready()
    expect(swells).toBe('struck')
  })

  it('is what sounds together, however many lines a file has for one note', () => {
    const zone = { sound: 'one', rootNote: 60, lowNote: 60, highNote: 60 }
    const all = Array.from({ length: 150_000 }, () => zone)
    const family = { value: 'strings', from: 'name', sure: 1 } as const
    const { swells, zones } = playable({ zones: all, family }, () => heardIn(bowed(60)))
    expect(swells).toBe('whole')
    expect(zones(0.25, 60)).toHaveLength(all.length)
  })

  it('is told from takes that go in turn, and from layers', () => {
    const turns = [1, 2, 3].map((position) => ({ turn: { group: 1, position, of: 3 } }))
    const layers = [
      { highVelocity: 40 },
      { lowVelocity: 41, highVelocity: 80 },
      { lowVelocity: 81 },
    ]
    for (const zones of [turns, layers]) {
      const { swells } = instrumentOf(
        'strings',
        gains.map((db, i) => ({ note: 60, sound: bowed(60, db), zone: zones[i] })),
      ).ready()
      expect(swells).toBe('struck')
    }
    // Two microphones, each with two takes, in one group or in one of their own.
    const turn = (group: number, position: number) => ({ turn: { group, position, of: 2 } })
    for (const zones of [
      [turn(1, 1), turn(1, 1), turn(1, 2), turn(1, 2)],
      [turn(1, 1), turn(2, 2)],
    ]) {
      const { swells } = instrumentOf(
        'strings',
        zones.map((zone) => ({ note: 60, sound: bowed(60), zone })),
      ).ready()
      expect(swells).toBe('whole')
    }
    // Two that share no more than one key, or one stroke of it.
    for (const [one, other] of [
      [{ highNote: 64 }, { lowNote: 64, highNote: 68 }],
      [{ highVelocity: 64 }, { lowVelocity: 64 }],
    ]) {
      const { swells } = instrumentOf('strings', [
        { note: 60, sound: bowed(60), zone: one },
        { note: 60, sound: bowed(60), zone: other },
      ]).ready()
      expect(swells).toBe('whole')
    }
    // In whatever order its zones are.
    expect(
      instrumentOf(
        'strings',
        [67, 64, 60].map((note) => ({ note, sound: bowed(note) })),
      ).ready().swells,
    ).toBe('struck')
  })

  it('is an instrument of which nothing was heard', () => {
    const zones = [{ sound: 'gone', rootNote: 60, lowNote: 0, highNote: 127 }]
    const family = { value: 'strings', from: 'name', sure: 1 } as const
    const { swells, strike, ...ready } = playable({ zones, family }, () => undefined)
    expect(ready.zones(0.25, 60)).toEqual(untouched({ zones }))
    expect(swells).toBeUndefined()
    expect(strike(0.4)).toBe(0.4)
  })

  it('is not a recording of nothing, or one that the library has not heard', () => {
    const sound = bowed(60)
    const { zones } = instrumentOf('strings', [
      { note: 60, sound },
      { note: 62, sound: new Float32Array(RATE) },
      { note: 64, sound: bowed(64) },
    ]).ready()
    // A key that plays silence is worse than one that plays the recording beside it.
    expect(zones.map(({ sound: id }) => id)).toEqual(['take 0', 'take 2'])
  })
})

describe('how fast a recording goes by', () => {
  it('is twice as fast an octave over its own note, and by what it is tuned', () => {
    expect(speedOf({ rootNote: 60 }, 60)).toBe(1)
    expect(speedOf({ rootNote: 60 }, 72)).toBeCloseTo(2, 9)
    expect(speedOf({ rootNote: 60, tuneCents: -1200 }, 60)).toBeCloseTo(0.5, 9)
  })

  it('is the same on every key where the pitch does not follow them, and less so where it does by half', () => {
    expect(speedOf({ rootNote: 60, pitchTrack: 0 }, 72)).toBe(1)
    expect(speedOf({ rootNote: 60, pitchTrack: 0.5 }, 84)).toBeCloseTo(2, 9)
  })
})
