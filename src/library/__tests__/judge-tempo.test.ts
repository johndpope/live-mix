import { describe, expect, it } from 'vitest'
import { type Correction, type FileFacts, type HeardSound } from '../types'
import { wholeBeats } from '../whole-beats'
import { madeSound } from './made-sounds'

/** How long `beats` last at a tempo. */
const secondsOf = (beats: number, bpm: number): number => (beats * 60) / bpm

const round = { loop: { value: true, sure: 0.8 } }
const once = { loop: { value: false, sure: 0.8 } }
/** A tempo that was heard, with what else was. */
const heardAt = (bpm: number, beats: number | null, sure: number, more = round) => ({
  ...more,
  tempo: { value: { bpm, beats }, sure },
})

describe('the whole beats of a length', () => {
  it('may be off by what a tempo in whole numbers is, and by no more', () => {
    // Half a beat in a minute off is an eighth of a beat in fifteen seconds.
    expect(wholeBeats(15, 96)).toBe(24)
    expect(wholeBeats(15, 96.5)).toBe(24)
    expect(wholeBeats(15, 96.7)).toBeNull()
    // In ten minutes it is five beats, and then every length would be whole.
    expect(wholeBeats(600, 96.04)).toBeNull()
    // A click has none.
    expect(wholeBeats(0.01, 96)).toBeNull()
  })
})

