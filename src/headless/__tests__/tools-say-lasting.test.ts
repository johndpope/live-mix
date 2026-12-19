// How long the keys of an instrument last that was made here: what is said of
// those that go round and of those that are over, the shortest first, and what
// makes for longer ones. The keys are made up here, each with its seconds.

import { describe, expect, it } from 'vitest'

import { madeHeard } from '../../library/__tests__/made-sounds'
import { type Take } from '../../library/instruments/own'
import { type InstrumentZone, type LibraryInstrument } from '../../library/types'
import { lastingSaid } from '../tools/say-lasting'

const RATE = 48_000
/** A key with the seconds of its recordings, and what those are asked for or go round in. */
type Key = readonly [seconds: number | readonly number[], loop?: Take['loop']]
const ROUND = { start: RATE, end: 3 * RATE, fadeSec: 0.5 }

interface Made {
  readonly family?: LibraryInstrument['family']
  /** What is asked for all of them. */
  readonly loop?: false
  readonly isLookedAt?: boolean
  readonly isAskedFor?: boolean
  /** By how many dB each recording is louder at its loudest than as a whole. */
  readonly louder?: number
}
const named = (value: LibraryInstrument['family']['value']): LibraryInstrument['family'] => ({
  ...{ value, from: 'name', sure: 0.9 },
})

/** What is said of these keys, from A3 up. */
function said(
  keys: readonly Key[],
  { family = named('winds'), loop, louder = 4, ...looks }: Made = {},
): string[] {
  const all = keys.map(([seconds, own], i) => ({
    key: 57 + i,
    takes: [seconds].flat().map((sec, n): Take => ({
      ...{ sound: `${sec}:${i}:${n}`, name: `take ${n}` },
      ...(own !== undefined && { loop: own }),
    })),
  }))
  const zones = all.flatMap(({ key, takes }) =>
    takes.map(({ sound, loop: own }): InstrumentZone => ({
      ...{ sound, rootNote: key, lowNote: key, highNote: key },
      ...(typeof own === 'object' && {
        loop: { startFrame: own.start, endFrame: own.end, crossfadeSec: own.fadeSec },
      }),
    })),
  )
  const entry: LibraryInstrument = {
    ...{ type: 'instrument', id: 'lib:evening', name: 'evening', made: 'sfz', family, zones },
    ...{ lowNote: 57, highNote: 56 + keys.length, tags: [], notes: [], places: [] },
  }
  const instrument = {
    keys: all.map((one) => ({ ...one, low: one.key, high: one.key })),
    ...{ stops: {}, right: [], weak: [], ...(loop === false && { loop }) },
  }
  return lastingSaid({ entry, instrument, ...looks }, (sound) => {
    const seconds = Number(sound.split(':')[0])
    const loud = { lufs: -18, loudestDb: louder - 18 }
    return madeHeard({ seconds, sampleRate: RATE, attackSec: 0.1, tailSec: seconds - 0.1, ...loud })
  })
}

