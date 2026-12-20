// What there is to put right in the music of a bank, and that doing what each line says puts
// it right. Nothing is rendered: all of it is known from what is written.

import { describe, expect, it } from 'vitest'
import { type JsonObject, type JsonValue } from '../../core/json'
import { type GameBank } from '../../game/types'
import { applyChange } from '../change'
import { thingsOf } from '../game/things'
import { toMend } from '../game/to-mend'
import { type ToMend } from '../report/game'
import { hostOf } from './tools-support'

const PIANO = { sound: 'felt-piano', role: 'lead' }

/** A bar lasts for a second. In each section the tune has a note of its own in every bar, over a bass. */
const piece = (form: string, bars: number, more: JsonObject = {}): JsonObject => {
  const names = [...new Set(form.split(' '))]
  const line = (first: number): string =>
    Array.from({ length: bars }, (_, bar) => `${'CDEFGAB'[(first + bar) % 7]}4:4`).join(' | ')
  return {
    ...{ tempo: 240, form, parts: { tune: PIANO, bass: { sound: 'string-bass' } }, ...more },
    sections: Object.fromEntries(
      names.map((name, i) => [
        name,
        { bars, play: { tune: line(i), bass: line(i + 2).replaceAll('4:', '2:') } },
      ]),
    ),
  }
}
/** Music that nothing is wrong with: a round of over a minute, in sections of six seconds. */
const LONG = piece('A B A C A B A D A B A', 6)
const at = (level: number | undefined, its = LONG): JsonObject => ({
  piece: its,
  ...(level !== undefined && { level }),
})

const mendsOf = async (bank: JsonObject): Promise<ToMend[]> => {
  const { things, issues } = await thingsOf(bank as unknown as GameBank, hostOf())
  expect(issues.filter(({ kind }) => kind === 'wrong')).toEqual([])
  const mends = await toMend(bank as unknown as GameBank, things)
  // Whoever sent the bank whole writes a change into it by hand, and a bank takes no null.
  expect(JSON.stringify(mends)).not.toContain('null')
  return mends
}
const told = async (bank: JsonObject): Promise<string[]> =>
  (await mendsOf(bank)).map(({ said }) => said)
/** The bank with the changes of all lines made to it, each as it is written. */
const obeyed = (bank: JsonObject, mends: readonly ToMend[]): JsonObject =>
  mends.reduce((its, { change = {} }) => applyChange(its, change) as JsonObject, bank)

