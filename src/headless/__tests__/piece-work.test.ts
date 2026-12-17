// What has to be made into sound for a piece, and what of it a change leaves
// as it was.

import { beforeEach, describe, expect, it } from 'vitest'

import { type JsonObject, type JsonValue } from '../../core/json'
import { applyChange } from '../change'
import {
  type LoadedNotes,
  type PartSound,
  type ReadyInstrument,
  type StruckNote,
} from '../piece/format'
import { wholeWaves } from '../piece/join'
import { coursesOf } from '../piece/lanes'
import { perform } from '../piece/perform'
import { STOCK_DEVICES } from '../piece/sounds'
import { Timeline } from '../piece/timeline'
import { type Work, workOf } from '../piece/work'
import { pieceOf, recording, STRICT } from './piece-support'

const RATE = 48_000

/** The work of each part of a piece, by the part's name. */
async function workIn(
  document: JsonObject,
  ...sounds: readonly PartSound[]
): Promise<Record<string, Work[]>> {
  const piece = await pieceOf(document, ...sounds)
  const timeline = new Timeline(piece.form, piece.loop)
  const courses = coursesOf(piece, timeline, STOCK_DEVICES)
  const how = {
    ...{ sampleRate: RATE, seed: piece.seed },
    lapSec: piece.loop ? timeline.seconds : undefined,
  }
  return Object.fromEntries(
    perform(piece, timeline).map((played) => [played.part.name, workOf(played, courses, how)]),
  )
}

const keys = (work: readonly Work[]): string[] => work.map(({ key }) => key)

const PIECE: JsonObject = {
  parts: {
    keys: { sound: 'felt-piano', effects: ['plate-reverb'], feel: STRICT },
    bass: { sound: 'string-bass', feel: STRICT },
  },
  spaces: { hall: 'hall-reverb' },
  sections: {
    A: { bars: 2, play: { keys: 'C4:4 | E4:4', bass: 'C2:4 | C2:4' } },
    rest: { bars: 8, play: { bass: 'C2:4' } },
  },
  form: 'A rest A',
}

const changed = (change: JsonObject): JsonObject => applyChange(PIECE, change) as JsonObject