describe('a file whose tempo and count of beats do not agree', () => {
  /** A loop of some length whose file says 120, as programs write when nobody told them. */
  const unset = (
    path: string,
    seconds: number,
    beats: number,
    heard: Partial<HeardSound> = round,
  ) => madeSound(path, { seconds, facts: { oneShot: false, tempo: 120, beats }, heard })

  it('is believed of the beats, where they make a tempo that somebody would choose', () => {
    // The length is what made it, so the length does not bear it out.
    expect(unset('Dusty Loop.wav', secondsOf(8, 92), 8)).toMatchObject({
      tempo: { value: 92, from: 'file', sure: 0.85 },
      beats: { value: 8, from: 'file' },
      doubts: [],
    })
    // That 92 has a hundredth over when the file is some frames off.
    expect(unset('Dusty Loop.wav', secondsOf(8, 92.01), 8).tempo?.value).toBe(92)
    // A number of the name that nothing calls a tempo is no word against it.
    expect(unset('Dusty Loop 81.wav', secondsOf(8, 92), 8).tempo?.value).toBe(92)
  })

  it('is believed of the beats, where the name or the sound has nearly that tempo', () => {
    // Eight beats in 5.2 seconds are at 92.31.
    expect(unset('Dusty Loop 92.wav', 5.2, 8).tempo).toMatchObject({
      value: 92.31,
      from: 'file',
    })
    // These 5.5 seconds are eleven beats at 120, which is a whole number and no bar.
    const eleven = unset('Dusty Loop 87.wav', secondsOf(11, 120), 8)
    expect(eleven).toMatchObject({ tempo: { value: 87.27, from: 'file' }, beats: { value: 8 } })
    const heard = heardAt(92.31, 8, 0.75)
    expect(unset('Dusty Loop.wav', 5.2, 8, heard).tempo?.value).toBe(92.31)
    expect(unset('Dusty Loop.wav', 5.2, 8, heard).tempo?.sure).toBeGreaterThan(0.9)
    // The ear counts the same beat at the double, or at the half.
    for (const [bpm, beats] of [
      [184.62, 16],
      [46.15, 4],
    ]) {
      const tempo = unset('Dusty Loop.wav', 5.2, 8, heardAt(bpm, beats, 0.75)).tempo
      expect(tempo).toMatchObject({ value: 92.31, from: 'file', also: { value: bpm } })
      expect(tempo?.sure).toBe(0.6)
    }
  })

  it('is believed of the beats, and less surely, where it goes round and nothing else has a tempo', () => {
    // Nobody chose this 110.34, and a tail would be heard to end.
    const { tempo, beats } = unset('Dusty Loop.wav', 8.7, 16)
    expect(tempo).toMatchObject({ value: 110.34, from: 'file', sure: 0.6 })
    expect(beats).toMatchObject({ value: 16, from: 'file' })
    // What was heard can be the tempo that the file has, and then it is that.
    expect(unset('Dusty Loop.wav', 8.7, 16, heardAt(120, null, 0.5)).tempo?.value).toBe(120)
    // Another that fits neither is the ear's mistake.
    expect(unset('Dusty Loop.wav', 8.7, 16, heardAt(147, null, 0.5)).tempo?.value).toBe(110.34)
  })

  it('is believed of neither where a name has nearly the tempo of the beats, and more than it', () => {
    // A little silence after the last of eight beats at 114 makes 112.94 of them.
    expect(unset('Dusty Loop 114.wav', secondsOf(8, 114) + 0.04, 8)).toMatchObject({
      tempo: { value: 114, from: 'name' },
      beats: { value: 8 },
    })
  })

  it('is believed of both where a tail rings on after the last beat', () => {
    const ringing = unset('Dusty Loop.wav', 8.7, 16, once)
    expect(ringing).toMatchObject({ tempo: { value: 120, from: 'file' }, beats: { value: 16 } })
    // A hundred is nearer to it than to 120, and no word for it.
    expect(unset('Dusty Loop 100.wav', 8.7, 16).tempo?.value).toBe(120)
    // A tempo that is not the one of a program that was told none was set by somebody.
    const set = madeSound('Dusty Loop.wav', {
      seconds: secondsOf(16, 96),
      facts: { oneShot: false, tempo: 100, beats: 16 },
      heard: round,
    })
    expect(set).toMatchObject({ tempo: { value: 100, from: 'file' }, beats: { value: 16 } })
  })

  it('is believed of the beats also where they are near what they would be at 120', () => {
    // Four beats at 119 are 17 thousandths of a second longer than four at 120.
    expect(unset('Dusty Loop 119.wav', secondsOf(4, 119), 4).tempo?.value).toBe(119)
    const set = madeSound('Dusty Loop 92.wav', {
      seconds: secondsOf(16, 92) + 0.1,
      facts: { oneShot: false, tempo: 92, beats: 16 },
      heard: round,
    })
    expect(set.tempo?.value).toBe(92)
  })

  it('is believed of the tempo where that is the beats in whole numbers', () => {
    // Eight beats in 5.35 seconds are at 89.72.
    const whole = madeSound('Dusty Loop.wav', {
      seconds: 5.35,
      facts: { oneShot: false, tempo: 90, beats: 8 },
      heard: heardAt(89.7, 8, 0.75),
    })
    expect(whole.tempo?.value).toBe(90)
    // Sixteen in 9.52 seconds are at 100.84, and the ear has the hundred of the file.
    const close = madeSound('Dusty Loop.wav', {
      seconds: 9.52,
      facts: { oneShot: false, tempo: 100, beats: 16 },
      heard: heardAt(100, 16, 0.75),
    })
    expect(close.tempo?.value).toBe(100)
  })

  it('is not believed of beats that were counted twice over, where the ear has the tempo', () => {
    // Sixteen beats in 5.35 seconds would be at 179.4, the double of what was heard.
    const twice = madeSound('Dusty Loop.wav', {
      seconds: 5.35,
      facts: { oneShot: false, tempo: 90, beats: 16 },
      heard: heardAt(89.7, 8, 0.75),
    })
    expect(twice.tempo?.value).toBe(90)
    expect(unset('Dusty Loop.wav', 4, 16, heardAt(120, 8, 0.75)).tempo?.value).toBe(120)
  })

  it('is believed of the tempo where the name has it too', () => {
    // Ten seconds with a tail are twenty beats at 120, and the sixteen that it counts would be at 96.
    expect(unset('Dusty Loop 96.wav', 10, 16).tempo?.value).toBe(96)
    expect(unset('Dusty Loop 120.wav', 10, 16).tempo?.value).toBe(120)
    expect(unset('Loops 120bpm/Dusty.wav', 10, 16).tempo?.value).toBe(120)
    // Four beats at 75 that were counted twice over, as the ear counts them.
    const twice = (path: string) =>
      madeSound(path, {
        seconds: 3.22,
        facts: { oneShot: false, tempo: 75, beats: 8 },
        heard: heardAt(149.1, 8, 0.75),
      }).tempo?.value
    expect(twice('Dusty Loop 75bpm.wav')).toBe(75)
    expect(twice('Dusty Loop.wav')).toBe(149.07)
  })

  it('is not believed of beats that make no tempo music has', () => {
    expect(unset('Dusty Loop.wav', 24, 8).tempo?.value).toBe(120)
    expect(unset('Dusty Loop.wav', 1, 8).tempo?.value).toBe(120)
    // Sixteen in four seconds are eight that were counted twice over.
    expect(unset('Dusty Loop.wav', 4, 16).tempo?.value).toBe(120)
  })
})

