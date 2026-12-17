import { describe, expect, it } from 'vitest'
import { readName, readWords } from '../names'
import { type SoundFamily } from '../types'

const family = (path: string): SoundFamily | null => readName(path).family?.value ?? null
const round = (path: string): SoundFamily | null => readName(path).round.family?.value ?? null
const tags = (path: string): readonly string[] => readName(path).tags

describe('a top, which is what plays above the kick of a groove', () => {
  it.each([
    // At the end of a name, as those of the parts of a piece are, with a letter or its tempo after it.
    'Copper Loops/xy_96_Lantern_Top.wav',
    'Copper Loops/xy_96_Lantern_Top_A.wav',
    'Copper Loops/xy_Lantern_Top_96bpm.wav',
    'Copper Loops/xy_96_Lantern_Top_2.wav',
    // And beside a word for drums.
    'Copper Loops/Drum Top Lantern 96.wav',
    'Copper Loops/Top Drum Lantern 96.wav',
  ])('is one in %s', (path) => {
    expect(round(path)).toBe('beat')
    expect(readName(path).once.among).toEqual(['hat', 'cymbal', 'shaker', 'percussion'])
  })

  it('is a word as any other in a title', () => {
    expect(round('Copper Loops/Top Of The Lantern 96.wav')).toBeNull()
  })
})

describe('a drum that is played with the hands, among toms', () => {
  it.each([
    ['Copper Drums/Copper Toms/xy_perc_tom_bongo_05.wav', 'bongo'],
    ['Copper Drums/Toms/xy_tom_conga_02.wav', 'conga'],
    ['Copper Drums/Toms/xy_tabla_tom.wav', 'tabla'],
    ['Copper Drums/Toms/Djembe 3.wav', 'djembe'],
    ['Copper Drums/Toms/Tom Cajon 3.wav', 'cajon'],
    ['Copper Drums/Toms/Tom Darbuka 3.wav', 'darbuka'],
    ['Copper Drums/Toms/Low Tom Timbales 3.wav', 'timbale'],
    // In other spellings of theirs.
    ['Copper Drums/Toms/Jembe 3.wav', 'djembe'],
    ['Copper Drums/Toms/Tom Dumbek 3.wav', 'doumbek'],
  ])('is percussion in %s, and is found by its name', (path, tag) => {
    expect(family(path)).toBe('percussion')
    expect(tags(path)).toContain(tag)
  })

  it('leaves a tom one, whatever else it is called', () => {
    for (const name of ['xy_perc_tom_paper', 'xy_perc_tom', 'Tom Triangle 3']) {
      expect(family(`Copper Drums/Copper Toms/${name}.wav`)).toBe('tom')
    }
  })
})

