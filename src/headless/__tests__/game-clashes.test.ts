// What a bank is told of the notes of its music: the wrong things that make_music tells of a piece,
// each with its place in the bank, and nothing of parts that no dial ever has in together.

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { type JsonObject } from '../../core/json'
import { setAssetReader } from '../../dsp/assets'
import { createDials } from '../../game/dials'
import { createLineup } from '../../game/layers'
import { type GameBank } from '../../game/types'
import { applyChange } from '../change'
import { clashesToMend } from '../game/clashes'
import { gapsOfDials } from '../game/gaps'
import { thingsOf } from '../game/things'
import { type MusicMade, toMend } from '../game/to-mend'
import { type ToMend } from '../report/game'
import { type Problem } from '../report/types'
import { type ToolHost } from '../tools/host'
import { keepVerdict } from '../tools/keep-verdict'
import { makeMusic } from '../tools/make-music'
import { callTool } from '../tools/tool'
import { type Work } from '../tools/works'
import { withFiles } from './game-support'
import { STRICT } from './piece-support'
import { readAssetsFromSource } from './support'
import { hostOf } from './tools-support'

vi.setConfig({ testTimeout: 60_000 })
beforeAll(readAssetsFromSource)
afterAll(() => setAssetReader(undefined))

const RATE = 48_000
/** A key that is struck and dies away, with four partials. */
const struck = (hz: number, gain: number): Float32Array =>
  Float32Array.from({ length: 2.5 * RATE }, (_, i) =>
    [1, 2, 3, 4].reduce(
      (sum, n) => sum + (gain * Math.sin((2 * Math.PI * hz * n * i) / RATE)) / n,
      0,
    ),
  ).map((each, i) => each * Math.exp(-i / RATE / 1.2))

const CHORDS = Array.from({ length: 4 }, () => '[D4 F4 A4]:4').join(' | ')
/** A bar that a voice has something in, among four. */
const inBar = (bar: number, notes: string): string =>
  Array.from({ length: 4 }, (_, at) => (at === bar ? notes : 'r:4')).join(' | ')

/** Keys that play D minor for four bars, under the voices that are given. */
const harbour = (voices: Readonly<Record<string, string>>, more: JsonObject = {}): JsonObject => ({
  ...{ key: 'D minor', tempo: 120, feel: STRICT },
  parts: {
    keys: { sound: 'tine-piano' },
    ...Object.fromEntries(Object.keys(voices).map((name) => [name, { sound: 'flute' }])),
  },
  sections: { A: { bars: 4, chords: 'Dm | Dm | Dm | Dm', play: { keys: CHORDS, ...voices } } },
  ...more,
})
const WRONG = harbour({ voice: inBar(2, 'Eb4:3 r:1') })

async function toldOf(
  bank: JsonObject,
  { host = hostOf(), strengths }: { host?: ToolHost } & Pick<MusicMade, 'strengths'> = {},
): Promise<{ clashes: ToMend[]; all: ToMend[] }> {
  const its = bank as unknown as GameBank
  const { things, issues } = await thingsOf(its, host)
  expect(issues.filter(({ kind }) => kind === 'wrong')).toEqual([])
  const { clashes } = await clashesToMend(its, things, host)
  return { clashes: [...clashes], all: await toMend(its, things, { strengths, clashes }) }
}
const clashesIn = async (bank: JsonObject, host?: ToolHost): Promise<ToMend[]> =>
  (await toldOf(bank, { host })).clashes
/** What stands before the first full stop of each line, which is all that a person is told of it. */
const said = (all: readonly ToMend[]): string[] => all.map((each) => each.said)

