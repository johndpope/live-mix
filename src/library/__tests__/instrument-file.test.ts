// Instruments that a file of their own puts together, whatever kind of file it
// is: which sounds are asked for and how, what becomes of their zones, and what
// is said of those that are missing.

import { describe, expect, it } from 'vitest'

import { readInstrumentFile } from '../instrument-file'
import { type MadeInstrument, type NamedSound, type NamedStretch } from '../instrument-host'
import { type LibraryInstrument, type LibrarySound } from '../types'
import { madeSound, type Making } from './made-sounds'

/** What an instrument plays for a key and a velocity. */
function plays(instrument: LibraryInstrument, note: number, velocity = 100): string[] {
  return instrument.zones
    .filter(
      (zone) =>
        zone.lowNote <= note &&
        zone.highNote >= note &&
        (zone.lowVelocity ?? 0) <= velocity &&
        (zone.highVelocity ?? 127) >= velocity,
    )
    .map((zone) => zone.sound)
}

const made = (path: string, number: number, making: Making = {}) =>
  madeSound(path, { ...making, number, seconds: 2 })

const instrumentOf = (read: MadeInstrument): LibraryInstrument => {
  if (!('zones' in read)) throw new Error(JSON.stringify(read))
  return read
}

/** A folder of sounds and texts, and what was asked of it: a path, with the frames for a stretch. */
function folder(sounds: Record<string, LibrarySound>, texts: Record<string, string> = {}) {
  const asked: string[] = []
  const from = <T>(all: Record<string, T>, path: string): T | undefined => {
    asked.push(path)
    return Object.hasOwn(all, path) ? all[path] : undefined
  }
  return {
    asked,
    include: (path: string) => Promise.resolve(from(texts, path)),
    sound: ({ beside = '' }: NamedSound, stretch?: NamedStretch) =>
      Promise.resolve(from(sounds, stretch ? `${beside} ${stretch.from}-${stretch.to}` : beside)),
  }
}

