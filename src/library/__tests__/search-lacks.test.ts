// What a library is said to have nothing of. A false "there is none" costs a sound that was
// there, so a word counts as missing only where nothing is called so, by it or by another
// word that says the same, wherever in the library that lies.

import { describe, expect, it } from 'vitest'
import { searchLibrary, type SoundQuery } from '../search'
import { type LibraryEntry } from '../types'
import { findInstruments, madeSound, type Making } from './made-sounds'

type Made = readonly [path: string, making?: Making]

const ROUND: Making = { seconds: 8, heard: { loop: { value: true, sure: 0.9 } } }

function find(query: SoundQuery | string, ...made: readonly Made[]) {
  const sounds = made.map(([path, making], number) =>
    madeSound(`${path}.wav`, { number, ...making }),
  )
  const instruments = findInstruments(sounds)
  const all = new Map<string, LibraryEntry>([...sounds, ...instruments].map((one) => [one.id, one]))
  const library = {
    ...{ sounds: () => sounds, instruments: () => instruments },
    get: (id: string) => all.get(id),
  }
  return searchLibrary(library, typeof query === 'string' ? { text: query } : query)
}

const lacks = (query: SoundQuery | string, ...made: readonly Made[]) => find(query, ...made).lacks

describe('what a library has nothing of', () => {
  it('is the thing itself, where nothing is that and nothing is called so', () => {
    expect(lacks('harp', ['Strings/Cello Alder'], ['Pads/Pad Birch'])).toEqual({
      ...{ thing: 'harp', words: [] },
    })
    expect(lacks('harp', ['Strings/Cello Alder'], ['Pads/Harp Pad Birch']).thing).toBeUndefined()
    expect(lacks('harp', ['Strings/Cello Alder'], ['Harps/C3']).thing).toBeUndefined()
  })

  it('is a word that is said of the thing, where none of those is called so', () => {
    const pianos: Made[] = [['Pianos/Piano Alder'], ['Pianos/Piano Birch']]
    expect(lacks('felt piano', ...pianos)).toEqual({ of: 'piano', words: ['felt'] })
    // A guitar that is called felt is no felt piano.
    expect(lacks('felt piano', ...pianos, ['Guitars/Felt Guitar Cedar']).words).toEqual(['felt'])
    expect(lacks('felt piano', ...pianos, ['Pianos/Felt Piano Cedar']).words).toEqual([])
  })

  it('is told also of what a field leaves out', () => {
    const made: Made[] = [['Pianos/Piano Alder 120bpm', ROUND], ['Pianos/Felt Piano Cedar']]
    const { hits, asked, lacks: none } = find({ text: 'felt piano', loop: true }, ...made)
    expect(hits.map(({ entry }) => entry.name)).toEqual(['Piano Alder 120bpm'])
    expect(asked).toEqual({ thing: 'piano', words: ['felt'] })
    expect(none.words).toEqual([])
    expect(hits[0].called).toEqual(['piano'])
  })

  it('is a loop of it, or one that is struck once', () => {
    const hits: Made[] = [
      ['Hits/Tambourine Alder', { seconds: 0.3 }],
      ['Loops/Shaker Birch', ROUND],
    ]
    expect(lacks({ text: 'tambourine', loop: true }, ...hits)).toMatchObject({
      ...{ of: 'tambourine', going: 'loop' },
    })
    expect(lacks({ text: 'shaker', loop: false }, ...hits)).toMatchObject({
      ...{ of: 'shaker', going: 'one-shot' },
    })
    expect(lacks({ text: 'shaker', loop: true }, ...hits).going).toBeUndefined()
    expect(lacks({ text: 'tambourine', loop: false }, ...hits).going).toBeUndefined()
  })

  it('is no word that the request says in another way, and is one that only the thing is near to', () => {
    const { lacks: none, unused } = find('hey shout', ['Vocals/Hey Alder'])
    expect(none.thing).toBeUndefined()
    expect(unused).toEqual([])
    // Every church has a bell, and no bell is called after one for that.
    expect(lacks('church bell', ['Bells/Bell Alder'], ['Bells/Bell Birch'])).toMatchObject({
      words: ['church'],
    })
  })

  it('is no word for which there is anything near', () => {
    const made: Made[] = [['Brass/Trumpet Alder'], ['Brass/Trumpet Analog Cedar']]
    expect(lacks('warm trumpet', ...made).words).toEqual([])
  })

  it.each([
    ['low tom', 'Toms/Tom Floor Cedar'],
    ['high tom', 'Toms/Tom Rack Cedar'],
    ['tight snare', 'Snares/Snare Punchy Cedar'],
    ['clean guitar', 'Guitars/Guitar Dry Cedar'],
    ['acoustic guitar', 'Guitars/Guitar Nylon Cedar'],
    ['felt piano', 'Pianos/Piano Soft Cedar'],
    ['evolving pad', 'Pads/Pad Morphing Cedar'],
    ['small bell', 'Bells/Bell Tiny Cedar'],
    ['church organ', 'Organs/Organ Pipe Cedar'],
    ['trumpet stab', 'Brass/Trumpet Staccato Cedar'],
  ])('is no word that one of them is called by in other words: "%s"', (text, path) => {
    const [folder] = path.split('/')
    const name = path.split(' ').at(0) ?? ''
    const plain: Made[] = [[`${folder}/${text.split(' ')[1]} Alder`], [`${name} Birch`]]
    expect(lacks(text, ...plain).words, name).not.toEqual([])
    expect(lacks(text, ...plain, [path]).words).toEqual([])
  })

  it.each([
    ['electric piano', 'Pianos/Piano Electric Cedar'],
    ['upright bass', 'Strings/Contrabass Cedar'],
    ['upright bass', 'Bass/Double Bass Cedar'],
    ['upright bass', 'Bass/Acoustic Bass Cedar'],
  ])('is no thing of two words that is there in others: "%s" in %s', (text, path) => {
    expect(lacks(text, ['Pads/Pad Alder']).thing).toBe(text)
    expect(lacks(text, ['Pads/Pad Alder'], [path]).thing).toBeUndefined()
  })

  it.each([
    ['violin', 'Strings/Fiddle Cedar'],
    ['kalimba', 'Mallets/Mbira Cedar'],
    ['pan flute', 'Winds/Panpipes Cedar'],
    ['didgeridoo', 'Winds/Didge Cedar'],
    ['english horn', 'Winds/Cor Anglais Cedar'],
  ])('is no thing that is there by its other name: "%s" in %s', (text, path) => {
    expect(lacks(text, ['Pads/Pad Alder']).thing).toBe(text)
    expect(lacks(text, ['Pads/Pad Alder'], [path]).thing).toBeUndefined()
  })

  it('is no kind that its family can be without being called so: a sub is any low bass', () => {
    const none = lacks('sub bass', ['Bass/Bass Alder'], ['Bass/Bass Birch'])
    expect(none.thing).toBeUndefined()
    expect(none.of).toBe('bass')
  })

  it('is nothing where nothing was asked for', () => {
    const { asked, lacks: none } = find({ tempo: 120 }, ['Pianos/Piano Alder'])
    expect(asked).toEqual({ words: [] })
    expect(none).toEqual({ words: [] })
  })
})

