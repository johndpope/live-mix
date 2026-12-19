import { describe, expect, it } from 'vitest'

import { editDistance, isName, nearestNames } from '../names'

describe('what can name a part', () => {
  it('has the letters of any writing, with the signs that stand over and under them', () => {
    const joined = '\u00e9t\u00e9'
    const loose = joined.normalize('NFD')
    expect(loose).not.toBe(joined)
    for (const name of [
      joined,
      loose,
      'नमस्ते',
      'தமிழ்',
      'שָׁלוֹם',
      'Straße 2',
      "bass'",
      'a_b.c',
    ]) {
      expect([name, isName(name)]).toEqual([name, true])
    }
    // It begins with a letter or a digit all the same.
    for (const name of ['', ' a', 'a ', 'a.', '-a', 'a/b', '\u0301a', '__proto__']) {
      expect([name, isName(name)]).toEqual([name, false])
    }
  })
})

describe('the names that are near to one', () => {
  it('are those it was most likely meant to be, the nearest first', () => {
    expect(nearestNames('kik', ['snare', 'kick', 'kick 2'])).toEqual(['kick', 'kick 2'])
    expect(nearestNames('Chnage', ['from', 'change'])).toEqual(['change'])
    expect(nearestNames('night springs', ['Sunday Pack', 'Night Strings'])).toEqual([
      'Night Strings',
    ])
    expect(nearestNames('kik', ['kick', 'kick'])).toEqual(['kick'])
    expect(nearestNames('wood', ['Old Woods', 'woodblock', 'Wood!'])).toEqual([
      'Wood!',
      'woodblock',
      'Old Woods',
    ])
  })

  it('have more than a few letters in common with it', () => {
    // Each of these has three or four of the letters that were asked for, and none of the words.
    expect(nearestNames('loops', ['Old Woods', 'Vocal Chops', 'boom'])).toEqual([])
    expect(nearestNames('noise', ['voiced', 'tone', 'voice'])).toEqual([])
    expect(nearestNames('levl', ['feel', 'level'])).toEqual(['level'])
    expect(nearestNames('snare', ['Snaps', '!?'])).toEqual([])
    expect(nearestNames('!?', ['snare', '?'])).toEqual([])
    expect(nearestNames('major', ['minor', 'major pentatonic'])).toEqual(['major pentatonic'])
    // A word in common is more than that, and all of it is most, however much else stands beside it.
    expect(nearestNames('electric bass', ['Drum kit', 'String bass'])).toEqual(['String bass'])
    expect(nearestNames('kick drum', ['Kick Bells', 'Deep Kick Drum One More Time'])).toEqual([
      'Deep Kick Drum One More Time',
      'Kick Bells',
    ])
    // The sections of a piece are often called by a letter, and many words begin with it.
    expect(nearestNames('Chorus', ['A', 'B', 'C'])).toEqual([])
    expect(nearestNames('c', ['A', 'B', 'C'])).toEqual(['C'])
    expect(nearestNames('C2', ['A', 'B', 'C'])).toEqual(['C'])
    // So it is with what was asked for: a letter is in many words by chance.
    expect(nearestNames('a', ['params', 'pan', 'attack'])).toEqual([])
    expect(nearestNames('dr', ['drums', 'sidrac', 'dry'])).toEqual(['drums', 'dry'])
  })

  it('are told apart by the end of a long name as well', () => {
    const walk = 'Field recording of a long walk through the wet wood behind the house'
    const takes = ['morning', 'noon', 'evening'].map((when) => `${walk}, ${when}`)
    expect(nearestNames(`${walk}, evenign`, takes, 1)).toEqual([`${walk}, evening`])
  })

  it('may end in a number that was not asked for, as one take of many does', () => {
    const takes = ['Kick 01', 'Snare 02', 'Snare 01', 'Snare']
    expect(nearestNames('snaer', takes)).toEqual(['Snare', 'Snare 02', 'Snare 01'])
    expect(nearestNames('kik', takes)).toEqual(['Kick 01'])
    expect(nearestNames('snaer 01', takes, 1)).toEqual(['Snare 01'])
    // One that was asked for is held to it wherever it stands.
    expect(nearestNames('take 12b', ['take 1', 'take 2', 'take 12'], 1)).toEqual(['take 12'])
    // The number by itself is all the name there is.
    expect(nearestNames('80s', ['808', 'Kick'])).toEqual(['808'])
  })

  it('are some all the same where there has to be an answer', () => {
    expect(nearestNames('loops', ['Old Woods', 'Rain'], 3, true)).toEqual(['Old Woods', 'Rain'])
    expect(nearestNames('loops', ['Old Woods', 'Loops 2'], 3, true)).toEqual(['Loops 2'])
  })
})

describe('how far one spelling is from another', () => {
  it('is the least number of letters put in, taken out, changed or swapped', () => {
    expect(editDistance('same', 'same')).toBe(0)
    expect(editDistance('', 'four')).toBe(4)
    expect(editDistance('four', '')).toBe(4)
    expect(editDistance('kick', 'kik')).toBe(1)
    expect(editDistance('paino', 'piano')).toBe(1)
    expect(editDistance('loops', 'oldwoods')).toBe(4)
    expect(editDistance('kitten', 'sitting')).toBe(3)
    // Of three letters that went round, two are swapped and one is moved by that.
    expect(editDistance('abc', 'cab')).toBe(2)
  })
})