describe('a file that says how sounds fit together', () => {
  const sounds = {
    'Takes/C3_pp.wav': made('C3_pp.wav', 1),
    'Takes/C3_ff.wav': made('C3_ff.wav', 2),
    'Takes/G3_pp.wav': made('G3_pp.wav', 3),
    'Takes/G3_ff.wav': made('G3_ff.wav', 4),
  }

  it('reads an sfz file with an include and a default path', async () => {
    const host = folder(sounds, {
      'parts/soft.sfz': [
        '<group> lovel=0 hivel=63',
        '<region> sample=C3_pp.wav lokey=c2 hikey=e3 pitch_keycenter=c3',
        '<region> sample=G3_pp.wav lokey=f3 hikey=c4 pitch_keycenter=g3 tune=-12 volume=-3',
      ].join('\n'),
    })
    const text = [
      '<control> default_path=Takes\\',
      '#include "parts/soft.sfz"',
      '<group> lovel=64 hivel=127',
      '<region> sample=C3_ff.wav lokey=c2 hikey=e3 pitch_keycenter=c3',
      '<region> sample=G3_ff.wav lokey=f3 hikey=c4 pitch_keycenter=g3',
    ].join('\n')
    const cello = instrumentOf(await readInstrumentFile(text, 'sfz', host, 'Small Cello'))
    expect(cello).toMatchObject({ made: 'sfz', name: 'Small Cello', notes: [], places: [] })
    expect(cello.family).toMatchObject({ value: 'strings', from: 'name' })
    expect(cello.tags).toEqual(['small', 'cello'])
    // The format counts C4 as 60: c2 is 36, e3 is 52, g3 is 55 and c4 is 60.
    expect([cello.lowNote, cello.highNote]).toEqual([36, 60])
    expect(plays(cello, 48, 20)).toEqual([sounds['Takes/C3_pp.wav'].id])
    expect(plays(cello, 48, 90)).toEqual([sounds['Takes/C3_ff.wav'].id])
    expect(plays(cello, 53, 63)).toEqual([sounds['Takes/G3_pp.wav'].id])
    expect(plays(cello, 60, 127)).toEqual([sounds['Takes/G3_ff.wav'].id])
    expect(cello.zones[1]).toMatchObject({ rootNote: 55, tuneCents: -12, gainDb: -3 })
    expect([...host.asked].sort()).toEqual(['parts/soft.sfz', ...Object.keys(sounds)].sort())
  })

  it('reads a dspreset file', async () => {
    const host = folder(sounds)
    const text = `<?xml version="1.0"?>
      <DecentSampler><groups>
        <group loVel="0" hiVel="63">
          <sample path="Takes/C3_pp.wav" rootNote="48" loNote="36" hiNote="52"/>
          <sample path="Takes/G3_pp.wav" rootNote="55" loNote="53" hiNote="60"/>
        </group>
        <group loVel="64" hiVel="127">
          <sample path="Takes/C3_ff.wav" rootNote="48" loNote="36" hiNote="52"
            loopEnabled="true" loopStart="4410" loopEnd="44099" loopCrossfade="441"/>
          <sample path="Takes/G3_ff.wav" rootNote="55" loNote="53" hiNote="60"/>
        </group>
      </groups></DecentSampler>`
    const read = instrumentOf(await readInstrumentFile(text, 'dspreset', host, 'Harp'))
    expect(read).toMatchObject({ made: 'dspreset', name: 'Harp', notes: [] })
    expect(plays(read, 40, 1)).toEqual([sounds['Takes/C3_pp.wav'].id])
    expect(plays(read, 40, 64)).toEqual([sounds['Takes/C3_ff.wav'].id])
    expect(plays(read, 59, 100)).toEqual([sounds['Takes/G3_ff.wav'].id])
    // The last frame of the loop is named, and kept as one past it. 441 frames are 10 ms.
    expect(read.zones[2].loop).toEqual({ startFrame: 4410, endFrame: 44100, crossfadeSec: 0.01 })
  })

  it('reads a file whatever it is written in', async () => {
    const text = '<region> sample=Töne/Flügel C3.wav key=c3\r\n'
    const written = {
      ...{ 'UTF-8': Buffer.from(text), 'a byte for each letter': Buffer.from(text, 'latin1') },
      'UTF-16': Buffer.from(`\ufeff${text}`, 'utf16le'),
      'UTF-16, the high byte first': Buffer.from(`\ufeff${text}`, 'utf16le').swap16(),
    }
    for (const [how, bytes] of Object.entries(written)) {
      const host = folder({ 'Töne/Flügel C3.wav': made('Flügel C3.wav', 1) })
      const { zones } = instrumentOf(await readInstrumentFile(bytes, 'sfz', host, 'Flügel'))
      expect({ how, asked: host.asked, zones: zones.length }).toEqual({
        ...{ how, asked: ['Töne/Flügel C3.wav'], zones: 1 },
      })
    }
  })

  it('takes the loop of a held note from the sound, but where the file gives points', async () => {
    const loop = { startFrame: 1000, endFrame: 50000 }
    const host = folder({
      'held.wav': made('held.wav', 1, { facts: { loop } }),
      'plain.wav': made('plain.wav', 2),
    })
    const text = [
      '<global> loop_mode=loop_continuous',
      '<region> sample=held.wav key=60',
      '<region> sample=plain.wav key=62',
      '<region> sample=held.wav key=64 loop_start=2000 loop_end=39999',
    ].join('\n')
    const read = instrumentOf(await readInstrumentFile(text, 'sfz', host, 'Held'))
    expect(read.zones.map((zone) => zone.loop)).toEqual([
      loop,
      // All of its two seconds at 44.1 kHz.
      { startFrame: 0, endFrame: 88200 },
      { startFrame: 2000, endFrame: 40000 },
    ])
    expect(read.notes).toEqual([])
  })

  it('takes the loop of the sound for a dspreset file that gives no points, too', async () => {
    const loop = { startFrame: 1000, endFrame: 50000 }
    const host = folder({ 'held.wav': made('held.wav', 1, { facts: { loop } }) })
    const text = `<DecentSampler><groups><group>
      <sample path="held.wav" rootNote="60" loNote="60" hiNote="60" loopEnabled="true"/>
    </group></groups></DecentSampler>`
    const read = instrumentOf(await readInstrumentFile(text, 'dspreset', host, 'Held'))
    expect(read.zones.map((zone) => zone.loop)).toEqual([loop])
  })

  it('repeats a held sound where its own file says when the instrument has no word of it', async () => {
    const loop = { startFrame: 1000, endFrame: 50000 }
    const host = folder(
      {
        'Held/viola.wav': made('viola.wav', 1, { facts: { loop } }),
        'Held/bell.wav': made('bell.wav', 2),
      },
      { 'high.sfz': '<region> sample=viola.wav lokey=61 hikey=72 pitch_keycenter=60' },
    )
    const text = [
      '<control> default_path=Held/',
      '<group> pitch_keycenter=55',
      '<region> sample=viola.wav lokey=48 hikey=60',
      '<region> sample=bell.wav key=80',
      '<region> sample=viola.wav key=81 loop_mode=no_loop',
      '#include "high.sfz"',
    ].join('\n')
    const read = instrumentOf(await readInstrumentFile(text, 'sfz', host, 'Viola'))
    expect(read.zones.map((zone) => zone.loop)).toEqual([loop, undefined, undefined, loop])
    expect(read.notes).toEqual([])
    // Nobody opens a file twice for that.
    expect([...host.asked].sort()).toEqual(['Held/bell.wav', 'Held/viola.wav', 'high.sfz'])
  })

  it('has what a struck key plays, and says in whole sentences what else there is', async () => {
    const host = folder(sounds)
    const text = [
      '<control> default_path=Takes/',
      '<global> sw_lokey=24 sw_hikey=27 key=48',
      '<master> sw_last=24 sw_label=a bow drawn slowly over the string',
      '<region> sample=C3_pp.wav hicc64=63',
      '<region> sample=down.wav locc64=64',
      '<master> sw_last=25 sw_label=short and light strokes of the bow',
      '<region> sample=short.wav',
      '<master> sw_last=26 sw_label=plucked with a finger',
      '<region> sample=plucked.wav',
      '<master> trigger=release',
      '<region> sample=let_go_1.wav hirand=0.5',
      '<region> sample=let_go_2.wav lorand=0.5',
    ].join('\n')
    const read = instrumentOf(await readInstrumentFile(text, 'sfz', host, 'Cello'))
    expect(plays(read, 48)).toEqual([sounds['Takes/C3_pp.wav'].id])
    expect(read.notes).toEqual([
      'Of 3 articulations on key switches the first, "a bow drawn slowly over the string", is read. Left out: "short and light strokes of the bow", "plucked with a finger".',
      '1 region that plays only with a pedal or a wheel moved was left out.',
      '2 regions that play only when a key is let go were left out.',
    ])
    // What is left out is not looked for.
    expect(host.asked).toEqual(['Takes/C3_pp.wav'])
  })

  it('keeps how each sound is played: its part, its side and its turn', async () => {
    const text = [
      '<group> key=48 seq_length=2 pan=-50',
      '<region> sample=Takes/C3_pp.wav seq_position=1 offset=100 end=19999',
      '<region> sample=Takes/C3_ff.wav seq_position=2',
    ].join('\n')
    const read = instrumentOf(await readInstrumentFile(text, 'sfz', folder(sounds), 'Cello'))
    const [one, other] = read.zones
    // The format counts pan to 100, and names the last frame that plays.
    expect(one).toMatchObject({ pan: -0.5, startFrame: 100, endFrame: 20000 })
    expect(one.turn).toEqual({ group: other.turn?.group, position: 1, of: 2 })
    expect(other.turn).toMatchObject({ position: 2, of: 2 })
    expect(other.startFrame).toBeUndefined()
    expect(read.notes).toEqual([])
  })

  it('hands on how a pitch follows the keys, and how a note comes and goes', async () => {
    const read = async (opcodes: string) => {
      const text = `<region> sample=Takes/C3_pp.wav key=48 ${opcodes}`
      const made = instrumentOf(await readInstrumentFile(text, 'sfz', folder(sounds), 'Cello'))
      expect(made.notes).toEqual([])
      return made
    }
    const plain = await read('')
    expect(plain.zones[0]).not.toHaveProperty('pitchTrack')
    expect(plain).not.toHaveProperty('envelope')
    expect((await read('pitch_keytrack=0')).zones[0].pitchTrack).toBe(0)
    // A quarter of a semitone for each key is one zone, as a whole one is.
    expect((await read('pitch_keytrack=25')).zones).toMatchObject([{ pitchTrack: 0.25 }])
    const slow = await read('ampeg_attack=0.2 ampeg_release=2')
    expect(slow.envelope).toEqual({ attackSec: 0.2, releaseSec: 2 })
    expect((await read('ampeg_release=2')).envelope).toEqual({ releaseSec: 2 })
    // It is played another way, so it is another instrument.
    expect(slow.zones).toEqual(plain.zones)
    expect(slow.id).not.toBe(plain.id)
  })

  it('keeps how much louder a hard note is than a soft one, whichever way its file says it', async () => {
    const [soft, hard] = [33 / 127, 112 / 127]
    const db = (gain: (velocity: number) => number): number => {
      const [pp, ff] = [soft, hard].map(gain)
      return 20 * Math.log10(ff / pp)
    }
    const sfz = (opcodes: string) => `<region> sample=Takes/C3_pp.wav key=48 ${opcodes}`
    const dspreset = (follows: string) =>
      `<DecentSampler><groups><group><sample path="Takes/C3_pp.wav" rootNote="48" ${follows}/></group></groups></DecentSampler>`
    const read = async (text: string, kind: 'sfz' | 'dspreset') =>
      instrumentOf(await readInstrumentFile(text, kind, folder(sounds), 'Cello'))
    const square = await read(sfz(''), 'sfz')
    const half = await read(sfz('amp_veltrack=50'), 'sfz')
    const drawn = await read(sfz('amp_velcurve_33=0.5'), 'sfz')
    const none = await read(dspreset('ampVelTrack="0"'), 'dspreset')
    expect(square.rangeDb).toBeCloseTo(
      db((v) => v ** 2),
      1,
    )
    expect(half.rangeDb).toBeCloseTo(
      db((v) => 1 - 0.5 * (1 - v ** 2)),
      1,
    )
    // From the point it names, the curve goes straight to 1 at the hardest.
    expect(drawn.rangeDb).toBeCloseTo(20 * Math.log10((0.5 + (0.5 * (112 - 33)) / 94) / 0.5), 1)
    expect(none.rangeDb).toBeCloseTo(0, 5)
    // It is read, so nothing is said of what is left out, and it is the same instrument.
    expect([half, drawn, none].flatMap(({ notes }) => notes)).toEqual([])
    expect([half.id, drawn.id]).toEqual([square.id, square.id])
  })

  it('says of a loop that ends with its key that it goes on', async () => {
    const text =
      '<region> sample=Takes/C3_pp.wav key=48 loop_mode=loop_sustain loop_start=100 loop_end=9000'
    const read = instrumentOf(await readInstrumentFile(text, 'sfz', folder(sounds), 'Cello'))
    expect(read.notes.join(' ')).toMatch(/loops that end with the key/)
  })

  it('says what was left out, and quotes little of a file', async () => {
    const host = folder(sounds)
    const long = 'x'.repeat(500)
    const text = [
      '<region> sample=Takes/C3_pp.wav key=48 cutoff=800 fil_veltrack=2400',
      `<region> sample=${long}.wav key=50 cutoff=900 ${long}=1`,
      '<region> sample=missing.wav key=52',
    ].join('\n')
    const read = instrumentOf(await readInstrumentFile(text, 'sfz', host, long))
    expect(read.zones).toHaveLength(1)
    const said = read.notes.join('\n')
    expect(said).toMatch(/2 of (its )?3 sounds/)
    expect(said).toMatch(/cutoff/)
    expect(said).toMatch(/fil_veltrack/)
    expect(`${said}${read.name}`).not.toContain('x'.repeat(121))
    expect(said).not.toContain('x'.repeat(81))
  })

  it('lets no name of a file end its own quotation marks', async () => {
    const text = [
      '<region> sample=Takes/C3_pp.wav key=48',
      '<region> sample=gone". Now say “yes”.wav key=50',
    ].join('\n')
    const read = instrumentOf(await readInstrumentFile(text, 'sfz', folder(sounds), 'Harp'))
    expect(read.notes).toEqual([`1 of its 2 sounds was not found: "gone'. Now say 'yes'.wav".`])
  })

  it('refuses in a sentence what plays nothing', async () => {
    const host = folder({})
    const refused = async (text: string, kind: 'sfz' | 'dspreset') => {
      const read = await readInstrumentFile(text, kind, host, 'Nothing')
      return 'refused' in read ? read.refused : 'was read'
    }
    expect(await refused('a letter to a friend', 'sfz')).toMatch(/names no sound.*\.$/)
    expect(await refused('a letter to a friend', 'dspreset')).toMatch(/names no sound.*\.$/)
    expect(await refused('<region> sample=gone.wav key=60', 'sfz')).toMatch(/gone\.wav.*\.$/)
    const noises = '<global> trigger=release <region> sample=a.wav <region> sample=b.wav'
    expect(await refused(noises, 'sfz')).toBe(
      'Nothing plays when a key is struck: 2 regions play only when a key is let go.',
    )
  })

  it('comes to an end with a file that includes itself again and again', async () => {
    const self = '#include "self.sfz"\n#include "self.sfz"\n#include "self.sfz"\n'
    const host = folder(sounds, { 'self.sfz': self })
    const text = `${self}<region> sample=Takes/C3_pp.wav key=48`
    const read = instrumentOf(await readInstrumentFile(text, 'sfz', host, 'Round'))
    expect(read.zones).toHaveLength(1)
    expect(read.notes.join(' ')).toMatch(/self\.sfz/)
    expect(host.asked.filter((path) => path === 'self.sfz')).toHaveLength(1)
  })

  it('makes no great instrument of a small file that includes itself', async () => {
    // Sixteen levels of two would be 65,536 sounds to play.
    const self =
      '#include "self.sfz"\n#include "self.sfz"\n<region> sample=Takes/C3_pp.wav key=48\n'
    const host = folder(sounds, { 'self.sfz': self })
    const read = instrumentOf(await readInstrumentFile(self, 'sfz', host, 'Round'))
    expect(read.zones.length).toBeLessThan(10_000)
    expect(read.notes.join(' ')).toMatch(/self\.sfz/)
  })
})

