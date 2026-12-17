import { describe, expect, it } from 'vitest'
import { type Correction, type FileFacts, type Heard, type HeardSound } from '../types'
import { madeSound } from './made-sounds'

/** How long `beats` last at a tempo. */
const secondsOf = (beats: number, bpm: number): number => (beats * 60) / bpm

const round = (sure: number): Heard<boolean> => ({ value: true, sure })
const once = (sure: number): Heard<boolean> => ({ value: false, sure })

describe('what a file says of going round, against everything else', () => {
  it('gives way where the name says loop, the beats are whole and it was heard going round', () => {
    // A file that says once, of eight beats.
    const loop = (path: string, loopHeard: Heard<boolean>, seconds = secondsOf(8, 126)) =>
      madeSound(path, { seconds, facts: { oneShot: true }, heard: { loop: loopHeard } }).loop
    expect(loop('xy_126_hat_loop_05.wav', round(0.9))).toMatchObject({
      value: true,
      from: 'name',
      also: { value: false, from: 'file' },
    })
    // Each of the three is needed.
    expect(loop('xy_126_hat_05.wav', round(0.9)).value).toBe(false)
    expect(loop('xy_126_hat_loop_05.wav', once(0.6)).value).toBe(false)
    expect(loop('xy_126_hat_loop_05.wav', round(0.9), 4.1).value).toBe(false)
  })

  it('gives way to those three also where the file or the sound has the tempo', () => {
    const making = { seconds: secondsOf(8, 126), heard: { loop: round(0.9) } }
    const facts = { oneShot: true }
    expect(madeSound('Hat Loop 05.wav', { ...making, facts }).loop.value).toBe(false)
    const filed = { ...facts, tempo: 126 }
    expect(madeSound('Hat Loop 05.wav', { ...making, facts: filed }).loop.value).toBe(true)
    const tempo = { value: { bpm: 126, beats: 8 }, sure: 0.7 }
    const heard = { ...making.heard, tempo }
    expect(madeSound('Hat Loop 05.wav', { ...making, facts, heard }).loop.value).toBe(true)
  })

  it('gives way to one stroke in a folder of hits', () => {
    // What a program writes into all that it saves: goes round, 120, and the beats that makes.
    const facts: FileFacts = { oneShot: false, tempo: 120, beats: 8 }
    const loop = (path: string, loopHeard: Heard<boolean>) =>
      madeSound(path, { seconds: 4, facts, heard: { loop: loopHeard } }).loop
    expect(loop('Drum Hits/Cedar Cymbal.wav', once(0.9)).value).toBe(false)
    expect(loop('Drum Hits/Cedar Cymbal.wav', round(0.9)).value).toBe(true)
    expect(loop('Drums/Cedar Cymbal.wav', once(0.7)).value).toBe(true)
    expect(loop('Drum Hits/Cedar Cymbal.wav', once(0.7)).value).toBe(false)
  })

  it('gives way to the sound where nobody filled the file in, as a root note shows', () => {
    // The 120, the beats of it and "goes round" are what programs write by themselves.
    const loop = (facts: FileFacts, loopHeard: Heard<boolean>) =>
      madeSound('041.wav', {
        ...{ seconds: 4, facts: { oneShot: false, tempo: 120, beats: 8, ...facts } },
        heard: { loop: loopHeard },
      }).loop
    expect(loop({}, once(0.8))).toMatchObject({ value: false, from: 'sound' })
    expect(loop({ rootNote: 60 }, once(0.8))).toMatchObject({ value: false, from: 'sound' })
    expect(loop({ rootNote: 50 }, once(0.8))).toMatchObject({ value: true, from: 'file' })
    expect(loop({ tempo: 90, beats: 6 }, once(0.8))).toMatchObject({ value: true, from: 'file' })
    expect(loop({}, round(0.8))).toMatchObject({ value: true, from: 'file' })
    // It is better than an end that was not clearly heard.
    expect(loop({}, once(0.7))).toMatchObject({ value: true, from: 'file' })
  })

  it('gives way to a name that says hit, where it is only a tempo that the length fits', () => {
    // Eight beats, at the tempo that programs write into what has none.
    const loop = (path: string, loopHeard: Heard<boolean>) =>
      madeSound(path, { seconds: 4, facts: { tempo: 120 }, heard: { loop: loopHeard } }).loop
    for (const path of ['Moon One Shot.wav', 'One Shots/Cedar Cymbal.wav', 'Guitar Hits/07.wav']) {
      expect(loop(path, once(0.6))).toMatchObject({ value: false, from: 'name' })
      expect(loop(path, once(0.6)).sure).toBeGreaterThan(0.7)
    }
    expect(loop('Guitars/07.wav', once(0.6))).toMatchObject({ value: true, from: 'file' })
    // "Hit" in a folder of loops can be a word of a title, and then the sound has to go round.
    expect(loop('Guitar Loops/Moon Hit.wav', round(0.6)).value).toBe(true)
    expect(loop('Guitar Loops/Moon Hit.wav', once(0.6)).value).toBe(false)
    // Out of a break it was cut.
    expect(loop('Breaks/Moon Hit.wav', round(0.6)).value).toBe(false)
  })

  it('does not make a loop of a line that was sung once, when nobody set its tempo', () => {
    const loop = (path: string, facts: FileFacts, loopHeard = once(0.7)) =>
      madeSound(path, { seconds: secondsOf(16, 100), facts, heard: { loop: loopHeard } }).loop
    const unset = { oneShot: false, tempo: 120, beats: 16 }
    expect(loop('Vocals/Male/xy_100_Slow_Second_Verse.wav', unset).value).toBe(false)
    expect(loop('Vocals/Male/xy_100_Slow_Second_Verse.wav', unset, round(0.6)).value).toBe(true)
    expect(loop('Vocal Loops/xy_100_Slow_Second_Verse.wav', unset).value).toBe(true)
    // The same of a horn, which repeats what it plays more often than a singer does.
    expect(loop('Horns/xy_100_Slow_Second_Verse.wav', unset).value).toBe(true)
    // Whoever wrote the tempo in knew what the file was.
    const set = { oneShot: false, tempo: 100, beats: 16 }
    expect(loop('Vocals/Male/Slow_Second_Verse.wav', set).value).toBe(true)
  })
})