describe('the work of a part', () => {
  it('is once the same for what comes back in another place', async () => {
    const { keys: piano } = await workIn(PIECE)
    expect(piano).toHaveLength(2)
    expect(piano[0].key).toBe(piano[1].key)
    expect(piano.map(({ stretch }) => stretch.at)).toEqual([0, 20 * RATE])
  })

  it('stays what it was when only the mix of the part changes', async () => {
    const before = await workIn(PIECE)
    const after = await workIn(
      changed({
        seed: 7,
        parts: { keys: { level: -4, pan: 0.5, send: { hall: -12 }, role: 'lead' } },
      }),
    )
    expect(keys(after.keys)).toEqual(keys(before.keys))
    expect(keys(after.bass)).toEqual(keys(before.bass))
  })

  it.each<[string, JsonObject]>([
    ['a note', { sections: { A: { play: { keys: 'C4:4 | F4:4' } } } }],
    ['how long one is', { sections: { A: { play: { keys: 'C4:4 | E4:3' } } } }],
    ['how hard one is struck', { sections: { A: { play: { keys: 'C4:4 | E4:4@120' } } } }],
    ['its instrument', { parts: { keys: { sound: 'harp' } } }],
    ['its preset', { parts: { keys: { preset: 'Close and creaky' } } }],
    ['an effect of it', { parts: { keys: { effects: ['hall-reverb'] } } }],
    ['the tempo', { tempo: 121 }],
  ])('is another when %s changes, and that of the others stays', async (_, change) => {
    const before = await workIn(PIECE)
    const after = await workIn(changed(change))
    expect(keys(after.keys)).not.toEqual(keys(before.keys))
    if (!('tempo' in change)) expect(keys(after.bass)).toEqual(keys(before.bass))
  })

  it('tells the effects its sound comes with from its own', async () => {
    const counted = async (part: JsonObject): Promise<(number | undefined)[]> => {
      const { keys } = await workIn(changed({ parts: { keys: part } }))
      const { patch, ofSound } = await keys[0].job()
      return [ofSound, patch.effects.length]
    }
    expect(await counted({})).toEqual([0, 1])
    // This one brings a tape and a plate.
    expect(await counted({ sound: 'Soft brass pad' })).toEqual([2, 3])
    // Where it has none of its own there is nothing to tell, and it is the work that it was before they were told apart.
    expect(await counted({ sound: 'Soft brass pad', effects: [] })).toEqual([undefined, 2])
  })

  it('has what moves in it: controls of what plays, of its effects and of those after', async () => {
    const { keys: work } = await workIn(
      changed({
        parts: { keys: { sound: 'organ', effects: ['auto-filter', 'plate-reverb'] } },
        form: 'A rest A rest',
        sections: {
          A: {
            moves: {
              'keys.tone': [1000, 4000],
              'keys.auto-filter.cutoffHz': [200, 2000],
              'keys.plate-reverb.mix': [0, 1],
            },
          },
        },
      }),
    )
    const [first, second] = await Promise.all(work.map(({ job }) => job()))
    expect(first.moves.map(({ device, param }) => [device, param])).toEqual([
      ['instrument', 'tone'],
      [0, 'cutoffHz'],
      [1, 'mix'],
    ])
    const [{ points }] = first.moves
    expect(points[0]).toMatchObject({ timeSec: 0, value: 1000 })
    expect(points.find(({ value }) => value === 4000)?.timeSec).toBeCloseTo(4, 1)
    // It comes back with the section, to the same microsecond.
    expect(second.moves).toEqual(first.moves)
    expect(work[1].key).toBe(work[0].key)
  })

  it('has every note of an instrument that cannot go on from one to the next', async () => {
    const piece = await pieceOf(PIECE)
    const timeline = new Timeline(piece.form, piece.loop)
    const [played] = perform(piece, timeline)
    const notes = played.notes.map((each, i) => ({ ...each, slurred: i > 0, goesOn: i === 0 }))
    const [{ job }] = workOf({ ...played, notes }, [], { sampleRate: RATE, seed: 1 })
    const { hands = [] } = await job()
    expect(hands.map(({ notes }) => notes.map(({ note }) => note))).toEqual([[60, 64]])
    expect(hands[0].settings).toBeUndefined()
  })

  it('depends on the seed only where an effect takes something from chance', async () => {
    const withEffect = (effect: string, seed: number): Promise<Record<string, Work[]>> =>
      workIn(changed({ seed, parts: { keys: { effects: [effect] } } }))
    const [still, still2] = [await withEffect('tape', 1), await withEffect('tape', 2)]
    expect(keys(still.keys)).toEqual(keys(still2.keys))
    // One that is a node of the browser, and one that is a worklet.
    for (const effect of ['convolver-reverb', 'gate']) {
      const [drawn, drawn2] = [await withEffect(effect, 1), await withEffect(effect, 2)]
      expect(keys(drawn.keys)).not.toEqual(keys(drawn2.keys))
      expect((await drawn2.keys[0].job()).seed).toBe(2)
    }
  })
})

describe('the work of a part that plays recordings', () => {
  const document = (play: JsonValue): JsonObject => ({
    parts: { hit: { sound: 'a-hit', feel: STRICT } },
    sections: { A: { bars: 1, play: { hit: play } } },
    form: 'A',
  })

  it('reads them when it is done and no sooner', async () => {
    let read = 0
    const take = { channels: [new Float32Array(10)], sampleRate: RATE }
    const sound = recording('a-hit', {
      seconds: 1,
      takes: () => {
        read += 1
        return Promise.resolve([take])
      },
    })
    const { hit } = await workIn(document({ steps: 'x...' }), sound)
    expect(read).toBe(0)
    expect((await hit[0].job()).recordings?.takes).toEqual([take])
    expect(read).toBe(1)
  })

  it('is another for another recording under the same name', async () => {
    const of = (content: string): Promise<Record<string, Work[]>> =>
      workIn(document({ steps: 'x...' }), recording('a-hit', { seconds: 1 }, { content }))
    const [one, same, other] = [await of('aa'), await of('aa'), await of('bb')]
    expect(keys(one.hit)).toEqual(keys(same.hit))
    expect(keys(one.hit)).not.toEqual(keys(other.hit))
  })

  it('has no effects but its own', async () => {
    const document: JsonObject = {
      parts: { hit: { sound: 'a-hit', effects: ['tape', 'compressor'] } },
      sections: { A: { bars: 1, play: { hit: 'C4' } } },
    }
    const { hit } = await workIn(document, recording('a-hit', { seconds: 1 }))
    expect((await hit[0].job()).ofSound).toBe(0)
  })

  it('brings a loop to the tempo it is held at', async () => {
    for (const hits of [true, false]) {
      const loop = { seconds: 2, tempo: 120, beats: 4, hits }
      const { hit } = await workIn(
        { ...document({ hold: true }), tempo: 125 },
        recording('a-hit', { seconds: 2, loop, onsetsSec: [0, 1.5] }),
      )
      const { held = [], onsetsSec } = (await hit[0].job()).recordings ?? {}
      expect(held[0].loop).toMatchObject({ plan: { beats: 4 }, hits })
      expect((held[0].loop as { seconds: number }).seconds).toBeCloseTo((4 * 60) / 125)
      // Where its hits are goes with it, to cut it at.
      expect(onsetsSec).toEqual([0, 1.5])
    }
  })
})