describe('a wrong note in the music of a bank', () => {
  it('is told as make_music tells it, with its place in the bank, and is gone once that is done', async () => {
    const host = hostOf()
    const bank = { music: { harbour: { piece: WRONG } } }
    const clashes = await clashesIn(bank, host)
    expect(clashes).toEqual([
      {
        said: 'music.harbour: "voice" rubs with "keys": Eb4 beside D4, a half step apart, for 3 beats in A, bar 3, beat 1 (0:04).',
        how: 'Write D4 or F4 for Eb4 in A, bar 3, beat 1. The whole line goes into the bank as {"music":{"harbour":{"piece":{"sections":{"A":{"play":{"voice":"…"}}}}}}}.',
      },
    ])
    const alone = await callTool(makeMusic, { piece: { title: 'It', ...WRONG }, check: true }, host)
    const [{ said: line, how = '' }] = clashes
    expect(alone.text).toContain(`1. clash: ${line.slice('music.harbour: '.length, -1)}\n`)
    expect(alone.text).toContain(`\n   ${how.split('. ')[0]}\n`)

    const place = how
      .slice(how.indexOf('{'), -1)
      .replace('"…"', JSON.stringify(inBar(2, 'F4:3 r:1')))
    const obeyed = applyChange(bank, JSON.parse(place) as JsonObject) as JsonObject
    expect(await clashesIn(obeyed, host)).toEqual([])
  })

  it('has the change of that place alone where the note is of a motif that is right in others', async () => {
    const over = (chord: string, keys: string): JsonObject => ({
      ...{ bars: 2, chords: `Dm | ${chord}` },
      play: { keys: `[D4 F4 A4]:4 | ${keys}:4`, voice: 'theme' },
    })
    const piece = harbour(
      { voice: 'theme' },
      {
        motifs: { theme: 'D4:4 | C4:2 E4:2' },
        sections: { A: over('C', '[C4 E4 G4]'), B: over('A', '[C#4 E4 A4]') },
        form: 'A B',
      },
    )
    const bank = { music: { harbour: { piece } } }
    const clashes = await clashesIn(bank)
    const change = {
      music: { harbour: { piece: { sections: { B: { play: { voice: 'D4:4 | Db4:2 E4:2' } } } } } },
    }
    expect(clashes).toEqual([
      {
        said: 'music.harbour: "voice" rubs with "keys": C4 beside Db4, a half step apart, for 1.9 beats in B, bar 2, beat 1 (0:06).',
        change,
        how: 'Write Db4 or B3 for C4 in B, bar 2, beat 1. Leave the motif "theme" as it is, since A plays it as well, and write its notes out in B.',
      },
    ])
    expect(await clashesIn(applyChange(bank, change) as JsonObject)).toEqual([])
  })

  it('is told of three parts at the most, and the last says how many more there are', async () => {
    const wrong = ['one', 'two', 'three', 'four', 'five'].map(
      (name, at) => [name, inBar(at % 4, `Eb4:${3 - at / 2} r:${1 + at / 2}`)] as const,
    )
    const some = (count: number) => ({
      music: { harbour: { piece: harbour(Object.fromEntries(wrong.slice(0, count))) } },
    })
    const host = hostOf()
    const lines = said(await clashesIn(some(5), host))
    expect(lines.map((line) => /^music\.harbour: "(\w+)" rubs/.exec(line)?.[1])).toHaveLength(3)
    expect(lines[2]).toMatch(/\)\. 2 more things are wrong with its notes\.$/)
    expect(said(await clashesIn(some(4), host))[2]).toMatch(
      /\)\. 1 more thing is wrong with its notes\.$/,
    )
    const three = said(await clashesIn(some(3), host))
    expect(three).toHaveLength(3)
    expect(three.join()).not.toContain('more thing')
  })

  it('stands after a hole of the music and before all else', async () => {
    const layers = {
      calm: { parts: ['keys', 'voice'], when: { danger: [0, 0.4] } },
      storm: { parts: ['high'], when: { danger: 0.6 } },
    }
    const piece = harbour({ voice: inBar(2, 'Eb4:3 r:1'), high: inBar(0, 'A5:4') })
    const strength = {
      phrases: [
        { section: 'A', seconds: 8, layers: { calm: 1, storm: 1 }, parts: ['keys', 'high'] },
      ],
      parts: [
        { name: 'keys', layer: 'calm', isTune: false },
        { name: 'high', layer: 'storm', isTune: true },
      ],
    }
    const { all } = await toldOf(
      { dials: { danger: 0 }, music: { harbour: { piece, layers } }, mix: { music: -8 } },
      { strengths: new Map([['harbour', strength]]) },
    )
    expect(said(all).map((line) => line.slice(0, 41))).toEqual([
      'music.harbour: With "danger" between 0.4 ',
      'music.harbour: "voice" rubs with "keys": ',
      'music.harbour: Nothing new comes in it af',
      'mix: Nobody speaks in this game, and the ',
    ])
  })

  it('is told of music that is played live, and of a sting that is a piece', async () => {
    const live = {
      ...WRONG,
      parts: { keys: { sound: 'dream-pad' }, voice: { sound: 'dream-pad' } },
    }
    const clashes = await clashesIn({
      music: { harbour: { piece: live, live: true } },
      stings: { won: { piece: WRONG } },
    })
    expect(said(clashes)).toEqual([
      expect.stringMatching(/^music\.harbour: "voice" rubs with "keys": Eb4 beside D4/),
      expect.stringMatching(/^stings\.won: "voice" rubs with "keys": Eb4 beside D4/),
    ])
    expect(clashes[1].how).toContain(
      '{"stings":{"won":{"piece":{"sections":{"A":{"play":{"voice":"…"}}}}}}}',
    )
  })

  it('is not told of a sting where only another round of it would have the two together', async () => {
    // A pedal holds the last note over the end of the piece. In music it is there as the next round begins.
    const round = {
      ...{ key: 'D minor', tempo: 120, loop: true, feel: STRICT },
      parts: { keys: { sound: 'tine-piano' }, voice: { sound: 'tine-piano', pedal: 'down' } },
      sections: { A: { bars: 2, play: { keys: '[D4 F4 A4]:4 | r:4', voice: 'r:4 | r:3 Eb4:1' } } },
    }
    const clashes = await clashesIn({
      music: { harbour: { piece: round } },
      stings: { won: { piece: round } },
    })
    expect(said(clashes)).toEqual([
      expect.stringMatching(/^music\.harbour: "voice" rubs with "keys": Eb4 beside D4/),
    ])
  })

  it('has a change that is ready where that is no matter of one note, and is gone after that', async () => {
    const piece = {
      ...{ key: 'F major', tempo: 120, feel: STRICT },
      parts: { keys: { sound: 'tine-piano', pedal: 'down' } },
      sections: {
        A: { bars: 2, chords: 'Am7 | Bbmaj7', play: { keys: 'r:3 [E3 G3 C4]:1 | [F3 A3 D4]:4' } },
      },
    }
    const bank = { music: { harbour: { piece } } }
    const [{ said: line, change = {}, how }, ...others] = await clashesIn(bank)
    expect(line).toContain('music.harbour: two notes of "keys" rub: E3 beside F3')
    expect(change).toEqual({
      music: { harbour: { piece: { parts: { keys: { pedal: 'chords' } } } } },
    })
    expect(how).toBe('Only its pedal holds that on: "chords" lets it up where the harmony changes.')
    expect(others).toEqual([])
    expect(await clashesIn(applyChange(bank, change) as JsonObject)).toEqual([])
  })

  it('has the sound of the part for its place where that has a second note by itself', async () => {
    const [high, low] = [struck(261.6, 0.2), struck(164.8, 0.09)]
    const two = { channels: [high.map((each, i) => each + low[i])], sampleRate: RATE }
    const files = withFiles({ './two.wav': two })
    const parts = { keys: { sound: 'tine-piano' }, voice: { sound: './two.wav', role: 'lead' } }
    const piece = harbour({ voice: 'D4:4 | F4:4 | A4:4 | D4:4' }, { parts })
    const [{ said: line, how }] = await clashesIn({ music: { harbour: { piece } } }, hostOf(files))
    expect(line).toMatch(/^music\.harbour: "voice" sounds a second note with its keys, .*\.$/)
    expect(how).toBe(
      'Give it another sound, or write it so that both notes fit. Another sound goes into the bank as {"music":{"harbour":{"piece":{"parts":{"voice":{"sound":"…"}}}}}}.',
    )
  })
})