describe('a length of whole bars', () => {
  const loop = (path: string, beats: number, loopHeard: Heard<boolean>) =>
    madeSound(path, { seconds: secondsOf(beats, 128), heard: { loop: loopHeard } }).loop

  it('makes no loop of what was sung once', () => {
    expect(loop('Vocals/Paper_Lantern_Gm_128bpm.wav', 16, once(0.6)).value).toBe(false)
    expect(loop('Vocals/Paper_Lantern_Gm_128bpm.wav', 16, round(0.6))).toMatchObject({
      ...{ value: true, from: 'name' },
    })
    expect(loop('Guitars/Paper_Lantern_Gm_128bpm.wav', 16, once(0.6)).value).toBe(true)
    expect(loop('Vocals/Paper_Lantern_Loop_Gm_128bpm.wav', 16, once(0.9)).value).toBe(true)
  })

  it('makes no loop of what was clearly heard to end', () => {
    // A crash and its tail are cut to two bars as well.
    expect(loop('Cedar Set Gm/Crash 128.wav', 8, once(0.9)).value).toBe(false)
    expect(loop('Cedar Set Gm/Copper Bells 128.wav', 8, once(0.8)).value).toBe(false)
    expect(loop('Cedar Set Gm/Copper Bells 128.wav', 8, once(0.7)).value).toBe(true)
    // And both bear out what was clearly heard to go round.
    expect(loop('Cedar Set Gm/Copper Bells 128.wav', 8, round(0.9))).toMatchObject({
      ...{ value: true, from: 'name' },
    })
  })

  it('makes one of a line with a key in its name, also where it was clearly heard to end', () => {
    // What is bowed or blown dies away before it comes round.
    expect(loop('Cedar_Lantern_Gm_128bpm.wav', 16, once(0.9))).toMatchObject({
      value: true,
      from: 'name',
      also: { value: false, from: 'sound' },
    })
    expect(loop('Cedar_Lantern_G_minor_128bpm.wav', 8, once(0.9)).value).toBe(true)
    expect(loop('Cedar_Lantern_G_128bpm.wav', 16, once(0.9)).value).toBe(true)
    // One chord may ring for a bar, and a note with its octave is one note.
    expect(loop('Cedar_Lantern_Gm_128bpm.wav', 4, once(0.9)).value).toBe(false)
    expect(loop('Cedar_Lantern_G_128bpm.wav', 4, once(0.9)).value).toBe(false)
    expect(loop('Cedar_Lantern_G3_128bpm.wav', 16, once(0.9)).value).toBe(false)
    // The key by a crash is the one of its kit, as a folder's is, and by a riser the one of its piece.
    expect(loop('Cedar_Set_Gm_128bpm_Crash.wav', 8, once(0.9)).value).toBe(false)
    expect(loop('Cedar_Conga_128bpm_G.wav', 8, once(0.9)).value).toBe(false)
    expect(loop('Cedar Set G Minor/Lantern_128bpm.wav', 16, once(0.9)).value).toBe(false)
    expect(loop('Cedar_Riser_Gm_128bpm.wav', 16, once(0.9)).value).toBe(false)
    expect(loop('Vocals/Cedar_Lantern_Gm_128bpm.wav', 16, once(0.9)).value).toBe(false)
  })

  it('makes one of what plays notes in a folder with a tempo and a key, as a kit has', () => {
    for (const kit of ['Cedar Kit 128 Gm', '128bpm_Cedar_G_minor', 'Cedar_G_128']) {
      expect(loop(`${kit}/Slow Chords.wav`, 16, once(0.9))).toMatchObject({ value: true })
      expect(loop(`${kit}/Lantern.wav`, 8, once(0.9)).value).toBe(true)
      // What is struck, sung or falls once is cut to bars there as well, and one chord rings for one.
      for (const name of ['Crash', 'Vox', 'Noise', 'Impact', 'Slow One Shot']) {
        expect(loop(`${kit}/${name}.wav`, 16, once(0.9)).value).toBe(false)
      }
      expect(loop(`${kit}/Slow Chords.wav`, 4, once(0.9)).value).toBe(false)
    }
    expect(loop('Cedar Set 128bpm/Slow Chords.wav', 16, once(0.9)).value).toBe(false)
  })

  it('makes one of a row of strokes on a drum, also where it was clearly heard to end', () => {
    const drum = (path: string, strokes: number, beats = 8) => {
      const seconds = secondsOf(beats, 128)
      const onsetsSec = Array.from({ length: strokes }, (_, i) => (i * seconds) / strokes)
      return madeSound(path, { seconds, heard: { loop: once(0.9), onsetsSec } }).loop.value
    }
    expect(drum('Cedar_Cowbell_128bpm.wav', 8)).toBe(true)
    // One bar is enough for a drum, also where it has the key of its kit.
    expect(drum('Cedar_Cowbell_128bpm_Gm.wav', 4, 4)).toBe(true)
    expect(drum('Cedar_Cowbell_128bpm.wav', 4, 3)).toBe(false)
    // A crash has one stroke, and a ride with its echo a few.
    expect(drum('Cedar_Crash_128bpm.wav', 1)).toBe(false)
    expect(drum('Cedar_Ride_128bpm_Gm.wav', 3)).toBe(false)
    expect(drum('Cedar_Riser_128bpm.wav', 8)).toBe(false)
    expect(drum('Cedar_Cowbell_One_Shot_128bpm.wav', 8)).toBe(false)
  })

  it('says nothing against a name that calls it a hit', () => {
    expect(loop('Moon One Shot 128bpm.wav', 8, once(0.6)).sure).toBeGreaterThan(0.95)
    // "Hit" in a folder of loops can be a word of a title, and then the sound has to go round.
    expect(loop('Guitar Loops/Guitar Hit 128.wav', 8, once(0.7)).value).toBe(false)
    expect(loop('Guitar Loops/Guitar Hit 128.wav', 8, round(0.7)).value).toBe(true)
  })

  it('is a doubt about what is said to be played once, at the tempo in its name or in the file', () => {
    const doubts = (path: string, facts: FileFacts = {}, corrections: Correction[] = []) =>
      madeSound(path, { seconds: secondsOf(16, 100), facts, corrections }).doubts
    expect(doubts('Moon One Shot 100bpm.wav')).toEqual([
      expect.stringMatching(/at the 100 BPM in its name it is 4 bars long/),
    ])
    expect(doubts('Moon One Shot.wav', { tempo: 100 })).toEqual([
      expect.stringMatching(/at the 100 BPM in the file it is 4 bars long/),
    ])
    // Whoever says what its tempo is has heard it, and neither of the two says it.
    for (const by of ['person', 'model'] as const) {
      expect(doubts('Moon One Shot.wav', {}, [{ by, tempo: 100 }])).toEqual([])
    }
  })

  it('makes a loop of a beat that is named for a laser, and not of a laser', () => {
    const laser = (path: string, loopHeard: Heard<boolean>) =>
      madeSound(path, {
        ...{ seconds: secondsOf(8, 100), facts: { tempo: 100 }, heard: { loop: loopHeard } },
      }).loop
    // In a folder of drums it is a beat that goes round, and an effect that does not.
    expect(laser('Drums/Laser 3.wav', round(0.6))).toMatchObject({ value: true, from: 'file' })
    expect(laser('Drums/Laser Loop 3.wav', once(0.6))).toMatchObject({ value: true, from: 'file' })
    expect(laser('Drums/Laser 3.wav', once(0.6)).value).toBe(false)
  })
})

