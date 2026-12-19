// The faults that can be planted in a finished piece. What a report makes of
// each is in the survey. Here it is whether a fault is what it says it is.

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { type JsonObject } from '../../core/json'
import { setAssetReader } from '../../dsp/assets'
import { type Fault, FAULTS, type Planted } from '../faults'
import { BAND_EDGES, BANDS, bandsOf } from '../piece/bands'
import { changePiece } from '../piece/change'
import { checkPiece } from '../piece/check'
import { timelineOf } from '../piece/clock'
import { type BeatNote, readPitch } from '../music'
import { type Line, type Piece } from '../piece/format'
import { perform } from '../piece/perform'
import { hear, HOP_SEC, loudnessOf } from '../piece/series'
import { Timeline } from '../piece/timeline'
import { outlinePiece } from '../report'
import { barsOf } from '../report/moments'
import { recording, STRICT, take, tone } from './piece-support'
import { CLEAN_PIECES } from './report-pieces'
import { type Made, problemsIn, Reporter } from './report-support'
import { answerTo } from './report-survey'
import { readAssetsFromSource } from './support'

// Ten pieces are rendered before the first test. Where the machine has other
// work as well that takes minutes.
vi.setConfig({ testTimeout: 120_000, hookTimeout: 600_000 })

const reporter = new Reporter(recording('a sound with no note', { seconds: 1 }))
const made = new Map<string, Made>()
const pieceNamed = (name: string): Made => {
  const found = made.get(name)
  if (!found) throw new Error(`no ${name}`)
  return found
}
const faultNamed = (name: string): Fault => {
  const found = FAULTS.find((each) => each.name === name)
  if (!found) throw new Error(`no ${name}`)
  return found
}
/** A fault that has to fit. */
const plant = (
  fault: Fault,
  piece: Parameters<Fault['plant']>[0],
  strength: number,
  pick = 0,
): Planted => {
  const planted = fault.plant(piece, strength, pick)
  if (!planted) throw new Error(`${fault.name} fits nowhere`)
  return planted
}

beforeAll(async () => {
  readAssetsFromSource()
  for (const [name, document] of Object.entries(CLEAN_PIECES)) {
    made.set(name, await reporter.of(document))
  }
})
afterAll(() => setAssetReader(undefined))

/** The piece of a document that has a fault in it. */
async function read(document: JsonObject, { change }: Planted): Promise<Piece> {
  const changed = changePiece(document, change)
  expect(changed.issues).toEqual([])
  const { piece, issues } = await checkPiece(changed.document)
  expect(issues.filter(({ kind }) => kind === 'wrong')).toEqual([])
  if (!piece) throw new Error('no piece')
  return piece
}

const notesIn = (lines: readonly Line[] = []): BeatNote[] =>
  lines.flatMap((line) => (line.kind === 'notes' ? line.notes : []))

/** Every place that a fault finds in a piece, looked for from each number. Two that are said alike are still two. */
function places(fault: Fault, name: string, strength = fault.strengths[0]): Planted[] {
  const all = Array.from({ length: 40 }, (_, pick) => fault.plant(pieceNamed(name), strength, pick))
  const each = all.flatMap((planted) =>
    planted ? [[JSON.stringify(planted.change), planted] as const] : [],
  )
  return [...new Map(each).values()]
}

/** Each of these at each strength of a fault. One test for each: every one of them renders a piece. */
const atEach = <T extends object>(
  { strengths }: Fault,
  all: readonly T[],
): (T & { readonly strength: number })[] =>
  all.flatMap((each) => strengths.map((strength) => ({ ...each, strength })))

describe('every fault', () => {
  it('has a name of its own, and strengths that rise', () => {
    expect(new Set(FAULTS.map(({ name }) => name)).size).toBe(FAULTS.length)
    for (const { strengths } of FAULTS) {
      expect(strengths).toHaveLength(4)
      expect([...strengths].sort((a, b) => a - b)).toEqual(strengths)
      expect(new Set(strengths).size).toBe(4)
    }
  })

  it('is of all that a part plays or of one place in it only where a place gives it away', () => {
    const of = (what: Fault['of']) =>
      FAULTS.filter((its) => its.of === what).map(({ name }) => name)
    expect(of('part')).toEqual(['turned_down', 'turned_up', 'second_bass', 'late'])
    expect(of('place')).toEqual(['wrong_note', 'low_thirds', 'rest'])
  })

  it.each(FAULTS)('$name fits a clean piece, and can be made', async (fault) => {
    let fits = 0
    for (const [name, { document }] of made) {
      for (const strength of fault.strengths) {
        const planted = fault.plant(pieceNamed(name), strength, 0)
        if (!planted) continue
        fits += 1
        expect(changePiece(document, planted.change).document).not.toEqual(document)
        await read(document, planted)
      }
    }
    expect(fits).toBeGreaterThan(8)
  })

  it.each(FAULTS.filter(({ of }) => of !== 'whole'))(
    '$name leaves every bar where it was, so that it is heard where it is planted',
    async (fault) => {
      const bars = ({ form, loop }: Piece) => [
        loop,
        ...form.map(({ name, bars, beatsPerBar, pickup, tempo }) => [
          ...[name, bars, beatsPerBar, pickup, ...tempo],
        ]),
      ]
      for (const [name, { document }] of made) {
        const planted = fault.plant(pieceNamed(name), fault.strengths[3], 0)
        if (!planted) continue
        expect(['parts', 'sections']).toEqual(expect.arrayContaining(Object.keys(planted.change)))
        const { piece } = await checkPiece(document)
        expect(piece).toBeDefined()
        expect(bars(await read(document, planted))).toEqual(piece && bars(piece))
      }
    },
  )

  describe('in a piece that somebody plays', () => {
    /** When each bar of a piece begins, and each note of it, by its part, its beat and its pitch. */
    const timesOf = (piece: Piece) => {
      const timeline = timelineOf(piece)
      const notes = perform(piece, timeline).flatMap(({ part, notes }) =>
        notes.map(({ beat, note, atSec }) => [`${part.name} ${beat} ${note}`, atSec] as const),
      )
      const bars = barsOf(timeline).map(({ number, startSec }) => [`${number}`, startSec] as const)
      return { bars: new Map(bars), notes: new Map(notes) }
    }
    type Times = ReadonlyMap<string, number>
    /** Which of those that are in both come at another time in one of them. */
    const moved = (was: Times, now: Times): string[] =>
      [...was.keys()].filter((name) => {
        const [then, at = then] = [was.get(name) ?? NaN, now.get(name)]
        return Math.abs(at - then) > 0.001
      })

    // The player gives and takes by what is played, so one other note can move all that comes after
    // it. Then a bar is moved as well, and by that whoever cuts up both of them passes it over.
    it.each(FAULTS.filter(({ of }) => of !== 'whole'))(
      '$name moves nothing but the part that it is done to, unless it moves a bar',
      async (fault) => {
        const [, , strength, strongest] = fault.strengths
        let [bars, held] = [0, 0]
        for (const { document: written, report } of made.values()) {
          // A hand changes no note, so the report on what is written says as much of it.
          const document = { ...written, performing: true }
          const before = timesOf(await read(document, { change: {}, said: '' }))
          for (let pick = 0; pick < 14; pick += 1) {
            const strong = pick % 2 ? strength : strongest
            const planted = fault.plant({ document, report }, strong, pick >> 1)
            if (!planted) continue
            const after = timesOf(await read(document, planted))
            if (moved(before.bars, after.bars).length > 0) {
              bars += 1
              continue
            }
            held += 1
            const still = [...before.notes.keys()].filter((note) => after.notes.has(note))
            expect(still.length, planted.said).toBeGreaterThan(0.9 * before.notes.size)
            const [, done] = /"([^"]+)"/.exec(planted.said) ?? []
            const parts = moved(before.notes, after.notes).map((note) => note.split(' ')[0])
            expect(parts.filter((part) => part !== done)).toEqual([])
            if (fault.name === 'late') expect(parts).toContain(done)
          }
        }
        expect(bars > 0).toBe(fault.name === 'wrong_note')
        // One that fits no piece that is played, or moves a bar in each, would show nothing here.
        expect(held).toBeGreaterThan(0)
      },
    )
  })

  it.each(FAULTS)('$name is in the same place when it is planted again', (fault) => {
    for (const name of made.keys()) {
      const [one, two] = [0, 0].map(() => fault.plant(pieceNamed(name), fault.strengths[1], 3))
      expect(one).toEqual(two)
    }
  })

  it.each(FAULTS)('$name fits no sound that is no piece', (fault) => {
    const { report, document } = pieceNamed('harbour')
    const { piece, ...sound } = report
    expect(piece).toBeDefined()
    expect(fault.plant({ document, report: sound }, fault.strengths[0], 0)).toBeUndefined()
  })
})

describe('a fault in what is written', () => {
  it.each(['wrong_note', 'low_thirds', 'one_bar'])(
    '%s is looked for in no part that is silent, where nobody could hear it',
    (name) => {
      const { document, report } = pieceNamed('alone')
      const { piece, ...rest } = report
      if (!piece) throw new Error('no piece')
      const parts = piece.parts.map((part) => ({ ...part, loudness: null }))
      const silent = { document, report: { ...rest, piece: { ...piece, parts } } }
      const fault = faultNamed(name)
      expect(fault.plant({ document, report }, fault.strengths[1], 0)).toBeDefined()
      expect(fault.plant(silent, fault.strengths[1], 0)).toBeUndefined()
    },
  )
})

