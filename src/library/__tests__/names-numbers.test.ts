import { describe, expect, it } from 'vitest'
import { mergeNames, readName } from '../names'

const tempo = (path: string) => readName(path).tempo
/** The other numbers that could be a tempo, with no word of how sure each is. */
const numbers = (path: string) => readName(path).numbers.map(({ value }) => value)

describe('a number in a path', () => {
  it('that stands alone is kept for its length to bear out, with those of its folders', () => {
    expect(readName('xy_Warm_Tines_124_04.wav')).toMatchObject({
      tempo: null,
      numbers: [{ value: 124, sure: 0.5 }],
    })
    expect(numbers('Tines 96/Set 2 - 124/Warm Tines 88.wav')).toEqual([88, 124, 96])
    // A tempo that a folder states stays one beside the number that the name takes for it.
    expect(readName('Loops 118bpm/Hat Loop 86.wav')).toMatchObject({
      tempo: { value: 86 },
      numbers: [{ value: 118, sure: 0.87 }],
    })
  })

  it('that is joined to letters counts for less, and gives way to one that stands alone', () => {
    const sure = (path: string) => readName(path).numbers.map((each) => each.sure)
    expect(sure('HATLOOP86.wav')).toEqual([0.3])
    expect(sure('73J_Slow_Vocal.wav')).toEqual([0.3])
    expect(tempo('HATLOOP86.wav')).toBeNull()
    expect(tempo('73J_Slow_Vocal_100_Gm.wav')?.value).toBe(100)
    expect(tempo('HATLOOP_86.wav')?.value).toBe(86)
    // The letters of a key say that it is one.
    expect(tempo('SlowKeys100Gm.wav')?.value).toBe(100)
  })

  it('may be slow right before a key', () => {
    expect(tempo('xy_52_Gmin_Cedar.wav')?.value).toBe(52)
    expect(tempo('xy_Gmin_52.wav')).toBeNull()
    expect(numbers('xy_Gmin_52.wav')).toEqual([52])
    expect(tempo('xy_38_Gmin_Cedar.wav')).toBeNull()
    expect(numbers('xy_38_Gmin_Cedar.wav')).toEqual([])
    // Anywhere else one under sixty is for its length to bear out.
    expect(tempo('Hat Loop 60.wav')?.value).toBe(60)
    expect(tempo('Hat Loop 58.wav')).toBeNull()
    expect(numbers('Hat Loop 58.wav')).toEqual([58])
  })

  it('that stands in its folder too is what the files were sorted by', () => {
    expect(tempo('Pads 104/Copper Lantern 104.wav')).toEqual({ value: 104, sure: 0.9 })
    expect(tempo('Copper 104/Cuttings/Copper Lantern 104.wav')).toEqual({ value: 104, sure: 0.9 })
    expect(tempo('Copper 104bpm/Cuttings/Copper Lantern 104.wav')).toEqual({
      value: 104,
      sure: 0.9,
    })
    expect(tempo('Copper 104/Copper Lantern Loop 104.wav')).toEqual({ value: 104, sure: 0.9 })
    // What is called a tempo stays the one.
    expect(tempo('Copper 104/104 Lantern 92bpm.wav')).toEqual({ value: 92, sure: 0.95 })
    // A number joined to a word may count the files, and is seldom that of their folder then.
    expect(tempo('Copper 104/Lantern104.wav')).toEqual({ value: 104, sure: 0.8 })
    expect(tempo('Copper 104/Copper104.wav')).toBeNull()
    // A title that the files repeat has its number again, with the same word beside it.
    expect(tempo('99 Moons Breaks/99 Moons - Breaks (3).wav')?.sure).toBe(0.8)
    expect(tempo('Studio 88/Studio 88 Tail.wav')).toBeNull()
    expect(tempo('Kicks 45/Kick 45.wav')).toBeNull()
    expect(tempo('Grand 88/Grand Piano 88 C4.wav')).toBeNull()
    expect(tempo('Copper x104/Copper Lantern 104.wav')).toBeNull()
  })

  it('is not kept when it is a version, a size, a count or the note of a key', () => {
    for (const name of ['Part 96', 'Tines 96k', 'Tines 096', 'Tines A3 96']) {
      expect(numbers(`${name}.wav`)).toEqual([])
    }
    const lengths = ['bar', 'bars', 'ms', 'sec', 'secs', 'seconds', 'minute', 'minutes']
    for (const unit of [...lengths, 'bit', 'bits', 'db', 'hz', 'khz', 'rpm']) {
      expect(numbers(`Tines 96 ${unit}.wav`), unit).toEqual([])
    }
    expect(numbers('Kit 96/Tines 250.wav')).toEqual([])
    // By a note of an instrument it is the number of the set.
    expect(numbers('Flutes 96/Flute C4.wav')).toEqual([])
    expect(numbers('Flutes 96/Flute C.wav')).toEqual([96])
  })
})