describe('a tempo in a name beside one in the file', () => {
  const loop = (path: string, seconds: number, facts: FileFacts) =>
    madeSound(path, { seconds, facts, heard: round }).tempo

  it('wins when it makes whole bars of the length and the other does not', () => {
    const seconds = secondsOf(16, 90)
    expect(loop('Dusty Loop 90.wav', seconds, { tempo: 120 })).toMatchObject({
      value: 90,
      from: 'name',
      also: { value: 120, from: 'file' },
    })
    expect(loop('Loops 90bpm/Dusty.wav', seconds, { tempo: 100 })?.value).toBe(90)
    // Eleven beats are a whole number, and no loop has eleven.
    expect(loop('Dusty Loop 87.wav', secondsOf(8, 87), { tempo: 120 })?.value).toBe(87)
    // So does a number that is joined to a word, and one that is nearly the same.
    expect(loop('HATLOOP100.wav', secondsOf(8, 100), { tempo: 120 })?.value).toBe(100)
    expect(loop('Dusty Loop 121.wav', secondsOf(128, 121), { tempo: 120 })?.value).toBe(121)
  })

  it('gives way where both do, and where neither does', () => {
    expect(loop('Dusty Loop 90.wav', 8, { tempo: 120 })?.value).toBe(120)
    expect(loop('Dusty Loop 90bpm.wav', 8.3, { tempo: 150 })?.value).toBe(150)
  })

  it('wins over the 120 of a program that was told none, where the length is no bars at that', () => {
    expect(loop('Dusty Loop 90bpm.wav', 8.3, { tempo: 120 })).toMatchObject({
      value: 90,
      from: 'name',
      also: { value: 120, from: 'file' },
    })
    expect(loop('Dusty Loop 90.wav', 8.3, { tempo: 120 })?.value).toBe(90)
    // Eleven beats are a whole number, and no bars.
    expect(loop('Dusty Loop 90.wav', 5.5, { tempo: 120 })?.value).toBe(90)
    // A number that nothing calls a tempo is none.
    expect(loop('HATLOOP90.wav', 8.3, { tempo: 120 })?.value).toBe(120)
  })

  it('is no better than one that was heard to make bars, which wins over that 120 as well', () => {
    const heard = heardAt(123, 8, 0.75)
    const beside = (path: string, tempo: number) =>
      madeSound(path, { seconds: secondsOf(8, 123), facts: { tempo }, heard }).tempo
    expect(beside('Dusty Loop.wav', 120)).toMatchObject({
      value: 123,
      from: 'sound',
      also: { value: 120, from: 'file' },
    })
    // Somebody set the hundred, and it has a tail.
    expect(beside('Dusty Loop.wav', 100)).toMatchObject({ value: 100, from: 'file' })
  })

  it('wins over it beside a count of beats that a tail rings on after', () => {
    const tail = (path: string, seconds: number, beats: number) =>
      madeSound(path, { seconds, facts: { oneShot: false, tempo: 120, beats }, heard: once })
    // Sixteen beats at 107 are nine seconds. Twelve seconds would be sixteen at 80, or 24 at 120.
    expect(tail('Dusty Loop 107bpm.wav', 12, 16)).toMatchObject({
      tempo: { value: 107, from: 'name' },
      beats: { value: 16, from: 'file' },
    })
    expect(tail('Dusty Loop 107.wav', 10.3, 16).tempo?.value).toBe(107)
    // Sixteen at 100 would be longer than that, and at 120 they are not.
    expect(tail('Dusty Loop 100.wav', 8.7, 16).tempo?.value).toBe(120)
    // Here the count bears the 120 out, and there is room for sixteen at 128.
    expect(tail('Dusty Loop 128.wav', 8, 16).tempo?.value).toBe(120)
  })

  it('wins over it beside a count that is only the length at 120, and makes no bars', () => {
    const counted = (path: string, seconds: number, beats: number, heard = round) =>
      madeSound(path, { seconds, facts: { oneShot: false, tempo: 120, beats }, heard })
    // Eight bars at 124 are fifteen and a half seconds, which a program counts as 31 beats.
    expect(counted('Dusty Loop 124.wav', secondsOf(32, 124), 31)).toMatchObject({
      tempo: { value: 124, from: 'name' },
      beats: { value: 32 },
      loop: { value: true },
    })
    expect(counted('Dusty Loop 74.wav', secondsOf(16, 74), 26).tempo?.value).toBe(74)
    // One that was heard to make bars wins over it too.
    const heard = { ...round, ...heardAt(124, 32, 0.75) }
    expect(counted('Dusty Loop.wav', secondsOf(32, 124), 31, heard).tempo?.value).toBe(124)
    // Where nothing says another it is the tempo still, and surely so where the name has it too.
    expect(counted('Dusty Loop.wav', secondsOf(32, 124), 31).tempo?.value).toBe(120)
    const both = counted('Dusty Loop 120.wav', secondsOf(31, 120), 31)
    expect(both).toMatchObject({ tempo: { value: 120, from: 'file' }, beats: { value: 31 } })
    expect(both.tempo?.sure).toBeGreaterThan(0.8)
    // Seven beats that last as long as seven do at 100 are no length at 120.
    expect(counted('Dusty Loop.wav', secondsOf(7, 100), 7)).toMatchObject({
      tempo: { value: 100, from: 'file' },
      beats: { value: 7 },
    })
    // Of a tempo that somebody set they are beats that somebody counted.
    const set = { oneShot: false, tempo: 100, beats: 31 }
    const seconds = secondsOf(31, 100)
    expect(madeSound('Dusty Loop 103.wav', { seconds, facts: set, heard: round })).toMatchObject({
      tempo: { value: 100, from: 'file' },
      beats: { value: 31 },
    })
    // And they outweigh that tempo where they make the one in the name, if that is 120 too.
    const [named, making] = ['Dusty Loop 120.wav', { seconds: secondsOf(31, 120), facts: set }]
    expect(madeSound(named, { ...making, heard: round })).toMatchObject({
      tempo: { value: 120, from: 'file' },
      beats: { value: 31 },
    })
  })

  it('leaves a count that makes bars at 120 to stand at the tempo that a person gives', () => {
    // The rest of the length is then a tail.
    const counted = (beats: number) =>
      madeSound('Dusty Loop.wav', {
        ...{ seconds: secondsOf(beats, 120), facts: { oneShot: false, tempo: 120, beats } },
        ...{ heard: round, corrections: [{ by: 'person', tempo: 130 }] },
      }).beats
    expect(counted(8)).toMatchObject({ value: 8, from: 'file' })
    expect(counted(2)).toMatchObject({ value: 2, from: 'file' })
    expect(counted(31)).toBeNull()
  })
})

