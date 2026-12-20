import { describe, expect, it } from 'vitest'
import { type JsonObject, type JsonValue } from '../../core/json'
import { applyChange } from '../change'
import { issueLine } from '../issues'
import { changePiece } from '../piece/change'

const BASE: JsonObject = {
  parts: {
    piano: { sound: 'felt-piano', level: -2 },
    bass: { sound: 'string-bass' },
    kick: { sound: 'drum-kit' },
    wide: { sound: 'dusk', role: 'pad' },
  },
  groups: { 'low end': { level: 1 } },
  spaces: { 'big hall': { device: 'hall-reverb', level: -3 } },
  motifs: { tune: 'D4:1 F4:1' },
  sections: {
    Verse: { bars: 4, play: { piano: 'tune', bass: 'D2:4' }, moves: { 'piano.level': [-6, 0] } },
    Out: { like: 'Verse' },
  },
}

const changed = (change: JsonObject, base = BASE): { document: JsonObject; said: string[] } => {
  const { document, issues } = changePiece(base, change)
  return { document, said: issues.map((issue) => `${issue.kind}: ${issueLine(issue)}`) }
}

describe('a name in a change that is written a little otherwise', () => {
  it('is the one that is there, and that is said', () => {
    const cases: [field: string, asked: string, is: string, value: JsonValue][] = [
      ['parts', 'Piano', 'piano', { level: -4 }],
      ['groups', 'Low-End', 'low end', { level: 2 }],
      ['spaces', 'BigHall', 'big hall', { level: -8 }],
      ['motifs', 'Tüne', 'tune', 'A4:2'],
      ['sections', 'out', 'Out', { chords: 'Dm | Gm | C | F' }],
    ]
    for (const [field, asked, is, value] of cases) {
      const { document, said } = changed({ [field]: { [asked]: value } })
      expect(document, field).toEqual(changed({ [field]: { [is]: value } }).document)
      expect(Object.keys(document[field] as JsonObject)).toEqual(
        Object.keys(BASE[field] as JsonObject),
      )
      const one = field.slice(0, -1)
      expect(said).toEqual([
        `mended: ${field}.${asked}: was read as ${is}, as the ${one} is called`,
      ])
    }
  })

  it('is a new thing where one of the signs a name can hold tells the two apart', () => {
    const cases: [field: string, name: string, value: JsonValue][] = [
      ['parts', 'piano+', { sound: 'flute', level: -4 }],
      ['parts', 'pi.ano', { sound: 'flute' }],
      ['groups', 'low&end', { level: 2 }],
      ['spaces', 'big_hall', { device: 'plate-reverb' }],
      ['motifs', "tune'", 'A4:2'],
      ['sections', "Verse'", { like: 'Verse', tempo: 60 }],
    ]
    for (const [field, name, value] of cases) {
      const { document, said } = changed({ [field]: { [name]: value } })
      const all = { ...(BASE[field] as JsonObject), [name]: value }
      expect([document, said], name).toEqual([{ ...BASE, [field]: all }, []])
    }
    // A mark that makes another letter is no accent: these are two words.
    const other = changed({ motifs: { がき: 'A4:2' } }, { ...BASE, motifs: { かき: 'D4:2' } })
    expect(other.document.motifs).toEqual({ かき: 'D4:2', がき: 'A4:2' })
    // What a section says of such a part is said of that part, and is refused where there is none.
    const verse = {
      play: { 'piano+': 'A4:4', piano: "tune'" },
      pedal: { 'piano+': 'bars' },
      moves: { 'piano+.level': 3, 'big_hall.level': -6 },
    }
    const { document, said } = changed({ sections: { Verse: verse }, motifs: { "tune'": 'A4:2' } })
    expect(document.sections).toMatchObject({ Verse: verse })
    expect(said).toEqual([])
  })

  it('is a new section where it is like the one that it would be read as', () => {
    const cases: [change: JsonObject, name: string][] = [
      [{ verse: { like: 'Verse', play: { bass: 'off' } } }, 'verse'],
      // By way of another one, which is like that.
      [{ 'ver-se': { like: 'Out' } }, 'ver-se'],
      [{ OUT: { like: 'Coda' }, Coda: { like: 'Out', tempo: 60 } }, 'OUT'],
    ]
    for (const [sections, name] of cases) {
      const { document, said } = changed({ sections })
      expect([document, said], name).toEqual([applyChange(BASE, { sections }), []])
    }
    // Like any other it is the one that is there, and so it is where it says that it is like itself.
    const other = changed({ sections: { OUT: { like: 'Verse' } } })
    expect(other.said).toEqual([expect.stringContaining('OUT: was read as Out')])
    const itself = changed({ sections: { OUT: { like: 'OUT' } } })
    expect(itself.document.sections).toMatchObject({ Out: { like: 'Out' } })
  })

  it('is so too where it names a sound of its own, or is to go', () => {
    const other = changed({ parts: { PIANO: { sound: 'harp', level: 0 } } })
    expect((other.document.parts as JsonObject).piano).toEqual({ sound: 'harp', level: 0 })
    const gone = changed({ parts: { Piano: null } })
    expect(Object.keys(gone.document.parts as JsonObject)).toEqual(['bass', 'kick', 'wide'])
    expect(gone.said).toEqual([
      'mended: parts.Piano: was read as piano, as the part is called',
      'mended: parts: "piano" went, with all that the sections play, pedal and move of it',
    ])
  })

  it('is taken for nothing where more than one could be meant', () => {
    const two = { ...BASE, parts: { 'pad 1': { sound: 'dusk' }, 'Pad-1': { sound: 'harp' } } }
    const stays = 'wrong: parts.pad1: is not in it, and names no sound, which a new part needs.'
    const { document, said } = changed({ parts: { pad1: { level: -4 } } }, two)
    expect(document).toEqual(two)
    expect(said).toEqual([`${stays} It has pad 1 and Pad-1. Nearest: pad 1, Pad-1.`])
    // The change says something of the one that is there as well, so the other is none of it.
    const both = changed({ parts: { piano: { level: -4 }, Piano: { level: -8 } } })
    expect(both.document.parts).toMatchObject({ piano: { level: -4 } })
    expect(both.said).toEqual([expect.stringContaining('wrong: parts.Piano: is not in it, and')])
    const twice = changed({ parts: { PIANO: { level: -4 }, Piano: { level: -8 } } })
    expect(twice.document).toEqual(BASE)
    expect(twice.said).toHaveLength(2)
    // One that is there is that one, whatever else is written like it.
    expect(changed({ parts: { 'pad 1': { level: -4 } } }, two).said).toEqual([])
  })

  it('is read so in what a section says of its parts and of what moves', () => {
    const { document, said } = changed({
      sections: {
        verse: {
          play: { Piano: 'A4:4', WIDE: { hold: 'D3' } },
          pedal: { Piano: 'bars' },
          moves: {
            'Piano.level': 3,
            'Big Hall.level': -6,
            'Low end.tape.drive': 1,
            'Mix.level': 1,
          },
        },
      },
    })
    expect(document.sections).toMatchObject({
      Verse: {
        play: { piano: 'A4:4', bass: 'D2:4', wide: { hold: 'D3' } },
        pedal: { piano: 'bars' },
        moves: { 'piano.level': 3, 'big hall.level': -6, 'low end.tape.drive': 1, 'mix.level': 1 },
      },
    })
    expect(said).toEqual([
      'mended: sections.verse: was read as Verse, as the section is called',
      'mended: sections.Verse.play.Piano: was read as piano, as the part is called',
      'mended: sections.Verse.play.WIDE: was read as wide, as the part is called',
      'mended: sections.Verse.pedal.Piano: was read as piano, as the part is called',
      'mended: sections.Verse.moves.Piano.level: was read as piano.level, as the part is called',
      'mended: sections.Verse.moves.Big Hall.level: was read as big hall.level, as the space is called',
      'mended: sections.Verse.moves.Low end.tape.drive: was read as low end.tape.drive, as the group is called',
      'mended: sections.Verse.moves.Mix.level: was read as mix.level, as the mix is called',
    ])
  })

  it('is so wherever the same change names that thing', () => {
    const { document, said } = changed({
      parts: {
        bass: { send: { 'Big Hall': -9 }, duck: ['KICK'] },
        wide: { duck: { by: 'Piano', down: 6 } },
        KICK: { group: 'Low End' },
        Piano: { level: -4 },
      },
      groups: { 'Low End': { level: 2 } },
      spaces: { 'Big Hall': { level: -8 } },
      motifs: { Tune: 'A4:2' },
      sections: {
        verse: { play: { piano: ['Tune', { motif: 'Tune', at: 4 }], bass: 'Tune' } },
        Coda: { like: 'verse' },
      },
    })
    expect(document).toMatchObject({
      parts: {
        bass: { send: { 'big hall': -9 }, duck: ['kick'] },
        wide: { duck: { by: 'piano', down: 6 } },
        kick: { group: 'low end' },
      },
      motifs: { tune: 'A4:2' },
      sections: {
        Verse: { play: { piano: ['tune', { motif: 'tune', at: 4 }], bass: 'tune' } },
        Coda: { like: 'Verse' },
      },
    })
    // It is said once of each, where it stands by its name.
    expect(said.map((line) => line.replace(/ was read as .*/, ''))).toEqual([
      ...['mended: parts.KICK:', 'mended: parts.Piano:', 'mended: groups.Low End:'],
      ...['mended: spaces.Big Hall:', 'mended: motifs.Tune:', 'mended: sections.verse:'],
    ])
  })

  it('is no field of what a part plays or makes room for, which can be called as a name is', () => {
    const base = applyChange(BASE, { motifs: { Up: 'D4:1' }, parts: { Down: 'harp' } })
    const change = {
      motifs: { up: 'A4:2' },
      parts: {
        ...{ down: { level: -3 }, KICK: { level: 1 } },
        bass: { duck: { by: 'down', down: 6 } },
        // A drum of a kit has its own name, whatever a part is called.
        wide: { duck: { by: 'KICK', voice: 'KICK' } },
      },
      sections: { Verse: { play: { piano: { motif: 'up', up: 2 }, bass: { hold: 0.5, up: 1 } } } },
    }
    const { document } = changed(change, base as JsonObject)
    expect(document).toMatchObject({
      motifs: { Up: 'A4:2' },
      parts: {
        bass: { duck: { by: 'Down', down: 6 } },
        wide: { duck: { by: 'kick', voice: 'KICK' } },
      },
      sections: { Verse: { play: { piano: { motif: 'Up', up: 2 }, bass: { hold: 0.5, up: 1 } } } },
    })
  })

  it('is read there by the parts that the piece has with the change in it', () => {
    const flute = { sound: 'flute' }
    const { document, said } = changed({
      parts: { Flute: flute, piano: null },
      sections: { Verse: { play: { flute: 'A5:4', Piano: 'A4:4' } } },
    })
    expect(document).toMatchObject({
      parts: { Flute: flute },
      sections: { Verse: { play: { Flute: 'A5:4', Piano: 'A4:4' } } },
    })
    expect(said).toEqual([
      'mended: sections.Verse.play.flute: was read as Flute, as the part is called',
      'mended: parts: "piano" went, with all that the sections play, pedal and move of it',
    ])
    // Where the change takes all the groups away none of them is meant.
    const none = { groups: null, sections: { Verse: { moves: { 'Low End.level': 1 } } } }
    expect(changed(none).said).toEqual([])
  })

  it('is no other one there where what stands before a dot is there as it is', () => {
    const base = applyChange(BASE, { groups: { 'Bass.tape': { level: 1 } } }) as JsonObject
    const drive = { sections: { Verse: { moves: { 'bass.tape.drive': 1 } } } }
    const { document, said } = changed(drive, base)
    expect(document.sections).toMatchObject(drive.sections)
    expect(said).toEqual([])
  })

  describe('in the form', () => {
    /** What the form of a piece with these sections becomes, and what is said of it. */
    const formed = (names: string, form: JsonValue, sections = {}): [JsonValue, string[]] => {
      const there = names.split(', ').map((name) => [name, { bars: 1 }] as const)
      const base = { ...BASE, sections: Object.fromEntries(there), form: ['Out'] }
      const { document, said } = changed({ form, sections }, base)
      return [document.form, said]
    }
    const said = (asked: string, name: string): string =>
      `mended: form: "${asked}" was read as ${name}, as the section is called`
    const two = 'Verse 1, Verse 2, Out'

    it('is read so as one of a list and wherever it stands in a text, and is said once', () => {
      const [one, other] = [said('Verse-1', 'Verse 1'), said('verse2', 'Verse 2')]
      expect(formed(two, ['Verse-1', 'Out', 'Verse-1'])).toEqual([
        ['Verse 1', 'Out', 'Verse 1'],
        [one],
      ])
      expect(formed(two, 'Verse-1 x2, verse2*2 - Out')).toEqual([
        'Verse 1 x2, Verse 2*2 - Out',
        [one, other],
      ])
      expect(formed(two, ['Verse-1x2-verse2', 'OUT'])).toEqual([
        ['Verse 1x2-Verse 2', 'OUT'],
        [one, other],
      ])
      // A form is read whatever its capitals are, and what cannot be read is refused by its own name alone.
      expect(formed(two, 'out Verse-1')).toEqual(['out Verse 1', [one]])
      expect(formed(two, ['Verse-1 Bridge', 7])).toEqual([['Verse 1 Bridge', 7], [one]])
      expect(formed('Café, Verse 1', 'Café Crème Verse-1')).toEqual(['Café Crème Verse 1', [one]])
      expect(formed('Café, Cancion', 'Cafe x2 - Canción')).toEqual([
        'Café x2 - Cancion',
        [said('Cafe', 'Café'), said('Canción', 'Cancion')],
      ])
      expect(formed('Olé, Ole 2', 'ole-2 Ole | Olé')).toEqual([
        'Ole 2 Olé | Olé',
        [said('ole-2', 'Ole 2'), said('Ole', 'Olé')],
      ])
      expect(formed('Ole, Out', ['Olé', 'Out'])).toEqual([['Ole', 'Out'], [said('Olé', 'Ole')]])
    })

    it('is that of a section as they are once the change is made', () => {
      const sections = { 'Verse-2': { tempo: 80 }, 'Big end': { like: 'Out' } }
      expect(formed(two, 'Verse-2 big-end', sections)).toEqual([
        'Verse 2 Big end',
        // What was said of the section is not said of the form as well.
        ['mended: sections.Verse-2: was read as Verse 2, as the section is called'].concat(
          said('big-end', 'Big end'),
        ),
      ])
      expect(formed(two, 'Verse-1 Verse-2', { 'Verse 2': null })[0]).toBe('Verse 1 Verse-2')
    })

    it('is the longest one, and none where it can be read as it stands or by others', () => {
      expect(formed('Verse, Verse 2, Out', 'Verse Verse-2 Out')).toEqual([
        'Verse Verse 2 Out',
        [said('Verse-2', 'Verse 2')],
      ])
      const cases: [names: string, form: string][] = [
        [two, 'verse 2 OUT x2'],
        ['Verse, A, Verse A', 'Verse-A Bridge'],
        ['Verse 1, A, Verse 1 A', 'Verse-1 A'],
        ['Verse, Verse break, Break out', 'Verse-break out'],
        ['A, B, a-ba', 'ABA'],
        ['pad 1, Pad-1', 'pad1'],
        // A name within another word is none.
        [two, 'Reverse-2'],
        [two, 'Verse-2b'],
        ['Out', 'Coda'],
      ]
      for (const [names, form] of cases) expect(formed(names, form), form).toEqual([form, []])
    })
  })
})