describe('a word whose letters stand there, though nothing is called so', () => {
  const none = (query: string, ...made: readonly Made[]) => {
    const { unused, lacks: its } = find(query, ...made)
    return [...unused, ...(its.thing === undefined ? [] : [its.thing]), ...its.words]
  }

  it('is not missing where it is joined to one that nobody knows', () => {
    const grand: Made = ['aldergrandpiano/A0']
    expect(none('grand piano', ['Pianos/Piano Birch'])).toContain('grand')
    expect(none('grand piano', ['Pianos/Piano Birch'], grand)).toEqual([])
    expect(none('sad violin', ['Strings/Violin Sadbirch 1'])).toEqual([])
    expect(none('phone', ['FX/Strange Phonecedar 2'])).toEqual([])
  })

  it('nor where a folder lists it and the name says which of them a sound is', () => {
    const whisper: Made = ['Voices/Vox Whisper and Laugh/Vox Whisper 02']
    expect(none('laugh', ['Voices/Vox Whisper/Vox Whisper 01'])).toContain('laugh')
    expect(none('laugh', whisper)).toEqual([])
    // Which of them it is, is told all the same.
    expect(find('laugh', whisper).hits[0].called).toEqual([])
    expect(find('sad violin', ['Strings/Violin Sadbirch 1']).hits[0].called).toContain('sad')
  })

  it('is missing where the longer word is one of its own', () => {
    expect(none('organ', ['Pads/Organic Pad Alder'])).toContain('organ')
    expect(none('harp', ['Pads/Harpoon Pad Alder'])).toContain('harp')
    expect(none('lute', ['Winds/Flute Alder'])).toContain('lute')
    expect(none('cat', ['Strings/Cello Staccato Alder'])).toContain('cat')
    expect(none('cow', ['Percussion/Cowbell Alder'])).toContain('cow')
  })

  it('is missing where a short word stands in the middle of one that nobody knows', () => {
    expect(none('horn', ['Field/Thornbeam 1'])).toContain('horn')
    // Five letters in a row are no accident.
    expect(none('piano', ['Field/Alderpianocedar 1'])).toEqual([])
  })

  it('and where only something else is called so', () => {
    const made: Made[] = [['Guitars/Guitar Alder'], ['Keys/Electric Piano Birch']]
    expect(lacks('electric guitar', ...made).words).toEqual(['electric'])
    expect(lacks('acid bass', ['House ACID WAV/Bass/Bass Cedar']).words).toEqual(['acid'])
  })
})

describe('the words that a hit is called by', () => {
  it('are those that a name or a folder says, and not what was only measured', () => {
    const made: Made[] = [
      ['Pianos/Piano Alder', { heard: { brightnessHz: 300 } }],
      ['Pianos/Piano Birch', { heard: { brightnessHz: 900 } }],
      ['Pianos/Soft Piano Cedar', { heard: { brightnessHz: 1800 } }],
    ]
    const { hits, asked } = find('felt piano', ...made)
    expect(asked).toEqual({ thing: 'piano', words: ['felt'] })
    const calledOf = (name: string) => hits.find(({ entry }) => entry.name === name)?.called
    // It is the darkest of them, which nobody calls felt.
    expect(calledOf('Piano Alder')).toEqual(['piano'])
  })

  it('are those that say the same as well', () => {
    const { hits } = find('muted trumpet', ['Brass/Trumpet Sordino Birch'])
    expect(hits[0].called).toEqual(['trumpet', 'muted'])
  })
})
