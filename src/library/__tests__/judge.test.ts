import { describe, expect, it } from 'vitest'
import { seededRandom } from '../../core/clips/chance'
import { soundId } from '../entry'
import { type Correction, type FileFacts, type SoundFamily } from '../types'
import { madeSound } from './made-sounds'

/** How long `beats` last at a tempo. */
const secondsOf = (beats: number, bpm: number): number => (beats * 60) / bpm

describe('who is believed', () => {
  // Eight seconds hold a whole number of beats at each of these.
  const person: Correction = { by: 'person', tempo: 150 }
  const model: Correction = { by: 'model', tempo: 135 }
  const loop = { value: true, sure: 0.9 }
  const tempo = { value: { bpm: 105, beats: 14 }, sure: 0.9 }

  it('a person, then a model, then the file, then its name, then the sound', () => {
    const all = { seconds: 8, facts: { tempo: 120 }, heard: { loop, tempo } }
    const tempos = [
      madeSound('Loop 90bpm.wav', { ...all, corrections: [model, person] }),
      madeSound('Loop 90bpm.wav', { ...all, corrections: [model] }),
      madeSound('Loop 90bpm.wav', all),
      madeSound('Loop 90bpm.wav', { ...all, facts: {} }),
      madeSound('Loop.wav', { ...all, facts: {} }),
    ].map((sound) => [sound.tempo?.value, sound.tempo?.from])
    expect(tempos).toEqual([
      [150, 'person'],
      [135, 'model'],
      [120, 'file'],
      [90, 'name'],
      [105, 'sound'],
    ])
  })

  it('is sure of what a person said, and of nothing else', () => {
    const heard = { family: { value: 'snare' as const, sure: 1 } }
    const said = madeSound('Snare.wav', {
      heard,
      corrections: [{ by: 'person', family: 'snare' }],
    })
    expect(said.family).toEqual({ value: 'snare', from: 'person', sure: 1 })
    expect(madeSound('Snare.wav', { heard }).family.sure).toBeLessThan(1)
    // No name and no sound makes a person, or a model, less sure.
    const pad = (by: Correction['by']) =>
      madeSound('Snare.wav', { heard, corrections: [{ by, family: 'pad' }] }).family
    expect(pad('person')).toMatchObject({ value: 'pad', sure: 1, also: { value: 'snare' } })
    expect(pad('model')).toMatchObject({ value: 'pad', sure: 0.9, also: { value: 'snare' } })
  })

  it('keeps a tempo in the file over one in the name, and keeps the disagreement', () => {
    const sound = madeSound('Drum Loop 90bpm.wav', { seconds: 8, facts: { tempo: 120 } })
    expect(sound.tempo).toMatchObject({
      value: 120,
      from: 'file',
      also: { value: 90, from: 'name' },
    })
  })

  it('is surer when the sound agrees with the name, and less sure when it does not', () => {
    const sure = (family: SoundFamily) =>
      madeSound('Snare 4.wav', { heard: { family: { value: family, sure: 0.8 } } }).family
    const alone = sure('unknown')
    expect(alone.also).toBeUndefined()
    expect(sure('snare').sure).toBeGreaterThan(alone.sure)
    expect(sure('pad').sure).toBeLessThan(alone.sure)
    expect(sure('pad')).toMatchObject({ value: 'snare', also: { value: 'pad', from: 'sound' } })
    // A clap is near a snare: worth keeping, and no word against it.
    expect(sure('clap')).toMatchObject({ sure: alone.sure, also: { value: 'clap' } })
  })

  it('keeps the surest of several that disagree', () => {
    const also = (sure: number) =>
      madeSound('Snare 4.wav', {
        facts: { texts: ['Clap'] },
        heard: { family: { value: 'pad', sure } },
      }).family.also
    expect(also(0.8)).toMatchObject({ value: 'pad', from: 'sound' })
    expect(also(0.1)).toMatchObject({ value: 'clap', from: 'file' })
  })

  it('takes what it sounds like for surer in a folder of its group, and less sure in another', () => {
    const sure = (path: string) =>
      madeSound(path, { heard: { family: { value: 'snare', sure: 0.5 } } }).family.sure
    expect(sure('Drums/041.wav')).toBeGreaterThan(sure('041.wav'))
    expect(sure('Melodic/041.wav')).toBeLessThan(sure('041.wav'))
  })

  it('lets a letter at the end of a name give way to a pitch that was heard clearly', () => {
    const sound = madeSound('Appendix C.wav', { heard: { pitch: { value: 69, sure: 0.95 } } })
    // The C nearest to the A that was heard is the one above it.
    expect(sound.note).toMatchObject({
      value: 69,
      from: 'sound',
      also: { value: 72, from: 'name' },
    })
  })

  it('takes the family a file gives in its texts only where nothing better is known', () => {
    const facts = { texts: ['Snare Drum'] }
    expect(madeSound('take_0412.wav', { facts }).family).toMatchObject({
      value: 'snare',
      from: 'file',
    })
    expect(madeSound('Clap 4.wav', { facts }).family).toMatchObject({ value: 'clap', from: 'name' })
  })

  it('takes the later of two things one person said, and a person over a later model', () => {
    const corrections: Correction[] = [
      { by: 'person', family: 'clap', note: 40 },
      { by: 'person', family: 'rim' },
      { by: 'model', family: 'snare', loop: true },
    ]
    const sound = madeSound('Snare.wav', { corrections })
    expect(sound.family).toMatchObject({ value: 'rim', from: 'person' })
    expect(sound.note).toMatchObject({ value: 40, from: 'person' })
    expect(sound.loop).toMatchObject({ value: true, from: 'model' })
  })

  it('puts tags on and takes them off, and takes a name and a "has none"', () => {
    const sound = madeSound('Snares/Dusty D3 old.wav', {
      corrections: [
        { by: 'model', tag: ['Lofi', 'cracked'] },
        { by: 'person', name: 'My snare', note: null, tag: ['mine'], untag: ['old', 'cracked'] },
      ],
    })
    expect(sound.tags).toEqual(['dusty', 'lofi', 'mine'])
    expect(sound.name).toBe('My snare')
    expect(sound.note).toBeNull()
  })
})

