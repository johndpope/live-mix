// The faults that can be planted in a finished piece. What a report makes of
// each is in the survey. Here it is whether a fault is what it says it is.

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { type JsonObject } from '../../core/json'
import { setAssetReader } from '../../dsp/assets'
import { type Fault, FAULTS, type Planted } from '../faults'
import { changePiece } from '../piece/change'
import { checkPiece } from '../piece/check'
import { type BeatNote } from '../music'
import { type Line, type Piece } from '../piece/format'
import { type Report } from '../report'
import { recording } from './piece-support'
import { CLEAN_PIECES } from './report-pieces'
import { type Made, problemsIn, Reporter } from './report-support'
import { readAssetsFromSource } from './support'

vi.setConfig({ testTimeout: 60_000, hookTimeout: 120_000 })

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

/** Every place that a fault finds in a piece, looked for from each number. */
function places(fault: Fault, name: string, strength = fault.strengths[0]): Planted[] {
  const all = Array.from({ length: 40 }, (_, pick) => fault.plant(pieceNamed(name), strength, pick))
  const said = new Map(all.flatMap((planted) => (planted ? [[planted.said, planted]] : [])))
  return [...said.values()]
}

describe('every fault', () => {
  it('has a name of its own, and strengths that rise', () => {
    expect(new Set(FAULTS.map(({ name }) => name)).size).toBe(FAULTS.length)
    expect(FAULTS.filter(({ of }) => of === 'place').length).toBeGreaterThan(4)
    for (const { strengths } of FAULTS) {
      expect(strengths).toHaveLength(4)
      expect([...strengths].sort((a, b) => a - b)).toEqual(strengths)
      expect(new Set(strengths).size).toBe(4)
    }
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

  it.each(FAULTS.filter(({ of }) => of === 'place'))(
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

describe('a part turned down or up', () => {
  const level = (piece: Piece, name: string): number | undefined =>
    piece.parts.find((part) => part.name === name)?.level

  it.each([
    ['turned_down', -1],
    ['turned_up', 1],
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

  it.each(['turned_down', 'turned_up', 'late'])('%s passes over a part that is silent', (name) => {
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
  })

  it.each(['turned_down', 'turned_up', 'second_bass', 'late'])(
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
  })

  it('fits a piece nowhere that has no written note', () => {
    expect(fault.plant(pieceNamed('four'), 0.25, 0)).toBeUndefined()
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

describe('at its strongest', () => {
  // Which of them a report finds at which strength is what the survey is for. This is one that it does.
  it.each(FAULTS)('$name is found by the report, where something looks for it', async (fault) => {
    const { document, report } = pieceNamed('station')
    const { change } = plant(fault, pieceNamed('station'), fault.strengths[3], 2)
    const spoilt = await reporter.changed(document, change)
    const codesOf = ({ problems, remarks }: Report): string[] =>
      [...problems, ...remarks].map(({ code }) => code)
    const before = codesOf(report)
    const came = codesOf(spoilt.report).filter((code) => !before.includes(code))
    if (fault.raises.length === 0) expect(problemsIn(spoilt.report)).toEqual([])
    else expect(fault.raises.some((code) => came.includes(code))).toBe(true)
  })
})