describe('a piece that the bank has by its name', () => {
  const kept = async (): Promise<ToolHost> => {
    const host = hostOf()
    await callTool(makeMusic, { piece: { title: 'Harbour at six', ...WRONG } }, host)
    return host
  }
  const byName = { music: { harbour: { piece: 'harbour-at-six' } } }

  it('has the change beside its name', async () => {
    const [{ how }] = await clashesIn(byName, await kept())
    expect(how).toContain(
      '{"music":{"harbour":{"piece":{"from":"harbour-at-six@1","change":{"sections":{"A":{"play":{"voice":"…"}}}}}}}}',
    )
  })

  it('is not told what somebody called fine who has heard it, but where a change is made to it', async () => {
    const host = await kept()
    const words = { of: 'harbour-at-six@1', fine: ['clash'] }
    expect((await callTool(keepVerdict, words, host)).failed).toBeUndefined()
    expect(await clashesIn(byName, host)).toEqual([])
    const changed = { from: 'harbour-at-six@1', change: { tempo: 120 } }
    expect(await clashesIn({ music: { harbour: { piece: changed } } }, host)).toHaveLength(1)
  })

  const SECOND: Problem = {
    ...{ code: 'unwritten_notes', parts: ['keys'], measured: 7, wanted: 0 },
    said: '"keys" sounds a second note with its keys, 7 half steps over each and 9.6 dB softer: A4 over D4',
    how: 'Give it another sound, or write it so that both notes fit',
  }
  /** The same host, for which the report of the piece names more than its struck keys gave away. */
  const withMore = async (
    also: (clash: Problem) => readonly Problem[],
    more: Partial<Work> = {},
    host?: ToolHost,
  ): Promise<ToolHost> => {
    const its = host ?? (await kept())
    const found = await its.works.open('harbour-at-six@1')
    if (!('work' in found)) throw new Error('It was kept')
    const { report } = found.work
    const problems = [...report.problems, ...also(report.problems[0])]
    const work = { ...found.work, report: { ...report, problems } }
    const open = () => Promise.resolve({ work: { ...work, ...more } })
    return { ...its, works: { ...its.works, open } }
  }
  const withSecondNote = (more?: Partial<Work>): Promise<ToolHost> => withMore(() => [SECOND], more)

  it('is told what its own report has against its notes, after what its struck keys gave away', async () => {
    const clashes = await clashesIn(byName, await withSecondNote())
    expect(said(clashes)).toEqual([
      expect.stringMatching(/^music\.harbour: "voice" rubs with "keys": Eb4 beside D4/),
      'music.harbour: "keys" sounds a second note with its keys, 7 half steps over each and 9.6 dB softer: A4 over D4.',
    ])
    expect(clashes[1].how).toBe(
      'Give it another sound, or write it so that both notes fit. Another sound goes into the bank as {"music":{"harbour":{"piece":{"from":"harbour-at-six@1","change":{"parts":{"keys":{"sound":"…"}}}}}}}. Only the report of the finished piece has this, and nothing of a report is told of a piece that stands in the bank with a change. So send {"from":"harbour-at-six@1","change":{…}} to make_music first, and put the name of what it makes into the bank.',
    )
  })

  it('has once how to find out whether that is gone, since a change in the bank leaves no report to ask', async () => {
    const host = await withMore(() => [SECOND, { ...SECOND, parts: ['voice'] }])
    const all = await clashesIn(byName, host)
    expect(all.map(({ how = '' }) => how.includes('to make_music first'))).toEqual([
      false,
      true,
      false,
    ])
    const change = { sections: { A: { play: { voice: inBar(2, 'F4:3 r:1') } } } }
    const obeyed = { music: { harbour: { piece: { from: 'harbour-at-six@1', change } } } }
    expect(await clashesIn(obeyed, host)).toEqual([])
  })

  it('is told that a room holds a chord over the next one, but where a game plays it live and without its rooms', async () => {
    const host = await withMore(() => [
      { ...SECOND, code: 'chord_rings_on', said: 'what the room gives back of "keys" rings on' },
    ])
    const harbour = byName.music.harbour
    const rings = 'music.harbour: what the room gives back of "keys" rings on.'
    expect(said(await clashesIn({ music: { harbour } }, host))).toContain(rings)
    const live = said(await clashesIn({ music: { harbour: { ...harbour, live: true } } }, host))
    expect(live).toEqual([expect.stringMatching(/^music\.harbour: "voice" rubs with "keys"/)])
  })

  it('is told once of one note, whatever its report calls that and whichever part it names first', async () => {
    const host = await withMore((clash) => {
      const [{ notes = [], ...at }] = clash.at ?? []
      const [mine, its] = notes
      return [
        { ...clash, code: 'tone_outside', parts: ['voice'], at: [{ ...at, notes: [mine] }] },
        { ...clash, parts: ['keys', 'voice'], at: [{ ...at, notes: [its, mine] }] },
      ]
    })
    expect(said(await clashesIn(byName, host))).toEqual([
      expect.stringMatching(/^music\.harbour: "voice" rubs with "keys": Eb4 beside D4/),
    ])
  })

  it('is told of all else that its report has against a part of which something is told', async () => {
    const [another, elsewhere, whole] = ['another note', 'the other part', 'its sound']
    const host = await withMore((clash) => {
      const [at] = clash.at ?? []
      return [
        { ...clash, code: 'tone_outside', said: another, at: [{ ...at, bar: 1 }] },
        { ...clash, said: elsewhere, parts: ['keys', 'voice'], at: [{ ...at, notes: ['A4'] }] },
        { ...SECOND, said: whole, parts: ['voice'] },
      ]
    })
    expect(said(await clashesIn(byName, host))).toEqual([
      expect.stringMatching(/"voice" rubs with "keys"/),
      `music.harbour: ${another}.`,
      `music.harbour: ${elsewhere}. 1 more thing is wrong with its notes.`,
    ])
  })

  it('is told nothing that its report has against anything but its notes', async () => {
    const quiet = { code: 'hidden_part', parts: ['keys'], said: '"keys" is hidden' } as const
    const lines = said(await clashesIn(byName, await withMore(() => [quiet, SECOND])))
    expect(lines).toEqual([
      expect.stringMatching(/"voice" rubs with "keys"/),
      expect.stringMatching(/"keys" sounds a second note/),
    ])
  })

  it('is not told what its report alone has, where somebody called that fine', async () => {
    const host = await withSecondNote()
    const words = { of: 'harbour-at-six@1', fine: ['unwritten_notes'] }
    expect((await callTool(keepVerdict, words, host)).failed).toBeUndefined()
    expect(said(await clashesIn(byName, host))).toEqual([
      expect.stringMatching(/"voice" rubs with "keys"/),
    ])
  })

  it('is told what its report has where it is a sting', async () => {
    const lines = said(
      await clashesIn({ stings: { won: { piece: 'harbour-at-six' } } }, await withSecondNote()),
    )
    expect(lines).toEqual([
      expect.stringMatching(/^stings\.won: "voice" rubs with "keys"/),
      expect.stringMatching(/^stings\.won: "keys" sounds a second note/),
    ])
  })

  it('is told nothing of a report that another version of live-mix made', async () => {
    const lines = said(await clashesIn(byName, await withSecondNote({ liveMix: '0.0.1' })))
    expect(lines).toEqual([expect.stringMatching(/"voice" rubs with "keys"/)])
  })

  it('is told nothing of what its report heard in parts that no dial has in together', async () => {
    const layers = {
      calm: { parts: ['voice'], when: { danger: [0, 0.4] } },
      storm: { parts: ['keys'], when: { danger: 0.6 } },
    }
    const bank = {
      dials: { danger: 0 },
      music: { harbour: { piece: 'harbour-at-six', layers } },
    }
    expect(said(await clashesIn(bank, await withSecondNote()))).toEqual([
      expect.stringMatching(/^music\.harbour: "keys" sounds a second note/),
    ])
  })

  it('is not told that either where the note is wrong beside two parts at once', async () => {
    const host = hostOf()
    const more = harbour({ voice: inBar(2, 'Eb4:3 r:1'), pad: '[D4 A4]:16' })
    await callTool(makeMusic, { piece: { title: 'Harbour at six', ...more } }, host)
    expect(said(await clashesIn(byName, host))).toEqual([
      expect.stringContaining('"voice" rubs with'),
    ])
    await callTool(keepVerdict, { of: 'harbour-at-six@1', fine: ['clash'] }, host)
    expect(await clashesIn(byName, host)).toEqual([])
  })

  it('is told where only one of its places is fine, with the words for that one', async () => {
    const host = hostOf()
    const { sections, ...rest } = WRONG
    const { A } = sections as { A: JsonObject }
    const twice = { ...rest, title: 'Harbour at six', sections: { A, B: A } }
    await callTool(makeMusic, { piece: twice }, host)
    await callTool(keepVerdict, { of: 'harbour-at-six@1', fine: ['clash: voice in A'] }, host)
    const [line, ...others] = said(await clashesIn(byName, host))
    expect(line).toContain('and in 1 more place: B, bar 3, beat 1 (0:12) (the person said of')
    expect(line).toMatch(/of harbour-at-six@1 that this is fine, here at 0:04 \(bar 3\)\)\.$/)
    expect(others).toEqual([])
  })
})