describe('a note of an instrument, held by a loop in its file', () => {
  const held = { loop: { startFrame: 1000, endFrame: 40_000 } }
  const note = (path: string, facts: FileFacts, pitch: number, sure = 0.8) =>
    madeSound(path, {
      seconds: 3.1,
      facts,
      heard: {
        pitch: { value: pitch, sure },
        loop: round(0.75),
        tempo: { value: { bpm: 91, beats: null }, sure: 0.6 },
      },
    })

  it('is a note that is played once, for all that it goes round', () => {
    expect(note('Flutes/Flute D5.wav', held, 74)).toMatchObject({
      loop: { value: false, from: 'name' },
      note: { value: 74, from: 'name' },
      tempo: null,
      beats: null,
    })
    // Whatever octave the name counts, and whether or not it says the note.
    expect(note('Flutes/Flute D5.wav', held, 86.2).loop.value).toBe(false)
    expect(note('Flutes/07.wav', { ...held, rootNote: 67 }, 67).loop).toMatchObject({
      value: false,
      from: 'file',
    })
    // A folder of loops far above says little of it.
    expect(note('Loops/Moon Pack/Cedar/Winds/Soft/Flute D5.wav', held, 74).loop.value).toBe(false)
    // Programs write a tempo of 120 into a note as well, and its length is no bars at that.
    expect(note('Flutes/07.wav', { ...held, rootNote: 67, tempo: 120 }, 67)).toMatchObject({
      loop: { value: false },
      tempo: null,
    })
  })

  it('is a loop where the note heard is another, or a tempo is written, or the name says loop', () => {
    expect(note('Flutes/Flute D5.wav', held, 77).loop.value).toBe(true)
    expect(note('Flutes/Flute D5 100bpm.wav', held, 74).loop.value).toBe(true)
    expect(note('Flutes/Flute Loop D5.wav', held, 74).loop.value).toBe(true)
    expect(note('Flutes/Flute D5.wav', held, 74, 0.4).loop.value).toBe(true)
    expect(note('Flutes/07.wav', { rootNote: 67, tempo: 77.42, beats: 4 }, 67).loop.value).toBe(
      true,
    )
    // A letter alone on what goes round is its key.
    expect(note('Flutes/Riff D.wav', {}, 74).loop.value).toBe(true)
    // Nobody chose the 60 that programs write, unless the sound has it.
    expect(note('Flutes/07.wav', { rootNote: 60 }, 67).loop.value).toBe(true)
    expect(note('Flutes/07.wav', { rootNote: 60 }, 60).loop.value).toBe(false)
  })

  it('is one where the file and the name both write it with its octave, whatever was heard', () => {
    const written = (path: string, rootNote: number, sure = 0.4) =>
      note(path, { ...held, rootNote }, 74, sure).loop
    expect(written('Flutes/Flute D5.wav', 74)).toMatchObject({ value: false, from: 'file' })
    // The octave is counted in two ways.
    expect(written('Flutes/Flute D4.wav', 74).value).toBe(false)
    expect(written('Flutes/Flute E5.wav', 76, 0.8).value).toBe(false)
    expect(written('Flutes/Flute E5.wav', 74).value).toBe(true)
    // A letter alone can be a key.
    expect(written('Flutes/Riff D.wav', 74).value).toBe(true)
    expect(written('Flutes/Flute Loop D5.wav', 74).value).toBe(true)
  })

  it('is one beside a number that would make bars, which can be how hard it was played', () => {
    // The notes of a library are often cut to one length, and four seconds are two bars at 120.
    const sample = (onsetsSec: readonly number[], facts: FileFacts = {}) =>
      madeSound('Flutes/xy_067_120.wav', {
        seconds: 4,
        facts,
        heard: { pitch: { value: 67, sure: 0.8 }, loop: round(0.75), onsetsSec },
      })
    expect(sample([0], { ...held, rootNote: 67 })).toMatchObject({
      loop: { value: false },
      tempo: null,
      beats: null,
    })
    expect(sample([0])).toMatchObject({ tempo: null, beats: null })
    // One note that is struck in time is a loop.
    for (const facts of [{}, { ...held, rootNote: 67 }]) {
      expect(sample([0, 1, 2, 3], facts)).toMatchObject({
        loop: { value: true },
        tempo: { value: 120 },
        beats: { value: 8 },
      })
    }
  })
})