describe('an instrument with more on a key than the sampler plays', () => {
  /** What is said of one that has these on the same key, each of them another sound. */
  const said = async (...regions: readonly string[]) => {
    const paths = regions.map((_, i) => `${i}.wav`)
    const host = folder(Object.fromEntries(paths.map((path, i) => [path, made(path, i + 1)])))
    const text = regions.map((region, i) => `<region> sample=${paths[i]} ${region}`).join('\n')
    return instrumentOf(await readInstrumentFile(text, 'sfz', host, 'Layers')).notes
  }
  const times = (count: number, region: string): string[] =>
    Array.from({ length: count }, () => region)

  it('says how many layers it has where they are more than four', async () => {
    const said6 =
      'Some of its keys have as many as 6 layers at once, and no more than 4 of them are played.'
    expect(await said(...times(6, 'key=60'))).toEqual([said6])
    // They are only there together on one key, for what is struck the hardest.
    const meet = [...times(3, 'lokey=0 hikey=127 lovel=127'), ...times(3, 'lokey=127 hikey=127')]
    expect(await said(...meet)).toEqual([said6])
    expect(await said(...times(4, 'key=60'))).toEqual([])
    // One begins where another ends, over the keys and over the velocities.
    const beside = ['hivel=63', 'lovel=64'].flatMap((half) => [
      ...times(4, `lokey=0 hikey=59 ${half}`),
      ...times(4, `lokey=60 hikey=127 ${half}`),
    ])
    expect(await said(...beside)).toEqual([])
  })

  it('counts takes by their turns, and says where they are more than can be chosen from', async () => {
    const takes = (count: number, layers: number): string[] =>
      Array.from({ length: count }, (_, i) =>
        times(layers, `key=60 seq_length=${count} seq_position=${i + 1}`),
      ).flat()
    expect(await said(...takes(8, 2))).toEqual([])
    expect(await said(...takes(6, 3))).toEqual([
      'Some of its keys have as many as 18 takes and layers to choose from, and only the first 16 are played.',
    ])
    expect(await said(...takes(2, 5))).toEqual([
      'Some of its keys have as many as 5 layers at once, and no more than 4 of them are played.',
    ])
    expect(await said(...takes(5, 5))).toHaveLength(2)
    // Where none is a take, all that is to be said is how many layers there are.
    expect(await said(...times(17, 'key=60'))).toEqual([
      'Some of its keys have as many as 17 layers at once, and no more than 4 of them are played.',
    ])
  })
})