describe('a danger that is no louder than the calm', () => {
  it('is told with the level that brings the calm 6 dB under it, once', async () => {
    const bank = { music: { calm: at(undefined), storm: at(undefined) } }
    const mends = await mendsOf(bank)
    expect(mends).toEqual([
      {
        said: 'music.storm: It is a danger by its name, and no louder than music.calm. All pieces come out equally loud, so music.calm is to be 6 dB under it in the bank.',
        change: { music: { calm: { level: -6 } } },
      },
    ])
    expect(await told(obeyed(bank, mends))).toEqual([])
  })

  it.each<[string, JsonObject, JsonObject]>([
    [
      'counts from a level that is there',
      { calm: at(-6), storm: at(-6) },
      { calm: { level: -12 } },
    ],
    [
      'and from how loud a piece is asked to be',
      { calm: at(0, { ...LONG, mix: { loudness: -16 } }), storm: at(-2) },
      { calm: { level: -6 } },
    ],
    [
      'tells of one that is a little louder',
      { calm: at(0), storm: at(2) },
      { calm: { level: -4 } },
    ],
    [
      'is over every place',
      { village: at(0), wood: at(-1), boss_fight: at(0) },
      { village: { level: -6 }, wood: { level: -6 } },
    ],
    [
      'goes by the softer of two dangers',
      { cave: at(-2), chase: at(0), battle: at(-1) },
      { cave: { level: -7 } },
    ],
    [
      'knows a name that is written as one word',
      { calm: at(0), bossFight: at(0) },
      { calm: { level: -6 } },
    ],
    [
      'knows somebody who hunts, and more than one of them',
      { wandering: at(0), hunterNear: at(0), enemies: at(0) },
      { wandering: { level: -6 } },
    ],
    [
      'brings it under a softer danger too, which it would be beside otherwise',
      { calm: at(0), battle: at(0), storm: at(-4) },
      { calm: { level: -10 } },
    ],
    [
      'takes no music for calm that is soon left, lively or tense',
      {
        ...{ field: at(0), boss: at(0), victory: at(0), game_over: at(0), ending: at(0) },
        ...{ boss_won: at(0), horse_race: at(0), harvest_festival: at(0) },
        ...{ tension: at(0), stealth: at(0), escape: at(0) },
      },
      { field: { level: -6 } },
    ],
  ])('%s', async (_, music, change) => {
    const mends = await mendsOf({ music })
    expect(mends.map((each) => each.change)).toEqual([{ music: change }])
    expect(await told(obeyed({ music }, mends))).toEqual([])
  })

  it.each<[string, JsonObject]>([
    ['one piece', { storm: at(0) }],
    ['two of one mood', { morning: at(0), evening: at(0) }],
    ['three places', { village: at(0), wood: at(0), harbour: at(0) }],
    ['dangers alone', { chase: at(0), battle: at(0) }],
    ['a danger that is over the calm already', { calm: at(-3), storm: at(0) }],
    ['a danger that somebody made softer', { calm: at(0), storm: at(-2) }],
    ['a menu and a battle', { menu: at(0), battle: at(0) }],
    ['the time after a battle', { village: at(0), after_the_battle: at(0) }],
    ['a word that is only part of a name', { calm: at(0), brainstorming: at(0) }],
  ])('is nothing in a bank of %s', async (_, music) => {
    expect(await told({ music })).toEqual([])
  })

  it('is for the dial to say where one brings its layers in', async () => {
    const storm = { ...at(0), layers: { drums: { parts: ['bass'], when: { danger: 0.5 } } } }
    expect(await told({ dials: { danger: 0 }, music: { calm: at(0), storm } })).toEqual([])
  })
})