describe('a part turned down or up', () => {
  const level = (piece: Piece, name: string): number | undefined =>
    piece.parts.find((part) => part.name === name)?.level

  it.each([
    ['turned_down', -1],
    ['turned_up', 1],
    ['silenced', -1],
  ])('%s moves its level by its strength, in each of them in turn', async (name, way) => {
    const fault = faultNamed(name)
    const { document } = pieceNamed('harbour')
    const parts = ['keys', 'bass', 'drums', 'pad']
    for (const [pick, part] of parts.entries()) {
      for (const strength of fault.strengths.slice(0, 3)) {
        const planted = plant(fault, pieceNamed('harbour'), strength, pick)
        expect(planted.said).toContain(`"${part}"`)
        expect(planted.said).toContain(`${strength} dB`)
        const piece = await read(document, planted)
        const was = part === 'bass' ? -1 : 0
        expect(level(piece, part)).toBe(was + way * strength)
        for (const other of parts.filter((each) => each !== part)) {
          expect(level(piece, other)).toBe(other === 'bass' ? -1 : 0)
        }
      }
    }
  })

  it('counts from the level it is written with, also where that is a text', () => {
    const { document, report } = pieceNamed('harbour')
    const soft = changePiece(document, { parts: { keys: { level: '-4' } } }).document
    expect(faultNamed('turned_down').plant({ document: soft, report }, 6, 0)?.change).toEqual({
      parts: { keys: { level: -10 } },
    })
  })

  it('goes on to the next where a part cannot be turned so far', () => {
    const { document, report } = pieceNamed('harbour')
    const loud = changePiece(document, { parts: { keys: { level: 4 } } }).document
    const up = faultNamed('turned_up').plant({ document: loud, report }, 9, 0)
    expect(up?.change).toEqual({ parts: { bass: { level: 8 } } })
    const soft = changePiece(document, {
      parts: { keys: { level: -20 }, bass: { level: -20 } },
    }).document
    const down = faultNamed('turned_down').plant({ document: soft, report }, 24, 0)
    expect(down?.change).toEqual({ parts: { drums: { level: -24 } } })
  })

  it('is silenced from where turning it down ends, and says no more than what was done to it', () => {
    const [down, silenced] = [faultNamed('turned_down'), faultNamed('silenced')]
    expect(silenced.strengths[0]).toBeGreaterThan(down.strengths[3])
    // Whether anything of it can still be heard is for a report to say, or for whoever listens.
    expect(plant(silenced, pieceNamed('harbour'), 28).said).toBe(
      '"keys" is turned far down, by 28 dB',
    )
  })

  it('is found where it covers nothing and comes to be as strong as the bass', async () => {
    const hum = (id: string, hz: number, role: 'bass' | 'lead' | 'pad') =>
      recording(
        id,
        { seconds: 16, note: 60, takes: () => Promise.resolve([take(16, tone(hz, 0.2))]) },
        { role },
      )
    const own = new Reporter(
      ...[hum('high', 1000, 'lead'), hum('deep', 60, 'bass'), hum('as deep', 80, 'pad')],
    )
    const before = await own.of({
      ...{ tempo: 120, feel: STRICT },
      parts: { lead: { sound: 'high' }, bass: { sound: 'deep' }, pad: { sound: 'as deep' } },
      sections: { A: { bars: 4, play: { lead: 'C4:16', bass: 'C4:16', pad: 'C4:16' } } },
    })
    expect(problemsIn(before.report)).toEqual([])
    const up = faultNamed('turned_up')
    const { report } = await own.changed(before.document, plant(up, before, 6, 2).change)
    expect(problemsIn(report)).toEqual(['crowded_low_end pad'])
    expect(answerTo(up, before.report, report).answer).toBe('named')
  })

  it.each(['turned_down', 'turned_up', 'silenced', 'late'])(
    '%s passes over a part that is silent',
    (name) => {
      const { document, report } = pieceNamed('harbour')
      const { piece, ...rest } = report
      if (!piece) throw new Error('no piece')
      const parts = piece.parts.map((part) =>
        part.name === 'drums' ? { ...part, loudness: null } : part,
      )
      const made = { document, report: { ...rest, piece: { ...piece, parts } } }
      for (let pick = 0; pick < 4; pick += 1) {
        expect(plant(faultNamed(name), made, 3, pick).said).not.toContain('drums')
      }
    },
  )

  it.each(['turned_down', 'turned_up', 'silenced', 'second_bass', 'late'])(
    '%s fits no piece of one part, which has nothing beside it',
    (name) => {
      for (const strength of faultNamed(name).strengths) {
        expect(faultNamed(name).plant(pieceNamed('alone'), strength, 0)).toBeUndefined()
      }
    },
  )
})

describe('a wrong note', () => {
  const fault = faultNamed('wrong_note')

  it.each(['harbour', 'glasshouse', 'station', 'waltz', 'bedroom', 'arcade', 'alone', 'loop'])(
    'in %s: one written note begins a half step off, and all else is as it was',
    async (name) => {
      const { document } = pieceNamed(name)
      const before = (await checkPiece(document)).piece?.form ?? []
      for (const strength of fault.strengths) {
        for (const planted of places(fault, name, strength)) {
          const piece = await read(document, planted)
          expect(piece.form).toHaveLength(before.length)
          const changed = piece.form.flatMap((section, at) => {
            const was = before[at]
            return [...section.lines].flatMap(([part, lines]) => {
              const [then, now] = [notesIn(was.lines.get(part)), notesIn(lines)]
              const isIn = (all: readonly BeatNote[]) => (note: BeatNote) =>
                all.some((each) => JSON.stringify(each) === JSON.stringify(note))
              const gone = then.filter((note) => !isIn(now)(note))
              const came = now.filter((note) => !isIn(then)(note))
              return gone.length > 0 ? [{ gone, came }] : []
            })
          })
          expect(changed.length).toBeGreaterThan(0)
          for (const { gone, came } of changed) {
            expect(gone).toHaveLength(1)
            const [{ beat, beats, note, velocity }] = gone
            const [wrong, right] = came
            expect(Math.abs(wrong.note - note)).toBe(1)
            expect(wrong).toMatchObject({ beat, beats: strength, velocity })
            expect(came).toHaveLength(beats > strength ? 2 : 1)
            if (right) {
              expect(right).toMatchObject({ note, velocity, beat: beat + strength })
              expect(right.beats).toBeCloseTo(beats - strength, 6)
            }
          }
        }
      }
    },
  )

  it('is one that the report finds outside, in the section that it is said to be in', async () => {
    for (const planted of places(fault, 'waltz', 0.5).slice(0, 4)) {
      const { report } = await reporter.changed(pieceNamed('waltz').document, planted.change)
      expect(report.piece?.outside).toHaveLength(1)
      const [{ note, part, section }] = report.piece?.outside ?? []
      expect(planted.said).toContain(`"${part}" plays ${note} for 0.5 beats`)
      expect(planted.said).toMatch(new RegExp(`in ${section}$`))
    }
    expect(plant(fault, pieceNamed('waltz'), 1).said).toContain('for 1 beat where')
  })

  it('is one that the part plays elsewhere at least as low or as high as', () => {
    for (const name of ['harbour', 'waltz', 'alone', 'arcade']) {
      const ranges = new Map(
        (pieceNamed(name).report.piece?.parts ?? []).map((part) => [part.name, part.range]),
      )
      for (let pick = 0; pick < 40; pick += 1) {
        const { said } = plant(fault, pieceNamed(name), 0.25, pick)
        const [, part, wrong] = /^"(.+)" plays (\S+) for/.exec(said) ?? []
        const [low, high] = (ranges.get(part) ?? []).map((end) => readPitch(end) ?? Number.NaN)
        const note = readPitch(wrong) ?? Number.NaN
        expect(note).toBeGreaterThanOrEqual(low)
        expect(note).toBeLessThanOrEqual(high)
      }
    }
  })

  it('fits a piece nowhere that has no written note', () => {
    expect(fault.plant(pieceNamed('four'), 0.25, 0)).toBeUndefined()
  })

  it('is looked for where a note is written, and not in a section that has it from another', async () => {
    const twice = await reporter.of({
      ...{ tempo: 120, key: 'C major', parts: { tune: { sound: 'felt-piano' } } },
      sections: { A: { bars: 1, play: { tune: 'C4:2 E4:2' } }, B: { like: 'A', bars: 2 } },
      form: 'A B',
    })
    for (let pick = 0; pick < 6; pick += 1) {
      expect(Object.keys(plant(fault, twice, 1, pick).change.sections as JsonObject)).toEqual(['A'])
    }
  })

  it('is outside the key of its section, where the piece has another', async () => {
    const lifted = await reporter.of({
      ...{ tempo: 120, key: 'C major', parts: { tune: { sound: 'felt-piano' } } },
      sections: { A: { bars: 2, key: 'E major', play: { tune: 'E4:4 | G#4:4' } } },
    })
    expect(plant(fault, lifted, 1).said).toBe(
      '"tune" plays F4 for 1 beat where E4 is written, in A',
    )
  })

  it('stands over no chord before the first bar', async () => {
    const early = await reporter.of({
      ...{ tempo: 120, key: 'C major', parts: { tune: { sound: 'felt-piano' } } },
      sections: { A: { bars: 1, pickup: 1, chords: 'D7', play: { tune: 'F4:1 | F4:2 A4:2' } } },
    })
    const tunes = [0, 1].map((pick) => {
      const { change } = plant(fault, early, 1, pick)
      return (change.sections as { A: { play: { tune: string } } }).A.play.tune
    })
    // F sharp is a note of the chord and none of the key, so it is right over the one F and wrong in the other.
    expect(tunes).toEqual(['F#4:1 | F4:2 A4:2', 'F4:1 | F4:2 G#4:1 A4:1'])
  })

  it('is found in a list of lines, in a map, and in a group that is played twice', async () => {
    const { report } = pieceNamed('alone')
    const document = (piano: JsonObject['x']): JsonObject => ({
      ...pieceNamed('alone').document,
      sections: { A: { bars: 4, play: { piano } } },
    })
    const other = 'F#2:4 | B2:4 | D3:4 | F#2:4'
    const list = document([other, { notes: '(F#4:1 A4:3)*4', velocity: 0.5 }])
    const found = Array.from({ length: 6 }, (_, pick) =>
      plant(fault, { document: list, report }, 1, pick),
    )
    const lines = found.map(({ change }) => {
      const play = (change.sections as { A: { play: { piano: JsonObject[] } } }).A.play
      return JSON.stringify(play.piano)
    })
    expect(lines).toContain(
      JSON.stringify([other, { notes: '(F#4:1 A#4:1 A4:2)*4', velocity: 0.5 }]),
    )
    // D3 has a note of the key on both of its sides, so what is after it is taken in its place.
    expect(new Set(lines).size).toBe(5)
    for (const planted of found) await read(list, planted)
  })

  it.each([
    '(F#4:1/3 A4:2/3)*4',
    '(F#4:2/3 A4:1/3)*4',
    '(A4:2/3)*6',
    '(A4:0.6666667)*6',
    '(F#4:2/3 A4:2/3 C#5:2/3)*2',
  ])('leaves a bar as long as it was that is written in thirds of a beat: %s', async (bar) => {
    const { report } = pieceNamed('alone')
    const document: JsonObject = {
      ...pieceNamed('alone').document,
      sections: { A: { bars: 4, play: { piano: `${bar} | F#4:4 | F#4:4 | F#4:4` } } },
    }
    const wrong = Array.from({ length: 6 }, (_, pick) => [
      ...[0.25, 0.5].flatMap((strength) => fault.plant({ document, report }, strength, pick) ?? []),
    ]).flat()
    // Another note of the bar is to go wrong, and not one of those that are four beats long.
    const inThirds = wrong.filter(({ said }) => said.includes('where A4 is written'))
    expect(inThirds.length).toBeGreaterThan(0)
    for (const { change } of inThirds) {
      const changed = await checkPiece(changePiece(document, change).document)
      expect(changed.issues).toEqual([])
      expect(changed.piece?.form[0].lines.get('piano')).toHaveLength(1)
    }
  })

  it('leaves alone what a tie holds over, and a note with no length of its own', () => {
    const { report } = pieceNamed('alone')
    const document: JsonObject = {
      ...pieceNamed('alone').document,
      sections: {
        A: { bars: 4, play: { piano: 'F#4:4~ | F#4:1 A4 C#5:2 | B4:1 A4 F#4:2 | F#4:4' } },
      },
    }
    const all = Array.from({ length: 20 }, (_, pick) => {
      const { change } = plant(fault, { document, report }, 1, pick)
      return (change.sections as { A: { play: { piano: string } } }).A.play.piano
    })
    // B4:1 has a note after it that takes its length from it, and a note that is as long can still go wrong.
    for (const text of all) expect(text).toContain('F#4:4~ | F#4:1 A4 ')
    expect(new Set(all).size).toBeGreaterThan(1)
  })
})