describe('what a name says is not in a sound', () => {
  it.each([
    ['Copper Drums/xy_drm96_lantern_nokick.wav', 'no kick'],
    ['Copper Drums/xy_drm96_lantern_nopercussion.wav', 'no percussion'],
    ['Copper Drums/Drum Loop 96 minus kick.wav', 'no kick'],
    ['Copper Drums/Drum Loop 96 less snare.wav', 'no snare'],
    ['Copper Drums/Drum Loop 96 w-o hats.wav', 'no hats'],
    ['Copper Drums/Drum Loop 96 kickless.wav', 'no kick'],
    ['Copper Drums/Drum Loop 96 No 808.wav', 'no 808'],
    ['Copper Drums/xy_drm96_lantern_kickfree.wav', 'no kick'],
    ['Copper Drums/Kick-less Drum Loop 96.wav', 'no kick'],
    ['Copper Drums/Kick-free Drum Loop 96.wav', 'no kick'],
    // What plays above a kick has none, so the end of the word before it is a "no".
    ['Copper Tops/96bpm/xy_tops_96_lampno kick.wav', 'no kick'],
    ['Copper Tops/xy_tops_96_lampnoconga.wav', 'no conga'],
    ['Copper Drums/xy_topper_96_lampno kick.wav', 'no kick'],
    ['Copper Drums/xy_toppers_96_lampno kick.wav', 'no kick'],
  ])('is the word after it, or before: %s is a beat with "%s"', (path, tag) => {
    expect(round(path)).toBe('beat')
    expect(tags(path)).toContain(tag)
  })

  it.each([
    ['Copper Drums/Drum Loop 96 (without kick and snare).wav', 'kick', 'snare'],
    ['Copper Drums/Drum Loop 96 no kick or snare.wav', 'kick', 'snare'],
    ['Copper Drums/Drum Loop 96 minus kick & snare.wav', 'kick', 'snare'],
    ['Copper Drums/Drum Loop 96 no kick + snare.wav', 'kick', 'snare'],
    ['Copper Drums/96BPM/No_Hat___Clap/xy_96_Lantern_PercTops_.wav', 'hat', 'clap'],
  ])('is each of two that are joined: %s', (path, one, other) => {
    expect(round(path)).toBe('beat')
    expect(tags(path)).toEqual(expect.arrayContaining([`no ${one}`, `no ${other}`]))
    expect(tags(path)).not.toContain(other)
  })

  it('is no more than the first where the other is no drum, or has a word of its own', () => {
    expect(tags('Copper Drums/Drum Loop 96 no kick and slow.wav')).toContain('slow')
    const said = tags('Copper Drums/Drum Loop 96 no hats, no perc.wav')
    expect(said).toEqual(expect.arrayContaining(['no hats', 'no perc']))
    expect(tags('Copper Drums/Drum Loop 96 no kick, snare.wav')).toContain('snare')
  })

  it.each(['ohne', 'zonder', 'sans'])('is the same after "%s"', (without) => {
    const path = `Copper Drums/Kick ${without} Bass 3.wav`
    expect(family(path)).toBe('kick')
    expect(tags(path)).toContain('no bass')
  })

  it('is missing after "Oh Without" as well, where "Oh No" is what somebody sings', () => {
    expect(tags('Copper Loops/Oh Without Kick Loop 3.wav')).toContain('no kick')
  })

  it('leaves the instrument that is there', () => {
    expect(family('Copper Loops/Lantern Piano 96 minus drums.wav')).toBe('piano')
    expect(family('Copper Loops/Lantern Piano 96 nodrums.wav')).toBe('piano')
    // It is the loop here that has no kick, and nothing that has no loop.
    expect(readName('Copper Loops/Kick-less Loop 96.wav').loop?.value).toBe(true)
  })

  it.each<[path: string, family: SoundFamily]>([
    // These end or begin so and say nothing of the kind.
    ['Techno Kick 3.wav', 'kick'],
    ['Mono Snare 3.wav', 'snare'],
    ['Copper Tops/Piano Kick 3.wav', 'kick'],
    ['Copper/Volcano Conga 3.wav', 'percussion'],
    ['Copper/Noise 3.wav', 'noise'],
    ['Copper/Free Kick 3.wav', 'kick'],
    ['Copper/Kick Minus 3.wav', 'kick'],
    ['Copper Tops/Casino Kick Tops 3.wav', 'kick'],
    // Somebody says no here.
    ['Copper Loops/Oh No Vox 96.wav', 'voice'],
    ['Copper Loops/OhNo_Vocal_96_Am.wav', 'voice'],
    ['Copper Loops/Dime Que No Vocal 96bpm Am.wav', 'voice'],
    ['Copper Loops/Say_No_Vocals_96_Am.wav', 'voice'],
    ['Copper Loops/Ohh No Vocal 96.wav', 'voice'],
    ['Copper Loops/Hell No Vocal 96.wav', 'voice'],
    ['Copper Loops/No No Vocal 96.wav', 'voice'],
    ['Copper/Say Less Vocal 3.wav', 'voice'],
    ['Copper Tops/Oh No Kick Tops 3.wav', 'kick'],
    // A letter for each of two words, with nothing that joins them.
    ['Copper/W O Vocal 3.wav', 'voice'],
    // What plays above the kick has no kick, and may well have a hat.
    ['Copper Tops/96bpm/xy_tops_96_lampno hat.wav', 'hat'],
    // And a word that ends so is only a "no" among those, and one that does not is none there.
    ['Copper Drums/xy_96_lampno kick.wav', 'kick'],
    ['Copper Tops/xy_tops_96_lantern kick.wav', 'kick'],
  ])('is nothing in %s, which is the %s', (path, says) => {
    expect(family(path)).toBe(says)
  })

  it.each(['Techno', 'Latino', 'Casino', 'Volcano', 'Domino', 'Inferno', 'Piano'])(
    'is nothing in "%s", which ends so by itself',
    (word) => {
      expect(family(`Copper Tops/${word} Kick Tops 3.wav`)).toBe('kick')
      const joined = `Copper Drums/xy_tops_${word.toLowerCase()}kick_96.wav`
      expect(tags(joined)).not.toContain('no kick')
    },
  )

  it.each([
    ['Copper/Care-free Vocal 3.wav', 'no care'],
    ['Copper/Nowhere Vocal 3.wav', 'no where'],
    ['Copper/Breathless Vocal 3.wav', 'no breath'],
    ['Copper/Noiseless Pad 3.wav', 'no noise'],
    ['Copper/Novo Guitar 3.wav', 'no vo'],
    ['Copper Tops/xy_tops_96_lampnoise.wav', 'no ise'],
  ])('is nothing in %s, where the word is another', (path, tag) => {
    expect(tags(path)).not.toContain(tag)
  })

  it('is the word after it where one sign joins all the words of a name', () => {
    const path = 'Copper Drums/copper-hats-less-snare-96.wav'
    expect(family(path)).toBe('hat')
    expect(tags(path)).toContain('no snare')
    expect(tags(path)).not.toContain('no hats')
  })

  it('is nothing in a folder of kicks and tops of a style that ends so', () => {
    // One hit of the tops is one of what plays above the kick.
    const { once, round: going } = readName('Copper Pack/Techno Kicks & Tops/xy_04.wav')
    expect(once.among).toEqual(['kick', 'hat', 'cymbal', 'shaker', 'percussion'])
    expect(going.among).toEqual(['kick', 'beat'])
    // Each of them is told once.
    const hats = readName('Copper Pack/Hats & Tops/xy_04.wav').once.among
    expect(hats).toEqual(['hat', 'cymbal', 'shaker', 'percussion'])
  })

  it('is asked for in the same words', () => {
    for (const text of ['kickless drum loop', 'a drum loop minus kick', 'drum loop nokick']) {
      expect(readWords(text).families.map((each) => each.family)).toEqual(['beat'])
      expect(readWords(text).words).toEqual(['no kick'])
    }
    for (const rest of ['without kick and snare', 'no kick/snare', 'no kick:snare']) {
      expect(readWords(`drum loop, ${rest}`).words).toEqual(['no kick', 'no snare'])
    }
  })

  it.each([
    'that should not have any kick',
    'I do not want a kick in',
    'without that much kick',
    'with not so many kick',
    'without a lot of kick',
    'not really a kick',
    'not very much kick',
    'not quite as much kick',
    'that must not be the kick',
    'without an kick',
    'not too like a kick',
    'with no big kick',
    'without heavy kick',
    'with no loud kick',
    'without a hard kick',
    'with no busy kick',
    'without strong kick',
  ])('is asked for with small words between: a drum loop %s', (rest) => {
    const { families, words } = readWords(`a drum loop, ${rest}`)
    expect(families.map((each) => each.family)).toEqual(['beat'])
    expect(words).toContain('no kick')
  })

  it.each<[text: string, families: readonly SoundFamily[], without: readonly string[]]>([
    // After an "or" it is whatever is said, and not only a drum or an instrument.
    ['drum loop without kick or crackle', ['beat'], ['no kick', 'no crackle']],
    ['guitar loop without drums or reverb', ['guitar'], ['no drums', 'no reverb']],
    ['piano, no reverb or noise', ['piano'], ['no reverb', 'no noise']],
    ['no kick or fx, drum loop at 120', ['beat'], ['no kick', 'no fx']],
    ['drum loop without a kick or a snare', ['beat'], ['no kick', 'no snare']],
    ['drum loop without a kick and a snare', ['beat'], ['no kick', 'no snare']],
    ['drum loop without a kick, a snare or a hat', ['beat'], ['no kick', 'no snare', 'no hat']],
    ['drum loop with no kick or big snare', ['beat'], ['no kick', 'no snare']],
    ['drum loop with neither kick nor snare', ['beat'], ['no kick', 'no snare']],
    // After an "and" it is what the table knows as a sound.
    ['drum loop without kick and crackle', ['beat'], ['no kick', 'no crackle']],
    ['drum loop without kick and sub', ['beat'], ['no kick', 'no sub']],
    ['bass loop without drums and fx', ['bass'], ['no drums', 'no fx']],
    ['guitar loop without bass and drums', ['guitar'], ['no bass', 'no drums']],
    ['piano without reverb and noise', ['piano'], ['no reverb', 'no noise']],
    // A list that ends in one of them is refused from its first to its last.
    [
      'guitar loop without drums, bass, or vocals',
      ['guitar'],
      ['no drums', 'no bass', 'no vocals'],
    ],
    [
      'guitar loop without drums, bass and vocals',
      ['guitar'],
      ['no drums', 'no bass', 'no vocals'],
    ],
    ['tops, no kick, snare, clap or hat', ['beat'], ['no kick', 'no snare', 'no clap', 'no hat']],
  ])('is asked for more than once: %s', (text, families, without) => {
    const read = readWords(text)
    expect(read.families.map((each) => each.family)).toEqual(families)
    expect(read.words).toEqual(expect.arrayContaining([...without]))
  })

  it.each<[text: string, families: readonly SoundFamily[], words: readonly string[]]>([
    // Nothing comes after it that could be refused.
    ['a pad, less loud', ['pad'], ['no loud']],
    ['a slow choir, not too loud', ['choir'], ['slow', 'no loud']],
    ['a soft kick, not a hard one', ['kick'], ['soft', 'no hard']],
    ['a kick that is not loud enough', ['kick'], ['no loud', 'enough']],
    ['a kick, not too hard for the ears', ['kick'], ['no hard', 'ears']],
    ['piano, not loud, not harsh', ['piano'], ['no loud', 'no harsh']],
    ['piano, not loud not harsh', ['piano'], ['no loud', 'no harsh']],
    ['not too loud, piano', ['piano'], ['no loud']],
    ['a loop that is not busy, hats', ['hat'], ['no busy']],
    ['a pad, no loud not harsh', ['pad'], ['no loud', 'no harsh']],
    ['nothing without heavy, without loud', [], ['nothing', 'no heavy', 'no loud']],
    // It says how much of the thing there is to be, and not that there is to be none.
    ['a less busy hat loop', ['hat'], ['no busy']],
    ['a not too busy hat loop', ['hat'], ['no busy']],
    ['a not so heavy kick', ['kick'], ['no heavy']],
    ['a not very loud kick', ['kick'], ['no loud']],
    ['a not really hard kick', ['kick'], ['no hard']],
    ['a not quite strong kick', ['kick'], ['no strong']],
    // And here it is the thing, whatever that is.
    ['drum loop with no loud or busy hats', ['beat'], ['no loud', 'no hats']],
    ['drum loop with no loud nor busy hats', ['beat'], ['no loud', 'no hats']],
    ['drum loop with no big reverb', ['beat'], ['no reverb']],
    ['drum loop with no big_heavy-kick', ['beat'], ['no kick']],
    ['drum loop, not busy hats', ['beat'], ['no hats']],
    ['drum loop, not big heavy hats', ['beat'], ['no hats']],
    ['drum loop, no big room', ['beat'], ['no big room']],
    ['a loop with no busy hats', [], ['no hats']],
    ['drums with no heavy kick', [], ['no kick']],
    ['not a heavy kick, a snare', ['snare'], ['no kick']],
    // Where nothing else is asked for it is that thing all the same, and not much of it.
    ['not a big kick, a small one', ['kick'], ['no big', 'small']],
    ['no loud kick, a soft kick', ['kick', 'kick'], ['no loud', 'soft']],
    ['no loud vocals', ['voice'], ['no loud']],
    // These numbers are what a drum is called, and no other is.
    ['bass loop, not 808', ['bass'], ['no 808']],
    ['a beat without kick or 909', ['beat'], ['no kick', 'no 909']],
    ['snare no 3', ['snare'], ['3']],
  ])('can be of what a thing is like: %s', (text, families, words) => {
    const read = readWords(text)
    expect(read.families.map((each) => each.family)).toEqual(families)
    expect(read.words).toEqual(words)
  })

  it('says that a sound plays once where a loop is refused, and goes round where a hit is', () => {
    for (const text of ['a guitar, not a loop', 'guitar, no loops']) {
      expect(readWords(text)).toMatchObject({ loop: false, words: [] })
    }
    expect(readWords('a guitar that is not a one shot').loop).toBe(true)
    expect(readName('Copper/Lantern Pad 3 (no loop).wav').loop?.value).toBe(false)
    // Of a kind of loop it is only that kind that is refused.
    expect(readWords('guitar loop, no drum loops')).toMatchObject({
      loop: true,
      words: ['no drum loops'],
    })
  })

  it.each<[text: string, families: readonly SoundFamily[], words: readonly string[]]>([
    // What has a word of its own is there.
    ['a loop with no kick and a snare', ['snare'], ['no kick']],
    ['a loop with no kick or a shaker', ['shaker'], ['no kick']],
    // Nobody can tell which of the two these are, and "without" would have told it.
    ['no drums, bass and guitar', ['bass', 'guitar'], ['no drums', 'bass']],
    ['not drums, bass and guitar', ['bass', 'guitar'], ['no drums', 'bass']],
    ['no drums, bass', ['bass'], ['no drums']],
    ['no drums, guitar, bass', ['bass', 'guitar'], ['no drums', 'guitar']],
    ['no kick guitar or bass', ['bass', 'guitar'], ['no kick', 'guitar']],
    ['no drums, slow or dreamy', [], ['no drums', 'slow', 'dreamy']],
    ['no drums and ambient guitar', ['ambience', 'guitar'], ['no drums', 'ambient']],
    ['no kick or 3 snares', ['snare'], ['no kick', '3']],
    ['no kick or', [], ['no kick']],
  ])('ends where something else is asked for: %s', (text, families, words) => {
    const read = readWords(text)
    expect(read.families.map((each) => each.family).sort()).toEqual(families)
    expect(read.words).toEqual(words)
  })
})