describe('a loop that a music program filed', () => {
  // Among its words are the style and the way it is played, which can be the names of other sounds.
  const filed = (path: string, kinds: string[], corrections: Correction[] = []) =>
    madeSound(path, {
      ...{ seconds: 8, corrections },
      facts: { beats: 16, oneShot: false, kinds, texts: [...kinds, 'Slow Breaks', 'Ensemble'] },
      heard: { family: { value: 'texture', sure: 0.7 }, loop: { value: true, sure: 0.8 } },
    })

  it.each([
    ['Evening 04.caf', ['Piano', 'Keyboards'], 'piano', 'file'],
    ['Evening 04.caf', ['Other', 'Keyboards'], 'keys', 'file'],
    // A kit is several drums together.
    ['Evening 04.caf', ['Drum Kit', 'Drums'], 'beat', 'file'],
    // The mood in a name and the style of a folder say less of it than the list of a program.
    ['Night Street 02.caf', ['Electric Bass', 'Bass'], 'bass', 'file'],
    ['Slow Breaks/Evening 04.caf', ['Synthesizer', 'Keyboards'], 'synth', 'file'],
    // And its own name can say more than such a list has.
    ['Riser 3.caf', ['Sound Effect'], 'riser', 'name'],
    ['Evening 04.caf', ['Mixed'], 'texture', 'sound'],
  ])('%s under %j is a %s, by its %s', (path, kinds, value, from) => {
    expect(filed(path, kinds).family).toMatchObject({ value, from })
  })

  it('is not guessed from its style where its kind says nothing, as it is from a comment', () => {
    const texts = ['Mixed', 'Slow Breaks']
    const heard = { family: { value: 'unknown', sure: 0 } } as const
    const family = (facts: FileFacts) => madeSound('Evening 04.wav', { facts, heard }).family.value
    expect(family({ texts, kinds: ['Mixed'] })).toBe('unknown')
    expect(family({ texts })).toBe('beat')
  })

  it('has what it is filed under for tags, as a title or a comment is not', () => {
    const tags = ['evening', 'electric guitar', 'guitars', 'slow breaks']
    const kinds = ['Electric Guitar', 'Guitars']
    expect(filed('Evening 04.caf', kinds).tags).toEqual([...tags, 'ensemble'])
    const untag: Correction = { by: 'person', untag: ['ensemble'] }
    expect(filed('Evening 04.caf', kinds, [untag]).tags).toEqual(tags)
    expect(madeSound('Evening 04.wav', { facts: { texts: ['Take one'] } }).tags).toEqual([
      'evening',
    ])
  })
})