describe('a number with letters on both sides', () => {
  it('is that of a model and no tempo, in a name and in a folder', () => {
    for (const path of [
      'zq120a Slow Tines.wav',
      'moon120x/Slow Tines.wav',
      'Tine zq120a Loop.wav',
    ]) {
      expect(readName(path)).toMatchObject({ tempo: null, numbers: [] })
    }
    // Nor where a folder has the number too.
    expect(readName('Copper 120/zq120a Slow Tines.wav').tempo).toBeNull()
  })

  it('is one where the letters are bpm or a key', () => {
    expect(tempo('Tines120bpm.wav')?.value).toBe(120)
    expect(tempo('Tines120Gm.wav')?.value).toBe(120)
    // The letter of a key alone leaves it to the length, or to a folder that has both.
    expect(numbers('LanternTines122E.wav')).toEqual([122])
    expect(numbers('LanternTines122Ab.wav')).toEqual([122])
    expect(numbers('LanternTines122BPMG#maj.wav')).toEqual([122])
    expect(tempo('Copper Kit (122bpm - E)/LanternTines122E.wav')?.value).toBe(122)
    // Behind two letters or three it is the capital of a model all the same, unless they are a word.
    expect(numbers('Copper ZQ120E 3.wav')).toEqual([])
    expect(numbers('Copper ZQX120E 3.wav')).toEqual([])
    expect(numbers('Pad120E.wav')).toEqual([120])
    expect(numbers('Tine120E.wav')).toEqual([120])
    // And no other letter is a key, nor is a small one.
    for (const name of ['Lantern120X', 'lantern120e', 'Pad120X', 'Pad120e']) {
      expect(numbers(`${name}.wav`), name).toEqual([])
    }
  })

  it('is any number where the letters are on one side alone', () => {
    expect(numbers('xy_vox96_lantern.wav')).toEqual([96])
    expect(numbers('xy_Lantern_96vox.wav')).toEqual([96])
  })
})

describe('a name that has no letters', () => {
  it('says no tempo, and leaves that of its folder to the length', () => {
    expect(readName('Copper Grand/088-112.wav')).toMatchObject({ tempo: null, numbers: [] })
    expect(readName('Tine Loops/120.wav')).toMatchObject({ tempo: null, numbers: [] })
    expect(readName('Tine Loops 120bpm/107.wav')).toMatchObject({ tempo: null })
    expect(numbers('Tine Loops 120bpm/107.wav')).toEqual([120])
    expect(numbers('Tines 120/96-107.wav')).toEqual([120])
    // Where the folder says it outright too: it is no more than a number of a folder.
    expect(readName('Tine Loops 120bpm/107.wav').numbers[0].sure).toBeLessThan(0.5)
  })

  it('has the number of a key of a set, in a folder of loops and in one with that number too', () => {
    for (const path of ['Tine Loops/96.wav', 'Tines 96/96.wav', 'Tine Loops 96/96.wav']) {
      expect(readName(path).bare, path).toBe('')
    }
  })

  it('is none where it has no numbers either', () => {
    expect(tempo('Tine Loops/96 BPM/-.wav')?.value).toBe(96)
  })
})