describe('music that comes again soon', () => {
  it('is told with a change after which it goes round in a minute, with nothing made up', async () => {
    const bank = { music: { hall: { piece: piece('A B A B', 7) } } }
    const mends = await mendsOf(bank)
    expect(mends).toEqual([
      {
        said: 'music.hall: All of it comes again after 14 s. That is enough for an alarm or a menu that is soon left, and what plays for ten minutes wants a minute or more.',
        change: {
          music: {
            hall: {
              piece: {
                sections: {
                  B2: { like: 'B', play: { tune: 'off' } },
                  A2: { like: 'A', play: { tune: 'off' } },
                },
                form: 'A B A B2 A B A2 B A B',
              },
            },
          },
        },
        how: 'What is new has one part out, so nothing is made up. Where you have more to say, give it notes of its own.',
      },
    ])
    expect(await told(obeyed(bank, mends))).toEqual([])
  })

  it('says what is enough for it once, and of an alarm and a menu nothing', async () => {
    const short = { piece: piece('A B', 5) }
    const [first, second, ...others] = await told({
      music: { hall: short, cave: short, menu: short, alarm: { ...short, level: 9 } },
    })
    expect(others).toEqual([])
    expect(first).toContain('music.hall: All of it comes again after 10 s. That is enough for')
    expect(second).toBe('music.cave: All of it comes again after 10 s.')
  })

  it('is so under half a minute, and not from there on', async () => {
    const hall = (tempo: number): JsonObject => ({
      hall: { piece: { ...piece('A B C', 10), tempo } },
    })
    expect(await told({ music: hall(241) })).toHaveLength(1)
    expect(await told({ music: hall(240) })).toEqual([])
  })

  it('is nothing where it is written to end', async () => {
    const its = piece('A B', 5)
    const end = { bars: 2, play: {} }
    const [says, rests] = [
      { ...its, loop: false },
      { ...its, form: 'A B end', sections: { ...(its.sections as JsonObject), end } },
    ]
    expect(await told({ music: { hall: { piece: its } } })).toHaveLength(1)
    expect(await told({ music: { hall: { piece: says } } })).toEqual([])
    expect(await told({ music: { hall: { piece: rests } } })).toEqual([])
  })

  it('has no part out without which nothing is played for a bar', async () => {
    const line = 'C4:4 | D4:4 | E4:4 | F4:4 | G4:4 | A4:4 | B4:4'
    const hall = (bass: JsonValue): JsonObject => ({
      piece: {
        ...piece('A B', 7),
        sections: Object.fromEntries(
          ['A', 'B'].map((name) => [name, { bars: 7, play: { tune: line, bass } }]),
        ),
      },
    })
    const outIn = async (bass: JsonValue): Promise<unknown> => {
      const [{ change }] = await mendsOf({ music: { hall: hall(bass) } })
      return (change as { music: { hall: { piece: JsonObject } } } | undefined)?.music.hall.piece
        .sections
    }
    // The bass alone would be one note, and then nothing until the section is over.
    expect(await outIn('C2:4 | r:4 | r:4 | r:4 | r:4 | r:4 | r:4')).toEqual({
      B2: { like: 'B', play: { bass: 'off' } },
      A2: { like: 'A', play: { bass: 'off' } },
    })
    expect(await outIn('C2:4 | D2:4 | r:1 E2:3 | F2:4 | G2:4 | A2:4 | B2:1 r:3')).toEqual({
      B2: { like: 'B', play: { tune: 'off' } },
      A2: { like: 'A', play: { tune: 'off' } },
    })
  })

  it('is told in words where one part is all there is, or a dial could leave nothing of a section', async () => {
    const alone = {
      ...piece('A B', 5),
      parts: { tune: PIANO },
      sections: { A: { bars: 5, play: { tune: 'C4:4' } }, B: { bars: 5, play: { tune: 'D4:4' } } },
    }
    const layered = {
      piece: piece('A B', 5),
      layers: { low: { parts: ['bass'], when: { night: 1 } } },
    }
    for (const hall of [{ piece: alone }, layered]) {
      const [mend] = await mendsOf({ dials: { night: 1 }, music: { hall } })
      expect(mend.change).toBeUndefined()
      expect(mend.how).toBe(
        'Write further sections with something new in each, and a longer "form".',
      )
    }
  })

  it('names the piece that the change goes to, where the bank has it by its name', async () => {
    const host = hostOf()
    await host.works.keep(
      {
        ...{
          kind: 'piece',
          title: 'Wide hall',
          document: { title: 'Wide hall', ...piece('A A', 10) },
        },
        report: { title: 'Wide hall' } as never,
      },
      [],
    )
    const bank: GameBank = { format: 1, music: { hall: { piece: 'wide-hall' } } }
    const [mend] = await toMend(bank, (await thingsOf(bank, host)).things)
    expect(mend.piece).toEqual({ of: 'hall', name: 'wide-hall@1' })
    // A whole row is heard again only after all six of them.
    expect(mend.change).toMatchObject({ form: 'A A2 A A3 A A2' })
  })
})

