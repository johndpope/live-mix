// What a part that follows the chords is told to do where its notes rub: the
// smallest change after which it lays the chords out without that. Nobody has
// heard yet how loud the notes are that it would play then, so each is taken to
// be as loud as the key next to it.

import { describe, expect, it } from 'vitest'

import { type JsonObject } from '../../core/json'
import { type PartHeard } from '../report/harmony-scene'
import {
  changed,
  codes,
  type MadeOf,
  type MadeTone,
  partWritten,
  section,
  timeOf,
  toldOf,
} from './harmony-support'
import { recording } from './piece-support'

describe('a part that follows the chords', () => {
  // Between B2 and D4 a D sharp of the first chord lies beside an E in every way to play four of its notes.
  const row = 'Emaj9 | C#m7 | Amaj7 | B6'
  const inE = { key: 'E major' }
  const keys = { follow: 'chords', range: ['B2', 'D4'] }

  it('lays them out in a note less where that has no two that rub', async () => {
    const told = await toldOf(section(row, { keys }, inE))
    expect(codes(told)).toEqual(['clash_in_part keys'])
    const [problem] = told.problems
    expect(problem.said).toMatch(
      /^two notes of "keys" rub: D#3 beside E3, a half step apart, .* in A, bar 1, beat 1 .*: so low, two tones that near are mud, though the chord has both$/,
    )
    expect(problem.try).toEqual({ sections: { A: { play: { keys: { voices: 3 } } } } })
    expect(problem.how).toBe(
      'It follows the chords: let it play 3 notes of each, and it lays them out without that, or write out its notes',
    )
    expect((await toldOf(changed(told, problem))).problems).toEqual([])
  })

  it('is not kept from that by a far softer tone, also where its own come in slowly', async () => {
    const rubs: MadeTone[] = [
      [51, 0, 4],
      [52, 0, 4],
    ]
    const played = partWritten('keys', rubs, timeOf(row))
    // Each comes up by 20 dB in half a second, and is 18 dB over the D#3 beside it by then.
    const slow = played.tones.map((tone) => ({
      ...tone,
      level: tone.level.map((level, n) => level - Math.max(0, 20 - n)),
    }))
    const told = await toldOf(section(row, { keys, voice: 'D#3:16' }, inE), {
      keys: { ...played, tones: slow },
      voice: [[51, 0, 16, { gain: 0.0126 }]],
    })
    expect(codes(told)).toEqual(['clash_in_part keys'])
    expect(told.problems[0].how).toMatch(/^It follows the chords: let it play 3 notes of each, /)
  })

  it('gives way to a line whose note is of the chord as well', async () => {
    // The root of the first chord is sung over the seventh that it plays. By itself it has no two that rub.
    const play = { keys: { follow: 'chords', voices: 3 }, voice: 'C5:4 | r:12' }
    const told = await toldOf(section('Cmaj9 | Am9 | Dm9 | G13', play, { key: 'C major' }))
    expect(codes(told)).toEqual(['clash keys'])
    const [clash] = told.problems
    expect(clash.said).toMatch(/^"keys" rubs with "voice": B3 beside C5, .* in A, bar 1, beat 1 /)
    expect(clash.how).toMatch(/^It follows the chords: let it play from E3 to E5, /)
    expect((await toldOf(changed(told, clash))).problems).toEqual([])
  })

  it('or else in the nearest range that has none, with those of the other parts as well', async () => {
    // Down there any three notes are mud, and so is a C sharp over the D of the bass, which is told with it.
    const deep = { follow: 'chords', range: ['C2', 'D3'], voices: 4 }
    const document = section('Dmaj7 | Dmaj7', { keys: deep, bass: 'D2:8' }, { key: 'D major' })
    const told = await toldOf(document)
    expect(codes(told)).toEqual(['clash keys'])
    const [clash] = told.problems
    expect(clash.how).toMatch(
      /^It follows the chords: let it play from [A-G]#?[23] to [A-G]#?[34], and/,
    )
    // By itself it is told of the two that it has in one hand, and the same change answers them.
    const alone = await toldOf(section('Dmaj7 | Dmaj7', { keys: deep }, { key: 'D major' }))
    expect(codes(alone)).toEqual(['clash_in_part keys'])
    expect(alone.problems[0].how).toMatch(/^It follows the chords: let it play /)
    expect((await toldOf(changed(told, clash))).problems).toEqual([])
  })

  it('keeps a range in which its flat ninth lies an octave higher, over a third of the chord', async () => {
    // It plays a C flat beside the B flat of the bass. From G3 up that is a C flat 5, with a D under it.
    const play = { keys: { follow: 'chords', range: ['F3', 'B4'] }, bass: 'Bb3:4' }
    const told = await toldOf(section('Bb7b9', play, { key: 'Eb minor' }))
    expect(codes(told)).toEqual(['clash keys'])
    const [clash] = told.problems
    expect(clash.how).toMatch(/^It follows the chords: let it play from G3 to Db5, /)
    expect((await toldOf(changed(told, clash))).problems).toEqual([])
  })

  it('has its notes written out where there is no such way', async () => {
    // Its sound has one octave and no more, and two notes are no chord.
    const pad = recording('pad', { seconds: 2, note: 60 }, { range: [50, 62] })
    const play = { pad: { follow: 'chords', voices: 3 } }
    const document = {
      ...section('Emaj7 | Emaj7', play, inE),
      parts: { pad: { sound: 'pad' } },
    }
    const [problem] = (await toldOf(document, {}, pad)).problems
    expect(problem.code).toBe('clash_in_part')
    expect(problem.try).toBeUndefined()
    expect(problem.how).toBe('It follows the chords: write out its notes there')
  })
})

