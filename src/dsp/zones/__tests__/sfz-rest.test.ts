// What a zone map holds of an SFZ file whose regions wait for something: a key
// switch, a pedal, a wheel, a channel. The files are written the way makers of
// such instruments write them, and each is asked what a struck key plays on the
// instrument as it stands after loading.

import { describe, expect, it } from 'vitest'

import { parseSfz } from '../sfz'
import { type ZoneMap } from '../zone-map'

/** The recordings a key plays at a velocity. */
function struck({ zones }: ZoneMap, key: number, velocity = 100): string[] {
  return zones
    .filter(
      (zone) =>
        (zone.loKey ?? zone.rootKey) <= key &&
        (zone.hiKey ?? zone.rootKey) >= key &&
        (zone.loVel ?? 0) <= velocity &&
        (zone.hiVel ?? 127) >= velocity,
    )
    .map((zone) => zone.sample)
}

/** The gain of each recording of a map, in dB. */
const gains = ({ zones }: ZoneMap): Record<string, number> =>
  Object.fromEntries(zones.map((zone) => [zone.sample, zone.gainDb ?? 0]))

const decibels = (share: number): number => 20 * Math.log10(share)

describe('articulations on key switches', () => {
  const WAYS = ['sustain', 'staccato', 'pizzicato', 'tremolo']

  /** A string section: a soft and a loud recording of two notes, in each of four ways of playing. */
  const section = (global: string, switches: readonly string[]): string =>
    [
      '// Strings. The lowest keys choose the way of playing.',
      '#define $LOW c3',
      '<control>',
      'default_path=../Samples/Strings/',
      '<global>',
      `sw_lokey=c0 sw_hikey=g0 ${global}`,
      'ampeg_release=0.4',
      ...WAYS.flatMap((way, i) => [
        `<master> ${switches[i]} sw_label=${way}`,
        '<group> lovel=0 hivel=79',
        `<region> sample=${way}_p_c3.wav lokey=g2 hikey=f#3 pitch_keycenter=$LOW`,
        `<region> sample=${way}_p_c4.wav lokey=g3 hikey=g4 pitch_keycenter=c4`,
        '<group> lovel=80 hivel=127',
        `<region> sample=${way}_f_c3.wav lokey=g2 hikey=f#3 pitch_keycenter=$LOW`,
        `<region> sample=${way}_f_c4.wav lokey=g3 hikey=g4 pitch_keycenter=c4`,
      ]),
    ].join('\n')
  const ONE_KEY = ['sw_last=c0', 'sw_last=c#0', 'sw_last=d0', 'sw_last=d#0']

  /** That one recording sounds on every key and velocity, and that it is of this way of playing. */
  const playsOnly = (map: ZoneMap, way: string) => {
    expect(map.zones).toHaveLength(4)
    for (let key = 43; key <= 67; key += 1) {
      for (const velocity of [1, 79, 80, 127]) {
        const note = key < 55 ? 'c3' : 'c4'
        const name = `${way}_${velocity < 80 ? 'p' : 'f'}_${note}.wav`
        expect(struck(map, key, velocity)).toEqual([`../Samples/Strings/${name}`])
      }
    }
  }

  it('reads the one the file starts on', () => {
    const { map, unsupported, warnings } = parseSfz(section('sw_default=d0', ONE_KEY))
    playsOnly(map, 'pizzicato')
    expect(warnings).toHaveLength(1)
    expect(warnings[0]).toMatch(
      /^Of 4 articulations .*"pizzicato".* Left out: "sustain", "staccato", "tremolo"\.$/,
    )
    expect(unsupported).toEqual([])
  })

  it('reads the first where the file starts on none', () => {
    const { map, unsupported, warnings } = parseSfz(section('', ONE_KEY))
    playsOnly(map, 'sustain')
    expect(warnings).toEqual([
      'Of 4 articulations on key switches the first, "sustain", is read. Left out: "staccato", "pizzicato", "tremolo".',
    ])
    expect(unsupported).toEqual([])
  })

  it('reads the one whose range of switches the file starts in', () => {
    const ranges = [
      'sw_lolast=c0 sw_hilast=c#0',
      'sw_lolast=d0 sw_hilast=d#0',
      'sw_lolast=e0 sw_hilast=f0',
      'sw_lolast=f#0 sw_hilast=g0',
    ]
    const { map, unsupported, warnings } = parseSfz(section('sw_default=d#0', ranges))
    playsOnly(map, 'staccato')
    expect(warnings).toHaveLength(1)
    expect(unsupported).toEqual([])
    playsOnly(parseSfz(section('', ranges)).map, 'sustain')
    // With one end written, the first goes down to the lowest key and the last up to the highest.
    const open = ['sw_hilast=c#0', ...ranges.slice(1, 3), 'sw_lolast=f#0']
    playsOnly(parseSfz(section('sw_default=c-1', open)).map, 'sustain')
    playsOnly(parseSfz(section('sw_default=g9', open)).map, 'tremolo')
  })

  it('takes the last default written, at whatever level, and moves it with the keys', () => {
    const late = `${section('sw_default=c0', ONE_KEY)}\n<group> sw_default=d#0`
    playsOnly(parseSfz(late).map, 'tremolo')
    // An octave up, the switches too.
    const moved = parseSfz(
      section('sw_default=d0', ONE_KEY).replace('<control>', '<control> octave_offset=1'),
    ).map
    expect(struck(moved, 60, 127)).toEqual(['../Samples/Strings/pizzicato_f_c3.wav'])
    expect(moved.zones).toHaveLength(4)
  })

  it('keeps what is on no switch, and passes over a first one that plays nothing', () => {
    const { map, warnings } = parseSfz(`
      <global> sw_lokey=23 sw_hikey=26
      <master> sw_last=23 sw_label=nothing
      <region> sample=off.wav key=60 end=-1
      <master> sw_last=24 sw_label=noises trigger=release
      <region> sample=let_go.wav key=60
      <master> sw_last=25 sw_label=bow
      <region> sample=bow.wav key=60
      <master> sw_last=26 sw_label=pluck
      <region> sample=pluck.wav key=60
      <master>
      <region> sample=body.wav key=60
    `)
    expect(struck(map, 60)).toEqual(['bow.wav', 'body.wav'])
    expect(warnings).toEqual([
      expect.stringMatching(/^Of 3 articulations .*"bow".* Left out: "noises", "pluck"\.$/),
      '1 region that plays only when a key is let go was left out.',
    ])
  })

  it('says so when the file starts on a switch that plays nothing', () => {
    const silent = parseSfz(section('sw_default=g0', ONE_KEY))
    expect(silent.map.zones).toEqual([])
    expect(silent.warnings).toHaveLength(1)
    expect(silent.warnings[0]).toMatch(/^Nothing plays when a key is struck: 16 regions .*\.$/)
    const some = parseSfz(`${section('sw_default=g0', ONE_KEY)}\n<master>\n<region> sample=a.wav`)
    expect(some.map.zones.map(({ sample }) => sample)).toEqual(['../Samples/Strings/a.wav'])
    expect(some.warnings).toEqual([
      expect.stringMatching(
        /^No articulation .* Left out: "sustain", "staccato", "pizzicato", "tremolo"\.$/,
      ),
    ])
  })

  it('names an articulation by its key where it has no name, and says no more than one can read', () => {
    const on = (keys: readonly number[], label = '') =>
      keys.map((key) => `<group> sw_last=${key} ${label}\n<region> sample=${key}.wav key=60`)
    expect(parseSfz(on([24, 25, 26]).join('\n')).warnings).toEqual([
      'Of 3 articulations on key switches the first, key 24, is read. Left out: key 25, key 26.',
    ])
    const many = Array.from({ length: 100 }, (_, i) => i)
    const { map, warnings } = parseSfz(on(many, `sw_label=${'long '.repeat(500)}`).join('\n'))
    expect(map.zones).toHaveLength(1)
    expect(warnings).toHaveLength(1)
    expect(warnings[0]).toMatch(/^Of 100 articulations .* and 91 more\.$/)
    expect(warnings[0].length).toBeLessThan(600)
    // One alone, with nothing left out, is nothing to speak of.
    expect(parseSfz(on([24]).join('\n')).warnings).toEqual([])
  })

  it('says nothing more of what it leaves out, and takes no envelope from it', () => {
    const { hints, warnings } = parseSfz(`
      <global> lokey=48 hikey=72 pitch_keycenter=60
      <group> sw_last=24 ampeg_attack=0.1 ampeg_release=0.5
      <region> sample=bow_low.wav sw_label=bow hikey=59
      <region> sample=bow_high.wav lokey=60
      <group> sw_last=25 ampeg_attack=0 ampeg_release=3
      <region> sample=pluck_low.wav sw_label=pluck hikey=59 pitch_keytrack=1200
      <region> sample=pluck_high.wav lokey=60 loop_mode=loop_continuous
    `)
    expect(hints).toEqual({ attackSec: 0.1, releaseSec: 0.5 })
    expect(warnings).toEqual([
      'Of 2 articulations on key switches the first, "bow", is read. Left out: "pluck".',
    ])
  })

  it('takes no other key for held, and none for struck before', () => {
    const { map, unsupported, warnings } = parseSfz(`
      <global> lokey=48 hikey=72 pitch_keycenter=60
      <group> sw_up=24
      <region> sample=open.wav
      <group> sw_down=24
      <region> sample=muted.wav
      <group> sw_previous=58
      <region> sample=slide.wav
    `)
    expect(struck(map, 60)).toEqual(['open.wav'])
    expect(warnings).toEqual([
      '2 regions that play only with another key held or struck before were left out.',
    ])
    expect(unsupported).toEqual([])
  })

  it('takes -1 for no key, and for no place of a controller that starts a region', () => {
    const { map, warnings } = parseSfz(`
      <control> octave_offset=1
      <global> sw_default=-1 key=48
      <group> sw_last=24
      <region> sample=bow.wav
      <group> sw_last=25 sw_down=26 sw_previous=50 on_locc64=64 on_hicc64=127
      <region> sample=pluck.wav
      <region> sample=body.wav sw_last=-1 sw_down=-1 sw_previous=-1 on_locc64=-1 on_hicc64=-1
    `)
    expect(struck(map, 60)).toEqual(['bow.wav', 'body.wav'])
    expect(warnings).toHaveLength(2)
  })
})