describe('a number in a name with nothing that calls it a tempo', () => {
  const tempo = (path: string, seconds: number, heard: Partial<HeardSound> = round) =>
    madeSound(path, { seconds, heard }).tempo

  it('is one where the length is whole bars at it', () => {
    const sound = madeSound('Warm_Tines_124_04.wav', { seconds: secondsOf(16, 124), heard: round })
    expect(sound).toMatchObject({
      tempo: { value: 124, from: 'name' },
      beats: { value: 16, from: 'name' },
    })
    expect(sound.tempo?.sure).toBeGreaterThanOrEqual(0.8)
    expect(sound.beats?.sure).toBe(sound.tempo?.sure)
    // To a thirtieth of a beat, as loops are cut.
    expect(tempo('Warm_Tines_124_04.wav', secondsOf(16.02, 124))?.value).toBe(124)
    expect(tempo('Warm_Tines_124_04.wav', secondsOf(16.05, 124))).toBeNull()
    // Also where something else was heard.
    expect(tempo('Warm_Tines_124_04.wav', secondsOf(16, 124), heardAt(156, null, 0.7))?.value).toBe(
      124,
    )
    expect(tempo('Warm_Tines_124_04.wav', secondsOf(14.5, 124))).toBeNull()
    expect(tempo('Warm_Tines_124_04.wav', secondsOf(15, 124))).toBeNull()
    // A fill of two beats is cut as exactly.
    expect(tempo('Warm_Fill_112_07.wav', secondsOf(2, 112))?.value).toBe(112)
    expect(tempo('Warm_Fill_112_07.wav', secondsOf(2.2, 112))).toBeNull()
  })

  it('may be slow, and is then no guess at half of what was heard', () => {
    const seconds = secondsOf(32, 52)
    const double = heardAt(104, 64, 0.75)
    expect(tempo('Warm_Tines_52_Fm.wav', seconds, double)?.value).toBe(52)
    expect(tempo('Warm_Tines_52.wav', seconds, double)?.value).toBe(52)
    expect(tempo('Tine Loop 52.wav', seconds, double)?.value).toBe(52)
    // Beside a key it is one whatever the length.
    expect(tempo('Warm_Tines_52_Fm.wav', secondsOf(31.5, 52))?.value).toBe(52)
    expect(tempo('Warm_Tines_38.wav', secondsOf(32, 38))).toBeNull()
  })

  it('is not one when it is a version, a size or a count', () => {
    const seconds = secondsOf(16, 96)
    for (const path of [
      'Tines Part 96.wav',
      'Tines 96k.wav',
      'Tines 096.wav',
      'Kit 96/Tines.wav',
    ]) {
      expect(tempo(path, seconds)).toBeNull()
    }
  })

  it('is read in a folder too, and gives way to a nearer one', () => {
    expect(tempo('Set 2 - 124/Warm Tines.wav', secondsOf(16, 124))?.value).toBe(124)
    // Both make whole bars of sixteen seconds.
    expect(tempo('Set 2 - 120/Warm Tines 90.wav', 16)?.value).toBe(90)
  })
})

