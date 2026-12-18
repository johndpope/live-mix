// The note that a report offers in the place of a wrong one: it goes with the
// chord, rubs with nothing that sounds there, and lies where the part is.

import { describe, expect, it } from 'vitest'

import { type JsonObject } from '../../core/json'
import { TONE_FRAME } from '../report/tones'
import { BEAT, type MadeTone, partWritten, section, timeOf, toldOf } from './harmony-support'

/** What each problem of some parts says is to be done, and which part it is put down to. */
async function changesIn(
  chords: string,
  play: JsonObject,
  more: JsonObject = {},
): Promise<string[]> {
  const { problems } = await toldOf(section(chords, play, more))
  return problems.map(({ parts = [], how }) => `${parts.at(0)}: ${how}`)
}

describe('the note that is offered for a wrong one', () => {
  it('lies near where a line is, also where the line is too low for the chord', async () => {
    // C4 right over the B3 that the keys hold. An octave up it would rub with that as well, and no line leaps two.
    const play: JsonObject = { keys: '[A2 E3 B3]:8', voice: 'E4:2 D4:2 C4:4' }
    const right = ['voice: Write B3 or A3 for C4 in A, bar 2, beat 1']
    expect(await changesIn('Am9 | Am9', play, { key: 'A minor' })).toEqual(right)
    // C#4 is the raised sixth of this key, and would be a major third over a minor chord.
    expect(await changesIn('Am9 | Am9', play, { key: 'E minor' })).toEqual(right)
  })

  it('goes up in a chord to where it rubs with none of the others', async () => {
    // B2 under the C3 of the bass. An octave up it would rub with the C5 of a voice, so it goes up two.
    const play: JsonObject = { keys: '[B2 G3 E4]:8', bass: 'C3:8', voice: 'C5:8' }
    expect(await changesIn('Cmaj7 | Cmaj7', play, { key: 'C major' })).toEqual([
      'keys: Write B4 for B2 in A, bar 1, beat 1',
    ])
  })

  it('is of the key where a chord is only read that has another one', async () => {
    // A and E may be of A major. Nobody plays a C sharp.
    const play: JsonObject = { keys: '[E3 A3]:4', bass: 'A2:4', voice: 'Bb3:4' }
    expect(await changesIn('', play, { key: 'F major' })).toEqual([
      'voice: Write A3 or C4 for Bb3 in A, bar 1, beat 1',
    ])
    // Here the keys do, and the voice may go up to it.
    const third: JsonObject = { ...play, keys: '[E3 A3 C#4]:4' }
    expect(await changesIn('', third, { key: 'F major' })).toEqual([
      'voice: Write A3 or Db4 for Bb3 in A, bar 1, beat 1',
    ])
  })

  it('may lie beside a colour of its chord, and beside a note that a tune only passes', async () => {
    // A4 is the ninth of G minor, and B flat its third: the two are told of no more than any ninth.
    for (const voice of ['Bb4:2 A4:2', 'Bb4:2 A4:.5 G4:1.5']) {
      const play: JsonObject = { keys: '[G3 B3 D4]:4', voice }
      expect(await changesIn('Gm', play, { key: 'G minor' })).toEqual([
        'keys: Write Bb3 or C4 for B3 in A, bar 1, beat 1',
      ])
    }
  })

  it('stands for the whole of a note that is wrong from its start, and rubs with another one only later', async () => {
    // G sharp is outside of D minor from the first beat on, and the A of the voice comes on the third.
    const late: JsonObject = { keys: '[F3 G#3 C4 D4]:4', voice: 'E4:2 A4:2' }
    expect(await changesIn('Dm', late, { key: 'F major' })).toEqual([
      'keys: Write A3 or G3 for Ab3 in A, bar 1, beat 1',
    ])
    // Here a D of the voice comes twice.
    const twice: JsonObject = { keys: '[G3 Bb3 Db4 F4]:4', voice: 'D4:1 Bb4:1 D4:2' }
    expect(await changesIn('Gm', twice, { key: 'F major' })).toEqual([
      'keys: Write D4 or C4 for Db4 in A, bar 1, beat 1',
    ])
  })

  it('may be one beside which another note of the part only rings on, and none that the part has down', async () => {
    const play: JsonObject = { keys: 'A3:2 [G3 B3 D4]:2', voice: 'r:2 Bb4:2' }
    const document = section('Gm7', play, { key: 'G minor' })
    /** The change where the A3 is heard for this many beats under the chord after it, with its key up or down. */
    const changeWith = async (beats: number, isDown: boolean): Promise<string> => {
      const tones: readonly MadeTone[] = [
        [57, 0, 2 + beats],
        ...[55, 59, 62].map((note): MadeTone => [note, 2, 2]),
      ]
      const keys = partWritten('keys', tones, timeOf('Gm7'))
      const up = Math.round((2 * BEAT) / TONE_FRAME)
      const heard = keys.tones.map((tone, i) => (i > 0 || isDown ? tone : { ...tone, down: up }))
      const { problems } = await toldOf(document, { keys: { ...keys, tones: heard } })
      return problems.map(({ how }) => how).join('; ')
    }
    const right = 'Write Bb3 or C4 for B3 in A, bar 1, beat 3'
    expect(await changeWith(1, false)).toBe(right)
    // Two notes of one hand that overlap for a moment are no chord.
    expect(await changeWith(0.2, true)).toBe(right)
    expect(await changeWith(1, true)).toBe('Write C4 for B3 in A, bar 1, beat 3')
  })
})