describe('a second bass', () => {
  const fault = faultNamed('second_bass')

  it('plays where the bass plays and rests where that rests', async () => {
    const { document } = pieceNamed('harbour')
    const resting = changePiece(document, { sections: { B: { play: { bass: 'off' } } } }).document
    const planted = plant(fault, { ...pieceNamed('harbour'), document: resting }, 0)
    const piece = await read(resting, planted)
    const [a, , b] = piece.form
    expect(a.lines.has('second bass')).toBe(true)
    expect(b.lines.has('second bass')).toBe(false)
    expect(planted.said).toBe('a second part plays as low as "bass", as loud as that')
  })

  it('rests where the bass does, however that is written', async () => {
    const { document, report } = pieceNamed('harbour')
    const resting = changePiece(document, { sections: { B: { play: { bass: ' Off ' } } } }).document
    const { form } = await read(resting, plant(fault, { document: resting, report }, 0))
    expect(form.map(({ lines }) => lines.has('second bass'))).toEqual([true, true, false, true])
  })

  it('plays in a section too that has its bass from the one it is like', async () => {
    const { document } = pieceNamed('harbour')
    const { form } = await read(document, plant(fault, pieceNamed('harbour'), 0))
    expect(form.map(({ name, lines }) => [name, lines.has('second bass')])).toEqual([
      ['A', true],
      ['A', true],
      ['B', true],
      ['A', true],
    ])
  })

  it('plays beside a drone where there is no bass', () => {
    expect(plant(fault, pieceNamed('loop'), 0).said).toBe(
      'a second part plays as low as "ground", as loud as that',
    )
  })

  it('follows the chords that a section has from the one it is like', async () => {
    const { document, report } = pieceNamed('harbour')
    const like = changePiece(document, { sections: { B: { chords: null } } }).document
    const { form } = await read(like, plant(fault, { document: like, report }, 0))
    const kinds = form.map(({ lines }) => lines.get('second bass')?.map(({ kind }) => kind))
    expect(kinds).toEqual([['follow'], ['follow'], ['follow'], ['follow']])
  })

  it('has a name of its own beside one that is there', () => {
    const { document, report } = pieceNamed('harbour')
    const organ: JsonObject = { sound: 'organ', role: 'pad' }
    const twice = changePiece(document, {
      parts: { 'second bass': organ, 'second bass 2': organ },
    }).document
    const { change } = plant(fault, { document: twice, report }, 0)
    expect(Object.keys(change.parts as JsonObject)).toEqual(['second bass 3'])
  })

  it('fits no piece that has as many parts as one can have', async () => {
    const { document, report } = pieceNamed('harbour')
    const among = (others: number): JsonObject =>
      changePiece(document, {
        parts: Object.fromEntries(
          Array.from({ length: others }, (_, n) => [`one more ${n}`, { sound: 'organ' }]),
        ),
      }).document
    await read(among(27), plant(fault, { document: among(27), report }, 0))
    expect(fault.plant({ document: among(28), report }, 0, 0)).toBeUndefined()
  })

  it('has a name that no group and no room has', () => {
    const { document, report } = pieceNamed('harbour')
    const named = changePiece(document, {
      groups: { 'second bass': { parts: ['keys', 'pad'] } },
      spaces: { 'second bass 2': 'hall-reverb' },
    }).document
    const { change } = plant(fault, { document: named, report }, 0)
    expect(Object.keys(change.parts as JsonObject)).toEqual(['second bass 3'])
  })

  it('holds the first note of the key where a section has no chords', async () => {
    const { document, report } = await reporter.of({
      ...{ tempo: 80, key: 'A minor' },
      parts: { keys: { sound: 'felt-piano' }, bass: { sound: 'string-bass' } },
      sections: { A: { bars: 1, play: { keys: 'A4:4', bass: 'A2:4' } } },
    })
    const piece = await read(document, plant(fault, { document, report }, -6))
    expect(piece.form[0].lines.get('second bass')).toEqual([{ kind: 'hold', notes: [33] }])
  })

  it('is louder by its strength beside the bass, and moves no other part', async () => {
    /** How loud the second bass is beside the bass, and how loud the keys are. */
    const besideBass = async (strength: number): Promise<{ second: number; keys: number }> => {
      const { document } = pieceNamed('harbour')
      const { change } = plant(fault, pieceNamed('harbour'), strength)
      const parts = (await reporter.changed(document, change)).report.piece?.parts ?? []
      const of = (name: string): number =>
        parts.find((part) => part.name === name)?.loudness ?? Number.NaN
      return { second: of('second bass') - of('bass'), keys: of('keys') - of('bass') }
    }
    const [soft, loud] = [await besideBass(-12), await besideBass(6)]
    expect(soft.second).toBeCloseTo(-12, 0)
    expect(loud.second).toBeCloseTo(6, 0)
    expect(loud.keys).toBeCloseTo(soft.keys, 0)
  })
})

describe('a late part', () => {
  const fault = faultNamed('late')

  it('is the drums first, and comes so much later', async () => {
    const { document } = pieceNamed('station')
    for (const strength of fault.strengths) {
      const planted = plant(fault, pieceNamed('station'), strength)
      expect(planted.said).toBe(`"drums" comes ${strength} ms late`)
      const piece = await read(document, planted)
      const late = Object.fromEntries(piece.parts.map(({ name, feel }) => [name, feel.late]))
      expect(late).toEqual({ drums: strength, bass: 0, stabs: 0, lead: 0, air: 0 })
    }
  })

  it('is the drums before any other, wherever they stand in the piece', () => {
    expect(plant(fault, pieceNamed('harbour'), 15).said).toBe('"drums" comes 15 ms late')
  })

  it('is one that strikes something, and not one that only holds a note', () => {
    expect(places(fault, 'glasshouse').map(({ said }) => said)).toEqual([
      '"pad" comes 15 ms late',
      '"bells" comes 15 ms late',
    ])
  })

  it('comes later than it did, and is another part where it cannot', () => {
    const { report, document } = pieceNamed('station')
    const behind = changePiece(document, { feel: { late: 10 } }).document
    expect(fault.plant({ document: behind, report }, 30, 0)?.change).toEqual({
      parts: { drums: { feel: { late: 40 } } },
    })
    const drums = changePiece(document, { parts: { drums: { feel: { late: 10 } } } }).document
    expect(fault.plant({ document: drums, report }, 60, 0)?.change).not.toHaveProperty(
      'parts.drums',
    )
  })
})

// --- Done to the whole -------------------------------------------------------------------

/** How strong a finished piece is in each band, over all of it. */
function strengthIn({ rendered: { audio } }: Made): number[] {
  const strength = Array.from({ length: BANDS }, () => 0)
  bandsOf(audio).forEach((power, at) => (strength[at % BANDS] += power))
  return strength
}

/** What became of each band, in dB. All of it was brought to one loudness, so only one band beside another says anything. */
function changeIn(before: Made, after: Made): number[] {
  const [was, is] = [strengthIn(before), strengthIn(after)]
  return was.map((power, band) => 10 * Math.log10(is[band] / power))
}

/** The number of the band that a frequency lies in. */
const bandAt = (hz: number): number => BAND_EDGES.findIndex((edge) => edge > hz) - 1

describe('the mix asked too loud', () => {
  const fault = faultNamed('too_loud')

  it('is asked at the strength, and nothing else of it changes', async () => {
    const { document } = pieceNamed('harbour')
    const before = (await checkPiece(document)).piece?.mix
    for (const strength of fault.strengths) {
      const planted = plant(fault, pieceNamed('harbour'), strength)
      expect(planted.said).toContain(`${strength} LUFS`)
      expect((await read(document, planted)).mix).toEqual({ ...before, loudness: strength })
    }
  })

  it('fits no piece that is asked as loud already', async () => {
    const loud = await reporter.changed(pieceNamed('four').document, { mix: { loudness: -10 } })
    expect(fault.strengths.map((strength) => fault.plant(loud, strength, 0) !== undefined)).toEqual(
      [false, false, true, true],
    )
  })
})

