// What a document has and cannot be read: it is told of once, where it stands,
// and not again as something that is not there. And what a line tells to write
// can be written.

import { describe, expect, it } from 'vitest'

import { type JsonObject, type JsonValue } from '../../core/json'
import { applyChange } from '../change'
import { issueLine } from '../issues'
import { changePiece } from '../piece/change'
import { checkPiece } from '../piece/check'
import { bowed, finderOf, recording } from './piece-support'

const SHOT = recording('shot', { seconds: 0.4 })
const loop = (id: string, beats: number) =>
  recording(id, {
    seconds: beats / 2,
    loop: { seconds: beats / 2, tempo: 120, beats, key: null, hits: true },
  })
const HIGH = { ...bowed(), id: 'high', name: 'high', range: [60, 84] as const }
const LOW = { ...bowed(), id: 'low', name: 'low', range: [28, 45] as const }
const FINDER = finderOf(SHOT, loop('break', 8), loop('short break', 2), HIGH, LOW)

const BASE: JsonObject = {
  ...{ title: 'A test', tempo: 120, key: 'C major', form: 'A' },
  parts: { tune: { sound: 'felt-piano' }, drums: { sound: 'drum-kit' } },
  sections: {
    A: {
      bars: 1,
      chords: 'C',
      play: { tune: 'C4:4', drums: { steps: { kick: 'x...' }, step: 1 } },
    },
  },
}

/** What `BASE` is told once it is changed. */
async function told(change: JsonObject): Promise<string[]> {
  const { issues } = await checkPiece(applyChange(BASE, change), { finder: FINDER })
  return issues.map((issue) => `${issue.kind}: ${issueLine(issue)}`)
}

const many = (count: number, value: JsonValue): JsonObject =>
  Object.fromEntries(Array.from({ length: count }, (_, index) => [`p${index + 1}`, value]))

describe('what stands there and cannot be read', () => {
  it('is told of once, and not as something that is not there', async () => {
    const cases: [JsonObject, string][] = [
      [{ title: 5 }, 'title: is 5, where a title is meant'],
      [{ title: 'a'.repeat(121) }, 'title: is 121 characters long, and a title has 120 at most'],
      [
        { sections: { A: { bars: 0.25 } } },
        'sections.A.bars: is 0.25, where the bars of a section is meant, a whole number',
      ],
      [
        { sections: { A: { bars: 0.25 }, B: { like: 'A' } }, form: 'A B' },
        'sections.A.bars: is 0.25, where the bars of a section is meant, a whole number',
      ],
      [
        { sections: { X: 5, A: null, B: { like: 'X', play: { tune: 'C4:4' } } }, form: 'X B' },
        'sections.X: is 5, where a section is meant, written as an object',
      ],
      [
        { motifs: { call: ['C4'] }, sections: { A: { play: { tune: { motif: 'call' } } } } },
        'motifs.call: is a list of 1, where the notes of a motif is meant',
      ],
      [
        { motifs: { call: 5 }, sections: { A: { play: { tune: 'call' } } } },
        'motifs.call: is 5, where the notes of a motif is meant',
      ],
      [
        {
          spaces: { hall: 5 },
          parts: { tune: { send: { hall: -12 } } },
          sections: { A: { moves: { 'hall.level': [-6, 0] } } },
        },
        'spaces.hall: is 5, where a space is meant, written as an object',
      ],
      [
        { parts: { drums: { sound: 'own-kick-c2' }, tune: { duck: 'kick' } } },
        'parts.drums.sound: there is no instrument and no preset "own-kick-c2". Nearest: Long kick kit.',
      ],
      [
        { parts: { drums: { sound: 'own-kick-c2' }, tune: { duck: 'drums.snare' } } },
        'parts.drums.sound: there is no instrument and no preset "own-kick-c2". Nearest: Long kick kit.',
      ],
      [
        { sections: { A: { play: { tune: { hold: Array(13).fill('C3') as string[] } } } } },
        'sections.A.play.tune.hold: holds 13 notes, and 12 is the most there can be',
      ],
    ]
    for (const [change, line] of cases) expect(await told(change)).toEqual([`wrong: ${line}`])
  })

  it('leaves what is not there at all to be told of beside it', async () => {
    const lines = await told({
      parts: { drums: { sound: 'own-kick-c2' }, tune: { duck: 'kik' } },
      motifs: { call: 5 },
      sections: { A: { play: { tune: { motif: 'cal' } } } },
      form: 'A B',
    })
    expect(lines).toHaveLength(5)
    expect(lines.slice(1)).toEqual([
      'wrong: parts.tune.duck: there is no part and no drum "kik", and with "duck": null this one makes room for none',
      'wrong: motifs.call: is 5, where the notes of a motif is meant',
      expect.stringMatching(/^wrong: sections\.A\.play\.tune\.motif: there is no motif "cal"/),
      'wrong: form: there is no section "B"',
    ])
  })

  it('is told of once where there are too many of a kind, and all of them are kept', async () => {
    const parts = many(33, { sound: 'felt-piano', send: 'hall', group: 'soft' })
    const play = many(33, 'C4:4')
    const whole: JsonObject = {
      ...{ title: 'A test', tempo: 120, parts, spaces: { hall: 'hall-reverb' } },
      ...{ groups: { soft: {} }, sections: { A: { bars: 1, play } } },
    }
    const { document, issues } = await checkPiece(whole)
    expect(issues.map(issueLine)).toEqual([
      'parts: holds 33 of them, and 32 is the most there can be',
    ])
    expect(document?.parts).toEqual(parts)
    // The change that is meant by that line puts it right.
    const fewer = changePiece(document ?? {}, {
      parts: { p33: null },
      sections: { A: { play: { p33: null } } },
    })
    expect((await checkPiece(fewer.document)).piece?.parts).toHaveLength(32)

    const lines = async (change: JsonObject) =>
      (await checkPiece({ ...whole, parts: many(2, 'felt-piano'), ...change })).issues.map(
        issueLine,
      )
    const few = { A: { bars: 1, play: many(2, 'C4:4') } }
    const part = { sound: 'felt-piano', send: 'p1', group: 'p1' }
    expect(
      await lines({
        parts: { a: part },
        spaces: many(9, 'hall-reverb'),
        groups: many(17, {}),
        sections: { A: { bars: 1, play: { a: 'C4:4' }, moves: { 'p1.level': -3 } } },
      }),
    ).toEqual([
      'groups: holds 17 of them, and 16 is the most there can be',
      'spaces: holds 9 of them, and 8 is the most there can be',
    ])
    expect(await lines({ sections: many(65, few.A), form: 'p1 p2' })).toEqual([
      'sections: holds 65 of them, and 64 is the most there can be',
    ])
    expect(
      await lines({
        motifs: many(65, 'C4'),
        sections: { A: { bars: 1, play: { p1: 'p1', p2: { motif: 'p2' } } } },
      }),
    ).toEqual(['motifs: holds 65 of them, and 64 is the most there can be'])
  })

  it('is kept where its name is none, beside the parts that can be read', async () => {
    const { document, issues } = await checkPiece(
      applyChange(BASE, {
        parts: { 'the lead!': { sound: 'flute' } },
        sections: { A: { play: { 'the lead!': 'C5:4' } } },
      }),
    )
    expect(issues.map(({ path }) => path)).toEqual(['parts'])
    expect(document?.parts).toEqual({
      ...(BASE.parts as JsonObject),
      'the lead!': { sound: 'flute' },
    })
  })
})

