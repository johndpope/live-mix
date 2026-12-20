// What a document writes short, once a change says more of it: it stays, and
// what the change adds stands beside it. And what a change writes short where
// the document says more: that goes into what stands there.

import { describe, expect, it } from 'vitest'

import { type JsonObject, type JsonValue } from '../../core/json'
import { issueLine } from '../issues'
import { changePiece } from '../piece/change'
import { checkPiece } from '../piece/check'
import { finderOf, recording } from './piece-support'

const TAPE = recording('my tape', { seconds: 4 })
const LOOP = recording('my loop', {
  seconds: 4,
  loop: { seconds: 4, tempo: 120, beats: 8, key: null, hits: true },
})

/** A piece in which nothing else is of note. */
const BASE: JsonObject = {
  ...{ title: 'A test', tempo: 120, key: 'C major' },
  parts: { tune: { sound: 'felt-piano' }, drums: { sound: 'drum-kit' } },
  spaces: { room: 'plate-reverb', echo: 'tape-echo' },
  motifs: { theme: 'E4:1 G4:1 C5:2' },
  sections: {
    A: {
      ...{ bars: 1, chords: 'C' },
      play: { tune: 'C4:4', drums: { steps: { kick: 'x...', snare: '..x.' }, step: 1 } },
    },
  },
}

/** `BASE` with something at a place in it, by the names that lead there. */
const having = (place: readonly string[], value: JsonValue): JsonObject => {
  const whole = structuredClone(BASE)
  place.slice(0, -1).reduce((within, name) => (within[name] ??= {}) as JsonObject, whole)[
    place[place.length - 1]
  ] = value
  return whole
}

const at = (document: JsonObject, place: readonly string[]): JsonValue | undefined =>
  place.reduce<JsonValue | undefined>((within, name) => (within as JsonObject)?.[name], document)

/** What stands at `place` once a change says `more` of it, and what is said of that. */
function after(
  place: readonly string[],
  value: JsonValue,
  more: JsonValue,
): { is: JsonValue | undefined; said: string[] } {
  const change = place.reduceRight<JsonValue>((within, name) => ({ [name]: within }), more)
  const { document, issues } = changePiece(having(place, value), change as JsonObject)
  return { is: at(document, place), said: issues.map((each) => `${each.kind}: ${issueLine(each)}`) }
}

const play = ['sections', 'A', 'play', 'tune']