describe('a filter over the whole', () => {
  const fault = faultNamed('filtered')

  it.each([4000, 2000, 1000, 500].map((top, n) => ({ top, strength: fault.strengths[n] })))(
    'takes away what lies over $top Hz, and leaves what lies under it',
    async ({ top, strength }) => {
      const piece = pieceNamed('station')
      const planted = plant(fault, piece, strength)
      expect(planted.said).toContain(`${top} Hz`)
      const change = changeIn(piece, await reporter.changed(piece.document, planted.change))
      const kept = change.slice(0, bandAt(top / 2))
      const gone = change.slice(bandAt(top * 2) + 1)
      expect(Math.max(...kept) - Math.min(...kept)).toBeLessThan(1.5)
      expect(Math.max(...gone)).toBeLessThan(Math.min(...kept) - 20)
    },
  )

  it('comes after the effects that are there', async () => {
    const { document, report } = pieceNamed('harbour')
    const strength = fault.strengths[0]
    const effectsOf = async (effects: JsonObject['x']): Promise<string[]> => {
      const mixed = changePiece(document, { mix: { effects } }).document
      const planted = plant(fault, { document: mixed, report }, strength)
      return (await read(mixed, planted)).mix.effects.map(({ deviceId }) => deviceId)
    }
    const [first, second] = [await effectsOf(['tape', 'chorus']), await effectsOf('tape')]
    expect(first.slice(0, 2)).toEqual(['tape', 'chorus'])
    expect(second[0]).toBe('tape')
    expect(first.length - 2).toBe(second.length - 1)
  })
})

describe('an effect over the whole', () => {
  const ADDED = [
    { name: 'filtered', effects: 2, device: 'filter', control: 'frequency', ends: [2000, 12_000] },
    { name: 'tilt', effects: 1, device: 'filter', control: 'frequency', ends: [2000, 12_000] },
    { name: 'to_the_middle', effects: 1, device: 'utility', control: 'width', ends: [0.2, 1] },
  ]
  /** The harbour with these effects over the whole of it, what moves in one of its sections, and what moves of the whole all through. */
  const mixed = (
    effects: readonly string[],
    moves: JsonObject = {},
    long: JsonObject = {},
  ): JsonObject =>
    changePiece(pieceNamed('harbour').document, {
      mix: { effects: [...effects], moves: long },
      sections: { B: { moves } },
    }).document

  it.each(ADDED)(
    '$name goes where a move still says which effect it means, and nowhere else',
    async ({ name, device, control, ends }) => {
      const { report } = pieceNamed('harbour')
      const fault = faultNamed(name)
      const plantIn = (document: JsonObject) => fault.plant({ document, report }, 6, 0)
      /** Which effect of the whole the section moves, once the fault is in it. */
      const meant = async (document: JsonObject): Promise<unknown[]> => {
        const { form } = await read(document, plant(fault, { document, report }, 6))
        return form[2].moves.map(({ target }) => target)
      }
      const target = { kind: 'control', of: 'mix', control }
      // The first effect is meant by a control alone, whatever comes after it, and so is one that is named.
      expect(await meant(mixed([device, 'tape'], { [`mix.${control}`]: ends }))).toEqual([
        { ...target, device: 0 },
      ])
      // A move can also say at which beat each of its values is, up to the end of the section.
      const onBeats = ends.map((value, n) => [16 * n, value])
      for (const move of [ends, onBeats]) {
        const named = mixed(['tape', device], { [`mix.${device}.${control}`]: move })
        expect(await meant(named)).toEqual([{ ...target, device: 1 }])
      }
      // It is the only one that has such a control, and with another it would not be.
      expect(plantIn(mixed(['tape', device]))).toBeDefined()
      expect(plantIn(mixed(['tape', device], { [`mix.${control}`]: ends }))).toBeUndefined()
      // The same goes for what moves over the whole piece, which stands on the whole itself.
      const long = async (effects: readonly string[], move: string): Promise<unknown[]> => {
        const document = mixed(effects, {}, { [move]: ends })
        const { moves } = await read(document, plant(fault, { document, report }, 6))
        return moves.map(({ target }) => target)
      }
      expect(await long([device, 'tape'], control)).toEqual([{ ...target, device: 0 }])
      expect(await long(['tape', device], `${device}.${control}`)).toEqual([
        { ...target, device: 1 },
      ])
      expect(plantIn(mixed(['tape', device], {}, { [control]: ends }))).toBeUndefined()
      expect(plantIn(mixed(['tape', device], {}, { [`mix.${control}`]: ends }))).toBeUndefined()
      // What moves is no effect of the whole where a part has the name of one.
      const part = changePiece(mixed(['tape', device]), {
        parts: { [`mix.${control}`]: { sound: 'organ' } },
        sections: { B: { moves: { [`mix.${control}.level`]: -6 } } },
      }).document
      expect(plantIn(part)).toBeDefined()
    },
  )

  it.each(ADDED)('$name goes where there is room for it', async ({ name, effects }) => {
    const { report } = pieceNamed('harbour')
    const fault = faultNamed(name)
    const some = (count: number): JsonObject => mixed(Array<string>(count).fill('tape'))
    await read(some(16 - effects), plant(fault, { document: some(16 - effects), report }, 6))
    expect(fault.plant({ document: some(17 - effects), report }, 6, 0)).toBeUndefined()
  })
})

describe('one band of the whole lifted', () => {
  const fault = faultNamed('tilt')
  const middleOf = ({ said }: Planted): number => Number(/around (\d+) Hz/.exec(said)?.[1])

  it.each([3, 6, 9, 12, 12, 12].map((strength, pick) => ({ strength, pick })))(
    'is lifted by $strength dB where it is said to be, and all the rest is as it was: number $pick',
    async ({ strength, pick }) => {
      const piece = pieceNamed('station')
      const planted = plant(fault, piece, strength, pick)
      expect(planted.said).toContain(`${strength} dB`)
      const at = middleOf(planted)
      const change = changeIn(piece, await reporter.changed(piece.document, planted.change))
      const lift = change.map((each) => each - Math.min(...change))
      const most = Math.max(...lift)
      // A band is wider than the middle of what is lifted, so its strength over all of it is a little less.
      expect(most).toBeGreaterThan(strength - 1.5)
      expect(most).toBeLessThan(strength + 0.5)
      expect(Math.abs(lift.indexOf(most) - bandAt(at))).toBeLessThanOrEqual(1)
      // Two octaves away hardly anything of it is left.
      for (const far of [at / 5, at * 5].filter((hz) => hz > 25 && hz < 17_000)) {
        expect(lift[bandAt(far)]).toBeLessThan(2)
      }
    },
  )

  it('is another one for each of six numbers, and then the first again', () => {
    const middles = Array.from({ length: 7 }, (_, pick) =>
      middleOf(plant(fault, pieceNamed('station'), 3, pick)),
    )
    expect(new Set(middles).size).toBe(6)
    expect(middles[6]).toBe(middles[0])
  })
})

describe('everything moved to the middle', () => {
  const fault = faultNamed('to_the_middle')

  it.each(fault.strengths.slice(0, 3))(
    'has %s in 100 of its sides taken away',
    async (strength) => {
      const { document, report } = pieceNamed('harbour')
      const width = report.whole.width ?? Number.NaN
      const planted = plant(fault, pieceNamed('harbour'), strength)
      const { whole } = (await reporter.changed(document, planted.change)).report
      expect(whole.width).toBeCloseTo(width + 20 * Math.log10(1 - strength / 100), 0)
    },
  )

  it('has no sides at its strongest, and fits nothing that has none', async () => {
    const { document } = pieceNamed('harbour')
    const planted = plant(fault, pieceNamed('harbour'), fault.strengths[3])
    const middle = await reporter.changed(document, planted.change)
    expect(fault.strengths[3]).toBe(100)
    expect(middle.report.whole.width).toBeNull()
    expect(fault.plant(middle, 100, 0)).toBeUndefined()
  })
})

describe('no rooms', () => {
  const fault = faultNamed('no_rooms')
  /**
   * A piece of which a section moves a room, and a control of it, beside
   * something else. One of its parts is sent to no room and stands to one side.
   */
  const moved = (): JsonObject =>
    changePiece(pieceNamed('station').document, {
      parts: { air: { pan: 0.4 } },
      spaces: { room: { level: -3, moves: { level: [-3, 0] } }, echo: { level: -50 } },
      sections: {
        A: { moves: { 'room.level': [-6, 0], 'echo.tape-echo.mix': [0.5, 1], 'lead.level': 0 } },
        B: { moves: { 'room.level': 0, 'stabs.pan': 0.2 } },
      },
    }).document

  it('turns each of them down by its strength, as far as one goes', async () => {
    const { report } = pieceNamed('station')
    for (const strength of fault.strengths.slice(0, 3)) {
      const planted = plant(fault, { document: moved(), report }, strength)
      expect(planted.said).toContain(`${strength} dB`)
      const { spaces, parts } = await read(moved(), planted)
      expect(spaces.map(({ name, level }) => [name, level])).toEqual([
        ['room', -3 - strength],
        ['echo', Math.max(-60, -50 - strength)],
      ])
      expect(parts.map(({ sends }) => [...sends])).toEqual([
        ...[[], [], [['room', -14]], [['echo', -12]], []],
      ])
    }
  })

  it('takes them away at the last, with all that is sent to them and what moves them', async () => {
    const { report } = pieceNamed('station')
    const { piece: before } = await checkPiece(moved())
    const piece = await read(
      moved(),
      plant(fault, { document: moved(), report }, fault.strengths[3]),
    )
    expect(piece.spaces).toEqual([])
    expect([before?.moves.length, piece.moves]).toEqual([1, []])
    expect(piece.parts).toEqual(before?.parts.map((part) => ({ ...part, sends: new Map() })))
    const targets = piece.form.map(({ moves }) => moves.map(({ target }) => target))
    expect(targets).toEqual([
      [{ kind: 'level', of: 'lead' }],
      [
        { kind: 'level', of: 'lead' },
        { kind: 'pan', of: 'stabs' },
      ],
    ])
  })

  it('leaves what moves a part or a group whose name begins with that of a room', async () => {
    const { report, document } = pieceNamed('station')
    const named = changePiece(document, {
      parts: { 'room.two': { sound: 'organ', role: 'pad' }, bass: { group: 'echo.low' } },
      groups: { 'echo.low': {} },
      sections: {
        A: {
          play: { 'room.two': { follow: 'chords' } },
          moves: { 'room.level': 0, 'room.two.level': [-6, 0], 'echo.low.level': [-6, 0] },
        },
      },
    }).document
    const { form } = await read(named, plant(fault, { document: named, report }, 60))
    expect(form[0].moves.map(({ target }) => target)).toEqual([
      { kind: 'level', of: 'room.two' },
      { kind: 'level', of: 'echo.low' },
    ])
  })

  it('fits no piece that has none', () => {
    for (const strength of fault.strengths) {
      expect(fault.plant(pieceNamed('arcade'), strength, 0)).toBeUndefined()
    }
  })
})