/** The layers that a game has in once its dial, which stood at `from`, has come `to` a place and stays there. */
function inAt(layers: Record<string, object>, from: number, to: number): string[] {
  const [lineup, dials] = [createLineup('harbour', layers, 1), createDials({ danger: from })]
  const heard = [0, 10, 20, 30].map((at) => {
    if (at === 10) dials.set('danger', to, at)
    return lineup.phrase(at, dials.read(at)).layers
  })
  return [...heard[3]]
}

describe('a note that is wrong in more sections than a line has room for', () => {
  const { sections, ...rest } = WRONG
  const { A } = sections as { A: { play: JsonObject } }
  const short = { ...A, play: { ...A.play, voice: inBar(2, 'Eb4:1 r:3') } }
  const piece = {
    ...rest,
    title: 'Harbour at six',
    sections: { A: short, B: short, C: short, D: A },
  }

  it('has the places of the notes that it names, with the worst of them', async () => {
    const [{ how = '' }] = await clashesIn({ music: { harbour: { piece } } })
    const named = [...how.matchAll(/ for Eb4 in (\w), bar/g)].map(([, name]) => name)
    expect(named).toContain('D')
    expect(named).toHaveLength(3)
    const place = JSON.parse(how.slice(how.indexOf('{'), -1)) as typeof WRONG
    expect(place).toEqual({
      music: {
        harbour: {
          piece: {
            sections: Object.fromEntries(named.map((name) => [name, { play: { voice: '…' } }])),
          },
        },
      },
    })
  })

  it('is told for as long as one of the sections is not fine by them', async () => {
    const host = hostOf()
    await callTool(makeMusic, { piece }, host)
    const bank = { music: { harbour: { piece: 'harbour-at-six' } } }
    const fineIn = async (...names: string[]): Promise<number> => {
      const fine = names.map((name) => `clash: voice in ${name}`)
      await callTool(keepVerdict, { of: 'harbour-at-six@1', fine }, host)
      return (await clashesIn(bank, host)).length
    }
    // A line has three times at the most, and none of the last section that has it.
    expect(await fineIn('D', 'A', 'B')).toBe(1)
    expect(await fineIn('C')).toBe(0)
  })
})