describe('a number after a word for a version', () => {
  it('is a tempo before a key, or before a letter with a sign, which is one as well', () => {
    expect(tempo('xy_Slow_Vocal_Set_96_Dbm.wav')?.value).toBe(96)
    expect(tempo('xy_Slow_Vocal_Set_96_Db.wav')?.value).toBe(96)
    expect(tempo('xy_Slow_Vocal_Set_96.wav')).toBeNull()
    expect(tempo('Slow Vocal Set 96 D.wav')).toBeNull()
    expect(tempo('Slow Tines Kit 90 Db4.wav')).toBeNull()
  })
})

describe('a word that a number belongs to', () => {
  it('says nothing without one', () => {
    for (const path of ['BPM Tools/Slow BPM Loop.wav', 'Slow BPM Tines.wav']) {
      expect(readName(path)).toMatchObject({ tempo: null, numbers: [] })
    }
    for (const path of ['V Tines.wav', 'Vel Tines.wav', 'Take Tines.wav']) {
      expect(readName(path)).toMatchObject({ velocity: null, take: null })
    }
  })

  it('keeps it, whatever key or folder speaks for a tempo', () => {
    for (const path of ['Slow Tines vel100_Em7.wav', 'Tines 100/Slow Tines vel100_Em7.wav']) {
      expect(readName(path)).toMatchObject({ velocity: { value: 100 }, tempo: null })
    }
  })

  it('leaves the number after a note to count the takes, and goes before it for how hard', () => {
    expect(readName('Cello A2 Long 3.wav').take?.value).toBe(3)
    expect(readName('Cello A2 100.wav').velocity?.value).toBe(100)
    expect(readName('Cello A2 ff 100.wav').velocity?.value).toBe(7)
  })
})

describe('the numbers of a sound that lies in two places', () => {
  it('are those of both paths', () => {
    const both = mergeNames([readName('xy_Warm_Tines_124_04.wav'), readName('Tines 96/07.wav')])
    expect(both.numbers.map(({ value }) => value)).toEqual([124, 96])
  })

  it('have the key of the kit that one of them lies in', () => {
    const [loose, inKit] = [readName('Loops/Vox 124.wav'), readName('Lantern_B_124/Vox.wav')]
    for (const both of [mergeNames([loose, inKit]), mergeNames([inKit, loose])]) {
      expect(both.kit).toEqual({ root: 11, mode: null })
    }
  })
})

describe('a letter beside a number that can be a tempo', () => {
  const note = (path: string) => readName(path).note?.value.pitchClass ?? null

  it('is a key, wherever the two stand in the name', () => {
    expect(readName('Vocals/xy_94_E_Slow_Second_Verse.wav')).toMatchObject({
      note: { value: { pitchClass: 4, midi: null } },
      tempo: { value: 94 },
    })
    expect(note('Vocals/xy_F_96_Slow_Second_Verse.wav')).toBe(5)
    expect(note('Vocals/xy_94_A_Slow_Second_Verse.wav')).toBe(9)
    expect(note('Vocals/xy_12_E_Slow_Second_Verse.wav')).toBeNull()
    expect(note('Vocals/Take 96 A Slow Second Verse.wav')).toBeNull()
    expect(note('Vocals/94 A Slow Second Verse.wav')).toBeNull()
    expect(note('Vocals/94 E Slow Second Verse.wav')).toBe(4)
    expect(note('Vocals/xy94_E_Slow_Second_Verse.wav')).toBeNull()
  })
})

describe('an "a" after "in"', () => {
  it('is the note before a tempo, and an article before a word', () => {
    for (const name of ['Tines in A 50 bpm', 'Tines In A 50 bpm', 'tines in a 50 bpm']) {
      expect(readName(`${name}.wav`).note?.value.pitchClass).toBe(9)
    }
    for (const name of ['Tines in a hall 50 bpm', 'Tines In A Hall 50 bpm']) {
      expect(readName(`${name}.wav`).note).toBeNull()
    }
  })
})