describe('the work of a part that cuts a recording', () => {
  const loop = { seconds: 4, tempo: 120, beats: 8, hits: true }
  const BREAK = recording('break', { seconds: 4, loop })
  /**
   * A piece can be heard this much before its time: its stroke was played 25 ms
   * early, which is six times as much at the slowest it is run, and it is eased
   * in over 12 ms before that.
   */
  const NEAR = 0.162 * RATE
  const BEAT = RATE / 2

  const WRITTEN = '0-4 | 2-6 | 4-0 | 0-4'

  /** Four bars at 120 that cut it like this, and one bar in which nothing sounds. */
  const cutting = (play: JsonValue, more: JsonObject = {}): JsonObject => ({
    ...{ tempo: 120, parts: { a: BREAK.id } },
    sections: { A: { bars: 4, play: { a: play } }, rest: { bars: 1 } },
    ...{ form: 'A', ...more },
  })
  const works = async (play: JsonValue, more?: JsonObject): Promise<Work[]> =>
    (await workIn(cutting(play, more), BREAK)).a

  /** Where its pieces are, in frames of its render. */
  const cutsIn = async (work: Work): Promise<number[]> =>
    ((await work.job()).recordings?.cuts ?? []).map(({ at }) => at)

  it('begins a little before its first piece, as far as there is anything before it', async () => {
    const [later] = await works(WRITTEN, { form: 'rest A' })
    expect(later.stretch).toMatchObject({ at: 4 * BEAT - NEAR, frames: 16 * BEAT + NEAR })
    const apart = (await cutsIn(later)).map((at) => at - NEAR)
    expect(apart).toEqual([0, 4, 8, 12].map((beat) => beat * BEAT))

    const [first] = await works(WRITTEN)
    expect(first.stretch).toMatchObject({ at: 0, frames: 16 * BEAT })
    expect((await cutsIn(first))[0]).toBe(0)
    // Before the start of one that goes round is its end, where it rests.
    const [round] = await works(WRITTEN, { form: 'A rest', loop: true })
    expect(round.stretch).toMatchObject({ at: -NEAR, frames: 16 * BEAT + NEAR })
    expect((await cutsIn(round))[0]).toBe(NEAR)
  })

  it('begins before a loop that is held as well, whose first stroke can be as early', async () => {
    const [held] = await works({ hold: true }, { form: 'rest A' })
    expect(held.stretch).toMatchObject({ at: 4 * BEAT - NEAR, frames: 16 * BEAT + NEAR })
    expect((await held.job()).recordings?.held).toMatchObject([{ at: NEAR, frames: 16 * BEAT }])
  })

  it('begins where it does when what it begins with is no piece', async () => {
    const wind = recording('break', { seconds: 4, loop: 'bed' })
    const parts = [{ hold: true }, [{ hold: true }, { cut: '1s-3s', at: 4 }]]
    for (const play of parts as JsonValue[]) {
      const { a } = await workIn(cutting(play, { form: 'rest A' }), wind)
      expect(a[0].stretch).toMatchObject({ at: 4 * BEAT, frames: 16 * BEAT })
      expect(await cutsIn(a[0])).toEqual(Array.isArray(play) ? [4 * BEAT] : [])
    }
  })

  it('has every round of its pieces where something else in it goes all the way round', async () => {
    // The second of them begins with the render, which has no other place to begin than its own.
    const play: JsonValue = [{ hold: true }, { cut: '4-6', at: [4, 8] }]
    const [{ stretch, job }] = await works(play, { loop: true })
    expect(stretch.at).toBe(0)
    const { lap, held, hits, cuts = [] } = (await job()).recordings ?? {}
    expect(held).toHaveLength(1)
    expect(hits).toEqual([])
    expect(lap).toEqual({ start: 12 * RATE, frames: 16 * BEAT })
    const places = cuts.map(({ at }) => (at - 12 * RATE) / BEAT)
    // What it plays 28 beats before the piece has come to its end before the render begins.
    expect(places).toEqual([-24, -12, -8, 4, 8])
  })

  it.each<[string, JsonValue]>([
    ['which piece it is', '0-4 | 2-6 | 4-0 | 1-5'],
    ['the way it goes', '4-0 | 2-6 | 4-0 | 0-4'],
    ['how hard it is played', '0-4@40 | 2-6 | 4-0 | 0-4'],
    ['the speed it runs at', { cut: WRITTEN, speed: 0.9 }],
    ['how far it is moved', { cut: WRITTEN, semitones: 2 }],
  ])('is another for another: %s', async (_, play) => {
    const before = await works(WRITTEN)
    expect(keys(await works(play))).not.toEqual(keys(before))
  })

  it('is the same where it comes back, and where only its place in the mix is another', async () => {
    const rests = { sections: { rest: { bars: 8 } }, form: 'A rest A' }
    const document = applyChange(cutting(WRITTEN), rests) as JsonObject
    const { a } = await workIn(document, BREAK)
    const { a: quieter } = await workIn(
      applyChange(document, { parts: { a: { sound: BREAK.id, level: -6 } } }) as JsonObject,
      BREAK,
    )
    // The first of them has nothing before it, and the second has.
    expect(a).toHaveLength(2)
    expect(keys(quieter)).toEqual(keys(a))
    const { a: thrice } = await workIn(
      applyChange(document, { form: 'rest A rest A' }) as JsonObject,
      BREAK,
    )
    expect(thrice[0].key).toBe(thrice[1].key)
    expect(thrice[0].key).toBe(a[1].key)
  })
})