describe('the two letters that a machine has for a drum', () => {
  it.each([
    // Large and alone they are read anywhere.
    ['Copper/OH25.wav', 'hat', 'open'],
    // Small, or beside other words, where a name or a folder tells of drums.
    ['Copper/808 oh 01.wav', 'hat', 'open'],
    ['Copper Drum Machine/tr oh.wav', 'hat', 'open'],
    ['Drums/909/909 ch 3.wav', 'hat', 'closed'],
    ['Drums/Kit A/Kit A cp 2.wav', 'clap', undefined],
    ['Drums/Kit A/Kit A Rs 2.wav', 'rim', undefined],
    ['Drums/Kit A/Kit A lt 2.wav', 'tom', 'low'],
    // And those that head the names of many packs, only there.
    ['Drums/Copper/LC25.wav', 'percussion', 'conga'],
    ['Drums/Copper/cl.wav', 'percussion', 'claves'],
    ['Copper Drum Machine/MA.wav', 'shaker', 'maraca'],
    ['Copper/909 ph 2.wav', 'hat', 'pedal'],
  ])('is one in %s', (path, drum, tag) => {
    expect(family(path)).toBe(drum)
    if (tag) expect(tags(path)).toContain(tag)
  })

  it.each([
    // No drums are named.
    'Copper/LC25.wav',
    'Copper/copper ch 3.wav',
    'Songs/oh.wav',
    // Something else stands behind them.
    'Drums/oh no.wav',
    'Copper/Lantern Drum Kit/ma lantern.wav',
  ])('is none in %s', (path) => {
    expect(family(path)).toBeNull()
  })

  it('says less than a word for something else', () => {
    expect(family('Drums/Vocal Shots/Vocal oh 2.wav')).toBe('voice')
    expect(family('Copper Drums/Bongos/Bongo ma 2.wav')).toBe('percussion')
  })
})

it('reads a snare in one letter less, and a brush as one where nothing else is named', () => {
  expect(family('Copper/snar 02.wav')).toBe('snare')
  expect(family('Copper/brush 1.wav')).toBe('snare')
  expect(family('Copper/Brush Hat 1.wav')).toBe('hat')
})