describe('music that is left late', () => {
  const other = { cave: { piece: LONG } }

  it('is told where another piece is waited for, with its bars in shorter sections', async () => {
    const hall = { piece: piece('A B C D', 16) }
    expect(await told({ music: { hall } })).toEqual([])
    const bank = { music: { ...other, hall } }
    const mends = await mendsOf(bank)
    // It holds for 0.8 s, then waits for all of a section, and 1.2 s go by before the next begins.
    expect(mends[0].said).toBe(
      'music.hall: It can only be left where a section ends, and each lasts 16 s: what the game asks for next begins up to 18 s later.',
    )
    expect(mends[0].how).toBe('Its bars are the same there, in shorter sections.')
    const its = (mends[0].change as { music: { hall: { piece: JsonObject } } }).music.hall.piece
    expect(its.form).toBe('A A2 B B2 C C2 D D2')
    expect(its.sections).toMatchObject({
      A: { bars: 8, play: { tune: 'C4:4 | D4:4 | E4:4 | F4:4 | G4:4 | A4:4 | B4:4 | C4:4' } },
      A2: { bars: 8, play: { tune: 'D4:4 | E4:4 | F4:4 | G4:4 | A4:4 | B4:4 | C4:4 | D4:4' } },
    })
    expect(await told(obeyed(bank, mends))).toEqual([])
  })

  it.each([
    [7.9, []],
    [8.1, ['music.hall']],
  ])('is so from eight seconds on, and not of sections of %s s', async (seconds, paths) => {
    const hall = { piece: { ...piece('A B C D', 2), tempo: 480 / seconds } }
    // Of the four of them all comes again after half a minute, so nothing is said of that.
    expect((await told({ music: { ...other, hall } })).map((said) => said.split(':')[0])).toEqual(
      paths,
    )
  })

  it('is for sections of one bar where a bar lasts for longer than that, and those are not told', async () => {
    const slow = (bars: number): JsonObject => ({ ...piece('A B C D', bars), tempo: 26 })
    const [mend, ...others] = await mendsOf({ music: { ...other, hall: { piece: slow(2) } } })
    expect(others).toEqual([])
    expect([mend.change, mend.how]).toEqual([
      undefined,
      'Write its bars as sections of one bar each.',
    ])
    expect(await told({ music: { ...other, hall: { piece: slow(1) } } })).toEqual([])
  })

  it('is one line with its short round, and a row of steps is cut with it', async () => {
    const bow = { bars: 10, chords: 'Dm | Bb | F | C | Dm | Bb | F | C | Gm | A' }
    const steps = {
      kick: 'x...x...x...x...',
      hat: Array.from({ length: 10 }, (_, i) => `${i % 2 ? 'x' : '.'}...x...x...x...`).join(' '),
    }
    const its = {
      ...{
        tempo: 240,
        form: 'A A',
        parts: { pad: { sound: 'slow-bloom-pad' }, kit: { sound: 'club-kit' } },
      },
      sections: { A: { ...bow, play: { pad: { follow: 'chords' }, kit: { steps } } } },
    }
    const bank = { music: { ...other, hall: { piece: its } } }
    const mends = await mendsOf(bank)
    expect(mends).toHaveLength(1)
    expect(mends[0].said).toMatch(
      /^music\.hall: All of it comes again after 10 s\. .* lasts 10 s: /,
    )
    const { sections } = (
      mends[0].change as { music: { hall: { piece: { sections: JsonObject } } } }
    ).music.hall.piece
    expect(sections.A2).toMatchObject({
      ...{ bars: 5, chords: 'Bb | F | C | Gm | A' },
      play: {
        pad: { follow: 'chords' },
        kit: {
          steps: {
            kick: 'x...x...x...x...',
            hat: 'x...x...x...x... ....x...x...x... x...x...x...x... ....x...x...x... x...x...x...x...',
          },
        },
      },
    })
    expect(await told(obeyed(bank, mends))).toEqual([])
  })

  it.each<[string, JsonObject]>([
    [
      'a note is tied over the line',
      { tune: 'C4:4 | D4:4~ | D4:4 | E4:4 | F4:4 | G4:4 | A4:4 | B4:4 | C4:4 | D4:4' },
    ],
    [
      'what is repeated stands around it',
      { tune: '(C4:4 | D4:4 | E4:4 | F4:4 | G4:4 | A4:4)*1 | A4:4 | B4:4 | C4:4 | D4:4' },
    ],
  ])('is told in words where %s', async (_, play) => {
    const its = {
      ...piece('A B C D', 10),
      sections: Object.fromEntries('ABCD'.split('').map((name) => [name, { bars: 10, play }])),
    }
    const [mend] = await mendsOf({ music: { ...other, hall: { piece: its } } })
    if (mend.change) {
      // It was cut where nothing goes over.
      expect(JSON.stringify(mend.change)).not.toMatch(/"~|~"/)
    } else expect(mend.how).toBe('Write its bars as more sections, of 8 s at most.')
  })

  it.each<[string, JsonObject]>([
    // Five bars of 2.5 s: two of them would be cut in the middle of the third.
    ['only single bars would be as long as each other', { ...piece('A B C D E', 5), tempo: 96 }],
    ['the change would be the piece written out once more', piece('A B C D E F G H', 16)],
    [
      'a note is as long as the last one before the cut',
      {
        ...piece('A B C D', 10),
        sections: Object.fromEntries(
          'ABCD'
            .split('')
            .map((name) => [name, { bars: 10, play: { tune: `${name}4:4${' | F4'.repeat(9)}` } }]),
        ),
      },
    ],
    [
      'another section that stays whole is like one that would be cut',
      {
        ...{ tempo: 120, form: 'A B C D', parts: { pad: { sound: 'slow-bloom-pad' } } },
        sections: {
          ...Object.fromEntries(
            [
              'Dm | Bb | F | C | Gm | A',
              'Gm | Dm | Bb | A | F | C',
              'F | C | Gm | Dm | Bb | A',
            ].map((chords, i) => [
              'ABC'[i],
              { bars: 6, chords, play: { pad: { follow: 'chords' } } },
            ]),
          ),
          D: { like: 'A', tempo: 240 },
        },
      },
    ],
  ])('is told in words where %s', async (_, its) => {
    const mends = await mendsOf({ music: { ...other, hall: { piece: its } } })
    expect(mends.map(({ change, how }) => [change, how])).toEqual([
      [undefined, 'Write its bars as more sections, of 8 s at most.'],
    ])
  })

  it('is told in words where a figure of a bar and a half would begin anew at each cut', async () => {
    const steps = { kick: 'x.......x.......x..x....' }
    const its = {
      ...{ tempo: 240, form: 'A B C D', parts: { tune: PIANO, kit: { sound: 'club-kit' } } },
      sections: Object.fromEntries(
        'ABCD'
          .split('')
          .map((name) => [name, { bars: 10, play: { tune: `${name}4:4 | r:4`, kit: { steps } } }]),
      ),
    }
    const mends = await mendsOf({ music: { ...other, hall: { piece: its } } })
    expect(mends.map(({ change, how }) => [change, how])).toEqual([
      [undefined, 'Write its bars as more sections, of 8 s at most.'],
    ])
  })
})