describe('how long the notes of an instrument last', () => {
  it('is for as long as they are held where all of them go round', () => {
    const answer = ['a note lasts for as long as it is held']
    expect(
      said([
        [4, ROUND],
        [[3, 5], ROUND],
      ]),
    ).toEqual(answer)
  })

  it('is told of those that go round and of those that do not, with what helps these', () => {
    expect(said([[4, ROUND], [1.25], [4, ROUND], [1.1]])).toEqual([
      'A3 and B3 go round in their recordings, so a note of them lasts for as long as it is held. C4 is over after 1.1 s and Bb3 after 1.3 s: a recording of each that is held steadily for 4 s or longer can go round',
    ])
    expect(said([[4, ROUND], [1.25]])).toEqual([
      'A3 goes round in its recording, so a note of it lasts for as long as it is held. Bb3 is over after 1.3 s: a recording of it that is held steadily for 4 s or longer can go round',
    ])
  })

  it('has a look at those that are long enough, where nobody had one', () => {
    const keys: Key[] = [[4, ROUND], [1.25], [6.5]]
    expect(said(keys)[0]).toContain(
      'Bb3 is over after 1.3 s and B3 after 6.5 s: "loop":true in a change has each go round that is held steadily for 4 s or longer',
    )
    expect(said(keys, { isLookedAt: true })[0]).toContain(': a recording of each that is held')
  })

  it('asks for ones that are held more steadily where all that are there are long enough', () => {
    const steadily = (seconds: number): string =>
      said([[4, ROUND], [seconds], [6.6]], { isLookedAt: true })[0].split(': ')[1]
    expect(steadily(5.2)).toBe('a recording of each that is held more steadily can go round')
    expect(steadily(1.2)).toBe(
      'a recording of each that is held steadily for 4 s or longer can go round',
    )
  })

  it('says which of them were asked to end', () => {
    expect(said([[4, ROUND], [5, false], [1.5]])).toEqual([
      'A3 goes round in its recording, so a note of it lasts for as long as it is held. B3 is over after 1.5 s: a recording of it that is held steadily for 4 s or longer can go round. Bb3 is over after 5 s, as was asked',
    ])
    expect(said([[4], [2.5]], { loop: false })).toEqual([
      'none of its notes goes round, as was asked. Bb3 is over after 2.5 s and A3 after 4 s',
    ])
  })

  it('goes by the shortest and the longest recording of a key, and by the first few keys of many', () => {
    expect(said([[[5, 3, 4]], [6]], { isLookedAt: true })).toEqual([
      'a note lasts no longer than its recording: A3 3 s to 5 s and Bb3 6 s. A recording of each that is held steadily for 4 s or longer can go round',
    ])
    const many = said(Array.from({ length: 12 }, (_, i): Key => [2 + i / 4]))
    expect(many).toEqual([
      'a note lasts no longer than its recording: A3 2 s, Bb3 2.3 s, B3 2.5 s, C4 2.8 s and 8 more up to 4.8 s. "loop":true in a change has each go round that is held steadily for 4 s or longer',
    ])
    // The same for all of them is said once.
    expect(said([[3], [3]], { isLookedAt: true })[0]).toMatch(/than its recording: 3 s\. A rec/)
  })

  it('is that of its recording for what is struck, and nobody is told to hold it', () => {
    expect(said([[2.5], [3]], { family: named('guitar') })).toEqual([
      'a note lasts as long as its recording: A3 2.5 s and Bb3 3 s. One that stops while it sounds rings on from there',
    ])
  })

  it('is that of each of its recordings where they are not as long as each other', () => {
    // The first of them is played first, and it is not the shortest.
    expect(said([[[5, 1.4]]], { family: named('guitar') })[0]).toMatch(
      /^a note lasts as long as its recording: 1\.4 s to 5 s\. /,
    )
    expect(said([[4, ROUND], [[5, 1.4]]])[0]).toContain('. Bb3 is over after 1.4 s to 5 s: ')
    // Which of many keys is over last goes by the longest as well.
    const many = said(Array.from({ length: 6 }, (_, i): Key => [i === 0 ? [2, 9] : 3 + i]))
    expect(many[0]).toContain('A3 2 s to 9 s, Bb3 4 s, B3 5 s, C4 6 s and 2 more up to 9 s')
  })

  it('says what has it go round where nobody can tell what it is', () => {
    expect(said([[2.5], [3]], { family: { ...named('winds'), from: 'sound' } })[0]).toMatch(
      /^a note lasts no longer than its recording: A3 2\.5 s and Bb3 3 s\. What was held and not struck goes round with "loop":true in a change$/,
    )
  })

  it('says it as well of what has keys and is as loud all along, as an accordion is', () => {
    const family = named('keys')
    expect(said([[5], [5]], { family, louder: 0.5 })).toEqual([
      'a note lasts as long as its recording: 5 s. One that stops while it sounds rings on from there. What was held and not struck goes round with "loop":true in a change',
    ])
    // What is struck gets softer from its first moment on.
    expect(said([[5], [5]], { family, louder: 4 })[0]).not.toContain('"loop"')
  })

  it('says that none can go round where that was asked for, and does not send anybody to ask again', () => {
    const family = { ...named('winds'), from: 'sound' } as const
    expect(said([[2.5], [3]], { family, isLookedAt: true, isAskedFor: true })).toEqual([
      'a note lasts no longer than its recording: A3 2.5 s and Bb3 3 s. None of them has a stretch that it can go round in',
    ])
  })

  it('is nothing where none of its recordings is there', () => {
    expect(said([])).toEqual([])
  })
})