describe('pedals, wheels and other controllers', () => {
  /** A piano recorded with the pedal up and again with it down, and the noise of the pedal. */
  const piano = (control = ''): string =>
    [
      `<control> default_path=Grand/ ${control}`,
      '<global> ampeg_release=0.7 cutoff=12000',
      ...['up', 'down'].flatMap((pedal) => [
        `<master> ${pedal === 'up' ? 'hicc64=63' : 'locc64=64'}`,
        '<group> lovel=0 hivel=63',
        `<region> sample=${pedal}_soft_c4.wav lokey=58 hikey=62 pitch_keycenter=60`,
        `<region> sample=${pedal}_soft_f4.wav lokey=63 hikey=67 pitch_keycenter=65`,
        '<group> lovel=64 hivel=127',
        `<region> sample=${pedal}_loud_c4.wav lokey=58 hikey=62 pitch_keycenter=60`,
        `<region> sample=${pedal}_loud_f4.wav lokey=63 hikey=67 pitch_keycenter=65`,
      ]),
      '// What the pedal itself sounds like',
      '<global>',
      '<master> key=-1 volume=-20',
      '<group> on_locc64=64 on_hicc64=127',
      '<region> sample=pedal_down_1.wav lorand=0 hirand=0.5',
      '<region> sample=pedal_down_2.wav lorand=0.5 hirand=1',
      '<group> start_locc64=0 start_hicc64=63',
      '<region> sample=pedal_up.wav',
    ].join('\n')

  it('reads the set of a piano that plays with the pedal up', () => {
    const { map, unsupported, warnings } = parseSfz(piano())
    expect(map.zones).toHaveLength(4)
    for (let key = 58; key <= 67; key += 1) {
      const note = key < 63 ? 'c4' : 'f4'
      expect(struck(map, key, 63)).toEqual([`Grand/up_soft_${note}.wav`])
      expect(struck(map, key, 64)).toEqual([`Grand/up_loud_${note}.wav`])
    }
    expect(warnings).toEqual([
      '7 regions that play only with a pedal or a wheel moved were left out.',
    ])
    expect(unsupported).toEqual([{ name: 'cutoff', count: 8 }])
  })

  it('reads the other set where the file puts the pedal down', () => {
    for (const control of ['set_cc64=127', 'set_hdcc64=0.75']) {
      const { map, unsupported } = parseSfz(piano(control))
      expect(struck(map, 60, 100)).toEqual(['Grand/down_loud_c4.wav'])
      expect(map.zones).toHaveLength(4)
      expect(unsupported).toEqual([{ name: 'cutoff', count: 8 }])
    }
  })

  it('reads bounds from 0 to 1, and leaves no gap between the whole numbers', () => {
    const between = (control: string) =>
      parseSfz(`
        <control> ${control}
        <group> key=60
        <region> sample=low.wav hicc4=63
        <region> sample=high.wav locc4=64
        <region> sample=fine_low.wav hihdcc4=0.5
        <region> sample=fine_high.wav lohdcc4=0.51
      `).map.zones.map(({ sample }) => sample)
    expect(between('')).toEqual(['low.wav', 'fine_low.wav'])
    // 0.5 of 127 is 63.5: over the 63 that ends the one, and short of the 64 that starts the other.
    expect(between('set_hdcc4=0.5')).toEqual(['low.wav', 'fine_low.wav'])
    expect(between('set_cc4=64')).toEqual(['high.wav'])
    expect(between('set_cc4=127')).toEqual(['high.wav', 'fine_high.wav'])
  })

  it('has volume, pan and expression where the MIDI standard has them', () => {
    const { map } = parseSfz(`
      <group> key=60
      <region> sample=volume.wav locc7=100 hicc7=100
      <region> sample=pan.wav locc10=64 hicc10=64
      <region> sample=expression.wav locc11=127
      <region> sample=wheel.wav hicc1=0
      <region> sample=none.wav locc7=101
      <region> sample=neither.wav hicc11=126
    `)
    expect(struck(map, 60)).toEqual(['volume.wav', 'pan.wav', 'expression.wav', 'wheel.wav'])
  })

  /** A string section in four layers of loudness that the wheel fades into each other. */
  const strings = (control: string, curve = ''): string =>
    [
      `<control> default_path=Ens/ ${control}`,
      `<global> volume=-6 ${curve} ampeg_attack=0.2`,
      '<group> xfout_locc1=20 xfout_hicc1=40',
      '<region> sample=pp.wav lokey=36 hikey=84',
      '<group> xfin_locc1=20 xfin_hicc1=40 xfout_locc1=60 xfout_hicc1=80',
      '<region> sample=mf.wav lokey=36 hikey=84',
      '<group> xfin_locc1=60 xfin_hicc1=80 xfout_locc1=100 xfout_hicc1=120',
      '<region> sample=f.wav lokey=36 hikey=84',
      '<group> xfin_locc1=100 xfin_hicc1=120',
      '<region> sample=ff.wav lokey=36 hikey=84',
    ].join('\n')

  it('has the layers of a fade by the wheel as loud as the wheel leaves them', () => {
    const { map, unsupported, warnings } = parseSfz(strings('set_cc1=65'))
    // A quarter of the way from 60 to 80, in equal power.
    expect(Object.keys(gains(map))).toEqual(['Ens/mf.wav', 'Ens/f.wav'])
    expect(gains(map)['Ens/mf.wav']).toBeCloseTo(-6 + decibels(Math.sqrt(0.75)), 6)
    expect(gains(map)['Ens/f.wav']).toBeCloseTo(-6 + decibels(Math.sqrt(0.25)), 6)
    expect(warnings).toEqual([
      '2 regions that play only with a pedal or a wheel moved were left out.',
    ])
    expect(unsupported).toEqual([])
    const straight = gains(parseSfz(strings('set_cc1=65', 'xf_cccurve=gain')).map)
    expect(straight['Ens/mf.wav']).toBeCloseTo(-6 + decibels(0.75), 6)
    expect(straight['Ens/f.wav']).toBeCloseTo(-6 + decibels(0.25), 6)
    // Where one is whole, the others are silent.
    expect(gains(parseSfz(strings('set_cc1=50')).map)).toEqual({ 'Ens/mf.wav': -6 })
    // A wheel set past its end stands at its end.
    expect(gains(parseSfz(strings('set_cc1=300')).map)).toEqual({ 'Ens/ff.wav': -6 })
    // The same fades with their ends from 0 to 1.
    const fine = strings('set_cc1=65').replace(
      /_(lo|hi)cc1=(\d+)/g,
      (_, side: string, at: string) => `_${side}hdcc1=${Number(at) / 127}`,
    )
    expect(fine).toContain('xfin_lohdcc1=0.4724')
    const finely = gains(parseSfz(fine).map)
    expect(Object.keys(finely)).toEqual(['Ens/mf.wav', 'Ens/f.wav'])
    expect(finely['Ens/mf.wav']).toBeCloseTo(-6 + decibels(Math.sqrt(0.75)), 6)
  })

  it('takes a fade with one end written for a step there', () => {
    const at = (place: number) =>
      struck(
        parseSfz(`
          <control> set_cc1=${place}
          <group> key=60
          <region> sample=up_to.wav xfout_hicc1=64
          <region> sample=from.wav xfin_locc1=64
        `).map,
        60,
      )
    expect(at(63)).toEqual(['up_to.wav'])
    expect(at(64)).toEqual(['up_to.wav', 'from.wav'])
    expect(at(65)).toEqual(['from.wav'])
  })

  it('has the softest alone where the wheel is down', () => {
    const { map, warnings } = parseSfz(strings(''))
    expect(gains(map)).toEqual({ 'Ens/pp.wav': -6 })
    expect(warnings).toEqual([
      '3 regions that play only with a pedal or a wheel moved were left out.',
    ])
  })

  it('mixes the microphones of a drum set as the file starts them', () => {
    const kit = [
      '<control> default_path=Kit/',
      'set_cc20=127 set_cc21=64 set_cc22=0',
      '<global> ampeg_release=0.3',
      ...['close', 'above', 'room'].flatMap((microphone, i) => [
        `<master> amplitude_oncc${20 + i}=100`,
        '<group> key=36',
        `<region> sample=kick_${microphone}.wav`,
        '<group> key=38 volume=6 amplitude=50',
        `<region> sample=snare_${microphone}.wav`,
      ]),
    ].join('\n')
    const { map, unsupported, warnings } = parseSfz(kit)
    expect(struck(map, 36)).toEqual(['Kit/kick_close.wav', 'Kit/kick_above.wav'])
    expect(struck(map, 38)).toEqual(['Kit/snare_close.wav', 'Kit/snare_above.wav'])
    expect(gains(map)['Kit/kick_close.wav']).toBeCloseTo(0, 9)
    expect(gains(map)['Kit/kick_above.wav']).toBeCloseTo(decibels(64 / 127), 6)
    expect(gains(map)['Kit/snare_close.wav']).toBeCloseTo(6 + decibels(0.5), 6)
    expect(gains(map)['Kit/snare_above.wav']).toBeCloseTo(6 + decibels(0.5 * (64 / 127)), 6)
    expect(warnings).toEqual([
      '2 regions that play only with a pedal or a wheel moved were left out.',
    ])
    expect(unsupported).toEqual([])
  })

  it('adds decibels in proportion to where a controller stands, by each of their names', () => {
    for (const name of ['volume_oncc1', 'volume_cc1', 'gain_cc1', 'gain_oncc1']) {
      const at = (control: string) =>
        parseSfz(`<control> ${control} <global> volume=-3 ${name}=6 <region> sample=a.wav`).map
          .zones[0].gainDb
      expect(at('')).toBe(-3)
      expect(at('set_hdcc1=0.5')).toBeUndefined()
      expect(at('set_cc1=127')).toBe(3)
    }
  })

  it('leaves out what a controller has to turn up from nothing, and not what is silent by itself', () => {
    const { map, warnings } = parseSfz(`
      <group> key=36
      <region> sample=close.wav
      <region> sample=under.wav volume=-144 gain_cc23=144
      <region> sample=faint.wav volume=-100
      <region> sample=mute.wav amplitude=0
    `)
    expect(gains(map)).toEqual({ 'close.wav': 0, 'faint.wav': -100, 'mute.wav': -96 })
    expect(warnings).toEqual([
      '1 region that plays only with a pedal or a wheel moved was left out.',
    ])
  })

  it('lets the nearest section say what a controller does', () => {
    const { map } = parseSfz(`
      <global> locc1=64 amplitude_oncc20=100 gain_cc21=-12
      <control> set_cc21=127
      <group> key=60
      <region> sample=own.wav lohdcc1=0 amplitude_cc20=0 volume_oncc21=-6
      <region> sample=inherited.wav
      <region> sample=half.wav locc1=0
    `)
    expect(gains(map)).toEqual({ 'own.wav': -6 })
  })

  it('reads a level through the curve the file draws for it', () => {
    const { map, unsupported, warnings } = parseSfz(`
      <global> lokey=36 hikey=84 pitch_keycenter=60
      <group> amplitude_oncc1=100 amplitude_curvecc1=11
      <region> sample=quiet.wav
      <group> amplitude_oncc1=100 amplitude_curvecc1=12
      <region> sample=loud.wav
      <curve>
      curve_index=11
      v000=0.4
      v063=1
      v127=0
      <curve> curve_index=12 v063=0
    `)
    expect(struck(map, 60)).toEqual(['quiet.wav'])
    expect(gains(map)['quiet.wav']).toBeCloseTo(decibels(0.4), 6)
    expect(warnings).toEqual([
      '1 region that plays only with a pedal or a wheel moved was left out.',
    ])
    expect(unsupported).toEqual([])
    // Halfway between two points, and through curves that every player has.
    const through = (curve: string, at: number) =>
      10 **
      ((parseSfz(`
        <control> set_cc1=${at}
        <region> sample=a.wav amplitude_oncc1=100 amplitude_curvecc1=${curve}
        <curve> curve_index=7 v000=0.5 v100=0.7
      `).map.zones[0].gainDb ?? 0) /
        20)
    expect(through('7', 50.5)).toBeCloseTo(0.601, 6)
    // One that does not say how high it ends goes up to 1.
    expect(through('7', 127)).toBeCloseTo(1, 6)
    expect(through('0', 50)).toBeCloseTo(50 / 127, 6)
    expect(through('1', 100)).toBeCloseTo(2 * (100 / 127) - 1, 6)
    expect(through('2', 50)).toBeCloseTo(1 - 50 / 127, 6)
    expect(through('3', 50)).toBeCloseTo(1 - 2 * (50 / 127), 6)
    expect(through('4', 50)).toBeCloseTo((50 / 127) ** 2, 6)
    expect(through('5', 50)).toBeCloseTo(Math.sqrt(50 / 127), 6)
    expect(through('6', 50)).toBeCloseTo(Math.sqrt(1 - 50 / 127), 6)
  })

  it('has a sound in the middle that a pan and its controller put there', () => {
    const { map, unsupported } = parseSfz(`
      <control> set_cc10=63.5
      <global> pan=-100 pan_oncc10=200
      <region> sample=middle.wav key=60
      <region> sample=left.wav key=61 pan_oncc10=100 pan_curvecc10=1
      <region> sample=right.wav key=62 pan=-50 pan_cc10=0 pan_oncc30=80 pan_oncc11=100
    `)
    expect(map.zones.map(({ pan }) => pan ?? 0)).toEqual([0, -1, 0.5])
    expect(unsupported).toEqual([])
  })

  it('still counts what it decides nothing by', () => {
    const { map, unsupported } = parseSfz(`
      <control> set_cc1=64 set_cc2=10 label_cc1=Wheel
      <global> cutoff_oncc1=2400 amplitude_oncc131=50 xfin_hicc135=64 hicc1=64
      <region> sample=a.wav key=60
      <curve> curve_index=8 v000=1
    `)
    expect(gains(map)).toEqual({ 'a.wav': 0 })
    expect(unsupported).toEqual([
      { name: 'cutoff_oncc1', count: 1 },
      { name: 'amplitude_oncc131', count: 1 },
      { name: 'xfin_hicc135', count: 1 },
      { name: '<curve>', count: 1 },
      { name: '<control> set_cc2', count: 1 },
      { name: '<control> label_cc1', count: 1 },
    ])
  })
})