describe('the note of a sound', () => {
  const heardAt = (value: number, sure = 0.9) => ({ pitch: { value, sure } })
  const F_SHARP_3 = 54

  it('does not take 60 from a file whose sound is another note', () => {
    const going = { ...heardAt(F_SHARP_3 + 0.02), loop: { value: true, sure: 0.8 } }
    const facts = { rootNote: 60 }
    const named = madeSound('Tone F# Loop.wav', { facts, heard: going })
    expect(named.note).toMatchObject({ value: F_SHARP_3, from: 'name' })
    expect(named.note?.also).toBeUndefined()
    expect(named.loop.value).toBe(true)
    expect(madeSound('Tone 7.wav', { facts, heard: going }).note).toMatchObject({
      value: F_SHARP_3,
      from: 'sound',
    })
  })

  it('takes 60 from a file when the name or the sound agrees', () => {
    const facts = { rootNote: 60 }
    expect(madeSound('Tone 7.wav', { facts, heard: heardAt(60) }).note).toMatchObject({
      value: 60,
      from: 'file',
    })
    expect(madeSound('Tone C.wav', { facts }).note).toMatchObject({ value: 60, from: 'file' })
    expect(madeSound('Tone 7.wav', { facts }).note).toBeNull()
    // Who counts from C3 calls it so. Nobody calls it C2, and a low C that was heard is none.
    expect(madeSound('Tone C3.wav', { facts }).note).toMatchObject({ value: 60, from: 'file' })
    expect(madeSound('Tone C2.wav', { facts }).note).toMatchObject({ value: 36, from: 'name' })
    expect(madeSound('Tone 7.wav', { facts, heard: heardAt(36) }).note).toMatchObject({
      value: 36,
      from: 'sound',
    })
  })

  it('takes any other root a file gives', () => {
    expect(madeSound('Tone 7.wav', { facts: { rootNote: 45 } }).note).toMatchObject({
      value: 45,
      from: 'file',
    })
  })

  it('takes the octave that was heard, whatever octave the name counts', () => {
    for (const path of ['Tone F#4.wav', 'Tone F#3.wav', 'Tone F#.wav', 'Tone Gb2.wav']) {
      expect(madeSound(path, { heard: heardAt(F_SHARP_3 - 0.3) }).note?.value).toBe(F_SHARP_3)
    }
    // Where nothing was heard, or hardly, the name's own count stands, C4 being 60.
    const alone = madeSound('Tone F#4.wav').note
    expect(alone?.value).toBe(66)
    const hardly = madeSound('Tone F#4.wav', { heard: heardAt(F_SHARP_3, 0.3) }).note
    expect(hardly?.value).toBe(66)
    // That it may be another octave is kept, and is no word against the letter.
    expect(hardly).toMatchObject({ sure: alone?.sure, also: { value: F_SHARP_3, from: 'sound' } })
  })

  it('is the one it is named for when the pitch is half a semitone off', () => {
    const note = madeSound('Tone C4.wav', { heard: heardAt(60.55) }).note
    expect(note).toMatchObject({ value: 60, from: 'name' })
    expect(note?.also).toBeUndefined()
    expect(note?.sure).toBeGreaterThan(madeSound('Tone C4.wav').note?.sure ?? 1)
  })

  it('gives a loop of several notes a key and no note', () => {
    const heard = { key: { value: { root: 9, mode: 'minor' as const }, sure: 0.7 } }
    const sound = madeSound('Synth Loop A.wav', { seconds: 8, heard })
    expect(sound.note).toBeNull()
    expect(sound.key?.value).toEqual({ root: 9, mode: 'minor' })
    // Not with the number of an octave either.
    expect(madeSound('Synth Loop A3.wav', { seconds: 8 }).note).toBeNull()
  })

  it('gives what is hit once the note it is named for, though several were heard', () => {
    // A chord is played from the note in its name, and has a key. The tones of a bell are many
    // as well, and are heard as one, but they are its one note.
    const heard = { key: { value: { root: 5, mode: 'major' as const }, sure: 0.9 } }
    expect(madeSound('Organ Chord F4.wav', { heard })).toMatchObject({
      note: { value: 65, from: 'name' },
      key: { value: { root: 5, mode: 'major' } },
    })
    expect(madeSound('Bell F4.wav', { heard })).toMatchObject({
      note: { value: 65, from: 'name' },
      key: null,
    })
    const facts = { rootNote: 41 }
    expect(madeSound('07.wav', { heard, facts }).note).toMatchObject({ value: 41, from: 'file' })
    // A letter alone says which note and not which octave, and none was heard.
    expect(madeSound('Bell F.wav', { heard }).note).toBeNull()
  })
})

describe('the key of a sound', () => {
  type Mode = 'major' | 'minor'
  const heardIn = (root: number, mode: Mode, sure: number) => ({
    key: { value: { root, mode }, sure },
  })

  it('comes from the letter on a loop, in the mode that was heard', () => {
    const loop = (root: number, mode: Mode) =>
      madeSound('Synth Loop A.wav', { seconds: 8, heard: heardIn(root, mode, 0.2) })
    const key = (root: number, mode: Mode) => loop(root, mode).key
    expect(key(9, 'minor')).toMatchObject({ value: { root: 9, mode: 'minor' }, from: 'name' })
    expect(key(9, 'major')).toMatchObject({ value: { root: 9, mode: 'major' }, from: 'name' })
    // C major has the notes of A minor, and G major has those of neither.
    expect(key(0, 'major')?.value).toEqual({ root: 9, mode: 'minor' })
    expect(loop(7, 'major')).toMatchObject({ key: null, keyRoot: { value: 9, from: 'name' } })
  })

  it('is not made of the letter of a drum', () => {
    const heard = { pitch: { value: 38, sure: 0.9 }, loop: { value: true, sure: 0.9 } }
    for (const sound of [
      madeSound('Drum Loop B.wav', { seconds: 8 }),
      madeSound('Kick Loop D.wav', { seconds: 8, heard }),
      // Something hit once with no pitch and no key that could be heard has neither.
      madeSound('Impact D.wav'),
    ]) {
      expect(sound.key).toBeNull()
      expect(sound).not.toHaveProperty('keyRoot')
    }
    expect(madeSound('Impact D.wav').note).toBeNull()
    expect(madeSound('Bass Loop D.wav', { seconds: 8, heard }).keyRoot?.value).toBe(2)
  })

  it('is not made of the note that something hit once is named for', () => {
    const heard = { ...heardIn(8, 'minor', 0.8), onsetsSec: [0, 0.3, 0.6] }
    expect(madeSound('Bell E5.wav', { heard })).toMatchObject({
      note: { value: 76, from: 'name' },
      key: { value: { root: 8, mode: 'minor' }, from: 'sound' },
    })
  })

  it('is no less sure for its relative being heard, and less sure for another', () => {
    const sure = (root: number, mode: Mode) =>
      madeSound('Pad D minor.wav', { heard: heardIn(root, mode, 0.8) }).key?.sure ?? 0
    const alone = madeSound('Pad D minor.wav').key?.sure ?? 0
    expect(sure(5, 'major')).toBe(alone)
    expect(sure(7, 'minor')).toBeLessThan(alone)
    expect(sure(2, 'minor')).toBeGreaterThan(alone)
  })
})