describe('the work of a part whose instrument plays recordings', () => {
  const load = { samples: [], fields: new Float32Array(0) }
  /** Which of its notes play what: all of them one thing, unless told. */
  let loaded: LoadedNotes[] = []
  let asked: StruckNote[][] = []
  const piano: PartSound = {
    ...{ id: 'a-piano', name: 'A piano', role: 'chords' },
    plays: {
      kind: 'instrument',
      patch: {
        ...{ id: 'a-piano', name: 'A piano', category: 'keys', description: '' },
        ...{ instrument: { deviceId: 'zone-sampler', params: { release: 0.5 } }, effects: [] },
      },
      zones: (notes) => {
        asked.push(notes.map(({ note, gain, seconds }) => ({ note, gain, seconds })))
        return Promise.resolve(loaded)
      },
    },
  }
  const written = (part: JsonObject = {}, moves: JsonObject = {}): JsonObject => ({
    parts: { keys: { sound: 'a-piano', feel: STRICT, ...part } },
    sections: { A: { bars: 1, play: { keys: 'C4:1 E4:3@127' }, moves } },
    form: 'A',
  })
  const playing = (part?: JsonObject, moves?: JsonObject): Promise<Record<string, Work[]>> =>
    workIn(written(part, moves), piano)

  beforeEach(() => {
    asked = []
    loaded = [{ notes: [0, 1], zones: load }]
  })

  it('asks for those its notes need, when it is done', async () => {
    const { keys } = await playing()
    expect(asked).toEqual([])
    expect((await keys[0].job()).hands?.map(({ zones }) => zones)).toEqual([load])
    expect(asked).toHaveLength(1)
    expect(asked[0].map(({ note }) => note)).toEqual([60, 64])
    expect(asked[0][1].gain).toBe(1)
  })

  it('tells whoever reads them when the call is ended', async () => {
    const piece = await pieceOf(written(), piano)
    const [played] = perform(piece, new Timeline(piece.form, piece.loop))
    const { part } = played
    const { signal } = new AbortController()
    const told: (AbortSignal | undefined)[] = []
    const zones: ReadyInstrument['zones'] = (_, ends) => {
      told.push(ends)
      return Promise.resolve([])
    }
    const ready = (those: readonly StruckNote[]): ReadyInstrument => ({
      handed: those.map(({ gain }) => ({ early: 0, gain })),
      ...{ settings: {}, zones },
    })
    // As its recordings are, and once they were made ready.
    for (const plays of [{ zones }, { ready }]) {
      const sound = {
        ...part.sound,
        plays: { ...part.sound.plays, ...plays } as PartSound['plays'],
      }
      const [work] = workOf({ ...played, part: { ...part, sound } }, [], {
        sampleRate: RATE,
        seed: 1,
      })
      await work.job(signal)
    }
    expect(told).toEqual([signal, signal])
  })

  it('has as many hands as it takes to hold them, and is the same work for that', async () => {
    const [alone] = (await playing()).keys
    const more = { samples: [], fields: new Float32Array(20) }
    loaded = [
      { notes: [1], zones: more },
      { notes: [0], zones: load },
    ]
    const [shared] = (await playing()).keys
    const { hands = [] } = await shared.job()
    expect(hands.map(({ zones }) => zones)).toEqual([more, load])
    expect(hands.map(({ notes }) => notes.map(({ at, note }) => [at, note]))).toEqual([
      [[RATE / 2, 64]],
      [[0, 60]],
    ])
    expect(shared.key).toBe(alone.key)
  })

  it('is another where the notes that it slurs are played otherwise', async () => {
    const piece = await pieceOf(written(), piano)
    const [played] = perform(piece, new Timeline(piece.form, piece.loop))
    const { part, notes } = played
    const keyWith = (attack: number): string => {
      const zones = (): Promise<LoadedNotes[]> => Promise.resolve([])
      const ready = (those: readonly StruckNote[]): ReadyInstrument => ({
        handed: those.map(({ gain, slurred }) => ({ early: 0, gain, slurred })),
        ...{ settings: {}, zones, slurs: { settings: { attack }, release: 0.5, zones } },
      })
      const sound = { ...part.sound, plays: { ...part.sound.plays, ready } as PartSound['plays'] }
      const slurred = notes.map((each, i) => ({ ...each, slurred: i > 0, goesOn: i === 0 }))
      const how = { sampleRate: RATE, seed: 1 }
      return workOf({ ...played, part: { ...part, sound }, notes: slurred }, [], how)[0].key
    }
    expect(keyWith(0.07)).toBe(keyWith(0.07))
    expect(keyWith(0.07)).not.toBe(keyWith(0.2))
  })

  it('says how long each note is heard: until it is let go, and while it dies away', async () => {
    const heard = async (keys: readonly Work[]): Promise<number[]> => {
      asked = []
      await keys[0].job()
      return asked[0].map(({ seconds }) => Math.round(1000 * seconds) / 1000)
    }
    expect(await heard((await playing()).keys)).toEqual([1, 2])
    expect(await heard((await playing({ params: { release: 2 } })).keys)).toEqual([2.5, 3.5])
    const moved = await playing({}, { 'keys.zone-sampler.release': [0.5, 4] })
    // A release is heard for 1.7 times what it says, and whoever reads a recording adds the 0.7 of the usual one.
    const rings = 1.7 * 4 - 0.7 * 0.5
    expect(await heard(moved.keys)).toEqual([0.5 + rings, 1.5 + rings])
    // Where a move tunes it up, more of a recording goes by in that time: twice as much for an octave.
    for (const [control, most, faster] of [
      ['tune', 12, 2],
      ['fine', 100, 2 ** (1 / 12)],
    ] as const) {
      const up = await playing({}, { [`keys.zone-sampler.${control}`]: [0, most] })
      const expected = [0.5, 1.5].map((held) => (held + 1.7 * 0.5) * faster - 0.7 * 0.5)
      expect(await heard(up.keys)).toEqual(expected.map((each) => Math.round(1000 * each) / 1000))
    }
  })
})

describe('the work of a piece that loops', () => {
  const loop = (sound: string): JsonObject => ({
    parts: { pad: { sound } },
    sections: { A: { bars: 2, play: { pad: { hold: 'A3' } } } },
    ...{ form: 'A', loop: true },
  })

  it('is one round, with a held note that has a whole number of waves in it', async () => {
    const { pad } = await workIn(loop('organ'))
    expect(pad).toHaveLength(1)
    const job = await pad[0].job()
    expect(job.ring).toEqual({ before: 12 * RATE, frames: 4 * RATE, after: 0.2 * RATE })
    expect(job.tail).toBe(0)
    expect(job.hands?.[0].notes[0].note).toBe(wholeWaves(57, 4))
  })

  it('has what moves, round after round', async () => {
    const { pad } = await workIn(
      applyChange(loop('organ'), {
        sections: { A: { moves: { 'pad.tone': [500, 4000] } } },
      }) as JsonObject,
    )
    const [{ points }] = (await pad[0].job()).moves
    // Three rounds before the one that is kept, and the start of the next.
    expect(points.filter(({ value }) => value === 4000)).toHaveLength(4)
    expect(points.at(-1)?.timeSec).toBeCloseTo(16.2, 5)
  })
})
