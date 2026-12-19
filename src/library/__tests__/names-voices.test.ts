// A word for a voice in the name of what an instrument plays: it says what that sounds like,
// where a folder says that instruments lie there. What is sung stays a voice.

import { describe, expect, it } from 'vitest'

import { readName } from '../names'
import { type Correction } from '../types'
import { madeSound } from './made-sounds'

const both = (path: string) => {
  const { once, round } = readName(path)
  return [once.family?.value ?? null, round.family?.value ?? null]
}

describe('a word for a voice beside one for an instrument', () => {
  it.each([
    ['Copper/Synth Loops/xy_synth_vox_120_Em.wav', 'synth'],
    ['Copper/Synth Loops/Lantern Shout Synth 120.wav', 'synth'],
    ['Copper/Leads/Vocal Synth 3.wav', 'lead'],
    ['Copper/Guitar Loops/Vocal Guitar 120 Am.wav', 'guitar'],
    ['Copper/Organs/Vox Organ 3.wav', 'organ'],
  ])('is of that in a folder of what plays notes: %s', (path, says) => {
    expect(both(path)).toEqual([says, says])
    // And it is still found by the word for the voice.
    expect(readName(path).tags).toContain(path.includes('Shout') ? 'shout' : 'voice')
  })

  it.each([
    ['Copper/Vocals/Vox Synth 3.wav', 'voice'],
    ['Copper/Vocal Loops/Lantern Vox Synth 120.wav', 'voice'],
    // No folder says that it is an instrument, or the name names none.
    ['Copper/Lantern Vox Synth 120.wav', 'voice'],
    ['Copper/Synth Loops/Lantern Vox 120.wav', 'voice'],
    // A pad and a lead are what a voice does too.
    ['Copper/Pads/Vocal Pad 3.wav', 'voice'],
    ['Copper/Leads/Vocal Lead 3.wav', 'voice'],
    ['Copper/Synth Loops/Choir Synth 120.wav', 'choir'],
  ])('leaves a voice one: %s', (path, says) => {
    expect(both(path)).toEqual([says, says])
  })

  it('is a voice where somebody said so', () => {
    const corrections: Correction[] = [{ by: 'person', family: 'voice' }]
    const { family } = madeSound('Copper/Synth Loops/Vox Synth 3.wav', { corrections })
    expect(family).toMatchObject({ value: 'voice', from: 'person' })
  })
})