describe('a key beside the words of a singer', () => {
  it('is read beside an "I", but for the one that is a word of English with it', () => {
    const key = (name: string) => readName(`${name}.wav`).key?.value
    expect(key('xy_94_Ebm_i_wonder')).toEqual({ root: 3, mode: 'minor' })
    expect(key('xy_94_Abm_i_wonder')).toEqual({ root: 8, mode: 'minor' })
    expect(key('Midnight_Where_I_Cm')).toEqual({ root: 0, mode: 'minor' })
    expect(key('xy_94_Am_I_Late')).toBeUndefined()
    expect(key('Vocal I Am')).toBeUndefined()
  })
})

describe('letters that are no note', () => {
  it('are a code with a number, where no keyboard has such a key', () => {
    // B sharp and E sharp are written by nobody but in full.
    expect(readName('BS6_94_Slow_Second_Verse.wav').note).toBeNull()
    expect(readName('ES4_Slow_Second_Verse.wav').note).toBeNull()
    expect(readName('Grand_Fs2.wav').note?.value).toEqual({ pitchClass: 6, midi: 42 })
    expect(readName('Grand B#2.wav').note?.value).toEqual({ pitchClass: 0, midi: 48 })
  })
})

describe('a folder for all tempos between two', () => {
  const said = (path: string) => {
    const { tempo, numbers } = readName(path)
    return [tempo?.value ?? null, ...numbers.map(({ value }) => value)]
  }

  it('says no tempo, and leaves the length to bear out one of the two', () => {
    const folders = ['90-99 BPM', 'Drum Loops 90-99 BPM', 'Loops (90 to 99 BPM)', '90-99']
    for (const folder of [...folders, '90 - 99 BPM', '90\u201399 BPM']) {
      expect(said(`${folder}/Copper 3.wav`)).toEqual([null, 90, 99])
      expect(said(`${folder}/Copper 94.wav`)).toContain(94)
    }
  })

  it('is none where the two are one beat counted twice, or a number and a tempo', () => {
    expect(readName('Copper 70-140bpm.wav').tempo?.value).toBe(140)
    expect(readName('Copper-90-120-bpm.wav').tempo?.value).toBe(120)
    expect(readName('Copper Loop 99-90.wav').tempo?.value).toBe(99)
  })
})

describe('numbers that say how a file was recorded', () => {
  const said = (path: string) => {
    const { tempo, numbers } = readName(path)
    return [tempo?.value ?? null, ...numbers.map(({ value }) => value)]
  }

  it('are no tempo of a loop, and only the length can bear one out that could be one', () => {
    const formats = ['24-96', '16-96', '32-96', '24-48 Am', '24-44.1', '88.2']
    for (const format of formats) {
      expect(said(`Copper Loops/Copper ${format}.wav`)[0], format).toBeNull()
    }
    expect(said('Copper Loops/Copper 24-96.wav')).toEqual([null, 96])
    expect(said('Copper Loops/Copper 24-44.1.wav')).toEqual([null])
    expect(said('Copper Loops/Copper 24-96 128.wav')[0]).toBe(128)
    // Any other number before it counts the files, and bpm says what it is.
    expect(said('Copper Loops/Copper 12-96.wav')[0]).toBe(96)
    expect(said('Copper Loops/Copper 92.5.wav')[0]).toBe(92.5)
    expect(said('Copper Loops/Copper 24-96 bpm.wav')[0]).toBe(96)
  })

  it('are none either where they are a year', () => {
    expect(said("Copper Loops/Summer '98.wav")).toEqual([null])
    expect(said('Copper Loops/’98 Summer 124.wav')).toEqual([124])
    expect(said('Copper Loops/Summer 98.wav')).toEqual([98])
  })
})
