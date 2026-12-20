// What the tool that makes music says of the notes of a piece before any of it
// is rendered: where it is only checked, and while it is made. What a person said
// of a version before is told there as it is told of what was made.

import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { type JsonObject } from '../../core/json'
import { setAssetReader } from '../../dsp/assets'
import { noise, RATE } from '../../library/__tests__/fixtures/made-audio'
import { inline, type Workers } from '../jobs'
import { type Remark } from '../report'
import { toldOfNext } from '../tools/heard-next'
import { type ToolHost } from '../tools/host'
import { keepVerdict } from '../tools/keep-verdict'
import { makeMusic } from '../tools/make-music'
import { measureAudio } from '../tools/measure-audio'
import { memoryWorks } from '../tools/memory-works'
import { callTool, type ToolAnswer, type ToolRun } from '../tools/tool'
import { readAssetsFromSource } from './support'
import { filed, hostOf, libraryOf } from './tools-support'
import { report } from './verdicts-support'
import { soundOf, workOf } from './works-cases'

vi.setConfig({ testTimeout: 60_000 })
beforeAll(readAssetsFromSource)
afterAll(() => setAssetReader(undefined))

/** The jobs that were done, by name, since the test began. */
let jobs: string[]
let host: ToolHost

const counting: Workers = {
  width: 1,
  run: (name, input, run) => {
    jobs.push(name)
    return inline.run(name, input, run)
  },
}

beforeEach(() => {
  jobs = []
  host = hostOf({ workers: counting })
})

const call = (args: JsonObject, run: ToolRun = {}): Promise<ToolAnswer> =>
  callTool(makeMusic, args, host, run)

/** Two bars of a chord, under a voice that comes in on the second. */
const twoBars = (voice: string): JsonObject => ({
  ...{ title: 'Two bars', tempo: 240, key: 'D minor' },
  parts: { keys: { sound: 'tine-piano' }, voice: { sound: 'flute' } },
  sections: {
    A: {
      ...{ bars: 2, chords: 'Dm | Dm' },
      play: { keys: '[D4 F4 A4]:4 | [D4 F4 A4]:4', voice: `r:4 | ${voice}:4` },
    },
  },
})

