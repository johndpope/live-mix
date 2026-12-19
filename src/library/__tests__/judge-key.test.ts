import { describe, expect, it } from 'vitest'
import { keyName } from '../entry'
import { CLEARLY } from '../judge-claims'
import { modeAt } from '../key-fit'
import { type FileFacts, type Heard, type HeardSound, type SoundKey } from '../types'
import { madeSound } from './made-sounds'

type Mode = SoundKey['mode']
const inKey = (root: number, mode: Mode, sure = 0.55): Heard<SoundKey> => ({
  value: { root, mode },
  sure,
})
const round = { loop: { value: true, sure: 0.8 } }
const once = { loop: { value: false, sure: 0.8 } }
/** The shares of the twelve notes where these sound, all as much. */
const sounding = (...notes: readonly number[]): readonly number[] =>
  Array.from({ length: 12 }, (_, note) => (notes.includes(note) ? 1 / notes.length : 0))
/** The chords of three notes on C, and its fifth alone, which is in both of its keys. */
const [C_MAJOR, C_MINOR, C_AND_G] = [sounding(0, 4, 7), sounding(0, 3, 7), sounding(0, 7)]

/** The key of a loop of eight seconds, in words, or null. */
function keyOfLoop(
  path: string,
  key: Heard<SoundKey> | null = null,
  more: Partial<HeardSound> = {},
) {
  const sound = madeSound(path, { seconds: 8, heard: { ...round, ...more, key } })
  return sound.key && keyName(sound.key.value)
}