describe('one stroke that is named for a drum and for a break', () => {
  const cut = (path: string, heard: Partial<HeardSound> = {}, seconds = 2) =>
    madeSound(path, { seconds, heard: { loop: once(0.9), onsetsSec: [0], ...heard } })

  it('was cut out of the break, however long it rings', () => {
    for (const path of ['Break 3 Snare.wav', 'Breaks/Break 3 Snare.wav', 'Breaks/Snare 3.wav']) {
      expect(cut(path)).toMatchObject({
        loop: { value: false, from: 'sound' },
        family: { value: 'snare', from: 'name' },
      })
    }
    // Also where its tail was cut to four beats at the tempo of the break.
    expect(cut('Break 96 Snare.wav', {}, secondsOf(4, 96)).loop.value).toBe(false)
  })

  it('is the break where it has more strokes or goes round, or where its name says loop', () => {
    expect(cut('Break 3 Snare.wav', { onsetsSec: [0, 0.5] })).toMatchObject({
      loop: { value: true, from: 'name' },
      family: { value: 'beat' },
    })
    expect(cut('Break 3 Snare.wav', { loop: round(0.6) })).toMatchObject({
      loop: { value: true, from: 'name' },
      family: { value: 'beat' },
    })
    expect(cut('Break 3 Snare Loop.wav').loop.value).toBe(true)
  })

  it('is nothing else that a folder of loops holds', () => {
    expect(cut('Dusty Drums/Loops/03.wav').loop).toMatchObject({ value: true, from: 'name' })
    expect(cut('Loops/Slow Chords 3.wav').loop).toMatchObject({ value: true, from: 'name' })
  })
})