describe('a piece that is only checked', () => {
  it('is told first which of its notes do not go together, and what would fit', async () => {
    const { text, failed } = await call({ piece: twoBars('Eb4'), check: true })
    expect(failed).toBeUndefined()
    const lines = text.split('\n')
    expect(lines.slice(0, 7)).toEqual([
      'It can be made, but not all of its notes go together. It was only checked, and nothing was made.',
      '',
      expect.stringMatching(
        /^1\. clash: "voice" rubs with "keys": Eb4 beside D4, a half step apart, for \d(\.\d)? beats in A, bar 2, beat 1 \(0:01\)$/,
      ),
      '   Write D4 or F4 for Eb4 in A, bar 2, beat 1',
      '',
      expect.stringMatching(
        /^That is what its notes say before it is rendered: all of them are written\./,
      ),
      '',
    ])
    expect(lines[7]).toMatch(/^Two bars: 2\.0 s, 2 bars, 240 BPM, D minor/)

    const play = { voice: 'r:4 | F4:4' }
    const right = { from: 'two-bars@draft', change: { sections: { A: { play } } }, check: true }
    const mended = (await call(right)).text.split('\n')
    expect(mended.slice(0, 3)).toEqual([
      'Nothing is wrong with it. It was only checked, and nothing was made.',
      '',
      expect.stringMatching(
        /^Its notes go together, as far as that can be told before it is rendered: all of them are written\./,
      ),
    ])
  })

  it('is told of a recording whose notes nobody could read, as the piece that comes of it is', async () => {
    const air = filed('Air.wav', { channels: [noise(4, 0.2)], sampleRate: RATE })
    host = hostOf({ workers: counting, library: libraryOf({ '/music': [air] }) })
    const piece = {
      ...{ title: 'Under air', tempo: 240, key: 'D minor' },
      parts: { keys: { sound: 'felt-piano' }, pads: { sound: air.found.id, role: 'pad' } },
      sections: { A: { bars: 2, play: { keys: '[D4 F4 A4]:8', pads: 'D4:8' } } },
    }
    const checked = await call({ piece, check: true })
    expect(checked.text).toMatch(/^Nothing is wrong with it\./)
    expect(checked.text).toMatch(
      /it is rendered: those that are written\. .* is only told once it is made\.\nnot made out: the notes in "pads", which is a recording\.\n/,
    )
    const made = await call({ from: 'under-air@draft' })
    expect(made.text).toMatch(/^Nobody looked at .* or whether the notes in "pads" fit\b/m)

    // Once the person has said that they fit, no more is told of that version than its report tells.
    const words = { of: 'under-air@1', fine: ['recorded_notes: pads'] }
    expect((await callTool(keepVerdict, words, host)).failed).toBeUndefined()
    const again = await call({ from: 'under-air@1', check: true })
    expect(again.text).toMatch(/those that are written\. .* is only told once it is made\.\n\n/)
    expect(again.text).not.toContain('not made out')
    // Whoever hears the next one has not said it of that.
    const change = { parts: { keys: { level: -1 } } }
    expect((await call({ from: 'under-air@1', change, check: true })).text).toContain(
      'not made out: the notes in "pads", which is a recording.',
    )
  })

  it('is told of two notes that are close and likely meant so beside what is worth a look', async () => {
    const piece = {
      ...{ title: 'Held through', tempo: 120, key: 'C major' },
      parts: {
        keys: { sound: 'organ', role: 'chords' },
        lead: { sound: 'organ', role: 'lead' },
      },
      sections: {
        A: {
          ...{ bars: 4, chords: 'C | G | G | C' },
          play: {
            keys: '[C4 E4 G4]:4 | [D4 G4 B4]:4 | [D4 G4 B4]:4 | [C4 E4 G4]:4',
            lead: 'C5:4 | C5:4 | C5:4 | C5:4',
          },
        },
      },
    }
    const { text } = await call({ piece, check: true })
    expect(text).toMatch(/^Nothing is wrong with it\./)
    expect(text).toMatch(
      /\n- close tones that are likely meant: B4 of "keys" beside C5 of "lead", a half step apart, as one of them is held through the chords, /,
    )
  })

  it('has none of its parts made, and what was found out is not asked for again', async () => {
    const done = (): string[] => jobs.splice(0).sort()
    await call({ piece: twoBars('F4'), check: true })
    // Some keys of both instruments are struck for the sheet, and two of each once more to be heard as a part is.
    expect(done().filter((job) => job !== 'strike')).toEqual([
      ...['stretch', 'stretch', 'tones', 'tones'],
    ])
    await call({ from: 'two-bars@draft', check: true })
    expect(done()).toEqual([])
    // Both parts are made only now.
    await call({ from: 'two-bars@draft' })
    expect(done()).toEqual(['measure', 'stretch', 'stretch', 'tones', 'tones'])
  })

  it('is told of nothing where none of its parts has a pitch', async () => {
    const play = { kit: { steps: { kick: 'x...x...', hat: '..x...x.' } } }
    const piece = { title: 'Drums', parts: { kit: 'drum-kit' }, sections: { A: { bars: 1, play } } }
    const { text } = await call({ piece, check: true })
    expect(text).toMatch(/^Nothing is wrong with it\./)
    expect(text).not.toContain('rendered')
  })
})

describe('a piece that is being made', () => {
  const saidOf = async (piece: JsonObject): Promise<string[]> => {
    const said = new Set<string>()
    await call({ piece }, { onProgress: (_, each) => said.add(each) })
    return [...said]
  }

  it('says with how far it is that its notes do not go together, so that it can be ended', async () => {
    const said = await saidOf(twoBars('Eb4'))
    expect(said.map((each) => each.split('. ')[0])).toEqual([
      ...['1 of 2 parts are made', 'mixing', 'measuring', 'drawing'],
    ])
    for (const each of said) {
      expect(each).toMatch(
        /^[^.]+\. Not all of its notes go together: "voice" rubs with "keys": Eb4 beside D4, .+ \(0:01\)\. Write D4 or F4 for Eb4 in A, bar 2, beat 1$/,
      )
    }
  })

  it('says nothing of them where they do', async () => {
    expect(await saidOf(twoBars('F4'))).toEqual([
      ...['1 of 2 parts are made', 'mixing', 'measuring', 'drawing'],
    ])
  })
})