describe('several numbers in one path', () => {
  const tempo = (path: string, seconds: number) =>
    madeSound(path, { seconds, heard: round }).tempo?.value

  it('give way to the one that is called a tempo, as long as that makes beats', () => {
    // Five beats at 90 last as long as four at 72.
    expect(tempo('72 Moon Loop 90bpm.wav', secondsOf(5, 90))).toBe(90)
    // Eight with a little tail are as long as six at 67.
    expect(tempo('Moon Loop 90 67.wav', secondsOf(8.05, 90))).toBe(90)
  })

  it('are held against the length where that one makes none', () => {
    expect(tempo('Set 2 - 90/Moon Loop 120.wav', secondsOf(4, 90))).toBe(90)
  })

  it('are believed by how they are written where several fit, or none', () => {
    // Eight seconds are twelve beats and eight.
    expect(tempo('Set 2 - 90/HATLOOP60.wav', 8)).toBe(90)
    // Six beats and a third, or five and a half.
    expect(tempo('Loops 110bpm/Moon Loop 96.wav', secondsOf(6.3, 110))).toBe(110)
  })

  it('are the one of the name where it makes bars, and the one with bpm on its folder makes none', () => {
    // Eight bars at 124 are as long as 23 beats at 89.
    const seconds = secondsOf(32, 124)
    expect(tempo('Loops 89bpm/Moon Loop 124.wav', seconds)).toBe(124)
    expect(tempo('Loops 89bpm/Moon Loop 124.wav', secondsOf(20, 89))).toBe(89)
    // Six bars at 93, and what was heard says which.
    const path = 'Loops 93bpm/Moon Loop 124.wav'
    const heardAt = (bpm: number, beats: number) => ({
      ...round,
      tempo: { value: { bpm, beats }, sure: 0.75 },
    })
    expect(tempo(path, seconds)).toBe(93)
    expect(madeSound(path, { seconds, heard: heardAt(124, 32) }).tempo?.value).toBe(124)
    expect(madeSound(path, { seconds, heard: heardAt(93, 24) }).tempo?.value).toBe(93)
  })
})