/** What was heard of something hit once, and of something that goes round. */
const once = { loop: { value: false, sure: 0.6 } }
const round = { loop: { value: true, sure: 0.6 } }

describe('whether a sound goes round', () => {
  it('is what the file says before what was heard', () => {
    const loop = (oneShot: boolean, heard: typeof once) =>
      madeSound('041.wav', { seconds: 8, facts: { oneShot, beats: 16 }, heard }).loop
    expect(loop(true, round)).toMatchObject({ value: false, from: 'file', also: { value: true } })
    expect(loop(false, once)).toMatchObject({ value: true, from: 'file', also: { value: false } })
  })

  it('is not taken from a mark in the file that nothing beside it bears out', () => {
    // Programs write this part of a file full of noughts, and nought means that it goes round.
    const snare = { seconds: 0.25, facts: { oneShot: false }, heard: once }
    expect(madeSound('Snare 1.wav', snare).loop).toMatchObject({ value: false, from: 'sound' })
    expect(madeSound('One Shots/041.wav', snare).loop).toMatchObject({ value: false, from: 'name' })
    // Where nothing else is known it is better than nothing.
    const unheard = { ...snare, heard: { loop: { value: false, sure: 0.2 } } }
    expect(madeSound('041.wav', unheard).loop).toMatchObject({ value: true, from: 'file' })
  })

  it('is told by the beats a file counts, when they make a tempo', () => {
    const counted = (seconds: number) =>
      madeSound('041.wav', { seconds, facts: { beats: 8 }, heard: once })
    expect(counted(4)).toMatchObject({
      loop: { value: true, from: 'file' },
      tempo: { value: 120, from: 'file' },
      beats: { value: 8 },
    })
    // Eight beats in half a second would be 960 in a minute.
    expect(counted(0.5)).toMatchObject({ loop: { value: false, from: 'sound' }, tempo: null })
  })

  it('goes by bars as long as the file says they are', () => {
    const loop = (facts: object) =>
      madeSound('041.wav', {
        seconds: secondsOf(9, 90),
        facts: { tempo: 90, ...facts },
        heard: once,
      }).loop.value
    expect(loop({ meter: [3, 4] })).toBe(true)
    expect(loop({})).toBe(false)
  })

  it('is not believed of a file whose own tempo does not fit its length', () => {
    // Programs write a loop's tempo into what they did not know to be hit once.
    const loop = (beats: number) =>
      madeSound('041.wav', {
        seconds: secondsOf(beats, 120),
        facts: { oneShot: false, tempo: 120 },
        heard: once,
      }).loop
    expect(loop(8)).toMatchObject({ value: true, from: 'file' })
    expect(loop(2.6)).toMatchObject({ value: false, from: 'sound' })
    expect(loop(17)).toMatchObject({ value: false, from: 'sound' })
  })

  it('is told by a tempo that makes a bar or more, and not by one beat or for a riser', () => {
    const loop = (path: string, beats: number, facts = {}) =>
      madeSound(path, { seconds: secondsOf(beats, 120), facts, heard: once }).loop
    expect(loop('041.wav', 16, { tempo: 120 })).toMatchObject({ value: true, from: 'file' })
    expect(loop('Bass 120bpm.wav', 4)).toMatchObject({ value: true, from: 'name' })
    expect(loop('Bass 120bpm.wav', 1)).toMatchObject({ value: false, from: 'sound' })
    expect(loop('Bass 120bpm.wav', 17)).toMatchObject({ value: false, from: 'sound' })
    expect(loop('Riser 120bpm.wav', 16)).toMatchObject({ value: false, from: 'sound' })
  })

  it('is told by such a tempo also where a folder of loops only lets it be guessed', () => {
    const loop = (path: string, beats: number) =>
      madeSound(path, { seconds: secondsOf(beats, 120), heard: once }).loop
    expect(loop('Drum Loops/Shuffle Hat 120.wav', 8)).toMatchObject({ value: true, from: 'name' })
    // A beat of a groove is cut as exactly.
    expect(loop('Drum Loops/Shuffle Hat 120.wav', 1)).toMatchObject({ value: true, from: 'name' })
    expect(loop('Drum Loops/Shuffle Hat 120.wav', 1.4)).toMatchObject({
      ...{ value: false, from: 'sound' },
    })
    expect(loop('Drum Loops/Shuffle Hat.wav', 8)).toMatchObject({ value: false, from: 'sound' })
    // What says that it is hit once is no guess at a loop.
    expect(loop('One Shots/Boom 120bpm.wav', 8)).toMatchObject({ value: false, from: 'name' })
  })

  it('is a guess by the name of what was hit once and is over sooner than a bar', () => {
    const loop = (path: string, seconds: number, onsetsSec: number[], heard = once) =>
      madeSound(path, { seconds, heard: { ...heard, onsetsSec } }).loop
    // A single hit out of a break is named for it.
    expect(loop('Dusty Break 03.wav', 0.4, [0])).toMatchObject({ value: false, from: 'sound' })
    expect(loop('Dusty Break 03.wav', 0.4, [])).toMatchObject({ value: false, from: 'sound' })
    expect(loop('Dusty Break 03.wav', 0.9, [0, 0.4])).toMatchObject({ value: true, from: 'name' })
    expect(loop('Dusty Break 03.wav', 2.5, [0])).toMatchObject({ value: true, from: 'name' })
    expect(loop('Saw Loop.wav', 0.4, [0], round)).toMatchObject({ value: true, from: 'sound' })
    expect(loop('Kick Loop 150.wav', 0.4, [0])).toMatchObject({ value: true, from: 'name' })
    // That it is hit once is as sure as it was.
    expect(loop('Snare One Shot.wav', 0.4, [0], round)).toMatchObject({
      value: false,
      from: 'name',
    })
  })
})