describe('layers', () => {
  /** A voice that is in where the first range has it, and keys where the second does. */
  const layered = (voice: JsonObject, keys?: JsonObject): JsonObject => ({
    dials: { danger: 0, night: 0 },
    music: {
      harbour: {
        piece: WRONG,
        layers: {
          calm: { parts: ['voice'], ...voice },
          ...(keys && { storm: { parts: ['keys'], ...keys } }),
        },
      },
    },
  })
  const host = hostOf()
  const isTold = async (...of: Parameters<typeof layered>): Promise<boolean> =>
    (await clashesIn(layered(...of), host)).length > 0

  it('that no place of a dial has in together are not held against each other', async () => {
    expect(await isTold({ when: { danger: [0, 0.4] } }, { when: { danger: 0.6 } })).toBe(false)
    expect(await isTold({ when: { danger: 0.6 } }, { when: { danger: [0, 0.54] } })).toBe(false)
    // One dial that keeps them apart is enough.
    const night = { night: [0, 1] }
    expect(
      await isTold({ when: { danger: 0.6, ...night } }, { when: { danger: [0, 0.4], ...night } }),
    ).toBe(false)
    // One without any chance never comes in.
    expect(await isTold({ chance: 0 })).toBe(false)
  })

  it('are held against each other where they can be in together, if only in one value or by chance', async () => {
    expect(await isTold({ when: { danger: [0, 0.5] } }, { when: { danger: [0.5, 1] } })).toBe(true)
    expect(await isTold({ when: { danger: [0, 0.7] } }, { when: { danger: 0.6 } })).toBe(true)
    expect(await isTold({ when: { danger: [0, 0.4] } }, { when: { night: 0.6 } })).toBe(true)
    expect(await isTold({ chance: 0.1 }, { chance: 0.1 })).toBe(true)
  })

  it('are held against each other where the one is still in as the other comes', async () => {
    const low = { when: { danger: [0, 0.59] } }
    expect(inAt({ low, high: { when: { danger: 0.6 } } }, 0, 0.6)).toEqual(['low', 'high'])
    expect(await isTold({ when: { danger: 0.6 } }, low)).toBe(true)
    // Near the end of a dial that is so on the way down alone.
    const first = { when: { danger: [0, 0.95] } }
    expect(inAt({ first, last: { when: { danger: 0.98 } } }, 1, 0.95)).toEqual(['first', 'last'])
    expect(inAt({ first, last: { when: { danger: 0.98 } } }, 0, 0.98)).toEqual(['last'])
    expect(await isTold(first, { when: { danger: 0.98 } })).toBe(true)
  })

  it('are held against what is always there', async () => {
    expect(await isTold({ when: { danger: 0.6 } })).toBe(true)
  })

  it('are each held against all that is in with them, where not all of them are', async () => {
    const parts = {
      keys: inBar(2, '[D4 F4 A4]:4'),
      one: 'D4:4 | r:4 | r:4 | F4:4',
      two: 'r:4 | D4:4 | r:4 | E4:4',
      three: 'Eb4:4 | Eb4:4 | r:4 | r:4',
    }
    const layers = {
      calm: { parts: ['one'], when: { danger: [0, 0.4] } },
      near: { parts: ['three'], when: { danger: [0.2, 0.8] } },
      storm: { parts: ['two'], when: { danger: 0.6 } },
    }
    const bank = { dials: { danger: 0 }, music: { harbour: { piece: harbour(parts), layers } } }
    // The first and the second of them are a half step apart in the last bar, and never heard together.
    expect(
      said(await clashesIn(bank, host))
        .map((line) => line.slice(0, line.indexOf(',')))
        .sort(),
    ).toEqual([
      'music.harbour: "three" rubs with "one": Eb4 beside D4',
      'music.harbour: "three" rubs with "two": Eb4 beside D4',
    ])
  })

  it('that only touch in one value have the change that keeps them apart, and no hole comes of that while the music plays', async () => {
    const night = {
      ...{ tempo: 100, feel: STRICT },
      parts: {
        ...{ piano: { sound: 'felt-piano', role: 'lead' }, pad: { sound: 'Warm chorus pad' } },
        ...{ horns: { sound: 'horns', role: 'lead' }, low: { sound: 'string-bass', role: 'bass' } },
      },
      sections: {
        A: {
          bars: 4,
          play: {
            piano: 'E4:2 G4:2 | A4:2 E4:2 | F4:2 A4:2 | G4:4',
            pad: '[C4 E4 G4 B4]:4 | [A3 C4 E4 G4]:4 | [F3 A3 C4 E4]:4 | [G3 B3 D4 F4]:4',
            horns: 'Eb4:2 Gb4:2 | Ab4:2 F4:2 | Gb4:2 Bb4:2 | Ab4:4',
            low: 'Eb2:4 | Db2:4 | Eb2:4 | Db2:4',
          },
        },
      },
    }
    const layers = {
      calm: { parts: ['piano', 'pad'], when: { danger: [0, 0.5] } },
      storm: { parts: ['horns', 'low'], when: { danger: 0.5 } },
    }
    const bank = { dials: { danger: 0 }, music: { night: { piece: night, layers } } }
    const [first, ...others] = await clashesIn(bank, host)
    const apart = { music: { night: { layers: { calm: { when: { danger: [0, 0.4499] } } } } } }
    // It is ready to be sent, on each line that it answers. None of them has the notes of one harmony
    // written into the other, but for whoever wants to hear both at once.
    expect(first.change).toEqual(apart)
    expect(first.how).toMatch(
      /^These are in together only while a dial stands about where one layer ends and another begins\. After this change they never are, so each keeps a harmony of its own, and no hole comes of it while the music plays\. Music that begins with the dial between the two has neither until that is turned to where one of them plays\. Where they are to be heard together there, write G4 or A4 for G#4 in A, bar 2, beat 1\.$/,
    )
    expect(others.length).toBeGreaterThan(0)
    for (const { change, how } of others) {
      expect(change).toEqual(apart)
      expect(how).toMatch(
        /^The same change answers this\. Where they are to be heard together there, /,
      )
    }

    // It is the same for one that ends a little sooner, and is still in at 0.5.
    const near = { ...layers, calm: { ...layers.calm, when: { danger: [0, 0.47] } } }
    const nearly = { ...bank, music: { night: { piece: night, layers: near } } }
    expect((await clashesIn(nearly, host))[0].change).toEqual(apart)

    const after = applyChange(bank, apart) as JsonObject
    expect(await clashesIn(after, host)).toEqual([])
    // No place of the dial has both in after that, from wherever it came, and none has neither.
    const its = { ...layers, calm: { ...layers.calm, when: { danger: [0, 0.4499] } } }
    expect(inAt(layers, 0, 0.5)).toEqual(['calm', 'storm'])
    for (const to of [0.44, 0.45, 0.46, 0.49, 0.5, 0.51, 0.55]) {
      expect([to, inAt(its, 0, to).length, inAt(its, 1, to).length]).toEqual([to, 1, 1])
    }
    // Music that begins between the two has neither: what is not in yet comes at its own mark alone. So it
    // is with every two ranges that are never in together, since what is in stays for a while past its mark.
    expect([0.46, 0.49].map((at) => inAt(its, at, at))).toEqual([[], []])
    expect(inAt(its, 0.46, 0.44)).toEqual(['calm'])
    const strong = { calm: 0.01, storm: 0.01 }
    const strength = {
      phrases: [{ section: 'A', seconds: 9.6, layers: strong, parts: ['piano', 'low'] }],
      parts: [
        { name: 'piano', layer: 'calm', isTune: true },
        { name: 'low', layer: 'storm', isTune: false },
      ],
    }
    const { music, dials } = after as unknown as GameBank
    expect(gapsOfDials({ name: 'night', layers: music?.night.layers, dials, strength })).toEqual([])
  })

  it('that touch near an end of a dial have the notes to change, since a hole would come of other ranges', async () => {
    for (const mark of [0.06, 0.97]) {
      const [{ change, how }] = await clashesIn(
        layered({ when: { danger: [0, mark] } }, { when: { danger: mark } }),
        host,
      )
      expect(change).toBeUndefined()
      expect(how).toMatch(/^Write D4 or F4 for Eb4 in A, bar 3, beat 1\. The whole line goes into/)
    }
    const upTo = (end: number, mark: number) => ({
      low: { when: { danger: [0, end] } },
      high: { when: { danger: mark } },
    })
    expect(inAt(upTo(0.0099, 0.06), 1, 0.02)).toEqual([])
    expect(inAt(upTo(0.9199, 0.97), 0, 0.965)).toEqual([])
  })

  it('have the change to their ranges for what that answers, and the notes for what it does not', async () => {
    const parts = {
      ...{ keys: '[D4 F4]:16', voice: 'A4:4 | r:4 | Eb4:3 r:1 | r:4' },
      high: 'Bb4:4 | r:4 | r:4 | r:4',
    }
    const layers = {
      calm: { parts: ['voice'], when: { danger: [0, 0.5] } },
      storm: { parts: ['high'], when: { danger: 0.5 } },
    }
    const bank = { dials: { danger: 0 }, music: { harbour: { piece: harbour(parts), layers } } }
    const told = await clashesIn(bank, host)
    const by = (words: string) => told.filter((each) => each.said.includes(words))
    expect(told).toHaveLength(2)
    expect(by('Eb4 beside D4')[0].change).toBeUndefined()
    expect(by('Eb4 beside D4')[0].how).toMatch(/^Write D4 or F4 for Eb4 in A, bar 3, beat 1\. /)
    expect(by('Bb4 beside A4').map(({ change }) => change)).toEqual([
      { music: { harbour: { layers: { calm: { when: { danger: [0, 0.4499] } } } } } },
    ])
  })

  it('have no word on their ranges where a note is wrong in one of them by itself', async () => {
    const both = harbour({ voice: inBar(2, 'Eb4:3 r:1'), high: inBar(0, 'A5:4') })
    const layers = {
      calm: { parts: ['voice'], when: { danger: [0, 0.5] } },
      storm: { parts: ['high'], when: { danger: 0.5 } },
    }
    const bank = { dials: { danger: 0 }, music: { harbour: { piece: both, layers } } }
    const [{ how }, ...others] = await clashesIn(bank, host)
    expect(how).toMatch(/"…"\}\}\}\}\}\}\}\.$/)
    expect(others).toEqual([])
  })
})