describe('a note that a part would play instead', () => {
  // In three notes it lays the chord out as F3, A3 and E4, and the F rubs with an E2 of the bass.
  // From D flat up it is A3, E4 and F4, of which the F rubs with an E3 where that is about as loud.
  const keys = { follow: 'chords', voices: 3, range: ['C3', 'C5'] }
  const higher = /^It follows the chords: let it play from Db3 to Db5, /
  const nowhere = /^It follows the chords: write out its notes there$/

  const at = (db: number): MadeOf => ({ gain: 10 ** (db / 20) })
  /** The three keys that it plays, the E so loud in dB and for so many beats. */
  const played = (db = -20, beats = 4): PartHeard => {
    const tones: MadeTone[] = [
      [53, 0, 4],
      [57, 0, 4],
      [64, 0, beats, at(db)],
    ]
    return partWritten('keys', tones, timeOf('Fmaj7', { bars: 1 }))
  }
  /** What is named for its clash, where it was heard like this beside an E2 and what a voice plays, each of them at -20 dB. */
  const howOf = async (heard: PartHeard, voice?: string, more: JsonObject = {}) => {
    const play = { keys, bass: 'E2:4', ...(voice && { voice }) }
    const told = await toldOf(section('Fmaj7', play, { key: 'F major', ...more }), { keys: heard })
    expect(codes(told)).toEqual(['clash keys'])
    return told.problems[0].how
  }

  it('is as loud as the key next to it, give or take 3 dB', async () => {
    // Two notes are mud up to 10 dB from each other. The F4 lies next to the E4.
    expect(await howOf(played(-34), 'E3:4')).toMatch(higher)
    expect(await howOf(played(-32), 'E3:4')).toMatch(nowhere)
  })

  it('is as loud as the earlier of two such keys that are as near to it in time', async () => {
    // The F4 is struck in the second bar, and an E4 was heard in the first and in the third.
    const play = { keys, bass: 'r:4 E2:4 r:4', voice: 'r:4 E3:4 r:4' }
    const three = section('Fmaj7 | Fmaj7 | Fmaj7', play, { key: 'F major' })
    const howBetween = async (first: number, third: number): Promise<string | undefined> => {
      const tones: MadeTone[] = [
        [64, 0, 4, at(first)],
        [53, 4, 4],
        [57, 4, 4],
        [64, 8, 4, at(third)],
      ]
      const heard = partWritten('keys', tones, timeOf('Fmaj7', { bars: 3 }))
      const told = await toldOf(three, { keys: heard })
      expect(codes(told)).toEqual(['clash keys'])
      return told.problems[0].how
    }
    expect(await howBetween(-34, -20)).toMatch(higher)
    expect(await howBetween(-20, -34)).toMatch(nowhere)
  })

  it('dies away as that does, and goes on as it was at the end of it', async () => {
    const late = 'r:2 E3:2'
    const dying = ({ tones, ...part }: PartHeard): PartHeard => ({
      ...part,
      tones: tones.map((tone) => ({ ...tone, level: tone.level.map((db, n) => db - n / 2) })),
    })
    expect(await howOf(dying(played()), late)).toMatch(higher)
    expect(await howOf(played(), late)).toMatch(nowhere)
    expect(await howOf(played(-20, 1), late)).toMatch(nowhere)
  })

  it('has the octave of that key which its instrument adds', async () => {
    // Under each key it sounds the one an octave lower: F3 under F4, and that rubs with the E2.
    const adding = (...levels: readonly number[]): PartHeard => {
      const { tones, ...part } = played()
      const added = tones.map((tone, n) => ({
        ...{ ...tone, note: tone.note - 12, isAdded: true },
        level: tone.level.map(() => levels[n]),
      }))
      return { ...part, tones: [...tones, ...added] }
    }
    expect(await howOf(adding(-20, -20, -45))).toMatch(higher)
    expect(await howOf(adding(-45, -45, -20))).toMatch(nowhere)
  })

  it('is not taken for as soft as what only rings on from the round before', async () => {
    // The E4 that is nearest to the start was struck a second before it. The next one is as loud as all others.
    const { tones, ...part } = played(-40, 1)
    const [f, a, e] = tones
    const again = partWritten('keys', [[64, 3, 1]], timeOf('Fmaj7', { bars: 1 })).tones
    const round = { ...part, tones: [f, a, { ...e, since: -40 }, ...again] }
    expect(await howOf(round, 'E3:4', { loop: true })).toMatch(nowhere)
    expect(await howOf({ ...part, tones: [f, a, e] }, 'E3:4', { loop: true })).toMatch(higher)
  })
})