describe('a number joined to a word', () => {
  const tempo = (path: string, seconds: number, heard: Partial<HeardSound> = round) =>
    madeSound(path, { seconds, heard }).tempo

  it('counts the files of a folder, whose own tempo is believed', () => {
    for (const number of [60, 62, 73, 77, 86]) {
      const path = `Loops_118bpm/Hats/HATLOOP${number}.wav`
      const sound = madeSound(path, { seconds: secondsOf(8, 118), heard: round })
      expect(sound).toMatchObject({ tempo: { value: 118, from: 'name' }, beats: { value: 8 } })
    }
  })

  it('is no tempo where what was heard makes whole bars and it does not', () => {
    const heard = heardAt(118, 8, 0.65)
    expect(tempo('HATLOOP77.wav', secondsOf(8, 118), heard)).toMatchObject({
      value: 118,
      from: 'sound',
    })
    expect(tempo('HATLOOP77.wav', secondsOf(8, 118))).toBeNull()
    // Four beats at 60 are eight at 120, and only one of the two numbers was measured.
    expect(tempo('HATLOOP60.wav', 4, heardAt(120, 8, 0.65))?.value).toBe(120)
    // A file that says six at 90 comes before both.
    const facts = { tempo: 90 }
    expect(
      madeSound('HATLOOP60.wav', { seconds: 4, facts, heard: heardAt(120, 8, 0.75) }),
    ).toMatchObject({ tempo: { value: 90, from: 'file' } })
    // Ten beats are no bars.
    expect(tempo('HATLOOP100.wav', secondsOf(8, 100), heardAt(125, 10, 0.7))?.value).toBe(100)
  })

  it('says which it is where what was heard is the same beat at half or at double the speed', () => {
    const seconds = secondsOf(16, 126)
    for (const [bpm, beats] of [
      [252, 32],
      [63, 8],
    ]) {
      const found = tempo('xy_bass126_mellow.wav', seconds, heardAt(bpm, beats, 0.75))
      expect(found).toMatchObject({ value: 126, from: 'name', also: { value: bpm } })
    }
    expect(tempo('xy_bass72_mellow.wav', secondsOf(16, 72), heardAt(144, 32, 0.75))?.value).toBe(72)
    // Twelve beats at 90 last as long as sixteen at 120, and are not the same beat.
    expect(tempo('xy_bass90_mellow.wav', 8, heardAt(120, 16, 0.75))?.value).toBe(120)
    // The numbers of a folder begin low, and music seldom is as slow as that.
    expect(tempo('HATLOOP64.wav', secondsOf(4, 64), heardAt(128, 8, 0.75))?.value).toBe(128)
  })

  it('is one where the length is whole bars at it and nothing else says another', () => {
    expect(tempo('HATLOOP126.wav', secondsOf(16, 126))?.value).toBe(126)
    expect(tempo('xy_bass126_mellow.wav', secondsOf(16, 126))?.value).toBe(126)
  })

  it('is none for one bar of what is played once, which hits are cut to as well', () => {
    const [bar, two] = [secondsOf(4, 126), secondsOf(8, 126)]
    expect(tempo('Copper126.wav', bar, once)).toBeNull()
    expect(tempo('Copper126.wav', two, once)?.value).toBe(126)
    // What goes round or lies among loops is cut to one bar for that.
    expect(tempo('Copper126.wav', bar)?.value).toBe(126)
    expect(tempo('Copper Loops/xy_drm126_lantern.wav', bar, once)?.value).toBe(126)
    // Three letters more, and it is as sure as a number can be.
    expect(tempo('Copper126bpm.wav', bar, once)?.value).toBe(126)
  })

  it('is that of a model where it has letters on both sides, whatever the length', () => {
    for (const path of ['tine zq140b/slow/xy_tines_lantern_F#m.wav', 'zq140b chord loop.wav']) {
      expect(tempo(path, secondsOf(8, 140))).toBeNull()
    }
  })

  it('is none where it makes beats of the length and no bars', () => {
    // Eight beats at 123 are three at 46 and six at 92, to a fiftieth of a beat.
    for (const path of ['HATLOOP46.wav', 'HATLOOP92.wav']) {
      expect(tempo(path, secondsOf(8, 123))).toBeNull()
    }
    // One that stands alone is enough.
    expect(tempo('Warm Tines 92.wav', secondsOf(6, 92))?.value).toBe(92)
  })

  it('is the code of a pack before a number that stands alone', () => {
    const name = '73J_Slow_Vocal_100_Moon_Gm.wav'
    expect(tempo(name, secondsOf(16, 100))?.value).toBe(100)
    expect(tempo(name, secondsOf(16.5, 100))?.value).toBe(100)
  })
})

describe('a name of numbers alone', () => {
  it('has the tempo of its folder where its length is whole beats of that, and none of its own', () => {
    const tempo = (path: string, seconds: number) =>
      madeSound(path, { seconds, heard: round }).tempo?.value ?? null
    expect(tempo('Copper Grand/088-112.wav', secondsOf(16, 112))).toBeNull()
    expect(tempo('Tine Loops 120bpm/01-02.wav', secondsOf(8, 120))).toBe(120)
    expect(tempo('Tine Loops 120bpm/01-02.wav', secondsOf(8.4, 120))).toBeNull()
  })
})