describe('the tempo of a sound', () => {
  it('is surer of one that makes whole beats, and less sure of one that does not', () => {
    const fits = madeSound('Loop 92bpm.wav', { seconds: secondsOf(16, 92) })
    const off = madeSound('Loop 92bpm.wav', { seconds: secondsOf(16.5, 92) * 0.98 })
    expect(fits.tempo?.value).toBe(92)
    expect(off.tempo?.value).toBe(92)
    expect(fits.tempo?.sure).toBeGreaterThan(off.tempo?.sure ?? 1)
    expect(fits.beats).toMatchObject({ value: 16, from: 'name' })
    expect(off.beats).toBeNull()
  })

  it('takes a tempo written in whole numbers for one a little off it', () => {
    // 16 beats at 92.31, named 92.
    const sound = madeSound('Loop 92bpm.wav', { seconds: secondsOf(16, 92.31) })
    expect(sound.beats?.value).toBe(16)
    // Half a beat in a minute makes a fifth of a beat in these 29 seconds.
    const long = madeSound('Loop 65bpm.wav', { seconds: secondsOf(32, 65.45) })
    expect(long.beats?.value).toBe(32)
  })

  it('gives way to the one that was heard when it makes a count that no loop has', () => {
    // Ten seconds are 16 beats at 96, and would be 17 at 102.
    const tempo = { value: { bpm: 96, beats: 16 }, sure: 0.75 }
    const heard = { tempo, loop: { value: true, sure: 0.8 } }
    // A number alone may only count the files.
    expect(madeSound('Loops/Loop 102.wav', { seconds: 10, heard })).toMatchObject({
      tempo: { value: 96, from: 'sound', also: { value: 102, from: 'name' } },
      beats: { value: 16, from: 'sound' },
    })
    // With nothing heard it stands, and is doubted.
    const alone = madeSound('Loops/Loop 102.wav', { seconds: 10 })
    expect(alone).toMatchObject({ tempo: { value: 102, from: 'name' }, beats: null })
    expect(alone.doubts.join()).toMatch(/102 BPM.*17 beats/)
    // With bpm by it, it is a tempo, and 17 is a whole number of beats.
    expect(madeSound('Drum Loop 102bpm.wav', { seconds: 10, heard })).toMatchObject({
      tempo: { value: 102, from: 'name', also: { value: 96, from: 'sound' } },
      beats: { value: 17, from: 'name' },
    })
  })

  it('is made surer by one, two, three or six beats where only a number gives it', () => {
    const named = (beats: number) =>
      madeSound('Loops/Loop 120.wav', { seconds: secondsOf(beats, 120) })
    for (const beats of [1, 2, 3, 6]) {
      expect(named(beats)).toMatchObject({ tempo: { value: 120 }, beats: { value: beats } })
      expect(named(beats).tempo?.sure).toBeGreaterThan(named(5).tempo?.sure ?? 1)
    }
    expect(named(5).beats).toBeNull()
  })

  it('is one tempo in the file and the name when they are less than a hundredth apart', () => {
    const both = (tempo: number) =>
      madeSound('Loop 92bpm.wav', { seconds: secondsOf(16, tempo), facts: { tempo } }).tempo
    expect(both(92.6)).toMatchObject({ value: 92.6, from: 'file' })
    expect(both(92.6)?.also).toBeUndefined()
    expect(both(94)).toMatchObject({ value: 94, also: { value: 92, from: 'name' } })
  })

  it('is no less sure for its double being heard, which is kept', () => {
    const heard = (bpm: number) =>
      madeSound('Loop 90bpm.wav', {
        seconds: secondsOf(16, 90),
        heard: { ...round, tempo: { value: { bpm, beats: null }, sure: 0.4 } },
      }).tempo
    const alone = madeSound('Loop 90bpm.wav', { seconds: secondsOf(16, 90), heard: round }).tempo
    expect(heard(180)).toMatchObject({ value: 90, sure: alone?.sure, also: { value: 180 } })
    expect(heard(135)?.sure).toBeLessThan(alone?.sure ?? 0)
  })

  it('is not given up for one that was heard, where a tail rings on after the last beat', () => {
    // Eight beats at 100 and 1.6 seconds more are as long as 16 beats at 150.
    const tempo = { value: { bpm: 150, beats: 16 }, sure: 0.75 }
    const ringing = { seconds: secondsOf(8, 100) + 1.6, heard: { tempo, ...round } }
    const sound = madeSound('Drum Loop 100bpm.wav', ringing)
    expect(sound).toMatchObject({
      tempo: { value: 100, from: 'name', also: { value: 150, from: 'sound' } },
      beats: null,
    })
    expect(sound.tempo?.sure).toBeLessThan(0.5)
    expect(sound.doubts.join()).toMatch(/100 BPM.*10\.7 beats/)
    // The same of one that the file gives, which comes before the name's.
    for (const path of ['041.wav', 'Drum Loop 98bpm.wav']) {
      const filed = madeSound(path, { ...ringing, facts: { tempo: 100 } })
      expect(filed.tempo).toMatchObject({ value: 100, from: 'file' })
    }
  })

  it('may make a bar of seven, or three bars of three', () => {
    for (const [beats, bpm] of [
      [7, 120],
      [9, 90],
      [5, 100],
    ]) {
      const named = madeSound(`Drum Loop ${bpm}bpm.wav`, { seconds: secondsOf(beats, bpm) })
      const filed = madeSound('Drum Loop.wav', {
        seconds: secondsOf(beats, bpm),
        facts: { tempo: bpm },
      })
      for (const sound of [named, filed]) {
        expect(sound).toMatchObject({ tempo: { value: bpm }, beats: { value: beats }, doubts: [] })
        expect(sound.tempo?.sure).toBeGreaterThan(0.95)
      }
    }
  })

  it('may make any count of beats that the file or a person bears out', () => {
    // Ten beats at 100 are two bars of five.
    const seconds = secondsOf(10, 100)
    const both = madeSound('041.wav', { seconds, facts: { oneShot: false, tempo: 100, beats: 10 } })
    expect(both).toMatchObject({ tempo: { value: 100 }, beats: { value: 10, from: 'file' } })
    expect(both.tempo?.sure).toBeGreaterThan(0.9)
    const counted = madeSound('Loop 90bpm.wav', { seconds, facts: { beats: 10 } })
    expect(counted).toMatchObject({ tempo: { value: 100, from: 'file' }, beats: { value: 10 } })
    const corrections: Correction[] = [{ by: 'person', tempo: 100 }]
    const said = madeSound('Loop.wav', { seconds, corrections })
    expect(said.beats).toMatchObject({ value: 10, from: 'person' })
  })

  it('is as sure as the hearing when that made it of the length', () => {
    const sure = (beats: number | null) =>
      madeSound('041.wav', {
        seconds: 8,
        heard: {
          tempo: { value: { bpm: 120, beats }, sure: 0.7 },
          loop: { value: true, sure: 0.8 },
        },
      }).tempo?.sure
    expect(sure(16)).toBe(0.7)
    // One that only the hits gave is borne out by the length.
    expect(sure(null)).toBeGreaterThan(0.7)
  })

  it('keeps the double when that fits and the tempo does not', () => {
    // Three beats at 140 are one and a half at 70, and five are two and a half.
    for (const beats of [3, 5]) {
      const sound = madeSound('Hat Loop 70bpm.wav', { seconds: secondsOf(beats, 140) })
      expect(sound.tempo).toMatchObject({
        value: 70,
        from: 'name',
        also: { value: 140, from: 'sound' },
      })
    }
    // Half of 60.3 beats is nearer to a whole number than all of them, and fits no better.
    const long = madeSound('Hat Loop 120bpm.wav', { seconds: secondsOf(60.3, 120) })
    expect(long.tempo?.also).toBeUndefined()
    expect(long.doubts.join()).toMatch(/120 BPM.*60\.3 beats/)
  })

  it('follows from the beats a file counts, and lets a tail ring on after them', () => {
    const facts = { oneShot: false, beats: 16 }
    expect(madeSound('041.wav', { seconds: 8, facts }).tempo).toMatchObject({
      value: 120,
      from: 'file',
    })
    // Sixteen beats at 120 are eight seconds, and the last of them rings for most of another.
    const ringing = { seconds: 8.7, facts: { ...facts, tempo: 120 } }
    expect(madeSound('Loop.wav', ringing).beats).toMatchObject({ value: 16, from: 'file' })
    // In five seconds there is no room for them.
    expect(madeSound('Loop.wav', { ...ringing, seconds: 5.2 }).beats).toBeNull()
  })

  it.each([0, 1 / 44100, 1 / 440, 0.2])('is not made of four beats in %s seconds', (seconds) => {
    const corrections: Correction[] = [{ by: 'person', loop: true }]
    const facts = { oneShot: false, beats: 4 }
    const told = madeSound('041.wav', { seconds, facts, corrections })
    expect(told).toMatchObject({ loop: { value: true }, tempo: null, beats: null })
    const counted = madeSound('041.wav', { seconds, corrections: [{ by: 'person', beats: 4 }] })
    expect(counted).toMatchObject({ tempo: null, beats: { value: 4, from: 'person' } })
    // One turn of a wave, whatever tempo is written on it, has no beats either.
    if (seconds < 0.1) expect(madeSound('Saw Loop 120bpm.wav', { seconds }).beats).toBeNull()
  })

  it('is given to a one-shot only in words, and no count of beats with it', () => {
    const path = 'Vox One Shot 100bpm.wav'
    expect(madeSound(path, { seconds: 1.3 }).tempo).toMatchObject({ value: 100, from: 'name' })
    expect(madeSound(path, { seconds: 1.3 }).beats).toBeNull()
    expect(madeSound('Vox One Shot.wav', { seconds: 1.3, facts: { tempo: 100 } }).tempo).toBeNull()
    const corrections: Correction[] = [{ by: 'person', tempo: 100 }]
    expect(madeSound(path, { seconds: 1.3, corrections }).tempo).toMatchObject({
      value: 100,
      from: 'person',
    })
  })

  it('makes a loop of what a name gives a tempo and the length bears out', () => {
    const heard = { loop: { value: false, sure: 0.5 } }
    const bars = madeSound('Bass_128_Cm.wav', { seconds: secondsOf(16, 128), heard })
    expect(bars.loop).toMatchObject({ value: true, from: 'name' })
    const phrase = madeSound('Bass_128_Cm.wav', { seconds: secondsOf(10.4, 128), heard })
    expect(phrase.loop).toMatchObject({ value: false, from: 'sound' })
  })

  it('follows from the beats a person counts', () => {
    const corrections: Correction[] = [{ by: 'person', beats: 8 }]
    const sound = madeSound('Loop 92bpm.wav', { seconds: 4, corrections })
    expect(sound.beats).toMatchObject({ value: 8, from: 'person' })
    expect(sound.tempo).toMatchObject({ value: 120, from: 'person' })
    // Who gives the tempo as well knows better than the length, which has a tail in it.
    const both: Correction[] = [{ by: 'person', beats: 8, tempo: 128 }]
    expect(madeSound('Loop 92bpm.wav', { seconds: 4, corrections: both }).tempo?.value).toBe(128)
  })
})