describe('a name in a change that is not there', () => {
  it('is refused with what is there, where it lacks what a new one needs, and stays out', () => {
    const { document, said } = changed({ parts: { pad: { level: -4 }, bass: { level: 1 } } })
    expect(document).toEqual(changed({ parts: { bass: { level: 1 } } }).document)
    expect(said).toEqual([
      'wrong: parts.pad: is not in it, and names no sound, which a new part needs. It has piano, bass, kick and wide, which is its pad.',
    ])
    const refused = (change: JsonObject): string[] => {
      const { document, said } = changed(change)
      expect(document).toEqual(BASE)
      return said
    }
    expect(refused({ parts: { paino: { sound: null, level: -4 } } })).toEqual([
      'wrong: parts.paino: is not in it, and names no sound, which a new part needs. It has piano, bass, kick and wide. Nearest: piano.',
    ])
    expect(refused({ sections: { Coda: { tempo: 60 } } })).toEqual([
      'wrong: sections.Coda: is not in it, and says neither its bars nor what it is like, as a new section does. It has Verse and Out.',
    ])
    expect(refused({ spaces: { hall: { level: -9 } } })).toEqual([
      'wrong: spaces.hall: is not in it, and names no device, which a new space needs. It has big hall. Nearest: big hall.',
    ])
  })

  it('is told where it was to go, since nothing went', () => {
    const { document, said } = changed({ parts: { pad: null, bass: null }, spaces: { room: null } })
    expect(document).toEqual(changed({ parts: { bass: null } }).document)
    expect(said).toEqual([
      'mended: parts.pad: is not in it, so null takes nothing away. It has piano, bass, kick and wide, which is its pad.',
      'mended: spaces.room: is not in it, so null takes nothing away. It has big hall.',
      'mended: parts: "bass" went, with all that the sections play, pedal and move of it',
    ])
  })

  it('names the part that is what was asked for, where one alone is that', () => {
    const its = (asked: string, parts: JsonObject): string => {
      const [said] = changed({ parts: { [asked]: { level: -4 } } }, { ...BASE, parts }).said
      return said.replace(/^.* It has /, '')
    }
    const parts = { left: 'felt-piano', wide: { sound: 'dusk' }, bow: { sound: 'lib:abc' } }
    // By its sound, by the name it has, and by its role where it says that.
    expect(its('keys', parts)).toBe('wide, bow and left, which is its chords.')
    expect(its('Pad 2', parts)).toBe('left, bow and wide, which is its pad.')
    expect(its('tune', { ...parts, lead: { sound: 'lib:abd' } })).toBe(
      'left, wide, bow and lead, which is its lead.',
    )
    expect(its('tune', parts)).toBe('left, wide and bow.')
    expect(its('pad', { ...parts, high: { sound: 'lib:abd', role: 'pad' } })).toBe(
      'left, wide, bow and high.',
    )
  })

  it('is a new one where it has what that needs, or where there are none yet', () => {
    const change = {
      parts: { harp: 'harp', keys: { preset: 'Ember tine keys' } },
      spaces: { room: { device: 'plate-reverb' } },
      groups: { all: { level: -1 } },
      motifs: { reply: 'A4:2' },
      sections: { B: { like: 'Verse' }, C: { bars: 2 }, D: { chords: 'Dm' } },
    }
    const { document, said } = changed(change)
    expect(document).toMatchObject(change)
    expect(said).toEqual([])
    const none = changed({ spaces: { hall: { level: -9 } } }, { parts: BASE.parts })
    expect(none.document.spaces).toEqual({ hall: { level: -9 } })
    expect(none.said).toEqual([])
  })

  it('changes nothing of what it was handed', () => {
    const change = {
      parts: { Piano: { level: -4 }, pad: { level: 1 } },
      sections: { verse: { play: { Piano: 'D4:4' }, moves: { 'Piano.level': 1 } } },
    }
    const before = structuredClone([BASE, change])
    changed(change)
    expect([BASE, change]).toEqual(before)
  })
})