describe('a tempo that was heard beside one that a name gives', () => {
  it('wins only when it was heard clearly, for a tail is likelier', () => {
    const heard = (sure: number) =>
      madeSound('Cuttings 105/paper_lantern_06_105.wav', {
        seconds: 5.05,
        heard: heardAt(95, 8, sure),
      }).tempo
    expect(heard(0.5)).toMatchObject({ value: 105, from: 'name', also: { value: 95 } })
    expect(heard(0.5)?.sure).toBeLessThan(0.8)
    const alone = (sure: number) =>
      madeSound('Loops/Moon Riff 98.wav', {
        seconds: secondsOf(16, 96),
        heard: heardAt(96, 16, sure),
      }).tempo
    expect(alone(0.5)?.value).toBe(98)
    expect(alone(0.75)).toMatchObject({ value: 96, from: 'sound', also: { value: 98 } })
  })

  it('makes it no less sure at half or at double the speed', () => {
    const sure = (heard: Partial<HeardSound>) =>
      madeSound('Moon Loop 96bpm.wav', { seconds: secondsOf(16, 96), heard }).tempo?.sure ?? 0
    expect(sure(heardAt(48, null, 0.7))).toBe(sure(round))
    expect(sure(heardAt(192, null, 0.7))).toBe(sure(round))
    expect(sure(heardAt(72, null, 0.7))).toBeLessThan(sure(round))
  })
})

describe('a tempo that nothing but the sound gives', () => {
  it('is as sure as it was heard', () => {
    expect(madeSound('xy.wav', { seconds: 8, heard: heardAt(120, 16, 0.55) }).tempo).toEqual({
      ...{ value: 120, from: 'sound', sure: 0.55 },
    })
  })

  it('has beats only where it makes bars', () => {
    const heard = heardAt(90, null, 0.7)
    expect(madeSound('xy.wav', { seconds: secondsOf(8, 90), heard }).beats?.value).toBe(8)
    expect(madeSound('xy.wav', { seconds: secondsOf(5, 90), heard }).beats).toBeNull()
  })
})

describe('a tempo that a person gives', () => {
  const said = { by: 'person', tempo: 100, changedMs: 0 } as const
  const told = { value: 100, from: 'person', sure: 1 }

  it('stands as it is, whatever the length and the beats they count make', () => {
    const tempo = (seconds: number, beats?: number) =>
      madeSound('xy.wav', {
        seconds,
        heard: round,
        corrections: [{ ...said, ...(beats && { beats }) }],
      }).tempo
    // Two and a half beats, which would be five at the double.
    expect(tempo(1.5)).toEqual(told)
    // Eight in five seconds would be at 96.
    expect(tempo(5, 8)).toEqual(told)
  })

  it('makes the beats, where a model counted others at another tempo', () => {
    const beats = (model: Partial<Correction>, tempo: number | null, seconds = 4) =>
      madeSound('xy.wav', {
        ...{ seconds, heard: round },
        corrections: [
          { by: 'model', ...model },
          { by: 'person', tempo },
        ],
      }).beats
    expect(beats({ beats: 8 }, 90)).toEqual({ value: 6, from: 'person', sure: 1 })
    expect(beats({ tempo: 120, beats: 8 }, 150)).toEqual({ value: 10, from: 'person', sure: 1 })
    // At 100 it holds no whole number of them, and what has no tempo has no beats.
    expect(beats({ beats: 8 }, 100)).toBeNull()
    expect(beats({ beats: 8 }, null)).toBeNull()
    // Who says the same tempo, or about the same, leaves the count as it is, also where a tail rings on.
    expect(beats({ beats: 8 }, 120)).toMatchObject({ value: 8, from: 'model' })
    expect(beats({ beats: 8 }, 118)).toMatchObject({ value: 8, from: 'model' })
    expect(beats({ tempo: 120, beats: 8 }, 120, 5)).toMatchObject({ value: 8, from: 'model' })
  })
})