describe('what cannot be true', () => {
  it('doubts a kick of nine seconds, and not one of half a second', () => {
    const doubts = madeSound('Kick 01.wav', { seconds: 9 }).doubts
    expect(doubts).toHaveLength(1)
    expect(doubts[0]).toMatch(/kick/)
    expect(doubts[0]).toMatch(/9 seconds/)
    expect(madeSound('Kick 01.wav', { seconds: 0.5 }).doubts).toEqual([])
  })

  it('does not doubt a long loop of kicks, nor a person', () => {
    const seconds = secondsOf(16, 120)
    expect(madeSound('Kick Loop 120.wav', { seconds }).doubts).toEqual([])
    const corrections: Correction[] = [{ by: 'person', family: 'kick', loop: false }]
    expect(madeSound('thing.wav', { seconds: 9, corrections }).doubts).toEqual([])
  })

  it('doubts a one-shot that is four bars long at the tempo in its name', () => {
    const path = 'Vox One Shot 100bpm.wav'
    const doubts = madeSound(path, { seconds: secondsOf(16, 100) }).doubts
    expect(doubts).toHaveLength(1)
    expect(doubts[0]).toMatch(/100 BPM/)
    expect(doubts[0]).toMatch(/4 bars/)
    expect(madeSound(path, { seconds: 1.3 }).doubts).toEqual([])
    // Six beats are no whole number of bars of four, and two bars of three.
    const six = { seconds: secondsOf(6, 100) }
    expect(madeSound(path, six).doubts).toEqual([])
    expect(madeSound(path, { ...six, facts: { meter: [3, 4] } }).doubts[0]).toMatch(/2 bars/)
    // A riser has a tempo and an end, and a person knows what they say.
    const four = { seconds: secondsOf(16, 100), heard: once }
    expect(madeSound('Riser 100bpm.wav', four).doubts).toEqual([])
    const corrections: Correction[] = [{ by: 'person', loop: false }]
    expect(madeSound(path, { ...four, corrections }).doubts).toEqual([])
  })

  it('doubts a name in D and a sound in G', () => {
    const note = madeSound('Bass D2.wav', { heard: { pitch: { value: 43, sure: 0.9 } } }).doubts
    expect(note).toHaveLength(1)
    expect(note[0]).toMatch(/\bD\b/)
    expect(note[0]).toMatch(/\bG2\b/)
    const unsure = { pitch: { value: 43, sure: 0.5 } }
    expect(madeSound('Bass D2.wav', { heard: unsure }).doubts).toEqual([])

    const inKey = (root: number, mode: 'major' | 'minor', sure = 0.8) =>
      madeSound('Pad D minor.wav', { heard: { key: { value: { root, mode }, sure } } }).doubts
    expect(inKey(7, 'minor')).toHaveLength(1)
    expect(inKey(7, 'minor')[0]).toMatch(/D minor.*G minor/)
    // F major has the notes of D minor, and what was hardly heard says nothing.
    expect(inKey(5, 'major')).toEqual([])
    expect(inKey(7, 'minor', 0.3)).toEqual([])
  })

  it('doubts the name also where the file agrees with the sound', () => {
    const bass = madeSound('Bass D2.wav', {
      facts: { rootNote: 43 },
      heard: { pitch: { value: 43, sure: 0.9 } },
    })
    expect(bass.note).toMatchObject({ value: 43, from: 'file' })
    expect(bass.doubts).toEqual([expect.stringMatching(/name says D\b.*\bG2\b/)])

    const key = { root: 7, mode: 'minor' as const }
    const pad = madeSound('Pad D minor.wav', {
      facts: { key },
      heard: { key: { value: key, sure: 0.8 } },
    })
    expect(pad.key).toMatchObject({ value: key, from: 'file' })
    expect(pad.doubts).toEqual([expect.stringMatching(/name says D minor.*G minor/)])
    const filed = madeSound('Pad.wav', {
      facts: { key: { root: 2, mode: 'minor' } },
      heard: { key: { value: key, sure: 0.8 } },
    })
    expect(filed.doubts).toEqual([expect.stringMatching(/file says D minor.*G minor/)])
  })

  it('doubts neither once a person has said which it is', () => {
    const pitch = { value: 43, sure: 0.9 }
    const note: Correction[] = [{ by: 'person', note: 43 }]
    expect(madeSound('Bass D2.wav', { heard: { pitch }, corrections: note }).doubts).toEqual([])
    const key = { value: { root: 7, mode: 'minor' as const }, sure: 0.8 }
    const said: Correction[] = [{ by: 'person', key: key.value }]
    expect(madeSound('Pad D minor.wav', { heard: { key }, corrections: said }).doubts).toEqual([])
  })

  it('doubts a loop whose tempo makes no whole beats of it', () => {
    const doubts = madeSound('Loop 92bpm.wav', { seconds: secondsOf(11.4, 92) }).doubts
    expect(doubts).toHaveLength(1)
    expect(doubts[0]).toMatch(/92 BPM/)
    expect(doubts[0]).toMatch(/11\.4 beats/)
    // Not where half or double of it fits, which is kept beside it.
    expect(madeSound('Hat Loop 70bpm.wav', { seconds: secondsOf(3, 140) }).doubts).toEqual([])
    // What a person said is believed, and doubted as well.
    const corrections: Correction[] = [{ by: 'person', tempo: 92 }]
    const said = madeSound('Loop.wav', { seconds: secondsOf(11.4, 92), corrections })
    expect(said.tempo).toMatchObject({ value: 92, from: 'person' })
    expect(said.doubts).toEqual([expect.stringMatching(/^A person says 92 BPM.*11\.4 beats/)])
  })

  it('says so when there is nothing to hear', () => {
    expect(madeSound('Kick 01.wav', { heard: { silent: true } }).doubts[0]).toMatch(/silent/)
  })
})