describe('a single drum in a folder of loops', () => {
  const loop = (path: string, strokes: number, seconds = 4, loopHeard = once(0.9)) => {
    const onsetsSec = Array.from({ length: strokes }, (_, i) => (i * seconds) / strokes)
    return madeSound(path, { seconds, heard: { loop: loopHeard, onsetsSec } }).loop
  }

  it('goes round where it has a row of strokes, however clearly the last was heard to end', () => {
    expect(loop('Percussion Loops/Cedar Cowbell 3.wav', 8)).toMatchObject({
      value: true,
      from: 'name',
      also: { value: false, from: 'sound' },
    })
    expect(loop('Percussion Loops/Cedar Cowbell 3.wav', 4).value).toBe(true)
    expect(loop('Percussion Loops/Cedar/Cowbell 3.wav', 8).value).toBe(true)
    // A folder far above holds all kinds of things.
    expect(loop('Loops/Moon Pack/Cedar/Percussion/Cowbell 3.wav', 8).value).toBe(false)
    expect(loop('Loops/Moon Pack/Cedar/Kits/Flutes/Flute 3.wav', 8).value).toBe(false)
    // No folder says loops here, and here the name says what it is.
    expect(loop('Percussion/Cedar Cowbell 3.wav', 8).value).toBe(false)
    expect(loop('Percussion Loops/Cedar Cowbell One Shot 3.wav', 8).value).toBe(false)
  })

  it('is one of the drums they were made of where it has a stroke or two, or is over at once', () => {
    expect(loop('Percussion Loops/Cedar Cowbell 3.wav', 3).value).toBe(false)
    expect(loop('Percussion Loops/Cedar Cowbell 3.wav', 4, 0.9).value).toBe(false)
    // It goes round where that was heard.
    expect(loop('Percussion Loops/Cedar Cowbell 3.wav', 3, 4, round(0.6)).value).toBe(true)
  })

  it('goes round where it has a tempo and one, two, four or eight whole beats of it', () => {
    // One layer of a groove is cut to its length, also where it is a single stroke.
    for (const path of [
      'Copper Percussion/loops (dry)/shekere/xy_copper-perc_shekere5_07_126.wav',
      'COPPER_LOOPS/COPPER_DRUM_LAYERS/CP3_126_Layer_Rim_Lantern.wav',
      'Copper Drums/drum loops/xy_126_lantern_cym.wav',
      'Copper Drums/drum loops/126 BPM/Lantern Clap.wav',
    ]) {
      for (const beats of [4, 8]) {
        const found = loop(path, 1, secondsOf(beats, 126), once(0.95))
        expect(found, path).toMatchObject({ value: true, from: 'name' })
      }
    }
    const own = 'Copper Loops/xy_126_lantern_clap.wav'
    for (const beats of [1, 2]) expect(loop(own, 1, secondsOf(beats, 126)).value).toBe(true)
    for (const beats of [1.3, 3, 5, 7.5]) {
      expect(loop(own, 1, secondsOf(beats, 126)).value).toBe(false)
    }
    // So is what else is played in it, and what has no stroke at all, as a wash of noise has none.
    expect(loop('Copper Loops/xy_126_lantern_bass.wav', 1, secondsOf(1, 126)).value).toBe(true)
    expect(loop(own, 0, secondsOf(8, 126), once(0.95)).value).toBe(true)
  })

  it('does so by the tempo of its file, where its name has none', () => {
    const filed = (facts: FileFacts) =>
      madeSound('Copper Loops/xy_lantern_clap.wav', {
        ...{ seconds: secondsOf(4, 126), facts, heard: { loop: once(0.95) } },
      }).loop
    expect(filed({ tempo: 126 })).toMatchObject({ value: true, from: 'name' })
    expect(filed({ tempo: 100 }).value).toBe(false)
    expect(filed({}).value).toBe(false)
  })

  it('does not where a word calls it a hit, or no folder is of loops, or nothing tells a tempo', () => {
    const bar = secondsOf(4, 126)
    for (const path of [
      'Copper Loops/xy_126_clap_one_shot.wav',
      'Copper Loops/One Shots/xy_126_clap.wav',
      'Copper Loops/xy_126_lantern_hit.wav',
      'Copper Claps/xy_126_clap.wav',
      'Copper Loops/xy_clap.wav',
      // This was cut out of the break.
      'Copper Breaks/Break 126 Snare.wav',
      // Far above them lie all kinds of things.
      'Loops/Copper Pack/Kits/Paper/126_lantern_Am/xy_126_lantern_impact.wav',
    ]) {
      expect(loop(path, 1, bar, once(0.95)).value, path).toBe(false)
    }
    // One stroke that rings for four bars is a crash and its tail, and two of them are a layer.
    const crash = 'Copper Loops/Crash Tail 126.wav'
    expect(loop(crash, 1, secondsOf(16, 126), once(0.95)).value).toBe(false)
    expect(loop(crash, 2, secondsOf(16, 126), once(0.95)).value).toBe(true)
    expect(loop(crash, 1, secondsOf(8, 126), once(0.95)).value).toBe(true)
  })
})