describe('the tempo of what is played once', () => {
  const sung = (path: string, seconds: number, facts: FileFacts = {}) =>
    madeSound(path, { seconds, facts, heard: { ...once, onsetsSec: [0, 0.4, 1.1] } })

  it('is the one its name states with bpm, however long its tail is', () => {
    const phrase = sung('Moonlight Vocal 128bpm.wav', 16.3)
    expect(phrase).toMatchObject({
      loop: { value: false },
      tempo: { value: 128, from: 'name' },
      beats: null,
    })
    expect(phrase.tempo?.sure).toBeGreaterThanOrEqual(0.8)
    expect(sung('Kit 7 112bpm F/Moon Vocal.wav', 16.3).tempo?.value).toBe(112)
    expect(sung('Riser 128bpm.wav', 16.3).tempo?.value).toBe(128)
  })

  it('is the one its name gives without it where the length is whole bars', () => {
    expect(sung('Copper_Bells_107.wav', secondsOf(12, 107))).toMatchObject({
      loop: { value: false },
      tempo: { value: 107, from: 'name', sure: 0.8 },
      beats: null,
    })
    expect(sung('Copper_Bells_107.wav', secondsOf(12.05, 107)).tempo).toBeNull()
    expect(sung('Copper_Bells_107.wav', secondsOf(12.5, 107)).tempo).toBeNull()
    expect(sung('Copper_Bells_107.wav', secondsOf(13, 107)).tempo).toBeNull()
    expect(sung('Copper_Bells_107.wav', secondsOf(2, 107)).tempo).toBeNull()
    // Beside a key it is a tempo by what is written, and any count of beats will do.
    expect(sung('Copper_Bells_107_Gm.wav', secondsOf(7, 107)).tempo?.value).toBe(107)
    expect(sung('Copper_Bells_107_Gm.wav', secondsOf(2, 107)).tempo?.value).toBe(107)
  })

  it('is the one its name and its folder both give', () => {
    const path = 'Pads 104/Cuttings 104/copper_lantern_104.wav'
    expect(sung(path, secondsOf(9.5, 104)).tempo).toMatchObject({ value: 104, from: 'name' })
    // A running number is not another time in the folder, and a piano has 88 keys in both.
    expect(sung('Pads 104/copper_lantern_96.wav', secondsOf(9.5, 104)).tempo).toBeNull()
    expect(sung('Grand 88/Grand 88 C4.wav', 5).tempo).toBeNull()
  })

  it('is the one its folder states with bpm before a number of its own', () => {
    const { tempo } = sung('Phrases 110bpm/Moon Phrase 96 Gm.wav', secondsOf(5, 110))
    expect(tempo).toMatchObject({ value: 110, from: 'name' })
    expect(tempo?.sure).toBeGreaterThan(0.9)
  })

  it('is not told at the double, as that of a loop is', () => {
    expect(sung('Moonlight Vocal 110bpm.wav', secondsOf(2.5, 110)).tempo).not.toHaveProperty('also')
  })

  it('is none for a hit that is over within about a beat', () => {
    expect(sung('Kick 120bpm.wav', 0.5).tempo).toBeNull()
    expect(sung('Kick 120bpm.wav', 0.6).tempo).toBeNull()
    expect(sung('Vox Shot 120bpm.wav', 1.3).tempo?.value).toBe(120)
  })

  it('is no number alone by one note, which can be how hard that was played', () => {
    // The notes of a library are all of one length, and four seconds are two bars at 120.
    const note = (path: string, sure = 0.8, onsetsSec = [0]) =>
      madeSound(path, { seconds: 4, heard: { ...once, pitch: { value: 60, sure }, onsetsSec } })
        .tempo
    expect(note('Grand_060_120.wav')).toBeNull()
    // A pitch that is hardly heard is no note, and neither are two.
    expect(note('Grand_060_120.wav', 0.4)?.value).toBe(120)
    expect(note('Grand_060_120.wav', 0.8, [0, 1])?.value).toBe(120)
    expect(note('Grand_120_Gm.wav')?.value).toBe(120)
    expect(note('Grand_120bpm.wav')?.value).toBe(120)
    expect(sung('Grand_060_120.wav', 4).tempo?.value).toBe(120)
  })

  it('is none that only the file or the hearing gives', () => {
    const facts = { oneShot: true, tempo: 120, beats: 8 }
    expect(sung('Moonlight Vocal.wav', 4, facts).tempo).toBeNull()
    const heard = heardAt(120, 8, 0.9, once)
    expect(madeSound('Moonlight Vocal.wav', { seconds: 4, heard }).tempo).toBeNull()
  })
})