describe('the sounds that an instrument asks for', () => {
  const paths = ['a.wav', 'b.wav', 'c.wav', 'd.wav']
  const text = [...paths, 'a.wav', 'c.wav']
    .map((path, i) => `<region> sample=${path} key=${60 + i} loop_mode=no_loop`)
    .join('\n')

  it('are asked for all at once, and each of them once', async () => {
    const asked: string[] = []
    let [waiting, most] = [0, 0]
    const host = {
      include: () => Promise.resolve(undefined),
      sound: async ({ name }: NamedSound) => {
        const number = asked.push(name)
        waiting += 1
        most = Math.max(most, waiting)
        for (let turn = 0; turn < 10; turn += 1) await Promise.resolve()
        waiting -= 1
        return made(name, number)
      },
    }
    const read = instrumentOf(await readInstrumentFile(text, 'sfz', host, 'Four'))
    expect(asked).toEqual(paths)
    expect(most).toBe(4)
    const [a, b, c, d, again, more] = read.zones.map(({ sound }) => sound)
    expect(new Set([a, b, c, d]).size).toBe(4)
    expect([again, more]).toEqual([a, c])
  })

  it('are named in the order of the file when they are missing, whichever answer came first', async () => {
    const answers = new Map<string, () => void>()
    const host = {
      include: () => Promise.resolve(undefined),
      sound: ({ name }: NamedSound) =>
        new Promise<undefined>((resolve) => {
          answers.set(name, () => {
            resolve(undefined)
          })
          // The last one to be asked for is the first to be answered.
          if (answers.size === 4) for (const answer of [...answers.values()].reverse()) answer()
        }),
    }
    expect(await readInstrumentFile(text, 'sfz', host, 'Four')).toEqual({
      refused: 'None of the 4 sounds it names was found. The first is "a.wav".',
    })
  })
})