describe('the letter in the name of a loop', () => {
  it('is its key, in the mode whose notes were heard', () => {
    expect(keyOfLoop('Tine Riff C.wav', inKey(3, 'major'))).toBe('C minor')
    expect(keyOfLoop('Tine Riff F#.wav', inKey(9, 'major'))).toBe('F# minor')
    expect(keyOfLoop('Tine Riff C.wav', inKey(9, 'minor'))).toBe('C major')
    expect(keyOfLoop('Tine Riff C.wav', inKey(0, 'minor'))).toBe('C minor')
  })

  it('is its key in the nearer mode where neither was heard', () => {
    // C sharp major has one sharp more than F sharp major, and A flat major one flat more than C minor.
    expect(keyOfLoop('Tine Riff F#.wav', inKey(1, 'major'))).toBe('F# major')
    expect(keyOfLoop('Tine Riff Ab.wav', inKey(0, 'minor'))).toBe('Ab major')
    expect(keyOfLoop('Tine Riff C.wav', inKey(2, 'minor', 0.81))).toBe('C major')
    // D minor has one flat, A minor none and A major three sharps.
    expect(keyOfLoop('Tine Riff A.wav', inKey(2, 'minor'))).toBe('A minor')
  })

  it('is as sure as what was heard makes it', () => {
    const sure = (key: Heard<SoundKey> | null) =>
      madeSound('Tine Riff C.wav', { seconds: 8, heard: { ...round, key } }).key?.sure ?? 0
    expect(sure(inKey(0, 'major'))).toBeGreaterThanOrEqual(0.8)
    expect(sure(inKey(3, 'major'))).toBeGreaterThan(sure(inKey(2, 'minor')))
  })

  it('is its key in the mode of the notes that were kept, whatever key was heard or none', () => {
    for (const key of [null, inKey(7, 'major'), inKey(9, 'minor')]) {
      expect(keyOfLoop('Tine Riff C.wav', key, { noteShares: C_MAJOR })).toBe('C major')
      expect(keyOfLoop('Tine Riff C.wav', key, { noteShares: C_MINOR })).toBe('C minor')
    }
    // Of a note that comes again and again the mode is heard from what sounds beside it.
    const pitch = { value: 60, sure: 0.8 }
    expect(keyOfLoop('Tine Riff C.wav', null, { pitch, noteShares: C_MINOR })).toBe('C minor')
  })

  it('is as sure as such a mode is right', () => {
    // Both thirds sound, and the minor one more, so that the two modes are nearer to each other.
    const noteShares = [0.3, 0, 0, 0.25, 0.15, 0, 0, 0.3, 0, 0, 0, 0]
    const { key } = madeSound('Tine Riff C.wav', {
      ...{ seconds: 8, heard: { ...round, noteShares } },
    })
    const mode = modeAt(0, noteShares)
    expect(mode?.sure).toBeLessThan(0.75)
    expect(key).toMatchObject({ value: { root: 0, mode: 'minor' }, from: 'name' })
    expect(key?.sure).toBeCloseTo(mode?.sure ?? 0, 2)
    // However clearly the mode was heard, the letter itself can still be another thing.
    const clear = { ...round, noteShares: C_MINOR }
    expect(modeAt(0, C_MINOR)?.sure).toBeGreaterThan(0.9)
    expect(madeSound('Tine Riff C.wav', { seconds: 8, heard: clear }).key?.sure).toBe(0.75)
  })

  it('is less sure than a key in full, of its name or of its folder, whatever was heard', () => {
    const sure = (path: string, heard: Partial<HeardSound>) =>
      madeSound(path, { seconds: 8, heard: { ...round, noteShares: C_MINOR, ...heard } }).key?.sure
    for (const key of [null, inKey(0, 'minor', 0.8), inKey(1, 'major', 0.8)]) {
      const letter = sure('Tine Riff C.wav', { key }) ?? 1
      expect(letter).toBeLessThan(sure('Tine Riff Cm.wav', { key }) ?? 0)
      expect(letter).toBeLessThan(sure('Songs in Cm/Tine Riff.wav', { key }) ?? 0)
      expect(sure('Copper Kits/LANTERN_120_C/Tine Riff.wav', { key })).toBeLessThanOrEqual(letter)
    }
  })

  it('is told with some doubt where quite another key was clearly heard', () => {
    const heard = { ...round, noteShares: C_MINOR, key: inKey(1, 'major', 0.8) }
    const { key } = madeSound('Tine Riff C.wav', { seconds: 8, heard })
    expect(key).toMatchObject({ value: { root: 0, mode: 'minor' }, also: { from: 'sound' } })
    expect(key?.sure).toBeLessThan(CLEARLY)
  })

  it('is the root of its key alone where neither mode was heard, and none is guessed', () => {
    for (const heard of [
      {},
      { noteShares: C_AND_G },
      { noteShares: C_AND_G, key: inKey(5, 'major') },
    ]) {
      const sound = madeSound('Tine Riff C.wav', { seconds: 8, heard: { ...round, ...heard } })
      expect(sound.key).toBeNull()
      expect(sound.keyRoot).toEqual({ value: 0, from: 'name', sure: 0.5 })
    }
    expect(madeSound('Tine Riff Cm.wav', { seconds: 8 })).not.toHaveProperty('keyRoot')
    expect(madeSound('Tine Riff.wav', { seconds: 8 })).not.toHaveProperty('keyRoot')
  })

  it('gives way to a key that a file or somebody says, and to that it has none', () => {
    const file: FileFacts = { key: { root: 9, mode: 'minor' } }
    const heard = { ...round, noteShares: C_AND_G }
    for (const [facts, corrections, is] of [
      [file, [], { root: 9, mode: 'minor' }],
      [{}, [{ by: 'model', key: { root: 0, mode: 'minor' } }], { root: 0, mode: 'minor' }],
      [file, [{ by: 'person', key: null }], undefined],
    ] as const) {
      const sound = madeSound('Tine Riff C.wav', { seconds: 8, facts, heard, corrections })
      expect(sound.key?.value).toEqual(is)
      expect(sound).not.toHaveProperty('keyRoot')
    }
  })

  it('is its key though one note was heard, as of a bass, a lead or an arpeggio', () => {
    const root = (path: string, value: number) =>
      madeSound(path, { seconds: 8, heard: { ...round, pitch: { value, sure: 0.8 } } }).keyRoot
    expect(root('Lead Riff G.wav', 74)?.value).toBe(7)
    expect(root('Bass 75bpm F.wav', 29)?.value).toBe(5)
  })

  it('is its key before the root that its file gives', () => {
    const facts: FileFacts = { tempo: 120, beats: 16, rootNote: 58 }
    const root = (path: string) => madeSound(path, { seconds: 8, facts, heard: round }).keyRoot
    expect(root('Tine Riff C.wav')).toMatchObject({
      ...{ value: 0, from: 'name', also: { value: 10, from: 'file' } },
    })
    // Of two roots that do not agree each makes the other less sure.
    const alone = madeSound('Tine Riff C.wav', { seconds: 8, heard: round }).keyRoot
    expect(root('Tine Riff C.wav')?.sure).toBeLessThan(alone?.sure ?? 0)
    expect(root('Tine Riff.wav')).toMatchObject({ value: 10, from: 'file' })
  })

  it('is a variant of a drum loop, whose key is told only when it is written in full', () => {
    expect(keyOfLoop('Drum Loop Dusty A.wav')).toBeNull()
    expect(keyOfLoop('Drum Loop Dusty F# 92bpm.wav', inKey(6, 'minor'))).toBeNull()
    expect(keyOfLoop('Drum Loop Dusty Gm.wav')).toBe('G minor')
    expect(keyOfLoop('Kick Loop Dusty Abm.wav')).toBe('G# minor')
  })
})

