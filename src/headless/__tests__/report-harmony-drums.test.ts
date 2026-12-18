// A drum that rings on a tone of its own is heard as a voice of the harmony:
// what is told of it, and how it is tuned. A stroke that is over before it is a
// tone, and one that lies between two keys, are none.

import { describe, expect, it } from 'vitest'

import { type JsonObject, type JsonValue } from '../../core/json'
import { type PartSound } from '../piece/format'
import { type Problem } from '../report'
import { Scene } from '../report/harmony-scene'
import { twelveOf } from '../report/harmony-twelve'
import {
  faultsOf,
  type MadeTone,
  partHeard,
  partKnown,
  sampled,
  timeOf,
  toldOf,
} from './harmony-support'
import { recording } from './piece-support'

/** A stroke on the first beat of every bar, which dies away by so many dB a second while it rings. */
const four = (note: number, beats: number, dies = 12): MadeTone[] =>
  [0, 4, 8, 12].map((beat) => [note, beat, beats, { gain: 0.2, dies, partials: 1 }])

describe('a drum that rings', () => {
  it('rubs with a bass where it is a half step from it, and not where it lies between two keys', () => {
    const inAb = timeOf('Ab')
    const bass = [0, 4, 8, 12].map((beat): MadeTone => [44, beat, 3.8])
    const drum = (note: number): string[] =>
      faultsOf([partHeard('bass', bass), partHeard('drum', four(note, 2), 'ear', true)], inAb)
    expect(drum(31.05)).toEqual([0, 4, 8, 12].map((beat) => `clash 44.0 31.0 at ${beat}`))
    expect(drum(31.25)).toEqual([])
    expect(drum(30.75)).toEqual([])
  })

  it('is outside chord and scale as a bass is, where it is low and lies on a key', () => {
    const inF = timeOf('', { key: 'F major' })
    const chord = [53, 57, 60].map((note): MadeTone => [note, 0, 15.5, { gain: 0.05 }])
    const told = (note: number, beats: number): string[] => {
      const heard = partHeard('drum', four(note, beats), 'ear', true)
      return faultsOf([partKnown('pad', chord, inF), heard], inF)
    }
    // Six hundredths under a B, a tritone under the F, in every bar.
    expect(told(34.94, 2)).toEqual([0, 4, 8, 12].map((beat) => `outside 34.9 at ${beat}`))
    // A C, a stroke that is over before it is a tone, one that lies between two keys, and one that is not low.
    expect(told(36, 2)).toEqual([])
    expect(told(34.94, 0.9)).toEqual([])
    expect(told(34.8, 2)).toEqual([])
    expect(told(51, 2)).toEqual([])
  })

  it('bends no note of a blues, as a tune does', () => {
    const inF = timeOf('F7 | Bb7 | F7 | C7', { key: 'F major' })
    const chord = partKnown('pad', [[57, 0, 3.9, { gain: 0.05 }]], inF)
    const told = (note: number, struck: boolean): string[] =>
      faultsOf([chord, partKnown('other', [[note, 0, 2]], inF, struck)], inF)
    expect(told(71, false)).toEqual([])
    expect(told(35, true)).toEqual(['outside 35.0 at 0'])
  })

  it('counts among the twelve notes for as long as it is heard as one', () => {
    const inF = timeOf('', { key: 'F major' })
    const pad = partKnown('pad', [[53, 0, 16]], inF)
    const twelve = (...drum: Parameters<typeof four>): number[] =>
      twelveOf(new Scene([pad, partHeard('drum', four(...drum), 'ear', true)], inF))
    const heard = (all: readonly number[]): number[] =>
      all.flatMap((percent, note) => (percent > 0 ? [note] : []))
    // The F of the pad, and a kick on B that rings for two beats of each four.
    expect(heard(twelve(34.94, 2))).toEqual([5, 11])
    expect(heard(twelve(34.94, 0.9))).toEqual([5])
    // It rings for as long, and goes under in the pad after half a second.
    expect(heard(twelve(34.94, 2, 60))).toEqual([5])
  })

  it('is to be tuned, and not to be written elsewhere', async () => {
    const drums = partKnown('drums', [[63, 0, 4]], timeOf('Dm'), true)
    const play = { drums: { steps: { 'high tom': 'x...' } }, keys: '[D4 F4 A4]:4' }
    const document = {
      parts: { drums: { sound: 'drum-kit' }, keys: { sound: 'tine-piano' } },
      sections: { A: { bars: 1, chords: 'Dm', play } },
    }
    const { problems } = await toldOf(document, { drums })
    expect(problems.map(({ parts }) => parts)).toEqual([['drums', 'keys']])
    expect(problems[0].how).toBe('Tune it 1 semitone down, or take another sound for it')
    // Nothing tunes all of this kit.
    expect(problems[0].try).toBeUndefined()
  })

  it('is tuned by the change where it has a part to itself', async () => {
    const kit: PartSound = {
      ...{ ...sampled({ tune: 2, fine: 50 }), id: 'my-kit', name: 'My kit', role: 'drums' },
      drums: { kick: 36, snare: 38 },
    }
    const kick = [0, 4, 8, 12].map((beat): MadeTone => [34.94, beat, 2])
    const told = async (steps: JsonObject): Promise<Problem> => {
      const document = {
        ...{ key: 'F major', parts: { drums: { sound: 'my-kit' }, keys: { sound: 'tine-piano' } } },
        sections: { A: { bars: 4, play: { drums: { steps }, keys: '[F3 A3 C4]:16' } } },
      }
      const drums = partKnown('drums', kick, timeOf(''), true)
      const { problems } = await toldOf(document, { drums }, kit)
      expect(problems.map(({ code }) => code)).toEqual(['tone_outside'])
      return problems[0]
    }
    const { said, how, try: change } = await told({ kick: 'x... x... x... x...' })
    expect(said).toBe(
      '"drums" rings on B1 for 2 beats in A, bar 1, beat 1 (0:00), which neither the chord nor the scale around it has, and 3 more such tones',
    )
    expect(how).toBe('Tune it 1 semitone up, or take another sound for it')
    // It was 2.5 half steps up, and a C is 1.06 over what it rings on: 3.56.
    expect(change).toEqual({ parts: { drums: { params: { tune: 4, fine: -44 } } } })
    // A snare in the same part would be tuned with it.
    const both = await told({ kick: 'x... x... x... x...', snare: '..x. ..x. ..x. ..x.' })
    expect(both.how).toBe(how)
    expect(both.try).toBeUndefined()
  })

  describe('that is a recording', () => {
    const boom = recording('boom', { note: 34.94, seconds: 2 })
    const kick = [0, 4, 8, 12].map((beat): MadeTone => [34.94, beat, 2])
    const chords = ['Fmaj7', 'Dm7', 'Bbmaj7', 'C7']
    /** What is told of it where it rings on the first beat of four bars, struck as each section of the piece says it, over a low hand. */
    const told = async (
      sections: readonly JsonValue[],
      low: JsonValue = 'off',
    ): Promise<Problem> => {
      const bars = 4 / sections.length
      const names = sections.map((_, i) => `S${i + 1}`)
      const each = sections.map((plays, i) => ({
        ...{ bars, chords: chords.slice(i * bars, (i + 1) * bars).join(' | ') },
        play: { boom: plays, keys: { follow: 'chords' }, low },
      }))
      const keys = { sound: 'tine-piano' }
      const document = {
        ...{ key: 'F major', loop: false, form: names.join(' ') },
        parts: { boom: { sound: 'boom', role: 'kick' }, keys, low: keys },
        sections: Object.fromEntries(each.map((section, i) => [names[i], section])),
      }
      const drum = partKnown('boom', kick, timeOf(''), true)
      const { problems } = await toldOf(document, { boom: drum }, boom)
      const its = problems.filter(({ parts }) => parts?.at(0) === 'boom')
      expect(its).toHaveLength(1)
      return its[0]
    }
    const x = 'x...............'
    const how = 'Strike it at C2 all through, or take another sound for it'

    it('is struck at another note all through, and in the same steps', async () => {
      // No chord has a B. A B flat lies as near to it as a C, and in two of them beside an A.
      const written = await told([x])
      expect(written.how).toBe(how)
      const steps = { C2: x }
      expect(written.try).toEqual({ sections: { S1: { play: { boom: { steps } } } } })
      const slower = await told([{ steps: 'x.......', step: 0.5 }])
      const play = { boom: { steps: { C2: 'x.......' }, step: 0.5 } }
      expect(slower.try).toEqual({ sections: { S1: { play } } })
    })

    it('has its notes written in another way by hand', async () => {
      for (const sections of [['B1:4'], [x, 'B1:4']]) {
        const inNotes = await told(sections)
        expect(inNotes.how).toBe(how)
        expect(inNotes.try).toBeUndefined()
      }
    })

    it('goes where three of four strokes fit, and is another sound where there is no such note', async () => {
      // Beside these two there is no room for a G, an A, a C or a D.
      const beside = '[Ab1 Db2]:4'
      expect((await told([x], `${beside} | r:4 | r:4 | r:4`)).how).toBe(how)
      const another = 'Take another sound for it'
      expect((await told([x], `${beside} | ${beside} | r:4 | r:4`)).how).toBe(another)
    })
  })

  it('has its notes written elsewhere where it plays several, as a part has that is no drum', async () => {
    const kettle = recording('kettle', { note: 41, seconds: 2 }, { role: 'drums' })
    const told = async (plays: string, tones: MadeTone[], struck: boolean): Promise<unknown> => {
      const document = {
        ...{ key: 'F major', loop: false },
        parts: { kettle: { sound: 'kettle' }, bass: { sound: 'string-bass' } },
        sections: { A: { bars: 1, chords: 'F', play: { kettle: plays, bass: 'F2:2 C2:2' } } },
      }
      const its = partKnown('kettle', tones, timeOf('F'), struck)
      const { problems } = await toldOf(document, { kettle: its }, kettle)
      return problems.map((each) => each.how)
    }
    const right = ['Write C2 or A1 for B1 in A, bar 1, beat 3']
    const two: MadeTone[] = [
      [41, 0, 2],
      [35, 2, 2],
    ]
    expect(await told('F2:2 B1:2', two, true)).toEqual(right)
    expect(await told('r:2 B1:2', two.slice(1), false)).toEqual(right)
  })

  it('is tuned by its own strokes, whatever the other drums of its kit ring on', async () => {
    const strokes: MadeTone[] = [
      [35, 0, 2],
      [45, 2, 2],
    ]
    const kit: PartSound = {
      ...{ ...sampled(), id: 'my-kit', name: 'My kit', role: 'drums' },
      drums: { kick: 36, tom: 45 },
    }
    const document = {
      ...{ key: 'F major', loop: false },
      parts: { drums: { sound: 'my-kit' }, keys: { sound: 'tine-piano' } },
      sections: {
        A: {
          ...{ bars: 1, chords: 'F' },
          play: { drums: { steps: { kick: 'x...', tom: '..x.' } }, keys: '[F3 A3 C4]:4' },
        },
      },
    }
    const drums = partKnown('drums', strokes, timeOf('F'), true)
    const { problems } = await toldOf(document, { drums }, kit)
    expect(problems.map((each) => each.how)).toEqual([
      'Tune it 1 semitone up, or take another sound for it',
    ])
  })
})