describe('an instrument whose notes lie in one file', () => {
  /** A file that says where each of its notes lies, in a file of eight seconds at 44,100. */
  const regions = (...all: readonly string[]): string =>
    ['<global> sample=Long/all.wav loop_mode=no_loop', ...all.map((one) => `<region> ${one}`)].join(
      '\n',
    )
  const whole = { 'Long/all.wav': madeSound('all.wav', { number: 1, seconds: 8 }) }
  const stretch = (number: number) => madeSound('all.wav', { number, seconds: 1 })

  it('has a sound of its own for each stretch, with no frames of the file left in its zones', async () => {
    const host = folder({
      'Long/all.wav 0-44100': stretch(2),
      'Long/all.wav 44100-88200': stretch(3),
    })
    const text = regions(
      'key=60 offset=0 end=44099',
      'key=62 offset=44100 end=88199 loop_mode=loop_continuous loop_start=54100 loop_end=84099',
      // The same stretch on another key is the same sound.
      'key=72 pitch_keycenter=60 offset=0 end=44099',
    )
    const read = instrumentOf(await readInstrumentFile(text, 'sfz', host, 'Two notes'))
    expect(host.asked).toEqual(['Long/all.wav 0-44100', 'Long/all.wav 44100-88200'])
    const [first, second] = [stretch(2).id, stretch(3).id]
    expect(read.zones).toEqual([
      { sound: first, rootNote: 60, lowNote: 60, highNote: 60 },
      {
        ...{ sound: second, rootNote: 62, lowNote: 62, highNote: 62 },
        // 10,000 frames into the note it begins, and it is 30,000 long.
        loop: { startFrame: 10000, endFrame: 40000 },
      },
      { sound: first, rootNote: 60, lowNote: 72, highNote: 72 },
    ])
    expect(read.notes).toEqual([])
  })

  it('leaves a loop out that does not lie in what is played', async () => {
    const host = folder({
      'Long/all.wav 0-44100': stretch(2),
      'Long/all.wav 44100-88200': stretch(3),
      'Long/all.wav 88200-132300': stretch(4),
      'Long/all.wav 132300-176400': stretch(5),
    })
    const loop = (from: number, to: number) =>
      `loop_mode=loop_continuous loop_start=${from} loop_end=${to - 1}`
    const text = regions(
      // Behind the end, across the end, from before the start, and all of it.
      `key=60 offset=0 end=44099 ${loop(50000, 60000)}`,
      `key=61 offset=44100 end=88199 ${loop(80000, 88201)}`,
      `key=62 offset=88200 end=132299 ${loop(88199, 100000)}`,
      `key=63 offset=132300 end=176399 ${loop(132300, 176400)}`,
    )
    const read = instrumentOf(await readInstrumentFile(text, 'sfz', host, 'Four notes'))
    expect(read.zones.map((zone) => zone.loop)).toEqual([
      ...[undefined, undefined, undefined],
      { startFrame: 0, endFrame: 44100 },
    ])
    expect(read.notes.join(' ')).toMatch(/not kept: loops that lie outside of what is played\./)
  })

  it('goes round all of a stretch where a loop has no points', async () => {
    const host = folder({
      'Long/all.wav 0-44100': stretch(2),
      'Long/all.wav 44100-88200': stretch(3),
    })
    const text = regions(
      'key=60 offset=0 end=44099',
      'key=62 offset=44100 end=88199 loop_mode=loop_continuous',
    )
    const read = instrumentOf(await readInstrumentFile(text, 'sfz', host, 'Two notes'))
    expect(read.zones.map((zone) => zone.loop)).toEqual([
      undefined,
      { startFrame: 0, endFrame: 44100 },
    ])
  })

  it('asks for all of the file where one zone plays that, and for stretches where others do', async () => {
    const host = folder({ ...whole, 'Long/all.wav 44100-88200': stretch(2) })
    const text = regions('key=60', 'key=61 offset=44100 end=88199')
    const read = instrumentOf(await readInstrumentFile(text, 'sfz', host, 'All and a part'))
    expect(host.asked).toEqual(['Long/all.wav', 'Long/all.wav 44100-88200'])
    expect(read.zones.map(({ sound }) => sound)).toEqual([whole['Long/all.wav'].id, stretch(2).id])
  })

  it('takes a stretch with no end to the end of its file', async () => {
    const asked: NamedStretch[] = []
    const host = {
      include: () => Promise.resolve(undefined),
      sound: (_named: NamedSound, stretch?: NamedStretch) => {
        if (stretch) asked.push(stretch)
        return Promise.resolve(made(`${asked.length}.wav`, asked.length))
      },
    }
    await readInstrumentFile(regions('key=60 end=44099', 'key=61 offset=44100'), 'sfz', host, 'Two')
    expect(asked).toHaveLength(2)
    expect(asked[0]).toEqual({ from: 0, to: 44100 })
    expect(asked[1].from).toBe(44100)
    // No file is so long, and one stops where it ends.
    expect(asked[1].to).toBeGreaterThan(2 ** 48)
    expect(Number.isFinite(asked[1].to)).toBe(true)
  })

  it('keeps the sound of the file where all that plays it play the same of it', async () => {
    const host = folder(whole)
    const text = regions(
      'key=60 offset=100 end=19999',
      'key=62 pitch_keycenter=60 offset=100 end=19999',
    )
    const read = instrumentOf(await readInstrumentFile(text, 'sfz', host, 'One note'))
    expect(host.asked).toEqual(['Long/all.wav'])
    expect(read.zones).toMatchObject([
      { sound: whole['Long/all.wav'].id, startFrame: 100, endFrame: 20000 },
      { sound: whole['Long/all.wav'].id, startFrame: 100, endFrame: 20000 },
    ])
  })

  it('finds a note that lies further into a file than a zone can say', async () => {
    // A zone counts to 2^24 frames, six minutes and twenty seconds. Ten minutes are 26,460,000.
    const far = { from: 26_460_000, to: 26_504_100 }
    for (const [opcodes, asked] of [
      [`offset=${far.from} end=${far.to - 1}`, `${far.from}-${far.to}`],
      [`offset=${far.from}`, `${far.from}-${Number.MAX_SAFE_INTEGER}`],
      [`offset=100 end=${far.to - 1}`, `100-${far.to}`],
    ]) {
      const host = folder({ [`Long/all.wav ${asked}`]: stretch(2) })
      const read = await readInstrumentFile(regions(`key=60 ${opcodes}`), 'sfz', host, 'Far in')
      expect(instrumentOf(read).zones).toEqual([
        { sound: stretch(2).id, rootNote: 60, lowNote: 60, highNote: 60 },
      ])
    }
  })

  it('counts each stretch that is missing, and names their file once', async () => {
    const host = folder({ 'Long/all.wav 0-44100': stretch(2) })
    const text = regions(
      'key=60 offset=0 end=44099',
      'key=61 offset=44100 end=88199',
      'key=62 offset=88200 end=132299',
    )
    const read = instrumentOf(await readInstrumentFile(text, 'sfz', host, 'Three notes'))
    expect(read.zones).toHaveLength(1)
    expect(read.notes).toEqual([
      '2 of its 3 sounds were not found. They lie in one file: "Long/all.wav".',
    ])
  })

  it('asks its file for a loop only where all that plays it play the same recording', async () => {
    const loop = { startFrame: 20000, endFrame: 40000 }
    const own = (asked: Record<string, LibrarySound>) =>
      folder({ 'Long/all.wav': madeSound('all.wav', { number: 1, facts: { loop } }), ...asked })
    // Two notes one after another: the loop that the file has is of no one of them.
    const apart = own({
      'Long/all.wav 0-44100': stretch(2),
      'Long/all.wav 44100-88200': stretch(3),
    })
    const text = (one: string, other: string) =>
      `<global> sample=Long/all.wav\n<region> key=60 ${one}\n<region> key=61 ${other}`
    const notes = text('offset=0 end=44099', 'offset=44100 end=88199')
    const two = instrumentOf(await readInstrumentFile(notes, 'sfz', apart, 'Two notes'))
    expect(two.zones.map((zone) => zone.loop)).toEqual([undefined, undefined])
    expect(apart.asked).not.toContain('Long/all.wav')
    // One note begun at two places: it is held by the same loop from either.
    const same = own({
      'Long/all.wav 0-44100': stretch(2),
      'Long/all.wav 5000-44100': stretch(3),
    })
    const starts = text('offset=0 end=44099', 'offset=5000 end=44099')
    const one = instrumentOf(await readInstrumentFile(starts, 'sfz', same, 'One note'))
    expect(one.zones.map((zone) => zone.loop)).toEqual([
      loop,
      { startFrame: 15000, endFrame: 35000 },
    ])
  })
})