describe('an end that is faded out', () => {
  const fault = faultNamed('short_fade')

  it('goes out in the beats that are said, and nothing else of the mix changes', async () => {
    const { document } = pieceNamed('harbour')
    const before = (await checkPiece(document)).piece?.mix
    const faded = [16, 8, 4, 2]
    for (const [at, strength] of fault.strengths.entries()) {
      const planted = plant(fault, pieceNamed('harbour'), strength)
      expect(planted.said).toBe(`the end is faded out in ${faded[at]} beats`)
      expect((await read(document, planted)).mix).toEqual({ ...before, fadeOut: faded[at] })
    }
  })

  it('is faster than what is there', async () => {
    const { report } = pieceNamed('harbour')
    const fits = (fadeOut: number | string): boolean[] =>
      fault.strengths.map((strength) => {
        const { document } = changePiece(pieceNamed('harbour').document, { mix: { fadeOut } })
        return fault.plant({ document, report }, strength, 0) !== undefined
      })
    expect(fits(0)).toEqual([true, true, true, true])
    expect(fits(9)).toEqual([false, true, true, true])
    expect(fits('8')).toEqual([false, false, true, true])
    expect(fits(2)).toEqual([false, false, false, false])
  })

  it('takes no more than half of a piece, and fits none that goes round', () => {
    const { document, report } = pieceNamed('harbour')
    const fits = (more: Partial<NonNullable<typeof report.piece>>): boolean[] =>
      fault.strengths.map((strength) => {
        const piece = report.piece && { ...report.piece, ...more }
        return fault.plant({ document, report: { ...report, piece } }, strength, 0) !== undefined
      })
    expect(fits({ bars: 8 })).toEqual([true, true, true, true])
    expect(fits({ bars: 7 })).toEqual([false, true, true, true])
    expect(fits({ bars: 1 })).toEqual([false, false, false, true])
    expect(fits({ loop: true })).toEqual([false, false, false, false])
  })
})

// --- Silence -----------------------------------------------------------------------------

/** The seconds in which nothing is heard at each place of the form, with the name of its section. */
function silences({ rendered: { audio }, report }: Made): { name: string; seconds: number }[] {
  const { power } = hear(audio)
  return (report.piece?.sections ?? []).map(({ name, startSec, endSec }) => {
    const [from, to] = [startSec, endSec].map((sec) => Math.round(sec / HOP_SEC))
    let rows = 0
    for (let row = from; row < to; row += 1) {
      if (loudnessOf(power, row, row + 1) < -65) rows += 1
    }
    return { name, seconds: rows * HOP_SEC }
  })
}

describe('a section that falls silent, and everything at rest', () => {
  // In the first B is like A and says nothing of a level, and in the second A is played three times.
  const EMPTIED = [
    { emptied: 'A', name: 'bedroom', pick: 0 },
    { emptied: 'B', name: 'harbour', pick: 1 },
  ]
  it.each(atEach(faultNamed('emptied'), EMPTIED))(
    'emptied has $emptied of $name silent for $strength in 100 of its bars, and no other',
    async ({ emptied, name, pick, strength }) => {
      const before = silences(pieceNamed(name))
      const { change, said } = plant(faultNamed('emptied'), pieceNamed(name), strength, pick)
      const after = await reporter.changed(pieceNamed(name).document, change)
      const { power } = hear(after.rendered.audio)
      expect(said).toMatch(new RegExp(`^${emptied} `))
      silences(after).forEach(({ name: section, seconds }, at) => {
        const { startSec = 0, endSec = 0 } = after.report.piece?.sections[at] ?? {}
        const more = section === emptied ? ((endSec - startSec) * strength) / 100 : 0
        expect(Math.abs(seconds - before[at].seconds - more)).toBeLessThan(0.35)
        if (section !== emptied || strength === 100) return
        // It is the end of it that is silent, and it is heard until then.
        const [from, to] = [startSec, endSec].map((sec) => Math.round(sec / HOP_SEC))
        expect(loudnessOf(power, from + 1, from + 5)).toBeGreaterThan(-65)
        expect(loudnessOf(power, to - 5, to - 1)).toBeLessThan(-65)
      })
    },
  )

  it('emptied leaves something to be heard, so that one section alone is never silent all through', () => {
    const fault = faultNamed('emptied')
    expect(fault.plant(pieceNamed('waltz'), 75, 0)).toBeDefined()
    expect(fault.plant(pieceNamed('waltz'), 100, 0)).toBeUndefined()
  })

  const RESTING = [{ name: 'bedroom' }, { name: 'glasshouse' }, { name: 'waltz' }]
  it.each(atEach(faultNamed('rest'), RESTING))(
    'a rest is $strength beats long, inside the section of $name it is said to be in',
    async ({ name, strength }) => {
      const { document, report } = pieceNamed(name)
      const beat = 60 / (report.piece?.tempo[0] ?? Number.NaN)
      const before = silences(pieceNamed(name))
      const { change, said } = plant(faultNamed('rest'), pieceNamed(name), strength)
      expect(said).toContain(`${strength} beat`)
      expect(said).toMatch(/ A$/)
      const after = await reporter.changed(document, change)
      const { power } = hear(after.rendered.audio)
      silences(after).forEach(({ name: section, seconds }, at) => {
        const more = section === 'A' ? strength * beat : 0
        expect(Math.abs(seconds - before[at].seconds - more)).toBeLessThan(0.35)
        const { startSec = 0, endSec = 0 } = after.report.piece?.sections[at] ?? {}
        // It is in the middle: something is heard before it and after it.
        const [from, to] = [startSec, endSec].map((sec) => Math.round(sec / HOP_SEC))
        expect(loudnessOf(power, from + 1, from + 5)).toBeGreaterThan(-65)
        expect(loudnessOf(power, to - 5, to - 1)).toBeGreaterThan(-65)
      })
    },
  )

  it('a rest begins at a bar line, and leaves something of its section after it', () => {
    const fault = faultNamed('rest')
    /** The beats of the first section between which nothing is heard. */
    const restIn = (name: string, strength: number, bars?: number): unknown => {
      const { document, report } = pieceNamed(name)
      const { piece, ...rest } = report
      if (!piece) throw new Error('no piece')
      const sections = piece.sections.map((each) => ({ ...each, bars: bars ?? each.bars }))
      const made = { document, report: { ...rest, piece: { ...piece, sections } } }
      const { sections: changed } = fault.plant(made, strength, 0)?.change ?? {}
      const moves = (changed as { A: { moves: Record<string, [number, number][]> } } | undefined)?.A
      return moves?.moves['mix.level'].filter(([, db]) => db < 0).map(([beat]) => beat)
    }
    // Eight bars of three beats: it begins at the bar line that leaves about as much before it as after it.
    expect(restIn('waltz', 2)).toEqual([12, 14])
    expect(restIn('waltz', 4)).toEqual([9, 13])
    // Two bars, or six beats: what is as long as one of them has nothing after it.
    expect(restIn('waltz', 2, 2)).toEqual([3, 5])
    expect(restIn('waltz', 3, 2)).toBeUndefined()
    // One bar has no bar line inside it, and a rest that begins with it has nothing before it.
    expect(restIn('waltz', 1, 1)).toBeUndefined()
  })

  it.each(['emptied', 'rest'])('%s fits no section that moves the whole already', (name) => {
    const { document, report } = pieceNamed('bedroom')
    const fades = (section: string): JsonObject =>
      changePiece(document, { sections: { [section]: { moves: { 'mix.level': [-20, 0] } } } })
        .document
    const fault = faultNamed(name)
    // B is like A, so what A moves is moved in both.
    expect(fault.plant({ document: fades('A'), report }, fault.strengths[0], 0)).toBeUndefined()
    for (const pick of [0, 1]) {
      expect(plant(fault, { document: fades('B'), report }, fault.strengths[0], pick).said).toMatch(
        name === 'rest' ? / A$/ : /^A /,
      )
    }
  })

  it.each(['emptied', 'rest'])('%s fits no piece whose whole moves all through', (name) => {
    const { document, report } = pieceNamed('bedroom')
    const fault = faultNamed(name)
    const fits = (moves: JsonObject): boolean => {
      const fades = changePiece(document, { mix: { moves } }).document
      return fault.plant({ document: fades, report }, fault.strengths[0], 0) !== undefined
    }
    // What a section says of a level stands in place of what the whole does all through.
    expect([fits({ level: [-20, 0] }), fits({ 'mix.level': [-20, 0] })]).toEqual([false, false])
    expect(fits({})).toBe(true)
  })
})

// --- What is written ---------------------------------------------------------------------

/** For how many beats two notes of a part lie a third apart with the lower one under B flat 2, at each place of the form. */
function lowThirdsIn(piece: Piece, part: string): number[] {
  const timeline = new Timeline(piece.form, piece.loop)
  const played = perform(piece, timeline).find((each) => each.part.name === part)
  const all = [...(played?.notes ?? []), ...(played?.held ?? [])]
  return timeline.places.map(({ startSec, endSec, section: { tempo } }) => {
    let seconds = 0
    for (const one of all.filter(({ note }) => note < 46)) {
      for (const other of all.filter(({ note }) => [3, 4].includes(note - one.note))) {
        const from = Math.max(startSec, one.atSec, other.atSec)
        const to = Math.min(endSec, one.atSec + one.durSec, other.atSec + other.durSec)
        seconds += Math.max(0, to - from)
      }
    }
    return (seconds * tempo[0]) / 60
  })
}