describe('what the person said before of what a piece has in it', () => {
  const THIRDS = '[C2 E2]:2 [D2 F2]:2 | [C2 E2]:2 [D2 F2]:2'
  /** Keys that play low thirds in both of its sections, and rub with a voice in the first. */
  const LAMP: JsonObject = {
    ...{ title: 'Low lamp', tempo: 240, key: 'C major' },
    parts: { keys: { sound: 'tine-piano' }, voice: { sound: 'flute' } },
    sections: {
      verse: { bars: 2, chords: 'C | C', play: { keys: THIRDS, voice: 'E4:4 | G4:4' } },
      bridge: { bars: 2, chords: 'C | C', play: { keys: THIRDS, voice: 'C5:4 | A4:4' } },
    },
    form: 'verse bridge',
  }
  const SOFTER = { parts: { keys: { level: -1 } } }
  const OF = 'low-lamp@1'

  const tell = async (words: JsonObject): Promise<void> => {
    const { text, failed } = await callTool(keepVerdict, words, host)
    if (failed) throw new Error(text)
  }
  /** Each line that has something of theirs in it, up to how much of the thing there is, and from what they said on. */
  const saidIn = ({ text }: ToolAnswer): string[] =>
    text.split('\n').flatMap((line) => {
      const [, start, said] = /^((?:\d+\.|-) \S+ \S+).* (\(the person .*\))$/.exec(line) ?? []
      return start === undefined ? [] : [`${start} ... ${said}`]
    })

  it('is told of one that is only checked as of the one that is made of it', async () => {
    await call({ piece: LAMP })
    const change = { from: OF, change: SOFTER }
    expect(saidIn(await call({ ...change, check: true }))).toEqual([])

    await tell({
      ...{ of: OF, wrong: ['low_thirds: in the bridge', 'clash'] },
      fine: ['low_thirds: in the verse', 'rubbing_notes'],
    })
    const heard = `(the person heard this in ${OF})`
    const both = [
      `1. clash: "keys" ... ${heard}`,
      `- "keys" plays ... (the person heard this in ${OF}, here at 0:02 (bar 3), and said of ${OF} that it is fine, here at 0:00 (bar 1))`,
      `- 3 notes ... (the person said of ${OF} that this is fine)`,
    ]
    const checked = await call({ ...change, check: true })
    expect(saidIn(checked)).toEqual(both)
    // What they heard comes before what they said nothing of, and what is fine by them after that.
    expect(checked.text).toMatch(
      /\nworth a look:\n- "keys" plays thirds .*\n- the notes of each chord .*\n- 3 notes are .*\n\n/,
    )
    // So it is of the version itself that is looked at as it stands, and of that draft.
    const [looked, draft] = [
      await call({ from: OF, check: true }),
      await call({ from: 'low-lamp@draft', check: true }),
    ]
    expect([saidIn(looked), saidIn(draft)]).toEqual([both, both])

    const said: string[] = []
    const made = await call(change, { onProgress: (_, each) => said.push(each) })
    expect(made.text).toMatch(/^low-lamp@2 is made\./)
    // There is more that is worth a look by then, so what is fine by them has no line of its own.
    const [clash, thirds] = both
    const measured = await callTool(measureAudio, { of: 'low-lamp@2' }, host)
    for (const each of [made, measured]) {
      expect(saidIn(each)).toEqual([
        ...[clash, thirds],
        expect.stringMatching(/^- and .* \(the person said of low-lamp@1 that this is fine\)$/),
      ])
      expect(each.text).toContain(`rubbing_notes (the person said of ${OF} that this is fine)`)
    }
    // Whoever waits for it is told so as well, and of nothing that is fine by them.
    expect(said.at(-1)).toMatch(/^drawing\. Not all of its notes go together: "keys" rubs with /)
    expect(said.at(-1)).toContain(`${heard}. Write `)
    await tell({ of: 'low-lamp@2', fine: ['clash'] })
    const later: string[] = []
    const next = { from: 'low-lamp@2', change: { parts: { keys: { level: -2 } } } }
    const [first] = saidIn(await call({ ...next, check: true }))
    expect(first).toBe('1. clash: "keys" ... (the person said of low-lamp@2 that this is fine)')
    await call(next, { onProgress: (_, each) => later.push(each) })
    expect(later.at(-1)).toBe('drawing')
  })

  it('leaves open what is in a fourth section as well, of which there is no time', async () => {
    const all = ['verse', 'bridge', 'chorus', 'coda']
    const section = { bars: 1, chords: 'C', play: { keys: '[C2 E2]:4', voice: 'G4:4' } }
    const sections = Object.fromEntries(all.map((name) => [name, section]))
    await call({ piece: { ...LAMP, sections, form: all.join(' ') } })
    // The three times that are kept are in the last ones.
    await tell({ of: OF, fine: all.slice(1).map((name) => `low_thirds: in the ${name}`) })
    const check = { from: OF, change: SOFTER, check: true }
    expect(saidIn(await call(check))).toEqual([
      `- "keys" plays ... (the person said of ${OF} that this is fine, here at 0:02 (bar 3), 0:01 (bar 2) and 0:03 (bar 4))`,
    ])
    await tell({ of: OF, fine: ['low_thirds: in the verse'] })
    expect(saidIn(await call(check))).toEqual([
      `- "keys" plays ... (the person said of ${OF} that this is fine)`,
    ])
  })

  it('is looked for in no version while nobody has said anything', async () => {
    await call({ piece: LAMP })
    const [newest, open] = [vi.spyOn(host.works, 'newest'), vi.spyOn(host.works, 'open')]
    expect(await toldOfNext(report('Low lamp'), host)).toEqual({})
    expect([newest, open].map((each) => each.mock.calls)).toEqual([[], []])
    // From then on it is told what they said of any version, by the name that the next one gets.
    await tell({ of: OF, said: 'lovely' })
    expect(Object.keys(await toldOfNext(report('Low lamp'), host))).toEqual(['score'])
    expect(newest.mock.calls).toEqual([[{ kind: 'piece', title: 'Low lamp' }]])
  })

  it('is what they said of that very version where one is only looked at', async () => {
    await call({ piece: LAMP })
    await call({ from: OF, change: SOFTER })
    await tell({ of: OF, fine: ['low_thirds'] })
    await tell({ of: 'low-lamp@2', wrong: ['low_thirds'] })
    expect(saidIn(await call({ from: OF, check: true }))).toEqual([
      `- "keys" plays ... (the person said of ${OF} that this is fine)`,
    ])
    // Of what is made of it the last word is the one on the version that was made last.
    const change = { parts: { keys: { level: -2 } } }
    expect(saidIn(await call({ from: OF, change, check: true }))).toEqual([
      '- "keys" plays ... (the person heard this in low-lamp@2)',
    ])
  })

  it('is nothing that they said of a sound of that title', async () => {
    const thirds: Remark = { code: 'low_thirds', said: '"keys" plays thirds low', parts: ['keys'] }
    const its = report('Low lamp', { remarks: [thirds] })
    await host.works.keep({ ...workOf('Low lamp', 1, 'sound'), report: its }, [soundOf(1)])
    await tell({ of: OF, wrong: ['low_thirds'] })
    expect(saidIn(await call({ piece: LAMP, check: true }))).toEqual([])
  })

  it('is told of no piece of that title that was begun anew in another folder', async () => {
    await call({ piece: LAMP })
    await tell({ of: OF, wrong: ['low_thirds'] })
    const other = { ...host, works: memoryWorks() }
    const check = { piece: { ...LAMP, tempo: 200 }, check: true }
    expect(saidIn(await callTool(makeMusic, check, other))).toEqual([])
    expect(saidIn(await call(check))).toEqual([
      `- "keys" plays ... (the person heard this in ${OF})`,
    ])
  })
})