describe('what a sound is made of', () => {
  it('keeps where a held note repeats, when that lies inside the sound', () => {
    const loop = { startFrame: 1000, endFrame: 20000 }
    expect(madeSound('Cello C3.wav', { facts: { loop } }).sustain).toEqual(loop)
    const past = { startFrame: 1000, endFrame: 90000 }
    expect(madeSound('Cello C3.wav', { facts: { loop: past } }).sustain).toBeUndefined()
  })
})

describe('the id of a sound', () => {
  const random = seededRandom(11)
  const audio = [0, 1].map(() => Float32Array.from({ length: 4099 }, () => random() * 2 - 1))
  const copy = () => audio.map((channel) => channel.slice())

  it('is lib: and twelve letters and digits, the same for the same samples', () => {
    const id = soundId(audio, 44100)
    expect(id).toMatch(/^lib:[a-z0-9]{12}$/)
    expect(soundId(copy(), 44100)).toBe(id)
    // The same samples in the middle of a longer array.
    const views = audio.map((channel) => {
      const long = new Float32Array(channel.length + 7)
      long.set(channel, 3)
      return long.subarray(3, 3 + channel.length)
    })
    expect(soundId(views, 44100)).toBe(id)
  })

  it('is another for one changed sample, wherever it is and however little it changed', () => {
    const ids = new Set([soundId(audio, 44100)])
    let tried = 1
    for (const channel of [0, 1]) {
      for (let frame = 0; frame < audio[0].length; frame += frame < 40 || frame > 4080 ? 1 : 97) {
        const changed = copy()
        const bits = new Uint32Array(changed[channel].buffer)
        bits[frame] ^= 1
        ids.add(soundId(changed, 44100))
        tried += 1
      }
    }
    expect(tried).toBeGreaterThan(150)
    expect(ids.size).toBe(tried)
    // Sixty bits are kept, and not thirty of them twice.
    for (const id of ids) expect(id.slice(4, 10)).not.toBe(id.slice(10))
  })

  it('stays the same from one version to the next, since what people said is kept under it', () => {
    const left = Float32Array.of(0, 0.5, -0.5, 0.25, -1)
    const right = Float32Array.of(1, 0, 0, 0, 0.125)
    // Worked out by another program, from the description of the hash.
    expect(soundId([left], 44100)).toBe('lib:q25rkiw5jxzy')
    expect(soundId([left, right], 48000)).toBe('lib:lr7wnpaxooi7')
  })

  it('is another for another rate, another order of channels and another length of silence', () => {
    const [left, right] = audio
    const one = new Float32Array(left.length * 2)
    one.set(left)
    one.set(right, left.length)
    const ids = [
      soundId(audio, 44100),
      soundId(audio, 48000),
      soundId([right, left], 44100),
      soundId([one], 44100),
      soundId([left], 44100),
      ...[0, 1, 2, 3, 4, 5, 8, 16].map((frames) => soundId([new Float32Array(frames)], 44100)),
      soundId([new Float32Array(4), new Float32Array(4)], 44100),
    ]
    expect(new Set(ids).size).toBe(ids.length)
  })
})