describe('low thirds', () => {
  const fault = faultNamed('low_thirds')

  it.each([
    // A bass that follows the chords, a note that is held all through, and one that is written.
    ['harbour', 'bass', [1, 2, 4, 8]],
    ['glasshouse', 'low', [1, 2, 4, 8]],
    ['alone', 'piano', [1, 2, 4]],
  ] as const)(
    'in %s: "%s" has a third under B flat 2 for so many beats, in one section',
    async (name, part, beats) => {
      const { document } = pieceNamed(name)
      const before = await checkPiece(document)
      if (!before.piece) throw new Error('no piece')
      // A note is held for a moment into the next one, so there is a trace of it anywhere.
      expect(Math.max(...lowThirdsIn(before.piece, part))).toBeLessThan(0.15)
      for (const strength of beats) {
        for (const planted of places(fault, name, strength)) {
          const [, said, section] =
            /^"(.+)" plays .+ for \S+ beats?, in (\S+)$/.exec(planted.said) ?? []
          expect(said).toBe(part)
          const piece = await read(document, planted)
          lowThirdsIn(piece, part).forEach((found, at) => {
            const there = piece.form[at].name === section ? strength : 0
            expect(Math.abs(found - there)).toBeLessThan(0.15)
          })
          const codes = outlinePiece(piece).remarks.map(({ code }) => code)
          expect(codes).not.toContain('wrong_notes')
          expect(codes).not.toContain('rubbing_notes')
        }
      }
    },
  )

  it('goes on under the chord that comes next, with a third of that one', async () => {
    const { document } = pieceNamed('harbour')
    const piece = await read(document, plant(fault, pieceNamed('harbour'), 8))
    const added = notesIn(piece.form[0].lines.get('bass'))
    // Dm9 and then B flat major, each over the lowest of its own that a bass plays.
    expect(added.map(({ beat, beats, note }) => [beat, beats, note])).toEqual([
      [0, 4, 41],
      [4, 4, 38],
    ])
  })

  it('lies over each note of a bass that is struck in a rhythm, for as long as that', async () => {
    const { document } = pieceNamed('bedroom')
    const piece = await read(document, plant(fault, pieceNamed('bedroom'), 4))
    // E flat 2 on the first beat, just before the third and on it. Its third is G 2.
    const added = notesIn(piece.form[0].lines.get('bass'))
    expect(added.map(({ beat, beats, note }) => [beat, beats, note])).toEqual([
      [0, 1.75, 43],
      [1.75, 0.25, 43],
      [2, 2, 43],
    ])
    expect(lowThirdsIn(piece, 'bass')[0]).toBeCloseTo(4, 0)
  })

  it('knows a bass that follows the chords, also where its part plays lower elsewhere', async () => {
    const { document } = await reporter.changed(pieceNamed('harbour').document, {
      sections: { B: { play: { bass: 'C1:4' } } },
    })
    const { report } = await reporter.of(document)
    const piece = await read(document, plant(fault, { document, report }, 4))
    expect(lowThirdsIn(piece, 'bass').map((beats) => Math.round(beats))).toEqual([4, 4, 0, 4])
  })

  it('is another third where the chord over a note that is held is another', async () => {
    const held = await reporter.of({
      ...{ tempo: 120, parts: { low: { sound: 'felt-piano' } } },
      sections: { A: { bars: 2, chords: 'D | Dm', play: { low: { hold: 'D2' } } } },
    })
    expect(plant(fault, held, 8).change).toEqual({
      sections: {
        A: {
          play: {
            low: [
              { hold: 'D2' },
              {
                notes: [
                  [0, 4, 42],
                  [4, 4, 41],
                ],
              },
            ],
          },
        },
      },
    })
  })

  it('is no third that rubs against the chord', async () => {
    const over = (chords: string): Promise<Made> =>
      reporter.of({
        ...{ tempo: 120, key: 'C major', parts: { low: { sound: 'felt-piano' } } },
        sections: { A: { bars: 1, chords, play: { low: 'D2:4' } } },
      })
    // F is a half step over the E of the one, and F sharp is not in the key.
    expect(fault.plant(await over('Am'), 1, 0)).toBeUndefined()
    expect(fault.plant(await over('Dm'), 1, 0)).toBeDefined()
  })

  it('fits a bass that follows the chords as it is struck, and as long as it lasts', async () => {
    const { document, report } = await reporter.of({
      ...{ tempo: 120, key: 'D minor', parts: { bass: { sound: 'string-bass' } } },
      sections: { A: { bars: 2, chords: 'Dm | Gm', play: { bass: { follow: 'bass' } } } },
    })
    const over = (how: JsonObject, strength: number): unknown => {
      const played = changePiece(document, { sections: { A: { play: { bass: how } } } }).document
      const { sections } = fault.plant({ document: played, report }, strength, 0)?.change ?? {}
      const play = (sections as { A: { play: { bass: { notes: unknown }[] } } } | undefined)?.A.play
      return play?.bass.at(-1)?.notes
    }
    // D 2 with F 2, once in a bar, on every other beat, and in a rhythm of whole beats.
    expect(over({}, 4)).toEqual([[0, 4, 41]])
    const twice = [
      [0, 2, 41],
      [2, 2, 41],
    ]
    expect(over({ every: 2 }, 4)).toEqual(twice)
    expect(over({ rhythm: 'x.x.', step: 1 }, 4)).toEqual(twice)
    expect(over({ velocity: 40 }, 4)).toEqual([[0, 4, 41, 40]])
    // Each lasts for half of its time, and then it rests.
    expect(over({ hold: 0.5 }, 2)).toEqual([[0, 2, 41]])
    expect(over({ hold: 0.5 }, 4)).toBeUndefined()
    // Which notes these are only the engine knows.
    expect(over({ line: 'octaves' }, 1)).toBeUndefined()
    expect(over({ line: 'octaves', hold: 1 }, 1)).toBeUndefined()
    expect(over({ range: ['E1', 'E3'] }, 1)).toBeUndefined()
  })

  it('knows from where on a sound plays the bass that follows the chords', async () => {
    // It has nothing under G 2, so a D that it follows to is D 3, and only the G is low.
    const sound = recording(
      'a high bass',
      { seconds: 1, note: 60, takes: () => Promise.resolve([take(1, tone(100, 0.2))]) },
      { role: 'bass', range: [43, 67] },
    )
    const high = await new Reporter(sound).of({
      ...{ tempo: 120, key: 'G major', parts: { bass: { sound: 'a high bass' } } },
      sections: { A: { bars: 2, chords: 'D | G', play: { bass: { follow: 'bass' } } } },
    })
    expect(plant(fault, high, 1).change).toEqual({
      sections: { A: { play: { bass: [{ follow: 'bass' }, { notes: [[4, 1, 47]] }] } } },
    })
  })

  it('lies in the bars of its section, and not before the first of them', async () => {
    const early = (tune: string): Promise<Made> =>
      reporter.of({
        ...{ tempo: 120, parts: { tune: { sound: 'felt-piano' } } },
        sections: { A: { bars: 1, pickup: 1, play: { tune } } },
      })
    expect(fault.plant(await early('F#2:1 | F#4:4'), 1, 0)).toBeUndefined()
    expect(fault.plant(await early('F#4:1 | F#2:4'), 1, 0)).toBeDefined()
  })

  it('fits where there is room for one thing more that sounds together', async () => {
    const { report } = pieceNamed('alone')
    const among = (others: number): JsonObject => ({
      ...pieceNamed('alone').document,
      sections: {
        A: { bars: 4, play: { piano: ['F#2:4', ...Array<string>(others).fill('r:4 | F#4:4')] } },
      },
    })
    await read(among(6), plant(fault, { document: among(6), report }, 1))
    expect(fault.plant({ document: among(7), report }, 1, 0)).toBeUndefined()
  })

  it('fits no part of which no note is that low, and none that stops before it is over', () => {
    const { report } = pieceNamed('alone')
    const document = (piano: JsonObject['x']): JsonObject => ({
      ...pieceNamed('alone').document,
      sections: { A: { bars: 4, play: { piano } } },
    })
    const plays = (piano: JsonObject['x'], strength: number) =>
      fault.plant({ document: document(piano), report }, strength, 0)?.change
    expect(plays('F#4:4', 1)).toBeUndefined()
    expect(plays('F#2:2 r:2', 2)).toBeDefined()
    expect(plays('F#2:2 r:2', 4)).toBeUndefined()
    expect(plays('off', 1)).toBeUndefined()
    // Each of its notes lasts for half of its time, and then it rests.
    expect(plays({ notes: 'F#2:4', hold: 0.5 }, 2)).toBeDefined()
    expect(plays({ notes: 'F#2:4', hold: 0.5 }, 4)).toBeUndefined()
    // The last one rings on for longer than the section lasts.
    const last = { notes: 'F#4:4 | F#4:4 | F#4:4 | r:1 F#2:3', hold: 1.5 }
    expect(plays(last, 2)).toBeDefined()
    expect(plays(last, 4)).toBeUndefined()
    // From B flat 2 on a third is no more too low.
    expect(plays('A2:4', 1)).toBeDefined()
    expect(plays('Bb2:4', 1)).toBeUndefined()
    expect(plays('A2:1 Bb2:3', 2)).toBeUndefined()
    // Of several that are held the low one gets a third, and a note that is struck softly a soft one.
    const added = (piano: JsonObject['x']): unknown => {
      const { sections } = plays(piano, 1) ?? {}
      return (sections as { A: { play: { piano: unknown[] } } } | undefined)?.A.play.piano.at(-1)
    }
    expect(added({ hold: ['F#2', 'F#3'] })).toEqual({ notes: [[0, 1, 45]] })
    expect(added({ hold: 42 })).toEqual({ notes: [[0, 1, 45]] })
    expect(added('F#2:4@40')).toEqual({ notes: [[0, 1, 45, 40]] })
    // A note is over where the next one begins, also where the sum of its beats is a hair more than that.
    const close = [
      [0, 0.1, 42],
      [0.1, 0.2, 42],
      [0.3, 2, 42],
    ]
    expect(plant(fault, { document: document(close), report }, 1, 2).change).toEqual({
      sections: { A: { play: { piano: [{ notes: close }, { notes: [[0.3, 1, 45]] }] } } },
    })
    // With a note a third away there are two already, or there would be three.
    expect(plays(['F#2:4', 'A2:4'], 1)).toBeUndefined()
    expect(plays(['F#2:4', 'C#3:4'], 1)).toBeUndefined()
    expect(plays(['F#2:4', 'F#3:4'], 1)).toBeDefined()
    expect(plays(['F#2:4', 'r:2 A2:2'], 2)).toBeDefined()
    expect(plays(['F#2:4', 'r:2 A2:2'], 4)).toBeUndefined()
    // What a pattern comes to only the engine knows, and that can lie as near.
    expect(plays(['F#2:4', { follow: 'arp' }], 1)).toBeUndefined()
    expect(plays(['F#4:4', { notes: [[2, 1, 42]] }], 1)).toEqual({
      sections: {
        A: { play: { piano: ['F#4:4', { notes: [[2, 1, 42]] }, { notes: [[2, 1, 45]] }] } },
      },
    })
  })
})