describe('the letter in the name of what is played once', () => {
  const key = (path: string, heard: Partial<HeardSound> = {}, seconds = 3) =>
    madeSound(path, { seconds, heard: { ...once, ...heard } })
  const on = (value: number) => ({ pitch: { value, sure: 0.85 } })

  it('is its note, and no key, when that is the note that was heard', () => {
    expect(key('Cello E.wav', on(76))).toMatchObject({ note: { value: 76 }, key: null })
    expect(key('Moon Vocal D.wav', on(61.8))).toMatchObject({ note: { value: 62 }, key: null })
  })

  it('is its note in the octave that was heard, however unsure that is', () => {
    expect(key('Cello E.wav', { pitch: { value: 64.2, sure: 0.4 } }).note).toMatchObject({
      ...{ value: 64, from: 'name' },
    })
    // A note with its octave stands where another was heard.
    expect(key('Cello E4.wav', on(71)).note?.value).toBe(64)
  })

  it('is another note than the one that was heard from a little over half a semitone', () => {
    expect(key('Cello E.wav', on(76.5)).doubts).toEqual([])
    expect(key('Cello E.wav', on(76.8)).doubts).toHaveLength(1)
  })

  it.each(['Choir', 'Ambience', 'Texture', 'Pad', 'Stab'])('is the key of a %s', (word) => {
    expect(key(`Slow ${word} C.wav`).keyRoot?.value).toBe(0)
    expect(key(`Slow ${word} C.wav`, { noteShares: C_MINOR }).key?.value).toEqual({
      ...{ root: 0, mode: 'minor' },
    })
  })

  it('is its key as well when it is a chord or lasts, as a pad does', () => {
    expect(key('Cedar Drone F.wav', on(53), 60)).toMatchObject({
      note: { value: 53 },
      keyRoot: { value: 5, from: 'name' },
    })
    expect(key('Brick Stab D.wav').keyRoot?.value).toBe(2)
    expect(key('Cedar Pad E.wav', {}, 12).keyRoot?.value).toBe(4)
    expect(
      key('Tin Roof C#.wav', { ...on(61), family: { value: 'texture', sure: 0.7 } }, 30),
    ).toMatchObject({ keyRoot: { value: 1 } })
  })

  it('is the key of what is called a chord, whatever plays it', () => {
    for (const path of ['Slow Viola Chord F.wav', 'One Shots/xy_chord_viola_F_7.wav']) {
      expect(key(path, on(53))).toMatchObject({
        family: { value: 'strings' },
        ...{ note: { value: 53 }, keyRoot: { value: 5, from: 'name' } },
      })
    }
    const single = key('Slow Viola F.wav', on(53))
    expect(single.key).toBeNull()
    expect(single).not.toHaveProperty('keyRoot')
  })

  it('is the key of a line that is sung, unless the one note of it is that', () => {
    // A chant in D, of which the A was heard.
    expect(key('Moon Vocal D.wav', on(69)).keyRoot?.value).toBe(2)
    for (const sound of [key('Moon Vocal D.wav'), key('Cello D.wav', on(69))]) {
      expect(sound.key).toBeNull()
      expect(sound).not.toHaveProperty('keyRoot')
    }
  })

  it('is its key beside a tempo', () => {
    expect(key('xy_Vox_75_E_Moonlight.wav', on(66.8), 8).keyRoot?.value).toBe(4)
    expect(key('Male Vocals/xy_96_E_Paper_Lantern.wav', {}, 10)).toMatchObject({
      keyRoot: { value: 4 },
      tempo: { value: 96 },
    })
  })

  it('goes before a key that was heard, and says nothing where nothing else does', () => {
    const sound = key('Synth Flicker G.wav', { key: inKey(11, 'major', 0.55) }, 0.6)
    expect(sound.key).toMatchObject({ value: { root: 7, mode: 'major' }, from: 'name' })
    const slide = key('Cello Slide A.wav')
    expect(slide.key).toBeNull()
    expect(slide).not.toHaveProperty('keyRoot')
  })
})

describe('a key that was only heard', () => {
  const keyOf = (path: string, sure: number) =>
    madeSound(path, { seconds: 4, heard: { ...round, key: inKey(8, 'minor', sure) } }).key

  it('does not stand for drums, however clear it was', () => {
    for (const path of ['Kick.wav', 'Cowbell Loop.wav', 'Drum Loop 120bpm.wav', 'Drums/07.wav']) {
      expect(keyOf(path, 0.9)).toBeNull()
    }
  })

  it('is told of anything else when it is more than a guess', () => {
    expect(keyOf('Tine Riff.wav', 0.5)).toMatchObject({ value: { root: 8 }, from: 'sound' })
    expect(keyOf('Tine Riff.wav', 0.45)).toBeNull()
    expect(keyOf('Rainy Roof.wav', 0.9)?.value.root).toBe(8)
  })

  it('does not stand for a hit that is of drums by its folder alone', () => {
    const heard = { ...once, key: inKey(8, 'minor', 0.9) }
    const hit = madeSound('Drum Shots/07.wav', { heard })
    expect(hit).toMatchObject({ family: { value: 'unknown' }, key: null })
  })
})

