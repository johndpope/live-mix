import { describe, expect, it } from 'vitest'
import { noteName } from '../entry'
import { type MadeInstrument, type NamedSound } from '../instrument-host'
import { findInstruments, readInstrumentFile } from '../sets'
import { type LibraryInstrument, type LibrarySound } from '../types'
import { madeSound, type Making } from './made-sounds'

/** A recording of one note: named as the path says, and heard at `pitch`. */
function recording(path: string, pitch: number | null, making: Making = {}): LibrarySound {
  return madeSound(path, {
    ...making,
    heard: { pitch: pitch === null ? null : { value: pitch, sure: 0.9 }, ...making.heard },
  })
}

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

/** Twelve notes, three keys apart, from C2. */
const TWELVE = Array.from({ length: 12 }, (_, i) => 36 + 3 * i)

describe('files named by note', () => {
  const twelve = TWELVE.map((note, number) =>
    recording(`Felt/Felt Piano ${noteName(note)}.wav`, note, { number }),
  )

  it('makes one instrument of twelve files', () => {
    const found = findInstruments(twelve)
    expect(found).toHaveLength(1)
    const [piano] = found
    expect(piano).toMatchObject({
      type: 'instrument',
      made: 'names',
      name: 'Felt Piano',
      notes: [],
    })
    expect(piano.id).toMatch(/^lib:[a-z0-9]{12}$/)
    expect(piano.family.value).toBe('piano')
    expect(piano.zones.map((zone) => zone.rootNote)).toEqual(TWELVE)
    // An octave past the first and the last.
    expect([piano.lowNote, piano.highNote]).toEqual([24, 81])
    for (let key = 0; key < 128; key += 1) {
      const inside = key >= 24 && key <= 81
      const heard = plays(piano, key)
      expect(heard).toHaveLength(inside ? 1 : 0)
      if (!inside) continue
      const root = TWELVE[twelve.findIndex(({ id }) => id === heard[0])]
      const nearest = Math.min(...TWELVE.map((note) => Math.abs(note - key)))
      expect(Math.abs(root - key)).toBe(nearest)
    }
  })

  it('moves a set that is named an octave off, and says so', () => {
    const named = TWELVE.map((note, number) =>
      recording(`Felt/Felt Piano ${noteName(note + 12)}.wav`, note, { number }),
    )
    const [piano] = findInstruments(named)
    expect(piano.zones.map((zone) => zone.rootNote)).toEqual(TWELVE)
    expect(piano.notes).toHaveLength(1)
    expect(piano.notes[0]).toMatch(/octave/)
  })

  it('moves a set by as far as its files agree on', () => {
    const moved = (by: number, heard = 12) =>
      findInstruments(
        TWELVE.map((note, number) =>
          recording(`Felt/Felt Piano ${noteName(note)}.wav`, number < heard ? note + by : null, {
            number,
          }),
        ),
      )
    const roots = (by: number, heard?: number) =>
      moved(by, heard).map(({ zones }) => zones.map(({ rootNote }) => rootNote))
    expect(moved(24)[0].notes[0]).toMatch(/up 2 octaves/)
    expect(moved(-3)[0].notes[0]).toMatch(/3 semitones under their names.*down/)
    expect(roots(-3)).toEqual([TWELVE.map((note) => note - 3)])
    // Where one alone could be heard, an octave is likely and three semitones are not.
    expect(roots(12, 1)).toEqual([TWELVE.map((note) => note + 12)])
    expect(roots(-3, 1)).toEqual([])
  })

  it('leaves out a file that disagrees with the rest, and says which', () => {
    const wrong = (sure: number) =>
      recording('Felt/Felt Piano E4.wav', 71, {
        number: 40,
        heard: { pitch: { value: 71, sure } },
      })
    const [piano] = findInstruments([...twelve, wrong(0.9)])
    expect(piano.zones).toHaveLength(12)
    expect(piano.zones.some((zone) => zone.sound === wrong(0.9).id)).toBe(false)
    expect(piano.notes).toHaveLength(1)
    expect(piano.notes[0]).toMatch(/Felt Piano E4/)
    expect(piano.notes[0]).toMatch(/B4/)
    // What was hardly heard is no reason to.
    expect(findInstruments([...twelve, wrong(0.6)])[0].zones).toHaveLength(13)
  })

  it('names five of the files it leaves out, and counts the others', () => {
    const wrong = Array.from({ length: 7 }, (_, i) =>
      recording(`Felt/Felt Piano ${noteName(37 + 3 * i)}.wav`, 42 + 3 * i, { number: 40 + i }),
    )
    const [piano] = findInstruments([...twelve, ...wrong])
    expect(piano.zones).toHaveLength(12)
    expect(piano.notes[0].match(/"/g)).toHaveLength(10)
    expect(piano.notes[0]).toMatch(/ and 2 more\.$/)
  })

  it('takes labels that look like notes for no notes, heard or not', () => {
    const pitches = [61, 44, null, 70, null, 53, null, null]
    const labels = pitches.map((pitch, number) =>
      recording(`Hits/Hit ${'ABCD'[number % 4]}${1 + Math.floor(number / 4)}.wav`, pitch, {
        number,
      }),
    )
    expect(findInstruments(labels)).toEqual([])
  })

  it('tells a number in the name from one that counts the files or says the note again', () => {
    const named = (name: (note: number, i: number) => string) =>
      findInstruments(
        TWELVE.map((note, number) => recording(`Set/${name(note, number)}.wav`, note, { number })),
      ).map((found) => [found.name, found.zones.length])
    const padded = (number: number) => String(number).padStart(3, '0')
    expect(named((note) => `Cello 3 ${noteName(note)}`)).toEqual([['Cello 3', 12]])
    expect(named((note) => `Synth 24 ${noteName(note)}`)).toEqual([['Synth 24', 12]])
    expect(named((note) => `Cello ${padded(note)} ${noteName(note)}`)).toEqual([['Cello', 12]])
    expect(named((note) => `${noteName(note)}_${note + 12}_Cello`)).toEqual([['Cello', 12]])
    expect(named((note, i) => `${padded(i)} Cello ${noteName(note)}`)).toEqual([['Cello', 12]])
    // Two guitars in one folder, told apart by a number at the start.
    expect(named((note, i) => `${i % 2 === 0 ? '6' : '12'} String ${noteName(note)}`)).toEqual([
      ['12 String', 6],
      ['6 String', 6],
    ])
    // Sounds that are numbered, each in whatever note it has, are no instrument.
    expect(named((note, i) => `Bass ${((5 * i) % 12) + 1} ${noteName(note)}`)).toEqual([])
  })

  it('stays on the keyboard', () => {
    const ends = (notes: number[]) => {
      const [{ lowNote, highNote }] = findInstruments(
        notes.map((note, number) => recording(`Tone/Tone ${noteName(note)}.wav`, null, { number })),
      )
      return [lowNote, highNote]
    }
    expect(ends([9, 12, 16])).toEqual([0, 28])
    expect(ends([118, 122, 127])).toEqual([106, 127])
  })

  it('leaves out a letter alone in which no pitch was heard, and says so', () => {
    const letter = recording('Felt/Felt Piano E.wav', null, { number: 40 })
    const [piano] = findInstruments([...twelve, letter])
    expect(piano.zones).toHaveLength(12)
    expect(piano.notes).toEqual([expect.stringMatching(/octave.*"Felt Piano E"\.$/)])
  })

  it('takes the note that somebody said a file is over its name and what was heard', () => {
    const told = (name: string, pitch: number | null, by: 'person' | 'model') =>
      recording(`Felt/Felt Piano ${name}.wav`, pitch, {
        number: 40,
        corrections: [{ by, note: 64 }],
      })
    // Heard wrong, with nothing heard and no octave in the name, and named wrong.
    for (const sound of [
      told('E4', 71, 'person'),
      told('E', null, 'model'),
      told('G4', 67, 'person'),
    ]) {
      const [piano] = findInstruments([...twelve, sound])
      expect(piano.notes).toEqual([])
      expect(piano.zones).toHaveLength(13)
      expect(plays(piano, 64)).toEqual([sound.id])
    }
    // And what was heard wrong in it moves no others, in which nothing was heard.
    const unheard = TWELVE.map((note, number) =>
      recording(`Felt/Felt Piano ${noteName(note)}.wav`, null, { number }),
    )
    const letter = told('E', 71, 'person')
    const [piano] = findInstruments([...unheard, letter])
    expect(piano.notes).toEqual([])
    expect(plays(piano, 64)).toEqual([letter.id])
  })

  it('takes what somebody said of one file for no word on the others', () => {
    const unheard = TWELVE.map((note, number) =>
      recording(`Felt/Felt Piano ${noteName(note)}.wav`, null, { number }),
    )
    const told = recording('Felt/Felt Piano E4.wav', null, {
      number: 40,
      corrections: [{ by: 'person', note: 65 }],
    })
    const [piano] = findInstruments([...unheard, told])
    expect(piano.notes).toEqual([])
    expect(piano.zones).toHaveLength(13)
    expect(plays(piano, 65)).toEqual([told.id])
  })

  it('has a copy of a recording once', () => {
    const copy = recording('Felt/felt_piano_C2.wav', 36, { number: 0 })
    expect(findInstruments([...twelve, copy])[0].zones).toHaveLength(12)
  })

  it('believes the names where no pitch was heard, or hardly', () => {
    for (const pitch of [null, { value: 50, sure: 0.3 }]) {
      const unheard = TWELVE.map((note, number) =>
        recording(`Felt/Felt Piano ${noteName(note)}.wav`, null, { number, heard: { pitch } }),
      )
      expect(findInstruments(unheard)[0].zones.map((zone) => zone.rootNote)).toEqual(TWELVE)
    }
  })

  it('needs three different notes', () => {
    const path = (note: string, take: number) => `Felt/Felt Piano ${note} rr${take}.wav`
    const two = [
      recording(path('C3', 1), 48, { number: 1 }),
      recording(path('C3', 2), 48, { number: 2 }),
      recording(path('G3', 1), 55, { number: 3 }),
      recording(path('G3', 2), 55, { number: 4 }),
    ]
    expect(findInstruments(two)).toEqual([])
    expect(findInstruments([...two, recording(path('C4', 1), 60, { number: 5 })])).toHaveLength(1)
  })

  it('gives each layer its share of the velocities, in order', () => {
    const layers = ['ff', 'pp', 'mf']
    const sounds = [48, 55, 60].flatMap((note, i) =>
      layers.map((layer, j) =>
        recording(`Cello/Cello ${noteName(note)} ${layer}.wav`, note, { number: 10 * i + j }),
      ),
    )
    const [cello] = findInstruments(sounds)
    expect(cello.zones).toHaveLength(9)
    const [ff, pp, mf] = sounds
    const played = (velocity: number) => plays(cello, 48, velocity)
    expect([played(0), played(30)]).toEqual([[pp.id], [pp.id]])
    expect(played(64)).toEqual([mf.id])
    expect([played(100), played(127)]).toEqual([[ff.id], [ff.id]])
    for (let velocity = 0; velocity < 128; velocity += 1) {
      expect(played(velocity)).toHaveLength(1)
    }
  })

  it('knows how hard it was played by the words for it as well', () => {
    const layers = ['fortissimo', 'piano', 'pianissimo', 'mezzo-piano', 'forte']
    const sounds = [60, 64, 67].flatMap((note, i) =>
      layers.map((layer, j) =>
        recording(`flute/flute_${noteName(note)}_1_${layer}_normal.wav`, note, {
          number: 10 * i + j,
        }),
      ),
    )
    const found = findInstruments(sounds)
    expect(found).toHaveLength(1)
    expect(found[0].family.value).toBe('winds')
    const [ff, p, pp, mp, f] = sounds
    const played = [10, 40, 64, 90, 120].map((velocity) => plays(found[0], 60, velocity))
    expect(played).toEqual([[pp.id], [p.id], [mp.id], [f.id], [ff.id]])
  })

  it('is the same instrument whichever order its files come in', () => {
    // Two takes of each note that no number tells apart, so nothing but their order is left.
    const pairs = [48, 55, 60].flatMap((note, i) =>
      ['Cello', 'cello'].map((name, j) =>
        recording(`Cello/${name} ${noteName(note)}.wav`, note, { number: 10 * i + j }),
      ),
    )
    const [cello] = findInstruments(pairs)
    expect(cello.zones).toHaveLength(6)
    expect(findInstruments([...pairs].reverse())).toEqual([cello])
  })

  it('plays takes of one note in turn', () => {
    const sounds = [48, 55, 60].flatMap((note, i) =>
      [10, 2, 1].map((take) =>
        recording(`Cello/Cello ${noteName(note)}_rr${take}.wav`, note, { number: 20 * i + take }),
      ),
    )
    const [cello] = findInstruments(sounds)
    const turns = cello.zones.map(({ rootNote, turn }) => [rootNote, turn?.position, turn?.of])
    expect(turns).toEqual([48, 55, 60].flatMap((note) => [1, 2, 3].map((take) => [note, take, 3])))
    // The tenth take comes after the second.
    expect(cello.zones[2].sound).toBe(sounds[0].id)
    expect(new Set(cello.zones.map(({ turn }) => turn?.group)).size).toBe(3)
    // One take alone has no turn to wait for.
    expect(findInstruments(twelve)[0].zones.every(({ turn }) => turn === undefined)).toBe(true)
  })

  it('keeps apart what is named apart, or lies apart', () => {
    const notes = [48, 55, 60]
    const all = ['Violin/Sus', 'Violin/Pizz', 'Viola/Sus'].flatMap((path, i) =>
      notes.map((note, j) =>
        recording(`${path} ${noteName(note)}.wav`, note, { number: 10 * i + j }),
      ),
    )
    const found = findInstruments(all)
    expect(found.map(({ name }) => name).sort()).toEqual(['Pizz', 'Sus', 'Sus'])
    expect(new Set(found.map(({ id }) => id)).size).toBe(3)
    // One path in two of the person's folders is two places.
    const [first, ...rest] = all.slice(0, 3)
    const [place] = first.places
    const elsewhere = { ...first, places: [{ ...place, folder: 'more packs' }] }
    expect(findInstruments([first, ...rest])).toHaveLength(1)
    expect(findInstruments([elsewhere, ...rest])).toEqual([])
  })

  it('is named for its folder where the files are named by note alone', () => {
    const sounds = [48, 55, 60].map((note, number) =>
      recording(`Music Boxes/Small One/${noteName(note)}.wav`, note, { number }),
    )
    expect(findInstruments(sounds)[0].name).toBe('Small One')
  })

  it('takes the octave of a letter alone from what was heard, and labels for nothing', () => {
    const letters = (pitches: number[]) =>
      ['A', 'B', 'C'].map((letter, number) =>
        recording(`Bells/Bell ${letter}.wav`, pitches[number], { number }),
      )
    const [bells] = findInstruments(letters([57, 71, 48]))
    expect(bells.zones.map((zone) => zone.rootNote)).toEqual([48, 57, 71])
    expect(bells.notes).toEqual([])
    expect(findInstruments(letters([66, 66, 65]))).toEqual([])
  })

  it('makes no instrument of loops that are named for their key', () => {
    const riffs = (name: string) =>
      [48, 55, 60].map((note, number) =>
        recording(`Riffs/${name} ${noteName(note)}.wav`, note, { number }),
      )
    expect(findInstruments(riffs('Bass'))).toHaveLength(1)
    expect(findInstruments(riffs('Bass Loop'))).toEqual([])
    expect(findInstruments(riffs('Bass 120bpm'))).toEqual([])
  })

  it('leaves out files that are away, unless all of them are', () => {
    const away = (sound: LibrarySound): LibrarySound => ({
      ...sound,
      places: sound.places.map((place) => ({ ...place, away: true })),
    })
    const [first, ...rest] = twelve
    expect(findInstruments([away(first), ...rest])[0].zones).toHaveLength(11)
    expect(findInstruments(twelve.map(away))[0].zones).toHaveLength(12)
  })

  it('repeats a held note where its file says', () => {
    const loop = { startFrame: 5000, endFrame: 40000 }
    const sounds = [48, 55, 60].map((note, number) =>
      recording(`Cello/Cello ${noteName(note)}.wav`, note, { number, facts: { loop } }),
    )
    expect(findInstruments(sounds)[0].zones.map((zone) => zone.loop)).toEqual([loop, loop, loop])
  })

  it('is of the family that most of its sounds are', () => {
    const corrections = [{ by: 'person' as const, family: 'bell' as const }]
    const sounds = twelve.map((sound, number) =>
      number < 9
        ? recording(`Felt/Felt Piano ${noteName(TWELVE[number])}.wav`, TWELVE[number], {
            number,
            corrections,
          })
        : sound,
    )
    expect(findInstruments(sounds)[0].family).toMatchObject({ value: 'bell', from: 'person' })
    // Whichever of them comes first.
    for (const odd of sounds.keys()) {
      const all = sounds.map((sound, number) => {
        const value = number === odd ? ('pad' as const) : ('bell' as const)
        return { ...sound, family: { value, from: 'sound' as const, sure: 0.5 } }
      })
      // Eleven of the twelve are half sure of it.
      expect(findInstruments(all)[0].family).toMatchObject({ value: 'bell', sure: 0.46 })
    }
  })

  it('has the tags that all of its sounds have', () => {
    const tagged = twelve.map((sound, number) => ({
      ...sound,
      tags: number === 0 ? ['soft', 'mine'] : ['mine', 'old'],
    }))
    expect(findInstruments(tagged)[0].tags).toEqual(['mine'])
  })
})

describe('a file that says how sounds fit together', () => {
  /** A folder of sounds and texts, and what was asked of it. */
  function folder(sounds: Record<string, LibrarySound>, texts: Record<string, string> = {}) {
    const asked: string[] = []
    const from =
      <T>(all: Record<string, T>) =>
      (path: string): Promise<T | undefined> => {
        asked.push(path)
        return Promise.resolve(Object.hasOwn(all, path) ? all[path] : undefined)
      }
    const sound = from(sounds)
    return { asked, include: from(texts), sound: ({ beside = '' }: NamedSound) => sound(beside) }
  }
  const made = (path: string, number: number, making: Making = {}) =>
    madeSound(path, { ...making, number, seconds: 2 })
  const sounds = {
    'Takes/C3_pp.wav': made('C3_pp.wav', 1),
    'Takes/C3_ff.wav': made('C3_ff.wav', 2),
    'Takes/G3_pp.wav': made('G3_pp.wav', 3),
    'Takes/G3_ff.wav': made('G3_ff.wav', 4),
  }
  const instrumentOf = (read: MadeInstrument): LibraryInstrument => {
    if (!('zones' in read)) throw new Error(JSON.stringify(read))
    return read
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

  it('takes the loop of a held note from the sound where the file gives no points', async () => {
    const loop = { startFrame: 1000, endFrame: 50000 }
    const host = folder({
      'held.wav': made('held.wav', 1, { facts: { loop } }),
      'plain.wav': made('plain.wav', 2),
    })
    const text = [
      '<global> loop_mode=loop_continuous',
      '<region> sample=held.wav key=60',
      '<region> sample=plain.wav key=62',
    ].join('\n')
    const read = instrumentOf(await readInstrumentFile(text, 'sfz', host, 'Held'))
    expect(read.zones.map((zone) => zone.loop)).toEqual([
      loop,
      // All of its two seconds at 44.1 kHz.
      { startFrame: 0, endFrame: 88200 },
    ])
    expect(read.notes).toEqual([])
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

  it('says what of the way it is played is not kept', async () => {
    const said = async (opcodes: string) => {
      const text = `<region> sample=Takes/C3_pp.wav key=48 ${opcodes}`
      const read = await readInstrumentFile(text, 'sfz', folder(sounds), 'Cello')
      return instrumentOf(read).notes.join(' ')
    }
    expect(await said('')).toBe('')
    expect(await said('ampeg_attack=0.2')).toMatch(/not kept: its attack\.$/)
    expect(await said('ampeg_release=2')).toMatch(/not kept: its release\.$/)
    expect(await said('pitch_keytrack=0')).toMatch(/pitch that stays on every key/)
    const ends = 'loop_mode=loop_sustain loop_start=100 loop_end=9000'
    expect(await said(ends)).toMatch(/loops that end with the key/)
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