describe('one bar over and over', () => {
  const fault = faultNamed('one_bar')

  /** What a part has written in each bar of the piece, one after another. */
  const barsIn = (piece: Piece, part: string): string[] =>
    piece.form.flatMap(({ lines, bars, beatsPerBar }) =>
      Array.from({ length: bars }, (_, bar) => {
        const from = bar * beatsPerBar
        const there = notesIn(lines.get(part)).filter(
          ({ beat }) => beat >= from && beat < from + beatsPerBar,
        )
        return JSON.stringify(there.map((note) => ({ ...note, beat: note.beat - from })))
      }),
    )
  /** The bar that comes most often in a row, of those in which something is written, and how often it does. */
  const inARow = (bars: readonly string[]): { bar: string; times: number } => {
    let most = { bar: '', times: 0 }
    let run = 0
    bars.forEach((bar, n) => {
      run = bar === '[]' ? 0 : bar === bars[n - 1] ? run + 1 : 1
      if (run > most.times) most = { bar, times: run }
    })
    return most
  }

  it.each([
    ['harbour', 'keys', [4, 8, 16]],
    ['glasshouse', 'bells', [4, 12]],
    ['station', 'lead', [4, 8, 12, 16]],
    ['waltz', 'tune', [4, 16]],
    ['alone', 'piano', [8]],
    ['loop', 'drops', [4, 8]],
  ] as const)(
    'in %s: "%s" has one of its bars so often in a row as it is said to, and no more often',
    async (name, part, fits) => {
      const { document } = pieceNamed(name)
      const before = (await checkPiece(document)).piece
      if (!before) throw new Error('no piece')
      const were = barsIn(before, part)
      expect(fault.strengths.filter((times) => fault.plant(pieceNamed(name), times, 0))).toEqual(
        fits,
      )
      for (const strength of fits) {
        const planted = plant(fault, pieceNamed(name), strength)
        const piece = await read(document, planted)
        const bars = barsIn(piece, part)
        const { bar, times } = inARow(bars)
        expect(inARow(were).times).toBeLessThan(strength)
        expect(times).toBe(strength)
        const [, said, inBar, section, often] =
          /^"(.+)" plays bar (\d+) of (\S+) over and over, (\d+) times in a row$/.exec(
            planted.said,
          ) ?? []
        expect([said, Number(often)]).toEqual([part, strength])
        // It is the bar that it is said to be, and in all others the part goes on with what it played there.
        const place = before.form.findIndex((each) => each.name === section)
        const first = before.form.slice(0, place).reduce((sum, each) => sum + each.bars, 0)
        expect(bar).toBe(were[first + Number(inBar) - 1])
        expect(bars.filter((each, n) => each !== bar && each !== were[n])).toEqual([])
        const others = (of: Piece) =>
          of.form.map(({ lines }) => [...lines].filter(([p]) => p !== part))
        expect(others(piece)).toEqual(others(before))
      }
    },
  )

  /** A piece for one piano, in bars of four beats. */
  const inBars = (tune: JsonObject['x'], bars: number, more: JsonObject = {}): Promise<Made> =>
    reporter.of({
      ...{ tempo: 240, parts: { tune: { sound: 'felt-piano' } }, ...more },
      sections: { A: { bars, play: { tune } } },
    })

  it('counts on from the last bar of a piece that goes round, and not from that of another', async () => {
    const tune = 'C4:4 | D4:4 | E4:4 | F4:4 | G4:4 | A4:4 | B4:4 | C4:4'
    // With the C it would be five in a row where the last bar goes on into the first.
    const [round, ends] = [await inBars(tune, 8, { loop: true }), await inBars(tune, 8)]
    expect(plant(fault, round, 4).said).toContain('plays bar 2 of A')
    expect(plant(fault, ends, 4).said).toContain('plays bar 1 of A')
  })

  it('goes on with what else it plays there, each as long as it is held, where there is room', async () => {
    const hands = (count: number): JsonObject[] =>
      Array.from({ length: count }, (_, n) => ({
        notes: Array.from({ length: 8 }, (_, bar) => `${'CDEFGAB'[(bar + n) % 7]}4:4`).join(' | '),
        hold: 0.5,
      }))
    const { document, report } = await inBars(hands(4), 8)
    const { form } = await read(document, plant(fault, { document, report }, 4))
    const notes = notesIn(form[0].lines.get('tune'))
    expect(notes).toHaveLength(4 * 8)
    expect(new Set(notes.map(({ beats }) => beats))).toEqual(new Set([2]))
    // Eight things sound together at the most, and these would be five in the bar and five after it.
    const five = await inBars(hands(5), 8)
    expect(fault.plant(five, 4, 0)).toBeUndefined()
    expect(fault.plant(five, 8, 0)).toBeDefined()
  })

  it('takes a note that begins a hair before a bar line for one of the bar after it', async () => {
    // Six times two thirds of a beat come to a hair less than four beats.
    const tune = '(C4:2/3)*6 D4:4 E4:4 (F4:2/3)*6 G4:4 A4:4 B4:4 C5:4'
    const { document, report } = await inBars(tune, 8)
    const { form } = await read(document, plant(fault, { document, report }, 4))
    const notes = notesIn(form[0].lines.get('tune')).map(({ note }) => note)
    expect(notes).toEqual([...Array<number>(4 * 6).fill(60), 67, 69, 71, 72])
  })

  /** A piece for one piano that plays four bars, and then this for so many more. */
  const fourBarsThen = (play: JsonObject, bars: number): Promise<Made> =>
    reporter.of({
      ...{ tempo: 240, parts: { tune: { sound: 'felt-piano' } }, form: 'A B' },
      sections: {
        A: { bars: 4, play: { tune: 'C4:4 | D4:4 | E4:4 | F4:4' } },
        B: { bars, play },
      },
    })

  it('fills a section to its end whatever was played there, and no further than that is written', async () => {
    const held = { tune: { hold: 'G3' } }
    expect(fault.plant(await fourBarsThen(held, 4), 8, 0)).toBeDefined()
    // After four bars of eight it would have to go on with what no bar of it says.
    expect(fault.plant(await fourBarsThen(held, 8), 8, 0)).toBeUndefined()
  })

  it('is nowhere beside a bar that is not written note by note, since that can be the same', async () => {
    const beside = (low: JsonObject['x'], form: string): Promise<Made> =>
      reporter.of({
        ...{ tempo: 240, parts: { low: { sound: 'string-bass' } }, form },
        sections: {
          A: { bars: 4, play: { low: 'C2:4 | D2:4 | E2:4 | F2:4' } },
          B: { bars: 4, chords: 'C | F | G | C', play: { low } },
        },
      })
    // The bass of B begins and ends with a C, which would be the fifth in a row.
    for (const form of ['A B', 'B A']) {
      expect(fault.plant(await beside({ follow: 'bass' }, form), 4, 0), form).toBeUndefined()
      expect(fault.plant(await beside('G2:4 | A2:4 | B2:4 | C3:4', form), 4, 0), form).toBeDefined()
    }
  })

  it.each([
    ['is off', { tune: 'off' }],
    ['is not named', {}],
  ])('comes in where the part %s, and lets it rest again after that', async (_, play) => {
    const { document, report } = await fourBarsThen(play, 8)
    const { form } = await read(document, plant(fault, { document, report }, 8))
    const notes = notesIn(form[1].lines.get('tune'))
    expect(notes.map(({ beat, note }) => [beat, note])).toEqual([0, 4, 8, 12].map((at) => [at, 60]))
  })

  it('is where the part plays already, before it comes in anywhere for it', async () => {
    const parts = { keys: { sound: 'felt-piano' }, tune: { sound: 'felt-piano' } }
    const keys = { hold: 'C3' }
    const joined = await reporter.of({
      ...{ tempo: 240, parts, form: 'A B C' },
      sections: {
        A: { bars: 2, play: { keys } },
        B: { bars: 2, play: { keys, tune: 'C4:4 | D4:4' } },
        C: { like: 'B' },
      },
    })
    const { change } = plant(fault, joined, 4)
    expect(Object.keys(change.sections as JsonObject)).toEqual(['B', 'C'])
  })

  it('leaves a section alone that is not in the row, also one that is like it', async () => {
    const { document } = pieceNamed('harbour')
    const before = (await checkPiece(document)).piece?.form[2]
    const { form } = await read(document, plant(fault, pieceNamed('harbour'), 8))
    expect(form.map(({ name }) => name)).toEqual(['A', 'A', 'B', 'A'])
    expect(form[2].lines.get('keys')).toEqual(before?.lines.get('keys'))
    expect(form[1].lines.get('keys')).not.toEqual(before?.lines.get('keys'))
  })

  it('keeps how hard each note of the bar is and how long it is held', async () => {
    const { report } = pieceNamed('alone')
    const document: JsonObject = {
      ...pieceNamed('alone').document,
      sections: {
        A: { bars: 4, play: { piano: ['r:4 | F#4:1@100 A4:5@40 | r:2', { hold: 'F#2' }] } },
      },
    }
    // What is held cannot be written in a bar.
    expect(fault.plant({ document, report }, 8, 0)).toBeUndefined()
    const written = changePiece(document, {
      sections: {
        A: { play: { piano: { notes: 'r:4 | F#4:1@100 A4:3@40~ | A4:2 r:2', hold: 0.5 } } },
      },
    }).document
    const { form } = await read(written, plant(fault, { document: written, report }, 8))
    const [first, second, ...rest] = notesIn(form[0].lines.get('piano'))
    expect(first).toMatchObject({ beat: 0, beats: 0.5, note: 66, velocity: 100 / 127 })
    expect(second).toMatchObject({ beat: 1, beats: 1.5, note: 69, velocity: 40 / 127 })
    expect(rest).toHaveLength(6)
    // How hard all of it is played goes into each note, and what rests in that bar is no part of it.
    const soft = changePiece(document, {
      sections: {
        A: {
          play: { piano: [{ notes: 'F#4:4 | A4:4', velocity: 0.5 }, 'r:4 | F#3:4 | r:4 | F#3:4'] },
        },
      },
    }).document
    expect(plant(fault, { document: soft, report }, 8).change).toEqual({
      sections: {
        A: { play: { piano: [{ notes: [0, 4, 8, 12].map((beat) => [beat, 4, 66, 64]) }] } },
      },
    })
  })

  it('goes on through no section of another meter, and through none with a pickup', async () => {
    const before = (section: JsonObject): Promise<Made> =>
      reporter.of({
        ...{ tempo: 240, parts: { tune: { sound: 'felt-piano' } }, form: 'A B' },
        sections: { A: { bars: 2, play: { tune: 'C4:4 | D4:4' } }, B: { bars: 2, ...section } },
      })
    const [like, unlike, early] = [
      await before({ play: { tune: 'E4:4 | D4:4' } }),
      await before({ meter: '3/4', play: { tune: 'E4:3 | D4:3' } }),
      await before({ pickup: 1, play: { tune: 'C4:1 | E4:4 | D4:4' } }),
    ].map((piece) => fault.plant(piece, 4, 0))
    expect(like).toBeDefined()
    expect(unlike).toBeUndefined()
    expect(early).toBeUndefined()
  })

  it('is found only where all that the part plays is written note by note', async () => {
    const plays = async (tune: JsonObject['x']): Promise<Planted | undefined> => {
      const piece = await reporter.of({
        ...{ tempo: 240, parts: { tune: { sound: 'felt-piano' } }, motifs: { C3: 'C5:4' } },
        sections: { A: { bars: 4, chords: 'C', play: { tune } } },
      })
      return fault.plant(piece, 4, 0)
    }
    const written = 'C4:4 | D4:4 | E4:4 | F4:4'
    expect(await plays([written, 'G3'])).toBeDefined()
    // A bass that follows the chords, and a motif whose name could be read as a note.
    expect(await plays([written, 'bass'])).toBeUndefined()
    expect(await plays([written, 'C3'])).toBeUndefined()
    // A list of notes is one thing, and no list of things that sound together.
    const list = ['C4', 'D4', 'E4', 'F4'].map((note, bar) => [4 * bar, 4, note])
    expect(await plays(list)).toBeDefined()
  })

  it('fits no part that plays one bar already', async () => {
    expect(fault.plant(pieceNamed('four'), 4, 0)).toBeUndefined()
    expect(fault.plant(await inBars('C4:4', 4), 4, 0)).toBeUndefined()
    expect(fault.plant(await inBars('C4:4 | C4:4 | C4:4 | D4:4', 4), 4, 0)).toBeDefined()
    // One that rests after four of them has no other bar to lose either: it would only come in for it.
    const thenRests = (last: string): Promise<Made> =>
      inBars(`C4:4 | C4:4 | C4:4 | ${last}:4 | r:4 | r:4 | r:4 | r:4`, 8)
    expect(fault.plant(await thenRests('C4'), 8, 0)).toBeUndefined()
    expect(fault.plant(await thenRests('D4'), 8, 0)).toBeDefined()
    // A note a sixth of a beat after the bar line makes another bar than one a quarter after it.
    const late = 'C4:1/4 D4:15/4 | C4:1/6 D4:23/6'
    expect(fault.plant(await inBars(`${late} | ${late}`, 4), 4, 0)).toBeDefined()
    // Two hands that change places from bar to bar play the same in each of the first four.
    const hands = [
      'C4:4 | E4:4 | C4:4 | E4:4 | G4:4 | A4:4',
      'E4:4 | C4:4 | E4:4 | C4:4 | G3:4 | A3:4',
    ]
    expect(fault.plant(await inBars(hands, 6), 4, 0)).toBeUndefined()
  })
})