describe('what leads from one part of a piece to the next', () => {
  const loop = (path: string, facts: FileFacts = {}) =>
    madeSound(path, { seconds: 8, facts, heard: { loop: round(0.75) } }).loop

  it('has an end, so that it was only heard to go round is not enough', () => {
    for (const name of ['Copper Riser 3', 'Sweep Down 25', 'Copper Whoosh', 'Slow Impact']) {
      expect(loop(`Tin Transitions/${name}.wav`)).toMatchObject({ value: false, from: 'sound' })
    }
    // An engine or rain can go on.
    expect(loop('Tin Scenes/Copper Engine.wav').value).toBe(true)
    expect(loop('Tin Scenes/Copper Rain.wav').value).toBe(true)
  })

  it('goes round where its name, its folder or its file says so, and as surely as anything', () => {
    for (const path of ['Copper %s Loop.wav', 'Tin Loops/Copper %s.wav']) {
      const sure = loop(path.replace('%s', 'Engine')).sure
      expect(loop(path.replace('%s', 'Riser'))).toMatchObject({ value: true, from: 'name', sure })
    }
    const filed = { oneShot: false, tempo: 120, beats: 16 }
    expect(loop('Copper Riser.wav', filed)).toEqual(loop('Copper Engine.wav', filed))
    expect(loop('Copper Riser.wav', filed).value).toBe(true)
  })

  it('ends where that was heard, for all that a folder far above it is one of loops', () => {
    const ended = (path: string, seconds = 6.5) =>
      madeSound(path, { seconds, heard: { loop: once(0.75) } }).loop
    for (const name of [
      'xy_risers/xy_riser_lantern',
      'xy_impacts/xy_impact_copper',
      'fx/xy_boom',
    ]) {
      const path = `Loops/Copper Pack/${name}.wav`
      expect(ended(path), path).toMatchObject({ value: false, from: 'sound' })
      // Where it was heard to go round the folder is believed.
      expect(loop(path), path).toMatchObject({ value: true, from: 'name' })
    }
    expect(ended('Loop/Copper Samples/xy_riser_lantern.wav').value).toBe(false)
    // Whole beats bear that folder out, and the one that it lies in speaks of this very sound.
    const riser = 'Loops/Copper Pack/fx/xy_125_riser_lantern.wav'
    expect(ended(riser, secondsOf(16, 125)).value).toBe(true)
    expect(ended('Copper Loops/xy_riser_lantern.wav').value).toBe(true)
    // Of what is no move, such a folder is believed as before.
    expect(ended('Loops/Copper Pack/Textures/xy_lantern.wav').value).toBe(true)
  })
})

