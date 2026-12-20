// What there is to put right in the music of a bank, and that doing what each line says puts
// it right. Nothing is rendered: all of it is known from what is written.

import { describe, expect, it } from 'vitest'
import { type JsonObject, type JsonValue } from '../../core/json'
import { type GameBank } from '../../game/types'
import { applyChange } from '../change'
import { gapsOfDials, type MusicStrength } from '../game/gaps'
import { thingsOf } from '../game/things'
import { type MusicMade, toMend } from '../game/to-mend'
import { checkPiece } from '../piece'
import { timelineOf } from '../piece/clock'
import { perform } from '../piece/perform'
import { type ToMend } from '../report/game'
import { GUIDE_PAGES } from '../tools/guide/pages.gen'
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

describe('music that a dial leaves a hole in', () => {
  const parts: MusicStrength['parts'] = [
    { name: 'tune', layer: 'calm', isTune: true },
    { name: 'bass', layer: 'storm', isTune: false },
  ]
  const strong = { calm: 0.01, storm: 0.01 }
  const layersWith = (from: number, to: number) => ({
    calm: { parts: ['tune'], when: { danger: [0, to] } },
    storm: { parts: ['bass'], when: { danger: from } },
  })
  const watch = (its: JsonValue, layers = layersWith(0.5, 0.5)): JsonObject => ({
    ...{ dials: { danger: 0 }, music: { watch: { piece: its, layers } } },
  })
  /** What a bake finds of it: which layers are heard in each section of its form. */
  const made = (
    ...sections: (readonly [string, readonly (keyof typeof strong)[]])[]
  ): MusicMade => {
    const phrases = sections.map(([section, names]) => ({
      ...{ section, seconds: 6 },
      layers: Object.fromEntries(names.map((name) => [name, strong[name]])),
      parts: parts.flatMap(({ name, layer }) => (names.some((its) => its === layer) ? [name] : [])),
    }))
    return { strengths: new Map([['watch', { parts, phrases }]]) }
  }
  const mended = async (bank: JsonObject, its: MusicMade, host = hostOf()): Promise<ToMend[]> => {
    const { things, issues } = await thingsOf(bank as unknown as GameBank, host)
    expect(issues.filter(({ kind }) => kind === 'wrong')).toEqual([])
    return toMend(bank as unknown as GameBank, things, its)
  }
  /** One section for the calm and one for the danger. */
  const STATES = made(['A', ['calm']], ['B', ['calm', 'storm']])
  /** The holes of a bank's music, as a rehearsal hears them. */
  const holesOf = (bank: JsonObject) => {
    const { layers } = (bank as unknown as GameBank).music?.watch ?? {}
    return [...(STATES.strengths ?? [])].flatMap(([name, strength]) =>
      gapsOfDials({ name, layers, dials: { danger: 0 }, strength }),
    )
  }
  const WHY =
    'Sections go round whatever a dial says, so each layer needs notes in every one. Where a rest is meant, let every layer rest there.'

  it('is told before all else, with what to write there and where it goes', async () => {
    const mends = await mended({ ...watch(LONG), mix: { music: -8 } }, STATES)
    expect(mends.map(({ said }) => said.split(':')[0])).toEqual(['music.watch', 'mix'])
    expect(mends[0]).toEqual({
      said: 'music.watch: With "danger" at 1 its section "A" is silent, for 6 of every 12 s.',
      how: `Write notes for "bass" in "A". They go into the bank as {"music":{"watch":{"piece":{"sections":{"A":{"play":{…}}}}}}}. ${WHY}`,
    })
  })

  it('is nothing once each layer has notes in every section, and where nobody has made it yet', async () => {
    const all = made(['A', ['calm', 'storm']], ['B', ['calm', 'storm']])
    expect(await mended(watch(LONG), all)).toEqual([])
    expect(await mended(watch(LONG), {})).toEqual([])
  })

  it('has the place beside the name of the piece where the bank has it by that', async () => {
    const host = hostOf()
    const kept = {
      kind: 'piece',
      title: 'Night watch',
      document: { title: 'Night watch', ...LONG },
    }
    await host.works.keep(
      { ...kept, report: { title: 'Night watch', problems: [] } as never } as never,
      [],
    )
    const [mend] = await mended(watch('night-watch'), STATES, host)
    expect(mend.how).toContain(
      'They go into the bank as {"music":{"watch":{"piece":{"from":"night-watch@1","change":{"sections":{"A":{"play":{…}}}}}}}}. ',
    )
  })

  it('has a change that is ready where the ranges of two layers do not meet, and is gone after that', async () => {
    const both = made(['A', ['calm', 'storm']], ['B', ['calm', 'storm']])
    const bank = watch(LONG, layersWith(0.6, 0.4))
    const mends = await mended(bank, both)
    expect(mends).toEqual([
      {
        said: 'music.watch: With "danger" between 0.4 and 0.6 none of its layers is in, so it is silent.',
        change: { music: { watch: { layers: { calm: { when: { danger: [0, 0.6] } } } } } },
        how: 'Let the ranges of "danger" meet in the "when" of its layers: write 0.6 in the place of 0.4, or 0.4 in the place of 0.6.',
      },
    ])
    expect(await mended(obeyed(bank, mends), both)).toEqual([])
    // A layer that goes by a second dial too has the same one ready, by where that stands at first.
    const { calm, storm } = layersWith(0.6, 0.4)
    const layers = { calm: { ...calm, when: { ...calm.when, night: [0, 0.5] } }, storm }
    const two = { ...watch(LONG, layers), dials: { danger: 0, night: 0 } }
    expect(await mended(two, both)).toEqual(mends)
  })

  it('names every section that lacks notes, with the other dials where they begin', async () => {
    const { calm, storm } = layersWith(0.5, 0.5)
    const layers = { calm: { ...calm, when: { ...calm.when, night: [0, 0.5] } }, storm }
    const bank = { ...watch(LONG, layers), dials: { danger: 0, night: 0 } }
    expect(await mended(bank, made(['A', ['calm']], ['B', ['storm']]))).toEqual([
      {
        said: 'music.watch: With "danger" at 1 its section "A" is silent, for 6 of every 12 s, and with "danger" at 0 its section "B" is silent, for 6 of every 12 s.',
        how: `Write notes for "bass" in "A" and for "tune" in "B". They go into the bank as {"music":{"watch":{"piece":{"sections":{"A":{"play":{…}},"B":{"play":{…}}}}}}}. ${WHY}`,
      },
    ])
  })

  it('is one line for a piece of music, whatever is wrong with it', async () => {
    const [mend, ...more] = await mended(watch(LONG, layersWith(0.6, 0.4)), STATES)
    expect(more).toEqual([])
    expect(mend.said).toBe(
      'music.watch: With "danger" at 1 its section "A" is silent, for 6 of every 12 s, and with "danger" between 0.4 and 0.6 none of its layers is in, so it is silent.',
    )
    expect(mend.change).toEqual({
      music: { watch: { layers: { calm: { when: { danger: [0, 0.6] } } } } },
    })
    expect(mend.how).toMatch(
      /^Let the ranges .* in the place of 0\.6\. Write notes for "bass" in "A"\. /,
    )
  })

  it('is filled once its sections are cut where both are told, since that change has them as they are', async () => {
    const beside = ({ music, ...its }: JsonObject): JsonObject => ({
      ...its,
      music: { ...(music as JsonObject), village: at(undefined) },
    })
    const AFTER =
      'It has each section as it is now: write the notes that are missing after that, into the shorter ones.'
    const bank = watch(piece('A B', 16))
    const [hole, late, ...more] = await mended(beside(bank), STATES)
    expect(more).toEqual([])
    expect(hole.how).toContain('Write notes for "bass" in "A". ')
    expect(late.change).toMatchObject({
      music: { watch: { piece: { sections: { A: { bars: 8 } }, form: 'A A2 B B2' } } },
    })
    expect(late.how).toBe(`Its bars are the same there, in shorter sections. ${AFTER}`)
    // The same where the hole was heard in a rehearsal, and stands above as a problem of that.
    const heard = holesOf(bank)
    expect(await mended(beside(bank), { ...STATES, heard })).toEqual([late])
    // Where sections are to be written for the round too, that change is in the line as well.
    const [, short] = await mended(beside(watch(piece('A B', 9))), STATES)
    expect(short.how).toContain(
      `What is there already is the same in it, in shorter sections. ${AFTER}`,
    )
    // Ranges that do not meet lack no notes.
    const both = made(['A', ['calm', 'storm']], ['B', ['calm', 'storm']])
    const apart = await mended(beside(watch(piece('A B', 16), layersWith(0.6, 0.4))), both)
    expect(apart.map(({ how }) => how)[1]).toBe('Its bars are the same there, in shorter sections.')
  })

  it('is not told again of what was heard in a rehearsal, which is a problem of that', async () => {
    const bank = watch(LONG, layersWith(0.6, 0.4))
    const [atOne, between] = holesOf(bank)
    const left = async (heard: MusicMade['heard']): Promise<string[]> =>
      (await mended(bank, { ...STATES, heard })).map(({ said }) => said)
    expect(await left([atOne])).toEqual([expect.stringContaining('With "danger" between 0.4')])
    expect(await left([between])).toEqual([expect.stringMatching(/every 12 s\.$/)])
    expect(await left([atOne, between])).toEqual([])
  })
})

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

  it('takes no tune of a few seconds for the calm, unless there is no other', async () => {
    const home = { piece: piece('A B', 7) }
    const [first] = await mendsOf({ music: { calm: at(0), storm: at(0), home } })
    expect(first.change).toEqual({ music: { calm: { level: -6 } } })
    const [alone] = await mendsOf({ music: { home, storm: at(0) } })
    expect(alone.change).toEqual({ music: { home: { level: -6 } } })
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

describe('music in which soon nothing new comes', () => {
  it('is told with a change after which it goes round in a minute, with nothing made up', async () => {
    const bank = { music: { hall: { piece: piece('A B A B', 11) } } }
    const mends = await mendsOf(bank)
    expect(mends).toEqual([
      {
        said: 'music.hall: Nothing new comes in it after 22 s. That is enough for an alarm or a menu that is soon left, and what plays for ten minutes wants a minute or more.',
        change: {
          music: {
            hall: {
              piece: {
                sections: { B2: { like: 'B', play: { tune: 'off' } } },
                form: 'A B A B2 A B',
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
    expect(first).toContain('music.hall: Nothing new comes in it after 10 s. That is enough for')
    expect(second).toBe('music.cave: Nothing new comes in it after 10 s.')
  })

  it('is so under half a minute, and not from there on', async () => {
    const hall = (tempo: number): JsonObject => ({
      hall: { piece: { ...piece('A B C', 10), tempo } },
    })
    expect(await told({ music: hall(241) })).toHaveLength(1)
    expect(await told({ music: hall(240) })).toEqual([])
  })

  it('is so of a form of a minute in which the same two sections are shuffled', async () => {
    const [said] = await told({ music: { hall: { piece: piece('A B A A B B A B', 7) } } })
    expect(said).toMatch(/^music\.hall: Nothing new comes in it after 14 s\./)
  })

  it('is so where a few seconds of notes come again and again before the last that are new', async () => {
    // Nothing new comes after 40 s, and 16 of these are all that there is.
    const form = 'A B C A B C A B C D C D A B C D C D'
    const hall = (bars: number): JsonObject => ({ hall: { piece: piece(form, bars) } })
    const [mend, ...others] = await mendsOf({ music: hall(4) })
    expect(others).toEqual([])
    expect(mend.said).toBe(
      'music.hall: It has 16 s of notes of its own, and the rest of its form is the same again. That is enough for an alarm or a menu that is soon left, and what plays for ten minutes wants a minute or more.',
    )
    expect(mend.change).toBeUndefined()
    expect(mend.how).toMatch(/^Write 3 more sections of about 5 s with notes of their own: /)
    // From twenty seconds on it is a matter of when the last of it comes, as before.
    expect(await told({ music: hall(5) })).toEqual([])
  })

  it('has no ready change where the round is long enough for one by what comes again in it', async () => {
    const [mend] = await mendsOf({ music: { hall: { piece: piece('A B A B A C', 4) } } })
    expect(mend.said).toContain('It has 12 s of notes of its own, and the rest')
    expect([mend.change, mend.how]).toEqual([
      undefined,
      expect.stringMatching(/^Write 5 more sections of about 5 s with notes of their own: /),
    ])
  })

  describe('that may be a tune which is heard once', () => {
    const ONCE = ' Where it is a tune that is heard once, take it out of "music"'
    const howOf = async (music: JsonObject, name: string): Promise<string | undefined> =>
      (await mendsOf({ music })).find(({ said }) => said.startsWith(`music.${name}: `))?.how

    it('is told where such a tune belongs, after what there is to write', async () => {
      const how = await howOf({ wood: at(0), home: { piece: piece('A B', 7) } }, 'home')
      expect(how).toMatch(/^Write 4 more sections of about 7 s/)
      expect(how?.slice(how.indexOf(ONCE))).toBe(
        `${ONCE}, which a game plays round and round, and write it under "stings" with its "piece" as it stands. What asks for it says "sting" then, and no more "music".`,
      )
    })

    it.each<[string, JsonObject]>([
      ['it is all the music there is', { home: { piece: piece('A B', 7) } }],
      [
        'other music is as short',
        { home: { piece: piece('A B', 7) }, cave: { piece: piece('A B', 7) } },
      ],
      ['it goes on for longer', { wood: at(0), home: { piece: piece('A B', 8) } }],
      [
        'a dial has a part in it',
        {
          wood: at(0),
          home: {
            piece: piece('A B', 7),
            layers: { low: { parts: ['bass'], when: { night: 1 } } },
          },
        },
      ],
    ])('is told nothing of that where %s', async (_, music) => {
      const how = await howOf(music, 'home')
      expect(how).toContain('more sections of about')
      expect(how).not.toContain('heard once')
    })

    it('is told nothing of that where it is a danger by its name, which goes on until it is over', async () => {
      const music = { wood: at(-6), chase: { piece: piece('A B', 4) } }
      const how = await howOf(music, 'chase')
      expect(how).toContain('more sections of about')
      expect(how).not.toContain('heard once')
    })

    it('is told nothing of that where it is short for a reason, and is only left late', async () => {
      // A note is tied over every place where it could be cut.
      const held = { bars: 10, play: { tune: `C4:4${'~ | C4:4'.repeat(9)}` } }
      const menu = { piece: { ...piece('A', 10), sections: { A: held } } }
      const how = await howOf({ wood: at(0), menu }, 'menu')
      expect(how).toMatch(/^Write its bars as more sections, of 8 s at most\. /)
      expect(how).not.toContain('heard once')
    })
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
    const line = 'C4:4 | D4:4 | E4:4 | F4:4 | G4:4 | A4:4 | B4:4 | C5:4 | D5:4 | E5:4'
    const hall = (bass: JsonValue): JsonObject => ({
      piece: {
        ...piece('A B', 10),
        sections: Object.fromEntries(
          ['A', 'B'].map((name) => [name, { bars: 10, play: { tune: line, bass } }]),
        ),
      },
    })
    const outIn = async (bass: JsonValue): Promise<unknown> => {
      const [{ change }] = await mendsOf({ music: { hall: hall(bass) } })
      return (change as { music: { hall: { piece: JsonObject } } } | undefined)?.music.hall.piece
        .sections
    }
    // The bass alone would be one note, and then nothing until the section is over.
    expect(await outIn(`C2:4${' | r:4'.repeat(9)}`)).toEqual({
      B2: { like: 'B', play: { bass: 'off' } },
    })
    expect(await outIn(`C2:4 | D2:4 | r:1 E2:3${' | F2:4'.repeat(6)} | B2:1 r:3`)).toEqual({
      B2: { like: 'B', play: { tune: 'off' } },
    })
  })

  it('has no ready change where it is over in under 20 s, or where that would bring too little', async () => {
    const changeOf = async (its: JsonObject): Promise<unknown> =>
      (await mendsOf({ music: { hall: { piece: its } } }))[0].change
    expect(await changeOf({ ...piece('A B', 10), tempo: 241 })).toBeUndefined()
    expect(await changeOf(piece('A B', 10))).toBeDefined()
    // Only its first section has a part that can rest, so nothing new would come after 25 s.
    const early = piece('A B', 5)
    const { A, B } = early.sections as Record<string, JsonObject>
    const long = { bars: 15, play: { tune: `C4:4${' | D4:4'.repeat(14)}` } }
    expect(await changeOf({ ...early, sections: { A, B: long } })).toBeUndefined()
    expect(await changeOf({ ...early, sections: { A: long, B: { ...B, bars: 5 } } })).toBeDefined()
  })

  it('is told in words where one part is all there is, or a dial could leave nothing of a section', async () => {
    const alone = { ...piece('A B', 10), parts: { tune: PIANO } }
    const layered = {
      piece: piece('A B', 10),
      layers: { low: { parts: ['bass'], when: { night: 1 } } },
    }
    for (const [hall, where] of [
      [{ piece: { ...alone, sections: tuneOnly(alone) } }, ''],
      [layered, ' in each layer'],
    ] as const) {
      const [mend] = await mendsOf({ dials: { night: 1 }, music: { hall } })
      expect(mend.change).toBeUndefined()
      expect(mend.how).toBe(
        `Write 3 more sections of about 8 s with notes of their own${where}: what is there already is nothing new in any order. They go into the bank as {"music":{"hall":{"piece":{"sections":{"C":{…},"D":{…},"E":{…}},"form":"A B C A D B E"}}}}.`,
      )
    }
  })

  /** What a line asks somebody to write, once that is written into the places that it has: a tune of its own in each. */
  const written = ({ how = '' }: ToMend, bars: number): JsonObject => {
    const [, frame = ''] = /They go into the bank as (\{.*\})\./.exec(how) ?? []
    let turn = 2
    const filled = frame.replaceAll('{…}', () => {
      turn += 1
      return JSON.stringify((piece('N', bars, {}).sections as JsonObject).N).replaceAll(
        /[A-G](?=[24]:)/g,
        (key) => 'CDEFGAB'[('CDEFGAB'.indexOf(key) + turn) % 7],
      )
    })
    return JSON.parse(filled) as JsonObject
  }

  it.each([
    ['A B', 5, 5, 'A B C A D B E A F B G A H'],
    ['A B A B', 7, 7, 'A B C A D B E A F'],
    ['A', 12, 8, 'A B A C A D'],
    ['hall Stair', 9, 8, 'hall Stair A hall B Stair C'],
    // A name that is there is given to nothing new, however it is written.
    ['c A', 9, 8, 'c A B c D A E'],
    // No more than six are asked for at once, and none of a second or two.
    ['A', 2, 5, 'A B A C A D A E A F A G'],
    // A form of a minute wants as many as make half a minute of notes.
    ['A B A B A B A B A B A B A B A C', 4, 5, 'A B A B A B A B A B A B A B A C D A E B F C G'],
  ])(
    'asks of %s in sections of %i s for new ones of %i s, in the form %s',
    async (form, bars, seconds, asked) => {
      const bank = { music: { hall: { piece: piece(form, bars) } } }
      const [mend, ...others] = await mendsOf(bank)
      expect([mend.change, others]).toEqual([undefined, []])
      const count = new Set(asked.split(' ')).size - new Set(form.split(' ')).size
      expect(mend.how).toMatch(
        new RegExp(`^Write ${count} more sections of about ${seconds} s with notes of their own: `),
      )
      const change = written(mend, seconds)
      const its = (change as { music: { hall: { piece: JsonObject } } }).music.hall.piece
      expect(its.form).toBe(asked)
      // Nothing is told once they are written, and what was there begins it as before.
      expect(await told(applyChange(bank, change) as JsonObject)).toEqual([])
    },
  )

  describe('where the bank has the piece by its name', () => {
    const host = hostOf()
    const kept = (title: string, its: JsonObject): Promise<unknown> =>
      host.works.keep(
        {
          ...{ kind: 'piece', title, document: { title, ...its } },
          report: { title } as never,
        },
        [],
      )
    const mendsThere = async (bank: JsonObject): Promise<ToMend[]> => {
      const { things, issues } = await thingsOf(bank as unknown as GameBank, host)
      expect(issues.filter(({ kind }) => kind === 'wrong')).toEqual([])
      return toMend(bank as unknown as GameBank, things)
    }

    it('goes into the bank beside that name, and is obeyed there', async () => {
      await kept('Wide hall', piece('A A', 20))
      const bank = { music: { hall: { piece: 'wide-hall' } } }
      const mends = await mendsThere(bank)
      expect(mends[0].change).toMatchObject({
        music: { hall: { piece: { from: 'wide-hall@1', change: { form: 'A A2 A' } } } },
      })
      expect(await mendsThere(obeyed(bank, mends))).toEqual([])
    })

    it('goes under the stings by that name where it is a tune that is heard once', async () => {
      await kept('Home at last', piece('A B', 5))
      const [mend] = await mendsThere({ music: { wood: at(0), home: { piece: 'home-at-last' } } })
      expect(mend.how).toMatch(
        / write it under "stings" as \{"stings":\{"home":\{"piece":"home-at-last@1"\}\}\}\. What asks for it says "sting" then, and no more "music"\.$/,
      )
    })

    it('has its place there too where there is only something to write', async () => {
      const its = piece('A B', 5)
      await kept('Low hall', { ...its, parts: { tune: PIANO }, sections: tuneOnly(its) })
      const [mend] = await mendsThere({ music: { hall: { piece: 'low-hall' } } })
      expect(mend.change).toBeUndefined()
      expect(mend.how).toMatch(
        / They go into the bank as \{"music":\{"hall":\{"piece":\{"from":"low-hall@1","change":\{"sections":\{"C":\{…\},.*\},"form":"A B C .*"\}\}\}\}\}\.$/,
      )
    })
  })
})

/** The sections of a piece with its tune alone. */
const tuneOnly = ({ sections }: JsonObject): JsonObject =>
  Object.fromEntries(
    Object.entries(sections as Record<string, JsonObject>).map(([name, { play, ...its }]) => [
      name,
      { ...its, play: { tune: (play as JsonObject).tune } },
    ]),
  )

describe('music that is an example of the guide', () => {
  const [, json = ''] =
    /```json piece\n([^]*?)```/.exec(
      GUIDE_PAGES.find(({ topic }) => topic === 'game-music')?.text ?? '',
    ) ?? []
  const example = JSON.parse(json) as JsonObject

  it('is told before all else, with where notes of its own go', async () => {
    const [first, ...others] = await mendsOf({
      title: 'Ferry',
      music: { waiting: { piece: example }, sea: { piece: LONG } },
    })
    expect(first).toEqual({
      said: 'music.waiting: It plays the notes of the example in music_guide "game-music", which shows only how a piece is written.',
      how: 'Write a tune, chords and sections in place of these for whoever asked, or tell them where this one is from. They go into the bank as {"music":{"waiting":{"piece":{"sections":{"A":{…},"B":{…}}}}}}.',
    })
    expect(others.map(({ said }) => said).join()).not.toContain('the notes of the example')
  })
})

describe('music that is left late', () => {
  const other = { cave: { piece: LONG } }
  const GO_THERE =
    'They go into the bank as {"music":{"hall":{"piece":{"sections":{…},"form":"…"}}}}.'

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
    // The four of them last for half a minute, so nothing is said of that.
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
      `Write its bars as sections of one bar each. ${GO_THERE}`,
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
        form: 'A B A B',
        parts: { pad: { sound: 'slow-bloom-pad' }, kit: { sound: 'club-kit' } },
      },
      sections: {
        A: { ...bow, play: { pad: { follow: 'chords' }, kit: { steps } } },
        B: { ...bow, play: { pad: { follow: 'chords' }, kit: { steps: { kick: steps.kick } } } },
      },
    }
    const bank = { music: { ...other, hall: { piece: its } } }
    const mends = await mendsOf(bank)
    expect(mends).toHaveLength(1)
    expect(mends[0].said).toMatch(
      /^music\.hall: Nothing new comes in it after 20 s\. .* lasts 10 s: /,
    )
    // Both halves of a section that was cut have the same part out.
    expect(mends[0].change).toMatchObject({
      music: { hall: { piece: { form: 'A A2 B B2 A A2 B3 B4 A A2 B B2' } } },
    })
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

  it('is cut as well where there is more to write, with the places for that between what was cut', async () => {
    const bank = { music: { ...other, hall: { piece: piece('A B', 9) } } }
    const [{ said, change, how }, ...others] = await mendsOf(bank)
    expect(others).toEqual([])
    expect(said).toMatch(/^music\.hall: Nothing new comes in it after 18 s\. .* lasts 9 s: /)
    expect(change).toBeUndefined()
    // It is cut at every third of its bars, so its halves would not be as long as each other.
    expect(how).toMatch(
      /^Write 3 more sections of about 8 s .* They go into the bank as \{"music":\{"hall":\{"piece":\{"sections":\{"A":\{"bars":3,.*"B3":\{"bars":3,.*,"C":\{…\},"D":\{…\},"E":\{…\}\},"form":"A A2 A3 B B2 B3 C A A2 A3 D B B2 B3 E"\}\}\}\}\. What is there already is the same in it, in shorter sections\.$/,
    )
  })

  it('is cut where an instrument holds a chord, which goes on from one section to the next', async () => {
    const held = {
      ...piece('A B', 16),
      ...{ parts: { tune: PIANO, bed: { sound: 'slow-bloom-pad' } } },
    }
    const its = {
      ...held,
      sections: Object.fromEntries(
        Object.entries(tuneOnly(held)).map(([name, section]) => [
          name,
          {
            ...(section as JsonObject),
            play: {
              ...((section as JsonObject).play as JsonObject),
              bed: { hold: name === 'A' ? ['C3', 'G3'] : 'D3' },
            },
          },
        ]),
      ),
    }
    const bank = { music: { ...other, hall: { piece: its } } }
    const mends = await mendsOf(bank)
    const change = (mends[0].change as { music: { hall: { piece: JsonObject } } }).music.hall.piece
    expect(change).toMatchObject({
      form: 'A A2 B B2',
      sections: {
        A: { play: { bed: { hold: ['C3', 'G3'] } } },
        A2: { play: { bed: { hold: ['C3', 'G3'] } } },
      },
    })
    const bedOf = async (document: JsonObject): Promise<unknown> => {
      const { piece: read } = await checkPiece({ title: 'Hall', ...document })
      if (!read) throw new Error('not a piece')
      return perform(read, timelineOf(read)).find(({ part }) => part.name === 'bed')?.notes
    }
    expect(await bedOf(applyChange(its, change) as JsonObject)).toEqual(await bedOf(its))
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
    } else expect(mend.how).toBe(`Write its bars as more sections, of 8 s at most. ${GO_THERE}`)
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
      [undefined, `Write its bars as more sections, of 8 s at most. ${GO_THERE}`],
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
      [undefined, `Write its bars as more sections, of 8 s at most. ${GO_THERE}`],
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
        said: 'mix: Nobody speaks in this game, and the music is 10 dB under the rest as if somebody did: turn it up.',
        change: { mix: { music: 0 } },
        how: 'Where somebody is to speak, put the lines into the bank instead.',
      },
    ])
    expect(await told(obeyed(bank, mends))).toEqual([])
    expect(await told({ sounds: { door }, mix: { music: -10 } })).toEqual([])
  })
})

describe('a mix with the rest turned up over the music', () => {
  it.each<[string, JsonObject, JsonObject, string]>([
    ['the effects', { effects: 6 }, { effects: 0 }, 'turn the rest down'],
    [
      'the effects, over music that is turned down',
      { effects: 4, music: -4 },
      { effects: 0, music: 0 },
      'bring the two together',
    ],
    ['the ambience', { ambience: 6, effects: -2 }, { ambience: 0 }, 'turn the rest down'],
  ])(
    'is told to take that back, and turns nothing up past what a bank begins with: %s',
    async (_, mix, change, does) => {
      const bank = {
        ...{ music: { calm: at(0) }, sounds: { door: { sound: 'door-creak' } }, mix },
        ambience: { yard: { beds: { gate: { sound: 'door-creak' } } } },
      }
      const mends = await mendsOf(bank)
      expect(mends.map((each) => each.change)).toEqual([{ mix: change }])
      expect(mends[0].said.endsWith(` as if somebody did: ${does}.`)).toBe(true)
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