describe('a key that was heard where a person says what the sound is', () => {
  it('stands for what that is, whatever its folder is of', () => {
    const heard = { ...once, onsetsSec: [0, 0.4, 0.8], key: inKey(8, 'minor', 0.9) }
    const { key } = madeSound('Drum Shots/07.wav', {
      ...{ heard, corrections: [{ by: 'person', family: 'bass' }] },
    })
    expect(key?.value.root).toBe(8)
  })
})

describe('what was heard of a key or a note that is named', () => {
  it('makes it less sure where it is another, and bears it out where it is the same', () => {
    const sure = (key: Heard<SoundKey> | null) =>
      madeSound('Tine Riff Am.wav', { seconds: 8, heard: { ...round, key } }).key?.sure ?? 0
    expect(sure(inKey(9, 'minor', 0.8))).toBeGreaterThan(sure(null))
    expect(sure(inKey(9, 'major', 0.8))).toBeLessThan(sure(null))
    // The major key with the same notes says no more and no less.
    expect(sure(inKey(0, 'major', 0.8))).toBe(sure(null))
    const note = (pitch: number) =>
      madeSound('Cello C3.wav', { heard: { ...once, pitch: { value: pitch, sure: 0.9 } } }).note
    expect(note(48)?.sure).toBeGreaterThan(0.9)
    expect(note(52)).toMatchObject({ value: 48, also: { value: 52 } })
    expect(note(52)?.sure).toBeLessThan(0.9)
  })
})

describe('a key in full', () => {
  it('is the key, whatever note is named beside it', () => {
    const { key } = madeSound('Tine Loop Gm C2.wav', { seconds: 8, heard: round })
    expect(key?.value).toEqual({ root: 7, mode: 'minor' })
    expect(key).not.toHaveProperty('also')
  })
})

describe('the root note of a file', () => {
  const crackle = (facts: FileFacts, heard: Partial<HeardSound> = {}) =>
    madeSound('Crackle Long 4.wav', { seconds: 20, facts, heard: { ...round, ...heard } })

  it('is the key of a loop only where the file has its tempo or its beats', () => {
    const held = { loop: { startFrame: 1000, endFrame: 700_000 } }
    expect(crackle({ rootNote: 34, ...held })).not.toHaveProperty('keyRoot')
    expect(crackle({ rootNote: 34, tempo: 84, beats: 28 }).keyRoot?.value).toBe(10)
    expect(crackle({ rootNote: 34, beats: 28 }).keyRoot?.value).toBe(10)
    const hit = { seconds: 3, facts: { rootNote: 34, tempo: 84 }, heard: once }
    const single = madeSound('Crackle 4.wav', hit)
    expect(single).toMatchObject({ note: { value: 34 }, key: null })
    expect(single).not.toHaveProperty('keyRoot')
  })

  it('has the mode that was heard at it', () => {
    const { key } = crackle({ rootNote: 36, beats: 28 }, { noteShares: C_MINOR })
    expect(key).toMatchObject({ value: { root: 0, mode: 'minor' }, from: 'file' })
  })
})

describe('a note that a file and a name say two of', () => {
  const E_FLAT_3 = 51
  const told = (path: string, pitch: Heard<number> | null) =>
    madeSound(path, { facts: { rootNote: E_FLAT_3 }, heard: { ...once, pitch } })

  it('is the one of the two that was heard', () => {
    const sound = told('Cedar Tone C3.wav', { value: 60.2, sure: 0.9 })
    expect(sound.note).toMatchObject({ value: 60, from: 'name' })
    expect(sound.note?.also).toMatchObject({ value: E_FLAT_3, from: 'file' })
    expect(sound.doubts).toEqual(['The file says Eb, and the note heard is C4.'])
    expect(told('Cedar Tone C3.wav', { value: 47.8, sure: 0.6 }).note?.value).toBe(48)
  })

  it('is that of the file when that was heard, or neither was, or nothing for sure', () => {
    for (const pitch of [
      ...[{ value: 51.2, sure: 0.9 }, { value: 55, sure: 0.9 }, null],
      { value: 60.2, sure: 0.55 },
    ]) {
      expect(told('Cedar Tone C3.wav', pitch).note).toMatchObject({
        value: E_FLAT_3,
        from: 'file',
      })
    }
    // A letter alone can be a label, and is no word against a file.
    const label = told('Cedar Tone C.wav', { value: 60.2, sure: 0.9 }).note
    expect(label).toMatchObject({ value: E_FLAT_3, from: 'file' })
  })
})