describe('a mix that makes room for a voice nobody has', () => {
  const door = { sound: 'door-creak' }
  it('is told with what puts it right, and only where the bank has music or a sting', async () => {
    const bank = { music: { calm: at(0) }, mix: { music: -10 } }
    const mends = await mendsOf(bank)
    expect(mends).toEqual([
      {
        said: 'mix: It has the music 10 dB under the rest. That makes room for a voice, and no line is in the bank.',
        change: { mix: { music: 0 } },
        how: 'Where somebody is to speak, put the lines into the bank instead.',
      },
    ])
    expect(await told(obeyed(bank, mends))).toEqual([])
    expect(await told({ sounds: { door }, mix: { music: -10 } })).toEqual([])
  })
})

describe('a mix with the rest turned up over the music', () => {
  it.each<[string, JsonObject, JsonObject]>([
    ['the effects', { effects: 6 }, { effects: 0 }],
    [
      'the effects, over music that is turned down',
      { effects: 4, music: -4 },
      { effects: 0, music: 0 },
    ],
    ['the ambience', { ambience: 6, effects: -2 }, { ambience: 0 }],
  ])(
    'is told to take that back, and turns nothing up past what a bank begins with: %s',
    async (_, mix, change) => {
      const bank = {
        ...{ music: { calm: at(0) }, sounds: { door: { sound: 'door-creak' } }, mix },
        ambience: { yard: { beds: { gate: { sound: 'door-creak' } } } },
      }
      const mends = await mendsOf(bank)
      expect(mends.map((each) => each.change)).toEqual([{ mix: change }])
      expect(await told(obeyed(bank, mends))).toEqual([])
    },
  )
})

describe('all that there is to put right in a bank', () => {
  it('has the danger first, then what is short and late, short, and late, and the mix at last', async () => {
    const music = {
      ...{ late: { piece: piece('A B C D', 10) }, short: { piece: piece('A B', 7) } },
      ...{ both: { piece: piece('A B', 10) }, storm: at(0) },
    }
    expect((await told({ music, mix: { music: -6 } })).map((said) => said.split(':')[0])).toEqual([
      ...['music.storm', 'music.both', 'music.short', 'music.late', 'mix'],
    ])
  })
})