describe('what a line tells to write', () => {
  const partOf = (sound: string, play: JsonValue): JsonObject => ({
    ...BASE,
    parts: { one: { sound } },
    sections: { A: { bars: 1, play: { one: play } } },
  })
  const lineOf = async (document: JsonObject): Promise<string> => {
    const { issues } = await checkPiece(document, { finder: FINDER })
    expect(issues.map(({ kind }) => kind)).toEqual(['wrong'])
    return issueLine(issues[0])
  }
  const changed = (document: JsonObject, change: JsonObject): JsonObject =>
    applyChange(document, change) as JsonObject
  const isRead = async (document: JsonObject): Promise<boolean> =>
    (await checkPiece(document, { finder: FINDER })).piece !== null

  it('is a drum that the kit has', async () => {
    for (const [kit, drum] of [
      ['drum-kit', 'kick'],
      ['glitch-kit', 'click'],
    ]) {
      expect(await lineOf(partOf(kit, 'x..x'))).toBe(
        `sections.A.play.one: "x..x" says when and not what: name each drum, as in {"steps": {"${drum}": "x..x"}}`,
      )
      expect(await isRead(partOf(kit, { steps: { [drum]: 'x..x' } }))).toBe(true)
    }
  })

  it('is a drum of a kit that has it, and a name that can be one', async () => {
    const room = (voice: string): JsonObject => ({
      parts: { low: { sound: 'felt-piano', duck: { by: ['tune', 'drums'], voice } } },
    })
    const alone =
      'wrong: parts.low.duck.voice: goes with one part alone: among several a drum is named after its part'
    expect(await told(room('kick'))).toEqual([`${alone}, as in "drums.kick"`])
    expect(await told(room('gong'))).toEqual([alone])

    const inGroup = (group: string): JsonObject => ({ parts: { tune: { group } } })
    expect(await told(inGroup('soft'))).toEqual([
      'wrong: parts.tune.group: there is no group "soft": groups are written at the top, as in "groups": {"soft": {"effects": ["tape"]}}',
    ])
    expect(await told(inGroup('soft/loud'))).toEqual([
      'wrong: parts.tune.group: there is no group "soft/loud"',
    ])
  })

  it('is a piece that the recording has', async () => {
    for (const [sound, cut] of [
      ['shot', '0s-0.4s'],
      ['break', '0-4 2-4'],
      ['short break', '0-2'],
    ]) {
      const line = await lineOf(partOf(sound, { speed: 0.5 }))
      expect(line).toContain(`as in {"cut": "${cut}", "speed": 0.5}`)
    }
    expect(await isRead(partOf('shot', { cut: '0s-0.4s', speed: 0.5 }))).toBe(true)

    const ofShot: [JsonValue, string, JsonValue][] = [
      [{ notes: '0-4' }, 'as in {"cut": "0s-0.4s"}', { cut: '0s-0.4s' }],
      [
        { cut: '0-4' },
        '"0-4" counts beats, and "shot" has none: a piece of it is written in seconds, as in 0s-0.2s',
        { cut: '0s-0.2s' },
      ],
      [
        { cut: 'it' },
        '0s-0.2s is the one from 0 to 0.2 seconds into it, 0.2s-0s the same backwards',
        { cut: '0s-0.2s 0.2s-0s' },
      ],
      [{ cut: '[0s-0.1s 0.1s-0.2s]' }, 'as in 0s-0.2s 0.2s-0.4s', { cut: '0s-0.2s 0.2s-0.4s' }],
    ]
    for (const [play, line, instead] of ofShot) {
      expect(await lineOf(partOf('shot', play))).toContain(line)
      expect(await isRead(partOf('shot', instead))).toBe(true)
    }
  })

  it('is in the octaves that the sound has', async () => {
    const cases: [string, JsonValue, string, JsonValue][] = [
      ['high', 'x..x', 'as in {"steps": {"C4": "x..x"}}', { steps: { C4: 'x..x' } }],
      ['high', { steps: { kick: 'x..x' } }, 'as in "C4"', { steps: { C4: 'x..x' } }],
      ['high', { hold: 0.5 }, 'as in "D4"', { hold: 'D4' }],
      ['high', { hold: 'it' }, 'as in "D4", or true', { hold: 'D4' }],
      ['low', { notes: 5 }, 'as in "D2:1 F2:0.5"', { notes: 'D2:1 F2:0.5' }],
      ['low', { motif: 'theme' }, '{"theme": "D2:1 F2:1 A2:2"}', { notes: 'D2:1 F2:1 A2:2' }],
    ]
    for (const [sound, play, line, instead] of cases) {
      expect(await lineOf(partOf(sound, play))).toContain(line)
      expect(await isRead(partOf(sound, instead))).toBe(true)
    }
    const inRange = (range: JsonValue): JsonObject =>
      changed(partOf('low', { follow: 'chords', range }), { sections: { A: { chords: 'C' } } })
    expect(await lineOf(inRange('it'))).toContain('are meant, as in ["E1", "A2"]')
    expect(await isRead(inRange(['E1', 'A2']))).toBe(true)
  })

  it('is no first note of a key where there is none, and no more bars than there are', async () => {
    const it = partOf('felt-piano', { hold: 'it' })
    const orTrue = 'where a note is meant, as in "D3"'
    expect(await lineOf(it)).toMatch(new RegExp(`${orTrue}, or true$`))
    expect(await lineOf(changed(it, { key: null }))).toMatch(new RegExp(`${orTrue}$`))
    const keyless = changed(partOf('shot', { hold: 'it' }), { key: null })
    expect(await lineOf(keyless)).toMatch(new RegExp(`${orTrue}, or true$`))

    const chords = partOf('felt-piano', { follow: 'chords' })
    expect(await lineOf(chords)).toMatch(/the section has none: "chords": "Dm9"$/)
    const inTwo = changed(chords, { sections: { A: { bars: 2 } } })
    expect(await lineOf(inTwo)).toMatch(/the section has none: "chords": "Dm9 \| G7"$/)
  })

  it('is the level of a space that is there', async () => {
    const send = { sections: { A: { moves: { 'tune.send.echo': [-12, 0] } } } }
    expect(await told(send)).toEqual([
      'wrong: sections.A.moves.tune.send.echo: a send does not move. The level of its space does, as "level" in the moves of that space',
    ])
    expect(
      await told({ ...send, spaces: { echo: 'tape-echo' }, parts: { tune: { send: 'echo' } } }),
    ).toEqual([
      'wrong: sections.A.moves.tune.send.echo: a send does not move. The level of its space does, as "echo.level" in a section or as "level" in the moves of echo',
    ])
  })

  it('is as many places for a motif as there can be', async () => {
    const motif = (bars: number, notes = 'C4:4'): JsonObject => ({
      ...BASE,
      ...{ parts: { one: 'felt-piano' }, motifs: { m: notes } },
      sections: { A: { bars, play: { one: 'm' } } },
    })
    const lineFor = async (document: JsonObject) =>
      (await checkPiece(document)).issues.map(issueLine).join()
    expect(await lineFor(motif(256))).toBe(
      'sections.A.play.one: "m" has 1 bar and is played once, so bars 2 to 256 are empty. {"motif": "m", "at": [0, 4, 8, …, 1020]} plays it to the end',
    )
    expect(await lineFor(motif(257))).toBe(
      'sections.A.play.one: "m" has 1 bar and is played once, so bars 2 to 257 are empty',
    )
    // So many notes in each of them come to more than a text can have.
    expect(await lineFor(motif(250, 'C4:1/32 '.repeat(100)))).toMatch(/so bars 2 to 250 are empty$/)
  })
})
