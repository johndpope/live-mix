// Whoever says what is to become of a sound has that sound, and asks for what
// does it. The same words said of how a sound is played, or when, ask for the
// sound.

import { describe, expect, it } from 'vitest'

import { catalogueEntries } from '../catalogue/entries'
import { searchCatalogue } from '../catalogue/search'

const bank = catalogueEntries()
/** The first eight for some words, as `id` or `id/preset`. */
const found = (text: string): string[] =>
  searchCatalogue(bank, { text }).hits.map(({ entry: { id, preset } }) =>
    preset === undefined ? id : `${id}/${preset}`,
  )
const familiesOf = (text: string): string[] =>
  searchCatalogue(bank, { text }).hits.map(({ entry }) => entry.family)

describe('what is to become of a sound', () => {
  it('is made by what makes a sound like that', () => {
    const asked = (text: string) => searchCatalogue(bank, { text }).hits[0].entry
    expect(asked('a music box').family).toBe('bell')
    expect(asked('make it sound like a music box')).toMatchObject({ kind: 'effect' })
    expect(asked('make it sound like a music box').preset ?? '').toMatch(/music box/i)
    expect(asked('make my voice sound like a robot').kind).toBe('effect')
    expect(asked('as if she sings in a bathroom').family).toBe('space')
    expect(asked("like it was recorded on somebody's phone").family).toBe('colour')
    expect(asked('a choir, like it is under water').family).toBe('voice')
    expect(asked('put it in a forest').family).toBe('space')
    for (const text of ['', 'make it sound', 'have the guitar sound', 'the guitar should sound'])
      expect(asked(`${text} like it is in a cave`).family, text).toBe('space')
    expect(asked('sounds like a huge cave').family).toBe('space')
    expect(asked('the voice needs more air').kind).toBe('effect')
    expect(asked('the song needs a piano').kind).toBe('sound')
    expect(asked('push the choir to the back of the church').family).toBe('space')
    expect(asked('a slap on the vocals').kind).toBe('effect')
    expect(asked('a slap in the face').kind).toBe('recipe')
    expect(familiesOf('a punch in the stomach').slice(0, 3)).not.toContain('colour')
  })

  it.each([
    'darken the strings',
    'make the whole mix feel like a memory',
    'make the vocals stand out',
    'make the voice sit in the mix',
    'chop it up',
    'slow it down',
    'smooth the vocals',
    'thin out the strings',
    'reverse the piano',
    'push the drums back',
    'bring the voice closer',
    'bury the piano under water',
    'pitch the voice up an octave',
    'pan the guitar to the left',
    'boost the bass',
    'take the edge off the cymbals',
    'add some air to the vocals',
    'some sparkle on the vocals',
    'the bass needs to be rounder',
    'the choir should sound like it is in a huge church',
    'I want the vocals to sound like they come from the next room',
    'the mix is too muddy',
    'the mix needs air',
    'the mix is too bright',
    'the track needs punch',
    'it needs more low end',
    // Whatever stands before the sound, and whoever is to do it.
    'make a snare sound huge',
    'make both guitars sound bigger',
    'make every drum hit harder',
    'make an electric piano sound dirty',
    'make a guitar sound like it is in a cave',
    'make one voice sound like a whole choir',
    'something that makes a voice sound like a robot',
    'a way to make a piano sound broken',
    'have the guitar sound far away',
    'get the drums to sound bigger',
    'push the strings further back',
    'push the guitar of the band back',
    'make it mono',
    'give the snare a short bright room',
    'turn the rain into a chord',
    'turn the beat into mush',
    'I want the last chord to freeze',
    'let the last chord freeze',
    'let the piano ring out longer',
    'hold the last chord for ever',
    'play it backwards',
    'play the phrase backwards',
    'make one violin sound like a whole section',
    'chop the vocal into little pieces',
    'put the voice in the centre',
    'I want this drum loop to sound like it was sampled from an old record',
    'make the whole song sound like it plays from a car outside',
    // Where nothing but the word "effect" says that it is to be one.
    'a walkie talkie voice effect',
    // What is to be kept so is there.
    'keep the bass mono',
    'keep the low end tight',
    'keep the kick in the centre',
    'keep the whole mix warm',
    // And so is what somebody has, when it is spoken of again.
    'I have a piano, make it sound old',
    "there's a piano, make it sound old",
    'there is a piano, make it sound old',
    'the song has a piano, make it sound old',
    'the piano sounds like a toy, make it bigger',
    'vocals with reverb, make them drier',
    'the drums are fine, make them louder',
    'vocals: make them brighter',
    // As it is said with few words.
    'make voice like robot',
    'make guitar more loud',
    'make drum sound big',
  ])('is done by an effect: %s', (text) => {
    expect(searchCatalogue(bank, { text }).hits[0].entry.kind).toBe('effect')
  })

  it('is done by what is called a tool for it, and no tool is heard', () => {
    for (const [text, does] of [
      ['a tool that removes hum', /de-hum/],
      ['a tool for adding warmth', /warm/i],
      ['a processor for taming the highs', /tamer|shade|low-pass/i],
    ] as const) {
      const [{ entry, meets }] = searchCatalogue(bank, { text }).hits
      expect(`${entry.id} ${entry.preset}`, text).toMatch(does)
      expect(meets, text).toBeGreaterThan(0.5)
    }
    for (const text of ['a processor for drums', 'a tool for the voice'])
      expect(searchCatalogue(bank, { text }).hits[0].entry.kind, text).toBe('effect')
    expect(familiesOf('a saw and other tools')[0]).toBe('objects')
  })

  it('is an echo, where there is to be more of that', () => {
    for (const text of ['more echo', 'the guitar has no echo']) {
      expect(familiesOf(text).slice(0, 3), text).toEqual(['echo', 'echo', 'echo'])
    }
  })

  it('is what the effect is to do that is asked for, and counts for less than that', () => {
    expect(familiesOf('a short slap that thickens the guitar')[0]).toBe('echo')
    expect(found('a chorus to thicken the guitar')[0]).toMatch(/chorus|ensemble/)
    expect(familiesOf('the reverb is too bright').slice(0, 3)).not.toContain('space')
    expect(found('a vintage vocal effect')[0]).toMatch(/old|vintage|tape/i)
  })

  it.each([
    ['the distorted voice is too loud', 'the voice is too loud'],
    ['the wet drums are too loud', 'the drums are too loud'],
    ['the wobbly piano needs more room', 'the piano needs more room'],
    ['the deep voice is too far away', 'the voice is too far away'],
    ['make my bright synth wider', 'make my synth wider'],
    ['an echo for a dark pad', 'an echo for a pad'],
    ['the deep voice is fine but the mix is too loud', 'the voice is fine but the mix is too loud'],
  ])('is nothing that the sound is already, where that says which it is: %s', (text, plain) => {
    expect(found(text)).toEqual(found(plain))
  })

  it.each([
    // A word that mostly says what is wrong is not that where a sound is to become so.
    ['make the piano sound out of tune', /detun|haze/i],
    ['I want the piano to sound out of tune', /detun|haze/i],
    ['make it washy', /wash/i],
    ['make it sound cheap', /tin|toy/i],
    ['make it dull', /shade|low-pass/i],
    ['make the voice sound thin', /mud|high-pass|firm/i],
  ])('is asked for, though it is mostly what is wrong: %s', (text, makes) => {
    for (const { entry } of searchCatalogue(bank, { text, limit: 3 }).hits)
      expect(`${entry.id} ${entry.preset}`, text).toMatch(makes)
  })

  it('is said of what is looked for, where that is no part of a mix', () => {
    for (const text of ['rain. make it gentle', 'footsteps, make them heavy', 'echo, make it dark'])
      expect(found(text)[0], text).toMatch(/rain|footstep|echo/)
  })

  it('is of a part of the song, where that is called as an effect is', () => {
    expect(found('the guitar is too loud in the chorus')).toEqual(found('the guitar is too loud'))
    expect(found('a big sound for the last chorus')).toEqual(found('a big sound'))
    expect(found('a chorus for the guitar')[0]).toMatch(/chorus/)
  })

  it('is closer, where it is to be in front or to stay there', () => {
    for (const text of ['bring the vocal up front', 'keep the vocal up front']) {
      expect(found(text).slice(0, 3).join(), text).toMatch(/clos/i)
      expect(found(text).join(), text).not.toMatch(/back|frozen/i)
    }
  })

  it('is a dark echo, where one is to be made dark', () => {
    expect(familiesOf('an echo, make it dark').slice(0, 3)).toEqual(['echo', 'echo', 'echo'])
  })

  it.each([
    ['soften the attack of the piano', /soft|slow|tamer/i],
    ['make the attack of the bass softer', /soft|slow|tamer/i],
    ['shorten the tail of the snare', /gate|short/i],
    ['darken the end of the cymbal', /shade|low-pass/i],
  ])('is said of a part of a sound, and is done to that sound: %s', (text, does) => {
    const { hits } = searchCatalogue(bank, { text, limit: 3 })
    expect(hits.map(({ entry }) => entry.kind)).toEqual(['effect', 'effect', 'effect'])
    expect(found(text).slice(0, 3).join(), text).toMatch(does)
  })

  it('is out of the way, where there is to be room for another', () => {
    for (const text of [
      'leave room for the voice',
      'make some space for the vocal',
      'there is no room for the voice',
    ])
      expect(found(text).slice(0, 3).join(), text).toMatch(/duck|pump|sidechain/i)
    expect(familiesOf('a small room for the drums')[0]).toBe('space')
    expect(familiesOf('a pad that leaves room for the voice')[0]).toBe('pad')
  })

  it('is nothing, where an order says nothing of it', () => {
    for (const text of ['make this for me', 'make it happen'])
      expect(searchCatalogue(bank, { text }).hits.map(({ meets }) => meets)).toEqual(
        Array(8).fill(0),
      )
  })

  it('is a short bright room, and nothing that shortens', () => {
    expect(familiesOf('give the snare a short bright room').slice(0, 3)).toEqual([
      'space',
      'space',
      'space',
    ])
  })

  it('is to be narrow, or is too narrow', () => {
    for (const text of ['make it mono', 'make it narrower'])
      expect(found(text).slice(0, 2).join(), text).toMatch(/mono|narrow|middle/i)
    expect(found('the mix is too narrow').slice(0, 3).join()).toMatch(/wid|spread/i)
  })

  it.each([
    ['bounce the echo left and right', 'echo'],
    ['smash the bottle', 'objects'],
    ['strum the guitar', 'plucked'],
    ['ring the bell', 'bell'],
    ['make bass for dark scene', 'bass'],
    // What changes a sound is asked for itself, and not what it is done to.
    ['muffle the drums', 'colour'],
    ['cover the drums with a blanket', 'colour'],
  ])('is asked of a thing, and that is what is wanted: %s', (text, family) => {
    expect(familiesOf(text)[0]).toBe(family)
  })

  it.each([
    'hit the gong',
    'slap the bass',
    'roll the timpani',
    'fade in the strings when the door opens',
    'add something soft to the piano',
    'add a low drone to the piano',
    'bring in the choir',
    'a piano that is not too bright',
    'I want a piano to sound old',
    'the flute plays too',
    'the song needs warm strings',
    'it needs something dark',
    'the song needs chords',
    'make a bell sound',
    'make a bell sound like a church bell',
    'make a piano that sounds old',
    'put a soft pad under the voice',
    'I have a piano and a soft cello',
    'something bright above the clouds',
    'something warm under the voice',
    'play it on a harp',
    'play it softly',
    'play the piano softly',
    'hold one note on a cello',
    'keep a steady beat',
    'keep it simple',
    // Where a sound is heard, before what is heard there.
    'in a big hall a piano plays',
    'in church a choir sings',
    'in the background a choir',
    'under water a bell rings',
    'from the next room a piano',
    // What is looked for is not there yet, and is what is to be so.
    'I need a bass, make it growl',
    'a pad, make it wide and dark',
    'find me a lead and make it dirty',
    'I want drums, make them hit hard',
    'a guitar, play it backwards',
    'a choir, chop it up',
    'for the battle I need a drum, make it bigger',
    // Whatever was said of music before it.
    "I'm making sad piano music. Find me a piano and make it sound far away.",
  ])('is not said, where that is how one is played or when: %s', (text) => {
    expect(searchCatalogue(bank, { text }).hits[0].entry.kind).toBe('sound')
  })
})