describe('what is written short', () => {
  it.each<[string, readonly string[], JsonValue, JsonObject, JsonObject]>([
    ...([
      [
        'a space by its name',
        ['parts', 'tune', 'send'],
        ...['room', { echo: -18 }, { room: -12, echo: -18 }],
      ],
      [
        'spaces by their names',
        ['parts', 'tune', 'send'],
        ...[['room', 'echo'], { echo: -18 }, { room: -12, echo: -18 }],
      ],
      ['a hand', ['performing'], 'guitar', { amount: 0.5 }, { hand: 'guitar', amount: 0.5 }],
      [
        'the hand of a part',
        ['parts', 'tune', 'performing'],
        ...['guitar', { lead: 0 }, { hand: 'guitar', lead: 0 }],
      ],
      ['a leader', ['parts', 'tune', 'duck'], 'kick', { down: 10 }, { by: 'kick', down: 10 }],
      [
        'several leaders',
        ['parts', 'tune', 'duck'],
        ...[['kick', 'drums.snare'], { back: 1 }, { by: ['kick', 'drums.snare'], back: 1 }],
      ],
      [
        'a pedal',
        ['parts', 'tune', 'pedal'],
        'bars',
        { depth: 0.5 },
        { change: 'bars', depth: 0.5 },
      ],
      [
        'the pedal of a section',
        ['sections', 'A', 'pedal', 'tune'],
        ...[2, { depth: 0.5 }, { change: 2, depth: 0.5 }],
      ],
      [
        'a move',
        ['sections', 'A', 'moves', 'tune.level'],
        ...[[-20, 0], { curve: 'ease-in' }, { values: [-20, 0], curve: 'ease-in' }],
      ],
      ...(
        [
          ['parts', 'tune', 'moves', 'level'],
          ['groups', 'soft', 'moves', 'level'],
          ['spaces', 'wide', 'moves', 'level'],
          ['mix', 'moves', 'level'],
        ] as const
      ).map(
        (place) =>
          [
            `a move of ${place[0]}`,
            place,
            ...[[-20, 0], { curve: 'ease' }, { values: [-20, 0], curve: 'ease' }],
          ] as const,
      ),
      [
        'one effect',
        ['parts', 'tune', 'effects'],
        ...['tape', { params: { drive: 0.4 } }, { device: 'tape', params: { drive: 0.4 } }],
      ],
      [
        'one effect in a list',
        ['mix', 'effects'],
        ...[
          [{ device: 'tape', params: { drive: 0.2, hiss: 0 } }],
          { params: { drive: 0.4 } },
          { device: 'tape', params: { drive: 0.4, hiss: 0 } },
        ],
      ],
      [
        'a part by its sound',
        ['parts', 'tune'],
        'harp',
        { level: -3 },
        { sound: 'harp', level: -3 },
      ],
      [
        'a space by its device',
        ['spaces', 'room'],
        ...['hall-reverb', { level: -3 }, { device: 'hall-reverb', level: -3 }],
      ],
      [
        'a text of notes',
        play,
        'E4:1 G4:1 C5:2',
        { hold: 0.5 },
        { notes: 'E4:1 G4:1 C5:2', hold: 0.5 },
      ],
      [
        'a list of notes',
        play,
        ...[
          [
            ['E4', 1],
            ['G4', 1],
          ],
          { hold: 0.5 },
          {
            notes: [
              ['E4', 1],
              ['G4', 1],
            ],
            hold: 0.5,
          },
        ],
      ],
      ['a list of one note', play, [['E4', 1]], { hold: 0.5 }, { notes: [['E4', 1]], hold: 0.5 }],
      ['a motif by its name', play, 'theme', { up: 2 }, { motif: 'theme', up: 2 }],
      ['a way to follow the chords', play, 'arp', { every: 0.5 }, { follow: 'arp', every: 0.5 }],
      [
        'one thing in a list',
        play,
        ...[
          [{ notes: 'E4:1 G4:1', velocity: 80 }],
          { hold: 0.5 },
          { notes: 'E4:1 G4:1', velocity: 80, hold: 0.5 },
        ],
      ],
      [
        'rows of steps with nothing around them',
        play,
        ...[
          { kick: 'x...' },
          { steps: { snare: '..x.' } },
          { steps: { kick: 'x...', snare: '..x.' } },
        ],
      ],
    ] as unknown as [string, readonly string[], JsonValue, JsonObject, JsonObject][]),
  ])('keeps %s, and has what is said of it beside that', (_, place, value, more, is) => {
    expect(after(place, value, more)).toEqual({ is, said: [] })
  })

  it('is what a piece plays and is sent to from then on', async () => {
    const base = having(['parts', 'tune', 'send'], 'room')
    const { document } = changePiece(base, {
      parts: { tune: { send: { echo: -18 } } },
      sections: { A: { play: { tune: { hold: 0.5 } } } },
    })
    const { piece } = await checkPiece(document)
    expect([...(piece?.parts[0].sends ?? [])]).toEqual([
      ['room', -12],
      ['echo', -18],
    ])
    const [line] = piece?.form[0].lines.get('tune') ?? []
    expect(line).toMatchObject({ kind: 'notes', notes: [{ note: 60, beats: 2 }] })
  })

  it('is read for what it is where a recording plays', async () => {
    const cases: [string, JsonValue, JsonObject, JsonObject][] = [
      ['my loop', '0-2 6-8', { velocity: 80 }, { cut: '0-2 6-8', velocity: 80 }],
      // Places alone are pieces of a loop, and for anything else they are notes.
      ['my loop', '0 2 6', { velocity: 80 }, { cut: '0 2 6', velocity: 80 }],
      ['felt-piano', '60 64 67', { velocity: 80 }, { notes: '60 64 67', velocity: 80 }],
      ['my tape', '0s-.5s', { speed: 0.5 }, { cut: '0s-.5s', speed: 0.5 }],
      ['my tape', 'x..x', { step: 0.5 }, { steps: 'x..x', step: 0.5 }],
      ['my tape', 'C4:1 C4:1', { hold: 0.5 }, { notes: 'C4:1 C4:1', hold: 0.5 }],
    ]
    for (const [sound, value, more, is] of cases) {
      const base = having(play, value)
      base.parts = { tune: { sound }, drums: { sound: 'drum-kit' } }
      const { document } = changePiece(base, { sections: { A: { play: { tune: more } } } })
      expect(at(document, play)).toEqual(is)
      const { piece, issues } = await checkPiece(document, { finder: finderOf(TAPE, LOOP) })
      expect([piece === null, issues.filter(({ kind }) => kind === 'wrong')]).toEqual([false, []])
    }
  })

  it('is no rows of steps where it says itself which way it is, though it looks like one', async () => {
    const shaken = having(['motifs'], { X: 'E4:1 G4:1', xo: 'C5:2' })
    shaken.parts = { tune: { sound: 'my tape' }, drums: { sound: 'felt-piano' } }
    const cases: [part: string, value: JsonObject, more: JsonObject, isRead: boolean][] = [
      ['tune', { steps: 'x..x' }, { hold: 0.5 }, true],
      ['tune', { steps: 'x..x' }, { step: 0.5 }, true],
      ['drums', { motif: 'X' }, { hold: 0.5 }, true],
      ['drums', { motif: 'xo' }, { hold: 0.5 }, true],
      // A motif has no steps, and that is said where the change writes it.
      ['drums', { motif: 'X' }, { step: 0.5 }, false],
    ]
    for (const [part, value, more, isRead] of cases) {
      const base = { ...shaken, sections: { A: { bars: 1, play: { [part]: value } } } }
      const { document } = changePiece(base, { sections: { A: { play: { [part]: more } } } })
      expect(at(document, ['sections', 'A', 'play', part])).toEqual({ ...value, ...more })
      const { issues } = await checkPiece(document, { finder: finderOf(TAPE, LOOP) })
      const wrong = issues.filter(({ kind }) => kind === 'wrong').map(({ path }) => path)
      expect(wrong).toEqual(isRead ? [] : [`sections.A.play.${part}.step`])
    }
  })

  it('has a rhythm for how the chords are followed, which is no row of a kit', async () => {
    const more = { rhythm: 'x..x..x.' }
    const hits = [0, 0.75, 1.5, 2, 2.75, 3.5].map((beat) => ({ beat }))
    for (const follow of ['chords', 'strum', 'arp']) {
      const base = having(play, follow)
      const { document, issues } = changePiece(base, {
        sections: { A: { play: { tune: more } } },
      })
      expect([at(document, play), issues]).toEqual([{ follow, ...more }, []])
      const lines = (await checkPiece(document)).piece?.form[0].lines.get('tune')
      expect(lines).toMatchObject([{ kind: 'follow', options: { rhythm: hits } }])
    }
    expect(after(play, ['chords', 'C2:4'], more).said).toEqual([
      expect.stringContaining('and "rhythm" says of none of them which'),
    ])
    // Beside a row it is as good as one, and is told by the kit that has none.
    const rows = { ...more, C4: 'x...' }
    expect(after(play, 'chords', rows)).toEqual({ is: rows, said: [] })
  })

  it('is all that is played where a recording is held, whatever stands beside that', () => {
    expect(after(play, 'hold', { velocity: 80 }).is).toEqual({ hold: true, velocity: 80 })
  })

  it('gives way to what is all of such a thing by itself', () => {
    const lfo = { lfo: 'sine', every: 2, from: -9, to: 0 }
    const move = ['sections', 'A', 'moves', 'tune.level']
    for (const [place, value, more] of [
      [play, 'C4:4', { steps: { C4: 'x...' } }],
      // Rows of steps with nothing around them say what is played as well.
      [play, 'C4:4', { C4: 'x...' }],
      [play, [['C4', 0, 4]], { C4: 'x...', E4: '..x.' }],
      [move, [-20, 0], lfo],
      [move, -6, { values: [-12, 0] }],
      [['parts', 'tune', 'effects'], 'tape', { device: 'tape-echo' }],
      // Nothing of one that rests or is off could stay.
      [play, 'off', { hold: 0.5 }],
      [['parts', 'tune', 'pedal'], 'off', { depth: 0.5 }],
      [['parts', 'tune', 'performing'], false, { amount: 0.5 }],
    ] as [readonly string[], JsonValue, JsonObject][]) {
      expect(after(place, value, more)).toEqual({ is: more, said: [] })
    }
  })

  it('is the one thing in a list of one, and all of that stays as it does outside of one', () => {
    const notes = { notes: 'C4:4', velocity: 80 }
    const rows = { C4: 'x...', E4: '..x.' }
    const cases: [was: JsonObject, now: JsonValue, is: JsonObject][] = [
      [notes, 'E4:4', { notes: 'E4:4', velocity: 80 }],
      [notes, ['E4:4'], { notes: 'E4:4', velocity: 80 }],
      [notes, { velocity: 60 }, { notes: 'C4:4', velocity: 60 }],
      [rows, { hold: 0.5 }, { steps: rows, hold: 0.5 }],
      [rows, { steps: { C4: 'x.x.' } }, { steps: { C4: 'x.x.', E4: '..x.' } }],
      [rows, { C4: 'x.x.' }, { C4: 'x.x.', E4: '..x.' }],
    ]
    for (const [was, now, is] of cases) {
      expect(after(play, was, now)).toEqual({ is, said: [] })
      expect(after(play, [was], now)).toEqual({ is, said: [] })
    }
    const effects = ['parts', 'tune', 'effects']
    const tape = { device: 'tape', params: { hiss: 0 } }
    for (const was of [tape, [tape]]) {
      expect(after(effects, was, { device: 'tape', params: { drive: 0.4 } })).toEqual({
        is: { device: 'tape', params: { hiss: 0, drive: 0.4 } },
        said: [],
      })
      expect(after(effects, was, { device: 'chorus' })).toEqual({
        is: { device: 'chorus' },
        said: [
          'mended: parts.tune.effects.device: has another device now, so "params" of the one before went',
        ],
      })
    }
  })

  it('goes with the way it was, where that is rows of steps with nothing around them', () => {
    expect(after(play, { C4: 'x...', E4: '..x.' }, { notes: 'G4:4' })).toEqual({
      is: { notes: 'G4:4' },
      said: [
        'mended: sections.A.play.tune.notes: is another way to play, so "C4" and "E4" of the one before went',
      ],
    })
  })

  it('is told where it was a list of several, since all of them give way to one', () => {
    const others: [readonly string[], JsonValue, JsonObject, string][] = [
      [
        play,
        ['C4:4', { follow: 'chords' }],
        { notes: 'G4:4' },
        'mended: sections.A.play.tune: takes the place of a list of 2 things that sound together, so none of those is left: a list is written whole, with each of them in it',
      ],
      [
        ['parts', 'tune', 'effects'],
        ['tape', 'chorus'],
        { device: 'tape-echo' },
        'mended: parts.tune.effects: takes the place of a list of 2 effects, so none of those is left: a list is written whole, with each of them in it',
      ],
    ]
    for (const [place, value, more, line] of others) {
      expect(after(place, value, more)).toEqual({ is: more, said: [line] })
    }
  })

  it('keeps no name of a space that there is none of, so that one that was refused is put right', () => {
    const send = ['parts', 'tune', 'send']
    for (const [value, more, is] of [
      ['rom', { room: -14 }, { room: -14 }],
      [['echo', 'rom'], { room: -14 }, { echo: -12, room: -14 }],
    ] as [JsonValue, JsonObject, JsonObject][]) {
      expect(after(send, value, more)).toEqual({ is, said: [] })
    }
    // One that the change brings is a space, and one that it takes away is none.
    const base = having(send, ['hall', 'room'])
    const { document } = changePiece(base, {
      spaces: { hall: 'hall-reverb', room: null },
      parts: { tune: { send: { echo: -18 } } },
    })
    expect(at(document, send)).toEqual({ hall: -12, echo: -18 })
  })

  it('gives way to rows of steps of which one is taken out', () => {
    const { is, said } = after(play, 'C4:4', { C4: 'x...', E4: null })
    expect(is).toEqual({ C4: 'x...' })
    expect(said.join()).not.toContain('wrong')
  })

  it('stays as it was where several stand in a list, and it is told how that is changed', () => {
    const [one, other] = ['C4:4', { notes: 'E4:4' }]
    for (const both of [
      [one, other],
      [other, one],
    ]) {
      expect(after(play, both, { hold: 0.5 })).toEqual({
        is: both,
        said: [
          'wrong: sections.A.play.tune: is a list of 2 things that sound together, and "hold" says of none of them which: a list is written whole, with each of them in it',
        ],
      })
    }
    const effects = ['tape', { device: 'chorus' }]
    expect(after(['mix', 'effects'], effects, { params: { drive: 0.4 } })).toEqual({
      is: effects,
      said: [
        'wrong: mix.effects: is a list of 2 effects, and "params" says of none of them which: a list is written whole, with each of them in it',
      ],
    })
  })

  it('leaves what it was handed as it was', () => {
    const base = having(play, ['C4:4', 'E4:4'])
    const change = { sections: { A: { play: { tune: { hold: 0.5 } } } } }
    const before = structuredClone([base, change])
    changePiece(base, change)
    expect([base, change]).toEqual(before)
  })
})