describe('a thrown rhythm', () => {
  const fault = faultNamed('thrown_rhythm')

  /** Where in each bar of a piece a part strikes its chords, in beats, and how hard. */
  const struckIn = (piece: Piece, part: string): (readonly [beat: number, velocity: number])[][] =>
    piece.form.flatMap(({ lines, bars, beatsPerBar }) => {
      const hits = (lines.get(part) ?? []).flatMap((line) =>
        line.kind === 'follow' ? (line.options.rhythm ?? []) : [],
      )
      return Array.from({ length: bars }, (_, bar) =>
        hits
          .filter(({ beat }) => Math.floor(beat / beatsPerBar) === bar)
          .map(({ beat, velocity }) => [beat - bar * beatsPerBar, velocity] as const),
      )
    })

  it.each(
    atEach(fault, [
      { name: 'station', part: 'stabs' },
      { name: 'bedroom', part: 'keys' },
    ]),
  )(
    'in $name: "$part" strikes somewhere else in the first $strength of every four bars, and as often',
    async ({ name, part, strength }) => {
      const { document } = pieceNamed(name)
      const planted = plant(fault, pieceNamed(name), strength)
      const bars = strength === 1 ? '1 bar' : `${strength} bars`
      expect(planted.said).toBe(`"${part}" strikes its chords somewhere else in ${bars} of every 4`)
      const before = await read(document, { change: {}, said: '' })
      const after = await read(document, planted)
      const [were, are] = [before, after].map((piece) => struckIn(piece, part))
      expect(are.map((bar) => bar.length)).toEqual(were.map((bar) => bar.length))
      const isMoved = are.map((bar, n) => JSON.stringify(bar) !== JSON.stringify(were[n]))
      expect(isMoved).toEqual(were.map((_, n) => n % 4 < strength))
      const others = (of: Piece) =>
        of.form.map(({ lines }) => [...lines].filter(([p]) => p !== part))
      expect(others(after)).toEqual(others(before))
    },
  )

  it('is thrown anew for each section, also for one that is like another', async () => {
    const { document } = pieceNamed('station')
    const piece = await read(document, plant(fault, pieceNamed('station'), 4))
    const bars = struckIn(piece, 'stabs')
    expect(bars.slice(0, 8)).not.toEqual(bars.slice(8))
  })

  /** Four bars of chords that a piano plays in this way. */
  const played = (keys: JsonObject['x'], more: JsonObject = {}): JsonObject => ({
    ...{ tempo: 240, parts: { keys: { sound: 'felt-piano' } } },
    sections: { A: { bars: 4, chords: 'C | F | Am | G', play: { keys }, ...more } },
  })
  const often = { follow: 'chords', rhythm: 'X..o..x.' }

  it.each([
    ['sixteenths', { follow: 'chords', rhythm: 'X..o..x....o....' }, 0.25],
    ['thirds of a beat', { follow: 'chords', rhythm: 'X.o.x.x.o.x.', step: 1 / 3 }, 1 / 3],
  ])('keeps how hard its strokes are, and stays on the steps: %s', async (_, keys, step) => {
    const { report } = await reporter.of(played(often))
    const document = played(keys)
    const [were, are] = [{ change: {}, said: '' }, plant(fault, { document, report }, 4)].map(
      (planted) => read(document, planted),
    )
    const [[before], after] = [struckIn(await were, 'keys'), struckIn(await are, 'keys')]
    const hard = (bar: typeof before): number[] => bar.map(([, velocity]) => velocity).sort()
    for (const bar of after) {
      expect(hard(bar)).toEqual(hard(before))
      for (const [beat] of bar) expect(beat / step).toBeCloseTo(Math.round(beat / step), 6)
    }
  })

  it('fits no part that has no rhythm over the chords, or no other one with as many strokes', async () => {
    const { report } = await reporter.of(played(often))
    const { piece } = report
    if (!piece) throw new Error('no piece')
    const fits = (keys: JsonObject['x'], more: JsonObject = {}, of = report): boolean =>
      fault.plant({ document: played(keys, more), report: of }, 4, 0) !== undefined
    expect(fits(often)).toBe(true)
    expect(fits('C4:4 | F4:4 | A4:4 | G4:4')).toBe(false)
    expect(fits('chords')).toBe(false)
    expect(fits({ follow: 'chords', every: 2 })).toBe(false)
    expect(fits({ ...often, follow: 'bass' })).toBe(false)
    expect(fits({ ...often, rhythm: 'xxxx' })).toBe(false)
    expect(fits(often, { pickup: 1 })).toBe(false)
    const parts = piece.parts.map((part) => ({ ...part, loudness: null }))
    expect(fits(often, {}, { ...report, piece: { ...piece, parts } })).toBe(false)
  })
})

describe('at its strongest', () => {
  // Which of them a report finds at which strength is what the survey is for. This is one that it does.
  it.each(FAULTS)('$name is found by the report, where something looks for it', async (fault) => {
    const strongest = fault.strengths[3]
    const fits = (name: string): boolean =>
      fault.plant(pieceNamed(name), strongest, 2) !== undefined
    const { document, report } = pieceNamed(fits('station') ? 'station' : 'harbour')
    const { change } = plant(fault, { document, report }, strongest, 2)
    const spoilt = await reporter.changed(document, change)
    if (fault.raises.length === 0) expect(problemsIn(spoilt.report)).toEqual([])
    else expect(answerTo(fault, report, spoilt.report).answer).toBe('named')
  })
})
