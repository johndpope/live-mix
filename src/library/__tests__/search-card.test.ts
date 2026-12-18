// What a search reads of an entry before it grades it: in which folders it lies, of those
// that say something of it, and whether it goes on.

import { describe, expect, it } from 'vitest'
import { noteName } from '../entry'
import { cardOf, namedByAll, stems } from '../search-card'
import { findInstruments } from '../sets'
import { type Fact, type LibraryEntry, type LibrarySound } from '../types'
import { type Making, madeSound } from './made-sounds'

function cardIn(sounds: readonly LibrarySound[], entry: LibraryEntry = sounds[0]) {
  const instruments = findInstruments(sounds)
  const all = new Map([...sounds, ...instruments].map((one) => [one.id, one]))
  const library = {
    ...{ sounds: () => sounds, instruments: () => instruments },
    get: (id: string) => all.get(id),
  }
  return cardOf(library, entry)
}

describe('the folders of an entry', () => {
  /** Which of some words its folders have. */
  const said = (path: string, ...words: string[]): string[] => {
    const { folders } = cardIn([madeSound(path)])
    return words.filter((word) => folders.includes(stems([word])))
  }

  it('are those of its path, and not its own name', () => {
    const path = 'Copper/Closed Hats/Slow Birch.wav'
    expect(said(path, 'copper', 'closed', 'hat', 'slow', 'birch')).toEqual([
      ...['copper', 'closed', 'hat'],
    ])
  })

  it('are without one that lists several things where a folder below it says which', () => {
    for (const list of ['Drum & Top Loops', 'Drum and Top Loops']) {
      expect(said(`Copper/${list}/Drum Loops/xy_123_Alder.wav`, 'top')).toEqual([])
      expect(said(`Copper/${list}/Slow/xy_123_Alder.wav`, 'top')).toEqual(['top'])
    }
  })

  it('are with it where only the name of the sound says which', () => {
    expect(said('Copper/Closed & Open Hats/xy_hat_Alder.wav', 'closed')).toEqual(['closed'])
  })

  it('are without one that lists several kinds where its name says one of them', () => {
    const path = 'Copper/Congas & Bongos'
    expect(said(`${path}/Conga Alder.wav`, 'conga', 'bongo')).toEqual([])
    expect(said(`${path}/Slow/Conga Alder.wav`, 'conga', 'bongo')).toEqual([])
    expect(said(`${path}/xy_Alder.wav`, 'conga', 'bongo')).toEqual(['conga', 'bongo'])
    // It says of both what else it says.
    expect(said('Copper/Dusty Congas & Bongos/Conga Alder.wav', 'dusty')).toEqual(['dusty'])
  })

  it('are without the words that only say how files are packed', () => {
    const path = 'Hit Kit Vol. 4/Shots/Field Samples/Lantern Loops 909/xy_Alder.wav'
    expect(said(path, 'hit', '4', 'shot', 'sampled', 'looping')).toEqual([])
    expect(said(path, 'field', 'lantern', '909')).toEqual(['field', 'lantern', '909'])
    expect(said('Copper/River Breaks/xy_Alder.wav', 'break')).toEqual(['break'])
    // What a folder says is not there is still said.
    expect(said('Copper/No Kick & Snare/xy_Alder.wav', 'no kick', 'kick')).toEqual(['no kick'])
  })

  it('are with one that lists what says nothing of any sound', () => {
    expect(said('Slow & Dusty/Pianos/xy_Alder.wav', 'dusty')).toEqual(['dusty'])
  })

  it('are those of its recordings where an instrument has no file of its own', () => {
    const sounds = [60, 64, 67, 72].map((midi, number) =>
      madeSound(`Soft Winds/Copper Flute ${noteName(midi)}.wav`, {
        ...{ number, seconds: 2, heard: { pitch: { value: midi, sure: 0.9 } } },
      }),
    )
    const [flute] = findInstruments(sounds)
    expect(cardIn(sounds, flute)).toMatchObject({
      folders: expect.stringContaining(stems(['soft'])),
      goes: null,
    })
  })
})

describe('a name that has every one of some words', () => {
  const has = (name: string, ...words: string[]): boolean =>
    namedByAll(words)(cardIn([madeSound(`Dusty Kicks/${name}.wav`)]))

  it('has them in any order, or others that say the same', () => {
    expect(has('Slow Kick Warm Alder', 'warm', 'slow')).toBe(true)
    expect(has('xy_808_lantern', '808', 'sub')).toBe(true)
  })

  it('has them all by itself, whatever its folder says', () => {
    expect(has('Warm Kick Alder', 'warm', 'slow')).toBe(false)
    expect(has('Warm Kick Alder', 'warm', 'dusty')).toBe(false)
  })

  it('is no more than called so by one word', () => {
    expect(has('Warm Kick Alder', 'warm')).toBe(false)
    expect(has('Warm Kick Alder')).toBe(false)
  })
})

describe('whether a sound goes on', () => {
  const ENDS: Fact<boolean> = { value: false, from: 'sound', sure: 0.9 }
  /** What was struck so often in so many seconds. */
  const goes = (
    strikes: number,
    seconds: number,
    loop: Fact<boolean> = ENDS,
    path = 'Alder.wav',
  ) => {
    const onsetsSec = Array.from({ length: strikes }, (_, i) => (i * seconds) / strikes)
    const making: Making = { seconds, heard: { onsetsSec } }
    return cardIn([{ ...madeSound(path, making), loop }]).goes
  }

  it('is told of a loop, which goes round', () => {
    expect(goes(1, 0.4, { value: true, from: 'name', sure: 0.9 })).toBe('round')
  })

  it('is told of what was struck four times in two seconds or more, as a phrase is', () => {
    expect(goes(4, 2)).toBe('on')
    expect(goes(3, 2)).toBeNull()
    expect(goes(4, 1.9)).toBeNull()
  })

  it('is not told of what somebody or its name says is played once', () => {
    for (const from of ['person', 'model', 'name', 'file'] as const) {
      expect(goes(8, 4, { value: false, from, sure: 0.8 })).toBeNull()
      // A guess is not enough.
      expect(goes(8, 4, { value: false, from, sure: 0.75 })).toBe('on')
    }
  })

  it('is told of rain, however it was struck', () => {
    expect(goes(1, 30, ENDS, 'Copper Rain 3.wav')).toBe('on')
  })
})