describe('what a change writes short', () => {
  const pedal = { change: 'bars', depth: 0.5 }

  it.each<[string, readonly string[], JsonObject, JsonValue, JsonObject]>([
    [
      'several leaders',
      ['parts', 'tune', 'duck'],
      { by: 'kick', down: 10 },
      ['kick', 'drums.snare'],
      { by: ['kick', 'drums.snare'], down: 10 },
    ],
    [
      'a pedal by the beats from one change to the next',
      ['parts', 'tune', 'pedal'],
      pedal,
      2,
      { ...pedal, change: 2 },
    ],
    [
      'a pedal by the beats it is changed on',
      ['sections', 'A', 'pedal', 'tune'],
      pedal,
      [0, 2.5],
      { ...pedal, change: [0, 2.5] },
    ],
    [
      'a list of notes',
      play,
      { notes: 'C4:4', velocity: 80 },
      [
        ['E4', 0, 1],
        ['G4', 1, 1],
      ],
      {
        notes: [
          ['E4', 0, 1],
          ['G4', 1, 1],
        ],
        velocity: 80,
      },
    ],
  ])('goes into what stands there: %s', (_, place, value, now, is) => {
    expect(after(place, value, now)).toEqual({ is, said: [] })
  })

  it('is read for what it is where a recording plays', async () => {
    const cases: [string, JsonObject, string, JsonObject][] = [
      ['my loop', { cut: '0-2', velocity: 80 }, '4-6', { cut: '4-6', velocity: 80 }],
      ['my tape', { cut: '0s-.5s', speed: 0.5 }, '1s-2s', { cut: '1s-2s', speed: 0.5 }],
      ['my tape', { steps: 'x..x', step: 0.5 }, 'x.x.', { steps: 'x.x.', step: 0.5 }],
      ['my tape', { notes: 'C4:1', hold: 0.5 }, 'D4:1', { notes: 'D4:1', hold: 0.5 }],
      ['felt-piano', { notes: 'C4:4', hold: 0.5 }, '60 64', { notes: '60 64', hold: 0.5 }],
      // One that did not say yet what it plays.
      ['felt-piano', { velocity: 80 }, 'D4:1', { notes: 'D4:1', velocity: 80 }],
    ]
    for (const [sound, value, now, is] of cases) {
      const base = having(play, value)
      base.parts = { tune: { sound }, drums: { sound: 'drum-kit' } }
      const { document } = changePiece(base, { sections: { A: { play: { tune: now } } } })
      expect(at(document, play)).toEqual(is)
      const { piece, issues } = await checkPiece(document, { finder: finderOf(TAPE, LOOP) })
      expect([piece === null, issues.filter(({ kind }) => kind === 'wrong')]).toEqual([false, []])
    }
  })

  it('is read by the sound that the same change names', () => {
    const change = {
      parts: { tune: { sound: 'my loop' } },
      sections: { A: { play: { tune: '0 2 6' } } },
    }
    const { document } = changePiece(having(play, { notes: 'C4:4', velocity: 80 }), change)
    expect(at(document, play)).toBe('0 2 6')
  })

  it('takes the place of all that stood there where it is all of such a thing by itself', () => {
    const cases: [readonly string[], JsonObject, JsonValue][] = [
      // One that is off goes down no way at all.
      [['parts', 'tune', 'pedal'], pedal, 'off'],
      [['sections', 'A', 'pedal', 'tune'], pedal, 'off'],
      [['parts', 'tune', 'send'], { room: -14, echo: -20 }, ['room']],
      [['parts', 'tune', 'effects'], { device: 'tape', params: { drive: 0.4 } }, ['chorus']],
      [['sections', 'A', 'moves', 'tune.level'], { values: [-20, 0], curve: 'ease-in' }, [-12, 0]],
      [play, { notes: 'C4:4', velocity: 80 }, ['C4:4', 'E4:4']],
      [play, { notes: 'C4:4', velocity: 80 }, 'off'],
    ]
    for (const [place, value, now] of cases) {
      expect(after(place, value, now)).toEqual({ is: now, said: [] })
    }
  })
})