describe('other things a region waits for', () => {
  it('reads the first string of a guitar with a channel for each', () => {
    const tuning = [64, 59, 55, 50, 45, 40]
    const guitar = [
      '<control> default_path=Guitar/',
      '<global> ampeg_release=0.2',
      ...tuning.flatMap((open, string) => [
        `<master> lochan=${string + 1} hichan=${string + 1} lokey=${open} hikey=${open + 12}`,
        `<region> sample=string${string + 1}_open.wav hikey=${open + 5} pitch_keycenter=${open}`,
        `<region> sample=string${string + 1}_high.wav lokey=${open + 6} pitch_keycenter=${open + 7}`,
      ]),
    ].join('\n')
    const { map, unsupported, warnings } = parseSfz(guitar)
    expect(map.zones.map(({ sample }) => sample)).toEqual([
      'Guitar/string1_open.wav',
      'Guitar/string1_high.wav',
    ])
    expect(warnings).toEqual([
      '10 regions that play only on a MIDI channel other than the first were left out.',
    ])
    expect(unsupported).toEqual([])
  })

  it('has the wheel in the middle, no pressure on the keys and the first program', () => {
    const { map, unsupported, warnings } = parseSfz(`
      <global> key=60
      <region> sample=middle.wav lobend=-100 hibend=100
      <region> sample=bent_down.wav hibend=-1
      <region> sample=bent_up.wav lobend=1 hibend=8192
      <region> sample=pressed.wav lochanaft=1 hichanaft=127
      <region> sample=pressed_one.wav lopolyaft=64
      <region> sample=light.wav hichanaft=63 hipolyaft=63
      <region> sample=first.wav loprog=0 hiprog=0
      <region> sample=second.wav loprog=1 hiprog=1
    `)
    expect(struck(map, 60)).toEqual(['middle.wav', 'light.wav', 'first.wav'])
    expect(warnings).toEqual([
      '4 regions that play only with a pedal or a wheel moved were left out.',
      '1 region that plays only in a program other than the first was left out.',
    ])
    expect(unsupported).toEqual([])
  })

  it('takes a first note for a struck one, and leaves out the others', () => {
    const { map, unsupported, warnings } = parseSfz(`
      <global> lokey=40 hikey=80 pitch_keycenter=60
      <group> trigger=First
      <region> sample=bow.wav
      <group> trigger=legato
      <region> sample=slur_up.wav
      <region> sample=slur_down.wav
      <group> trigger=release
      <region> sample=lift.wav
      <group> trigger=release_key
      <region> sample=lift_key.wav
      <group> trigger=breath
      <region> sample=breath.wav
    `)
    expect(struck(map, 60)).toEqual(['bow.wav'])
    expect(warnings).toEqual([
      '2 regions that play only while another note sounds were left out.',
      '2 regions that play only when a key is let go were left out.',
      '1 region that plays only on a trigger this reader does not know was left out.',
    ])
    expect(unsupported).toEqual([])
  })

  it('says why, where nothing is left', () => {
    const noises = `
      <control> default_path=Noises/
      <global> ampeg_release=0.1
      <master> trigger=release
      <group> key=60
      <region> sample=lift_c4.wav
      <group> key=62
      <region> sample=lift_d4.wav
      <master> trigger=legato
      <region> sample=slur.wav lokey=60 hikey=62
    `
    const { map, unsupported, warnings } = parseSfz(noises)
    expect(map.zones).toEqual([])
    expect(warnings).toEqual([
      'Nothing plays when a key is struck: 1 region plays only while another note sounds and 2 regions play only when a key is let go.',
    ])
    expect(unsupported).toEqual([])
  })
})