describe('a word for a hit or for a loop that stands in a title', () => {
  it('gives way to whole beats that go round, where it is "hit"', () => {
    const hit = (path: string, loop: Heard<boolean>, seconds = secondsOf(16, 100)) =>
      madeSound(path, { seconds, heard: { loop, onsetsSec: [0, 2, 4, 6] } }).loop.value
    const path = 'Paper Hit (100bpm)/Snare_Walk_100.wav'
    expect(hit(path, round(0.95))).toBe(true)
    expect(hit('Snare Hit 100.wav', round(0.95))).toBe(true)
    // Hits are cut to whole beats too, and then they are heard to end.
    expect(hit(path, once(0.7))).toBe(false)
    expect(hit(path, round(0.95), 9.9)).toBe(false)
    expect(hit('Paper Hit/Snare_Walk.wav', round(0.95))).toBe(false)
    // Whoever writes "one shot" means it.
    expect(hit('One Shots/Snare_Walk_100.wav', round(0.95))).toBe(false)
  })

  it('gives way to them where it is "shot", and not where a folder is one of shots', () => {
    const shot = (path: string, loop: Heard<boolean>) =>
      madeSound(path, { seconds: secondsOf(16, 100), heard: { loop } }).loop.value
    expect(shot('Long Shot Guitar 100.wav', round(0.95))).toBe(true)
    expect(shot('Guitar Shot 100.wav', once(0.7))).toBe(false)
    // One that was heard to end is as sure to be one by its name as any other.
    const heard = { loop: once(0.6) }
    const { loop } = madeSound('Guitar Shot 100.wav', { seconds: secondsOf(16, 100), heard })
    expect(loop.sure).toBeGreaterThan(0.7)
    expect(shot('Guitar Shots/Copper 100.wav', round(0.95))).toBe(false)
  })

  it('gives way to the sound, where it is "break" and the name has no drums', () => {
    const played = (path: string, loop: Heard<boolean>) =>
      madeSound(path, { seconds: 3.1, heard: { loop, onsetsSec: [0, 1, 2] } }).loop.value
    for (const path of ['Break Station/Basses/Reese Low.wav', 'Whoosh_Sand_Break.wav']) {
      expect(played(path, once(0.7)), path).toBe(false)
      expect(played(path, round(0.7)), path).toBe(true)
    }
    // A break is played on drums, and a folder of loops can hold anything.
    expect(played('Break Station/Beats/Night 3.wav', once(0.7))).toBe(true)
    expect(played('Loops/Basses/Reese Low.wav', once(0.7))).toBe(true)
  })
})

describe('what is over within half a second', () => {
  const loop = (path: string, seconds: number, heard = round(0.8)) =>
    madeSound(path, { seconds, heard: { loop: heard } }).loop

  it('is no loop for how it sounds, nor for a folder of breaks', () => {
    expect(loop('041.wav', 0.3)).toMatchObject({ value: false, from: 'sound' })
    expect(loop('Breaks/Dusty 03.wav', 0.3).value).toBe(false)
    expect(loop('Loops/Dusty 03.wav', 0.3).value).toBe(false)
    expect(loop('041.wav', 0.6).value).toBe(true)
    expect(loop('Loops/Dusty 03.wav', 0.6).value).toBe(true)
    // Two strokes make no difference.
    const heard = { loop: round(0.8), onsetsSec: [0, 0.2] }
    expect(madeSound('Loops/Dusty 03.wav', { seconds: 0.45, heard }).loop.value).toBe(false)
  })

  it('is one when its own name calls it a loop', () => {
    expect(loop('Saw Loop.wav', 0.3).value).toBe(true)
  })
})
